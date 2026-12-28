// Fixed geometry isolates the aperture calculation from the walking camera and sky.
import {
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector4,
  WebGLRenderer,
} from 'three';
import { FixtureBank, FixtureField } from '../src/engine/rendering/fixtureLighting';
import { createSurfaceLight, lightSurface } from '../src/engine/rendering/surfaceLighting';

export function runFixtureProbe() {
  const gl = new WebGLRenderer({ logarithmicDepthBuffer: true });
  gl.setSize(129, 129);
  const scene = new Scene(),
    camera = new PerspectiveCamera(35, 1, 0.1, 2e7);
  const light = createSurfaceLight();
  light.uLightView.value = 3;
  const field = new FixtureField(light);
  const bank = new FixtureBank('clinic');
  bank.rooms = { centers: new Vector4(0, 20, 0, 0), size: new Vector4(0, 7, 11, 1.6) };
  bank.add({
    id: 'ceiling',
    at: [0, 3, -2],
    aim: [0, -1, 0],
    range: 10,
    output: 2,
    paint: '#ffcf88',
  });
  const release = field.mount(bank, new Group());
  const material = new MeshStandardMaterial();
  material.onBeforeCompile = (shader) => lightSurface(shader, light);
  const deck = new Mesh(new PlaneGeometry(30, 30), material);
  deck.rotation.x = -Math.PI / 2;
  scene.add(new DirectionalLight(), deck);
  const ctx = gl.getContext(),
    pixel = new Uint8Array(4);
  function sample(x, z, opening, power = 1) {
    camera.position.set(x, 4, z + 1);
    camera.lookAt(x, 0, z);
    bank.rooms.centers.w = opening;
    bank.supply = power;
    for (let i = 0; i < 2; i++) field.update(camera.position, 2, 0.1, scene);
    gl.render(scene, camera);
    ctx.readPixels(64, 64, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, pixel);
    return pixel[0];
  }
  try {
    return {
      off: sample(0, 2, 0, 0),
      closed: sample(0, 2, 0),
      near: sample(0, -2, 0),
      lowered: sample(0, 2, 1),
      open: sample(0, 2, 3.7),
      wall: sample(5, 2, 3.7),
      cut: sample(0, -2, 3.7, 0),
      restored: sample(0, -2, 3.7),
      programs: gl.info.programs.length,
    };
  } finally {
    release();
    deck.geometry.dispose();
    material.dispose();
    gl.dispose();
  }
}
