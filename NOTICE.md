# Third-party data and assets

This notice is an attribution and provenance record. The owner's
[permission-required notice](LICENSE) applies to the original code: copying
and redistribution require express permission. Third-party material retains
its own terms; permission for this code does not relicense datasets,
photographs, maps, fonts or downloaded textures.

## Important distribution limits

- SILSO sunspot data, World Data Center SILSO, Royal Observatory of Belgium,
  Brussels, use [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).
  Preserve attribution and identify processing. Commercial use requires a
  separate rights decision; the project's code license cannot remove this
  restriction. [Provider terms](https://www.sidc.be/SILSO/infosndtot).
- The Solarviews Deimos map was removed from the current tree and acquisition
  catalog on 2026-10-31 because redistribution permission was unresolved.
  The retained moon renderer uses generated appearance when no map is available.
  Solarviews hosts both government and privately copyrighted imagery; being
  Viking-derived is not sufficient evidence of a redistribution grant.
  [Provider policy](https://solarviews.com/eng/copyright.htm) and
  [image context](https://solarviews.com/eng/deimos.htm).
- NASA/JPL imagery must retain the product's specific credit and restrictions.
  NASA/JPL provenance alone is not a blanket license for third-party material
  hosted there. Do not imply institutional endorsement.
  [JPL image-use policy](https://www.jpl.nasa.gov/jpl-image-use-policy/).

## Bundled moon maps

The USGS-hosted moon maps have individual URLs, credits, byte counts and
SHA-256 records in
`public/textures/moons/moon_texture_attribution.json`. Their source catalog is
`src/frontend/features/planetary/moonTextureCatalog.ts`. Preserve those records
with redistributed assets. The U.S. Geological Survey publishes the mosaics
through its Astrogeology Science Center. Please retain these additional credits.

- [Phobos](https://astrogeology.usgs.gov/search/map/phobos_viking_global_mosaic_5m)
  mosaic by Phil Stooke.
- [Io](https://astrogeology.usgs.gov/search/map/io_galileo_ssi_global_color_merge_mosaic_1km)
  by USGS Astrogeology Science Center, using NASA Planetary Data System images.
- [Iapetus](https://astrogeology.usgs.gov/search/map/iapetus_cassini_voyager_global_mosaic_803m)
  by the Space Science Institute, Cassini Team and Jet Propulsion Laboratory.
- [Triton](https://astrogeology.usgs.gov/search/map/triton_voyager_2_global_color_mosaic_600m)
  by the Lunar and Planetary Institute, Dr. Paul Schenk and NASA/JPL.

The public-domain labels refer to individual products. See the
[USGS credit policy](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)
and the source register for outstanding reviews.

The Mimas texture is figure 1 of
[Mimas Global Map, June 2017](https://science.nasa.gov/photojournal/mimas-global-map-june-2017/)
(PIA17214), credited to NASA/JPL-Caltech/Space Science Institute. The JPEG is
unchanged. See the [JPL image-use policy](https://www.jpl.nasa.gov/jpl-image-use-policy/)
and [moon map capture instructions](docs/data/extra-moon-maps.md).

## Outer planets, Pluto and their moons

The [giant planet maps](docs/data/giant-maps.md) are static illustrations.
The simulator applies lighting to the original JPEGs.

- Jupiter uses the visible cloud map from NASA's Goddard Space Flight Center,
  [Jupiter Magnetic Tour](https://science.nasa.gov/svs/jupiter-magnetic-tour/)
  (Scientific Visualization Studio, ID 13007).
- Saturn, Uranus and Neptune use the 2K maps by
  [Solar System Scope / INOVE](https://www.solarsystemscope.com/textures/)
  under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The files were renamed without changing the images. The provider enhances
  colours and fills gaps in observations. The project's code restrictions do
  not apply to these maps.

NASA Visualization Technology Applications and Development (VTAD) supplied
the [Pluto](https://science.nasa.gov/resource/pluto-3d-model/),
[Charon](https://science.nasa.gov/resource/charon-3d-model/), Titan, Miranda,
Ariel, Umbriel, Titania and Oberon models. `node scripts/build-vtad-maps.mjs`
extracts their colour textures unchanged. Detail varies with coverage and
some regions have smooth fill. Titan shows atmospheric haze. The
[source register](docs/data/distribution-sources.json) links each model.
Use these maps in accordance with the
[NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).
None of these providers endorses this project.

## Bundled surface maps

`public/textures/surfaces/` holds the Earth Moon's colour and elevation maps,
from NASA's Scientific Visualization Studio
[CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) (credit: NASA's Scientific
Visualization Studio; LRO LROC and LOLA data), and two [Mars colour maps](docs/data/mars-maps.md).
The Mars maps use the NASA Ames and USGS Astrogeology
[Mars Viking Colorized Global Mosaic 232m](https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m).
The project resampled the 1 km global JPEG to 8192 and 4096 pixels in width.
Sizes and SHA-256 values are in `docs/data/distribution-files.json`.

The Earth maps are built from pinned downloads by
`scripts/build_earth_surface_maps.py`. The colour, cloud and night layers show
historical imagery at every simulation time.

- Colour: NASA Earth Observatory's
  [Blue Marble: Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/)
  August 2004 base map, resampled from NASA's 21600 x 10800 original (credit:
  NASA Earth Observatory; Blue Marble: Next Generation by Reto Stöckli, NASA
  Goddard Space Flight Center).
- Relief shading: slopes from NOAA National Centers for Environmental
  Information, 2022: ETOPO 2022 15 Arc-Second Global Relief Model (60
  arc-second release), [DOI 10.25921/fd45-gt74](https://doi.org/10.25921/fd45-gt74).
- Water mask: made with [Natural Earth](https://www.naturalearthdata.com/)
  1:10m land, lakes and Antarctic ice shelves (public domain).
- Clouds: NASA's
  [Blue Marble](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/)
  cloud layer (credit: NASA Goddard Space Flight Center; image by Reto Stöckli;
  enhancements by Robert Simmon), with cloud cleared over polar ice (white land
  poleward of 60 degrees: Antarctica, Greenland and the Arctic ice caps), where
  the composite reads ice as cloud.
- Night lights come from NASA Earth Observatory's
  [Black Marble 2016 global lights-only composite](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/).
  NASA Earth Observatory images by Joshua Stevens, using Suomi NPP VIIRS data
  from Miguel Román, NASA GSFC. The builder resamples the grayscale image from
  13500 × 6750 to 8192 × 4096. The renderer adds an illustrative warm tint and
  exposure. See [NASA media usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).

NASA, NOAA and Natural Earth do not endorse this project.

## Earth atmosphere and lighting

The night texture, optical-length table, generators and their tests come from
[`solar-system-realistic-earth` revision `7757b81`](https://github.com/vkorotkikh/solar-system-realistic-earth/tree/7757b81acc26a4de777f3b4b706ff97d2d3a25ab).
Its [permission-required notice](https://github.com/vkorotkikh/solar-system-realistic-earth/blob/7757b81acc26a4de777f3b4b706ff97d2d3a25ab/LICENSE)
applies to its original code. The night builder runs separately with
`python scripts/build_earth_surface_maps.py --inputs DIR --only night`.

`python scripts/build_atmosphere_table.py` computes the 256 × 128 RG16F
table and its metadata in `public/data/` from a single-scattering model.
The equations and parameters follow [Eric Bruneton's atmospheric scattering
reference](https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/functions.glsl.html),
its [Earth configuration](https://ebruneton.github.io/precomputed_atmospheric_scattering/atmosphere/demo/demo.cc.html)
and [Sébastien Hillaire's 2020 paper](https://sebh.github.io/publications/egsr2020.pdf).
The illustrative model uses normalized white sunlight and omits ozone,
multiple scattering and changing aerosols. The authors do not endorse this project.

## Optional local Earth terrain

These datasets stay outside the public build. The base terrain uses the
GEBCO 2026 Grid and its type identifier grid, GEBCO Compilation Group (2026),
[DOI 10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa](https://doi.org/10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa).
The grid must not be used for navigation. GEBCO, the IHO and the IOC do not
endorse this project. The close-up colour layer reprojects and BC1-compresses
the eight 500 m August 2004 Blue Marble tiles credited above. Local height
and inland water masks derive from NOAA ETOPO 2022 and Natural Earth.

Optional 90 m land tiles use Copernicus DEM GLO-90 under the Licence for
Copernicus DEM instance COP-DEM-GLO-90-F Global 90m Full, Free & Open.
The tile manifest carries these notices from article 6.

> produced using Copernicus WorldDEM™-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
>
> The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM™-90

## Bundled fonts

The interface typefaces are self-hosted Latin subsets, so no visit contacts a
font host. Chakra Petch is Copyright 2018 The Chakra Petch Project Authors and
Oxanium is Copyright 2019 The Oxanium Project Authors. Both are licensed under
the SIL Open Font License 1.1, packaged as `fonts/OFL-ChakraPetch.txt` and
`fonts/OFL-Oxanium.txt`. Keep those licences with redistributed font files.

## Article photographs

`docs/articles/teaching-a-simulator-to-fly-starship/` holds three photographs
from Wikimedia Commons. They illustrate that article and are not part of the
application or its build. Two are by Steve Jurvetson under
[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/): Starship lifting off
on its fifth flight test, and the same vehicle on the pad the night before. The
third, a Raptor engine test firing from 2016, was released by SpaceX under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Each file is the
unmodified 1,400-pixel Commons preview. The source pages, authors, the licence
check of 2026-12-02 and the originals' SHA-1 values are in `photo-credits.json`
in that folder, and each caption carries its credit. Keep those records with
the photographs.

## Satellite physics models

No third-party 3D model, texture or other binary was added for the satellite
layer. Each spacecraft is built in code from published masses and dimensions;
the pages they were read from are listed beside each model in
`src/frontend/features/satellites/models/spacecraftCatalog.ts` (retrieved
2026-12-25). Spacecraft and operator names identify what a model stands for and
do not imply endorsement.

- **NRLMSISE-00 atmosphere.** `physics/nrlmsise00.ts` and
  `physics/nrlmsise00Data.ts` in that folder are a TypeScript port of Dominik
  Brodowski's C translation (release 20041227) of the NRLMSISE-00 Fortran model
  by Picone, Hedin, Drob and Aikin of the US Naval Research Laboratory. The C
  files were read from the unofficial mirror
  [`magnific0/nrlmsise-00`](https://github.com/magnific0/nrlmsise-00); their
  SHA-256 values are in the header of `nrlmsise00.ts`. **Rights not confirmed
  at first hand:** the mirrored files carry no licence text beyond a warranty
  disclaimer. The statement that the C code is in the public domain, contingent
  on the Fortran not being subject to US copyright, and the NRL notice placing
  the Fortran in the public domain, were read only as quoted in
  `COPYING.NRLMSISE-00` of
  [`st-bender/pynrlmsise00`](https://github.com/st-bender/pynrlmsise00); the C
  author's own page could not be reached on 2026-12-25. Confirm both notices
  before redistributing the port. NRL does not endorse this project.
- **EGM96 gravity coefficients.** Twelve fully normalized coefficient pairs
  (degree and order 2 to 4) from Lemoine et al., NASA/TP-1998-206861, a NASA
  GSFC and NIMA product. Digits were checked against the file mirrored at
  [`emericg/EGM96`](https://github.com/emericg/EGM96); its SHA-256 is beside
  the table in `physics/gravity.ts`.
- **Exponential atmosphere table.** CIRA-72 base densities and scale heights
  as tabulated in Vallado's *Fundamentals of Astrodynamics and Applications*,
  checked against the copy in Kumar et al., arXiv:1610.02156, table 1. One
  digit differs between the two; `physics/atmosphere.ts` says which and why.
- **Orbit elements.** CelesTrak general perturbations element sets are
  downloaded by the page when the Earth satellites switch is turned on. None
  are stored in this repository. The page keeps each download in the browser's
  local storage for two hours, the interval at which CelesTrak looks for new
  data, and reuses it on a reload.
- **SGP4 reference positions** in
  `src/frontend/features/planetary/satelliteSystem.kozai.test.ts` are numbers
  computed with python-sgp4 2.27 (Brandon Rhodes, MIT licence), which wraps
  Vallado's reference code. No SGP4 code is included.
- Space-weather levels, the Sun and Moon series and the standard constants
  were written from the cited references without a first-hand digit check on
  2026-12-25; each file names its reference.

## Other scientific sources

The application uses or offers data from JPL SSD/SBDB/Horizons, NASA/ESA missions,
USGS, NOAA SWPC, Helioviewer, CelesTrak, Gaia, and the d3-celestial project.
The opt-in observed field layer ([ADR 0009](docs/adr/0009-observed-gong-admission-and-frame-check.md))
draws field lines solved from NSO/GONG synoptic magnetograms. NSO's requested
acknowledgement, in its abbreviated form: "Data were acquired by GONG instruments
operated by NISP/NSO/AURA/NSF with contribution from NOAA." Publications use the
complete form given at https://nso.edu/data/.
Retain product identifiers, retrieval dates, transformations, and upstream
attribution when archiving or exporting their data. Runtime availability does
not establish redistribution rights.

The d3-celestial project's software carries Olaf Frohn's BSD-3-Clause notice;
that software license does not, by itself, settle every underlying astronomical
catalog's terms. [Upstream license](https://github.com/ofrohn/d3-celestial/blob/master/LICENSE).
Gaia acknowledgments depend on the particular release/product actually used.

The current local/static inventory and product credits are recorded in
[the file register](docs/data/distribution-files.json) and
[the source register](docs/data/distribution-sources.json). Both accompany the
build under `legal/`. They cover every copied public file plus the named retained
data inputs; remote response bytes and the full repository history are outside
that inventory. The [2026-10-30 inventory](agent-notes/DISTRIBUTION_INVENTORY_2026-10-30.md)
is historical.
The current [distribution policy](docs/distribution-policy.md) restricts the
SILSO-enabled data workflow to noncommercial research/evaluation and removes
the unresolved Deimos map. The build first checks public assets against their
reviewed manifests and
[`ci/public-asset-allowlist.json`](ci/public-asset-allowlist.json), then validates
all inventoried input bytes and packages six notices/registers. This current byte inventory is not legal
clearance; new products require their own source and rights review.
