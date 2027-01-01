import { Euler, Matrix3, Quaternion, Vector3 } from 'three';
import { AU_M, DAY_SECONDS, G_SI, MAJOR_BODY_IDS } from '../../../constants';
import type { CatalogBody } from '../../../sim/catalog';
import type { SolarSystemModel } from '../../../sim/solarSystemModel';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import type { CourseForecast } from './courseTypes';
import { acceleration, advanceOrbit, routeAligned, steeringStep, type Orbiter } from './courseDynamics';
import { predictCourse } from './flightCourse';
import { Attitude, type SteeringObserver } from './attitude';
import { brakeCapacityG, createDriveMixer } from './driveMixer';
import { advanceDoors, assistedBurn, grossThrust, timeToOpen } from './assistedBurn';
import { steeringOutput } from './rcsPhysics';
import { arsia, carrierStructure, driveImpulsePerKg, supportsDriveAssist, DROPSHIP_MASS_KG, DROPSHIP_STATIONS, kite, type FlightVehicle } from './vehicles';
import { Dropship } from './dropshipDynamics';
import { DriveThermal } from './thermal';
import { BayDynamics, KITE, type BayAction } from './bayDynamics';
import { crewMassKg, massProperties } from './massProperties';
import { apparentGravity } from './interior/crew';
import { FlightDirector, type NavBody, type PilotMode } from './guidance';
import { approachRadius } from './orbitTarget';

export { ship, advanceOrbit };
export type Heading = 'prograde' | 'retrograde' | 'outward' | 'inward' | 'normal' | 'antinormal' | 'manual';
export type Source = { name: string; centre: Vector3; mu: number; radius: number; velocity?: Vector3 };
export type Field = (jd: number) => Source[];
export const PARKING_ALTITUDE_M = 1_000_000;
// JPL MAR097, Mars alone, km³/s² converted to SI. The catalog mass is rounded.
// https://ssd.jpl.nasa.gov/sats/phys_par/
const MARS_MU = 42828.37362e9;
const POLE = new Vector3(0, 0, 1);
const STARBOARD = new Vector3(1, 0, 0);
const BERTH = new Vector3(0, 0, KITE.centreZ);
const KITE_COM = new Vector3(0, 0, KITE.comOffsetZM);
const [ix, iy, iz] = KITE.specificInertiaM2;
const KITE_INERTIA = new Matrix3(ix, 0, 0, 0, iy, 0, 0, 0, iz).multiplyScalar(KITE.massKg);

type KiteFlight = Orbiter & { attitude: Attitude; orientation: Quaternion };

/** The same positions as the solar view, expressed in metres from Mars, never display radii. */
export function solarField(model: SolarSystemModel, catalog: Map<string, CatalogBody>): Field {
  const bodies = MAJOR_BODY_IDS.map(id => {
    const b = catalog.get(id);
    if (!b?.radiusKm || !b.massKg) throw new Error('Missing flight data for ' + id);
    return { id, name: b.name, mu: id === 'mars' ? MARS_MU : b.massKg * G_SI, radius: b.radiusKm * 1000 };
  });
  return jd => {
    const memo = new Map();
    const mars = model.sampleBodyStateAt('mars', jd, memo);
    if (!mars) throw new Error('Mars is unavailable on this date.');
    return bodies.map(b => {
      const body = model.sampleBodyStateAt(b.id, jd, memo);
      if (!body) throw new Error(b.name + ' is unavailable on this date.');
      const centre = body.position.clone().sub(mars.position).multiplyScalar(AU_M);
      const velocity = body.velocity.clone().sub(mars.velocity).multiplyScalar(AU_M / DAY_SECONDS);
      return { ...b, centre, velocity };
    });
  };
}

function sample({ trail, position }: Pick<Orbiter, 'trail' | 'position'>) {
  trail.push(position.clone());
  if (trail.length > 720) trail.shift();
}

/** Translate the centre of mass in a non-rotating Mars frame. Rotate the hull about it. */
export class MarsFlight {
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly bow: Vector3;
  readonly aim: Vector3;
  readonly attitude: Attitude;
  private readonly manualTarget = new Quaternion();
  readonly thermal: DriveThermal;
  readonly bay: BayDynamics;
  kite?: KiteFlight;
  readonly dropships: (Dropship | null)[];
  selectedDrop = 0;
  private departing: number | null = null;
  private massModel: FlightVehicle;
  properties: ReturnType<typeof massProperties>;
  rcsPropellant = 0;
  private steeringFlow = 0;

  /** Average over every substep since the preceding advance, including coast. */
  get steering() {
    const impulse = driveImpulsePerKg(this.vehicle);
    const flow = this.impact || !this.propellant ? 0 : this.steeringFlow;
    return steeringOutput(this.vehicle, flow * impulse, this.rcsPropellant * impulse);
  }
  readonly marsRadius: number;
  pilot: (FlightDirector & { trail: Vector3[]; kiteTrail: Vector3[]; dropTrails: Vector3[][] }) | null = null;
  readonly trail: Vector3[] = [];
  private nextSample = 0;
  private sources: Source[];
  elapsed = 0;
  propellant: number;
  spentDv = 0;
  heading: Heading = 'prograde';
  private commandedG = 0;
  private assist: boolean;
  private mixedThrustN = 0;
  private avoidance?: { start: number; end: number; gravityG: number };
  get route() { return this.avoidance; }
  /** Signed axial command in g. Never queue a burn through a drive interlock. */
  get demand() { return this.commandedG; }
  set demand(g: number) {
    this.avoidance = undefined;
    if (this.driveLocked || this.impact || !this.propellant || !Number.isFinite(g)) g = 0;
    if (g < 0) g = Math.max(g, -this.brakeMaxG) || 0;
    if (this.commandedG !== g) this.mixedThrustN = 0;
    this.commandedG = g;
  }
  get driveAssist() { return this.assist; }
  set driveAssist(enabled: boolean) {
    this.assist = enabled && supportsDriveAssist(this.vehicle);
    if (!enabled) this.mixedThrustN = 0;
  }

