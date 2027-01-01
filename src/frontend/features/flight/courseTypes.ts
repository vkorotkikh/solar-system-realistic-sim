import type { Vector3 } from 'three';

/** Positions in the inertial axes of the Mars flight model, relative to Mars in metres. */
export interface CoursePoint {
  time: number; // simulated seconds from report
  position: Vector3;
  referenceCentre?: Vector3; // reference at the same time, including its acceleration
  mapCentre?: Vector3; // when the hazard differs from the Orbit map centre
}

export interface CourseReference {
  name: string;
  centre: Vector3; // at report time
  velocity: Vector3;
  radius: number;
}

export interface CourseHazard {
  body: CourseReference;
  time: number; // seconds until predicted contact, or closest approach for proximity
  clearance: number; // minimum metres above physical surface, zero on contact
  kind: 'impact' | 'proximity';
}

export interface CourseForecast {
  elapsed: number;
  horizon: number;
  mode: 'coast' | 'hold' | 'route';
  guided?: boolean;
  coastImpact?: string; // local two-body estimate, separate from the timed forecast
  reference: CourseReference; // hazard body if any, otherwise navigation reference
  path: CoursePoint[];
  hazard?: CourseHazard;
  unavailable?: string; // why an avoidance maneuver could not be offered
  alternative?: {
    burn?: { yaw: number; pitch: number; delay: number; duration: number; gravityG: number };
    action: string; // concise instructions feasible with the existing controls
    path: CoursePoint[];
    direction: Vector3 | null; // inertial unit vector for initial steering, null if just coast
    clearance: number; // minimum distance to the threatening body's surface in metres
  };
}
