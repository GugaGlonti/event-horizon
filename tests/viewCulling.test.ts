import {
  Box3,
  BoxGeometry,
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Sphere,
  SphereGeometry,
  Triangle,
  Vector3,
  Vector4,
} from 'three';
import { describe, expect, it } from 'vitest';
import { deckInputs } from '@/engine/rendering/indirectShader';
import { PlanetCover } from '@/engine/rendering/planetCover';
import {
  behindPlanet,
  coveredSky,
  coveredWater,
  oceanEnvelope,
  oceanSegments,
  planetSurfaceStencil,
  skyCoverage,
  waterCoverage,
} from '@/engine/rendering/planetDepth';
import { ViewBounds } from '@/engine/rendering/viewBounds';
import { ViewCulling } from '@/engine/rendering/viewCulling';
import { oceanOcclusion } from '@/features/planets/rendering/terrainHorizon';

function camera() {
  const eye = new PerspectiveCamera(90, 1, 0.1, 10000);
  eye.updateMatrixWorld();
  return eye;
}
function box(x: number, y: number, z: number, r = 0.1) {
  return new Box3(new Vector3(x - r, y - r, z - r), new Vector3(x + r, y + r, z + r));
}

describe('camera-local visibility', () => {
  it('can reject a short street section without splitting or reordering the draw', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([25, 0, -6, 0, 0, -6], 3));
    geometry.setIndex(Array.from({ length: 3 * 101 }, (_, i) => (i < 3 * 48 ? 0 : 1)));
    const street = new Mesh(geometry, new MeshBasicMaterial());
    const view = new ViewCulling();
    const release = view.mount(street, 'street', undefined, 48);
    view.begin(camera());
    expect(geometry.drawRange).toEqual({ start: 144, count: 159 });
    expect(view.stats.triangles).toBe(48);
    expect(view.stats.draws).toBe(0);
    view.restore();
    expect(geometry.drawRange).toEqual({ start: 0, count: Infinity });
    release();
  });

  it('uses the rendered apron only behind its inset face, including after a rebase', () => {
    const indoor = deckInputs();
    const cover = new PlanetCover(indoor);
    const root = new Group();
    const apron = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 1);
    root.add(apron);
    apron.setMatrixAt(0, new Matrix4().makeScale(330, 4, 100).setPosition(0, 0, 620));
    const release = cover.mount(apron);
    const eye = camera();
    for (const shift of [0, 8192]) {
      root.position.set(shift, 21, -shift);
      root.rotation.set(0.35, 0.9, 0.4);
      root.updateMatrixWorld();
      eye.position.set(15, 27, 646).applyMatrix4(root.matrixWorld);
      eye.quaternion.copy(root.quaternion);
      eye.updateMatrixWorld();
      cover.update(eye);
      const bounds = new ViewBounds();
      bounds.begin(eye, cover.uniforms);
      bounds.batch(root.matrixWorld);
      expect(bounds.reject(box(15, -3, 606))).toBe('floor');
      expect(bounds.reject(box(15, 4, 606))).toBeNull();
      // The ray to 563 crosses the top face, then leaves through the
      // side before reaching the mid-plane. A shallower ray clears the edge.
      expect(bounds.reject(box(15, -3, 563))).toBe('floor');
      expect(bounds.reject(box(15, -3, 556))).toBeNull();
      expect(indoor.uDeck.value.x).toBe(0);
    }
    cover.update();
    expect(cover.uniforms.uDeck.value.x).toBe(0);
    indoor.uDeck.value.set(5, 6, -12, 4);
    cover.update(eye);
    expect(cover.uniforms.uDeck.value).toEqual(indoor.uDeck.value);
    indoor.uDeck.value.setScalar(0);
    release();
    cover.update(eye);
    expect(cover.uniforms.uDeck.value.x).toBe(0);
  });

  it('uses the opaque lining on approach without putting the pilot inside', () => {
    const indoor = deckInputs();
    const cover = new PlanetCover(indoor);
    const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
    const deck = new Vector4(70, -48, -98, 98);
    const lining = new Vector4(91, 8, -97, 97);
    const release = cover.mountVault({ mesh, deck, lining });
    const eye = camera();
    mesh.rotation.set(0.35, 0.9, 0.4);
    function sample(x = 10, y = 31, z = 155) {
      mesh.updateMatrixWorld();
      eye.position.set(x, y, z).applyMatrix4(mesh.matrixWorld);
      eye.updateMatrixWorld();
      cover.update(eye);
      return cover.uniforms.uVault.value.x;
    }
    for (const shift of [0, -8192]) {
      mesh.position.set(shift, 21, -shift);
      expect(sample()).toBe(91);
      expect(cover.uniforms.uDeck.value).toEqual(deck);
      expect(cover.uniforms.uCoverFrame.value).toEqual(mesh.matrixWorld.clone().invert());
      expect(indoor.uDeck.value.x).toBe(0);
      expect(sample(-28, 20, -141)).toBe(91);
      expect(sample(0, 0, 0)).toBe(91);
      expect(sample(85, 0)).toBe(0);
      expect(sample(0, -48)).toBe(0);
      expect(sample(0, 0, 500)).toBe(0);
    }
    mesh.material.opacity = 0.99;
    expect(sample()).toBe(0);
    mesh.material.opacity = 1;
    mesh.geometry.setDrawRange(0, 3);
    expect(sample()).toBe(0);
    mesh.geometry.setDrawRange(0, Infinity);
    mesh.scale.x = 2;
    expect(sample()).toBe(0);
    mesh.scale.x = 1;
    expect(sample()).toBe(91);
    cover.update();
    expect(cover.uniforms.uVault.value.x).toBe(0);
    expect(cover.uniforms.uDeck.value.x).toBe(0);
    release();
    expect(sample()).toBe(0);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });

  it('keeps the original depth path for uncertain apron coverage', () => {
    const cover = new PlanetCover(deckInputs());
    const parent = new Group();
    const apron = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 1);
    parent.add(apron);
    apron.setMatrixAt(0, new Matrix4().makeScale(110, 4, 100));
    cover.mount(apron);
    const eye = camera();
    function active(y = 12) {
      eye.position.y = y;
      eye.updateMatrixWorld();
      cover.update(eye);
      return cover.uniforms.uDeck.value.x > 0;
    }
    expect(active()).toBe(true);
    expect(active(1)).toBe(false);
    expect(active(2.05)).toBe(false);
    expect(active(-100)).toBe(false);
    parent.visible = false;
    expect(active()).toBe(false);
    parent.visible = true;
    apron.material.opacity = 0.98;
    expect(active()).toBe(false);
    apron.material.opacity = 1;
    apron.material.transparent = true;
    expect(active()).toBe(false);
    apron.material.transparent = false;
    apron.count = 0;
    expect(active()).toBe(false);
    apron.count = 1;
    apron.layers.set(3);
    expect(active()).toBe(false);
    apron.layers.set(0);
    apron.geometry.setDrawRange(3, 6);
    expect(active()).toBe(false);
  });

  it('requires one solid to cover the entire projection after rotation and rebasing', () => {
    const test = new ViewBounds(),
      eye = camera(),
      cover = deckInputs();
    cover.uDeck.value.set(5, -2, -12, 1);
    cover.uCeiling.value.set(5, 2, -12, 1);
    for (const shift of [0, 1024, -8192]) {
      const frame = new Matrix4().makeRotationY(0.8).setPosition(shift, 72, -shift);
      frame.decompose(eye.position, eye.quaternion, eye.scale);
      eye.updateMatrixWorld();
      cover.uCoverFrame.value.copy(frame).invert();
      test.begin(eye, cover);
      test.batch(frame);
      expect(test.reject(box(0, -4, -10))).toBe('floor');
      expect(test.reject(box(0, 4, -10))).toBe('ceiling');
      expect(test.reject(box(0, 0, -10))).toBeNull();
      expect(test.reject(box(0, -2, -10))).toBeNull();
      expect(test.reject(box(8.9, -4, -10))).toBeNull();
      expect(test.reject(box(0, -4, -24))).toBeNull();
      expect(test.reject(box(13, 0, -10))).toBe('frustum');
      expect(test.reject(box(0, 0, 0, 0.02))).toBeNull();
      expect(test.reject(box(5, 0, -0.1, 0.05))).toBeNull();
    }
  });
  it('keeps the gap between platforms and ignores unregistered doors and windows', () => {
    const t = new ViewBounds(),
      cover = deckInputs();
    cover.uDeck.value.set(7, -20, -20, 20);
    cover.uDisc.value.set(0, -1, -2, 1);
    t.begin(camera(), cover);
    t.batch(new Matrix4());
    expect(t.reject(box(0, -4, -8))).toBe('disc');
    expect(t.reject(box(3.9, -4, -8))).toBeNull();
    expect(t.reject(box(0, 0, -8))).toBeNull();
    cover.uDeck.value.setScalar(0);
    t.begin(camera(), cover);
    expect(t.reject(box(0, -4, -8))).toBeNull();
  });
  it('sweeps the lift and moves shaft IDs with door instances, then restores the caster', () => {
    const view = new ViewCulling(),
      eye = camera();
    const g = new BoxGeometry();
    const shaft = new InstancedBufferAttribute(new Float32Array([11, 22]), 1);
    g.setAttribute('shaftZ', shaft);
    const mesh = new InstancedMesh(g, new MeshBasicMaterial(), 2);
    mesh.frustumCulled = false;
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(19, 0, -7));
    mesh.setMatrixAt(1, new Matrix4().makeTranslation(0, 0, -7));
    const stop = view.mount(mesh, 'doors');
    const original = mesh.instanceMatrix.array;
    view.begin(eye);
    expect(mesh.count).toBe(1);
    expect(shaft.getX(0)).toBe(22);
    expect(view.stats.triangles).toBe(12);
    view.restore();
    expect(mesh.count).toBe(2);
    expect(shaft.getX(0)).toBe(11);
    expect(mesh.instanceMatrix.array).toBe(original);
    mesh.setMatrixAt(1, new Matrix4().makeTranslation(25, 0, -7));
    view.begin(eye);
    expect(mesh.visible).toBe(true);
    view.restore();
    view.begin(eye);
    expect(mesh.visible).toBe(false);
    view.restore();
    expect(mesh.visible).toBe(true);
    expect(mesh.count).toBe(2);
    stop();
    view.begin(eye);
    expect(view.stats.tested).toBe(0);
  });
  it('keeps district IDs, colours and the visible subset in lockstep across a camera turn', () => {
    const view = new ViewCulling(),
      eye = camera(),
      g = new BoxGeometry();
    const mesh = new InstancedMesh(g, new MeshBasicMaterial(), 2);
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, 8));
    mesh.setMatrixAt(1, new Matrix4().makeTranslation(0, 0, -8));
    mesh.setColorAt(0, new Color(1, 0, 0));
    mesh.setColorAt(1, new Color(0, 1, 0));
    const data = new Uint8Array([0, 2, 0, 0, 255, 4, 0, 0]);
    const records = new DataTexture(data, 2, 1);
    view.mount(mesh, 'district', records);
    view.begin(eye);
    expect(mesh.count).toBe(1);
    expect(mesh.instanceColor?.getY(0)).toBe(1);
    expect(records.image.data?.[1]).toBe(4);
    view.restore();
    expect(records.image.data).toBe(data);
    eye.rotateY(Math.PI);
    eye.updateMatrixWorld();
    view.begin(eye);
    expect(mesh.count).toBe(1);
    expect(records.image.data?.[1]).toBe(2);
    view.restore();
    mesh.userData.mask = { enabled: { value: 1 } };
    view.begin(eye);
    expect(mesh.count).toBe(2);
  });
  it('trims contiguous index ranges without splitting draws or changing inspection cuts', () => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute([25, 0, -5, 0, 0, -5, -25, 0, -5], 3));
    g.setIndex(Array.from({ length: 3 * 192 * 3 }, (_, i) => Math.floor(i / 576)));
    const mesh = new Mesh(g, new MeshBasicMaterial());
    const view = new ViewCulling(),
      eye = camera();
    view.mount(mesh, 'gallery');
    view.begin(eye);
    expect(g.drawRange).toEqual({ start: 576, count: 576 });
    expect(view.stats).toMatchObject({ triangles: 384, draws: 0 });
    view.restore();
    expect(g.drawRange).toEqual({ start: 0, count: Infinity });
    g.setDrawRange(6, 234);
    view.begin(eye);
    view.restore();
    expect(g.drawRange).toEqual({ start: 6, count: 234 });
    g.setDrawRange(0, Infinity);
    mesh.material.opacity = 0.8;
    view.begin(eye);
    expect(view.stats.tested).toBe(0);
  });
});

