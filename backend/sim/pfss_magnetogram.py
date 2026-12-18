"""Potential Field Source Surface (PFSS) magnetogram solver.

Implements the Altschuler-Newkirk (1969) PFSS model:
  - Ingests GONG synoptic magnetograms (FITS) or generates synthetic ones
  - Decomposes Br(θ, φ) into spherical harmonics up to ℓ_max
  - Solves the potential field between photosphere (r=R☉) and source surface (r=2.5 R☉)
  - Traces field lines via RK4 integration, classifying open vs closed topology

References:
  Altschuler & Newkirk (1969), Solar Physics 9, 131
  Schatten, Wilcox & Ness (1969), Solar Physics 6, 442
"""

from __future__ import annotations

import base64
import copy
import hashlib
import json
import math
import threading
import time
from collections import OrderedDict
from dataclasses import asdict, dataclass
from typing import Any, Literal

import numpy as np

from astropy.time import Time, TimeDelta

from . import gong_magnetogram as gong
from .magnetogram_grid import MagnetogramGrid, equal_area_sine_latitude_grid
from .pfss_tracing import safe_norm, trace_field, trace_field_batch
from .pfss_evaluation import StreamingPFSS, schmidt_latitude_design
from .solar_active_regions import (
    BIPOLE_FIELD_GAUSS,
    CYCLE_25_START_JD,
    CYCLE_DAYS,
    J2000_JD,
    ActiveRegionSeed,
    build_active_regions,
    region_lifetime,
    region_polarity_dirs,
)
from .solar_frames import observed_carrington_geometry_frame, synthetic_geometry_frame
from .solar_time import (
    CARRINGTON_MEAN_SYNODIC_PERIOD_DAYS,
    CARRINGTON_ROTATION_1_EPOCH_JD_TT,
    CARRINGTON_SIDEREAL_ROTATION_RATE_DEG_PER_DAY,
    mean_carrington_rotation_range_jd_tdb,
    mean_carrington_rotation_number_from_jd_tdb,
    provider_carrington_state_from_crnow,
)
from .spherical_harmonics import (
    HARMONIC_CONVENTION_VERSION,
    schmidt_azimuthal_factor,
    schmidt_legendre,
    schmidt_legendre_with_theta_derivative,
)

# ─── Physical Constants ────────────────────────────────────────────────────────

SOURCE_SURFACE_RADII = 2.5        # Standard PFSS source surface
# Compatibility aliases. New code should import the scale/period-explicit names
# from ``solar_time``.
CARRINGTON_EPOCH_JD = CARRINGTON_ROTATION_1_EPOCH_JD_TT
CARRINGTON_PERIOD_DAYS = CARRINGTON_MEAN_SYNODIC_PERIOD_DAYS
GOLDEN_ANGLE = math.pi * (3.0 - math.sqrt(5.0))  # For Fibonacci spiral seeding

WSA_MODEL_VERSION = "wsa_inspired_v1"
WSA_CALIBRATION_STATUS = "unvalidated"


def _wsa_provider_feature_evidence() -> dict[str, object]:
    """Return bounded provider-feature evidence without a speed claim."""

    return {
        "status": "bounded_retained_epoch_feature_match",
        "corpus": "nso-gong-zqs-wsa-v6.2-20261012T1744",
        "evidence_scope": "topology_expansion_boundary_features_only",
        "observation_sha256": (
            "e405550e1f8844bf5556419e7137aa6eb9bce79e0292a628df2c1ece28872ee8"
        ),
        "provider_wsa_sha256": (
            "5b8f1da9e8bcf057b1c86ecd80207166e3362e1ecb92db7a54499ec7bf192035"
        ),
        "provider": (
            "NASA/CCMC WSA_V6.2 FILELIST mrzql matched by epoch, rotation, "
            "and left edge to retained NSO/GONG zqs"
        ),
        "scope": "topology, expansion, and boundary-feature agreement at one retained epoch",
        "independent_speed_output_available": False,
        "current_input_certified": False,
        "operational_forecast_validated": False,
        "excluded_claims": (
            "independent speed calibration",
            "operational WSA equivalence",
            "SCS equivalence",
            "1-AU wind forecast accuracy",
            "live-provider availability",
            "solar-cycle generalization",
            "scene-coordinate rendering",
        ),
    }
WSA_LOOKUP_MAX_CELL_DIAGONALS = 2.0
WSA_RADIAL_FIELD_FLOOR = 1e-15

def _clamp(value: float, lower: float, upper: float) -> float:
    if not all(math.isfinite(item) for item in (value, lower, upper)):
        raise ValueError("clamp inputs must be finite")
    return min(upper, max(lower, value))


# ─── Carrington Rotation ───────────────────────────────────────────────────────

def carrington_rotation_number(jd: float) -> int:
    """Return a mean Carrington rotation search hint for an explicit JDTDB."""

    return mean_carrington_rotation_number_from_jd_tdb(jd)


def carrington_rotation_jd_range(cr: int) -> tuple[float, float]:
    """Return mean ``(start_jd_tdb, end_jd_tdb)`` compatibility boundaries."""

    return mean_carrington_rotation_range_jd_tdb(cr)


# ─── Synthetic Magnetogram ────────────────────────────────────────────────────

def _synthetic_spot(
    vectors: np.ndarray,
    direction: tuple[float, float, float],
    width: float,
    cell_area_sr: np.ndarray,
) -> np.ndarray:
    """Sample one polarity while conserving its solid-angle integral.

    Use exp(-2(1-cos beta)/width²) from Baumann et al. (2004), eqs. 4–5,
    https://www.aanda.org/articles/aa/pdf/2004/42/aa1024.pdf#page=2.
    Retain the simulator's own width and nominal field strength.
    """
    # Shift the exponent by a constant that cancels in normalization. Even
    # when all centers miss a narrow spot, its largest sample is then one.
    profile = np.einsum("ijk,k->ij", vectors, direction)
    profile -= profile.max()
    profile *= 2.0 / width**2
    np.exp(profile, out=profile)

    # Integrate over 2π d(cos beta) analytically. The sampled integral
    # weights each row's longitude sum by the solid angle of one pixel.
    target_sr = -math.pi * width**2 * math.expm1(-4.0 / width**2)
    profile *= target_sr / (profile.sum(axis=1) @ cell_area_sr)
    return profile


def synthetic_magnetogram(
    activity: float,
    jd: float,
    n_lat: int = 180,
    n_lon: int = 360,
    *,
    grid: MagnetogramGrid | None = None,
    active_regions: tuple[ActiveRegionSeed, ...] | None = None,
) -> np.ndarray:
    """Generate a synthetic photospheric Br map from activity index.

    Produces a dipole + quadrupole + octupole field with activity-dependent
    amplitudes, plus the same persistent active regions used by coronal features.
    Each bipole contributes zero signed flux on the supplied grid. Opposite
    spots can cancel where they overlap. The background is sampled unchanged.
    Defaults to equal-area sine-latitude centers. An explicit grid supplies
    both coordinates and dimensions, overriding n_lat and n_lon.
    Activity and JDTDB must be finite; finite activity saturates to [0, 1].
    """
    activity = float(activity)
    if not math.isfinite(activity):
        raise ValueError("activity must be finite")
    if not math.isfinite(jd):
        raise ValueError("jd must be finite")
    activity = _clamp(activity, 0.0, 1.0)
    if grid is None:
        grid = equal_area_sine_latitude_grid(n_lat, n_lon)
    theta = np.arccos(grid.mu)
    phi = grid.phi_rad
    theta_grid, phi_grid = np.meshgrid(theta, phi, indexing="ij")
    cos_theta = np.cos(theta_grid)
    sin_theta = np.sin(theta_grid)

    # Dipole, dominant at solar minimum and weaker at maximum. Its axis turns
    # through the equator once per cycle, so the polar field reverses near each
    # maximum. Each minimum's north polar field matches the incoming cycle's
    # northern leaders: positive for cycle 25 (2020), negative for 24 and 26.
    dipole = 5.0 * (1.0 - activity * 0.6)  # Gauss
    axis_tilt = math.pi * (jd - CYCLE_25_START_JD) / CYCLE_DAYS
    g10 = dipole * math.cos(axis_tilt)
    br = g10 * cos_theta

    # Equatorial part g_1^1, largest while the axis crosses the equator.
    g11 = dipole * math.sin(axis_tilt)
    tilt_phase = (
        math.radians(CARRINGTON_SIDEREAL_ROTATION_RATE_DEG_PER_DAY)
        * (jd - J2000_JD)
    ) % math.tau
    br += g11 * sin_theta * np.cos(phi_grid - tilt_phase)

    # Quadrupole: g_2^0
    g20 = 2.5 * activity
    br += g20 * (3.0 * cos_theta**2 - 1.0) * 0.5

    # Octupole: g_3^0
    g30 = 1.5 * activity**2
    br += g30 * (5.0 * cos_theta**3 - 3.0 * cos_theta) * 0.5

    vectors = np.stack((sin_theta * np.cos(phi_grid), sin_theta * np.sin(phi_grid), cos_theta), axis=-1)
    cell_area_sr = grid.area_weights * (math.tau / phi.size)
    for region in build_active_regions() if active_regions is None else active_regions:
        envelope, _, _ = region_lifetime(region, jd)
        if envelope <= 0 or activity <= 0:
            continue
        _, negative, positive, _, _ = region_polarity_dirs(region, jd)
        strength = BIPOLE_FIELD_GAUSS * region.strength * activity * envelope
        width = max(math.radians(2), region.separation_rad * .7)
        br += strength * (
            _synthetic_spot(vectors, positive, width, cell_area_sr)
            - _synthetic_spot(vectors, negative, width, cell_area_sr)
        )

    return br


def _clamp_arr(arr: np.ndarray, lo: float, hi: float) -> np.ndarray:
    return np.clip(arr, lo, hi)


# ─── Spherical Harmonic Decomposition ─────────────────────────────────────────

def _associated_legendre(lmax: int, cos_theta: np.ndarray) -> dict[tuple[int, int], np.ndarray]:
    """Legacy delegate for the shared Schmidt quasi-normalized basis."""
    return schmidt_legendre(lmax, cos_theta)


def decompose_spherical_harmonics(
    br_map: np.ndarray,
    lmax: int = 15,
    *,
    grid: MagnetogramGrid,
    condition_limit: float = 1e6,
) -> tuple[np.ndarray, np.ndarray]:
    """Fit real Schmidt harmonics on explicitly supplied pixel centers.

    Uniform-longitude Fourier amplitudes are fitted in latitude by area-
    weighted least squares (NumPy SVD, no normal equations). Each design's
    2-norm condition number must be finite and <= condition_limit. The m=0
    fit includes the monopole; flux-balance policy is outside this projection.
    The solve does not use this: above degree ~40 on real maps it collapses
    despite the gate (see project_spherical_harmonics and ADR 0007).
    """
    br_map = grid.validate_map(br_map)
    # Validate degree before dimensions/allocation; retain the existing SVD gate.
    schmidt_latitude_design(lmax, 0, grid.mu[:1])
    n_lat, n_lon = br_map.shape
    if n_lat < lmax + 1 or n_lon < 2 * lmax + 1:
        raise ValueError("grid undersamples the requested harmonic degree")
    if not np.isfinite(condition_limit) or condition_limit < 1:
        raise ValueError("condition_limit must be finite and >= 1")
    g_lm = np.zeros((lmax + 1, lmax + 1))
    h_lm = np.zeros((lmax + 1, lmax + 1))
    sqrt_weight = np.sqrt(grid.area_weights)
    for m in range(lmax + 1):
        design = schmidt_latitude_design(lmax, m, grid.mu)
        weighted = design * sqrt_weight[:, None]
        # Factor 2 extracts real Fourier amplitudes for m>0; it is not an
        # extra Schmidt normalization applied to the recovered coefficients.
        factor = (1 if m == 0 else 2) / n_lon
        rhs = np.column_stack((br_map @ np.cos(m * grid.phi_rad),
                               br_map @ np.sin(m * grid.phi_rad))) * factor
        coefficients, _, rank, singular = np.linalg.lstsq(weighted, rhs * sqrt_weight[:, None], rcond=None)
        condition = singular[0] / singular[-1] if singular[-1] > 0 else float('inf')
        if not np.isfinite(condition) or condition > condition_limit:
            raise ValueError(f"latitude design for m={m} has condition {condition:g} above limit {condition_limit:g}")
        if rank != design.shape[1]:
            raise ValueError(f"latitude design for m={m} is rank deficient")
        g_lm[m:, m], h_lm[m:, m] = coefficients.T

    return g_lm, h_lm


