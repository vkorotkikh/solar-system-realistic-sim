# Tray B direct Earth backup

Use X-band for alarms, acknowledgements and short commands. Budget 95 kg for a 0.60 m dish, 1.5 m mast, two-axis drive, local radio, cables, controller and transceiver. [JPL’s Mars Science Laboratory amplifier](https://descanso.jpl.nasa.gov/DPSummary/Descanso14_MSL_Telecom.pdf) specifies 15 W RF for up to 64 W electrical. Reserve the remaining 86 W of 150 W for controls, radio and tracking. Target 5 W idle plus separate hut heating.

## Estimated link

Model [400.2 million km](https://science.nasa.gov/mars/mars-relay-network/) for free-space loss only. Assume 55% aperture efficiency and 4 dB combined feed, pointing, polarization and modulation loss each way.

* At 8.425 GHz, 15 W and 31.9 dBi gain give 43.65 dBW before losses. With [34 m Deep Space Network sensitivity](https://deepspace.jpl.nasa.gov/dsndocs/810-005/206/206C.pdf#page=11) of 51.3 dB/K, C/N₀ = 43.65 + 51.3 − 283.0 − 4 + 228.6 = 36.55 dB-Hz. At 256 information bits/s, Eb/N₀ is 12.5 dB, 7.5 dB above an assumed 5 dB coded threshold.
* At 7.1675 GHz assume [109 dBW Earth EIRP](https://deepspace.jpl.nasa.gov/dsndocs/810-005/104/104Q.pdf#page=31), 281.6 dB path loss and 30.5 dBi reception at 500 K. C/N₀ reaches 55.5 dB-Hz.

## One booked window per sol at most

Allow three minutes to acquire, two receiving at 125 bits/s and ten transmitting. At 50% utilization, budget 937 command bytes and 9,600 return bytes within 37.5 Wh. Earth starts transmitting 22.25 minutes early at this range and finishes receiving 22.25 minutes late, spanning 59.5 minutes. Count zero during conjunction, obstruction, inadequate overnight reserves or absent bookings.

[Track Earth](https://www-robotics.jpl.nasa.gov/media/documents/ieee05_smc_hga.pdf) using independent time, attitude and ephemeris. On pointing loss, inhibit transmission. Reset both axes and scan for the scheduled uplink next window. With tray P disconnected, inject 3° bias after cold deployment at simulated range. Require recovery within three minutes, ≤1° tracking error and verified two-way traffic before release.