it('keeps the original index for shadows and restores it after packing separated islands', () => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, -6, 25, 0, -6, 1, 1, -7], 3));
  g.setIndex(Array.from({ length: 576 * 6 }, (_, i) => (i < 576 ? 0 : i < 576 * 5 ? 1 : 2)));
  const mesh = new Mesh(g, new MeshBasicMaterial());
  const v = new ViewCulling(),
    eye = camera(),
    original = g.index?.array;
  v.mount(mesh, 'wall');
  for (let i = 0; i < 2; i++) {
    v.begin(eye);
    expect(g.drawRange).toEqual({ start: 0, count: 1152 });
    expect(g.index?.getX(575)).toBe(0);
    expect(g.index?.getX(576)).toBe(2);
    v.restore();
    expect(g.index?.array).toBe(original);
    expect(g.index?.getX(576)).toBe(1);
  }
});
it('preserves the planet bit and requires both synchronized water passes for occlusion', () => {
  const reads = (ref: number, test: typeof behindPlanet | typeof coveredWater) =>
    (ref & test.stencilFuncMask) === (test.stencilRef & test.stencilFuncMask);
  expect(reads(0, coveredWater)).toBe(false);
  expect(reads(planetSurfaceStencil.stencilRef, coveredWater)).toBe(false);
  expect(reads(waterCoverage.stencilRef, coveredWater)).toBe(true);
  expect(reads(waterCoverage.stencilRef, behindPlanet)).toBe(true);
  expect(reads(planetSurfaceStencil.stencilRef, behindPlanet)).toBe(true);
  const surface = new Mesh(new BoxGeometry(), new MeshBasicMaterial(coveredWater));
  const mask = new Mesh(surface.geometry, new MeshBasicMaterial(waterCoverage));
  surface.position.z = mask.position.z = -1200;
  surface.updateMatrixWorld();
  mask.updateMatrixWorld();
  const eye = camera(),
    target = new Sphere(new Vector3(0, 0, -2200), 100);
  expect(oceanOcclusion(surface, 1000)(eye, target)).toBe(false);
  const hidden = oceanOcclusion(surface, 1000, mask);
  expect(hidden(eye, target)).toBe(true);
  mask.visible = false;
  expect(hidden(eye, target)).toBe(false);
  mask.visible = true;
  mask.position.z++;
  mask.updateMatrixWorld();
  expect(hidden(eye, target)).toBe(false);
});

