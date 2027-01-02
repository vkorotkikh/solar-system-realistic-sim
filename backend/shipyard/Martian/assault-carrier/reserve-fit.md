# Fourth Chariot fit

A complete spare fits **nose forward** inside the tapered guard ahead of the [three launch bays](index.html#bay). The guard has 13.24 m between its header and the bed, too little for a 22 m Chariot in the launch orientation. Turning the boat along the ship leaves its 8.83 m height across that gap. [Inspect the stowed craft at 185.5 m](index.html#section/spare).

| Measurement in the carrier frame | Result |
| --- | --- |
| Unscaled hull, including retracted gear and weapons | 22 m long × 17.6 m wide × 8.83 m high |
| Occupied envelope in metres | Stern stations 171–193, x ±8.8, y −42.78 to −33.95 |
| Gap ahead of Chariot 03 throughout straight separation | 5.37 m |
| Vertical gap below the [trainer](index.html#trainer/hull) and [repair stores](index.html#section/repairs) | 8.72 m and 8.91 m respectively |
| Clearance around the stowed hull box with the guard closed | At least 0.40 m on every side |

## Yard removal

Four chocked skid seats connect the craft to two runners on the lower plug. A yard crane supports the plug while crews release its two rows of bolts. The plug, cradle and uncrewed craft come out together toward the keel. The collar at y −43.06 m measures 19.88 m across and 26.62 m fore to aft between its flats. The chamfered corners still clear the entire moving load above the plug by at least 0.50 m on every side.

The spare has no embarkation hall, launch guide or release control. The three operational boats retain their existing paths. The model shows the installed equipment. Crane travel, structural loads and a fourth launch cycle are outside the simulation.

Run `node --test reserveChariot.test.mjs` here to repeat the fit check. It tests the actual hull triangles against the expanded boat envelope, sweeps the load and plug separately through the fixed opening, and checks the skid contacts and surrounding compartments.
