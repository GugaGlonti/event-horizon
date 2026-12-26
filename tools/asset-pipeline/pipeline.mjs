import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
  KHRTextureBasisu,
} from '@gltf-transform/extensions';
import {
  dedup,
  getTextureColorSpace,
  listTextureSlots,
  meshopt,
  prune,
  resample,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { assetManifest } from '../../src/engine/assets/assetManifest.ts';
import {
  checkPolicy,
  inspect,
  validateGLB,
  verifyEnvelope,
  verifyLandingContact,
} from './inspect.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
process.chdir(root);
const work = resolve('.asset-work');
const production = resolve(process.env.ASSET_OUTPUT || 'public/assets');
const catalogue = JSON.parse(await readFile('assets-source/catalog.json', 'utf8'));
const [command, ...options] = process.argv.slice(2);
const flags = options.filter((option) => option.startsWith('--'));
const targets = options.filter((option) => !option.startsWith('--'));
assert(targets.length < 2, 'Select one asset ID, category or all.');
const selector = targets[0] ?? 'all';
const selected = catalogue.filter((entry) => [entry.id, entry.category, 'all'].includes(selector));
if (!selected.length) throw new Error(`No assets match '${selector}'.`);
const manifestFile = process.env.ASSET_OUTPUT
  ? join(production, 'manifest.json')
  : resolve('src/features/assets/manifest.json');
const maps = {
  'terrain-brush': {
    source: 'assets-source/terrain_brush.py',
    manifest: 'terrainBrush.json',
    dependencies: [],
    channels: ['relief', 'pigment', 'roughness', 'fine-height'],
  },
  'canopy-atlas': {
    source: 'assets-source/canopy_atlas.py',
    manifest: 'canopyAtlas.json',
    dependencies: [
      'assets-source/woodland.py',
      'assets-source/ecosystems.py',
      'assets-source/terrain_brush.py',
      'tools/asset-pipeline/blender/model.py',
    ],
    channels: ['light', 'lateral-normal', 'wood', 'coverage'],
  },
};
function mapManifest(recipe) {
  return join(
    process.env.ASSET_OUTPUT ? production : resolve('src/features/assets'),
    recipe.manifest,
  );
}
async function mapHash(recipe) {
  const sources = await Promise.all(
    [recipe.source, ...recipe.dependencies].map((path) => readFile(path)),
  );
  return digest(Buffer.concat(sources));
}
const digest = (data) => createHash('sha256').update(data).digest('hex');
const sourceHash = async (entry) => {
  const recipe = catalogue.find(({ id }) => id === entry.id);
  assert(recipe, `Missing authoring recipe for ${entry.id}.`);
  const sources = [
    entry.source,
    ...(recipe.sourceDependencies ?? []),
    'model.py',
    'materials.py',
    'generate.py',
  ];
  return digest(
    Buffer.concat([
      Buffer.from(JSON.stringify(recipe)),
      ...(await Promise.all(
        sources.map((source) =>
          readFile(
            source.endsWith('.py') && !source.includes('/')
              ? `tools/asset-pipeline/blender/${source}`
              : source,
          ),
        ),
      )),
    ]),
  );
};

function run(executable, args, options = {}) {
  return execFileSync(executable, args, { stdio: 'inherit', ...options });
}
// Format before publication so a clean regeneration can go straight through npm run check.
function manifestJson(file, value) {
  const input = `${JSON.stringify(value, null, 2)}\n`;
  if (process.env.ASSET_OUTPUT) return input;
  return run(
    process.execPath,
    [resolve('node_modules/@biomejs/biome/bin/biome'), 'format', `--stdin-file-path=${file}`],
    { input, stdio: ['pipe', 'pipe', 'inherit'], maxBuffer: 8 * 1024 * 1024 },
  );
}
function version(executable, flag = '--version') {
  const result = spawnSync(executable, [flag], { encoding: 'utf8' });
  return result.status === 0 ? (result.stdout || result.stderr).split('\n')[0] : null;
}
function blender() {
  const explicit = process.env.BLENDER_BIN;
  const candidates = explicit
    ? [explicit]
    : [
        'blender',
        ...(process.platform === 'darwin'
          ? [
              '/Applications/Blender.app/Contents/MacOS/Blender',
              join(os.homedir(), 'Applications/Blender.app/Contents/MacOS/Blender'),
            ]
          : []),
      ];
  const executable = candidates.find((candidate) => version(candidate));
  if (!executable)
    throw new Error('Blender not found. Set BLENDER_BIN to its executable or add Blender to PATH.');
  return executable;
}
const basis = process.env.BASISU_BIN || 'basisu';

async function doctor() {
  console.log(
    `${os.platform()} ${os.release()} ${os.arch()} | ${(os.totalmem() / 2 ** 30).toFixed(1)} GiB RAM`,
  );
  console.log(`Node ${process.version} | npm ${version('npm')} | ${version('git')}`);
  const executable = blender();
  console.log(`${version(executable)} at ${executable}`);
  run(executable, [
    '-b',
    '--factory-startup',
    '--python-exit-code',
    '1',
    '--python-expr',
    'import bpy, sys, numpy; print("bpy", bpy.app.version_string, "Python", sys.version.split()[0], "numpy", numpy.__version__)',
  ]);
  const available = version(basis, '-version');
  if (!available)
    throw new Error('Basis Universal missing. Install basis_universal or set BASISU_BIN.');
  console.log(available);
  for (const [program, argument] of [
    ['brew', '--version'],
    ['git-lfs', 'version'],
    ['ffmpeg', '-version'],
    ['magick', '-version'],
  ])
    console.log(`${program}: ${version(program, argument) ?? 'unavailable'}`);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
});
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