  /** Delivered nozzle shares for the current command. Reading this while
   * paused must not reset the thermal limiter's instrument flag. */
  get driveFractions(): readonly number[] | undefined {
    if (!this.mixedThrustN || this.route || this.pilot?.active || !this.requestedThrust
      || (this.brakesSelected && this.brakeDoors < 1)
      || !this.thermal.nozzle.ceiling(0) || !this.thermal.reactor.ceiling(0)) return;
    return this.attitude.driveFractions;
  }

  /** Scale the last measured split with the current mass, just like the lateral force. */
  private get assistBrakeRatio() {
    return this.attitude.assistBrakeN && this.brakeDoors === 1 && this.driveFractions
      ? this.attitude.assistBrakeN / this.mixedThrustN : 0;
  }
  get assistBrakeG() { return this.gravity * this.assistBrakeRatio * (this.vehicle.brakes?.axialFraction ?? 0); }
  get assistBrakeFractions() {
    return this.assistBrakeRatio ? this.attitude.assistBrakeFractions : undefined;
  }

  /** Live and forecast held burns use the same delivered force and trim limits.
   * The flight director and timed avoidance routes retain their RCS steering. */
  driveMixer(thrustN: number, massKg: number) {
    if (this.assist && thrustN > 0 && !this.pilot?.active && !this.route) {
      return createDriveMixer(this.vehicle, this.properties.com, thrustN, this.brakesSelected, massKg);
    }
  }

  brakeDoors = 0;

  get brakeCapacityG() { return brakeCapacityG(this.vehicle, this.mass); }
  // Offer only hundredths the bank can deliver. A held command never ramps up on its own.
  get brakeMaxG() { return Math.floor(this.brakeCapacityG * 100) / 100; }
  get brakesSelected() { return this.demand < 0 && this.brakeMaxG > 0; }

  setBrakes(enabled: boolean) {
    if (!this.brakeMaxG || this.impact || !this.propellant || this.driveLocked) return;
    this.stopNavigation();
    this.demand = enabled ? -this.vehicle.brakes!.maxG : 0;
    // Hold the bow steady instead of tracking the velocity through zero.
    if (enabled) this.holdAttitude();
  }

  private get axialFraction() {
    return this.brakesSelected ? -this.vehicle.brakes!.axialFraction : 1;
  }

  private cruise = 1;

  get cruiseG() { return this.cruise; }

  setCruiseG(g: number) {
    if (!Number.isFinite(g)) return;
    this.cruise = Math.min(this.vehicle.maxGravityG, Math.max(.05, g));
    if (this.pilot?.active && this.pilot.mode === 'orbit') this.guide();
  }

  impact: string | null = null;

  private elapsedAtEpoch = 0;

  constructor(private epoch: number, private readonly field: Field, readonly vehicle: FlightVehicle = arsia) {
    this.assist = supportsDriveAssist(vehicle);
    this.thermal = new DriveThermal(vehicle);
    this.bay = new BayDynamics(vehicle.hasHangar);
    this.dropships = vehicle.id === 'scirocco' ? DROPSHIP_STATIONS.map(() => null) : [];
    this.massModel = vehicle;
    this.propellant = vehicle.propellantKg;
    this.properties = massProperties(this.propellant, this.carriedKg, 0, true, vehicle);
    this.sources = field(epoch);
    const mars = this.sources.find(s => !s.centre.lengthSq())!;
    this.marsRadius = mars.radius;
    const sun = this.sources.find(s => s.name === 'Sun');
    const radius = mars.radius + PARKING_ALTITUDE_M;
    this.position = (sun?.centre.clone() ?? new Vector3(1,0,0)).setLength(radius);
    this.velocity = new Vector3().crossVectors(POLE, this.position).setLength(Math.sqrt(mars.mu / radius));
    this.bow = this.velocity.lengthSq() ? this.velocity.clone().normalize() : new Vector3(1,0,0);
    this.attitude = new Attitude(this.bow, vehicle);
    this.aim = this.bow.clone();
    this.record();
  }

  private get carriedKg() { return this.bay.attached ? KITE.massKg : 0; }
  get dryMassKg() { return this.massModel.dryMassKg; }
  private get emptyKg() { return this.dryMassKg + crewMassKg(this.vehicle) + this.carriedKg; }
  get mass() { return this.emptyKg + this.propellant; }
  get altitude() { return this.position.length() - this.marsRadius; }
  get julianDate() { return this.epoch + (this.elapsed - this.elapsedAtEpoch) / DAY_SECONDS; }

  /** Sandbox refill at the current position, velocity and spin. A dry ship stays on coast. */
  refillPropellant() {
    if (this.route || this.impact || this.propellant >= this.vehicle.propellantKg) return;
    this.propellant = this.vehicle.propellantKg;
    this.updateMass(false);
    // Refill can lower the brake ceiling and invalidates both banks' previous trim.
    this.mixedThrustN = 0;
    if (this.demand < -this.brakeMaxG) this.demand = -this.brakeMaxG;
    const { angularMomentum, omega } = this.attitude;
    angularMomentum.copy(omega).applyMatrix3(this.properties.inertia);
  }

