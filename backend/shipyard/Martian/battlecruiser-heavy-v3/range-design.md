# Hyperion main battery

[Inspect the mount in 3D](range.html#profile) · [Port profile](views/range-profile.png) · [Feed cutaway](views/range-feed.png) · [Round in flight](views/range-flight.png)

[Watch both batteries charge and fire](views/range-discharge.webm) or select [Rails](range.html#rails) for normal speed. The trigger starts a two-second charge. Violet arcs travel down the outer and [inner faces](range.html#inner-rails) while the jacket remains in the chamber. The light cuts out before the 0.05 s launch stroke. The ammunition count changes at the start of that stroke. A separate white flash marks exit at 2.05 seconds, when the carriage reaches 1.5 m of recoil. It returns to its original position over the following second. The next round is ready at 5.30 seconds, or 9.30 seconds if the cassette is empty and a spare is available. These are animation timings.

Hyperion fires one jacketed practice round from rest. The jacket stays attached, so each shot leaves a single moving object. The long projecting tube has been removed. A short insert sits inside the receiver. The two metal edges taper toward a squared opening, with 32 pairs of ribs on each face of the dark central channel.

[![Looking across the end of Hyperion’s ribbed channel](views/range-muzzle.png)](range.html#profile)

## Speed and range

The [2126 study](arsia-2126.html) explains the choice of **25 km/s** and the uncertainty in the accuracy estimates. [Range and accuracy](range.html#accuracy) shows the target-dependent 80% range, the ten-second flight limit and the tracking limit separately. The **¼×** button slows playback while the physics still use simulation seconds.

## What the ribs tell us

A railgun can start a stationary armature moving electrically. The rails carry current, and the magnetic field acts on the current in the armature. Initial forward motion is unnecessary for that force. See the [Naval Research Laboratory schematic](https://www.onr.navy.mil/media/document/2004rptemgunpdf#page=17) and the [LSU example starting from rest](https://www.phys.lsu.edu/faculty/jdowling/PHYS21024SP10/lectures/14TUE09MAR10.pdf#page=10).

The [Office of Naval Research prototype trials](https://www.onr.navy.mil/media-center/news-releases/bang-navy-begins-tests-electromagnetic-railgun-prototype-launcher) describe electrical launch without chemical propellant. Some experiments did give the projectile a head start. For example, a [Livermore and Sandia study](https://www.osti.gov/servlets/purl/6875072#page=3) used a gas injector. That was a feature of the experiment.

The reference shows ribs along a dark slot. Their function cannot be identified from the image alone. On Hyperion those ribs are part of the channel cover. The range animates the launch without a chemical kick and makes no attempt to simulate electromagnetic fields or wear.

## How many rounds fit?

The range assigns **12 ready rounds and 960 in reserve per mount**. Each side draws from its own supply. At the start the ship carries **1,944 practice rounds** including the two chambered rounds.

The shoulder under one turret measures about 72.0 m long, 24.1 m tall and 13.5 m deep at its widest points. The taper and the portion embedded in the tower make a rectangular estimate too large. Clipping the generated `shoulder` mesh at the outside of the frame, 32.625 m from the centreline, leaves about **15,736 m³** on each side. This is a proxy for a shipboard bay of equal volume. The turret and the surrounding hull are excluded.

The 16-inch comparison sets the dart diameter to **406.4 mm**. The visual model measures **0.56 m across the jacket and 6.73 m overall**. Allowing 0.8 × 0.8 × 7.5 m per stowed round gives 4.8 m³ per slot. The biggest uncertainty is how much volume remains available after structure, equipment, access and handling space.

| Fraction available for slots | Reserve per side, rounded down to full cassettes | Both sides |
| ---: | ---: | ---: |
| 20% | 648 | 1,296 |
| 30% | 972 | 1,944 |
| 40% | 1,308 | 2,616 |
| **Range setting, about 29.3%** | **960** | **1,920** |

Divide the available volume by 4.8 m³ and round down to a multiple of 12. The range uses 80 spare cassettes per side, occupying 4,608 m³ in slots. The moving turret rack is additional. Only the final exchange through the inlet and the turret feed are modeled. The internal bay and its route through the hull still need a layout and clearance check.

## Watch an exchange

1. Choose **Feed**, select a drone and fire. The rack count includes the chamber. After three hits, select **Replace disabled drone** to keep practicing with the same inventory.
2. After shot 12 the empty cassette withdraws. A replacement appears through the inboard opening. Once it seats, the rack reads 12 and that side’s reserve falls from 960 to 948. The sled carries the first new round to the chamber. The other mount can operate independently.
3. Choose **Muzzle** for quarter speed. Pause after the round leaves the opening to inspect the jacket. Switch back to **1×** for normal speed.

[![Cutaway showing the rack and transfer sled](views/range-feed.png)](range.html)

## Other packaging options

| Option | What leaves Hyperion | Tradeoff in the simulation |
| --- | --- | --- |
| Fitted jacket, in use | One intact package | The jacket travels the whole way and counts toward the departing mass. |
| Captive loading cradle | One bare dart | The cradle stays aboard and needs a return stroke. |
| Unjacketed round | One object | Simplest visual, with no separate protective layer. |
| Separating carrier | A dart and loose pieces | Each piece would need its own mass, trajectory and collision history. |
| Multiple flechettes | Several darts | Each dart needs a separate outcome. |

A flechette describes a dart shape. Caseless describes ammunition packaging. Neither implies that a protective carrier must break away. Keeping the jacket attached avoids loose carrier pieces, but a missed projectile would still persist in space. In this exercise a projectile disappears on contact or after ten seconds of free flight.

The [range simulation](range/exercise.mjs) assigns 2,400 kg to each complete practice round. The full inventory adds 4,665,600 kg to translational mass at reset. Each launch removes one round and gives the ship one recoil impulse. Moving a cassette within the ship changes neither mass nor inventory total. The dry centre of mass and inertia tensor stay fixed during practice. Live orbital flight has its own mass budget and clock.
