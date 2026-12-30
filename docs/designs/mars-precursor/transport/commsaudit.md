# What reaches Earth after a failure?

**Reserve the X-band dish for emergency traffic.** At 50% payload efficiency, tray B returns 256 bits/s × 600 s × 0.5 ÷ 8 = 9,600 bytes per booked contact. Even the 26 routine T1 robot summaries total 52,000 bytes. Test a 256-byte emergency record per robot with sample age or a missing flag. For T1 alone that leaves 9,600 − 26 × 256 = 2,944 bytes for alarms and acknowledgments. Both [advance rovers](topography.md) may be offline. If both also report, only 2,432 bytes remain.

Tray P’s UHF relay needs 312.5 seconds at 256 kbit/s and 50% efficiency to export 5 MB per sol. Losing one orbiter and shortening the remaining pass to five minutes leaves a 200 kB deficit per sol. Count only [data delivered through the orbiter to Earth](https://science.nasa.gov/mars/mars-relay-network/). After 30 silent sols, 150 MB of simulated traffic fits P’s 1 GB queue. One complete eight-minute pass per sol clears it in 56 sols at 7.68 − 5 = 2.68 MB per sol.

## First test for the high-gain dish

Simulate a [conjunction pause](https://www.jpl.nasa.gov/news/nasas-mars-fleet-will-still-conduct-science-while-lying-low/). Replay surveyed horizons and proposed ground station windows. Disconnect P and the lander. Cold-start B only with measured reserves for the night and contact. At 39.8° N with assumed Earth declination −25°, Earth peaks at 25.2° elevation and moves about 2.2° in ten minutes from [Mars rotation](https://science.nasa.gov/mars/facts/). A fixed dish exceeds the 1° error limit even if centered midway.

Inject a blocked window, then require [continuous tracking](https://www-robotics.jpl.nasa.gov/media/documents/ieee05_smc_hga.pdf) and a fresh scout reply at the next clear booking. At 400.2 million km, allow 59.5 minutes between Earth’s first acquisition signal and last received bit including 44.5 minutes of propagation. Reject any sequence requiring an Earth response within B’s 15 minutes.
