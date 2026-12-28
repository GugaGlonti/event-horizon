// Fixed receivers separate illumination from material, weather and camera changes.
// This detached WebGL scene uses the same hull shader and uniforms as flight.
import {
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import { FixtureBank } from '../src/engine/rendering/fixtureLighting';
import { createFlightLighting, shadeFlightHull } from '../src/engine/rendering/flightLighting';
import { SystemRuntime } from '../src/engine/world/SystemRuntime';
import { SYSTEMS } from '../src/engine/world/systems';
import { sampleHemisphere } from '../src/features/planets/rendering/indirectLighting';
import { createAnchorLighting } from '../src/features/planets/rendering/stellarLighting';

export function runIndirectProbe() {
  const system = SYSTEMS.find((s) => s.id === 'solara');
  const world = new SystemRuntime(system);
  const pelagos = system.bodies.find((b) => b.id === 'pelagos');
  const lyra = system.bodies.find((b) => b.id === 'lyra');
  const renderer = new WebGLRenderer({ logarithmicDepthBuffer: true });
  renderer.setSize(129, 129);
  const scene = new Scene(),
    camera = new PerspectiveCamera(35, 1, 0.1, 2e7);
  const light = createFlightLighting();
  const material = new MeshStandardMaterial({ color: '#dddddd', roughness: 0.7, metalness: 0.18 });
  material.onBeforeCompile = (shader) => shadeFlightHull(shader, light);
  const panel = new Mesh(new PlaneGeometry(4, 4), material);
  scene.add(panel, new DirectionalLight());
  const up = new Vector3(0, 1, 0),
    front = new Vector3(0, 0, 1);
  const gl = renderer.getContext(),
    pixel = new Uint8Array(4);
  function sample(x, z, view = 2, normal = up, offset = 0) {
    panel.position.set(x, 0, z);
    panel.quaternion.setFromUnitVectors(front, normal);
    camera.position.copy(panel.position).addScaledVector(normal, 4);
    camera.position.z += offset;
    camera.up.set(0, 0, 1);
    camera.lookAt(panel.position);
    light.uLightView.value = view;
    for (let i = 0; i < 2; i++) light.fixtures.update(camera.position, 2, 0.1, world);
    renderer.render(scene, camera);
    gl.readPixels(64, 64, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return [...pixel.slice(0, 3)];
  }
  const bank = new FixtureBank('service');
  bank.enclosure = { bounds: new Vector4(45, 0, -18, 12), top: 8, aperture: 0 };
  bank.rooms = { centers: new Vector4(0, 20, 0, 0), size: new Vector4(0, 7, 11, 1.6) };
  bank.add({
    id: 'ceiling',
    at: [0, 3, -2],
    aim: [0, -1, 0],
    range: 9,
    output: 0.5,
    paint: '#ffcf88',
  });
  try {
    // Measured on the sunward side, with the direct term removed to model local shade.
    const orbit = createAnchorLighting(world, pelagos.id);
    const center = world.positions.get(pelagos.id);
    const at = center
      .clone()
      .addScaledVector(
        world.positions.get('solara-star').clone().sub(center).normalize(),
        pelagos.radius * 1.35,
      );
    orbit.update(world, at, null, 0, 1);
    light.uReflector.value.copy(orbit.light.uReflector.value);
    light.uReflectorTint.value.copy(orbit.light.uReflectorTint.value);
    light.uFillUp.value.copy(orbit.light.uFillUp.value);
    const normal = new Vector3().copy(light.uReflector.value).normalize();
    const toward = sample(0, 0, 2, normal);
    const away = sample(0, 0, 2, normal.negate());
    light.uReflector.value.setScalar(0);
    light.uStarIntensity.value = 2.1;
    light.uStarDirection.value.copy(up);
    sampleHemisphere(light, lyra, up, 0, 0, 0, 0);
    const vacuum = sample(0, 0);
    sampleHemisphere(light, pelagos, up, 0, 1, 0, 0);
    const air = sample(0, 0);
    const release = light.fixtures.mount(bank, new Group());
    function shutter(height) {
      bank.rooms.centers.w = height;
      return {
        inside: sample(0, -1),
        outside: sample(0, 1),
        neighbor: sample(20, -1),
        exterior: sample(49, 2),
        lamp: sample(0, -1, 3),
        direct: sample(0, -1, 1),
        reverse: sample(0, -1, 2, up, -1),
        corner: sample(6.7, -10.7),
      };
    }
    const closed = shutter(0),
      part = shutter(1.85),
      open = shutter(3.7);
    release();
    const restored = sample(0, -1);
    return {
      toward,
      away,
      air,
      vacuum,
      closed,
      part,
      open,
      restored,
      programs: renderer.info.programs.length,
    };
  } finally {
    panel.geometry.dispose();
    material.dispose();
    renderer.dispose();
  }
}
