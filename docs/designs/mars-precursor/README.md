# Mars robotic precursor

Open the [14-page field plan](Mars-precursor.pdf), [editable workbook](Mars-freight.xlsx) or [text edition](Mars-precursor.md). Explore the [lander and work sites in 3D](../../../backend/shipyard/Martian/precursor/README.md). The [planning decision](../mars-robotic-precursor.md) covers the mission direction. The [review record](Review.md) preserves the original review and links the revised assumptions.

## Reading the numbers

The [campaign](transport/campaign.md) proposes **12 Mars-bound spacecraft and 268 surface robots**. Two mapping orbiters and two separate [R1 rover deliveries](transport/topography.md) precede T1. Each rover weighs about 1 t before delivery hardware. An instrumented heavy demonstrator follows T1. The six later freight ships carry up to 240 robots.

**T1 carries 26 robots.** Each [1,130 kg tray](transport/t1cargo.md) includes two bipeds, two haulers, five micro rovers, four helicopters, a protected radio hut, two raised solar arrays with batteries and a tool case. The trays total 2,260 kg, leaving 240 kg for cargo growth. Fixed hardware adds 460 kg. Each station must pass the [power](transport/poweraudit.md) and [communications](transport/commsaudit.md) tests alone.

**Heavy pair A carries 151.54 t.** This includes the 26.24 t minimum plus [62.60 and 62.70 t of additions](freight/bigmanifest.md), leaving 48.46 t across two 100 t allowances. The proposed [removable rack](freight/packing.md) uses a reference launch envelope. Actual fit and retrieval remain open.

The first heavy landings use advanced chemical propulsion. A distinct later service compares a Drover-style hydrogen thermal pusher with nuclear electric propulsion. The 40 t later delivery stops in orbit. The surface count excludes orbiters and depot servicers.

## Editing the workbook

Change blue assumptions. Green cells recalculate. On T1, vary packed masses and fixed equipment to check the cargo and ship limits. The Robots sheet uses the T1 quantities. “Custom” on Flight uses the customer cargo already in orbit. Stages compares pushing that same ship. Change the powered descent allowance to 1,800 m/s and dry mass to 150 t to check the harder case. The packing layout and schedule remain reference configurations. Fit and stability require separate testing after a manifest change.

## Verification

All 235 spreadsheet formulas were independently recalculated. The six test scenarios included a T1 overload. The 14-page PDF was rendered and checked for clipping and missing links. The hour-by-hour energy example is an accounting check only. No spacecraft, rover autonomy, physical deployment or flight tests were run.

## Technical notes

The integrated plan supersedes the earlier single-rover survey and 1 t tray estimates. The compact 16-position deck, straight bay, lighter 20–40 t loads and alternative fleet splits remain comparison studies. The notes give calculations, sources, failure cases and proposed acceptance tests.

### Flight and packing

- [What a 100 t Starship payload means](freight/stardata.md)
- [How much cargo can one ship deliver?](freight/massfrontier.md)
- [Refuelling two loaded ships in low Earth orbit](freight/inorbit.md)
- [Two disposable methane–oxygen boosters per carrier](freight/boosterpair.md)
- [Docking a hydrogen departure stage](freight/departure.md)
- [Would a faster flight help heavy freight?](freight/trajectories.md)
- [Braking a 319 t ship at Mars](freight/landlimit.md)
- [Can the full shipment fit without a stretched vehicle?](freight/packing.md)
- [What two 100 t cargo allowances buy](freight/bigmanifest.md)
- [Alternative straight rack for a longer ship](freight/unloader.md)
- [Splitting 200 t across independent landings](freight/multiples.md)
- [Getting robots from the rocket to the ground](notes/carrierdeck.md)
- [What the carrier has to deliver](notes/carriertrade.md)
- [Two one-way carriers from low Earth orbit](notes/transfer.md)
- [What would justify two landings?](notes/countercase.md)
- [Landing before there is a pad](notes/aerodescent.md)

### Survey and communications

- [Two Mars scouts before surface deployment](notes/orbitbots.md)
- [Where to send the first survey](notes/siting.md)
- [From orbital survey to two clear exits](transport/topography.md)
- [Which rovers can contact Earth directly?](transport/rover-links.md)
- [Why fly communications ahead of the heavy demonstration?](transport/campaign.md)
- [A dedicated lander for the first two stations](transport/lightflight.md)
- [What fits on the first transport](transport/t1cargo.md)
- [Tray P links local robots to two Mars orbiters](transport/primarylink.md)
- [Tray B direct Earth backup](transport/backupdish.md)
- [Two insulated radio huts](transport/comhousing.md)
- [Can either station reach Earth alone?](transport/radionet.md)
- [What reaches Earth after a failure?](transport/commsaudit.md)
- [Power for two independent radios](transport/suncrate.md)
- [Will one cassette keep a radio online?](transport/poweraudit.md)
- [Four humanoid technicians](transport/bipeds.md)
- [Wheels clear the first route](transport/fliers.md)
- [Installing a radio station with one hauler](transport/trailers.md)
- [From touchdown to the first verified message](transport/startup.md)

### Operations and energy

- [The first 72 hours at each landing site](notes/firstsol.md)
- [Can either battery fail during unloading?](notes/abort.md)
- [Communications, navigation and time](notes/groundnet.md)
- [What survives a lost shipment](notes/masscheck.md)
- [Dispatching a work site on Mars](notes/swarmops.md)
- [Local survey from a movable depot](notes/scoutwing.md)
- [Robots that unload, repair and assemble other robots](notes/servicers.md)
- [Independent power at each landing](notes/powerplant.md)
- [When can a landing site support a full shift?](notes/energycheck.md)
- [Keeping an isolated work site running](notes/repaircycle.md)
- [Robot depots and winter survival](notes/shelters.md)

### Civil works and later freight

- [Soil handling for separate landing and launch sites](notes/earthmovers.md)
- [A landing surface for each arrival](notes/fielddesign.md)
- [What would rule out a 40 m landing pad?](notes/launchpad.md)
- [How much water and oxygen can the site supply?](notes/icesupply.md)
- [Two prefab rooms for a robotic construction trial](notes/housing.md)
- [Safety gates from orbit to first occupancy](notes/safetycase.md)
- [When a lunar station earns its place](notes/lunarhub.md)
- [A Drover-style pusher for later freight](freight/droveroption.md)
- [A reusable freighter for later Moon–Mars service](notes/nuclearhaul.md)