it('requires a resident uncut ocean and keeps horizon-crossing targets', () => {
  const mesh = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  mesh.position.z = -1200;
  mesh.updateMatrixWorld();
  const eye = camera(),
    target = new Sphere(new Vector3(0, 0, -2200), 100);
  const hidden = oceanOcclusion(mesh, 1000);
  expect(hidden(eye, target)).toBe(true);
  expect(hidden(eye, new Sphere(new Vector3(0, 0, -200), 100))).toBe(false);
  expect(hidden(eye, new Sphere(new Vector3(0, 0, -1200), 1050))).toBe(false);
  mesh.material.transparent = true;
  expect(hidden(eye, target)).toBe(false);
  mesh.material.transparent = false;
  mesh.geometry.setDrawRange(3, 6);
  expect(hidden(eye, target)).toBe(false);
  mesh.geometry.setDrawRange(0, Infinity);
  mesh.visible = false;
  expect(hidden(eye, target)).toBe(false);
});

it('reuses unchanged placements, repacks power changes and invalidates on other views', () => {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2);
  mesh.setMatrixAt(0, new Matrix4().makeTranslation(15, 0, -6));
  mesh.setMatrixAt(1, new Matrix4().makeTranslation(0, 0, -6));
  const spans = new InstancedBufferAttribute(new Uint8Array([0, 1]), 1);
  mesh.geometry.setAttribute('spansWater', spans);
  const src = new Uint8Array([0, 1, 0, 0, 128, 3, 0, 0]),
    records = new DataTexture(src, 2, 1);
  const v = new ViewCulling(),
    eye = camera();
  const stop = v.mount(mesh, 'pier', records);
  v.begin(eye);
  const version = mesh.instanceMatrix.version,
    first = records.version;
  expect(spans.getX(0)).toBe(1);
  v.restore();
  expect(spans.getX(0)).toBe(0);
  v.begin(eye);
  expect(records.version).toBe(first);
  expect(mesh.instanceMatrix.version).toBe(version);
  v.restore();
  src[4] = 32;
  records.needsUpdate = true;
  v.begin(eye);
  expect(records.image.data?.[0]).toBe(32);
  expect(mesh.instanceMatrix.version).toBe(version);
  v.restore();
  v.invalidate();
  expect(mesh.instanceMatrix.version).toBeGreaterThan(version);
  expect(mesh.count).toBe(2);
  expect(records.image.data).toBe(src);
  v.begin(eye);
  v.restore();
  stop();
  expect(mesh.instanceMatrix.version).toBeGreaterThan(version + 1);
});