  navBody(name: string): NavBody | undefined {
    const body = this.sources.find(b => b.name === name);
    if (body) return body.velocity ? body as NavBody : { ...body, velocity: new Vector3() };
  }

  /** Local planet for a near-surface circularization, independent of the
   * transfer destination. In interplanetary flight there may be none. */
  get localBody() {
    let near: Source | undefined;
    let closest = Infinity;
    for (const body of this.sources) {
      if (body.name === 'Sun' || !(body.mu > 0)) continue;
      const range = this.position.distanceTo(body.centre);
      const altitude = range - body.radius;
      if (range <= Math.max(120e6, 6 * body.radius) && altitude < closest) {
        closest = altitude;
        near = body;
      }
    }
    return near && this.navBody(near.name);
  }

  /** A single explicitly accepted, freshly computed avoidance maneuver.
   * Use the actual helm, jets and throttle. Any new manual command cancels it. */
  flyRoute(report: CourseForecast) {
    const offered = report.alternative;
    if (!offered || report.elapsed !== this.elapsed || this.impact
      || this.driveLocked || !this.propellant || this.pilot?.active || this.route) return;
    // A paused clock doesn't guarantee unchanged heat, fuel, attitude or ephemeris.
    // Recheck exactly the maneuver the pilot saw before replacing any command.
    const fresh = predictCourse(this, this.field);
    const alt = fresh?.alternative;
    const burn = offered.burn;
    if (!alt || report.reference.name !== fresh.reference.name || alt.clearance !== offered.clearance
      || alt.burn?.yaw !== burn?.yaw || alt.burn?.pitch !== burn?.pitch || alt.burn?.delay !== burn?.delay
      || alt.burn?.duration !== burn?.duration || alt.burn?.gravityG !== burn?.gravityG) return;
    this.demand = 0;
    if (!alt.burn) return;
    const { yaw, pitch, delay, duration, gravityG } = alt.burn;
    this.steer('manual');
    this.nudge(yaw, pitch);
    const start = this.elapsed + delay;
    this.avoidance = { start, end: start + duration, gravityG };
  }

  private routeStep() {
    const route = this.avoidance;
    if (!route) return Infinity;
    if (this.driveLocked || this.impact || !this.propellant || this.elapsed >= route.end - 1e-8) {
      this.demand = 0;
      return Infinity;
    }
    if (this.elapsed < route.start - 1e-8) return route.start - this.elapsed;
    // A missed turn invalidates the timing. Never fire through it.
    if (!routeAligned(this.turnRemaining, this.attitude.omega.length())) {
      this.demand = 0;
      return Infinity;
    }
    this.commandedG = route.gravityG;
    return route.end - this.elapsed;
  }

  /** Use the queued heading before surrendering attitude control. A change
   * of camera or destination preview must never rotate the stored goal. */
  startCourseMatch(speedMps?: number, name = this.pilot?.target.name ?? 'Mars') {
    const body = this.navBody(name);
    if (!body || this.pilot?.active) return;
    const speed = speedMps ?? this.velocity.distanceTo(body.velocity);
    if (!(speed >= 0) || !Number.isFinite(speed) || !this.aim.lengthSq()) return;
    this.startNavigation(name, 'vector', this.aim.clone().setLength(speed));
  }

  startNavigation(name: string, mode: PilotMode = 'orbit', goal?: Vector3, low = false) {
    const target = this.navBody(name);
    if (!target || name === 'Sun' || this.route || this.impact || !this.propellant || this.driveLocked) return;
    if (mode === 'vector' ? !goal || !Number.isFinite(goal.lengthSq()) : !(target.mu > 0) || goal) return;
    const same = this.pilot?.target.name === name ? this.pilot : null;
    this.pilot = Object.assign(new FlightDirector(target, mode, goal?.clone(), low), {
      trail: same?.trail ?? [], kiteTrail: same?.kiteTrail ?? [],
      dropTrails: same?.dropTrails ?? this.dropships.map(() => []),
    });
    this.holdAttitude();
    this.guide();
  }

  stopNavigation() {
    if (this.route) {
      this.demand = 0;
      this.holdAttitude();
    }
    if (this.pilot?.complete) this.pilot.stop();
    if (!this.pilot?.active) return;
    this.pilot.stop();
    this.demand = 0;
    this.holdAttitude();
  }

  private get flipSeconds() {
    if (this.vehicle.id !== 'kite') return 220;
    // Kite's opposed banks accelerate for half a turn and brake for half.
    // Use the slower transverse axis at the current tank load, then allow
    // 15 s for the attitude loop to settle and one 5 s guidance interval.
    const { jetN, pitchArmM } = this.vehicle.rcs;
    const { elements } = this.properties.inertia;
    const alpha = jetN * pitchArmM / Math.max(elements[0], elements[4]);
    return 2 * Math.sqrt(Math.PI / alpha) + 20;
  }