def project_spherical_harmonics(
    br_map: np.ndarray,
    lmax: int = 15,
    *,
    grid: MagnetogramGrid,
) -> tuple[np.ndarray, np.ndarray]:
    """Schmidt coefficients by NASA WSA's method (ADR 0007), for 360-column maps.

    Averages the piecewise-constant input over WSA's 2-degree uniform-latitude
    cells (exact area overlap in latitude, adjacent pairs in longitude), then
    sums g_lm = (2l+1)/(4 pi) * sum(Br P_lm cos(m phi) sin(theta) dtheta dphi).
    Nothing is inverted, so there is no condition limit and no monopole/polar-mode
    split: g00 is the map's area mean. This reproduces NASA's product; it does not
    recover a band-limited field exactly (cell averaging attenuates by up to about
    (l * 2 deg)^2 / 24) or supply polar information the input grid lacks.
    """
    br_map = grid.validate_map(br_map)
    schmidt_latitude_design(lmax, 0, grid.mu[:1])
    if br_map.shape[1] != 360:
        raise ValueError("projection requires 360 longitude columns")
    edges = np.linspace(0.0, np.pi, 91)
    theta = (edges[:-1] + edges[1:]) / 2
    mu_upper, mu_lower = np.cos(edges[:-1]), np.cos(edges[1:])
    row_lower = np.minimum(grid.mu_edges[:-1], grid.mu_edges[1:])
    row_upper = np.maximum(grid.mu_edges[:-1], grid.mu_edges[1:])
    overlap = np.clip(
        np.minimum.outer(mu_upper, row_upper) - np.maximum.outer(mu_lower, row_lower),
        0.0, None,
    )
    cells = overlap @ ((br_map[:, 0::2] + br_map[:, 1::2]) / 2) / overlap.sum(axis=1, keepdims=True)
    phi = (grid.phi_rad[0::2] + grid.phi_rad[1::2]) / 2
    weights = np.sin(theta) * (edges[1] - edges[0])
    g_lm = np.zeros((lmax + 1, lmax + 1))
    h_lm = np.zeros((lmax + 1, lmax + 1))
    for m in range(lmax + 1):
        design = schmidt_latitude_design(lmax, m, np.cos(theta))
        scale = (2 * np.arange(m, lmax + 1) + 1) / (2 * phi.size)
        g_lm[m:, m] = ((cells @ np.cos(m * phi)) * weights) @ design * scale
        h_lm[m:, m] = ((cells @ np.sin(m * phi)) * weights) @ design * scale
    return g_lm, h_lm


# ─── PFSS Solver (Altschuler-Newkirk 1969) ────────────────────────────────────

def pfss_solve(
    g_lm: np.ndarray,
    h_lm: np.ndarray,
    lmax: int = 15,
    r_ss: float = SOURCE_SURFACE_RADII,
) -> "PFSSField":
    """Build a PFSS magnetic field evaluator from spherical harmonic coefficients.

    The Altschuler-Newkirk solution gives the potential field between
    r = 1 R☉ (photosphere) and r = r_ss (source surface, default 2.5 R☉),
    with the source-surface boundary condition Btheta = Bphi = 0 at r_ss.
    The radial field remains nonzero in general, allowing radial magnetic
    flux through the source surface. At r=1, Br reconstructs the supplied
    coefficients for degrees 1..lmax (the monopole is excluded).
    """
    return PFSSField(g_lm, h_lm, min(lmax, g_lm.shape[0] - 1), r_ss)


