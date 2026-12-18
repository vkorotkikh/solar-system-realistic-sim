"""Check simultaneous heliocentric radii against independent JPL vectors."""

import math

import pytest

from sim.solar_receiver import receiver_distance_au


# JPL DE440s, geometric ICRF positions in km, rounded to the nearest metre.
# https://naif.jpl.nasa.gov/pub/naif/generic_kernels/spk/planets/de440s.bsp
# SHA256 c1c7feeab882263fc493a9d5a5b2ddd71b54826cdf65d8d17a76126b260a49f2
# For each JDTDB, evaluate S(a,b) = kernel[a,b].compute(jd) with jplephem 2.24.
# Subtract S(0,10) from S(0,3)+S(3,399), S(0,3)+S(3,301) and S(0,4)
# respectively. The Mars reference is the Mars system barycenter.
# Include each body's largest radius discrepancy at TDB midnight across
# 21,916 days from 1990-01-01 through 2050-01-01, inclusive.
_DE440S = [
    (2447892.5,
     (-26671493.608, 132727991.336, 57548135.065),
     (-26353373.104, 132533845.821, 57470303.895),
     (-146058548.047, -164808840.229, -71639526.257)),
    (2451545.0,
     (-26499033.677, 132757417.338, 57556718.471),
     (-26790642.062, 132490700.505, 57480615.983),
     (208048140.642, 209619.173, -5529162.313)),
    (2451867.5,
     (80617185.972, 113697734.333, 49293298.836),
     (80289913.501, 113850852.776, 49385393.837),
     (-238117912.601, 63634370.993, 35624400.919)),
    (2455383.25,
     (35405767.895, -135713167.342, -58835654.742),
     (35757284.514, -135566694.601, -58733839.646),
     (-229068033.829, -74527955.356, -27997128.207)),
    # Opposite lunar phases require both signs of the solar range offset.
    (2460409.25,
     (-141614561.776, -44875366.929, -19451994.188),
     (-141274051.615, -44769623.373, -19403911.677),
     (152691947.617, -126257132.257, -62030955.482)),
    (2460424.5,
     (-124765778.228, -77137601.697, -33437166.202),
     (-125096875.336, -77338154.954, -33536984.483),
     (173450538.232, -100669656.379, -50854605.248)),
    (2464247.5,
     (141815884.758, 42937621.243, 18610178.545),
     (141429261.235, 42839035.513, 18581932.010),
     (-244204312.440, 39278398.160, 24598313.418)),
    (2469507.5,
     (-144132254.575, 32576396.597, 14120609.661),
     (-143785637.615, 32713226.629, 14207058.365),
     (115361589.792, 174936332.012, 77134943.715)),
    (2469807.5,
     (-25672814.933, 132903322.912, 57602711.977),
     (-25313234.337, 133001373.590, 57669622.904),
     (-230864174.489, -70738050.174, -26233351.197)),
]


@pytest.mark.parametrize("jd,earth,moon,mars", _DE440S)
def test_geometric_distance_at_reception(jd, earth, moon, mars):
    # Regression thresholds based on ERFA's published comparisons in epv00,
    # moon98 (add Earth's position error) and plan94. See solar_receiver.
    for body, vector, tolerance_km in (
        ("earth", earth, 12), ("moon", moon, 45), ("mars", mars, 9000),
    ):
        distance_km = receiver_distance_au(body, jd) * 149_597_870.7
        assert abs(distance_km - math.hypot(*vector)) < tolerance_km, body


@pytest.mark.parametrize("jd", [
    None, "2451545.0", True, math.nan, math.inf, -math.inf,
    math.nextafter(2447892.5, -math.inf),
    math.nextafter(2469807.5, math.inf),
])
def test_invalid_reception_epoch(jd):
    with pytest.raises(ValueError, match="jd_tdb"):
        receiver_distance_au("earth", jd)


@pytest.mark.parametrize("body", ["sun", "venus", "Earth", "", " moon"])
def test_unsupported_receiver(body):
    with pytest.raises(ValueError, match="body"):
        receiver_distance_au(body, 2451545.0)
