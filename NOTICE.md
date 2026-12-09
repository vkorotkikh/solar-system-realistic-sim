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

Earth's four maps there are built by `scripts/build_earth_surface_maps.py` from
pinned downloads:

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

NASA, NOAA and Natural Earth do not endorse this project.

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
