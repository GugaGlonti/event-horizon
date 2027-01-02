import assert from 'node:assert/strict';
import { getBounds } from '@gltf-transform/core';
import { validateBytes } from 'gltf-validator';

export const supported = new Set([
  'EXT_meshopt_compression',
  'KHR_mesh_quantization',
  'KHR_texture_basisu',
  'KHR_materials_emissive_strength',
]);

// Ground contacts within five micrometres can round to -0. JSON stores
// both signs as 0, so compare the same representation after a rebuild.
const exact = (value) => {
  const rounded = Number(value.toFixed(5));
  return rounded === 0 ? 0 : rounded;
};

export function verifyEnvelope(document, asset) {
  const root = document.getRoot().getDefaultScene()?.listChildren()[0];
  const sphere =
    asset.category === 'spacecraft' && asset.collision.find((shape) => shape.shape === 'sphere');
  assert(root, 'Missing asset root');
  root.traverse((node) => {
    const world = node.getWorldMatrix();
    assert(world.every(Number.isFinite), `Invalid transform on ${node.getName()}`);
    if (!sphere) return;
    const point = [0, 0, 0];
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const positions = primitive.getAttribute('POSITION');
      for (let i = 0; i < (positions?.getCount() ?? 0); i++) {
        const [x, y, z] = positions.getElement(i, point);
        const radial = Math.hypot(
          world[0] * x + world[4] * y + world[8] * z + world[12] - sphere.center[0],
          world[1] * x + world[5] * y + world[9] * z + world[13] - sphere.center[1],
          world[2] * x + world[6] * y + world[10] * z + world[14] - sphere.center[2],
        );
        assert(
          radial <= sphere.radius + 0.01,
          `${asset.id}: ${node.getName()} exceeds collision sphere`,
        );
      }
    }
  });
}

export function verifyLandingContact(document, asset) {
  if (asset.category !== 'spacecraft') return;
  const root = document.getRoot().getDefaultScene()?.listChildren()[0];
  const interior = root?.listChildren().find((node) => node.getName() === 'Interior');
  assert(
    interior?.listChildren().length,
    `${asset.id}: expected a separate textured cockpit representation`,
  );
  const clip = document
    .getRoot()
    .listAnimations()
    .find((animation) => animation.getName() === 'LandingGear');
  assert(clip, `${asset.id}: missing landing mechanism`);
  const rotations = [];
  try {
    for (const channel of clip.listChannels()) {
      if (channel.getTargetPath() !== 'rotation') continue;
      const pivot = channel.getTargetNode();
      const poses = channel.getSampler()?.getOutput();
      assert(pivot && poses?.getCount(), `${asset.id}: empty gear track`);
      const deployed = poses.getElement(poses.getCount() - 1, [0, 0, 0, 1]);
      rotations.push([pivot, pivot.getRotation()]);
      pivot.setRotation(deployed);
      const underside = getBounds(pivot).min[1];
      assert(
        underside > -1.45 && underside < -1.35,
        `${asset.id}: ${pivot.getName()} deploys at ${underside.toFixed(3)} m instead of the 1.4 m contact plane`,
      );
    }
    assert.equal(
      rotations.length,
      3,
      `${asset.id}: expected three independently animated landing legs`,
    );
    verifyEnvelope(document, asset);
  } finally {
    for (const [pivot, angle] of rotations) pivot.setRotation(angle);
  }
}

function representation(node) {
  let triangles = 0;
  let vertices = 0;
  let draws = 0;
  node.traverse((part) => {
    for (const primitive of part.getMesh()?.listPrimitives() ?? []) {
      const position = primitive.getAttribute('POSITION');
      const coordinates = position?.getArray();
      assert(coordinates?.every(Number.isFinite), `Invalid positions in ${part.getName()}`);
      assert(primitive.getAttribute('NORMAL'), `Missing normals in ${part.getName()}`);
      assert(primitive.getAttribute('TEXCOORD_0'), `Missing UVs in ${part.getName()}`);
      assert(primitive.getMaterial(), `Missing material in ${part.getName()}`);
      assert.equal(primitive.getMode(), 4, 'Expected triangle primitives');
      const count = position.getCount();
      triangles += (primitive.getIndices()?.getCount() ?? count) / 3;
      vertices += count;
      draws++;
    }
  });
  const bound = getBounds(node);
  return {
    node: node.getName(),
    triangles,
    vertices,
    draws,
    minimum: bound.min.map(exact),
    maximum: bound.max.map(exact),
  };
}