class PFSSField:
    """Evaluates the PFSS potential magnetic field at any point (r, θ, φ)."""

    def __init__(self, g_lm: np.ndarray, h_lm: np.ndarray, lmax: int, r_ss: float):
        self.g = g_lm.copy()
        self.h = h_lm.copy()
        self.lmax = lmax
        self.r_ss = r_ss
        self._streaming = StreamingPFSS(self.g, self.h, lmax, r_ss)
        # Preserve the public coefficient arrays used by scalar callers.
        self.g, self.h = self._streaming.g, self._streaming.h

    def evaluate(self, r: float, theta: float, phi: float) -> tuple[float, float, float]:
        """Evaluate B(r, θ, φ) → (Br, Bθ, Bφ) in spherical coordinates.

        Units match the input coefficient units (typically Gauss for g_lm).
        """
        # Keep scalar and batch coordinate handling identical, including
        # resolved near-pole sine terms at degrees below the legacy cap.
        return tuple(float(v) for v in self._streaming.evaluate(r, theta, phi))

    def evaluate_cartesian(self, x: float, y: float, z: float) -> tuple[float, float, float]:
        """Evaluate B at Cartesian position (x, y, z) in solar radii → (Bx, By, Bz)."""
        r = math.sqrt(x * x + y * y + z * z)
        if r < 0.01:
            return (0.0, 0.0, 0.0)
        theta = math.atan2(math.hypot(x, y), z)
        phi = math.atan2(y, x)

        br, bt, bp = self.evaluate(r, theta, phi)

        # Convert spherical → Cartesian
        sin_t = math.sin(theta)
        cos_t = math.cos(theta)
        sin_p = math.sin(phi)
        cos_p = math.cos(phi)

        bx = sin_t * cos_p * br + cos_t * cos_p * bt - sin_p * bp
        by = sin_t * sin_p * br + cos_t * sin_p * bt + cos_p * bp
        bz = cos_t * br - sin_t * bt

        return (bx, by, bz)

    def _legendre_at_point(
        self,
        cos_t: float,
        sin_t: float,
        plm: dict[tuple[int, int], float],
        dplm: dict[tuple[int, int], float],
    ) -> None:
        """Legacy scalar delegate; sin_t is retained only for call compatibility."""
        values, derivatives = schmidt_legendre_with_theta_derivative(self.lmax, cos_t)
        plm.update({key: float(value) for key, value in values.items()})
        dplm.update({key: float(value) for key, value in derivatives.items()})

    def evaluate_cartesian_batch(self, x: np.ndarray, y: np.ndarray, z: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Evaluate B vectorially at Cartesian positions (x, y, z) in solar radii. Returns (Bx, By, Bz)."""
        r = np.sqrt(x * x + y * y + z * z)
        
        # Avoid division by zero at origin
        r_safe = np.where(r < 0.01, 1.0, r)
        theta = np.arctan2(np.hypot(x, y), z)
        phi = np.arctan2(y, x)
        
        br, bt, bp = self._evaluate_batch(r_safe, theta, phi)
        
        # Zero out origin points
        br = np.where(r < 0.01, 0.0, br)
        bt = np.where(r < 0.01, 0.0, bt)
        bp = np.where(r < 0.01, 0.0, bp)
        
        sin_t = np.sin(theta)
        cos_t = np.cos(theta)
        sin_p = np.sin(phi)
        cos_p = np.cos(phi)
        
        bx = sin_t * cos_p * br + cos_t * cos_p * bt - sin_p * bp
        by = sin_t * sin_p * br + cos_t * sin_p * bt + cos_p * bp
        bz = cos_t * br - sin_t * bt
        
        return bx, by, bz

    def _evaluate_batch(self, r: np.ndarray, theta: np.ndarray, phi: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Exact full-degree evaluation with bounded streaming workspace."""
        return self._streaming.evaluate(r, theta, phi)

    def _legendre_batch(self, cos_t: np.ndarray, sin_t: np.ndarray) -> tuple[dict[tuple[int, int], np.ndarray], dict[tuple[int, int], np.ndarray]]:
        """Legacy batch delegate; sin_t is retained only for call compatibility."""
        return schmidt_legendre_with_theta_derivative(self.lmax, cos_t)


# ─── Field Line Tracer ─────────────────────────────────────────────────────────

def trace_field_lines(
    field: PFSSField,
    n_lines: int = 120,
    max_steps: int = 300,
    step_size: float = 0.02,
    br_map: np.ndarray | None = None,
    *,
    grid: MagnetogramGrid | None = None,
) -> list[dict[str, Any]]:
    """Trace magnetic field lines from the photosphere through the PFSS domain.

    Seeds footpoints using a Fibonacci spiral biased toward high-|Br| regions
    (active regions). Each line is traced outward via RK4 and classified as
    open (reaches source surface), closed (returns to photosphere), or
    indeterminate (no validated boundary crossing).
    """
    lines: list[dict[str, Any]] = []
    safe_n = max(8, min(500, int(n_lines)))

    # Generate seed footpoints
    seeds = _generate_seed_footpoints(safe_n, br_map, grid=grid)
    theta, phi = np.asarray(seeds).T
    starts = 1.005 * _unit_vectors(theta, phi)
    result = trace_field_batch(field, starts, max_steps=max_steps, step_size=step_size, record_arcs=True)

    for idx, (theta_0, phi_0) in enumerate(seeds):
        state = result.states[idx]
        is_open = {"open": True, "closed": False, "indeterminate": None}[state]
        arc = np.round(result.arcs[idx], 4).tolist()
        endpoint_field = result.endpoint_fields[idx]
        residual = result.endpoint_radius_residuals[idx]

        # Convert footpoint to lat/lon
        fp_lat_deg = round(90.0 - math.degrees(theta_0), 1)
        fp_lon_deg = round(math.degrees(phi_0), 1)

        lines.append({
            "id": f"pfss-{idx:03d}",
            "state": state,
            "is_open": is_open,
            "termination_reason": result.reasons[idx],
            "steps": int(result.steps[idx]),
            "endpoint": result.endpoints[idx].tolist(),
            "endpoint_field": endpoint_field.tolist() if np.isfinite(endpoint_field).all() else None,
            "endpoint_radius_residual": float(residual) if np.isfinite(residual) else None,
            "polarity": int(result.polarities[idx]),
            "footpoint_lat_deg": fp_lat_deg,
            "footpoint_lon_deg": fp_lon_deg,
            "arc": arc,
        })

    return lines


def _generate_seed_footpoints(
    n: int,
    br_map: np.ndarray | None = None,
    *,
    grid: MagnetogramGrid | None = None,
) -> list[tuple[float, float]]:
    """Generate n footpoint seeds on the photosphere.

    Uses a Fibonacci spiral for uniform coverage, then biases toward
    high-|Br| regions if a magnetogram is provided.
    """
    if br_map is not None:
        if grid is None:
            raise ValueError("magnetogram seeding requires an explicit grid")
        return _importance_sample_footpoints(n, br_map, grid=grid)

    # Uniform Fibonacci spiral
    seeds: list[tuple[float, float]] = []
    for i in range(n):
        # Fibonacci sphere — uniform area distribution
        cos_theta = 1.0 - 2.0 * (i + 0.5) / n
        theta = math.acos(_clamp(cos_theta, -0.999, 0.999))
        phi = GOLDEN_ANGLE * i
        phi = phi % (2 * math.pi)
        seeds.append((theta, phi))
    return seeds


def _importance_sample_footpoints(
    n: int, br_map: np.ndarray,
    *,
    grid: MagnetogramGrid,
) -> list[tuple[float, float]]:
    """Sample footpoints biased toward high |Br| regions."""
    br_map = grid.validate_map(br_map)
    n_lat, n_lon = br_map.shape
    abs_br = np.abs(br_map)

    # Exact cell areas; equal-area maps need no extra sin(theta) factor.
    weight_map = (abs_br + 0.1) * grid.area_weights[:, None]
    weight_map = weight_map / weight_map.sum()

    flat_weights = weight_map.ravel()
    rng = np.random.RandomState(42)
    indices = rng.choice(len(flat_weights), size=n, replace=True, p=flat_weights)

    seeds: list[tuple[float, float]] = []
    edges = grid.mu_edges
    for idx in indices:
        i_lat = idx // n_lon
        i_lon = idx % n_lon
        mu = edges[i_lat] + rng.uniform() * (edges[i_lat + 1] - edges[i_lat])
        theta = math.acos(mu)
        phi = grid.phi_rad[i_lon] + rng.uniform(-0.5, 0.5) * 2 * np.pi / n_lon
        phi = phi % (2 * np.pi)
        seeds.append((float(theta), float(phi)))

    return seeds


# ─── Versioned WSA-inspired solar-wind mapping ────────────────────────────────

def _wsa_velocity(fs: float, theta_b: float) -> float:
    """Evaluate the repository's unvalidated ``wsa_inspired_v1`` relation.

    This is deliberately not labelled as the operational WSA model.  It is a
    bounded visualization relation using an expansion factor and a coronal-hole
    boundary distance.  The exact constants and limitations are recorded in
    ``docs/adr/0004-wsa-inspired-semantics.md``.
    """
    try:
        fs_value = float(fs)
        theta_value = float(theta_b)
    except (TypeError, ValueError) as exc:
        raise ValueError("WSA-inspired inputs must be numeric") from exc
    if not math.isfinite(fs_value) or fs_value <= 0:
        raise ValueError("expansion factor must be finite and positive")
    if not math.isfinite(theta_value) or not 0 <= theta_value <= math.pi:
        raise ValueError("boundary distance must be finite and in [0, pi]")

    # Versioned repository relation (angles in radians, output in km/s):
    #   V = 267.5 + 410 / max(1, fs)^0.4
    #                  * [1 - 0.8 exp(-(theta_b / 0.045)^3)]
    fs_for_relation = max(1.0, fs_value)
    boundary_term = 1.0 - 0.8 * math.exp(-(theta_value / 0.045) ** 3)
    v_sw = 267.5 + 410.0 / (fs_for_relation ** 0.4) * boundary_term
    return _clamp(v_sw, 265.0, 850.0)


def _unit_vectors(theta: np.ndarray, phi: np.ndarray) -> np.ndarray:
    sin_theta = np.sin(theta)
    return np.column_stack((
        sin_theta * np.cos(phi),
        sin_theta * np.sin(phi),
        np.cos(theta),
    ))


def _great_circle_distances(target: np.ndarray, candidates: np.ndarray) -> np.ndarray:
    """Stable angular distances from one unit vector to many unit vectors."""
    dots = np.clip(candidates @ target, -1.0, 1.0)
    cross_norms = safe_norm(np.cross(candidates, target))
    return np.arctan2(cross_norms, dots)


def _open_closed_boundary_midpoints(
    states: np.ndarray,
    phi_arr: np.ndarray,
) -> np.ndarray:
    """Return edge midpoints that separate confirmed open and closed cells."""
    n_lat, n_lon = states.shape
    points: list[tuple[float, float]] = []

    def is_boundary(left: object, right: object) -> bool:
        return {str(left), str(right)} == {"open", "closed"}

    # Latitude edges lie at the exact equal-area mu boundaries.
    for i_lat in range(n_lat - 1):
        theta_edge = math.acos(_clamp(1.0 - 2.0 * (i_lat + 1) / n_lat, -1.0, 1.0))
        for i_lon in range(n_lon):
            if is_boundary(states[i_lat, i_lon], states[i_lat + 1, i_lon]):
                points.append((theta_edge, float(phi_arr[i_lon])))

    # Longitude is periodic.  The midpoint after the final cell wraps to zero.
    delta_phi = 2.0 * math.pi / n_lon
    for i_lat in range(n_lat):
        theta_north = math.acos(
            _clamp(1.0 - 2.0 * i_lat / n_lat, -1.0, 1.0),
        )
        theta_south = math.acos(
            _clamp(1.0 - 2.0 * (i_lat + 1) / n_lat, -1.0, 1.0),
        )
        theta_midpoint = 0.5 * (theta_north + theta_south)
        for i_lon in range(n_lon):
            next_lon = (i_lon + 1) % n_lon
            if is_boundary(states[i_lat, i_lon], states[i_lat, next_lon]):
                phi_midpoint = (
                    float(phi_arr[i_lon]) + 0.5 * delta_phi
                ) % (2.0 * math.pi)
                points.append((theta_midpoint, phi_midpoint))

    if not points:
        return np.empty((0, 3), dtype=float)
    coordinates = np.asarray(points, dtype=float)
    return _unit_vectors(coordinates[:, 0], coordinates[:, 1])


def _local_equal_area_cell_diagonal(theta: float, n_lat: int, n_lon: int) -> float:
    """Great-circle diagonal of the equal-area row containing ``theta``."""
    mu = math.cos(theta)
    row = min(n_lat - 1, max(0, int(math.floor((1.0 - mu) * n_lat / 2.0))))
    theta_north = math.acos(_clamp(1.0 - 2.0 * row / n_lat, -1.0, 1.0))
    theta_south = math.acos(_clamp(1.0 - 2.0 * (row + 1) / n_lat, -1.0, 1.0))
    delta_phi = 2.0 * math.pi / n_lon
    cosine = (
        math.cos(theta_north) * math.cos(theta_south)
        + math.sin(theta_north) * math.sin(theta_south) * math.cos(delta_phi)
    )
    return math.acos(_clamp(cosine, -1.0, 1.0))


def _validated_wsa_samples(
    wsa_result: dict[str, Any],
) -> tuple[np.ndarray, np.ndarray, int, int] | None:
    """Extract finite, shape-consistent source-surface samples and grid size."""
    if not isinstance(wsa_result, dict):
        return None
    model = wsa_result.get("model")
    if not isinstance(model, str) or model != WSA_MODEL_VERSION:
        return None
    try:
        raw_theta = np.asarray(wsa_result.get("ss_theta"))
        raw_phi = np.asarray(wsa_result.get("ss_phi"))
        raw_velocity = np.asarray(wsa_result.get("velocity_map"))
        open_mask = np.asarray(wsa_result.get("open_mask"))
        raw_grid_theta = np.asarray(wsa_result.get("grid_theta"))
        raw_grid_phi = np.asarray(wsa_result.get("grid_phi"))
    except (TypeError, ValueError):
        return None
    numeric_kinds = {"f", "i", "u"}
    if (
        raw_theta.dtype.kind not in numeric_kinds
        or raw_phi.dtype.kind not in numeric_kinds
        or raw_velocity.dtype.kind not in numeric_kinds
        or raw_grid_theta.dtype.kind not in numeric_kinds
        or raw_grid_phi.dtype.kind not in numeric_kinds
        or open_mask.dtype.kind != "b"
    ):
        return None
    ss_theta = raw_theta.astype(float, copy=False)
    ss_phi = raw_phi.astype(float, copy=False)
    velocity = raw_velocity.astype(float, copy=False)
    grid_theta = raw_grid_theta.astype(float, copy=False)
    grid_phi = raw_grid_phi.astype(float, copy=False)
    if (
        ss_theta.ndim != 2
        or not ss_theta.size
        or ss_phi.shape != ss_theta.shape
        or velocity.shape != ss_theta.shape
        or open_mask.shape != ss_theta.shape
        or grid_theta.ndim != 1
        or grid_phi.ndim != 1
        or not grid_theta.size
        or not grid_phi.size
        or not np.isfinite(grid_theta).all()
        or not np.isfinite(grid_phi).all()
    ):
        return None
    expected_theta = np.arccos(np.linspace(
        1.0 - 1.0 / grid_theta.size,
        -1.0 + 1.0 / grid_theta.size,
        grid_theta.size,
    ))
    expected_phi = np.arange(grid_phi.size, dtype=float) * 2.0 * math.pi / grid_phi.size
    if (
        not np.allclose(grid_theta, expected_theta, rtol=0, atol=1e-12)
        or not np.allclose(grid_phi, expected_phi, rtol=0, atol=1e-12)
    ):
        return None
    valid = (
        open_mask
        & np.isfinite(ss_theta)
        & np.isfinite(ss_phi)
        & np.isfinite(velocity)
        & (ss_theta >= 0)
        & (ss_theta <= math.pi)
        & (velocity >= 265.0)
        & (velocity <= 850.0)
    )
    if not valid.any():
        return None
    vectors = _unit_vectors(ss_theta[valid], np.mod(ss_phi[valid], 2.0 * math.pi))
    return vectors, velocity[valid], int(grid_theta.size), int(grid_phi.size)


def _source_surface_coverage_fraction(
    ss_theta: np.ndarray,
    ss_phi: np.ndarray,
    velocity_map: np.ndarray,
    open_mask: np.ndarray,
    theta_arr: np.ndarray,
    phi_arr: np.ndarray,
) -> float:
    sample_result = {
        "model": WSA_MODEL_VERSION,
        "ss_theta": ss_theta,
        "ss_phi": ss_phi,
        "velocity_map": velocity_map,
        "open_mask": open_mask,
        "grid_theta": theta_arr,
        "grid_phi": phi_arr,
    }
    prepared = _validated_wsa_samples(sample_result)
    if prepared is None:
        return 0.0
    candidates, _, n_lat, n_lon = prepared
    target_theta, target_phi = np.meshgrid(theta_arr, phi_arr, indexing="ij")
    flat_theta = target_theta.ravel()
    targets = _unit_vectors(flat_theta, target_phi.ravel())
    caps = np.asarray([
        WSA_LOOKUP_MAX_CELL_DIAGONALS * _local_equal_area_cell_diagonal(float(theta), n_lat, n_lon)
        for theta in flat_theta
    ])
    covered = np.zeros(len(targets), dtype=bool)
    # Bound peak temporary memory while retaining stable atan2 distances.
    for start in range(0, len(targets), 128):
        stop = min(start + 128, len(targets))
        batch = targets[start:stop]
        dots = np.clip(batch @ candidates.T, -1.0, 1.0)
        cross_norms = safe_norm(np.cross(batch[:, None, :], candidates[None, :, :]))
        distances = np.arctan2(cross_norms, dots)
        covered[start:stop] = np.min(distances, axis=1) <= caps[start:stop] + 1e-14
    return float(np.count_nonzero(covered) / covered.size)


def compute_wsa_velocity_map(
    field: PFSSField,
    br_map: np.ndarray | None = None,
    n_lat: int = 45,
    n_lon: int = 90,
    max_steps: int = 300,
    step_size: float = 0.02,
) -> dict[str, Any]:
    """Compute a versioned WSA-inspired velocity map at the source surface.

    Traces a global grid of field lines from the photosphere, classifies them
    as open, closed, or indeterminate; evaluates radial expansion at exact
    shell boundaries; and applies ``wsa_inspired_v1`` only where all required
    quantities are available.

    Returns
    -------
    dict with keys:
        - 'velocity_map': 2D array (n_lat, n_lon) of V_sw in km/s at the
          source surface (NaN for closed footpoints).
        - 'open_mask': boolean 2D array, True for open flux footpoints.
        - 'closed_mask', 'indeterminate_mask': independently classified masks.
        - 'trace_states', 'trace_endpoints': topology and full-precision endpoints.
        - 'mean_velocity_kms': nullable mean of valid mapped velocities.
        - 'fs_map': expansion factor map.
        - 'theta_b_map': boundary distance map (radians).
    """
    r_ss = field.r_ss

    # Build a uniform-in-cos(θ) grid to avoid polar clustering
    cos_theta_arr = np.linspace(1.0 - 1.0 / n_lat, -1.0 + 1.0 / n_lat, n_lat)
    theta_arr = np.arccos(np.clip(cos_theta_arr, -0.999, 0.999))
    phi_arr = np.linspace(0, 2 * np.pi, n_lon, endpoint=False)

    theta_grid, phi_grid = np.meshgrid(theta_arr, phi_arr, indexing="ij")
    
    n_points = n_lat * n_lon
    theta_flat = theta_grid.ravel()
    phi_flat = phi_grid.ravel()

    # Trace from the exact photospheric boundary.  The tracing engine rejects
    # the inward r=1 self-hit and records only physical shell crossings.
    photosphere_vectors = _unit_vectors(theta_flat, phi_flat)

    traces = trace_field_batch(
        field, photosphere_vectors,
        max_steps=max_steps, step_size=step_size,
    )
    px, py, pz = traces.endpoints.T
    trace_states = traces.states.reshape(n_lat, n_lon)
    open_mask_flat = traces.states == "open"
    open_mask = open_mask_flat.reshape(n_lat, n_lon)
    closed_mask = trace_states == "closed"
    indeterminate_mask = trace_states == "indeterminate"
    # Expansion uses signed radial components at exact boundaries.  Tangential
    # magnitude is intentionally irrelevant; absolute values enter only in the
    # positive ratio after finite/nonzero validation.
    fs_val = np.full(n_points, np.nan)
    photosphere_fields = np.asarray(
        field.evaluate_cartesian_batch(*photosphere_vectors.T), dtype=float,
    ).T
    br_photosphere = np.sum(photosphere_fields * photosphere_vectors, axis=1)
    br_source_surface = np.full(n_points, np.nan)
    if open_mask_flat.any():
        open_endpoints = traces.endpoints[open_mask_flat]
        open_radii = safe_norm(open_endpoints)
        open_unit = np.full_like(open_endpoints, np.nan)
        np.divide(open_endpoints, open_radii[:, None], out=open_unit, where=(open_radii > 0)[:, None])
        open_fields = np.asarray(
            field.evaluate_cartesian_batch(*open_endpoints.T), dtype=float,
        ).T
        br_source_surface[open_mask_flat] = np.sum(open_fields * open_unit, axis=1)
    valid_radial = (
        open_mask_flat
        & np.isfinite(br_photosphere)
        & np.isfinite(br_source_surface)
        & (np.abs(br_photosphere) > WSA_RADIAL_FIELD_FLOOR)
        & (np.abs(br_source_surface) > WSA_RADIAL_FIELD_FLOOR)
    )
    fs_val[valid_radial] = (
        (1.0 / r_ss) ** 2
        * np.abs(br_photosphere[valid_radial])
        / np.abs(br_source_surface[valid_radial])
    )
    fs_val[~np.isfinite(fs_val) | (fs_val <= 0)] = np.nan
    fs_map = fs_val.reshape(n_lat, n_lon)

    # Source surface coordinates
    r_end = np.sqrt(px*px + py*py + pz*pz)
    r_end_safe = np.where(r_end < 0.01, 1.0, r_end)
    
    ss_theta_flat = np.arccos(np.clip(pz / r_end_safe, -1.0, 1.0))
    ss_phi_flat = np.arctan2(py, px) % (2.0 * np.pi)
    
    ss_theta_flat[~open_mask_flat] = np.nan
    ss_phi_flat[~open_mask_flat] = np.nan
    
    ss_theta = ss_theta_flat.reshape(n_lat, n_lon)
    ss_phi = ss_phi_flat.reshape(n_lat, n_lon)

    # ── Compute boundary distance θ_b ────────────────────────────────────
    # For each open footpoint, find the minimum great-circle distance to an
    # edge midpoint separating adjacent confirmed-open/confirmed-closed cells.
    # Indeterminate cells cannot create either side of a boundary.
    theta_b_map = np.full((n_lat, n_lon), np.nan)
    boundary_vectors = _open_closed_boundary_midpoints(trace_states, phi_arr)
    if boundary_vectors.size:
        for i_lat_o, i_lon_o in np.argwhere(open_mask):
            target = _unit_vectors(
                np.asarray([theta_arr[i_lat_o]]), np.asarray([phi_arr[i_lon_o]]),
            )[0]
            theta_b_map[i_lat_o, i_lon_o] = float(
                np.min(_great_circle_distances(target, boundary_vectors)),
            )

    # ── Apply WSA velocity formula ────────────────────────────────────────
    velocity_map = np.full((n_lat, n_lon), np.nan)
    for i_lat_v in range(n_lat):
        for i_lon_v in range(n_lon):
            if not open_mask[i_lat_v, i_lon_v]:
                continue
            fs_v = fs_map[i_lat_v, i_lon_v]
            tb_v = theta_b_map[i_lat_v, i_lon_v]
            if np.isfinite(fs_v) and np.isfinite(tb_v):
                velocity_map[i_lat_v, i_lon_v] = _wsa_velocity(float(fs_v), float(tb_v))

    # Availability and quality are part of the result contract; absence never
    # turns into the historic 380/400 km/s defaults.
    valid_v = velocity_map[np.isfinite(velocity_map)]
    mean_v = round(float(np.mean(valid_v)), 1) if valid_v.size else None
    quality_reasons: list[str] = []
    if not boundary_vectors.size:
        quality_reasons.append("no_open_closed_boundary")
    if np.any(open_mask_flat & ~valid_radial):
        quality_reasons.append("invalid_radial_field")
    if indeterminate_mask.any():
        quality_reasons.append("indeterminate_traces")
    valid_fraction = float(valid_v.size / n_points)
    indeterminate_fraction = float(np.count_nonzero(indeterminate_mask) / n_points)
    coverage_fraction = _source_surface_coverage_fraction(
        ss_theta, ss_phi, velocity_map, open_mask, theta_arr, phi_arr,
    )
    if valid_v.size == 0:
        quality_reasons.append("no_valid_wsa_speed")
    elif coverage_fraction < 1.0:
        quality_reasons.append("incomplete_source_surface_coverage")

    return {
        "model": WSA_MODEL_VERSION,
        "calibration_status": WSA_CALIBRATION_STATUS,
        "provider_feature_evidence": _wsa_provider_feature_evidence(),
        "formula": "267.5 + 410/max(1,fs)^0.4*(1-0.8*exp(-(theta_b/0.045)^3))",
        "angle_units": "radian",
        "velocity_units": "km/s",
        "source_surface_radii": float(r_ss),
        "boundary_distance_method": "adjacent_open_closed_edge_midpoints_v1",
        "lookup_max_cell_diagonals": WSA_LOOKUP_MAX_CELL_DIAGONALS,
        "valid_fraction": valid_fraction,
        "indeterminate_fraction": indeterminate_fraction,
        "coverage_fraction": coverage_fraction,
        "quality_reasons": quality_reasons,
        "velocity_map": velocity_map,
        "open_mask": open_mask,
        "closed_mask": closed_mask,
        "indeterminate_mask": indeterminate_mask,
        "trace_states": trace_states,
        "trace_endpoints": traces.endpoints.reshape(n_lat, n_lon, 3),
        "trace_termination_reasons": traces.reasons.reshape(n_lat, n_lon),
        "trace_steps": traces.steps.reshape(n_lat, n_lon),
        "trace_endpoint_radius_residuals": traces.endpoint_radius_residuals.reshape(n_lat, n_lon),
        "fs_map": fs_map,
        "theta_b_map": theta_b_map,
        "ss_theta": ss_theta,
        "ss_phi": ss_phi,
        "mean_velocity_kms": mean_v,
        "grid_theta": theta_arr,
        "grid_phi": phi_arr,
    }


def wsa_velocity_at_source_surface(
    wsa_result: dict[str, Any],
    ss_lat_rad: float,
    ss_lon_rad: float,
) -> float | None:
    """Return a nearby finite WSA-inspired sample, or ``None`` if uncovered."""
    if not isinstance(wsa_result, dict):
        return None
    try:
        latitude = float(ss_lat_rad)
        longitude = float(ss_lon_rad)
    except (TypeError, ValueError):
        return None
    if (
        not math.isfinite(latitude)
        or not math.isfinite(longitude)
        or not -math.pi / 2.0 <= latitude <= math.pi / 2.0
    ):
        return None
    prepared = _validated_wsa_samples(wsa_result)
    if prepared is None:
        return None
    return _wsa_velocity_row(prepared, latitude, np.array([longitude % math.tau]))[0]


def _wsa_velocity_row(
    prepared: tuple[np.ndarray, np.ndarray, int, int],
    latitude: float,
    longitudes: np.ndarray,
) -> list[float | None]:
    """Look up one or more longitudes at the same source-surface latitude."""
    candidates, velocities, n_lat, n_lon = prepared
    theta = math.pi / 2.0 - latitude
    max_distance = (
        WSA_LOOKUP_MAX_CELL_DIAGONALS
        * _local_equal_area_cell_diagonal(theta, n_lat, n_lon)
        + 1e-14
    )
    # The z separation is bounded by the chord length and hence by the arc.
    # This inexpensive row filter retains every candidate inside the cap.
    possible = np.abs(candidates[:, 2] - math.cos(theta)) <= max_distance
    if not possible.any():
        return [None] * longitudes.size
    vectors = candidates[possible]
    speeds = velocities[possible]
    targets = _unit_vectors(np.full(longitudes.size, theta), longitudes)
    # One matrix-vector product per longitude keeps scalar tie-breaking.
    dots = np.clip((vectors @ targets[:, :, None])[:, :, 0], -1.0, 1.0)
    cross_norms = safe_norm(np.cross(vectors, targets[:, None, :]))
    distances = np.arctan2(cross_norms, dots)
    return [
        float(speeds[i]) if row[i] <= max_distance else None
        for row, i in zip(distances, np.argmin(distances, axis=1))
    ]


def wsa_source_grid(
    wsa_result: dict[str, Any], rows: int = 12, columns: int = 24,
) -> list[float | None] | None:
    """Sample km/s at equal-area cell centers, south to north in row-major order.

    Validate traces once and use the same local distance limit as a single
    source-surface lookup. Uncovered cells remain None. An unusable source
    returns None for the whole grid.
    """
    prepared = _validated_wsa_samples(wsa_result)
    if prepared is None:
        return None
    if any(
        isinstance(size, (bool, np.bool_))
        or not isinstance(size, (int, np.integer))
        or size < 1
        for size in (rows, columns)
    ):
        raise ValueError("source grid dimensions must be positive integers")
    latitudes = [math.asin(-1 + (row + 0.5) * 2 / rows) for row in range(rows)]
    longitudes = (np.arange(columns) + 0.5) * math.tau / columns
    speeds = []
    for latitude in latitudes:
        # Bound temporary distance arrays as in the coverage calculation.
        for start in range(0, columns, 128):
            speeds.extend(_wsa_velocity_row(prepared, latitude, longitudes[start:start + 128]))
    return speeds


# ─── PFSS Cache ────────────────────────────────────────────────────────────────


PFSS_SOLUTION_KEY_VERSION = "pfss-solution-key-v1"
PFSS_SOLUTION_CONFIG_VERSION = "pfss-solution-config-v1"
SYNTHETIC_SNAPSHOT_ID_VERSION = "synthetic-magnetogram-snapshot-v1"
SYNTHETIC_TRANSFORM_VERSION = "synthetic-persistent-bipoles-v6"
SYNTHETIC_FLUX_POLICY_VERSION = "synthetic-balanced-bipoles-v1"
PFSS_PREPROCESSING_POLICY_VERSION = "pfss-input-preprocessing-none-v1"
PFSS_SOLVER_VERSION = "pfss-altschuler-newkirk-v1"
PFSS_TRACER_VERSION = "rk4-three-state-v1"
PFSS_SEEDING_POLICY_VERSION = "importance-abs-br-exact-area-v1"
PFSS_DECOMPOSITION_VERSION = "wsa-area-overlap-midpoint-quadrature-v1"
WSA_BOUNDARY_DISTANCE_VERSION = "adjacent-open-closed-edge-midpoints-v1"
_SNAPSHOT_TIME_ATOL_DAYS = 5e-10
_SNAPSHOT_ROTATION_ATOL = 5e-7
# One second admits only representation-scale boundary noise at the PFSS attempt
# boundary; the same tolerance applies to future and lookback comparisons.
_OBSERVED_ATTEMPT_TIME_ATOL_DAYS = 1.0 / 86_400.0


def _canonical_json_bytes(value: object) -> bytes:
    return json.dumps(
        value,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=True,
        allow_nan=False,
    ).encode("ascii")


def _domain_sha256(domain: bytes, *chunks: bytes) -> str:
    digest = hashlib.sha256()
    digest.update(domain)
    for chunk in chunks:
        digest.update(len(chunk).to_bytes(8, "big"))
        digest.update(chunk)
    return digest.hexdigest()


def _canonical_integer(value: object, name: str, *, minimum: int, maximum: int) -> int:
    if isinstance(value, (bool, np.bool_)):
        raise ValueError(f"{name} must be an integer")
    try:
        converted = int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError, OverflowError) as exc:
        raise ValueError(f"{name} must be an integer") from exc
    if isinstance(value, (float, np.floating)) and not float(value).is_integer():
        raise ValueError(f"{name} must be an integer")
    if converted < minimum:
        if name == "lmax":
            raise ValueError("lmax must be a positive integer")
        converted = minimum
    return min(converted, maximum)


