import { solvedLeg, twoBodyState } from './tripTrack';

export type TransferSelection =
  | { kind: 'empty' | 'illustrative' | 'multiple' | 'unavailable' }
  | {
      kind: 'solved';
      fromId: string;
      toId: string;
      departJd: number;
      arriveJd: number;
      /** Geometric heliocentric ecliptic J2000 state in AU and AU/day, or null outside the leg. */
      at(jdTdb: number): ReturnType<typeof twoBodyState> | null;
    };

/** Take one snapshot per plot. A marker or camera can seek it without advancing a separate clock. */
export function selectTransfer(route: unknown, drawable = true): TransferSelection {
  if (route == null) return { kind: 'empty' };
  if (typeof route !== 'object' || !('legs' in route) || !Array.isArray(route.legs)) return { kind: 'unavailable' };
  if (!route.legs.length) return { kind: 'empty' };
  if (!drawable) return { kind: 'unavailable' };
  if (route.legs.length > 1) return { kind: 'multiple' };

  const raw: unknown = route.legs[0];
  if (!raw || typeof raw !== 'object') return { kind: 'unavailable' };
  // The local planner and Trip Assistant intentionally supply only endpoints.
  if ('startPosition' in raw && 'endPosition' in raw && !('stateContract' in raw)
    && !('departureVelocityApprox' in raw) && !('arrivalVelocityApprox' in raw)) {
    return { kind: 'illustrative' };
  }
  const leg = solvedLeg(raw);
  if (!leg) return { kind: 'unavailable' };
  const { fromId, toId, departureJd: departJd, arrivalJd: arriveJd, startPosition, departureVelocityApprox } = leg;
  return {
    kind: 'solved', fromId, toId, departJd, arriveJd,
    at(jdTdb) {
      if (!Number.isFinite(jdTdb) || jdTdb < departJd || jdTdb > arriveJd) return null;
      try {
        return twoBodyState(startPosition, departureVelocityApprox, jdTdb - departJd);
      } catch (error) {
        // A failed seek must not interrupt the simulation's render loop.
        if (error instanceof RangeError) return null;
        throw error;
      }
    },
  };
}