function encodeTexture(input, output, { linear, normal = false, shrink = [] }) {
  run(
    basis,
    [
      '-ktx2',
      '-uastc',
      '-uastc_level',
      '2',
      '-uastc_rdo_l',
      '1.1',
      '-no_multithreading',
      '-mipmap',
      '-validate_output',
      linear ? '-linear' : '-srgb',
      ...(normal ? ['-mip_renorm'] : []),
      ...(shrink.length ? ['-resample', ...shrink] : []),
      '-file',
      input,
      '-output_file',
      output,
    ],
    { stdio: 'pipe' },
  );
}

async function compressTextures(document, folder) {
  const textures = document.getRoot().listTextures();
  if (!textures.length) return;
  if (!version(basis, '-version'))
    throw new Error('Install Basis Universal or use --png for comparison.');
  for (const [index, texture] of textures.entries()) {
    const image = texture.getImage();
    if (!image) throw new Error('Cannot encode an empty texture.');
    const input = join(
      folder,
      `texture-${index}.${texture.getMimeType() === 'image/jpeg' ? 'jpg' : 'png'}`,
    );
    const output = join(folder, `texture-${index}.ktx2`);
    await writeFile(input, image);
    const colorSpace = getTextureColorSpace(texture);
    const linear = colorSpace !== 'srgb';
    const normal = listTextureSlots(texture).includes('normalTexture');
    const size = texture.getSize();
    const shrink =
      size && Math.max(...size) > maxTexture
        ? size.map((axis) =>
            String(
              Math.max(4, 2 ** Math.floor(Math.log2((axis * maxTexture) / Math.max(...size)))),
            ),
          )
        : [];
    encodeTexture(input, output, { linear, normal, shrink });
    texture.setImage(await readFile(output)).setMimeType('image/ktx2');
  }
  document.createExtension(KHRTextureBasisu).setRequired(true);
}

function inspectSurfaceMap(bytes) {
  assert.equal(bytes.subarray(0, 12).toString('hex'), 'ab4b5458203230bb0d0a1a0a');
  const width = bytes.readUInt32LE(20);
  const height = bytes.readUInt32LE(24);
  const mipLevels = bytes.readUInt32LE(40);
  assert.equal(width, 256);
  assert.equal(height, 256);
  assert.equal(mipLevels, 9);
  // The KTX2 Data Format Descriptor stores the transfer function separately from vkFormat.
  const descriptor = bytes.readUInt32LE(48);
  assert.equal(bytes.readUInt8(descriptor + 14), 1, 'Surface maps must be linear.');
  return { width, height, mipLevels };
}

async function bakeSurfaceMap(name, recipe) {
  if (!version(basis, '-version')) throw new Error('Basis Universal is required to bake terrain.');
  const folder = join(work, name);
  await mkdir(folder, { recursive: true });
  await mkdir(production, { recursive: true });
  run(blender(), [
    '-b',
    '--factory-startup',
    '--python-exit-code',
    '1',
    '--python',
    resolve(recipe.source),
    '--',
    '--output',
    folder,
    '--seed',
    String(seed),
    ...(flags.includes('--blend') ? ['--editable'] : []),
  ]);
  const input = join(folder, `${name}.png`);
  const output = join(folder, `${name}.ktx2`);
  encodeTexture(input, output, { linear: true });
  const bytes = await readFile(output);
  const hash = digest(bytes);
  const file = `${name}.${hash.slice(0, 12)}.ktx2`;
  const manifest = {
    file,
    hash,
    seed,
    source: recipe.source,
    sourceHash: await mapHash(recipe),
    colorSpace: 'linear',
    channels: recipe.channels,
    bytes: bytes.length,
    license: 'CC0-1.0',
    ...inspectSurfaceMap(bytes),
  };
  await writeFile(join(production, file), bytes);
  await writeFile(mapManifest(recipe), manifestJson(mapManifest(recipe), manifest));
  console.log(
    `${name}: ${(await readFile(input)).length} → ${bytes.length} bytes | ${manifest.mipLevels} mips`,
  );
}

