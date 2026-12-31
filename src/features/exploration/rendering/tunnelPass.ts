import {
  AdditiveBlending,
  BackSide,
  type Camera,
  InstancedMesh,
  MathUtils,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { FramePacing } from '@/engine/rendering/framePacing';
import type { FlightSession } from '@/features/flight/FlightSession';
import { hyperspaceLaneProgress } from '../hyperspaceLane';
import type { TunnelLightSample } from '../hyperspaceLighting';
import {
  createTunnelCourseSample,
  sampleTunnelCourse,
  sampleTunnelMotion,
} from '../hyperspaceTunnelMotion';
import { tunnelNoise } from './tunnelNoise';
import { veilFragment, veilVertex, wallFragment, wallVertex } from './tunnelShaders';

// One filtered, depthless target. The ship, HUD and depth boundary stay at native resolution.
export function tunnelScale(width: number, height: number, quality: number) {
  const scale = quality < 0.85 ? 0.375 : quality > 1 ? 0.625 : 0.5;
  return Math.min(scale, 1800 / Math.max(1, width), 1080 / Math.max(1, height));
}

export function createTunnelPass() {
  const target = new WebGLRenderTarget(1, 1, { depthBuffer: false, generateMipmaps: false });
  const scene = new Scene();
  if (import.meta.env.DEV) scene.userData.profilePass = 'tunnel';
  const camera = new OrthographicCamera();
  const flow = tunnelNoise();
  const forward = new Vector3();
  const motion = { flowTime: 0, spinCos: 1, spinSin: 0 };
  const course = createTunnelCourseSample();
  const projection = {
    uLens: { value: new Vector2() },
    uDrift: { value: new Vector2() },
    uBend: { value: new Vector2() },
  };
  const wall = {
    ...projection,
    uNoise: { value: flow },
    uFlowTime: { value: 0 },
    uSpin: { value: new Vector2() },
    uLightDirection: { value: new Vector2() },
    uPulse: { value: new Vector2() },
    uFlare: { value: 0 },
    uHue: { value: 0 },
  };
  const streaks = { ...projection, uStreakTime: { value: 0 } };
  const tube = new Mesh(
    new PlaneGeometry(1, 1, 160, 64),
    new ShaderMaterial({
      uniforms: wall,
      vertexShader: wallVertex,
      fragmentShader: wallFragment,
      side: BackSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const veils = new InstancedMesh(
    new PlaneGeometry(1, 1, 1, 8),
    new ShaderMaterial({
      uniforms: streaks,
      vertexShader: veilVertex,
      fragmentShader: veilFragment,
      side: BackSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      transparent: true,
      blending: AdditiveBlending,
    }),
    14,
  );
  tube.frustumCulled = veils.frustumCulled = false;
  scene.add(tube, veils);
  let prepared = 0;
  return {
    texture: target.texture,
    prepare(gl: WebGLRenderer, pacing: FramePacing, reduced: boolean) {
      const count = reduced ? 1 : 2;
      if (prepared >= count) return true;
      const mesh = prepared === 0 ? tube : veils;
      if (
        pacing.prepare(gl, scene, camera, mesh, () => {
          const previous = gl.getRenderTarget();
          try {
            gl.setRenderTarget(target);
            return gl.compile(mesh, camera, scene);
          } finally {
            gl.setRenderTarget(previous);
          }
        })
      )
        prepared++;
      return prepared >= count;
    },
    render(
      gl: WebGLRenderer,
      view: Camera,
      session: FlightSession,
      lamps: TunnelLightSample,
      time: number,
      reduced: boolean,
      quality: number,
      flare: number,
      cinematic: boolean,
    ) {
      const { width, height } = gl.domElement;
      const scale = tunnelScale(width, height, quality);
      target.setSize(
        Math.max(1, Math.floor(width * scale)),
        Math.max(1, Math.floor(height * scale)),
      );
      const jump = session.exploration.jump;
      const progress = hyperspaceLaneProgress(jump.distanceTraveled, jump.distance);
      forward
        .set(0, 0, -1)
        .applyQuaternion(session.orientation)
        .transformDirection(view.matrixWorldInverse);
      // In the frontal shot the wake and the walls recede toward the lane behind us.
      const aft = cinematic && forward.z > 0;
      const travelTime = aft ? -time : time;
      sampleTunnelCourse(session.journey.chartRoute, progress, reduced, course, aft);
      sampleTunnelMotion(travelTime, reduced, motion);
      projection.uBend.value.set(course.throat, course.wall);
      const { x, y } = session.journey.ride;
      projection.uDrift.value.set(
        reduced ? 0 : x * (aft ? -0.014 : 0.014),
        reduced ? 0 : y * 0.022,
      );
      projection.uLens.value.set(
        1 / view.projectionMatrix.elements[0],
        1 / view.projectionMatrix.elements[5],
      );
      if (aft) forward.negate();
      if (!reduced) {
        const follow = MathUtils.smoothstep(-forward.z, 0.72, 0.94);
        projection.uDrift.value.x -= (follow * forward.x) / projection.uLens.value.x;
        projection.uDrift.value.y -= (follow * forward.y) / projection.uLens.value.y;
      }
      wall.uSpin.value.set(motion.spinCos, motion.spinSin);
      wall.uFlowTime.value = motion.flowTime;
      wall.uLightDirection.value.set(lamps.x, lamps.y).normalize();
      wall.uPulse.value.set(lamps.pulse, lamps.fill);
      wall.uFlare.value = flare;
      wall.uHue.value = (jump.variation % 257) / 256;
      streaks.uStreakTime.value = travelTime;
      veils.visible = !reduced;
      const previous = gl.getRenderTarget();
      try {
        gl.setRenderTarget(target);
        gl.render(scene, camera);
      } finally {
        gl.setRenderTarget(previous);
      }
    },
    dispose() {
      target.dispose();
      flow.dispose();
      veils.dispose();
      for (const mesh of [tube, veils]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