export function inspect(document, id) {
  const root = document.getRoot();
  const scene = root.getDefaultScene();
  assert(scene, 'Missing default scene');
  const [asset] = scene.listChildren();
  assert(asset?.getName() === id && scene.listChildren().length === 1, 'Expected one asset root');
  const parts = asset.listChildren();
  const lods = parts
    .filter((node) => /^LOD\d$/.test(node.getName()))
    .sort((a, b) => a.getName().localeCompare(b.getName()))
    .map(representation);
  const attachments = parts
    .filter((part) => part.getName().startsWith('AP_'))
    .map((part) => {
      const name = part.getName();
      assert(!part.getMesh() && !part.listChildren().length, `Invalid socket node ${name}`);
      assert(
        part.getScale().every((value) => Math.abs(value - 1) < 1e-6),
        `Scaled socket ${name}`,
      );
      const [, kind] = name.split('_');
      const { radius } = part.getExtras();
      return {
        name,
        kind,
        translation: part.getTranslation().map(exact),
        rotation: part.getRotation().map(exact),
        ...(typeof radius === 'number' ? { radius } : {}),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const animations = root.listAnimations().map((clip) => {
    assert(
      clip.listChannels().every((channel) => channel.getTargetNode()),
      'Orphan animation channel',
    );
    const seconds = Math.max(
      ...clip.listSamplers().map((sampler) => {
        const values = sampler.getInput()?.getArray();
        return values?.[values.length - 1] ?? 0;
      }),
    );
    return { name: clip.getName(), seconds: exact(seconds) };
  });
  const textures = root.listTextures().map((texture) => {
    const [width, height] = texture.getSize() ?? [];
    const mime = texture.getMimeType();
    const data = texture.getImage();
    assert(data && width && height, 'Invalid embedded texture');
    const mipLevels =
      mime === 'image/ktx2'
        ? new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(40, true)
        : 1;
    return { name: texture.getName(), width, height, bytes: data.byteLength, mime, mipLevels };
  });
  assert(lods[0], 'No close representation');
  return {
    lods,
    attachments,
    animations,
    textures,
    dimensions: lods[0].maximum.map((maximum, axis) => exact(maximum - lods[0].minimum[axis])),
    materials: root
      .listMaterials()
      .map((material) => material.getName())
      .sort(),
    extensions: root
      .listExtensionsUsed()
      .map((extension) => extension.extensionName)
      .sort(),
  };
}

export function checkPolicy(asset) {
  const { id, lods, attachments, textures, animations, collision, extensions, dimensions } = asset;
  assert(
    lods.every((lod, i) => lod.node === `LOD${i}`),
    `${id}: missing or duplicate LOD`,
  );
  assert.equal(
    new Set(attachments.map((part) => part.name)).size,
    attachments.length,
    `${id}: duplicate sockets`,
  );
  assert.equal(
    new Set(animations.map((clip) => clip.name)).size,
    animations.length,
    `${id}: duplicate clips`,
  );
  assert(
    extensions.every((extension) => supported.has(extension)),
    `${id}: unsupported extension`,
  );
  assert(
    textures.every((texture) => texture.width <= 1024 && texture.height <= 1024),
    `${id}: texture budget exceeded`,
  );
  assert(
    (id === 'crew-guga' || lods[0].triangles <= 42000) && lods[0].draws <= 18,
    `${id}: gameplay geometry budget exceeded`,
  );
  for (const [i, lod] of lods.entries()) {
    if (!i) continue;
    assert(lod.triangles < lods[i - 1].triangles, `${id}: non-decreasing LOD triangles`);
    for (const axis of [0, 1, 2]) {
      const tolerance = dimensions[axis] * 0.1 + 0.09;
      assert(
        Math.abs(lod.minimum[axis] - lods[0].minimum[axis]) <= tolerance &&
          Math.abs(lod.maximum[axis] - lods[0].maximum[axis]) <= tolerance,
        `${id}: LOD ${i} physical extent changed on axis ${axis}`,
      );
    }
  }
  for (const attachment of attachments) {
    for (const [axis, position] of attachment.translation.entries()) {
      assert(
        position >= lods[0].minimum[axis] - 1 && position <= lods[0].maximum[axis] + 1,
        `${id}: out-of-bounds ${attachment.name}`,
      );
    }
  }
  for (const shape of collision) {
    for (const [axis, position] of shape.center.entries()) {
      assert(
        position >= lods[0].minimum[axis] - 1 && position <= lods[0].maximum[axis] + 1,
        `${id}: misaligned collision centre`,
      );
    }
  }
  if (asset.category !== 'environment') assert(collision.length, `${id}: missing collision proxy`);
  if (asset.category === 'spacecraft') {
    for (const kind of ['engine', 'weapon', 'projectile', 'camera', 'cockpit', 'gear', 'dock']) {
      assert(
        attachments.some((part) => part.kind === kind),
        `${id}: missing ${kind} socket`,
      );
    }
    const sphere = collision.find((part) => part.shape === 'sphere');
    assert(sphere, `${id}: no authoritative sphere`);
    for (const axis of [0, 1, 2]) {
      assert(
        Math.max(Math.abs(lods[0].minimum[axis]), Math.abs(lods[0].maximum[axis])) <= sphere.radius,
        `${id}: hull exceeds authoritative collision axes`,
      );
    }
    assert(
      attachments.filter((part) => part.kind === 'engine').every((part) => part.translation[2] > 0),
      `${id}: engine sockets must face aft in glTF coordinates`,
    );
    assert(
      attachments.filter((part) => part.kind === 'camera').every((part) => part.translation[2] < 0),
      `${id}: pilot must face forward in glTF coordinates`,
    );
    assert(
      animations.some((clip) => clip.name === 'LandingGear'),
      `${id}: missing gear clip`,
    );
  }
}

export async function validateGLB(bytes, label) {
  const report = await validateBytes(bytes, { uri: label, maxIssues: 500 });
  const errors = report.issues.messages.filter((entry) => entry.severity === 0);
  assert(!errors.length, `${label}: ${JSON.stringify(errors)}`);
  return report.issues.messages.filter((entry) => entry.severity === 1).map((entry) => entry.code);
}
