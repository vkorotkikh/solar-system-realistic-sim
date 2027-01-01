# Outer moon maps

The simulator loads these images locally when it displays the corresponding
moons. The files preserve the providers' original bytes. Lighting in the
source imagery can remain visible under the simulator's lighting.

## USGS Astrogeology

The following products each list public domain access. The shipped JPEGs
are the 1024 × 512 samples. The resolutions in the product names describe
the full mosaics.

| Moon | Source and credit | Interpretation |
| --- | --- | --- |
| Io | [Galileo SSI Global Color Merge Mosaic 1km](https://astrogeology.usgs.gov/search/map/io_galileo_ssi_global_color_merge_mosaic_1km), USGS Astrogeology Science Center and NASA Planetary Data System | False colour includes near-infrared data. The provider interpolated the poles. |
| Iapetus | [Cassini – Voyager Global Mosaic 803m](https://astrogeology.usgs.gov/search/map/iapetus_cassini_voyager_global_mosaic_803m), Space Science Institute, Cassini Team and Jet Propulsion Laboratory | Voyager fills the poles of the monochrome Cassini mosaic. |
| Triton | [Voyager 2 Global Color Mosaic 600m](https://astrogeology.usgs.gov/search/map/triton_voyager_2_global_color_mosaic_600m), NASA, Jet Propulsion Laboratory, Dr. Paul Schenk and Lunar and Planetary Institute | The black northern gap marks missing observations. The renderer displays that gap in neutral grey. |

The [attribution manifest](../../public/textures/moons/moon_texture_attribution.json)
pins the sample URLs and hashes. To recover missing files in a scratch
checkout, run `node scripts/ingest-moon-textures.mjs` from the repository
root. The script also regenerates the manifest with a new timestamp and
download status. Compare image hashes with the checked-in records before
accepting changes.

## NASA Science

[Mimas Global Map, June 2017](https://science.nasa.gov/photojournal/mimas-global-map-june-2017/)
is Cassini's simple cylindrical mosaic, PIA17214, figure 1. Credit
NASA/JPL-Caltech/Space Science Institute. The
[JPL release](https://www.jpl.nasa.gov/images/pia17214-mimas-global-map-june-2017/)
and [image-use policy](https://www.jpl.nasa.gov/jpl-image-use-policy/)
apply. Preserve the credit and check third-party rights before commercial use.
To verify the 1280 × 640 unlabelled image, run this in a scratch directory.

```sh
curl -fsSL https://assets.science.nasa.gov/dynamicimage/assets/science/psd/photojournal/pia/pia17/pia17214/figures/PIA17214_fig1.jpg \
  -o mimas_cassini_pia17214_1280.jpg
echo 'e88fc701e586ceeb6f35534b32f856dff551a2d988374f991e0e223ef5e4e84b  mimas_cassini_pia17214_1280.jpg' | sha256sum -c -
```

NASA Visualization Technology Applications and Development (VTAD) provides
the models for [Titan](https://science.nasa.gov/resource/titan-3d-model/),
[Miranda](https://science.nasa.gov/resource/miranda-3d-model/),
[Ariel](https://science.nasa.gov/resource/ariel-3d-model/),
[Umbriel](https://science.nasa.gov/resource/umbriel-3d-model/),
[Titania](https://science.nasa.gov/resource/titania-3d-model/),
[Oberon](https://science.nasa.gov/resource/oberon-3d-model/) and
[Charon](https://science.nasa.gov/resource/charon-3d-model/). Titan's
texture shows golden atmospheric haze. The Uranian moons have
[limited coverage](https://fdp.astrogeology.usgs.gov/fdp/uranus/).
At runtime, the renderer fills contiguous blank northern areas of these five
maps with generated texture and labels it in Explorer. Uniform areas and blur
in the Charon and Pluto models can reflect incomplete New Horizons coverage.
The Galilean mosaics of Europa, Callisto and Ganymede use neutral fills
for black gaps at the poles.
Retain attribution under the
[NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/).
No provider endorses this project.

Run `node scripts/build-vtad-maps.mjs --check` to verify the embedded PNGs
against the local files in `public/textures/surfaces/`. Omit `--check` to
extract them again, including Pluto. The script pins the source model hashes.
Run `npm run verify:distribution` to verify the bundled files against the
[file register](distribution-files.json). See the
[source register](distribution-sources.json) for distribution review status.
