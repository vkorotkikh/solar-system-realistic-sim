"""Run from the repository root with the backend Python environment, without HTTP."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd() / "backend"))
from sim.solar_process_worker import execute_solar_physics_job, validate_solar_physics_result


def state(epoch):
    query = dict(epoch_jd_tdb=epoch, fidelity="high", max_features=180, forcing="hybrid", live_data=True)
    response = validate_solar_physics_result(execute_solar_physics_job(query), query)
    assert response["effective_forcing"] == "synthetic"
    return response


def candidates(epoch):
    sample = state(epoch)
    return {
        (item["id"], item["region_birth_jd_tdb"]): item
        for item in sample["corona"]["features"] if item["kind"] == "cme"
    }


def compare():
    start, end = 2460598.50, 2460598.51
    before, after = candidates(start), candidates(end)
    shared = before.keys() & after.keys()
    shrinking = sorted(
        key for key in shared
        if before[key]["peak_extent_solar_radii"] > after[key]["peak_extent_solar_radii"]
        and min(before[key]["expansion_speed_kms"], after[key]["expansion_speed_kms"]) > 0
    )
    key = next(k for k in shrinking if k[0] == "tube-0371")
    return {
        "epochs_jd_tdb": [start, end],
        "shared": len(shared),
        "shrinking_with_positive_speed": len(shrinking),
        "tube": key[0],
        "birth_jd_tdb": key[1],
        "peak_extent_solar_radii": [sample[key]["peak_extent_solar_radii"] for sample in [before, after]],
        "expansion_speed_kms": [sample[key]["expansion_speed_kms"] for sample in [before, after]],
    }


if __name__ == "__main__":
    print(json.dumps(compare(), indent=2))
