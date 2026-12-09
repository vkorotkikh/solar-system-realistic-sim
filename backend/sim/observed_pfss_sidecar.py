"""The observed-PFSS sidecar: one file of real NSO/GONG field lines (stage A1, ADR 0009).

``scripts/observed_pfss_probe.py`` builds and writes the file and the route
``GET /solar/observed/pfss`` loads and serves it. Both go through this module,
so the writer and the reader cannot drift apart.
"""
from __future__ import annotations

import json
import math
import os
import sys
import tempfile
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import numpy as np

from sim import gong_magnetogram as gong
from sim.pfss_magnetogram import (
    PFSS_DECOMPOSITION_VERSION,
    _serialize_snapshot_id,
    compute_pfss_from_coefficients,
    project_spherical_harmonics,
)
from sim.solar_frames import CARRINGTON_FRAME_TOLERANCE_DEG, carrington_frame_check, frame_delta_passes
from sim.solar_time import CARRINGTON_MEAN_SYNODIC_PERIOD_DAYS

SCHEMA_NAME = "observed_pfss_sidecar"
SCHEMA_VERSION = 1
GENERATOR_VERSION = "observed-pfss-probe-v1"
SIDECAR_VARIABLE = "SOLAR_OBSERVED_PFSS_SIDECAR"
DEFAULT_DEGREE = 90
DEFAULT_LINE_COUNT = 200
# The solver traces at least 8 lines whatever it is asked for, and refuses more than 500.
MIN_LINE_COUNT = 8
MAX_LINE_COUNT = 500
SOURCE_SURFACE_RADII = 2.5
SEEDING = "uniform"
# Owner decision G1: a map is drawn within one mean synodic rotation of its reference time.
WINDOW_HALF_WIDTH_DAYS = CARRINGTON_MEAN_SYNODIC_PERIOD_DAYS
# A window read back from the file may differ from the map time plus or minus the half width by float rounding only.
WINDOW_TOLERANCE_DAYS = 1e-6
# The frame the arcs are written in; the page draws them through solarFrame.ts on this assumption.
GEOMETRY_FRAME = {"frame": "IAU_SUN", "rotation_state": "body_fixed", "length_unit": "solar_radius", "source_kind": "observed"}
DRAWABLE_STATES = ("open", "closed")
LINE_FIELDS = ("id", "state", "polarity", "arc", "footpoint_lat_deg", "footpoint_lon_deg")
# The smallest wind grid the solver accepts: the sidecar carries lines only, and
# the lines do not depend on it (a test pins that).
_WSA_GRID = {"wsa_n_lat": 2, "wsa_n_lon": 2}

# Every reason a file can be refused for, as logged by the route.
INVALID_REASONS = (
    "not_utf8", "not_json", "schema_name", "schema_version", "schema_field", "non_finite",
    "lines_empty", "arc_too_short", "no_drawable_line", "window_order", "frame_check_inconsistent",
    "too_deep", "duplicate_line_id", "line_counts_mismatch", "window_mismatch",
)
# Every number the page reads besides the window and the lines (checkObservedSidecar in
# src/frontend/features/solar/observedPfssClient.ts), so the route never serves a file the page refuses.
REQUIRED_NUMBERS = (
    ("map_reference_jd_tdb",), ("degree",), ("source_surface_radii",),
    ("flux_correction", "q"), ("flux_correction", "residual_monopole_g"),
    ("carrington_check", "delta_deg"), ("carrington_check", "tolerance_deg"),
    ("line_counts", "open"), ("line_counts", "closed"), ("line_counts", "unresolved"),
)


class SidecarError(ValueError):
    """A sidecar that cannot be built or accepted, with a fixed reason code."""

    def __init__(self, reason: str, detail: str):
        self.reason = reason
        self.detail = detail
        super().__init__(f"{reason}: {detail}")