@dataclass(frozen=True, slots=True)
class PFSSSolutionConfig:
    """All scientific policy inputs that can affect a cached PFSS solution."""

    line_count: int = 120
    lmax: int = 15
    source_surface_radii: float = SOURCE_SURFACE_RADII
    seeding_policy_version: str = PFSS_SEEDING_POLICY_VERSION
    wsa_n_lat: int = 36
    wsa_n_lon: int = 72
    preprocessing_policy_version: str = PFSS_PREPROCESSING_POLICY_VERSION
    decomposition_version: str = PFSS_DECOMPOSITION_VERSION
    solver_version: str = PFSS_SOLVER_VERSION
    tracer_version: str = PFSS_TRACER_VERSION
    wsa_version: str = WSA_MODEL_VERSION
    harmonic_convention_version: str = HARMONIC_CONVENTION_VERSION
    wsa_boundary_distance_version: str = WSA_BOUNDARY_DISTANCE_VERSION
    schema_version: str = PFSS_SOLUTION_CONFIG_VERSION

    def __post_init__(self) -> None:
        object.__setattr__(
            self,
            "line_count",
            _canonical_integer(self.line_count, "line_count", minimum=8, maximum=500),
        )
        object.__setattr__(
            self,
            "lmax",
            _canonical_integer(self.lmax, "lmax", minimum=1, maximum=40),  # ADR 0008
        )
        try:
            r_ss = float(self.source_surface_radii)
        except (TypeError, ValueError) as exc:
            raise ValueError("source_surface_radii must be finite and greater than 1") from exc
        if not math.isfinite(r_ss) or r_ss <= 1.0:
            raise ValueError("source_surface_radii must be finite and greater than 1")
        object.__setattr__(self, "source_surface_radii", r_ss)
        for name in ("wsa_n_lat", "wsa_n_lon"):
            raw_value = getattr(self, name)
            value = _canonical_integer(raw_value, name, minimum=1, maximum=4096)
            if value != raw_value or value < 1:
                raise ValueError(f"{name} must be an integer in [1, 4096]")
            object.__setattr__(self, name, value)
        implemented_versions = {
            "seeding_policy_version": PFSS_SEEDING_POLICY_VERSION,
            "preprocessing_policy_version": PFSS_PREPROCESSING_POLICY_VERSION,
            "decomposition_version": PFSS_DECOMPOSITION_VERSION,
            "solver_version": PFSS_SOLVER_VERSION,
            "tracer_version": PFSS_TRACER_VERSION,
            "wsa_version": WSA_MODEL_VERSION,
            "harmonic_convention_version": HARMONIC_CONVENTION_VERSION,
            "wsa_boundary_distance_version": WSA_BOUNDARY_DISTANCE_VERSION,
            "schema_version": PFSS_SOLUTION_CONFIG_VERSION,
        }
        for name, implemented in implemented_versions.items():
            if getattr(self, name) != implemented:
                raise ValueError(f"{name} is not implemented")

    @property
    def sha256(self) -> str:
        return _domain_sha256(
            b"PFSS_SOLUTION_CONFIG_V1\0",
            _canonical_json_bytes({
                "schema_version": self.schema_version,
                "line_count": self.line_count,
                "lmax": self.lmax,
                "source_surface_radii": self.source_surface_radii.hex(),
                "seeding_policy_version": self.seeding_policy_version,
                "wsa_shape": [self.wsa_n_lat, self.wsa_n_lon],
                "preprocessing_policy_version": self.preprocessing_policy_version,
                "decomposition_version": self.decomposition_version,
                "solver_version": self.solver_version,
                "tracer_version": self.tracer_version,
                "wsa_version": self.wsa_version,
                "harmonic_convention_version": self.harmonic_convention_version,
                "wsa_boundary_distance_version": self.wsa_boundary_distance_version,
            }),
        )