it('leaves a direct depth caster index untouched even for disconnected visible spans', () => {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, -6, 25, 0, -6, 1, 1, -7], 3));
  g.setIndex(Array.from({ length: 576 * 6 }, (_, i) => (i < 576 ? 0 : i < 576 * 5 ? 1 : 2)));
  const mesh = new Mesh(g, new MeshBasicMaterial());
  mesh.userData.starCaster = 1;
  const v = new ViewCulling(),
    eye = camera(),
    original = g.index?.array;
  v.mount(mesh, 'wall');
  v.begin(eye);
  expect(g.index?.array).toBe(original);
  expect(g.drawRange.count).toBe(Infinity);
  v.restore();
});

it('keeps shadow admission independent of terrain merges and actual water prepasses', () => {
  const view = new ViewCulling();
  view.mergedTerrainDraws = 13;
  view.coverageDraws = 1;
  expect(view.shadowSceneDraws(148)).toBe(160);
  view.prepareTerrain(new PerspectiveCamera());
  expect(view.shadowSceneDraws(148)).toBe(148);
});

it('keeps sky visibility independent of land, water and guidance stencil bits', () => {
  const bit = skyCoverage.stencilWriteMask;
  expect(skyCoverage.colorWrite).toBe(false);
  expect(skyCoverage.depthWrite).toBe(false);
  expect(coveredSky.stencilWriteMask).toBe(0);
  expect(coveredSky.depthWrite).toBe(false);
  expect(coveredSky.depthTest).toBe(false);
  for (const original of [0, planetSurfaceStencil.stencilRef, waterCoverage.stencilRef]) {
    const written = (original & ~bit) | (skyCoverage.stencilRef & bit);
    expect(original & coveredSky.stencilFuncMask).not.toBe(coveredSky.stencilRef);
    expect(written & coveredSky.stencilFuncMask).toBe(coveredSky.stencilRef);
    for (const mask of [behindPlanet.stencilFuncMask, coveredWater.stencilFuncMask])
      expect(written & mask).toBe(original & mask);
  }
});

it('encloses the analytical water surface at every proxy face including the poles', () => {
  const sphere = new SphereGeometry(oceanEnvelope, oceanSegments.width, oceanSegments.height);
  const position = sphere.getAttribute('position');
  const indices = sphere.index;
  if (!indices) throw Error('expected indexed sphere');
  const face = new Triangle();
  const normal = new Vector3();
  let min = Infinity;
  for (let i = 0; i < indices.count; i += 3) {
    face.a.fromBufferAttribute(position, indices.getX(i));
    face.b.fromBufferAttribute(position, indices.getX(i + 1));
    face.c.fromBufferAttribute(position, indices.getX(i + 2));
    min = Math.min(min, face.getNormal(normal).dot(face.a));
  }
  expect(min).toBeGreaterThan(1.0001);
  expect(indices.count / 3).toBeLessThan(800);
  sphere.dispose();
});