def build_sidecar(
    snapshot: gong.MagnetogramSnapshot,
    *,
    generated_at_utc: str,
    degree: int = DEFAULT_DEGREE,
    line_count: int = DEFAULT_LINE_COUNT,
    timings: dict[str, float] | None = None,
) -> dict[str, Any]:
    """Solve the potential field of one admitted map and describe it as a sidecar.

    ``timings``, when given, receives ``fit_seconds`` and ``solve_seconds``.
    """
    if isinstance(degree, bool) or not isinstance(degree, int) or degree < 1:
        raise ValueError("degree must be a positive integer")
    if (isinstance(line_count, bool) or not isinstance(line_count, int)
            or not MIN_LINE_COUNT <= line_count <= MAX_LINE_COUNT):
        raise ValueError(f"line_count must be an integer from {MIN_LINE_COUNT} to {MAX_LINE_COUNT}")
    sid = snapshot.snapshot_id
    flux = snapshot.provenance.flux
    started = time.perf_counter()
    g_lm, h_lm = project_spherical_harmonics(snapshot.field_gauss, degree, grid=snapshot.grid)
    fitted = time.perf_counter()
    product = compute_pfss_from_coefficients(
        np.stack([g_lm, h_lm]),
        source_surface_radii=SOURCE_SURFACE_RADII,
        line_count=line_count,
        **_WSA_GRID,
    )
    if timings is not None:
        timings["fit_seconds"] = fitted - started
        timings["solve_seconds"] = time.perf_counter() - fitted
    lines = [{field: line[field] for field in LINE_FIELDS} for line in product["lines"]]
    counts = _count_states(lines)
    if counts["open"] + counts["closed"] == 0:
        raise SidecarError("no_drawable_line", "the solution has no open or closed field line")
    payload = {
        "schema": {"name": SCHEMA_NAME, "version": SCHEMA_VERSION},
        "snapshot_id": _serialize_snapshot_id(sid),
        "map_reference_utc": sid.reference_utc,
        "map_reference_jd_tdb": sid.reference_jd_tdb,
        "valid_from_jd_tdb": sid.reference_jd_tdb - WINDOW_HALF_WIDTH_DAYS,
        "valid_until_jd_tdb": sid.reference_jd_tdb + WINDOW_HALF_WIDTH_DAYS,
        "flux_correction": {
            "policy_version": flux.policy_version,
            "q": flux.signed_imbalance_fraction,
            "positive_scale": flux.positive_scale_factor,
            "negative_scale": flux.negative_scale_factor,
            "residual_monopole_g": flux.post_signed_flux_g_sr / (4.0 * math.pi),
        },
        "carrington_check": carrington_frame_check(sid.reference_jd_tdb, sid.current_central_meridian_deg),
        "degree": degree,
        "line_count": len(lines),
        "source_surface_radii": SOURCE_SURFACE_RADII,
        "decomposition_version": PFSS_DECOMPOSITION_VERSION,
        "seeding": SEEDING,
        "line_counts": counts,
        "lines": lines,
        "geometry_frame": dict(GEOMETRY_FRAME),
        "generated_at_utc": generated_at_utc,
        "generator_version": GENERATOR_VERSION,
    }
    # Return exactly what a reader of the file gets: JSON has no tuples and no NaN.
    payload = json.loads(serialize_sidecar(payload))
    validate_sidecar(payload)
    return payload


def _count_states(lines: list[dict[str, Any]]) -> dict[str, int]:
    counts = {"open": 0, "closed": 0, "unresolved": 0}
    for line in lines:
        counts[line["state"] if line["state"] in DRAWABLE_STATES else "unresolved"] += 1
    return counts


def serialize_sidecar(payload: dict[str, Any]) -> bytes:
    """The file's bytes: compact JSON that can hold no NaN or Infinity."""
    return json.dumps(payload, allow_nan=False, separators=(",", ":")).encode("utf-8")


