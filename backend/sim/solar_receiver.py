"""Offline geometric Sun-to-receiver distances for synthetic irradiance.

ERFA gives Earth's heliocentric position (epv00), the Moon's geocentric
offset (moon98) and Mars's heliocentric position (plan94, planet 4).
ERFA reports comparison maxima of 11.2 km for Earth position, 31.7 km
for the lunar offset and 9,000 km for Mars radius in the source notes.

Against JPL DE440s at each TDB midnight in the simulation interval, the
largest absolute range errors were 5.72 km (Earth), 20.01 km (Moon) and
8,269 km (Mars system barycenter). These sampled maxima do not bound
errors between samples. See test_solar_receiver.py for reference vectors.

https://github.com/liberfa/erfa/blob/master/src/epv00.c
https://github.com/liberfa/erfa/blob/master/src/moon98.c
https://github.com/liberfa/erfa/blob/master/src/plan94.c
"""

import math
from numbers import Real

import erfa

from .epoch_contract import SUPPORTED_JD_MAX_TDB, SUPPORTED_JD_MIN_TDB


def receiver_distance_au(body: str, jd_tdb: float) -> float:
    """Return the center-to-center range in AU at reception, before light delay."""
    if not isinstance(jd_tdb, Real) or not (
        SUPPORTED_JD_MIN_TDB <= jd_tdb <= SUPPORTED_JD_MAX_TDB
    ):
        raise ValueError("jd_tdb must be finite and within the simulation interval")

    days = float(jd_tdb) - erfa.DJ00
    if body == "mars":
        position = erfa.plan94(erfa.DJ00, days, 4)["p"]
    elif body in ("earth", "moon"):
        heliocentric, _ = erfa.epv00(erfa.DJ00, days)
        position = heliocentric["p"]
        if body == "moon":
            # At this accuracy the GCRS offset shares the BCRS axes and
            # moon98 accepts TDB in place of TT (ERFA notes 4 and 5).
            position = position + erfa.moon98(erfa.DJ00, days)["p"]
    else:
        raise ValueError("body must be earth, moon or mars")

    return math.hypot(*position)