  private guide() {
    if (!this.pilot?.active) return;
    const { standardGravity } = this.vehicle;
    const gravity = acceleration(this.position, this.sources);
    const vector = this.pilot.mode === 'vector';
    if ((vector || this.pilot.mode === 'orbit') && this.pilot.target.centre.lengthSq()) {
      gravity.sub(acceleration(this.pilot.target.centre, this.sources));
    }
    const command = this.pilot.update({
      position: this.position, velocity: this.velocity, bow: this.bow, omega: this.attitude.omega.length(),
      gravity, elapsed: this.elapsed,
      maxAccel: this.sustainedGravity * standardGravity, cruiseAccel: this.cruiseG * standardGravity,
      remainingDv: this.remainingDv, turnSeconds: this.flipSeconds,
      bodies: this.sources.map(b => b.velocity ? b as NavBody : { ...b, velocity: new Vector3() }),
    });
    if (command) this.aim.copy(command.direction);
    else {
      this.holdAttitude();
      // After the burn the engine axis can be almost perpendicular to travel.
      if (vector && this.pilot.complete && this.pilot.goal?.lengthSq()) {
        this.heading = 'prograde';
        this.target();
      }
    }
    this.demand = command ? command.acceleration / standardGravity : 0;
  }

  /** Instantaneous COM motion in SI relative to the selected moving body. */
  get navigation() {
    const target = this.pilot?.target ?? this.sources.find(s => !s.centre.lengthSq())!;
    const { mu, radius, centre } = target;
    const position = this.position.clone().sub(centre);
    const velocity = this.velocity.clone();
    if (target.velocity) velocity.sub(target.velocity);
    const range = position.length();
    const outward = position.clone().divideScalar(range);
    const speed = velocity.length();
    const radialSpeed = velocity.dot(outward);
    const transverseSpeed = outward.clone().cross(velocity).length();
    const net = acceleration(this.position, this.sources).add(this.driveAcceleration.applyQuaternion(this.attitude.orientation));
    if (centre.lengthSq()) net.sub(acceleration(centre, this.sources));
    // The unit radial vector also turns. In a circular orbit these two terms cancel.
    const radialAcceleration = net.dot(outward) + transverseSpeed ** 2 / range;
    const circularSpeed = Math.sqrt(mu / range);
    const escapeSpeed = Math.SQRT2 * circularSpeed;
    // Osculating two-body periapsis. The eccentricity vector remains well behaved at escape speed.
    const h = position.clone().cross(velocity);
    const eccentricity = mu ? velocity.clone().cross(h).divideScalar(mu).sub(outward).length() : 0;
    const periapsisAltitude = mu ? h.lengthSq() / (mu * (1 + eccentricity)) - radius : null;
    const sun = this.sources.find(s => s.name === 'Sun');
    const solarPosition = sun && centre.clone().sub(sun.centre);
    const solarVelocity = sun?.velocity && (target.velocity?.clone() ?? new Vector3()).sub(sun.velocity);
    const solar = sun?.velocity && solarPosition && solarVelocity && {
      bodySpeed: solarVelocity.length(),
      shipSpeed: this.velocity.distanceTo(sun.velocity),
      bodyAngularSpeed: solarPosition.clone().cross(solarVelocity).length() / solarPosition.lengthSq(),
    };
    return { name: target.name, altitude: range - radius, range, speed, radialSpeed, transverseSpeed, radialAcceleration,
      bodyGravity: mu / range ** 2, circularSpeed, escapeSpeed, periapsisAltitude, solar };
  }

  get requestedThrust() {
    if (this.impact || this.propellant <= 0 || this.driveLocked) return 0;
    // The full nozzle impulse costs propellant and heat, including off-axis exhaust.
    const g = this.brakesSelected ? Math.min(this.brakeMaxG, -this.demand) / -this.axialFraction
      : Math.min(this.vehicle.maxGravityG, Math.max(0, this.demand));
    return this.mass * this.vehicle.standardGravity * g;
  }
  private thrust(dt: number) {
    if (this.brakesSelected && this.brakeDoors < 1) return 0;
    return this.thermal.limit(this.requestedThrust, dt);
  }
  get driveLimit() {
    if (this.brakesSelected && this.brakeDoors < 1) return null;
    if (this.thrust(0) >= this.requestedThrust) return null;
    return this.thermal.limited ? 'thermal' : 'rated';
  }
  get sustainedGravity() {
    const { maxGravityG, standardGravity } = this.vehicle;
    return Math.min(maxGravityG, this.thermal.sustainableN / this.mass / standardGravity);
  }
  /** Total nozzle output drives the engineering panel, heat and consumables. */
  get nozzleThrust() {
    const net = this.thrust(0);
    return grossThrust(this, net, net * this.assistBrakeRatio);
  }
  /** Current body acceleration, scaling the last transverse share with the live throttle. */
  private get driveAcceleration() {
    const a = this.thrust(0) / this.mass;
    const body = new Vector3(0, 0, this.axialFraction * a);
    if (this.driveFractions) body.addScaledVector(this.attitude.driveLateral, a / this.mixedThrustN);
    return body;
  }
  get axialG() { return this.thrust(0) * this.axialFraction / this.mass / this.vehicle.standardGravity; }
  get gravity() { return Math.max(0, this.axialG); }
  get brakingG() { return Math.max(0, -this.axialG); }
  get propellantFlow() { return this.nozzleThrust / driveImpulsePerKg(this.vehicle); }
  get remainingDv() { return driveImpulsePerKg(this.vehicle) * Math.log1p(this.propellant / this.emptyKg); }

  /** A forecast may follow pending pitch, yaw and roll without editing the command. */
  get manualAttitude() { return this.manualTarget.clone(); }

