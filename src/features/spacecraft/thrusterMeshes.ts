import {
  AdditiveBlending,
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAX_RCS_PORTS } from './rcs';
import type { ThrusterProfile } from './thrusterProfiles';
import { jetFragment, jetVertex } from './thrusterShader';
import type { ThrusterValves } from './thrusterValves';

function nozzle({ facets, finish }: ThrusterProfile) {
  const pieces: BufferGeometry[] = [];
  function add(part: BufferGeometry, hex: number) {
    const geo = part.index ? part.toNonIndexed() : part;
    const color = new Color(hex);
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(colors, 3 * i);
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
    pieces.push(geo);
  }
  function band(r: number, outer: number, z: number, end: number, sides: number, color: number) {
    add(
      new CylinderGeometry(outer, r, end - z, sides, 1, true)
        .rotateX(Math.PI / 2)
        .translate(0, 0, (z + end) / 2),
      color,
    );
  }
  band(0.126, 0.116, -0.116, 0.022, facets, 0x25313c);
  band(0.116, 0.095, 0.022, 0.038, facets, finish);
  add(new RingGeometry(0.065, 0.095, facets).translate(0, 0, 0.038), 0x6a7072);
  band(0.082, 0.074, 0.038, 0.065, 20, 0xc0c1b6);
  add(new RingGeometry(0.064, 0.074, 20).translate(0, 0, 0.065), 0x495667);
  band(0.041, 0.064, 0.034, 0.065, 20, 0x482d23);
  add(new CircleGeometry(0.041, 20).translate(0, 0, 0.034), 0x05070a);
  for (let i = 0; i < facets; i++) {
    const a = (2 * Math.PI * i) / facets;
    add(
      new CircleGeometry(0.004, 6).translate(0.087 * Math.cos(a), 0.087 * Math.sin(a), 0.039),
      0xaeb8bb,
    );
  }
  return mergeGeometries(pieces);
}

/** Two draws per nearby hull at full burn, one at rest. No individual lights or particles. */
export function createThrusterMeshes(bank: ThrusterValves) {
  const { ports, profile, valves } = bank;
  const group = new Group();
  const glow = new Float32Array(MAX_RCS_PORTS * 2);
  const metal = new MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.61,
    roughness: 0.36,
    side: DoubleSide,
  });
  metal.onBeforeCompile = (shader) => {
    shader.uniforms.uThroat = { value: glow };
    shader.vertexShader =
      `uniform vec2 uThroat[${MAX_RCS_PORTS}]; varying vec2 vHeat;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vHeat=uThroat[gl_InstanceID]*(1.-smoothstep(.041,.07,length(position.xy)));`,
      );
    shader.fragmentShader =
      'varying vec2 vHeat;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    outgoingLight += vec3(.42,.095,.023)*vHeat.y+vec3(1.,2.,3.)*vHeat.x;
    #include <opaque_fragment>`,
      );
  };
  const collars = new InstancedMesh(nozzle(profile), metal, ports.length);
  const state = new Float32Array(MAX_RCS_PORTS * 4);
  const balance = new Vector2();
  const plume = new ShaderMaterial({
    uniforms: {
      uState: { value: state },
      uStyle: { value: new Vector3(profile.length / profile.scale, profile.spread, profile.flash) },
      uBalance: { value: balance },
    },
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    vertexShader: jetVertex,
    fragmentShader: jetFragment,
  });
  const gas = new InstancedMesh(
    new BoxGeometry(1.38, 1.38, 3.269).translate(0, 0, 1.6755),
    plume,
    ports.length,
  );
  gas.instanceMatrix.setUsage(DynamicDrawUsage);
  gas.renderOrder = 30;
  gas.visible = false;
  group.add(collars, gas);
  const axis = new Vector3(0, 0, 1);
  const relative = new Quaternion();
  const matrix = new Matrix4();
  const scale = new Vector3().setScalar(profile.scale);
  const mounts = ports.map(({ position, exhaust }, i) => {
    const mount = new Matrix4().compose(
      position,
      relative.setFromUnitVectors(axis, exhaust),
      scale,
    );
    collars.setMatrixAt(i, mount);
    gas.setMatrixAt(i, mount);
    return mount;
  });
  return {
    group,
    update(rotation: Quaternion, distance: number) {
      collars.visible = distance < 48;
      gas.visible = bank.emitting && distance < 100;
      if (!collars.visible && !gas.visible) return;
      balance.set(bank.lengthScale, bank.intensity * Math.min(1, (100 - distance) / 52));
      for (let i = 0; i < valves.length; i++) {
        const valve = valves[i],
          mount = mounts[i];
        if (!valve || !mount) continue;
        glow[2 * i] = valve.pressure;
        glow[2 * i + 1] = valve.heat;
        if (!gas.visible) continue;
        state[4 * i] = valve.age;
        state[4 * i + 1] = valve.off;
        state[4 * i + 2] = valve.pressure * valve.strength;
        state[4 * i + 3] = valve.gas * valve.strength;
        if (!valve.gas) continue;
        if (valve.open) gas.setMatrixAt(i, mount);
        else {
          // Hold the cutoff direction in world space while the hull keeps turning.
          relative.copy(rotation).invert().multiply(valve.release);
          matrix.makeRotationFromQuaternion(relative).multiply(mount);
          gas.setMatrixAt(i, matrix);
        }
      }
      if (gas.visible) gas.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const mesh of [collars, gas]) {
        mesh.dispose();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
