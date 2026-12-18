"""Physical and numerical checks of a single synthetic coronal loop."""
import math

import pytest

from sim import solar_loop_energy as loop

K_B = 1.380649e-23
VOLUME = 1e22
LENGTH = 80e6
DENSITY = 2e15
PULSE_S = 200.0
HEAT_J = 1e22
PARAMETERS = dict(
    energy_j=HEAT_J, volume_m3=VOLUME, half_length_m=LENGTH,
    density_m3=DENSITY, duration_s=PULSE_S,
)


def _sample(age, **changes):
    return loop.evolve_loop(**({"age_s": age, **PARAMETERS} | changes))


def _radiation(temperature, density):
    # Convert the bolometric cgs formula to W/m^3.
    return 0.1 * 1.426e-27 * 1.3 * (density / 1e6)**2 * math.sqrt(temperature)


def _conduction(temperature, density, length):
    # Klimchuk et al. (2008) eqs. 20–22, combining reciprocal fluxes.
    classical = 2e-11 * (temperature / 0.87)**3.5 / (7 * length)
    saturated = density * (K_B * temperature)**1.5 / (4 * math.sqrt(9.1093837e-31))
    return 1 / (length * math.hypot(1 / classical, 1 / saturated))


def test_quiet_equilibrium_emits_continuum_without_charging_the_pulse():
    quiet = _sample(0)
    assert quiet == _sample(-3600) == _sample(1e15, energy_j=0)
    assert quiet["temperature_k"] == 1e6
    assert quiet["radiative_power_w"] == quiet["free_free_w"]
    assert quiet["free_free_w"] == pytest.approx(VOLUME * _radiation(1e6, DENSITY))
    assert _sample(-1, density_m3=2 * DENSITY)["free_free_w"] == pytest.approx(4 * quiet["free_free_w"])
    assert all(quiet[k] == 0 for k in ("injected_j", "thermal_excess_j", "radiated_j", "conducted_j"))


def test_finite_pulse_heats_then_cools_to_background_and_is_seekable():
    times = (0, 50, 100, 199.999, 200, 200.001, 400, 7200, 86400, 1e15)
    states = [_sample(t) for t in times]
    temps = [s["temperature_k"] for s in states]
    assert all(a < b for a, b in zip(temps[:4], temps[1:5]))
    assert all(a > b for a, b in zip(temps[4:], temps[5:]))
    assert temps[0] == temps[-1] == 1e6
    for key in ("radiated_j", "conducted_j"):
        assert all(a[key] < b[key] for a, b in zip(states, states[1:]))
    assert states == [_sample(t) for t in reversed(times)][::-1]


@pytest.mark.parametrize("energy", [1e10, HEAT_J, 5e22])
@pytest.mark.parametrize("age", [1e-6, 60, 200, 201, 7200, 86400, 1e12])
def test_hydrogen_heat_capacity_and_excess_budget(age, energy):
    s = _sample(age, energy_j=energy)
    assert all(math.isfinite(value) and value >= 0 for value in s.values())
    injected = energy * min(age / PULSE_S, 1)
    assert s["injected_j"] == injected
    assert s["thermal_excess_j"] + s["radiated_j"] + s["conducted_j"] == pytest.approx(
        injected, rel=1e-12
    )
    capacity = 3 * DENSITY * K_B * VOLUME
    assert s["temperature_k"] == pytest.approx(1e6 + s["thermal_excess_j"] / capacity, rel=1e-14)
    assert s["free_free_w"] == pytest.approx(VOLUME * _radiation(s["temperature_k"], DENSITY))


@pytest.mark.parametrize("n, length, duration", [(DENSITY, LENGTH, PULSE_S), (6e14, 19e6, 5)])
def test_cooling_rates_match_excess_powers_including_saturation(n, length, duration):
    params = dict(density_m3=n, half_length_m=length, duration_s=duration)
    dt = 1e-5
    peak = _sample(duration, **params)
    later = _sample(duration + dt, **params)
    t = peak["temperature_k"]
    radiation = _radiation(t, n) - _radiation(1e6, n)
    conduction = _conduction(t, n, length) - _conduction(1e6, n, length)
    for key, rate in [("radiated_j", radiation), ("conducted_j", conduction)]:
        assert (later[key] - peak[key]) / dt == pytest.approx(rate * VOLUME, rel=2e-6)


def test_time_step_refinement_against_inverse_temperature_quadrature(monkeypatch):
    # Independently recover elapsed time by Simpson integration of
    # dt/dT = 3 n k / (heating - losses) on each monotone segment.
    def losses(t):
        return _radiation(t, DENSITY) + _conduction(t, DENSITY, LENGTH)

    def elapsed(start, stop, heating):
        background = losses(1e6)
        step = (stop - start) / 2048
        weights = [1] + [4, 2] * 1023 + [4, 1]
        return step * DENSITY * K_B * sum(
            w / (heating + background - losses(start + i * step))
            for i, w in enumerate(weights)
        )

    def errors():
        peak = _sample(PULSE_S)["temperature_k"]
        cool = _sample(7200)["temperature_k"]
        t_heat = elapsed(1e6, peak, HEAT_J / (PULSE_S * VOLUME))
        t_cool = elapsed(peak, cool, 0)
        return abs(t_heat / PULSE_S - 1), abs(t_cool / (7200 - PULSE_S) - 1)

    production = errors()
    assert max(production) < 1e-5
    monkeypatch.setattr(loop, "_STEP_FRACTION", loop._STEP_FRACTION / 2)
    assert all(fine < coarse / 5 for fine, coarse in zip(errors(), production))


def test_weak_sustained_heating_converges_to_driven_equilibrium():
    duration = 1e10
    state = _sample(duration, duration_s=duration)
    t = state["temperature_k"]
    radiation = _radiation(t, DENSITY) - _radiation(1e6, DENSITY)
    conduction = _conduction(t, DENSITY, LENGTH) - _conduction(1e6, DENSITY, LENGTH)
    assert VOLUME * (radiation + conduction) == pytest.approx(HEAT_J / duration, rel=1e-9)
    assert state["thermal_excess_j"] + state["radiated_j"] + state["conducted_j"] == pytest.approx(
        HEAT_J, rel=1e-12
    )


@pytest.mark.parametrize("name", ["age_s", *PARAMETERS])
@pytest.mark.parametrize("bad", [math.inf, -math.inf, math.nan, True])
def test_bad_inputs_cannot_hide_behind_pre_pulse_shortcut(name, bad):
    with pytest.raises(ValueError, match="finite"):
        _sample(-1, **{name: bad})


@pytest.mark.parametrize("name", list(PARAMETERS))
def test_only_heat_can_be_zero_and_age_negative(name):
    with pytest.raises(ValueError):
        _sample(100, **{name: -1})
    if name != "energy_j":
        with pytest.raises(ValueError):
            _sample(100, **{name: 0})


@pytest.mark.parametrize("values", [
    dict(energy_j=1e308), dict(density_m3=1e300), dict(half_length_m=1e-300),
])
def test_unrepresentable_derived_scales_are_rejected(values):
    with pytest.raises(ValueError):
        _sample(PULSE_S, **values)