@dataclass(frozen=True, slots=True)
class SyntheticSnapshotId:
    schema_version: str
    jd_tdb: float
    activity: float
    normalized_content_sha256: str
    carrington_rotation: int
    grid_sha256: str
    grid_convention: str
    grid_shape: tuple[int, int]
    row_order: str
    transform_version: str = SYNTHETIC_TRANSFORM_VERSION
    flux_balance_policy_version: str = SYNTHETIC_FLUX_POLICY_VERSION

    def __post_init__(self) -> None:
        if self.schema_version != SYNTHETIC_SNAPSHOT_ID_VERSION:
            raise ValueError("synthetic snapshot schema_version is not implemented")
        if self.transform_version != SYNTHETIC_TRANSFORM_VERSION:
            raise ValueError("synthetic transform_version is not implemented")
        if self.flux_balance_policy_version != SYNTHETIC_FLUX_POLICY_VERSION:
            raise ValueError("synthetic flux_balance_policy_version is not implemented")

    @property
    def sha256(self) -> str:
        return _domain_sha256(
            b"SYNTHETIC_SNAPSHOT_ID_V1\0",
            _canonical_json_bytes({
                "schema_version": self.schema_version,
                "jd_tdb": self.jd_tdb.hex(),
                "activity": self.activity.hex(),
                "normalized_content_sha256": self.normalized_content_sha256,
                "carrington_rotation": self.carrington_rotation,
                "grid_sha256": self.grid_sha256,
                "grid_convention": self.grid_convention,
                "grid_shape": list(self.grid_shape),
                "row_order": self.row_order,
                "transform_version": self.transform_version,
                "flux_balance_policy_version": self.flux_balance_policy_version,
            }),
        )


@dataclass(frozen=True, slots=True, eq=False)
class PFSSSolutionKey:
    """Content-addressed snapshot plus complete scientific configuration."""

    source_kind: Literal["observed", "synthetic"]
    snapshot_id: gong.SnapshotId | SyntheticSnapshotId
    config: PFSSSolutionConfig
    schema_version: str = PFSS_SOLUTION_KEY_VERSION

    def __post_init__(self) -> None:
        if self.schema_version != PFSS_SOLUTION_KEY_VERSION:
            raise ValueError("PFSS solution key schema_version is not implemented")

    def _identity(self) -> tuple[str, str, PFSSSolutionConfig, str]:
        return (
            self.source_kind,
            self.snapshot_id.sha256,
            self.config,
            self.schema_version,
        )

    def __eq__(self, other: object) -> bool:
        return isinstance(other, PFSSSolutionKey) and self._identity() == other._identity()

    def __hash__(self) -> int:
        return hash(self._identity())

    @property
    def sha256(self) -> str:
        return _domain_sha256(
            b"PFSS_SOLUTION_KEY_V1\0",
            _canonical_json_bytes({
                "schema_version": self.schema_version,
                "source_kind": self.source_kind,
                "snapshot_id": self.snapshot_id.sha256,
                "config": self.config.sha256,
            }),
        )


@dataclass(frozen=True, slots=True, eq=False)
class _ResolvedMagnetogram:
    source_kind: Literal["observed", "synthetic"]
    snapshot_id: gong.SnapshotId | SyntheticSnapshotId
    field_gauss: np.ndarray
    grid: MagnetogramGrid
    provenance: gong.GongProvenance | None = None

    def __post_init__(self) -> None:
        field = self.grid.validate_map(self.field_gauss)
        immutable = np.frombuffer(
            np.asarray(field, dtype="<f8", order="C").tobytes(order="C"), dtype="<f8"
        ).reshape(field.shape)
        object.__setattr__(self, "field_gauss", immutable)


def _serialize_snapshot_id(
    snapshot_id: gong.SnapshotId | SyntheticSnapshotId,
) -> dict[str, Any]:
    payload = asdict(snapshot_id)
    payload["sha256"] = snapshot_id.sha256
    return payload


def _serialize_solution_config(config: PFSSSolutionConfig) -> dict[str, Any]:
    payload = asdict(config)
    payload["sha256"] = config.sha256
    return payload


def _serialize_observed_provenance(
    provenance: gong.GongProvenance,
) -> dict[str, Any]:
    """Serialize the complete current snapshot provenance as JSON-safe data."""

    def encoded_bytes(value: bytes) -> dict[str, Any]:
        return {
            "encoding": "base64",
            "length": len(value),
            "sha256": hashlib.sha256(value).hexdigest(),
            "data": base64.b64encode(value).decode("ascii"),
        }

    payload = asdict(provenance)
    # The original artifact is admission evidence, not a multi-megabyte API
    # payload. Its expanded_fits_sha256 is already public provenance.
    payload.pop("native_fits_bytes")
    payload["native_header_bytes"] = encoded_bytes(provenance.native_header_bytes)
    payload["wcs"]["normalized_header_bytes"] = encoded_bytes(
        provenance.wcs.normalized_header_bytes
    )
    return payload


# A follower waiting on a leader's in-flight computation gives up after this long
# rather than blocking a request thread indefinitely.
DEFAULT_INFLIGHT_WAIT_S = 30.0