def _is_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _require_finite(value: object) -> None:
    """Refuse a non-finite number anywhere in the document (``1e999`` parses to infinity).

    An integer too large for a float counts too: Python cannot compare it with a float
    tolerance, and the page's ``JSON.parse`` would read it as infinity.
    """
    if isinstance(value, float) and not math.isfinite(value):
        raise SidecarError("non_finite", "the file holds a number that is not finite")
    if isinstance(value, int) and not isinstance(value, bool) and abs(value) > sys.float_info.max:
        raise SidecarError("non_finite", "the file holds an integer too large for a float")
    if isinstance(value, dict):
        for item in value.values():
            _require_finite(item)
    elif isinstance(value, list):
        for item in value:
            _require_finite(item)


def validate_sidecar(payload: object) -> None:
    """Check what the route promises its clients; raises ``SidecarError`` with one reason."""
    if not isinstance(payload, dict):
        raise SidecarError("schema_field", "the document is not a JSON object")
    schema = payload.get("schema")
    if not isinstance(schema, dict) or schema.get("name") != SCHEMA_NAME:
        raise SidecarError("schema_name", "the schema name is not observed_pfss_sidecar")
    if schema.get("version") != SCHEMA_VERSION or isinstance(schema.get("version"), bool):
        raise SidecarError("schema_version", "the schema version is not supported")
    _require_finite(payload)
    lines = payload.get("lines")
    if not isinstance(lines, list):
        raise SidecarError("schema_field", "lines is not a list")
    if not lines:
        raise SidecarError("lines_empty", "the file has no field line")
    drawable = 0
    for line in lines:
        if not isinstance(line, dict) or not isinstance(line.get("state"), str):
            raise SidecarError("schema_field", "a line has no state")
        arc = line.get("arc")
        if not isinstance(arc, list):
            raise SidecarError("schema_field", "a line has no arc")
        if len(arc) < 2:
            raise SidecarError("arc_too_short", "a line's arc has fewer than two points")
        for point in arc:
            if not isinstance(point, list) or len(point) != 3 or not all(_is_number(c) for c in point):
                raise SidecarError("schema_field", "an arc point is not three numbers")
        # The tracer writes +1 (field points outward at the footpoint) or -1; the page colours open lines by it.
        if not _is_number(line.get("polarity")) or line["polarity"] not in (1, -1):
            raise SidecarError("schema_field", "a line's polarity is not +1 or -1")
        if not isinstance(line.get("id"), str) or not line["id"]:
            raise SidecarError("schema_field", "a line's id is not a non-empty string")
        # The tracer rounds to 0.1 degree, so a longitude just below 360 is written as 360.0.
        lat, lon = line.get("footpoint_lat_deg"), line.get("footpoint_lon_deg")
        if not (_is_number(lat) and -90.0 <= lat <= 90.0 and _is_number(lon) and 0.0 <= lon <= 360.0):
            raise SidecarError("schema_field", "a line's footpoint is not a latitude and a longitude in degrees")
        drawable += line["state"] in DRAWABLE_STATES
    if drawable == 0:
        raise SidecarError("no_drawable_line", "the file has no open or closed field line")
    if len({line["id"] for line in lines}) != len(lines):
        raise SidecarError("duplicate_line_id", "two lines share an id")
    if payload.get("geometry_frame") != GEOMETRY_FRAME:
        raise SidecarError("schema_field", "geometry_frame is not IAU_SUN, body-fixed, in solar radii, observed")
    check = payload.get("carrington_check")
    if not isinstance(check, dict) or not isinstance(check.get("pass"), bool):
        raise SidecarError("schema_field", "carrington_check.pass is not a boolean")
    window = (payload.get("valid_from_jd_tdb"), payload.get("valid_until_jd_tdb"))
    if not all(_is_number(edge) for edge in window):
        raise SidecarError("schema_field", "the window's two dates are not numbers")
    if window[0] > window[1]:
        raise SidecarError("window_order", "the window ends before it starts")
    for path in REQUIRED_NUMBERS:
        value: object = payload
        for key in path:
            value = value.get(key) if isinstance(value, dict) else None
        if not _is_number(value):
            raise SidecarError("schema_field", f"{'.'.join(path)} is not a number")
    line_count = payload.get("line_count")
    if payload["line_counts"] != _count_states(lines) or not _is_number(line_count) or line_count != len(lines):
        raise SidecarError("line_counts_mismatch", "line_count or line_counts disagree with the lines")
    # Owner decision G1: the window is the map time plus or minus one mean synodic rotation, nothing else.
    centre = payload["map_reference_jd_tdb"]
    if (abs(window[0] - (centre - WINDOW_HALF_WIDTH_DAYS)) > WINDOW_TOLERANCE_DAYS
            or abs(window[1] - (centre + WINDOW_HALF_WIDTH_DAYS)) > WINDOW_TOLERANCE_DAYS):
        raise SidecarError("window_mismatch", "the window is not one mean synodic rotation either side of the map time")
    reference = payload.get("map_reference_utc")
    try:
        datetime.fromisoformat(reference)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        raise SidecarError("schema_field", "map_reference_utc is not an ISO 8601 time") from None
    # The verdict must follow from the numbers beside it, under the tolerance the frame check uses.
    if (check["tolerance_deg"] > CARRINGTON_FRAME_TOLERANCE_DEG
            or check["pass"] != frame_delta_passes(check["delta_deg"], check["tolerance_deg"])):
        raise SidecarError("frame_check_inconsistent", "carrington_check.pass does not follow from delta_deg")


