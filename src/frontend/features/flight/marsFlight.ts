import { Euler, Matrix3, Quaternion, Vector3 } from 'three';
import { AU_M, DAY_SECONDS, G_SI, MAJOR_BODY_IDS } from '../../../constants';
import type { CatalogBody } from '../../../sim/catalog';
import type { SolarSystemModel } from '../../../sim/solarSystemModel';
import ship from '../../../../backend/shipyard/Martian/battlecruiser-heavy-v3/flight.json';
import { createDamage, type DamageShot, type DamageState } from '../../../../backend/shipyard/Martian/assault-carrier/damage.mjs';
import { Attitude, type SteeringObserver } from './attitude';
import { steeringOutput } from './rcsPhysics';
import { arsia, carrierStructure, driveImpulsePerKg, DROPSHIP_MASS_KG, DROPSHIP_STATIONS, type FlightVehicle } from './vehicles';
import { Dropship } from './dropshipDynamics';
import { DriveThermal } from './thermal';
import { BayDynamics, KITE, type BayAction } from './bayDynamics';
import { crewMassKg, massProperties } from './massProperties';
import { apparentGravity } from './interior/crew';
import { FlightDirector, type NavBody, type PilotMode } from './guidance';
import { approachRadius } from './orbitTarget';

export { ship };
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

type Orbiter = { position: Vector3; velocity: Vector3; impact: string | null; trail: Vector3[] };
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

function acceleration(position: Vector3, sources: Source[]) {
  const result = new Vector3();
  const d = new Vector3();
  for (const { centre, mu, radius } of sources) {
    d.subVectors(centre, position);
    result.addScaledVector(d, mu / Math.max(d.length(), radius) ** 3);
    // The origin moves with Mars. Subtract the acceleration of that origin.
    if (centre.lengthSq()) result.addScaledVector(centre, -mu / centre.length() ** 3);
  }
  return result;
}

// Intersect a whole relative step. A fast crossing can have both endpoints above the surface.
function contact(start: Vector3, end: Vector3, radius: number) {
  const delta = end.sub(start);
  const c = start.lengthSq() - radius * radius;
  if (c <= 0) return 0;
  const b = start.dot(delta);
  const discriminant = b * b - delta.lengthSq() * c;
  if (b >= 0 || discriminant < 0) return Infinity;
  return c / (Math.sqrt(discriminant) - b);
}