def compute_pfss_from_coefficients(
    coefficients_schmidt_gauss: np.ndarray,
    *,
    source_surface_radii: float,
    line_count: int = 120,
    wsa_n_lat: int = 36,
    wsa_n_lon: int = 72,
) -> dict[str, Any]:
    """Compute production products from an explicit native spectral boundary.

    Input is ``[g/h, degree, order]``, in Gauss, real Schmidt quasi-normalized
    without the Condon-Shortley phase. No coordinate rotation, amplitude fit,
    or spectral truncation is performed. The source-surface radius is mandatory.
    This numerical entry point does not establish observational/frame provenance
    and does not enable the guarded observed-forcing HTTP route.

    The grid-decomposition degree policy remains separate: a sampled grid may
    not contain enough well-conditioned information to recover these modes.
    At most 500 display lines and 2592 WSA cells are retained per solve; field
    evaluation has its own fixed-size scratch buffers. No global cache is added.
    """
    coefficients = np.asarray(coefficients_schmidt_gauss, dtype=float)
    if (coefficients.ndim != 3 or coefficients.shape[0] != 2
            or coefficients.shape[1] != coefficients.shape[2]
            or not 2 <= coefficients.shape[1] <= 91):
        raise ValueError("spectral coefficients must have shape (2, L+1, L+1), 1 <= L <= 90")
    if not np.isfinite(coefficients).all():
        raise ValueError("spectral coefficients must be finite")
    if np.any(np.triu(coefficients, k=1)):
        raise ValueError("spectral coefficients with order greater than degree must be zero")
    if not np.isfinite(source_surface_radii) or source_surface_radii <= 1.0:
        raise ValueError("source_surface_radii must be finite and greater than one")
    for name, value, upper in (("line_count", line_count, 500),
                               ("wsa_n_lat", wsa_n_lat, 2592),
                               ("wsa_n_lon", wsa_n_lon, 2592)):
        if isinstance(value, bool) or not isinstance(value, (int, np.integer)) or not 1 <= value <= upper:
            raise ValueError(f"{name} must be an integer in [1, {upper}]")
    if wsa_n_lat < 2 or wsa_n_lon < 2 or wsa_n_lat * wsa_n_lon > 2592:
        raise ValueError("WSA grid requires at least two cells per axis and at most 2592 cells")
    # This config supplies the existing bounded tracing/WSA settings only. Its
    # grid lmax cap is deliberately not used for the native spectral boundary.
    config = PFSSSolutionConfig(
        line_count=int(line_count), source_surface_radii=float(source_surface_radii),
        wsa_n_lat=int(wsa_n_lat), wsa_n_lon=int(wsa_n_lon),
    )
    degree = coefficients.shape[1] - 1
    field = PFSSField(coefficients[0], coefficients[1], degree, float(source_surface_radii))
    products = PFSSCache._compute_field_products(field, config)
    products["lmax"] = degree
    products["boundary_representation"] = "native-real-schmidt-gauss-no-cs-v1"
    return products