  /** Shortest requested rotation, including roll for manual attitude holds (radians). */
  get turnRemaining() {
    return this.heading === 'manual' && !this.pilot?.active
      ? this.attitude.orientation.angleTo(this.manualTarget) : this.bow.angleTo(this.aim);
  }

  /** Signed twist about the bow (radians). Twist is ambiguous at a bow reversal. */
  get rollRemaining() {
    if (this.heading !== 'manual' || this.pilot?.active) return 0;
    const { z, w } = this.attitude.orientation.clone().conjugate().multiply(this.manualTarget);
    if (Math.hypot(z, w) < 1e-12) return 0;
    return 2 * (w < 0 ? Math.atan2(-z, -w) : Math.atan2(z, w));
  }

  private get steadyCoast() {
    return !this.impact && !this.route && !this.pilot?.active && this.demand === 0
      && this.attitude.omega.length() < .0015 && this.turnRemaining < .035;
  }

  get baySafe() { return this.vehicle.hasHangar && this.steadyCoast; }

  get canPilotKite() {
    // The launch operation ends only after the stern clears the hull and
    // the corvette is moving outward. The carrier doors can still be open.
    return this.vehicle.hasHangar && this.bay.launched && this.bay.operation !== 'launch'
      && !!this.kite && !this.kite.impact && !this.impact && !this.pilot?.active && !this.route;
  }

  /** Continue the released corvette's orbit with independent flight controls. */
  takeKiteHelm(): MarsFlight | null {
    const craft = this.kite;
    if (!craft || !this.canPilotKite) return null;
    const jd = this.epoch + (this.elapsed - this.elapsedAtEpoch) / DAY_SECONDS;
    // Bay operations assume constant loaded mass. Kite starts burning its
    // own tank inventory here, with no charge for Hyperion's manoeuvres.
    const flight = new MarsFlight(jd, this.field, kite);
    flight.elapsed = flight.elapsedAtEpoch = this.elapsed;
    flight.position.copy(craft.position);
    flight.velocity.copy(craft.velocity);
    flight.attitude.orientation.copy(craft.orientation);
    flight.attitude.omega.copy(craft.attitude.omega);
    flight.attitude.alpha.copy(craft.attitude.alpha);
    flight.attitude.angularMomentum.copy(craft.attitude.angularMomentum);
    flight.bow.set(0, 0, 1).applyQuaternion(craft.orientation);
    flight.holdAttitude();
    flight.trail.length = 0;
    for (const point of craft.trail) flight.trail.push(point.clone());
    flight.nextSample = this.nextSample;
    // Keep a local reference for manual steering and calendar jumps. Hyperion
    // may have targeted a different planet since the corvette separated.
    const local = flight.localBody;
    if (local && local.name !== 'Mars') {
      const reference = new FlightDirector(local, 'level');
      reference.stop();
      const track = this.pilot?.target.name === local.name ? this.pilot.kiteTrail : [];
      flight.pilot = Object.assign(reference, {
        trail: track.map(point => point.clone()), kiteTrail: [], dropTrails: [],
      });
    }
    return flight;
  }

  get departingDrop() { return this.departing; }
  get driveLocked() { return this.bay.requiresCoast || this.departing !== null; }
  get dropSafe() {
    return this.dropships.includes(null) && !this.driveLocked && this.steadyCoast;
  }

  launchDrop(index: number): string | undefined {
    if (!this.dropships.length) return 'This ship has no dropships.';
    if (!Number.isInteger(index) || index < 0 || index >= this.dropships.length) return 'Invalid dropship berth.';
    if (this.dropships[index]) return 'This dropship has already launched.';
    if (this.departing !== null) return 'Wait for the departing dropship to clear.';
    if (this.route) return 'Cancel the route before launch.';
    if (this.pilot?.active) return 'Disengage the pilot before launch.';
    if (!this.dropSafe) return 'Cut thrust and steady the ship first.';
    this.holdAttitude();
    const craft = new Dropship(this, index);
    this.dropships[index] = craft;
    this.selectedDrop = this.departing = index;
    this.sampleDrop(craft, index);
    this.massModel = { ...this.vehicle, ...carrierStructure(this.dropships.map(Boolean)) };
    this.updateMass(true);
  }

  operateBay(action: BayAction) {
    if (this.route) return 'Cancel the route before operating the bay.';
    if (this.pilot?.active) return 'Disengage the pilot before operating the bay.';
    const result = this.bay.command(action, this.baySafe);
    if (!result) {
      this.stopNavigation();
      if (action === 'launch') this.launchKite();
      this.demand = 0;
      this.holdAttitude();
    }
    return result;
  }

  private updateMass(payloadChanged: boolean) {
    const next = massProperties(this.propellant, this.carriedKg, 0, true, this.massModel);
    if (payloadChanged) {
      // On release and recapture the reference COM changes, but neither hull
      // jumps. Preserve the nozzle datum and its velocity, including ω × r.
      const { orientation, omega, angularMomentum } = this.attitude;
      const shift = next.com.clone().sub(this.properties.com);
      this.velocity.add(new Vector3().crossVectors(omega, shift).applyQuaternion(orientation));
      this.position.add(shift.applyQuaternion(orientation));
      angularMomentum.copy(omega).applyMatrix3(next.inertia);
    }
    this.properties = next;
  }

