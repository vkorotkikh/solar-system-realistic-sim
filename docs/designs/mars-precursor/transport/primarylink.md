# Tray P links local robots to two Mars orbiters

Use the ship’s flight radio for landing telemetry only. On its own skid, P carries a broad-beam UHF antenna, mast, diplexer, transceiver, local mesh gateway, computer, clock and harness within 95 kg. Keep a 1 GB nonvolatile export queue. Each orbiter stores packets for [later transmission to Earth](https://science.nasa.gov/mars/mars-relay-network/). Retain surface copies until Earth acknowledges receipt.

[JPL measured 43 W in duplex and 6 W receiving](https://descanso.jpl.nasa.gov/DPSummary/MER_article_cmp20051028.pdf#page=47) on the Mars Exploration Rovers, with 12 W typical radio output. Switch UHF off between passes. Target 5 W for the controller, clock and intermittent local beacon, excluding heat. Allow one active hour at 60 W per sol including acquisition and local work.

## Estimated capacity

Schedule one eight-minute full-duplex Proximity-1 pass per orbiter per sol. At 50% payload efficiency, 256 kbit/s × 480 s × 0.5 returns **7.68 MB per pass**. The simultaneous 8 kbit/s forward channel carries 240 kB. Reserve 61.44 Mbit per orbiter to Earth beyond mapping traffic. Neither pass is guaranteed.

Limit commands to 20 kB per sol of sequenced, expiring tasks. Return alarms first, then 26 T1 robot summaries at 2 kB each and selected imagery within the [shared 5 MB per sol](../notes/groundnet.md). Test 16 robots exchanging 100 bytes each way at 5 Hz, or 128 kbit/s before retries, against a 1 Mbit/s local target.

Cold-start deployed P with the ship and backup disconnected. Defer transmissions until stored energy covers the night and contact. Remove mesh repeaters and verify direct scout contact on P’s own channel. Interrupt a pass and verify recovery without duplicate execution.