class PFSSCache:
    """Bounded, thread-safe snapshot and PFSS solution cache.

    Solution identity is the source kind, the content-addressed snapshot
    identity, and the complete scientific configuration. For observed maps,
    acquisition request/retrieval metadata is validated and returned with each
    attempt but is neither solution identity nor cached numerical state.
    Synthetic snapshot identity includes the exact requested epoch and activity.
    Returned payloads are deep copies so callers cannot mutate cached solutions
    or values observed by concurrent waiters.
    """

    def __init__(self, max_entries: int = 3, inflight_wait_s: float = DEFAULT_INFLIGHT_WAIT_S, *, active_regions: tuple[ActiveRegionSeed, ...] | None = None):
        self._active_regions = build_active_regions() if active_regions is None else tuple(active_regions)
        self._lock = threading.Lock()
        self._cache: OrderedDict[PFSSSolutionKey, dict[str, Any]] = OrderedDict()
        self._inflight: dict[PFSSSolutionKey, dict[str, Any]] = {}
        self._snapshot_cache: OrderedDict[
            tuple[float, float], _ResolvedMagnetogram
        ] = OrderedDict()
        self._snapshot_inflight: dict[tuple[float, float], dict[str, Any]] = {}
        self._max_entries = max(1, int(max_entries))
        try:
            normalized_wait = float(inflight_wait_s)
        except (TypeError, ValueError) as exc:
            raise ValueError("inflight_wait_s must be finite and positive") from exc
        if not math.isfinite(normalized_wait) or normalized_wait <= 0.0:
            raise ValueError("inflight_wait_s must be finite and positive")
        self._inflight_wait_s = normalized_wait

    @staticmethod
    def _normalize_request(
        jd: float,
        activity: float,
        gong_timeout_s: float,
    ) -> tuple[float, float]:
        try:
            normalized_jd = float(jd)
        except (TypeError, ValueError) as exc:
            raise ValueError("jd must be finite") from exc
        if not math.isfinite(normalized_jd):
            raise ValueError("jd must be finite")
        if normalized_jd == 0.0:
            normalized_jd = 0.0

        try:
            normalized_activity = float(activity)
        except (TypeError, ValueError) as exc:
            raise ValueError("activity must be finite") from exc
        if not math.isfinite(normalized_activity):
            raise ValueError("activity must be finite")
        normalized_activity = _clamp(normalized_activity, 0.0, 1.0)
        if normalized_activity == 0.0:
            normalized_activity = 0.0

        try:
            normalized_timeout = float(gong_timeout_s)
        except (TypeError, ValueError) as exc:
            raise ValueError("gong_timeout_s must be finite and positive") from exc
        if not math.isfinite(normalized_timeout) or normalized_timeout <= 0.0:
            raise ValueError("gong_timeout_s must be finite and positive")
        return normalized_jd, normalized_activity

    def get_or_compute(
        self,
        jd: float,
        activity: float,
        n_lines: int = 120,
        lmax: int = 15,
        gong_timeout_s: float = 6.0,
        *,
        snapshot: gong.MagnetogramSnapshot | None = None,
        solution_config: PFSSSolutionConfig | None = None,
    ) -> dict[str, Any]:
        """Resolve a snapshot, then get or compute its keyed PFSS solution."""
        normalized_jd, normalized_activity = self._normalize_request(
            jd, activity, gong_timeout_s
        )
        if solution_config is None:
            config = PFSSSolutionConfig(line_count=n_lines, lmax=lmax)
        elif isinstance(solution_config, PFSSSolutionConfig):
            config = solution_config
        else:
            raise ValueError("solution_config must be a PFSSSolutionConfig")

        if snapshot is None:
            resolved = self._resolve_synthetic_snapshot(normalized_jd, normalized_activity)
        else:
            resolved = self._resolve_observed_snapshot(snapshot, normalized_jd)
        key = PFSSSolutionKey(resolved.source_kind, resolved.snapshot_id, config)

        with self._lock:
            cached = self._cache.get(key)
            if cached is not None:
                self._cache.move_to_end(key)
                cache_hit = cached
            else:
                cache_hit = None

            if cache_hit is not None:
                state = None
                is_leader = False
            else:
                state = self._inflight.get(key)
                if state is None:
                    state = {
                        "event": threading.Event(),
                        "value": None,
                        "error": None,
                    }
                    self._inflight[key] = state
                    is_leader = True
                else:
                    is_leader = False

        if cache_hit is not None:
            return self._attach_snapshot_envelope(cache_hit, resolved, key)

        if not is_leader:
            assert state is not None
            if not state["event"].wait(timeout=self._inflight_wait_s):
                raise TimeoutError(
                    "PFSS solution timed out waiting for in-flight computation"
                )
            if state["error"] is not None:
                raise state["error"]
            return self._attach_snapshot_envelope(state["value"], resolved, key)

        assert state is not None
        try:
            result = self._compute_solution(resolved, key)
            stored = copy.deepcopy(result)
        except BaseException as exc:
            with self._lock:
                state["error"] = exc
                self._inflight.pop(key, None)
                state["event"].set()
            raise

        with self._lock:
            self._cache[key] = stored
            self._cache.move_to_end(key)
            while len(self._cache) > self._max_entries:
                self._cache.popitem(last=False)
            state["value"] = stored
            self._inflight.pop(key, None)
            state["event"].set()
        return self._attach_snapshot_envelope(stored, resolved, key)

    @staticmethod
    def _attach_snapshot_envelope(
        numerical_result: dict[str, Any],
        snapshot: _ResolvedMagnetogram,
        key: PFSSSolutionKey,
    ) -> dict[str, Any]:
        """Attach current-caller identity and provenance outside the solution cache."""
        result = copy.deepcopy(numerical_result)
        config = key.config
        if snapshot.source_kind == "observed":
            fallback_reason = None
            cr = snapshot.snapshot_id.current_carrington_rotation
            map_left_edge_cr = snapshot.snapshot_id.car_rot
            map_left_edge_longitude = snapshot.snapshot_id.long0_deg
            if snapshot.provenance is None:
                raise ValueError("observed snapshot provenance is required")
            provenance_payload = _serialize_observed_provenance(snapshot.provenance)
        else:
            fallback_reason = "legacy_gong_grid_orientation_unvalidated"
            cr = snapshot.snapshot_id.carrington_rotation
            map_left_edge_cr = None
            map_left_edge_longitude = None
            provenance_payload = None
        result.update({
            "source": snapshot.source_kind,
            "geometry_frame": (
                synthetic_geometry_frame(snapshot.snapshot_id.jd_tdb)
                if snapshot.source_kind == "synthetic"
                else observed_carrington_geometry_frame(
                    provider=snapshot.provenance.provider,
                    product=snapshot.provenance.product_token,
                    map_left_edge_longitude_deg=map_left_edge_longitude,
                    map_left_edge_carrington_rotation=map_left_edge_cr,
                    row_order=snapshot.grid.row_order,
                    grid_convention=snapshot.grid.convention,
                )
            ),
            "fallback_reason": fallback_reason,
            "snapshot_id": _serialize_snapshot_id(snapshot.snapshot_id),
            "snapshot_sha256": snapshot.snapshot_id.sha256,
            "solution_id": key.sha256,
            "solution_config": _serialize_solution_config(config),
            "magnetogram_provenance": provenance_payload,
            "grid_convention": snapshot.grid.convention,
            "harmonic_convention": config.harmonic_convention_version,
            "carrington_rotation": cr,
            "map_left_edge_carrington_rotation": map_left_edge_cr,
            "map_left_edge_longitude_deg": map_left_edge_longitude,
            "source_surface_radii": config.source_surface_radii,
            "lmax": config.lmax,
        })
        return result

    def _resolve_synthetic_snapshot(
        self, jd: float, activity: float
    ) -> _ResolvedMagnetogram:
        intent = (jd, activity)
        with self._lock:
            cached = self._snapshot_cache.get(intent)
            if cached is not None:
                self._snapshot_cache.move_to_end(intent)
                return cached
            state = self._snapshot_inflight.get(intent)
            if state is None:
                state = {"event": threading.Event(), "value": None, "error": None}
                self._snapshot_inflight[intent] = state
                is_leader = True
            else:
                is_leader = False
        if not is_leader:
            if not state["event"].wait(timeout=self._inflight_wait_s):
                raise TimeoutError(
                    "PFSS snapshot timed out waiting for in-flight computation"
                )
            if state["error"] is not None:
                raise state["error"]
            return state["value"]
        try:
            resolved = self._build_synthetic_snapshot(jd, activity)
        except BaseException as exc:
            with self._lock:
                state["error"] = exc
                self._snapshot_inflight.pop(intent, None)
                state["event"].set()
            raise
        with self._lock:
            self._snapshot_cache[intent] = resolved
            self._snapshot_cache.move_to_end(intent)
            while len(self._snapshot_cache) > self._max_entries:
                self._snapshot_cache.popitem(last=False)
            state["value"] = resolved
            self._snapshot_inflight.pop(intent, None)
            state["event"].set()
        return resolved

    def _build_synthetic_snapshot(self, jd: float, activity: float) -> _ResolvedMagnetogram:
        grid = equal_area_sine_latitude_grid(180, 360)
        br_map = synthetic_magnetogram(activity, jd, grid=grid, active_regions=self._active_regions)
        grid_hash = gong._grid_sha256(grid)
        content_hash = _domain_sha256(
            b"SYNTHETIC_MAGNETOGRAM_CONTENT_V1\0",
            _canonical_json_bytes({
                "jd_tdb": jd.hex(),
                "activity": activity.hex(),
                "shape": list(br_map.shape),
                "dtype": "<f8",
                "grid_sha256": grid_hash,
                "transform_version": SYNTHETIC_TRANSFORM_VERSION,
                "flux_balance_policy_version": SYNTHETIC_FLUX_POLICY_VERSION,
            }),
            np.asarray(br_map, dtype="<f8", order="C").tobytes(order="C"),
        )
        snapshot_id = SyntheticSnapshotId(
            schema_version=SYNTHETIC_SNAPSHOT_ID_VERSION,
            jd_tdb=jd,
            activity=activity,
            normalized_content_sha256=content_hash,
            carrington_rotation=carrington_rotation_number(jd),
            grid_sha256=grid_hash,
            grid_convention=grid.convention,
            grid_shape=(grid.mu.size, grid.phi_rad.size),
            row_order=grid.row_order,
        )
        return _ResolvedMagnetogram("synthetic", snapshot_id, br_map, grid)

    @staticmethod
    def _resolve_observed_snapshot(
        snapshot: gong.MagnetogramSnapshot,
        request_jd_tdb: float,
    ) -> _ResolvedMagnetogram:
        if not isinstance(snapshot, gong.MagnetogramSnapshot):
            raise ValueError("snapshot must be a validated MagnetogramSnapshot")
        field = PFSSCache._validate_observed_snapshot_contract(snapshot)
        PFSSCache._validate_observed_snapshot_attempt(snapshot, request_jd_tdb)
        return _ResolvedMagnetogram(
            "observed",
            snapshot.snapshot_id,
            field,
            snapshot.grid,
            provenance=snapshot.provenance,
        )

    @staticmethod
    def _validate_observed_snapshot_attempt(
        snapshot: gong.MagnetogramSnapshot,
        request_jd_tdb: float,
    ) -> None:
        """Require the provider map to be eligible for this PFSS attempt."""
        map_age_days = request_jd_tdb - snapshot.snapshot_id.reference_jd_tdb
        if map_age_days < -_OBSERVED_ATTEMPT_TIME_ATOL_DAYS:
            raise ValueError(
                "observed snapshot reference time is in the future relative to "
                "the requested JDTDB"
            )
        provider_lookback_days = (
            gong.GongArchiveLimits().max_lookback_hours / 24.0
        )
        if (
            map_age_days
            > provider_lookback_days + _OBSERVED_ATTEMPT_TIME_ATOL_DAYS
        ):
            raise ValueError(
                "observed snapshot reference time exceeds the provider lookback"
            )

    @staticmethod
    def _validate_observed_snapshot_contract(
        snapshot: gong.MagnetogramSnapshot,
    ) -> np.ndarray:
        """Re-run the complete frozen scientific snapshot contract."""
        sid = snapshot.snapshot_id
        provenance = snapshot.provenance
        field = snapshot.grid.validate_map(snapshot.field_gauss)
        if sid.schema_version != gong.SNAPSHOT_ID_VERSION:
            raise ValueError("snapshot schema version is not implemented")
        if sid.transform_version != gong.GONG_TRANSFORM_VERSION:
            raise ValueError("snapshot transform version is not implemented")
        if sid.coverage_semantics != gong.GONG_COVERAGE_SEMANTICS:
            raise ValueError("snapshot coverage semantics are not implemented")
        if sid.flux_balance_policy_version not in gong.IMPLEMENTED_FLUX_BALANCE_POLICY_VERSIONS:
            raise ValueError("snapshot flux-balance policy is not implemented")
        expected_flux_quality = (
            "flux-balanced-roundoff-only"
            if sid.flux_balance_policy_version == gong.FLUX_BALANCE_POLICY_VERSION
            else "flux-balanced-bounded-polarity-scaling"
        )
        frozen_provenance = (
            provenance.provider == "NSO/GONG"
            and provenance.source_kind == "observed"
            and provenance.product == gong.GONG_PRODUCT
            and provenance.product_token == gong.GONG_PRODUCT_TOKEN
            and provenance.time_scale_assumption == gong.GONG_TIME_ASSUMPTION
            and provenance.coverage_warning == gong.GONG_COVERAGE_WARNING
            and provenance.canonical_bunit == "G"
            and provenance.physical_quantity == "photospheric magnetic flux density"
            and provenance.radial_assumption == "provider-approximately-radial-v1"
            and provenance.polar_fill_status == "provider-polar-filled"
            and provenance.zero_point_status == "provider-zero-point-corrected"
            and provenance.quality_flags == ("complete-pixels", expected_flux_quality)
        )
        if not frozen_provenance:
            raise ValueError("snapshot provider provenance is inconsistent")
        try:
            gong._validate_context(gong.GongParseContext(
                request_jd_tdb=provenance.request_jd_tdb,
                source_url=provenance.source_url,
                filename=provenance.filename,
                compressed_sha256=provenance.compressed_sha256,
                retrieved_at_utc=provenance.retrieved_at_utc,
                retrieval_timeout_s=provenance.retrieval_timeout_s,
            ))
        except (TypeError, ValueError) as exc:
            raise ValueError("snapshot acquisition provenance is inconsistent") from exc
        filename_match = gong._FILENAME_RE.fullmatch(provenance.filename)
        if filename_match is None:
            raise ValueError("snapshot filename is inconsistent")
        filename_date = filename_match.group("date")
        expected_source_url = (
            f"{gong.GONG_ARCHIVE_BASE_URL}20{filename_date[:4]}/"
            f"mrzqs{filename_date}/{provenance.filename}"
        )
        if provenance.source_url != expected_source_url:
            raise ValueError("snapshot source URL and filename are inconsistent")
        limits = gong.GongParseLimits()
        if (
            not isinstance(provenance.native_header_bytes, bytes)
            or len(provenance.native_header_bytes) > limits.max_header_bytes
            or hashlib.sha256(provenance.native_header_bytes).hexdigest()
            != provenance.native_header_sha256
            or not gong._HEX_SHA256_RE.fullmatch(provenance.expanded_fits_sha256)
            or not gong._HEX_SHA256_RE.fullmatch(provenance.compressed_sha256)
            or not isinstance(provenance.native_fits_bytes, bytes)
            or not provenance.native_fits_bytes
            or len(provenance.native_fits_bytes) > limits.max_expanded_fits_bytes
            or hashlib.sha256(provenance.native_fits_bytes).hexdigest()
            != provenance.expanded_fits_sha256
        ):
            raise ValueError("snapshot artifact hashes are inconsistent")
        try:
            extracted_header = gong._native_header_bytes(
                provenance.native_header_bytes, limits.max_header_bytes
            )
            if extracted_header != provenance.native_header_bytes:
                raise ValueError("native header contains non-header bytes")
            native_header = gong.fits.Header.fromstring(
                provenance.native_header_bytes.decode("ascii"), sep=""
            )
            filename_metadata = gong._filename_metadata(provenance.filename)
            header_metadata = gong._validate_header_metadata(
                native_header, filename_metadata
            )
            native_bunit, gauss_factor = gong._validate_unit(native_header)
            expected_wcs, header_grid = gong._validate_wcs(
                native_header, header_metadata.long0_deg
            )
            reconstructed_fits = provenance.native_fits_bytes
            if gong._native_header_bytes(reconstructed_fits, limits.max_header_bytes) != extracted_header:
                raise ValueError("native artifact and header disagree")
        except (UnicodeDecodeError, TypeError, ValueError) as exc:
            raise ValueError("snapshot native header provenance is inconsistent") from exc
        if (
            header_metadata.reference_native_ut != provenance.reference_native_ut
            or header_metadata.reference_utc != provenance.reference_utc
            or header_metadata.revision != provenance.product_revision
            or header_metadata.car_rot != provenance.car_rot
            or header_metadata.long0_deg != provenance.long0_deg
            or header_metadata.credge != provenance.credge
            or header_metadata.crnow != provenance.crnow
            or native_bunit != provenance.native_bunit
            or not math.isclose(
                gauss_factor,
                provenance.gauss_conversion_factor,
                rel_tol=0.0,
                abs_tol=1e-15,
            )
            or expected_wcs != provenance.wcs
            or gong._grid_sha256(header_grid) != gong._grid_sha256(snapshot.grid)
            or hashlib.sha256(reconstructed_fits).hexdigest()
            != provenance.expanded_fits_sha256
        ):
            raise ValueError("snapshot native header fields are inconsistent")
        try:
            reparsed = gong.parse_gong_fits(
                reconstructed_fits,
                context=gong.GongParseContext(
                    request_jd_tdb=provenance.request_jd_tdb,
                    source_url=provenance.source_url,
                    filename=provenance.filename,
                    compressed_sha256=provenance.compressed_sha256,
                    retrieved_at_utc=provenance.retrieved_at_utc,
                    retrieval_timeout_s=provenance.retrieval_timeout_s,
                ),
                limits=limits,
            )
        except (TypeError, ValueError) as exc:
            raise ValueError("snapshot reconstructed FITS is invalid") from exc
        if (
            gong._grid_sha256(reparsed.grid) != gong._grid_sha256(snapshot.grid)
            or not np.array_equal(reparsed.field_gauss, field)
        ):
            raise ValueError("snapshot disagrees with reconstructed FITS")
        expected_grid_hash = gong._grid_sha256(snapshot.grid)
        if (
            sid.grid_sha256 != expected_grid_hash
            or sid.grid_convention != snapshot.grid.convention
            or sid.grid_shape != (snapshot.grid.mu.size, snapshot.grid.phi_rad.size)
            or sid.row_order != snapshot.grid.row_order
        ):
            raise ValueError("snapshot grid identity is inconsistent")
        longitude_step_deg = 360.0 / snapshot.grid.phi_rad.size
        grid_left_edge_deg = (
            math.degrees(float(snapshot.grid.phi_rad[0])) - longitude_step_deg / 2.0
        ) % 360.0

        def same_longitude(left: float, right: float) -> bool:
            return abs((left - right + 180.0) % 360.0 - 180.0) <= 1e-10

        if (
            not same_longitude(sid.long0_deg, provenance.long0_deg)
            or not same_longitude(sid.long0_deg, provenance.wcs.left_edge_longitude_deg)
            or not same_longitude(sid.long0_deg, grid_left_edge_deg)
        ):
            raise ValueError("snapshot longitude provenance is inconsistent")
        invariant_pairs = (
            (sid.product, provenance.product),
            (sid.product_revision, provenance.product_revision),
            (sid.reference_utc, provenance.reference_utc),
            (sid.reference_jd_tdb, provenance.reference_jd_tdb),
            (sid.coverage_start_jd_tdb, provenance.coverage_start_jd_tdb),
            (sid.coverage_end_jd_tdb, provenance.coverage_end_jd_tdb),
            (sid.coverage_semantics, provenance.coverage_semantics),
            (sid.crnow, provenance.crnow),
            (sid.current_carrington_rotation, provenance.current_carrington_rotation),
            (sid.current_central_meridian_deg, provenance.current_central_meridian_deg),
            (sid.credge, provenance.credge),
            (sid.car_rot, provenance.car_rot),
            (sid.long0_deg, provenance.long0_deg),
            (sid.transform_version, provenance.wcs.transform_version),
            (sid.row_order, provenance.wcs.row_order),
            (sid.flux_balance_policy_version, provenance.flux.policy_version),
            (sid.normalized_content_sha256, provenance.normalized_content_sha256),
        )
        if any(left != right for left, right in invariant_pairs):
            raise ValueError("snapshot identifier and provenance are inconsistent")

        try:
            reference = Time(
                sid.reference_utc.removesuffix("Z"), format="isot", scale="utc"
            )
        except (AttributeError, TypeError, ValueError) as exc:
            raise ValueError("snapshot reference UTC is invalid") from exc
        expected_reference_jd_tdb = float(reference.tdb.jd)
        expected_coverage_start_jd_tdb = float(
            (
                reference.tt
                - TimeDelta(
                    CARRINGTON_MEAN_SYNODIC_PERIOD_DAYS, format="jd", scale="tt"
                )
            ).tdb.jd
        )
        if (
            reference.utc.strftime("%Y-%m-%dT%H:%M:%SZ") != sid.reference_utc
            or abs(sid.reference_jd_tdb - expected_reference_jd_tdb)
            > _SNAPSHOT_TIME_ATOL_DAYS
            or abs(sid.coverage_start_jd_tdb - expected_coverage_start_jd_tdb)
            > _SNAPSHOT_TIME_ATOL_DAYS
            or abs(sid.coverage_end_jd_tdb - sid.reference_jd_tdb)
            > _SNAPSHOT_TIME_ATOL_DAYS
            or sid.coverage_start_jd_tdb >= sid.coverage_end_jd_tdb
        ):
            raise ValueError("snapshot reference time or coverage is inconsistent")

        carrington = provider_carrington_state_from_crnow(sid.crnow)
        expected_credge = sid.car_rot + ((360.0 - sid.long0_deg) % 360.0) / 360.0
        if (
            carrington.rotation_number != sid.current_carrington_rotation
            or sid.car_rot
            not in (
                sid.current_carrington_rotation,
                sid.current_carrington_rotation + 1,
            )
            or not same_longitude(
                carrington.current_longitude_deg,
                sid.current_central_meridian_deg,
            )
            or abs(sid.credge - expected_credge) > _SNAPSHOT_ROTATION_ATOL
        ):
            raise ValueError("snapshot Carrington metadata is inconsistent")
        PFSSCache._validate_observed_flux(field, provenance.flux)
        expected_content_hash = gong.normalized_content_sha256(
            field,
            snapshot.grid,
            product=sid.product,
            product_revision=sid.product_revision,
            transform_version=sid.transform_version,
            gauss_conversion_factor=provenance.gauss_conversion_factor,
            flux=provenance.flux,
        )
        if sid.normalized_content_sha256 != expected_content_hash:
            raise ValueError("snapshot normalized content hash is inconsistent")
        if reparsed.snapshot_id != sid or reparsed.provenance != provenance:
            raise ValueError("snapshot disagrees with reconstructed FITS")
        return field

    @staticmethod
    def _validate_observed_flux(
        field: np.ndarray, flux: gong.FluxBalanceMetrics
    ) -> None:
        """Re-derive the parser's balance metrics from its immutable field."""
        flat = np.asarray(field, dtype=np.float64, order="C").ravel(order="C")
        cell_area = 4.0 * math.pi / flat.size
        post_signed = math.fsum(float(value) for value in flat) * cell_area
        post_unsigned = math.fsum(abs(float(value)) for value in flat) * cell_area
        if flux.policy_version == gong.FLUX_BALANCE_POLICY_VERSION:
            pre_flat = flat + flux.removed_mean_g
            expected_positive_scale = 1.0
            expected_negative_scale = 1.0
        elif flux.policy_version == gong.SCALED_FLUX_BALANCE_POLICY_VERSION:
            expected_positive_scale = 1.0 - flux.signed_imbalance_fraction
            expected_negative_scale = 1.0 + flux.signed_imbalance_fraction
            if expected_positive_scale <= 0.0 or expected_negative_scale <= 0.0:
                raise ValueError("snapshot flux-balance provenance is inconsistent")
            pre_flat = np.where(
                flat > 0.0,
                flat / expected_positive_scale,
                np.where(flat < 0.0, flat / expected_negative_scale, flat),
            )
        else:
            raise ValueError("snapshot flux-balance provenance is inconsistent")
        pre_signed = math.fsum(float(value) for value in pre_flat) * cell_area
        pre_unsigned = math.fsum(abs(float(value)) for value in pre_flat) * cell_area
        acceptance_limit = max(1e-12 * pre_unsigned, 1e-12 * 4.0 * math.pi)
        imbalance_fraction = pre_signed / pre_unsigned if pre_unsigned > 0.0 else 0.0
        retained_correction = gong._RETAINED_GONG_SCALED_CORRECTION
        correction_values = (
            flux.corroborating_provider,
            flux.corroborating_product_sha256,
            flux.corroborating_input_map,
            flux.provider_correction_method,
            flux.provider_pre_mean_g,
            flux.provider_post_mean_g,
        )
        roundoff_corroboration_empty = all(
            value is None for value in correction_values
        )
        scaled_corroboration_valid = (
            flux.corroborating_provider == retained_correction.provider
            and flux.corroborating_product_sha256
            == retained_correction.product_sha256
            and flux.corroborating_input_map == retained_correction.input_map
            and flux.provider_correction_method
            == retained_correction.correction_method
            and isinstance(flux.provider_pre_mean_g, (int, float))
            and math.isfinite(flux.provider_pre_mean_g)
            and isinstance(flux.provider_post_mean_g, (int, float))
            and math.isfinite(flux.provider_post_mean_g)
            and math.isclose(
                flux.provider_pre_mean_g,
                retained_correction.pre_mean_g,
                rel_tol=0.0,
                abs_tol=5e-10,
            )
            and math.isclose(
                flux.provider_post_mean_g,
                retained_correction.post_mean_g,
                rel_tol=0.0,
                abs_tol=5e-10,
            )
            and abs(flux.provider_pre_mean_g - pre_signed / (4.0 * math.pi))
            <= gong.TRUSTED_SCALED_PRE_MEAN_TOLERANCE_G
            and abs(flux.provider_post_mean_g - post_signed / (4.0 * math.pi))
            <= gong.TRUSTED_SCALED_POST_MEAN_TOLERANCE_G
        )

        def agrees(actual: float, expected: float) -> bool:
            return math.isfinite(actual) and math.isclose(
                actual, expected, rel_tol=2e-13, abs_tol=2e-12
            )

        if (
            flux.policy_version not in gong.IMPLEMENTED_FLUX_BALANCE_POLICY_VERSIONS
            or not agrees(
                flux.scaled_correction_limit_fraction,
                gong.SCALED_FLUX_IMBALANCE_LIMIT,
            )
            or not agrees(flux.signed_imbalance_fraction, imbalance_fraction)
            or not agrees(flux.positive_scale_factor, expected_positive_scale)
            or not agrees(flux.negative_scale_factor, expected_negative_scale)
            or not agrees(flux.pre_signed_flux_g_sr, pre_signed)
            or not agrees(flux.pre_unsigned_flux_g_sr, pre_unsigned)
            or not agrees(flux.acceptance_limit_g_sr, acceptance_limit)
            or not agrees(flux.post_signed_flux_g_sr, post_signed)
            or not agrees(flux.post_unsigned_flux_g_sr, post_unsigned)
            or abs(post_signed) > acceptance_limit
            or (
                flux.policy_version == gong.FLUX_BALANCE_POLICY_VERSION
                and (
                    not roundoff_corroboration_empty
                    or not agrees(flux.removed_g00_g, flux.removed_mean_g)
                    or abs(pre_signed) > acceptance_limit
                )
            )
            or (
                flux.policy_version == gong.SCALED_FLUX_BALANCE_POLICY_VERSION
                and (
                    not scaled_corroboration_valid
                    or not agrees(flux.removed_mean_g, 0.0)
                    or not agrees(
                        flux.removed_g00_g, pre_signed / (4.0 * math.pi)
                    )
                    or abs(pre_signed) <= acceptance_limit
                    or abs(imbalance_fraction)
                    > gong.SCALED_FLUX_IMBALANCE_LIMIT
                )
            )
        ):
            raise ValueError("snapshot flux-balance provenance is inconsistent")

    def _compute_solution(
        self, snapshot: _ResolvedMagnetogram, key: PFSSSolutionKey
    ) -> dict[str, Any]:
        """Compute one immutable-input PFSS solution outside cache locks."""
        config = key.config
        br_map = snapshot.field_gauss
        grid = snapshot.grid

        # Project onto spherical harmonics
        g_lm, h_lm = project_spherical_harmonics(
            br_map, lmax=config.lmax, grid=grid
        )

        # Solve PFSS
        field = pfss_solve(
            g_lm, h_lm, lmax=config.lmax, r_ss=config.source_surface_radii
        )

        return self._compute_field_products(field, config, br_map=br_map, grid=grid)

    @staticmethod
    def _compute_field_products(field, config, *, br_map=None, grid=None):
        """Common production tracing/WSA path for grid and native spectral inputs."""

        # Trace field lines (for visualization)
        lines = trace_field_lines(
            field, n_lines=config.line_count, br_map=br_map, grid=grid
        )

        # Compute the versioned WSA-inspired visualization velocity map.
        wsa_result = compute_wsa_velocity_map(
            field, br_map=br_map,
            n_lat=config.wsa_n_lat, n_lon=config.wsa_n_lon,
        )

        open_count = sum(1 for line in lines if line["state"] == "open")
        closed_count = sum(1 for line in lines if line["state"] == "closed")
        indeterminate_count = sum(1 for line in lines if line["state"] == "indeterminate")

        return {
            "line_count": len(lines),
            "open_line_count": open_count,
            "closed_line_count": closed_count,
            "indeterminate_line_count": indeterminate_count,
            "lines": lines,
            "wsa": {
                "mean_velocity_kms": wsa_result["mean_velocity_kms"],
                "grid_resolution": f"{config.wsa_n_lat}x{config.wsa_n_lon}",
                "model": wsa_result.get("model", WSA_MODEL_VERSION),
                "calibration_status": wsa_result.get(
                    "calibration_status", WSA_CALIBRATION_STATUS,
                ),
                "provider_feature_evidence": copy.deepcopy(
                    wsa_result.get("provider_feature_evidence")
                ),
                "valid_fraction": wsa_result.get("valid_fraction", 0.0),
                "indeterminate_fraction": wsa_result.get(
                    "indeterminate_fraction", 1.0,
                ),
                "coverage_fraction": wsa_result.get("coverage_fraction", 0.0),
                "quality_reasons": list(wsa_result.get(
                    "quality_reasons", ["wsa_result_metadata_incomplete"],
                )),
                "source_surface_radii": wsa_result.get(
                    "source_surface_radii", float(field.r_ss),
                ),
                "boundary_distance_method": wsa_result.get(
                    "boundary_distance_method", "unavailable",
                ),
                "lookup_max_cell_diagonals": wsa_result.get(
                    "lookup_max_cell_diagonals", WSA_LOOKUP_MAX_CELL_DIAGONALS,
                ),
            },
            "_wsa_result": wsa_result,  # internal, not serialized to JSON
        }
