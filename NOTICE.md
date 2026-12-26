# Third-party data and assets

This notice is an attribution and provenance record. The owner's
[permission-required notice](LICENSE) applies to the original code: copying
and redistribution require express permission. Third-party material retains
its own terms; permission for this code does not relicense datasets,
photographs, maps, fonts or downloaded textures.

## Important distribution limits

- No Solar System Scope / INOVE texture is distributed in the current tree.
  Earlier revisions credited that pack
  ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) for the 2K planet
  textures. The planet day maps were among the unused photographic files
  removed on 2026-10-31; they remain only in Git history (see the
  [distribution policy](docs/distribution-policy.md)). Restoring one requires
  credit to the provider, a statement of modifications and a new rights review.
  The provider describes enhanced colors and fictional terrain in unmapped
  areas, so those maps are illustrative, not measured surface fidelity.
  [Source and terms](https://ssi.solarsystemscope.com/textures/).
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

The eight retained USGS-hosted moon maps have individual
URLs, credits, byte counts, and SHA-256 records in
`public/textures/moons/moon_texture_attribution.json`. Their source catalog is
`src/frontend/features/planetary/moonTextureCatalog.ts`. Preserve those records
with redistributed assets. The Phobos source additionally requests citation of
its author, Phil Stooke; see the
[USGS product record](https://astrogeology.usgs.gov/search/map/phobos_viking_global_mosaic_5m).
Existing "Public domain" catalog labels for other maps are source metadata,
not a newly completed legal review of every asset.

## Bundled surface maps

`public/textures/surfaces/` holds the Earth Moon's colour and elevation maps,
from NASA's Scientific Visualization Studio
[CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) (credit: NASA's Scientific
Visualization Studio; LRO LROC and LOLA data), and a Mars colour map. The Mars
map appears to derive from the USGS
[Mars Viking Colorized Global Mosaic 232m](https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m),
but its exact product was not recorded when it was acquired. Confirm it before
any release. Sizes and SHA-256 values are in `docs/data/distribution-files.json`.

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

## Earth's magnetic field

`src/frontend/features/geomagnetism/igrf14.shc` is the unmodified coefficient
file of the 14th generation International Geomagnetic Reference Field, from the
International Association of Geomagnetism and Aeronomy (IAGA), version 2,
[DOI 10.5281/zenodo.14012302](https://doi.org/10.5281/zenodo.14012302), under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app evaluates it
on its own; IAGA does not endorse this project.

## Space weather record

`python3 scripts/build_space_weather.py SOURCE --through 2026-12-06` packs
`public/data/space-weather.bin` and its description from one downloaded file.

- The Kp index is from the Geomagnetic Observatory Niemegk, GFZ Helmholtz Centre
  for Geosciences, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Cite Matzka and others, 2021, [DOI 10.1029/2020SW002641](https://doi.org/10.1029/2020SW002641),
  and the data, [DOI 10.5880/Kp.0001](https://doi.org/10.5880/Kp.0001).
- The 10.7 cm solar radio flux is from the Dominion Radio Astrophysical
  Observatory, National Research Council Canada, and Natural Resources Canada.
  [Government of Canada terms](https://www.canada.ca/en/transparency/terms.html)
  allow noncommercial copies with credit. This is a copy of the
  [published daily values](https://spaceweather.gc.ca/solarflux/sx-en.php), not an
  official version. Commercial use needs its own review.
- [CelesTrak](https://celestrak.org/SpaceData/) compiled both into the source file.

The packed file stores Kp in thirds and the observed flux in tenths. It leaves out
sunspot numbers, which have noncommercial terms of their own. None of these
providers endorses this project.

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

## Storm magnetosphere

The currents around Earth follow N. A. Tsyganenko's T89c model (1989,
[DOI 10.1016/0032-0633(89)90066-4](https://doi.org/10.1016/0032-0633(89)90066-4))
and the TS05 model of N. A. Tsyganenko and M. I. Sitnov (2005,
[DOI 10.1029/2004JA010798](https://doi.org/10.1029/2004JA010798)). Their fitted
coefficients, in `tsyganenko89.ts` and `tsyganenko05Data.ts` under
`src/frontend/features/geomagnetism/`, are copied unchanged from
[geopack for Python](https://github.com/tsssss/geopack) at commit `ab7efdc`,
copyright (c) 2018 Sheng Tian, MIT License. The rest of the code is this project's own.

`python3 scripts/build_storm_wind.py` packs `public/data/solar-wind-2024-05.json`
from the solar wind that the Magnetic Field Investigation and the Solar Wind
Experiment measured on NASA's Wind spacecraft, provided through CDAWeb. The input
file, already carried from the spacecraft to 32 Earth radii, is
`May2024/IMF_wind_propagated.dat` of
[swmf_runfiles](https://github.com/spacecataz/swmf_runfiles) at commit `f7c46b2`,
copyright (c) 2020 spacecataz, MIT License.

None of these authors or NASA endorses this project. The MIT License of both reads:

> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.
