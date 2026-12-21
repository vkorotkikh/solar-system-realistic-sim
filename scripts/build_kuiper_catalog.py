#!/usr/bin/env python3
"""Build the Kuiper belt catalog offline from JPL's pinned list of trans-Neptunian objects.

Refresh the input explicitly with `capture_catalog_sources.py --kind kuiper`. The
bundle is validated without publication by default; pass --write to publish it,
or --check to compare the committed bytes.

Selection (owner's choice, 2026-12-20): JPL orbit condition code 0-7. Pluto stays a
planet-catalog body. The eight named objects keep their Horizons-checked orbits in
src/sim/kuiperBelt.ts, so their rows are left out here and only their satellite counts
are recorded.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import struct
from pathlib import Path
from typing import Any

from catalog_sources import SOURCE_DIR, SourceStore, json_bytes, publish_directory, request_url
from fetch_jpl_sbdb import SBDB_API_URL, kuiper_query_params

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT_DIR = PROJECT_ROOT / "public" / "data" / "kuiper-catalog"
BIN_NAME = "kuiper_sbdb_tno.bin"
META_NAME = "kuiper_sbdb_tno.meta.json"
MAGIC = b"KBOC"
VERSION = 1
HEADER_FORMAT = "<4sBBBBI"
HEADER_BYTES = struct.calcsize(HEADER_FORMAT)
# source id; float64 epoch_jd, a, e, i, node, periapsis, mean anomaly, period, H, diameter, albedo;
# u8 condition code, satellites, orbit bin, flags
RECORD_FORMAT = "<I11dBBBB"
STRIDE_BYTES = struct.calcsize(RECORD_FORMAT)
CONDITION_CODE_MAX = 7

PLUTO_SPKID = 20134340
# Same order as NAMED_KBOS in src/sim/kuiperBelt.ts: Eris, Makemake, Haumea, Sedna, Quaoar, Orcus, Gonggong, Varuna.
NAMED_SPKIDS = (20136199, 20136472, 20136108, 20090377, 20050000, 20090482, 20225088, 20020000)

# Orbit bins: the KBOClass codes of src/sim/kuiperBelt.ts. Illustrative bins from a, e and i,
# not a dynamical classification (no resonance libration is checked).
CLASSICAL, RESONANCE_CANDIDATE, SCATTERED, DETACHED = 0, 1, 2, 3
RESONANCES_AU = (39.4, 47.8)   # 3:2 and 2:1 with Neptune
RESONANCE_HALF_WIDTH_AU = 0.4
COLD_MAX_INCLINATION_DEG, COLD_MAX_ECCENTRICITY = 5.0, 0.1
# Median geometric albedos, Lacerda et al. 2014 (ApJ 793 L2), table 1: cold classicals 0.15,
# hot classicals 0.08, plutinos 0.09 (used for every resonance candidate), scattered disc 0.05,
# detached 0.17.
COLD_CLASSICAL_ALBEDO, HOT_CLASSICAL_ALBEDO = 0.15, 0.08
ALBEDO_BY_BIN = {RESONANCE_CANDIDATE: 0.09, SCATTERED: 0.05, DETACHED: 0.17}
FLAG_DIAMETER_MEASURED, FLAG_ALBEDO_MEASURED, FLAG_COLD_CLASSICAL = 1, 2, 4


def _number(value: Any) -> float | None:
    try:
        number = float(value)
        return number if math.isfinite(number) else None
    except (TypeError, ValueError):
        return None


def _required(row: dict, name: str, lo: float = -math.inf, hi: float = math.inf) -> float:
    value = _number(row.get(name))
    if value is None or not lo <= value <= hi:
        raise ValueError(f"invalid/missing {name} for source {row.get('spkid')}")
    return value


def orbit_bin(a_au: float, e: float, i_deg: float) -> tuple[int, bool]:
    """(bin, cold classical) from the orbit alone."""
    perihelion_au = a_au * (1 - e)
    # Cold classicals come first: the belt's outer edge at 47.4-48 AU lies inside the 2:1 band,
    # and a flat, near-circular orbit there is a classical one.
    if 42.0 <= a_au <= 48.0 and i_deg < COLD_MAX_INCLINATION_DEG and e < COLD_MAX_ECCENTRICITY:
        return CLASSICAL, True
    if any(abs(a_au - r) <= RESONANCE_HALF_WIDTH_AU for r in RESONANCES_AU):
        return RESONANCE_CANDIDATE, False
    if a_au <= 48.0 and perihelion_au >= 30.0:
        return CLASSICAL, False
    if a_au > 48.0 and perihelion_au >= 40.0:
        return DETACHED, False
    return SCATTERED, False


def build_records(rows: list[dict]) -> list[dict]:
    records = []
    for row in rows:
        source_id = int(_required(row, "spkid", 1, 0xFFFFFFFF))
        a_au = _required(row, "a", 25, 1e6)
        e = _required(row, "e", 0, math.nextafter(1.0, 0))
        i_deg = _required(row, "i", 0, 180)
        bin_code, cold = orbit_bin(a_au, e, i_deg)
        measured_albedo = _number(row.get("albedo"))
        if measured_albedo is not None and not 0 < measured_albedo <= 1:
            raise ValueError(f"invalid albedo for source {source_id}")
        albedo = measured_albedo or (COLD_CLASSICAL_ALBEDO if cold else
                                     HOT_CLASSICAL_ALBEDO if bin_code == CLASSICAL else ALBEDO_BY_BIN[bin_code])
        measured_diameter = _number(row.get("diameter"))
        h_mag = _number(row.get("h"))
        if measured_diameter and measured_diameter > 0:
            diameter_km = measured_diameter
        elif h_mag is not None:
            # D in km: Harris & Harris 1997, as JPL CNEOS's size estimator.
            diameter_km = 1329.0 / math.sqrt(albedo) * 10.0 ** (-h_mag / 5.0)
        else:
            raise ValueError(f"no brightness or diameter for source {source_id}")
        condition = int(_required(row, "condition_code", 0, 9))
        satellites = int(_number(row.get("sats")) or 0)
        records.append({
            "source_id": source_id, "epoch_jd": _required(row, "epoch", 1), "a_au": a_au, "e": e, "i_deg": i_deg,
            "ascending_node_deg": _required(row, "om") % 360, "arg_periapsis_deg": _required(row, "w") % 360,
            "mean_anomaly_deg": _required(row, "ma") % 360, "period_days": _required(row, "per", math.nextafter(0.0, 1)),
            "h_mag": h_mag if h_mag is not None else math.nan, "diameter_km": diameter_km, "albedo": albedo,
            "condition_code": condition, "satellites": min(satellites, 255), "orbit_bin": bin_code,
            "diameter_measured": bool(measured_diameter and measured_diameter > 0),
            "albedo_measured": measured_albedo is not None, "cold_classical": cold,
        })
    records.sort(key=lambda record: record["source_id"])
    return records


def select(rows: list[dict]) -> tuple[list[dict], dict[str, int]]:
    reasons = ["not_tno", "pluto_is_a_planet_catalog_body", "named_objects_kept_from_horizons",
               "no_condition_code", "condition_code_above_7", "no_brightness_or_diameter"]
    excluded = dict.fromkeys(reasons, 0)
    kept = []
    for row in rows:
        source_id = int(_required(row, "spkid", 1, 0xFFFFFFFF))
        condition = _number(row.get("condition_code"))
        reason = ("not_tno" if row.get("class") != "TNO"
                  else "pluto_is_a_planet_catalog_body" if source_id == PLUTO_SPKID
                  else "named_objects_kept_from_horizons" if source_id in NAMED_SPKIDS
                  else "no_condition_code" if condition is None
                  else "condition_code_above_7" if condition > CONDITION_CODE_MAX
                  else "no_brightness_or_diameter" if _number(row.get("h")) is None and not _number(row.get("diameter"))
                  else None)
        if reason:
            excluded[reason] += 1
        else:
            kept.append(row)
    return build_records(kept), {key: value for key, value in excluded.items() if value}


def pack(records: list[dict]) -> bytes:
    payload = bytearray(struct.pack(HEADER_FORMAT, MAGIC, VERSION, 0, STRIDE_BYTES, 0, len(records)))
    for r in sorted(records, key=lambda record: record["source_id"]):
        flags = ((FLAG_DIAMETER_MEASURED if r["diameter_measured"] else 0) | (FLAG_ALBEDO_MEASURED if r["albedo_measured"] else 0)
                 | (FLAG_COLD_CLASSICAL if r["cold_classical"] else 0))
        payload.extend(struct.pack(
            RECORD_FORMAT, r["source_id"], r["epoch_jd"], r["a_au"], r["e"], r["i_deg"], r["ascending_node_deg"],
            r["arg_periapsis_deg"], r["mean_anomaly_deg"], r["period_days"], r["h_mag"], r["diameter_km"], r["albedo"],
            r["condition_code"], r["satellites"], r["orbit_bin"], flags,
        ))
    return bytes(payload)


def dataset_artifacts(source_dir: Path = SOURCE_DIR) -> dict[str, bytes]:
    store = SourceStore(source_dir)
    params = kuiper_query_params()
    raw = store.read(SBDB_API_URL, params)
    source = json.loads(raw)
    if source.get("signature", {}).get("version") != "1.0":
        raise ValueError("unsupported SBDB API source version")
    if source.get("fields") != params["fields"].split(","):
        raise ValueError("unexpected SBDB source fields")
    fields = [field.lower() for field in source["fields"]]
    if any(len(values) != len(fields) for values in source["data"]) or len(source["data"]) != int(source["count"]):
        raise ValueError("incomplete SBDB source")
    rows = [dict(zip(fields, values)) for values in source["data"]]
    by_id = {int(_required(r, "spkid", 1, 0xFFFFFFFF)): r for r in rows}
    missing = [spkid for spkid in (PLUTO_SPKID, *NAMED_SPKIDS) if spkid not in by_id]
    if missing:
        raise ValueError(f"named objects missing from the source: {missing}")
    records, excluded = select(rows)
    binary = pack(records)
    url = request_url(SBDB_API_URL, params)
    entry = store.manifest["responses"][hashlib.sha256(url.encode("ascii")).hexdigest()]
    bins = {"classical": CLASSICAL, "resonance_candidate": RESONANCE_CANDIDATE, "scattered": SCATTERED, "detached": DETACHED}
    meta = {
        "version": 1, "generated_utc": entry["capturedUtc"],
        "description": "Known trans-Neptunian objects from JPL's SBDB with orbit condition code 0-7. "
                       "Survey-biased toward bright objects; not the true population.",
        "query": {"endpoint": SBDB_API_URL, **params},
        "source": {"url": url, "sha256": entry["sha256"], "signature": source["signature"],
                   "captured_utc": entry["capturedUtc"], "matching_database_rows": int(source["count"])},
        "source_rows": len(rows), "stored_count": len(records),
        "checksum_sha256": hashlib.sha256(binary).hexdigest(), "checksum_algorithm_sha256": "sha256",
        "selection": {"condition_code_max": CONDITION_CODE_MAX, "excluded": excluded,
                      "pluto_spkid": PLUTO_SPKID, "named_spkids_in_kuiperBelt_ts_order": list(NAMED_SPKIDS)},
        # The app gives these named objects a modelled partner; their orbits come from Horizons.
        "named_satellites": {str(spkid): int(_number(by_id[spkid].get("sats")) or 0) for spkid in NAMED_SPKIDS},
        "counts": {
            "orbit_bin": {name: sum(r["orbit_bin"] == code for r in records) for name, code in bins.items()},
            "cold_classical": sum(r["cold_classical"] for r in records),
            "diameter_measured": sum(r["diameter_measured"] for r in records),
            "albedo_measured": sum(r["albedo_measured"] for r in records),
            "with_satellites": sum(r["satellites"] > 0 for r in records),
            "condition_code": {str(code): sum(r["condition_code"] == code for r in records) for code in range(CONDITION_CODE_MAX + 1)},
        },
        "fidelity": {
            "orbits": "SBDB osculating elements at each object's own epoch, full precision; two-body propagation, no planetary perturbations",
            "condition_code": "JPL orbit uncertainty parameter U (0 best, 9 worst); codes 6-7 can be degrees off along the orbit",
            "orbit_bin": "illustrative bins from a, e and i (cold classical = 42-48 AU, i < 5 deg and e < 0.1, tested first; then 3:2 and 2:1 bands of +-0.4 AU); not a dynamical classification",
            "albedo": "SBDB value where measured, else the bin's median from Lacerda et al. 2014",
            "diameter": "SBDB value where measured, else 1329 km / sqrt(albedo) * 10^(-H/5)",
            "satellites": "SBDB count of known satellites; the app draws one modelled partner per object with any",
            "appearance": "colours and shapes are illustrative",
        },
        "albedo_by_bin": {"cold_classical": COLD_CLASSICAL_ALBEDO, "hot_classical": HOT_CLASSICAL_ALBEDO,
                          "resonance_candidate": ALBEDO_BY_BIN[RESONANCE_CANDIDATE], "scattered": ALBEDO_BY_BIN[SCATTERED],
                          "detached": ALBEDO_BY_BIN[DETACHED]},
        "record_layout": {"format": "kboc_v1", "header": HEADER_FORMAT, "record": RECORD_FORMAT, "stride_bytes": STRIDE_BYTES,
                          "float64": ["epoch_jd", "a_au", "e", "i_deg", "ascending_node_deg", "arg_periapsis_deg",
                                      "mean_anomaly_deg", "period_days", "h_mag", "diameter_km", "albedo"],
                          "u8": ["condition_code", "satellites", "orbit_bin", "flags"],
                          "flags": {"diameter_measured": FLAG_DIAMETER_MEASURED, "albedo_measured": FLAG_ALBEDO_MEASURED,
                                    "cold_classical": FLAG_COLD_CLASSICAL},
                          "orbit_bin": bins},
        "scientific_references": ["https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html",
                                  "https://cneos.jpl.nasa.gov/tools/ast_size_est.html",
                                  "https://arxiv.org/abs/1406.1420"],
    }
    return {BIN_NAME: binary, META_NAME: json_bytes(meta)}


def build(output_dir: Path, source_dir: Path = SOURCE_DIR, *, check: bool = False, dry_run: bool = False) -> None:
    artifacts = dataset_artifacts(source_dir)
    if check:
        for name, content in artifacts.items():
            if not (output_dir / name).exists() or (output_dir / name).read_bytes() != content:
                raise ValueError(f"artifact differs: {output_dir / name}")
    elif not dry_run:
        publish_directory(output_dir, artifacts)
    count = json.loads(artifacts[META_NAME])["stored_count"]
    print(f"[kuiper] {'byte-identical' if check else 'validated' if dry_run else 'built'} {count:,} records: {output_dir}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR)
    parser.add_argument("--source-dir", type=Path, default=SOURCE_DIR)
    parser.add_argument("--offline", action="store_true", help="explicit default; the build never accesses the network")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--write", action="store_true", help="publish the validated bundle")
    mode.add_argument("--check", action="store_true", help="byte-compare without writing")
    mode.add_argument("--dry-run", action="store_true", help="validate and serialize without writing")
    args = parser.parse_args()
    build(args.output_dir, args.source_dir, check=args.check, dry_run=args.dry_run or not (args.write or args.check))
    if not args.write and not args.check:
        print("[kuiper] Preview only; pass --write to publish the validated bundle.")


if __name__ == "__main__":
    main()