async function validateSurfaceMap(name, recipe) {
  const manifest = JSON.parse(await readFile(mapManifest(recipe), 'utf8'));
  const bytes = await readFile(join(production, manifest.file));
  assert.equal(manifest.file, `${name}.${manifest.hash.slice(0, 12)}.ktx2`);
  assert.equal(manifest.hash, digest(bytes));
  assert.equal(manifest.source, recipe.source);
  assert.equal(manifest.sourceHash, await mapHash(recipe));
  assert.deepEqual(manifest.channels, recipe.channels);
  assert.equal(manifest.bytes, bytes.length);
  assert.equal(manifest.license, 'CC0-1.0');
  assert.equal(manifest.colorSpace, 'linear');
  for (const [key, value] of Object.entries(inspectSurfaceMap(bytes)))
    assert.equal(manifest[key], value);
}

async function generate(entry, executable, authored) {
  const folder = join(work, entry.id);
  const source = authored ? `assets-source/editable/${entry.id}.blend` : entry.source;
  if (!existsSync(source)) throw new Error(`Missing source: ${source}`);
  run(executable, [
    '-b',
    '--factory-startup',
    ...(authored ? [resolve(source)] : []),
    '--python-exit-code',
    '1',
    '--python',
    resolve(
      entry.category === 'character' && !authored
        ? entry.source
        : 'tools/asset-pipeline/blender/generate.py',
    ),
    '--',
    '--id',
    entry.id,
    '--output',
    folder,
    '--seed',
    String(seed),
    ...(authored ? ['--authored'] : []),
    ...(!authored && flags.includes('--blend') ? ['--source-copy'] : []),
    ...(flags.includes('--preview') ? ['--preview'] : []),
  ]);
  await writeFile(
    join(folder, 'build.json'),
    JSON.stringify({ seed, source, sourceHash: await sourceHash({ ...entry, source }) }),
  );
  if (flags.includes('--blend'))
    console.log(`Editable source at ${join(folder, `${entry.id}.blend`)}`);
}

async function optimize(entry) {
  const folder = join(work, entry.id);
  const build = JSON.parse(await readFile(join(folder, 'build.json'), 'utf8'));
  assert.equal(
    build.sourceHash,
    await sourceHash({ ...entry, source: build.source }),
    `Stale intermediate ${entry.id}. Regenerate it first.`,
  );
  const raw = await readFile(join(folder, 'raw.glb'));
  const document = await io.readBinary(raw);
  const original = inspect(document, entry.id);
  await document.transform(
    weld(),
    resample(),
    dedup({ keepUniqueNames: true }),
    prune({ keepLeaves: true, keepAttributes: true, keepSolidTextures: true }),
  );
  if (!flags.includes('--png')) await compressTextures(document, folder);
  if (entry.category === 'character' && !flags.includes('--raw')) {
    // Preserve metre-space positions. Quantizing them moves the scale into the
    // inverse bind matrices and breaks static extents and socket comparisons.
    document
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  } else if (!flags.includes('--raw'))
    await document.transform(
      meshopt({
        encoder: MeshoptEncoder,
        level: 'medium',
        quantizePosition: 15,
        quantizeTexcoord: 14,
      }),
    );
  const bytes = await io.writeBinary(document);
  const hash = digest(bytes);
  const file = `${entry.id}.${hash.slice(0, 12)}.glb`;
  const decoded = await io.readBinary(bytes);
  const encoded = inspect(decoded, entry.id);
  assert.deepEqual(
    encoded.attachments,
    original.attachments,
    'Optimization changed attachment transforms',
  );
  const collision = JSON.parse(await readFile(join(folder, 'collision.json'), 'utf8')).map(
    (shape) => ({
      ...shape,
      center: [shape.center[0], shape.center[2], -shape.center[1]],
      ...(shape.shape === 'box'
        ? { halfExtents: [shape.halfExtents[0], shape.halfExtents[2], shape.halfExtents[1]] }
        : {}),
    }),
  );
  const { generator: _generator, sourceDependencies: _dependencies, lods: count, ...info } = entry;
  assert.equal(encoded.lods.length, count);
  const asset = {
    ...info,
    source: build.source,
    ...encoded,
    file,
    hash,
    collision,
    sourceHash: build.sourceHash,
    seed: build.seed,
    rawBytes: raw.length,
    bytes: bytes.length,
    license: info.license ?? 'MIT',
    paint:
      info.paint ??
      encoded.materials.filter((material) =>
        ['Porcelain', 'SafetyAmber', 'MarinePaint', 'OxideRed'].includes(material),
      ),
  };
  assert(
    asset.paint.every((name) => asset.materials.includes(name)),
    `Invalid paint material on ${entry.id}.`,
  );
  checkPolicy(asset);
  verifyEnvelope(decoded, asset);
  verifyLandingContact(decoded, asset);
  const warnings = await validateGLB(bytes, file);
  await writeFile(join(production, file), bytes);
  console.log(
    `${entry.id}: ${raw.length} → ${bytes.length} bytes | ${encoded.lods.map((lod) => lod.triangles).join('/')} triangles | ${warnings.length} glTF warnings`,
  );
  return asset;
}

