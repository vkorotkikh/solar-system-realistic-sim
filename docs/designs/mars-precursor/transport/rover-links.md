# Which rovers can contact Earth directly?

**R1-A and R1-B are the only surface robots designed to contact Earth directly.** They [arrive separately before T1](campaign.md). Each can send a short status report without help from its partner, its lander, a surface station or an orbiter.

## Three antennas on each R1

The design follows [Perseverance’s antenna layout](https://science.nasa.gov/mission/mars-2020-perseverance/rover-components/) and [JPL’s surface operations](https://www.jpl.nasa.gov/news/press_kits/mars_2020/landing/mission/spacecraft/telecommunications/).

| Antenna | Purpose |
| --- | --- |
| Cylindrical UHF | Send images and maps to either [O1 orbiter](../notes/orbitbots.md) during a pass. The orbiter forwards them to Earth. |
| Steerable high-gain X-band panel | Point the hexagonal panel at Earth to receive commands. If the relay fails, send low-rate health reports back. |
| Low-gain X-band antenna | Listen for recovery commands if pointing fails and the signal is strong enough. |

Direct contact needs a clear view of Earth, power and [reserved ground antenna time](https://science.nasa.gov/blog/speaking-percys-language-how-to-talk-so-perseverance-will-listen/). No time is booked. [Light travel alone takes 3–22.4 minutes each way](https://science.nasa.gov/mars/mars-relay-network/). The rover must stop itself on unsafe ground.

## Robots with local radios

All [26 T1 robots](t1cargo.md) use local links only. On each tray, one R2 micro rover surveys the route and one hauler [installs the radio hut](startup.md). Both R1s can be offline. Bipeds and helicopters stay stowed during checkout. Each hut is a separate gateway to Earth.

- [T1-P](primarylink.md) sends routine traffic by UHF through either orbiter.
- [T1-B](backupdish.md) uses its own 0.60 m X-band dish for emergency messages directly to Earth. Its [9,600-byte return allowance](commsaudit.md) per booked contact applies to the whole station.

Later work robots use [their own ship’s gateway](../notes/groundnet.md).

## If contact fails

- In ground tests, disable UHF and request a fresh reading from each R1 over X-band. On Mars, keep maps onboard until Earth confirms receipt. If one R1 fails, the survivor must [cover both sites](topography.md) before T1 launches.
- On local link loss, R2s and haulers must begin braking within one second. [Bipeds](bipeds.md) kneel and [helicopters](fliers.md) land at a surveyed alternate.
- Require a fresh scout reply through [each hut alone](radionet.md) before the heavy demonstration. Solar conjunction can interrupt both routes. Park before the approved work plan expires and wait for fresh authorization.

The 3D explorer illustrates the hardware. It does not simulate radio links or verify R1 data rates.
