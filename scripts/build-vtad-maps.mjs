// Run with `node scripts/build-vtad-maps.mjs`, then verify via `npm run verify:distribution`.
// Preserve the original PNGs embedded in NASA VTAD's binary glTF models.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

const check = process.argv[2] === '--check';
if (process.argv.length > 2 && (!check || process.argv.length > 3)) {
  console.log('Usage: node scripts/build-vtad-maps.mjs [--check]');
  console.log('Download pinned NASA models. Use --check to compare their maps without writing.');
  process.exit(process.argv[2] === '--help' ? 0 : 1);
}

const maps = [
  {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/p/l/Pluto_1_2374.glb',
    sha256: '9915e6874ff7e7cd64faf8ef016ea16de6c8058417c42909efa099a88f2dd25b',
    file: 'pluto_albedo_vtad_4096.png',
  },
  {
    url: 'https://science.nasa.gov/wp-content/uploads/2023/09/Charon_1_2.glb',
    sha256: '3677525ff10e15f3d9cd0f0152801ed27ac3c277f8aad15056fe01cba20b2dbe',
    file: 'charon_albedo_vtad_1264.png',
  },
  {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/t/Titan_1_5150.glb',
    sha256: '9e92e30902a26130895bf2558172d7f36186eb4a51368a60bc3ec1d01134fde4',
    file: 'titan_albedo_vtad_4096.png',
  },
  {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/a/Ariel_1_1158.glb',
    sha256: 'b7a5cd8ad3d48687cc3162861971a76a19fe9fad4726563e24b6cc917e9bd858',
    file: 'ariel_albedo_vtad_2048.png',
  },
  {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/u/Umbriel_1_1169.glb',
    sha256: 'b523de7d1406289d540369c635d0b13576460c1fa85a885352afc71c3f118d71',
    file: 'umbriel_albedo_vtad_1024.png',
  },
  {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/o/Oberon_1_1523.glb',
    sha256: '7b42c417e523db2a22c744cd471587c26f07581564dae7c3b0c20986eea93add',
    file: 'oberon_albedo_vtad_2048.png',
  },
  {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/t/Titania_1_1577.glb',
    sha256: '08556622082b283f2f52c9214636c22acf27300889374dd37197f11a4448324c',
    file: 'titania_albedo_vtad_2048.png',
  },
  {
    url: 'https://assets.science.nasa.gov/content/dam/science/psd/solar/2023/09/m/Miranda_1_472.glb',
    sha256: '5a4d24c5fb237ae6d21d1a58857efb32fd0e53162754f17e4156618a541c4c57',
    file: 'miranda_albedo_vtad_1024.png',
  },
];

function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

// These pinned GLB 2.0 files have a 12-byte header, then JSON and BIN chunks
// with 8-byte headers. Some image names end in .jpg despite the PNG encoding.
function extractPng(glb) {
  const jsonEnd = 20 + glb.readUInt32LE(12);
  const { images, bufferViews, materials, textures } = JSON.parse(glb.toString('utf8', 20, jsonEnd));
  const { index } = materials[0].pbrMetallicRoughness.baseColorTexture;
  const image = images[textures[index].source];
  const view = bufferViews[image.bufferView];
  const start = jsonEnd + 8 + (view.byteOffset ?? 0);
  const png = glb.subarray(start, start + view.byteLength);
  if (image.mimeType !== 'image/png' || png.readUInt32BE(16) !== 2 * png.readUInt32BE(20)) {
    throw new Error(`Expected a 2:1 PNG for ${image.name}`);
  }
  return png;
}

const outputDir = new URL('../public/textures/surfaces/', import.meta.url);
for (const map of maps) {
  const response = await fetch(map.url, { signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${map.url}`);
  const glb = Buffer.from(await response.arrayBuffer());
  if (sha256(glb) !== map.sha256) throw new Error(`Unexpected SHA-256 for ${map.url}`);
  const png = extractPng(glb);
  const destination = new URL(map.file, outputDir);
  if (check) {
    if (!png.equals(await readFile(destination))) throw new Error(`Map differs: ${map.file}`);
  } else {
    await writeFile(destination, png);
  }
  console.log(map.file, png.length, sha256(png));
}
