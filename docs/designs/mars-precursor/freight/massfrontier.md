# How much cargo can one ship deliver?

This first calculation tests the compact fallback. The [working manifest](bigmanifest.md) instead uses the [tapered rack](packing.md).

**The [16-position rack](../notes/carrierdeck.md) caps cargo at 48 t per ship**, including packaging and restraints. Splitting each ship’s 1.2 t of spares across two positions puts the [pilot](../notes/masscheck.md) at 11 and 12 positions. Filling each free slot with 3 t gives at most 27.62 + 25.62 = **53.24 t combined**.

Use tonnes throughout. Let L be cargo already launched, R the mass that fits and can be unloaded, E and T the allowable gross masses at Mars entry and touchdown. Assume dry mass d = 120 including fixed gear, 5 trapped, 10 lost in cruise and internal propellant capacity H = 1,200. These are planning assumptions.

For powered descent speed budget v = 1,200 m/s, set `a = exp(v/(350 × 9.80665))` and `b = exp((3900 + 100)/(370 × 9.80665))` for departure and corrections. The [rocket equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/ideal-rocket-equation/) gives propellant `P = b[a(d + x + 5) + 10] − d − x`. Solving P ≤ H gives the last bound below.

`x ≤ min(L, R, E/a − d − 5, T − d − 5, (H − 5ab − 10b)/(ab − 1) − d)`

| Cargo x | Propellant | Entry | Touchdown |
|---|---|---|---|
| 25 | 525.9 | 212.8 | 150 |
| 40 | 574.9 | 234.1 | 165 |
| 100 | 771.2 | 319.2 | 225 |
| 150 | 934.8 | 390.1 | 275 |
| 200 | 1,098.4 | 461.0 | 325 |

The tank alone permits 231.0 t. Suppose a redesign achieves L = R = 100 and T = 225. At E = 300, cargo falls to 86.5 t. This example pairs 500 m² effective drag area with [JPL’s illustrative 600 kg/m²](https://ntrs.nasa.gov/citations/20210008813). Raising E to 320 permits 100 t. At that same limit, v = 1,800 cuts cargo to 64.4 t and adding 30 t dry cuts it further to 34.4 t.

A booster jettisoned after departure only relaxes the tank constraint. Require [entry simulations with dispersions](https://ntrs.nasa.gov/citations/20180001748) and representative landing and unloading demonstrations before committing cargo.