// Velocity Verlet, using the same moving gravity sources and swept contact test for each hull.
function advanceOrbit(craft: Orbiter, dt: number, from: Source[], to: Source[], thrust = new Vector3()) {
  const { position, velocity } = craft;
  const vHalf = velocity.clone().addScaledVector(acceleration(position, from).add(thrust), dt / 2);
  const next = position.clone().addScaledVector(vHalf, dt);
  let fraction = 1;
  for (let i = 0; i < to.length; i++) {
    const hit = contact(position.clone().sub(from[i].centre), next.clone().sub(to[i].centre), to[i].radius);
    if (hit <= fraction) {
      fraction = hit;
      craft.impact = to[i].name;
    }
  }
  position.lerp(next, fraction);
  if (craft.impact) velocity.addScaledVector(vHalf.sub(velocity), 2 * fraction);
  else velocity.copy(vHalf).addScaledVector(acceleration(next, to).add(thrust), dt / 2);
  return fraction;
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
  readonly damage?: DamageState;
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
  /** Signed axial command in g. Never queue a burn during dropship separation. */
  get demand() { return this.commandedG; }
  set demand(g: number) { this.commandedG = this.departing === null && !this.driveOffline ? g : 0; }
  get driveOffline() { return this.damage?.thrust === 0; }
  brakeDoors = 0;

  get brakeMaxG() { return this.vehicle.brakes?.maxG ?? 0; }
  get brakesSelected() { return this.demand < 0 && this.brakeMaxG > 0; }

  setBrakes(enabled: boolean) {
    if (!this.brakeMaxG || this.impact || !this.propellant || this.driveLocked) return;
    this.stopNavigation();
    this.demand = enabled ? -this.brakeMaxG : 0;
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
    this.thermal = new DriveThermal(vehicle);
    if (vehicle.id === 'scirocco') this.damage = createDamage();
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

  /** Apply a fictional drill impulse at the breach, in the hull's metre frame. */
  simulateHit(shot: DamageShot) {
    if (!this.damage || this.impact || this.driveLocked) return null;
    const event = this.damage.impact(shot);
    if (!event) return null;
    const impulse = new Vector3().fromArray(event.direction).setLength(event.energy * (event.kind === 'blast' ? 16e6 : 7e6));
    const arm = new Vector3().fromArray(event.entry).sub(this.properties.com);
    const { angularMomentum, omega, orientation } = this.attitude;
    const { inertia } = this.properties;
    angularMomentum.copy(omega).applyMatrix3(inertia).add(arm.cross(impulse));
    omega.copy(angularMomentum).applyMatrix3(inertia.clone().invert());
    this.velocity.addScaledVector(impulse.applyQuaternion(orientation), 1 / this.mass);
    // The boat shares the hit impulse until its wreckage separates.
    if (event.parts.some(part => part.kind === 'dropship' && part.health === 0)) this.updateDropshipMass();
    if (this.driveOffline) {
      this.stopNavigation();
      this.demand = 0; // Repair must never restart a dead drive automatically.
    } else this.guide();
    return event;
  }

  repairDamage() {
    if (!this.damage) return;
    const replaceBoat = this.dropships.some((_, i) => this.dropDamage(i) === 'destroyed');
    this.damage.reset();
    if (replaceBoat) this.updateDropshipMass();
    this.guide(); // Remove any autopilot throttle compensation even while paused.
  }

  // Equalized tank manifold. A full breach vents a full load in half an hour.
  get leakKgS() {
    return this.damage && this.propellant && !this.impact ? this.vehicle.propellantKg * this.damage.tankLeak / 1800 : 0;
  }

  /** Sandbox refill at the current position, velocity and spin. A dry ship stays on coast. */
  refillPropellant() {
    if (this.impact || this.propellant >= this.vehicle.propellantKg) return;
    this.propellant = this.vehicle.propellantKg;
    this.updateMass(false);
    const { angularMomentum, omega } = this.attitude;
    angularMomentum.copy(omega).applyMatrix3(this.properties.inertia);
  }

  navBody(name: string): NavBody | undefined {
    const body = this.sources.find(b => b.name === name);
    if (body) return body.velocity ? body as NavBody : { ...body, velocity: new Vector3() };
  }

  startNavigation(name: string, mode: PilotMode = 'orbit') {
    const target = this.navBody(name);
    if (!target || name === 'Sun' || !(target.mu > 0) || this.impact || !this.propellant || this.driveLocked || this.driveOffline) return;
    const same = this.pilot?.target.name === name ? this.pilot : null;
    this.pilot = Object.assign(new FlightDirector(target, mode), {
      trail: same?.trail ?? [], kiteTrail: same?.kiteTrail ?? [],
      dropTrails: same?.dropTrails ?? this.dropships.map(() => []),
    });
    this.holdAttitude();
    this.guide();
  }

  stopNavigation() {
    if (this.pilot?.complete) this.pilot.stop();
    if (!this.pilot?.active) return;
    this.pilot.stop();
    this.demand = 0;
    this.holdAttitude();
  }

  private guide() {
    if (!this.pilot?.active) return;
    if (this.driveOffline) return this.stopNavigation();
    const { standardGravity } = this.vehicle;
    const command = this.pilot.update({
      position: this.position, velocity: this.velocity, bow: this.bow, omega: this.attitude.omega.length(),
      gravity: acceleration(this.position, this.sources), elapsed: this.elapsed,
      maxAccel: this.sustainedGravity * standardGravity, cruiseAccel: this.cruiseG * standardGravity,
      remainingDv: this.remainingDv, turnSeconds: 220 / Math.sqrt(Math.max(.01, this.damage?.attitude ?? 1)),
      bodies: this.sources.map(b => b.velocity ? b as NavBody : { ...b, velocity: new Vector3() }),
    });
    if (command) this.aim.copy(command.direction);
    else this.holdAttitude();
    // Guidance orders delivered acceleration. Allow it to compensate for
    // lost drive authority up to the reduced sustained limit.
    const output = this.damage?.thrust ?? 1;
    this.demand = command && output ? command.acceleration / standardGravity / output : 0;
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
    const net = acceleration(this.position, this.sources).addScaledVector(this.bow, this.axialFraction * this.thrust(0) / this.mass);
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
    // Transverse components cancel, but the full nozzle impulse costs propellant and heat.
    const g = this.brakesSelected ? Math.min(this.brakeMaxG, -this.demand) / -this.axialFraction
      : Math.min(this.vehicle.maxGravityG, Math.max(0, this.demand));
    return this.mass * this.vehicle.standardGravity * g;
  }
  private thrust(dt: number) {
    if (this.brakesSelected && this.brakeDoors < 1) return 0;
    return this.thermal.limit(this.requestedThrust, dt) * (this.damage?.thrust ?? 1);
  }
  get driveLimit() {
    if (this.brakesSelected && this.brakeDoors < 1) return null;
    if (this.thrust(0) >= this.requestedThrust) return null;
    if (this.damage && this.damage.thrust < 1) return 'damage';
    return this.thermal.limited ? 'thermal' : 'rated';
  }
  get sustainedGravity() {
    const { maxGravityG, standardGravity } = this.vehicle;
    return Math.min(maxGravityG, this.thermal.sustainableN / this.mass / standardGravity) * (this.damage?.thrust ?? 1);
  }
  get nozzleThrust() { return this.thrust(0); }
  get axialG() { return this.nozzleThrust * this.axialFraction / this.mass / this.vehicle.standardGravity; }
  get gravity() { return Math.max(0, this.axialG); }
  get brakingG() { return Math.max(0, -this.axialG); }
  get propellantFlow() { return this.thrust(0) / driveImpulsePerKg(this.vehicle); }
  // A breach reduces the useful delta-v even during a continuous full burn.
  get remainingDv() {
    const impulse = driveImpulsePerKg(this.vehicle);
    const leak = this.leakKgS;
    if (!leak) return this.driveOffline ? 0 : impulse * Math.log1p(this.propellant / this.emptyKg);
    const a = this.sustainedGravity * this.vehicle.standardGravity;
    return a * this.timeToDry(a, impulse, leak);
  }

  get endurance() {
    return this.timeToDry(this.nozzleThrust / this.mass, driveImpulsePerKg(this.vehicle), this.leakKgS);
  }

  // Solve dm/dt = −k m − leak for constant deck acceleration. The final
  // interval can now end partway through a coast as well as a burn.
  private timeToDry(a: number, impulse: number, leak: number) {
    if (!leak) return a > 0 ? impulse * Math.log1p(this.propellant / this.emptyKg) / a : Infinity;
    const k = a / impulse;
    return k ? Math.log1p(k * this.propellant / (k * this.emptyKg + leak)) / k : this.propellant / leak;
  }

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
    return !this.impact && this.demand === 0 && this.attitude.omega.length() < .0015 && this.turnRemaining < .035;
  }

  get baySafe() { return this.vehicle.hasHangar && this.steadyCoast; }
  get departingDrop() { return this.departing; }
  get driveLocked() { return this.bay.requiresCoast || this.departing !== null; }
  get dropSafe() {
    return this.dropships.some((_, i) => this.canLaunchDrop(i));
  }

  dropDamage(index: number): 'destroyed' | 'disabled' | 'damaged' | undefined {
    if (!this.damage || this.dropships[index] !== null) return;
    const health = this.damage.dropHealth(index);
    if (health === 0) return 'destroyed';
    if (!this.damage.canLaunch(index)) return 'disabled';
    if (health < 1) return 'damaged';
  }

  private launchBlock(index: number): string | undefined {
    if (!this.dropships.length) return 'This ship has no dropships.';
    if (!Number.isInteger(index) || index < 0 || index >= this.dropships.length) return 'Invalid dropship berth.';
    if (this.dropships[index]) return 'This dropship has already launched.';
    const damage = this.dropDamage(index);
    if (damage === 'destroyed' || damage === 'disabled') return `This dropship is ${damage}. Repair the ship first.`;
    if (this.departing !== null) return 'Wait for the departing dropship to clear.';
    if (this.pilot?.active) return 'Disengage the pilot before launch.';
    if (this.driveLocked || !this.steadyCoast) return 'Cut thrust and steady the ship first.';
  }

  canLaunchDrop(index: number) { return this.launchBlock(index) === undefined; }

  launchDrop(index: number): string | undefined {
    const blocked = this.launchBlock(index);
    if (blocked) return blocked;
    this.holdAttitude();
    const craft = new Dropship(this, index);
    this.dropships[index] = craft;
    this.damage?.setLaunched(index, true);
    this.selectedDrop = this.departing = index;
    this.sampleDrop(craft, index);
    this.updateDropshipMass();
  }

  private updateDropshipMass() {
    const released = this.dropships.map((craft, i) => !!craft || this.dropDamage(i) === 'destroyed');
    this.massModel = { ...this.vehicle, ...carrierStructure(released) };
    this.updateMass(true);
  }

  operateBay(action: BayAction) {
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
    const attitude = new Attitude(this.bow);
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
    const thrust = new Vector3(0, 0, free ? -this.bay.acceleration : this.axialG * this.vehicle.standardGravity);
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
    this.sources = this.field(julianDate);
    if (this.pilot) {
      const { target, active, mode, orbit, trail, kiteTrail, dropTrails } = this.pilot;
      const next = this.navBody(target.name);
      if (!next) {
        this.stopNavigation();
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
          if (active) this.startNavigation(next.name, mode);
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
      this.target();
      const angle = this.turnRemaining;
      // The velocity bearing for prograde and retrograde changes fastest near
      // departure and reversal. Re-sample after at most 0.5% of current speed.
      const tracking = this.heading === 'prograde' || this.heading === 'retrograde';
      const accel = this.requestedThrust / this.mass;
      const relativeSpeed = this.pilot ? this.velocity.distanceTo(this.pilot.target.velocity) : this.velocity.length();
      const bearingStep = tracking && accel ? Math.max(.05, .005 * relativeSpeed / accel) : Infinity;
      const brakes = this.vehicle.brakes;
      const opening = this.brakesSelected;
      // Split even a fast-forward step at full travel. No impulse through closed armor.
      const toOpen = brakes && opening && this.brakeDoors < 1
        ? (1 - this.brakeDoors) * brakes.travelSeconds : Infinity;
      const departing = this.departing === null ? null : this.dropships[this.departing];
      const interval = Math.min(seconds, toOpen, bearingStep, this.bay.secondsToEvent,
        departing?.secondsToEvent ?? Infinity, angle > .01 || this.attitude.omega.length() > .01 ? .5 : 5);
      const a = this.thrust(interval) / this.mass;
      const leak = this.leakKgS;
      const untilDry = this.timeToDry(a, impulsePerKg, leak);
      const dt = Math.min(interval, untilDry);
      const before = this.attitude.orientation.clone();
      // Reserve the last partial burn for the main drive. No angular impulse without propellant.
      const authority = this.damage?.attitude ?? 1;
      const canSteer = !departing && this.propellant > dt * (this.attitude.maxFlow * authority + this.mass * a / impulsePerKg + leak);
      const target = this.heading === 'manual' && !this.pilot?.active ? this.manualTarget : this.aim;
      const launch = departing?.launchAcceleration(dt);
      if (departing && launch) departing.recoil(this, launch, dt / 2);
      this.attitude.step(dt, target, this.properties.inertia, canSteer, observe, authority);
      const middle = before.clone().slerp(this.attitude.orientation, .5);
      const axial = a * this.axialFraction;
      const thrust = new Vector3(0,0,axial).applyQuaternion(middle);
      if (launch) thrust.addScaledVector(launch, -DROPSHIP_MASS_KG / this.mass);
      const sinceEpoch = this.elapsed - this.elapsedAtEpoch;
      const bodies = this.field(this.epoch + (sinceEpoch + dt) / DAY_SECONDS);
      const fraction = advanceOrbit(this, dt, this.sources, bodies, thrust);
      const flown = fraction * dt;
      if (brakes) {
        const travel = flown / brakes.travelSeconds;
        this.brakeDoors = opening ? (flown >= toOpen ? 1 : Math.min(1, this.brakeDoors + travel))
          : Math.max(0, this.brakeDoors - travel);
      }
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
      // Only mass that actually went through the main drive contributes heat.
      const x = a * flown / impulsePerKg;
      const loss = -Math.expm1(-x);
      const jets = this.attitude.rcsFlow * flown;
      const vented = leak * flown;
      const total = this.mass * loss + (jets + vented) * (x > 0 ? loss / x : 1);
      this.thermal.step(flown > 0 ? Math.max(0, total - jets - vented) * impulsePerKg / flown : 0, flown);
      this.damage?.step(flown);
      this.propellant = flown >= untilDry ? 0 : Math.max(0, this.propellant - total);
      this.rcsPropellant += jets;
      expelled += jets;
      const carried = this.carriedKg;
      this.bay.step(flown, this.departure());
      const payloadChanged = carried !== this.carriedKg;
      if (total || payloadChanged) this.updateMass(payloadChanged);
      if (!this.propellant) this.demand = 0;
      this.spentDv += Math.abs(axial) * flown;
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
    this.steeringFlow = expelled / duration;
  }
}
