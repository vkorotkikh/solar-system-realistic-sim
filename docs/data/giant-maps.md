# Giant planet cloud maps

These four equirectangular JPEGs in `public/textures/surfaces/` depict cloud
patterns for visualization. Their longitudes and storm positions do not track
the simulation date. The files were downloaded on 2026-12-19 and renamed
without changing their contents.

## Jupiter

Credit NASA’s Goddard Space Flight Center. The [Scientific Visualization
Studio’s Jupiter Magnetic Tour](https://science.nasa.gov/svs/jupiter-magnetic-tour/)
(SVS 13007) provides the 6000 × 3000 visible cloud map as
`Jupiter_Map_Offset_Preview.jpg`. This version has no magnetic field overlay.
The product identifies no third-party copyright for the map.
[NASA’s media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)
allow educational and informational use in computer simulations. Keep the
source credit and avoid implying NASA endorsement.

## Saturn, Uranus and Neptune

Credit [Solar System Scope / INOVE](https://www.solarsystemscope.com/textures/)
for the three 2048 × 1024 planet textures, licensed under
[Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
Retain the credit and license link and identify any changes when sharing.
The provider describes enhanced saturation and illustrative fills for gaps in
the source imagery. Treat the colors as illustrative, especially Neptune’s blue.

The three downloads match the corresponding `*_day_2048.jpg` entries in the
[October 2026 retirement record](retired-texture-assets-2026-10-31.json).
The current provider downloads and license were checked independently.

## Reproduce the downloads

Run the following in an empty directory. The SHA-256 values also verify the
copies in `public/textures/surfaces/`.

```sh
set -e
curl -fsSL https://assets.science.nasa.gov/content/dam/science/cds/svs/a010000/a013000/a013007/Jupiter_Map_Offset_Preview.jpg \
  -o jupiter_clouds_svs_6000.jpg
for planet in saturn uranus neptune
do
  curl -fsSL "https://www.solarsystemscope.com/textures/download/2k_${planet}.jpg" \
    -o "${planet}_clouds_sss_2048.jpg"
done

sha256sum -c <<'CHECKSUMS'
1cfc726d6afcd604cf30adfe180e6419ac4d3e24bf3206a59909cf98decce1ec  jupiter_clouds_svs_6000.jpg
54a900ca9bf7ab62e70f862852759abdf342e6d6436a95a2fe9ebdb6bcd3bbac  saturn_clouds_sss_2048.jpg
d15239d46f82d3ea13d2b260b5b29b2a382f42f2916dae0694d0387b1204a09d  uranus_clouds_sss_2048.jpg
cb42ea82709741d28b0af44d8b283cbc6dbd0c521a7f0e1e1e010ade00977df6  neptune_clouds_sss_2048.jpg
CHECKSUMS
```