def _refuse_constant(name: str) -> None:
    raise SidecarError("non_finite", f"the file holds the literal {name}")


def load_sidecar(raw: bytes) -> dict[str, Any]:
    """Decode, parse and validate a sidecar's bytes."""
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise SidecarError("not_utf8", "the file is not UTF-8") from exc
    try:
        payload = json.loads(text, parse_constant=_refuse_constant)
        validate_sidecar(payload)
    except SidecarError:
        raise
    except RecursionError as exc:  # parsing or the finiteness walk; the C parser goes deeper than Python
        raise SidecarError("too_deep", "the file is nested too deeply") from exc
    except ValueError as exc:
        raise SidecarError("not_json", "the file is not JSON") from exc
    return payload


def configured_path(value: str) -> Path | None:
    """The path a value of SOLAR_OBSERVED_PFSS_SIDECAR names, or None when the value is blank.

    The backend and the probe both read the variable through this, so the probe never writes
    where the backend will not read. The launcher starts the backend inside backend/, so a
    relative path, or a ~ that no shell expanded, would point somewhere else: it is refused.
    """
    text = value.strip()
    if not text:
        return None
    path = Path(text)
    if not path.is_absolute():
        raise ValueError(f"{SIDECAR_VARIABLE} must be an absolute path.")
    return path


def write_sidecar(raw: bytes, path: str | os.PathLike[str]) -> None:
    """Write the file so that a reader sees the old bytes or the new ones, never a part.

    The bytes go to a uniquely named temporary file beside the target, are
    flushed to disk, and replace the target in one rename. On any failure the
    temporary file is removed and an existing sidecar is left as it was.
    """
    target = Path(path)
    descriptor, temporary = tempfile.mkstemp(dir=target.parent, prefix=f".{target.name}.", suffix=".tmp")
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(raw)
            handle.flush()
            os.fsync(handle.fileno())
            # mkstemp makes the file readable by its owner only; give it the mode a new file gets.
            umask = os.umask(0)
            os.umask(umask)
            os.fchmod(handle.fileno(), 0o666 & ~umask)
        os.replace(temporary, target)
    except BaseException:
        try:
            os.unlink(temporary)
        except FileNotFoundError:
            pass
        raise
