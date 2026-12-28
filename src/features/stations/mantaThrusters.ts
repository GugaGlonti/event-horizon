import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  Vector3,
} from 'three';
import type { OrbitalVessel } from '@/engine/stations/orbitalTraffic';
import { mantaLivery } from './mantaLivery';
import { shuttleFinish } from './mantaPaint';
import { shuttleSpec } from './mantaShuttles';
import { PortBatch } from './terminalGeometry';

const steel = '#9ba6a9',
  dark = '#222835',
  brass = '#d49851';
function landingFoot() {
  const m = new PortBatch();
  m.drum(dark, 0, 0, -1.16, 0.22, 0.35, 0.51);
  m.drum(brass, 0, 0, -1.25, -1.12, 0.39);
  m.drum(steel, 0, 0, -2.14, -1.21, 0.231);
  for (const d of [-1, 1]) {
    m.beam(steel, [0, -0.18, d * 1.03], [0, -1.96, d * 0.27], 0.2);
    m.beam(dark, [0, -1.18, d * 0.607], [0, -1.96, d * 0.27], 0.29);
  }
  m.drum(dark, 0, 0, -2.28, -1.91, 0.73, 0.39, 8);
  m.drum(brass, 0, 0, -2.39, -2.28, 0.88, 0.73, 8);
  m.drum(dark, 0, 0, -2.6, -2.39, 0.9, 0.88, 8);
  return m.build(true);
}

// Plumes have a short white throat and a cool, transparent outer cone.
// Built-in material retains logarithmic depth and the game's camera policy.
function jets() {
  const mesh = new CylinderGeometry(0.08, 1, 1, 16, 1, true);
  mesh.translate(0, 0.5, 0);
  const material = new MeshBasicMaterial({
    transparent: true,
    blending: AdditiveBlending,
    side: DoubleSide,
    forceSinglePass: true,
    depthWrite: false,
    toneMapped: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float axial;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n axial=position.y;',
      );
    shader.fragmentShader =
      'varying float axial;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      outgoingLight=mix(vec3(.64,.99,1.),vec3(.025,.35,.98),smoothstep(.0,.48,axial));
      diffuseColor.a*=.8*pow(1.-axial,2.);
      #include <opaque_fragment>`,
      );
  };
  return { mesh, material };
}

function ramp(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

export function approachSystems(v: OrbitalVessel, out = { gear: 0, lift: 0, brake: 0, yaw: 0 }) {
  const approach = v.phase === 'docking',
    leaving = v.phase === 'reverse';
  const u = v.progress;
  const gear = approach
    ? ramp((u - 0.035) / 0.42)
    : leaving
      ? 1 - ramp((u - 0.19) / 0.29)
      : v.phase === 'turnaround' || v.phase === 'undock'
        ? 1
        : 0;
  const lift = approach
    ? ramp(u * 4) * ramp((1 - u) * 7)
    : leaving
      ? ramp(u * 15) * ramp((0.59 - u) * 4)
      : 0;

  out.gear = gear;
  out.lift = lift;
  // Forward braking ports also initiate the tail-first exit. Opposing
  // lateral pairs fire to start and arrest yaw, coasting through mid-turn.
  out.brake = approach
    ? 0.64 * ramp((0.69 - u) * 2)
    : leaving
      ? ramp((u - 0.17) * 5) * ramp((0.73 - u) * 4)
      : v.phase === 'alignment'
        ? 0.64
        : 0;
  out.yaw =
    v.phase === 'pivot' ? -Math.sign(v.position[0] * v.position[2]) * Math.sin(2 * Math.PI * u) : 0;
  return out;
}

export function shuttleSystems() {
  const livery = mantaLivery(),
    strut = landingFoot(),
    jet = jets();
  const express = shuttleSpec(false),
    shuttle = shuttleSpec(true);
  const cores = [1, 0.59],
    directions = [-1, 1];
  const matrix = new Matrix4(),
    scale = new Vector3();
  return {
    create(paint: MeshStandardMaterial) {
      const hangarLight = { value: 0 };
      paint.onBeforeCompile = shuttleFinish(hangarLight);
      const group = new Group(),
        state = { gear: 0, lift: 0, brake: 0, yaw: 0 };
      const logo = new Mesh(livery.liner, livery.material);
      const feet = new InstancedMesh(strut, paint, 4);
      const exhaust = new InstancedMesh(jet.mesh, jet.material, 16);
      feet.frustumCulled = exhaust.frustumCulled = false;
      group.add(logo, feet, exhaust);
      return {
        group,
        update(v: OrbitalVessel) {
          const { width, length, beam, drive, radius } = v.type === 'commuter' ? shuttle : express;
          hangarLight.value = ramp((155 - Math.abs(v.position[2])) / 52);
          logo.geometry = v.type === 'commuter' ? livery.commuter : livery.liner;
          logo.visible = paint.opacity > 0.6;
          const { gear, lift, brake, yaw } = approachSystems(v, state);
          group.scale.set(1 / width, 1 / 12, 1 / length);
          feet.visible = gear > 0.001;
          if (feet.visible) {
            let i = 0;
            for (const d of directions)
              for (const s of directions) {
                matrix.makeTranslation(s * width * 0.205, -1.1 - 2.3 * gear, d * length * 0.189);
                feet.setMatrixAt(i++, matrix);
              }
            feet.instanceMatrix.needsUpdate = true;
          }
          let count = 0;
          for (const core of cores) {
            if (v.thrust > 0.001)
              for (const x of drive) {
                const r = radius * 0.86 * core;
                matrix
                  .makeRotationX(Math.PI / 2)
                  .scale(scale.set(r, 22 * v.thrust * core, r))
                  .setPosition(x, 0, length * 0.5 - 0.31);
                exhaust.setMatrixAt(count++, matrix);
              }
            for (const d of directions) {
              if (lift > 0.001)
                for (const s of directions) {
                  const r = 0.55 * core;
                  const plume = Math.min(1.48 + v.position[1], lift * 6.2 * core);
                  matrix
                    .makeRotationX(Math.PI)
                    .scale(scale.set(r, plume, r))
                    .setPosition(s * 1.52, -4.51, d * length * 0.235);
                  exhaust.setMatrixAt(count++, matrix);
                }
              if (brake > 0.001)
                for (const s of directions) {
                  const r = 0.265 * core;
                  matrix
                    .makeRotationX(-Math.PI / 2)
                    .scale(scale.set(r, brake * 4.8 * core, r))
                    .setPosition(d * beam * 0.405 + s * 0.43, -1.03, -length * 0.5 + 0.06);
                  exhaust.setMatrixAt(count++, matrix);
                }
              if (Math.abs(yaw) > 0.001)
                for (const s of directions) {
                  const sign = -Math.sign(yaw) * d,
                    r = 0.25 * core;
                  matrix
                    .makeRotationZ((-sign * Math.PI) / 2)
                    .scale(scale.set(r, Math.abs(yaw) * 5.5 * core, r))
                    .setPosition(sign * (beam + 0.95), s * 0.61, d * length * 0.307);
                  exhaust.setMatrixAt(count++, matrix);
                }
            }
          }
          exhaust.count = count;
          exhaust.visible = count > 0 && paint.opacity > 0.1 && !v.held;
          exhaust.instanceMatrix.needsUpdate = true;
          return v.held ? 0 : lift;
        },
        dispose() {
          feet.dispose();
          exhaust.dispose();
        },
      };
    },
    dispose() {
      livery.dispose();
      strut.dispose();
      jet.mesh.dispose();
      jet.material.dispose();
    },
  };
}
