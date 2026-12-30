# What would rule out a 40 m landing pad?

**Keep early heavy arrivals independent of a constructed pad.** Each one-way ship permanently occupies a target. Before committing another pair, reserve a fresh primary site and a reachable alternate for each ship. Keep scout flights grounded and clear mobile equipment from every approach, divert and debris zone during arrival.

## Test the landing error first

The [40 m concept](fielddesign.md) leaves 5 m radial error after allowing 12 m for gear or erosive plume sweep and 3 m for the edge. [Table 7 of NASA’s study of a different lander](https://ntrs.nasa.gov/api/citations/20210024549/downloads/nav_mars_scitech2022_v6.pdf#page=14) reports simulated 99th-percentile misses of 48.45 m and 68.92 m in two tracking cases. A 50 m stress case takes the diameter to **130 m**. Area rises 10.56-fold. At 0.15 m depth and 1.6 t/m³ the foundation requires 3,186 t, or 1,736 four-machine shifts at 1.836 t per shift, before surfacing.

For an initial screen, simulate 2,995 independent descents drawn from a flight-calibrated distribution including map offsets, winds, dust and engine delays. Reject the 40 m design if any miss exceeds 5 m or the swept footprint exceeds its allocation. Observing zero failures gives a one-sided 95% upper bound of 0.10% on modeled failure probability because 0.999²⁹⁹⁵ ≈ 0.04996. Test sensor loss and failed diverts separately. Flight data must establish whether the model covers actual conditions.

## Separate the landing surface from the debris zone

[Metzger and colleagues](https://arxiv.org/pdf/2104.06248#page=10) estimated roughly 700 m gravel travel for a **40 t vehicle** and suggested a preliminary [1 km exclusion with extra margin](https://arxiv.org/pdf/2104.06248#page=17). The 165 t landing case needs fresh analysis. For logistics only, try a 2 km buffer around each terminal footprint. Disjoint buffers put the ships over 4 km apart, exceeding 11 hours each way at 0.10 m/s. Require independent power and recovery until routes and recharge stops work. After each landing, inspect nearby alternate sites for deposited debris, erosion and damaged navigation markers before reopening them.

## Test joints and edges

[NASA observed concrete spalling during Morpheus landings on Earth](https://ntrs.nasa.gov/citations/20160005189). Test full-size anchored sections under Mars pressure with representative exhaust histories. Measure peak heat flux, integrated heat, shear, pressure, uplift and delayed settlement through cooldown. Screen at 1.25 times predicted peak heat flux and thermal dose, an assumed test margin. Reject detached panels, undermined feet or damage to witness hardware at the proposed boundary. Repeat with instrumented uncrewed Mars hardware before operational use. Qualify an ascent stand separately through ignition, hold, release and abort. Assign zero launches until it passes.
