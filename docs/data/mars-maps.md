# Mars imagery

The two globe textures use the [Viking colorized MDIM 2.1 mosaic](https://astrogeology.usgs.gov/search/map/mars_viking_colorized_global_mosaic_232m) by NASA Ames and USGS Astrogeology. The [1 km global JPEG](https://astrogeology.usgs.gov/ckan/dataset/7131d503-cdc9-45a5-8f83-5126c0fd397e/resource/5ea881c6-01b3-41fa-a7af-42d2131b54f1/download/mars_viking_mdim21_clrmosaic_1km.jpg) has 21,339 × 10,670 pixels. Its SHA-256 on 2026-12-29 was `fdfcd335559c3dc67052b7e8a9565d850e336ac0d1f3ea7f5eb7826ffb44ecb2`. The colorization emphasizes surface features. It supplies neither calibrated colour nor elevation for collision calculations.

To rebuild, download the linked JPEG as `mars.jpg`, check its hash, and run this in a scratch directory with Node 22 and `sharp@0.34.5`. Both derivatives use the entire north-up, east-positive image centred on longitude zero. Verify outputs against [the file inventory](distribution-files.json) before replacing assets in `public/textures/surfaces`.

```js
const sharp = require('sharp');
sharp.concurrency(3);
for (const width of [8192, 4096]) {
  sharp('mars.jpg').resize(width, width / 2, { fit: 'fill', kernel: 'lanczos3' })
    .jpeg({ quality: width === 8192 ? 94 : 93, chromaSubsampling: '4:4:4', mozjpeg: true })
    .toFile(`mars_albedo_usgs_${width}.jpg`).catch(error => { console.error(error); process.exitCode = 1; });
}
```