  private launchKite() {
    // Kite's attitude control holds the model centre at the berth throughout
    // the turn. Transfer its actual COM and body rates to free flight at rest
    // relative to the bay. The only departure impulse comes from Kite's jets.
    const { orientation, omega } = this.attitude;
    const pitch = new Quaternion().setFromAxisAngle(STARBOARD, this.bay.pitch);
    const arm = KITE_COM.clone().applyQuaternion(pitch).add(BERTH).sub(this.properties.com);
    const dv = new Vector3().crossVectors(omega, arm).applyQuaternion(orientation);
    const attitude = new Attitude(this.bow, kite);
    attitude.orientation.multiplyQuaternions(orientation, pitch);
    attitude.omega.copy(omega).applyQuaternion(pitch.invert());
    attitude.angularMomentum.copy(attitude.omega).applyMatrix3(KITE_INERTIA);
    this.kite = {
      position: this.position.clone().add(arm.applyQuaternion(orientation)),
      velocity: this.velocity.clone().add(dv),
      orientation: attitude.orientation, attitude, trail: [], impact: null,
    };
    sample(this.kite);
  }

  private departure() {
    if (this.bay.operation !== 'launch' || !this.kite) return;
    // Project the model centre and its velocity into the rotating bay axes.
    const k = this.kite;
    const inverse = this.attitude.orientation.clone().invert();
    const arm = k.position.clone().sub(this.position)
      .sub(KITE_COM.clone().applyQuaternion(k.orientation)).applyQuaternion(inverse);
    const relative = k.velocity.clone().sub(this.velocity)
      .sub(new Vector3().crossVectors(k.attitude.omega, KITE_COM).applyQuaternion(k.orientation))
      .applyQuaternion(inverse).sub(new Vector3().crossVectors(this.attitude.omega, arm));
    return { y: arm.y + this.properties.com.y, speed: relative.y };
  }

  /** Free-fall acceleration in local axes. Kite points use its upright berth coordinates. */
  localGravity(point: Vector3, velocity = new Vector3(), onKite = false): Vector3 {
    const free = onKite ? this.kite : undefined;
    if (onKite && !free && this.bay.pitch) {
      // Include the pivot's motion in Hyperion's frame, then add the apparent
      // forces of the independently turning corvette in its own axes.
      const { pitch, pitchRate, pitchAcceleration } = this.bay;
      const omega = new Vector3(pitchRate, 0, 0);
      const local = point.clone().sub(BERTH);
      const v = new Vector3().crossVectors(omega, local).add(velocity).applyAxisAngle(STARBOARD, pitch);
      const p = local.clone().applyAxisAngle(STARBOARD, pitch).add(BERTH);
      const g = this.localGravity(p, v).applyAxisAngle(STARBOARD, -pitch);
      return g.add(apparentGravity(local, velocity, new Vector3(), omega, new Vector3(pitchAcceleration, 0, 0)));
    }
    const relative = free ? point.clone().sub(BERTH).sub(KITE_COM) : point.clone().sub(this.properties.com);
    const thrust = free ? new Vector3(0, 0, -this.bay.acceleration) : this.driveAcceleration;
    const { attitude, position } = free ?? this;
    const { omega, orientation } = attitude;
    let alpha = attitude.alpha;
    if (!free && !this.impact && this.departing !== null) {
      const boat = this.dropships[this.departing];
      const push = boat?.launchAcceleration(0);
      if (boat && push) {
        // The guide impulse is integrated outside Attitude.step. Sample its
        // instantaneous reaction in hull axes without firing any steering jets.
        const inverse = orientation.clone().invert();
        const force = push.applyQuaternion(inverse).multiplyScalar(-DROPSHIP_MASS_KG);
        thrust.addScaledVector(force, 1 / this.mass);
        const arm = boat.position.clone().sub(position).applyQuaternion(inverse);
        const gyro = new Vector3().crossVectors(omega, attitude.angularMomentum);
        alpha = arm.cross(force).sub(gyro).applyMatrix3(this.properties.inertia.clone().invert());
      }
    }
    const g = apparentGravity(relative, velocity, thrust, omega, alpha);
    // Uniform orbital gravity cancels in free fall. Retain the gradient across the ship.
    const offset = relative.clone().applyQuaternion(orientation);
    const tide = acceleration(offset.add(position), this.sources)
      .sub(acceleration(position, this.sources));
    return g.add(tide.applyQuaternion(orientation.clone().invert()));
  }

  private holdAttitude() {
    this.heading = 'manual';
    this.manualTarget.copy(this.attitude.orientation);
    this.aim.copy(this.bow);
  }

  steer(mode: Heading) {
    if (this.driveLocked) return;
    this.stopNavigation();
    if (mode === 'manual') return this.holdAttitude();
    this.heading = mode;
    this.target();
  }

  /** Body-relative radians. Positive yaw aims starboard, pitch dorsal, roll about +Z. */
  nudge(yaw: number, pitch: number, roll = 0) {
    if (this.driveLocked || ![yaw, pitch, roll].every(Number.isFinite)) return;
    this.stopNavigation();
    if (this.heading !== 'manual') this.holdAttitude();
    // Postmultiply the commanded orientation, so queued inputs use the new
    // body axes even while the hull is still slewing or the clock is paused.
    const delta = new Quaternion().setFromEuler(new Euler(-pitch, yaw, roll, 'YXZ'));
    this.manualTarget.multiply(delta).normalize();
    this.aim.set(0, 0, 1).applyQuaternion(this.manualTarget);
  }

