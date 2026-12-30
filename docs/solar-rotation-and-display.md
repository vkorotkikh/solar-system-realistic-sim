# Solar rotation and display scope

Both the synthetic active-region model and the surface shader now adopt
`omega(latitude) = A + B sin²(latitude) + C sin⁴(latitude)` with coefficients
`(14.713, -2.396, -1.787)` degrees per day, **sidereal**. This approximates the
Doppler-residual feature-tracking fit in Snodgrass & Ulrich (1990), *The
Astrophysical Journal* 351:309–316, [Table 1, DOI 10.1086/168467](https://articles.adsabs.harvard.edu/pdf/1990ApJ...351..309S).
The table reports `(2.972, -0.484, -0.361)` microradians per second; conversion
with `86400 × 180 / pi × 10^-6` gives approximately
`(14.712456, -2.395972, -1.787078)` degrees per day. The adopted tuple lies within
the source's printed precision and uncertainties. The source distinguishes
Doppler-feature, magnetic-feature and spectroscopic profiles; they are not
interchangeable calibrations of plasma or sunspot velocities.

The adoption is an explicit empirical choice for synthetic features. Backend
state metadata publishes its tuple, reference and frame; its equatorial and
polar periods are calculated from that tuple (about 24.4682 and 34.1880 days).
The shader gets the same tuple through a material uniform. The IAU Sun's rigid
orientation and Carrington bookkeeping are separate coordinate conventions;
the differential fit does not replace them.

The owner-approved decorative clock is retained. The shader uses the fit's
latitude dependence with perceptually scaled time. Near-surface eruption
streams and flare lifetimes use the same illustrative clock. Pause, reverse
and reduced motion freeze those effects. Backend features evolve at the
requested JD TDB, independently of that clock.

[Interplanetary wind tracers](solar-wind-interpretation.md) use simulation
time. They move radially in AU at the launch speed converted from km/s.
Reverse playback rewinds them. Reduced motion holds the frame between
snapshot or scale changes. The Sun’s rigid rotation and the tracers follow
the [shared simulation date](flight-timing.md) throughout a flight. At 1×
they can appear almost still. Pilot view hides both the wind tracers and
the Parker spiral lines.

Snapshot transitions use a fixed 1.5 seconds of that decorative clock, including
the first loop/eruption arrival. Activity, sunspots and coronal holes ease from
what is drawn; eligible observation blend/emission controls also ease. Pause,
reverse and reduced motion apply the new target immediately. Revoked or
ineligible imagery immediately sets both observation controls to zero on update,
even when decorative time is frozen; eligible recovery still fades in over 1.5
seconds. This does not enable observed imagery.

Turn on **Display → Solar magnetic field** and zoom toward the Sun. Each
synthetic field line has six finer strands around the calculated path. The
strands fan out as they rise. Open lines fade toward the source surface at
2.5 solar radii. Closed loops brighten at both ends. The extra strands give
the field visual depth. They carry no additional measurements or field
strength data. The optional observed GONG layer keeps one line per trace.

![Synthetic magnetic field around the Sun at realistic scale. Pale loops arch over the surface and pink and green strands fan outward.](solar-magnetic-field.png)

Admitted backend magnetic lines are keyed on line content and snapshot epoch;
brightness-only changes at the same epoch retain them. Between snapshots they follow the Sun's
rigid rotation at the simulation date. The analytic fallback uses quantized activity
for rebuilds. These display transitions do not advance the backend physical model.

The corona shell is an **illustrative glow bounded at four displayed Sun
radii** at either scale. Its analytic radial brightness profile is not a measured
coronal edge, calibrated radiance or a statement that the corona physically ends
there. A material/mesh scope descriptor records this, and the Sun controls state
that the glow and eruption time-lapse are illustrative.

At the default realistic scale, geometric feature coordinates in solar-radius units use
the physical Sun radius. At the enlarged scale, heights above the displayed
surface retain the existing 15% compression. Particle brightness boosts remain
illustrative at either scale. The Parker spiral keeps physical AU distances and
clips inside an enlarged Sun. None of these display choices promotes the
observational gates, which remain separately qualified and fail closed.

The stream alpha map, smaller particles, upload storage, bounds and controller
texture disposal from the 2026-10-31 eruption repair remain intact; see
[the eruption-modeling record](solar-eruption-modeling.md).

The [December rendering update](articles/inside-the-sun/index.html) keeps both
ends of a flare arcade on the rotating surface. The ejected front retains its
launch direction. Its age and reach set its display position. The reported
speed in km/s remains model metadata for that front. In the absence of admitted
features, procedural spots now drift with the same latitude profile and
decorative time as the underlying texture.