async function validate() {
  const manifest = assetManifest.parse(JSON.parse(await readFile(manifestFile, 'utf8')));
  for (const entry of selected) {
    const asset = manifest.assets.find((item) => item.id === entry.id);
    assert(asset, `Missing catalogue entry ${entry.id}`);
    assert(
      (await sourceHash(asset)) === asset.sourceHash,
      `Source changed for ${asset.id}. Regenerate it.`,
    );
    const bytes = await readFile(join(production, asset.file));
    assert.equal(digest(bytes), asset.hash);
    assert.equal(asset.bytes, bytes.length);
    assert.equal(asset.file, `${asset.id}.${asset.hash.slice(0, 12)}.glb`);
    checkPolicy(asset);
    const decoded = await io.readBinary(bytes);
    verifyEnvelope(decoded, asset);
    verifyLandingContact(decoded, asset);
    const actual = inspect(decoded, asset.id);
    for (const key of Object.keys(actual))
      assert.deepEqual(actual[key], asset[key], `${asset.id}: stale ${key}`);
    const warnings = await validateGLB(bytes, asset.file);
    if (warnings.length) console.warn(`${asset.id}: ${[...new Set(warnings)].join(', ')}`);
  }
  if (selector === 'all') {
    const files = (await readdir(production)).filter((file) => file.endsWith('.glb'));
    for (const file of files)
      if (!manifest.assets.some((asset) => file === asset.file))
        console.warn(`Unreferenced production file: ${file}`);
    for (const [name, recipe] of Object.entries(maps))
      if (!process.env.ASSET_OUTPUT || existsSync(mapManifest(recipe)))
        await validateSurfaceMap(name, recipe);
  }
  console.log(`Validated ${selected.length} asset(s).`);
}

const textureFlag = flags.find((flag) => flag.startsWith('--max-texture='));
const maxTexture = textureFlag ? Number(textureFlag.slice(14)) : 1024;
assert([128, 256, 512, 1024].includes(maxTexture), 'Invalid texture limit');
const seedFlag = flags.find((flag) => flag.startsWith('--seed='));
const seed = seedFlag ? Number(seedFlag.slice(7)) : 943;
assert(Number.isSafeInteger(seed) && seed >= 0 && seed <= 2 ** 32 - 1, 'Invalid seed');

if (command === 'doctor') await doctor();
else if (Object.hasOwn(maps, command)) await bakeSurfaceMap(command, maps[command]);
else if (command === 'validate') await validate();
else if (['generate', 'optimize', 'export'].includes(command)) {
  const executable = command === 'optimize' ? null : blender();
  await mkdir(production, { recursive: true });
  const previous = existsSync(manifestFile)
    ? assetManifest.parse(JSON.parse(await readFile(manifestFile, 'utf8'))).assets
    : [];
  const assets = new Map(previous.map((asset) => [asset.id, asset]));
  for (const entry of selected) {
    if (executable) await generate(entry, executable, command === 'export');
    const asset = await optimize(entry);
    assets.set(entry.id, asset);
  }
  const manifest = assetManifest.parse({
    version: 1,
    assets: [...assets.values()].sort((a, b) => a.id.localeCompare(b.id)),
  });
  const temporary = `${manifestFile}.${process.pid}.tmp`;
  await writeFile(temporary, manifestJson(manifestFile, manifest));
  await rename(temporary, manifestFile);
} else {
  throw new Error(
    'Usage: assets:{doctor|generate|export|optimize|validate|terrain-brush|canopy-atlas} -- [all|asset-id|category] [--blend] [--preview] [--png] [--raw] [--seed=943]',
  );
}