  private target() {
    if (this.pilot?.active) return this.guide();
    const mode = this.heading;
    if (mode === 'manual') return;
    const reference = this.pilot?.target;
    const r = reference ? this.position.clone().sub(reference.centre) : this.position;
    const v = reference ? this.velocity.clone().sub(reference.velocity) : this.velocity;
    const target = new Vector3();
    if (mode === 'normal' || mode === 'antinormal') target.crossVectors(r, v);
    else target.copy(mode === 'prograde' || mode === 'retrograde' ? v : r);
    if (mode === 'retrograde' || mode === 'inward' || mode === 'antinormal') target.negate();
    if (target.lengthSq() > 1e-12) this.aim.copy(target.normalize());
  }

  private sampleDrop(craft: Dropship, index: number) {
    sample(craft);
    if (this.pilot) {
      const { dropTrails, target } = this.pilot;
      sample({ trail: dropTrails[index], position: craft.position.clone().sub(target.centre) });
    }
  }

  private record() {
    if (this.elapsed < this.nextSample) return;
    sample(this);
    if (this.kite && !this.kite.impact) sample(this.kite);
    this.dropships.forEach((craft, i) => {
      if (craft && !craft.impact) this.sampleDrop(craft, i);
    });
    if (this.pilot) {
      const { trail, kiteTrail, target } = this.pilot;
      sample({ trail, position: this.position.clone().sub(target.centre) });
      if (this.kite && !this.kite.impact) sample({ trail: kiteTrail, position: this.kite.position.clone().sub(target.centre) });
    }
    this.nextSample = this.elapsed + 15;
  }

  /** Skip the calendar gap. Preserve each vehicle's local orbit during terminal approach and after capture. */
  reanchor(julianDate: number) {
    // An accepted inertial burn runs on flight time. A calendar jump changes
    // the background ephemeris, never its steering target or ignition schedule.
    this.sources = this.field(julianDate);
    if (this.pilot) {
      const { target, active, mode, orbit, trail, kiteTrail, dropTrails } = this.pilot;
      const next = this.navBody(target.name);
      if (!next) {
        if (active) this.stopNavigation();
        this.pilot = null;
      } else {
        this.pilot.target = next;
        if (next.centre.lengthSq()) {
          // A ship still near Mars must stay there when a distant destination
          // moves. A corvette left at Mars also retains its own reference.
          const preserve = (craft: Orbiter, relativeTrail: Vector3[]) => {
            if (craft.position.distanceTo(target.centre) > approachRadius(orbit)) {
              relativeTrail.length = 0;
              return false;
            }
            craft.position.sub(target.centre).add(next.centre);
            craft.velocity.sub(target.velocity).add(next.velocity);
            // This trail is in the old Mars frame. Keep the local track intact.
            craft.trail.length = 0;
            sample(craft);
            return true;
          };
          const local = preserve(this, trail);
          if (this.kite) preserve(this.kite, kiteTrail);
          this.dropships.forEach((craft, i) => { if (craft) preserve(craft, dropTrails[i]); });
          if (active) this.startNavigation(next.name, mode, this.pilot.goal, this.pilot.low);
          else if (!local) this.pilot.stop();
        }
      }
    }
    for (const craft of this.dropships) craft?.followImpact(this.sources);
    this.epoch = julianDate;
    // Keep seconds separate from the large Julian date so a paused jump is exactly zero dt.
    this.elapsedAtEpoch = this.elapsed;
  }

  advanceTo(julianDate: number, observe?: SteeringObserver) {
    const dt = (julianDate - this.epoch) * DAY_SECONDS - (this.elapsed - this.elapsedAtEpoch);
    if (dt > 0) this.advance(dt, observe);
  }

