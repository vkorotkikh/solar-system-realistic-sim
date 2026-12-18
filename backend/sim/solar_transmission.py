"""Direct, unscattered beam on a horizontal surface under reference atmospheres.

A vertical column is a lower bound on the column traversed by an oblique
ray in a horizontally uniform atmosphere. Use the least optical depth in
each modeled band to bound transmission for any nonnegative spectrum.
These are reference conditions. High terrain, weather, unresolved spectral
windows, diffuse radiation and secondary particles lie outside this model.
"""

import math
import sys

# NASA reference atmospheres. Column mass in g/cm² is 0.1 P[Pa] / g[m/s²].
# Use dry air at 1014 mb on Earth and the low seasonal pressure at Mars'
# mean radius (4 mb). Treat the tenuous lunar exosphere as transparent.
# https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html
# https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html
# https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html
_EARTH_AIR_G_CM2 = 0.1 * 101_400 / 9.82
_MARS_AIR_G_CM2 = 0.1 * 400 / 3.73
_MARS_CO2_G_CM2 = _MARS_AIR_G_CM2 * 0.951 * (44.0 / 43.49)

# 0.1–0.8 nm spans 12.40–1.55 keV. Use the even more penetrating 15 keV
# tabulation. All intervening entries, including both sides of the Ar edge,
# exceed the 15 keV values. Mass attenuation in cm²/g is 1.614 for dry air
# and (12 × 0.8071 + 32 × 1.836) / 44 ≈ 1.56 for CO₂. Round both down.
# https://physics.nist.gov/PhysRefData/XrayMassCoef/chap2.html
# https://physics.nist.gov/PhysRefData/XrayMassCoef/ComTab/air.html
# https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z06.html
# https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z08.html
_XRAY_MIN_CM2_G = 1.5

# Count only O₂ in 10–91.2 nm, avoiding dependence on CO₂ line structure.
# For linear interpolation on Pandya & Haider's Table A1, the minimum
# between 10 and 92.5 nm is 1.4 Mb at 10 nm. The Leiden O₂ compilation
# (Brion 1979, Holland 1993) exceeds 2 Mb at all samples bracketing our
# band. Round down to 1 Mb. This is a bound at the tables' resolution.
# https://doi.org/10.1002/2014JA020063
# https://home.strw.leidenuniv.nl/~ewine/photo/data/photo_data/cross_sections/O2/O2.txt
# https://www.bipm.org/en/measurement-units/si-defining-constants
_EUV_MIN_CM2_PER_O2 = 1e-18
_AVOGADRO = 6.02214076e23
_EARTH_O2_PER_CM2 = _EARTH_AIR_G_CM2 / 28.97 * 0.2095 * _AVOGADRO
_MARS_O2_PER_CM2 = _MARS_AIR_G_CM2 / 43.49 * 0.0016 * _AVOGADRO


def _upper_transmission(min_optical_depth: float) -> float:
    # Round exp(−τ) up to a power of ten. Stop at 1e−30 for reporting,
    # so even optically thick columns have a finite, positive upper bound.
    decades = math.floor(min_optical_depth / math.log(10.0))
    return 10.0 ** -min(30, decades)


_TRANSMISSION_UPPER = {
    "earth": {
        "xray": _upper_transmission(_EARTH_AIR_G_CM2 * _XRAY_MIN_CM2_G),
        "euv": _upper_transmission(_EARTH_O2_PER_CM2 * _EUV_MIN_CM2_PER_O2),
    },
    "mars": {
        "xray": _upper_transmission(_MARS_CO2_G_CM2 * _XRAY_MIN_CM2_G),
        "euv": _upper_transmission(_MARS_O2_PER_CM2 * _EUV_MIN_CM2_PER_O2),
    },
    "moon": {"xray": 1.0, "euv": 1.0},
}


def surface_flux(
    body: str, band: str, normal_w_m2: float, mu: float = 1.0
) -> dict[str, float | str]:
    """Project beam-normal irradiance and apply the vertical transmission bound.

    Only upper_w_m2 includes the cosine of solar zenith angle. The direct
    point-source beam contributes exactly zero at and below the horizon.
    """
    if not isinstance(body, str) or body not in _TRANSMISSION_UPPER:
        raise ValueError("unsupported body")
    if not isinstance(band, str) or band not in _TRANSMISSION_UPPER[body]:
        raise ValueError("unsupported band")
    if (
        not isinstance(normal_w_m2, (float, int))
        or isinstance(normal_w_m2, bool)
        or not 0.0 <= normal_w_m2 <= sys.float_info.max
    ):
        raise ValueError("normal_w_m2 must be finite and nonnegative")
    if not isinstance(mu, (float, int)) or isinstance(mu, bool) or not -1.0 <= mu <= 1.0:
        raise ValueError("mu must be finite and in [-1, 1]")

    transmission = _TRANSMISSION_UPPER[body][band]
    upper = 0.0
    if mu > 0.0 and normal_w_m2 > 0.0:
        # Round positive products that underflow up to the smallest float.
        upper = max(math.ulp(0.0), normal_w_m2 * mu * transmission)
    return {
        "upper_w_m2": upper,
        "kind": "airless" if body == "moon" else "upper_bound",
        "transmission_upper": transmission,
    }
