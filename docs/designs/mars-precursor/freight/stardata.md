# What a 100 t Starship payload means

**Use 100 t per ship as a design target.** If both ships land and unload successfully, they deliver 200 t including packaging and restraints, 173.76 t above the 26.24 t pilot. A departure booster can accelerate freight already aboard. Increasing that load requires launching the extra cargo and finding space for it.

## What SpaceX projects

[Starship Users Guide, revision 1.0, March 2020, table 3](https://web.mit.edu/2.70/Reading%20Materials/SpaceX%20%20Starship_users_guide_v1.pdf#page=6) projects 100+ t to low Earth orbit in one launch under full reuse. The Mars surface row gives 100+ t only with orbital propellant transfer. [SpaceX’s June 5, 2026 prospectus, pp. 97–98](https://content.spacex.com/cms-assets/FINAL_Documents%20and%20Updates/SpaceX%20-%20EU%20Prospectus%20%28Approved%20by%20Bafin%29%20-%20June%205%2C%202026.pdf#page=110) targets 100 t to orbit for reusable V3, considers 200 t for a future generation and describes hundreds of tonnes to the lunar or Martian surface with tankers. It gives no qualified V3 landing mass for our site.

## What flights establish

[NASA documented several tonnes of liquid oxygen transferred](https://ntrs.nasa.gov/citations/20250003325) between tanks inside one ship in 2024. This does not measure net methane and oxygen received from another vehicle.

Under the [generic transfer assumptions](../notes/transfer.md), 120 t dry plus 100 t freight and 5 t trapped gives 225 t at touchdown. Entry mass is `225 × exp(1200/(350 × 9.80665)) = 319.17 t`. With 10 t cruise loss and zero ascent credit, required propellant is `(319.17 + 10) × exp(4000/(370 × 9.80665)) − 220 ≈ 771.25 t`. At 100 t net per tanker each ship needs eight fills, averaging at least 96.41 t retained per fill. Verify both propellants at departure after storage, then demonstrate entry, landing and unloading at these masses before assigning critical freight.
