# Keeping an isolated work site running

In the minimum configuration allow each ship **1,200 kg of replacement stock** in twelve 100 kg rail cassettes. Allocate 360 kg to twenty interchangeable 18 kg traction battery modules and 120 kg to cases and guides. Divide the remaining 720 kg equally among drive and tool wear parts, controls and connectors, scout parts, and grid and charger parts. These are design allowances. Prove fit inside 3 × 2.25 × 0.80 m and keep every replaceable item within the rigger’s 20 kg limit. Keep the 1,200 kg depot in a separate slot. Stacking both kits would reach 3,120 kg at 30% mass growth. A jammed lane can strand the spares.

## If a shipment misses Mars

[NASA’s orbital data](https://nssdc.gsfc.nasa.gov/planetary/factsheet/marsfact.html) give 779.94 Earth days × 24 / 24.6597 ≈ 759 sols between opportunities. Test 1,520 sols without delivery, then adjust for actual transit times.

For one pilot shift, four movers and four service robots draw on 4 × 5 + 4 × 3 = 32 modules for four hours. Assume independent Poisson replacements at **one per 4,000 discharge hours per module** for sensitivity only. At 760 shifts, mean demand is 32 × 4 × 760 / 4,000 = 24.32.

| Accessible modules | Shifts | Chance demand exceeds stock |
|---|---:|---:|
| 20 local | 380 | 1.32% |
| 20 local | 760 | 77.68% |
| 40 local with second kit | 760 | 0.13% |
| 40 local, double failure rate | 760 | 88.05% |

With one accessible kit, cap each isolated site at **300 equivalent shifts across the entire gap** including commissioning and repairs. Reserve two modules for recovery. The modeled chance of needing more than 18 is 0.48%. Suspend construction earlier if stock runs low. To budget for 760 shifts, carry one full kit per lane. With two held back, demand exceeds 38 with probability 0.37%. Never count a sister ship’s stock without a tested transfer route. [NASA’s reliability analysis](https://ntrs.nasa.gov/citations/20190027319) cautions against assuming independent failures and perfect repairs. Test calendar aging, cold restart and common charger faults separately. Resize each part family from observed use before expansion.

## Return to service

Target two hours per routine swap and checkout after retrieval. Isolate, exchange, verify under load, then test braking and return navigation. Quarantine a repeat fault. After each landing, keep the field closed pending debris, settlement and beacon checks. Verify stable foot loads and propulsion isolation before approach. Record occupied pads as unavailable. After major dust or thermal events, repeat habitat anchor, leak and power isolation tests before unattended operation. None of these checks releases a site for flight or occupancy.