  advance(seconds: number, observe?: SteeringObserver) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Flight requires forward time.');
    if (seconds <= 1e-8) return;
    const duration = seconds;
    let expelled = 0;
    const impulsePerKg = driveImpulsePerKg(this.vehicle);
    while (seconds > 1e-8 && !this.impact) {
      const routeStep = this.routeStep();
      this.target();
      const angle = this.turnRemaining;
      // The velocity bearing for prograde and retrograde changes fastest near
      // departure and reversal. Re-sample after at most 0.5% of current speed.
      const tracking = this.heading === 'prograde' || this.heading === 'retrograde';
      const accel = this.requestedThrust / this.mass;
      const relativeSpeed = this.pilot ? this.velocity.distanceTo(this.pilot.target.velocity) : this.velocity.length();
      const bearingStep = tracking && accel ? Math.max(.05, .005 * relativeSpeed / accel) : Infinity;
      const departing = this.departing === null ? null : this.dropships[this.departing];
      // Check trim before choosing the first powered step. A thermal limit
      // over that interval can still reduce the force available for steering.
      let primary = this.assist ? this.driveMixer(this.thrust(0), this.mass) : undefined;
      // A positive burn can continue as the shoulders deploy. Split at full travel.
      const toOpen = this.brakesSelected || (primary && this.brakeDoors > 0)
        ? timeToOpen(this, this.brakeDoors) : Infinity;
      const interval = Math.min(seconds, routeStep, toOpen, bearingStep, this.bay.secondsToEvent,
        this.pilot?.active && this.pilot.mode === 'vector' ? 1 : Infinity,
        departing?.secondsToEvent ?? Infinity, steeringStep(angle, this.attitude.omega.length(), !!primary));
      const thrustN = this.thrust(interval);
      const a = thrustN / this.mass;
      const untilDry = a > 0 ? this.remainingDv / a : Infinity;
      const dt = Math.min(interval, untilDry);
      const before = this.attitude.orientation.clone();
      // Reserve the final powered step for the main drive. On coast, fire
      // the last partial RCS pulse even if a full step would empty the tanks.
      const canSteer = !departing && this.propellant > 0
        && (!a || this.propellant > dt * (this.attitude.maxFlow + this.mass * a / impulsePerKg));
      const steerDt = canSteer && !a ? Math.min(dt, this.propellant / this.attitude.maxFlow) : dt;
      const target = this.heading === 'manual' && !this.pilot?.active ? this.manualTarget : this.aim;
      const launch = departing?.launchAcceleration(dt);
      if (departing && launch) departing.recoil(this, launch, dt / 2);
      if (!canSteer) primary = undefined;
      else if (this.thermal.limited) primary = this.driveMixer(thrustN, this.mass);
      const burn = assistedBurn(this, primary, thrustN, this.mass, this.propellant, this.thermal, this.brakeDoors, dt);
      const { mixer } = burn;
      this.attitude.step(steerDt, target, this.properties.inertia, canSteer, observe, mixer);
      this.mixedThrustN = mixer ? thrustN : 0;
      const steeringFlow = this.attitude.rcsFlow;
      if (steerDt < dt) this.attitude.step(dt - steerDt, target, this.properties.inertia, false);
      const middle = before.clone().slerp(this.attitude.orientation, .5);
      // Unequal canted brakes produce a net transverse force. Rotate the whole
      // impulse together and keep the separate launch reaction out of drive Δv.
      const thrust = new Vector3(0, 0, a * this.axialFraction);
      if (mixer) thrust.addScaledVector(this.attitude.driveLateral, 1 / this.mass);
      const driveAccel = thrust.length();
      thrust.applyQuaternion(middle);
      if (launch) thrust.addScaledVector(launch, -DROPSHIP_MASS_KG / this.mass);
      const sinceEpoch = this.elapsed - this.elapsedAtEpoch;
      const bodies = this.field(this.epoch + (sinceEpoch + dt) / DAY_SECONDS);
      const fraction = advanceOrbit(this, dt, this.sources, bodies, thrust);
      const flown = fraction * dt;
      const opening = this.brakesSelected || burn.deploy || this.attitude.assistBrakeN > 0;
      this.brakeDoors = advanceDoors(this, this.brakeDoors, flown, opening);
      if (this.impact) {
        this.attitude.orientation.copy(before.slerp(this.attitude.orientation, fraction));
        this.demand = 0;
      }
      this.bow.set(0,0,1).applyQuaternion(this.attitude.orientation);
      const end = fraction === 1 ? bodies : this.field(this.epoch + (sinceEpoch + flown) / DAY_SECONDS);
      if (this.kite && !this.kite.impact) {
        const kiteThrust = new Vector3(0, 0, -this.bay.acceleration).applyQuaternion(this.kite.orientation);
        const kiteFraction = advanceOrbit(this.kite, flown, this.sources, end, kiteThrust);
        this.kite.attitude.step(flown * kiteFraction, this.bow, KITE_INERTIA, false);
      }
      for (const craft of this.dropships) {
        if (!craft) continue;
        if (craft.impact) {
          craft.followImpact(end);
          continue;
        }
        const push = craft === departing ? launch : undefined;
        const dropFraction = advanceOrbit(craft, flown, this.sources, end, push);
        if (push) {
          // A surface strike can cut the guide stroke short inside a substep.
          // Remove the unused part of the carrier's reaction impulse.
          if (dropFraction < 1) {
            const unused = flown * (1 - dropFraction);
            const ratio = DROPSHIP_MASS_KG / this.mass;
            this.velocity.addScaledVector(push, ratio * unused);
            this.position.addScaledVector(push, ratio * unused ** 2 / 2);
          }
          craft.recoil(this, push, flown * dropFraction - dt / 2);
        }
        craft.step(flown * dropFraction, craft !== departing);
        craft.followImpact(end, this.sources, dropFraction);
        if (craft === departing && craft.clearOf(this)) this.departing = null;
      }
      // Solve dm/dt = -ma/(impulse per kg) - R for constant deck acceleration and mean RCS flow R.
      const gross = grossThrust(this, thrustN, this.attitude.assistBrakeN);
      const x = gross / this.mass * flown / impulsePerKg;
      const loss = -Math.expm1(-x);
      const jets = steeringFlow * Math.min(flown, steerDt);
      const total = this.mass * loss + jets * (x > 0 ? loss / x : 1);
      this.thermal.step(flown > 0 ? Math.max(0, total - jets) * impulsePerKg / flown : 0, flown);
      // A final pulse's mass-to-time conversion can leave a few ulps of fuel.
      const left = this.propellant - total;
      this.propellant = flown >= untilDry || left <= 4 * Number.EPSILON * this.propellant ? 0 : left;
      this.rcsPropellant += jets;
      expelled += jets;
      const carried = this.carriedKg;
      this.bay.step(flown, this.departure());
      const payloadChanged = carried !== this.carriedKg;
      if (total || payloadChanged) this.updateMass(payloadChanged);
      if (!this.propellant) this.demand = 0;
      this.spentDv += driveAccel * flown;
      this.sources = end;
      if (this.pilot) {
        const next = this.navBody(this.pilot.target.name);
        if (next) this.pilot.target = next;
        if (!next || this.impact || !this.propellant || this.driveLocked) this.stopNavigation();
      }
      this.elapsed += flown;
      seconds -= dt;
      this.record();
    }
    if (this.route) this.routeStep();
    this.steeringFlow = expelled / duration;
  }
}
