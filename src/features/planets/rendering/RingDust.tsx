import { useFrame } from '@react-three/fiber';
import { type RefObject, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  type Color,
  type Group,
  type Points,
  Quaternion,
  ShaderMaterial,
  Vector2,
  Vector3,
} from 'three';
import { seededRandom } from '@/engine/planetary/seededRandom';
import { advanceBlend, smoothLod } from '@/engine/rendering/renderLod';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { ringProfile } from './ringMaterial';

const FIELD_RADIUS = 870;

export function RingDust({
  body,
  group,
  color,
  density,
}: {
  body: CelestialDefinition;
  group: RefObject<Group | null>;
  color: Color;
  density: number;
}) {
  const mesh = useRef<Points>(null);
  const weight = useRef(0);
  const inverse = useMemo(
    () =>
      new Quaternion()
        .setFromAxisAngle(new Vector3(0, 0, 1), body.rotation.tilt)
        .multiply(
          new Quaternion().setFromAxisAngle(
            new Vector3(1, 0, 0),
            -Math.PI / 2 + (body.rings?.tilt ?? 0),
          ),
        )
        .invert(),
    [body],
  );
  const positions = useMemo(() => {
    const random = seededRandom(Math.floor(body.surface.seed * 1009));
    return new BufferAttribute(
      Float32Array.from({ length: 512 * 3 }, () => random()),
      3,
    );
  }, [body]);
  const uniforms = useMemo(
    () => ({
      uEye: { value: new Vector3() },
      uBand: { value: new Vector2(body.rings?.inner ?? 0, body.rings?.outer ?? 0) },
      uRadius: { value: body.radius },
      uWeight: { value: 0 },
      uColor: { value: color },
    }),
    [body, color],
  );
  useFrame(({ camera }, dt) => {
    if (!mesh.current || !group.current || !body.rings) return;
    const eye = uniforms.uEye.value
      .copy(camera.position)
      .sub(group.current.position)
      .applyQuaternion(inverse);
    const radial = Math.hypot(eye.x, eye.y);
    const outside = Math.max(
      0,
      body.rings.inner * body.radius - radial,
      radial - body.rings.outer * body.radius,
    );
    weight.current = advanceBlend(weight.current, density, dt, 0.7);
    const amount =
      weight.current * (1 - smoothLod(380, FIELD_RADIUS, Math.max(Math.abs(eye.z), outside)));
    const u = mesh.current.material;
    if (u instanceof ShaderMaterial && u.uniforms.uWeight) u.uniforms.uWeight.value = amount;
    mesh.current.visible = group.current.visible && amount > 0;
  });
  return (
    <points ref={mesh} frustumCulled={false} renderOrder={3} visible={false}>
      <bufferGeometry>
        <primitive object={positions} attach="attributes-position" />
      </bufferGeometry>
      <shaderMaterial
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={
          /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          uniform vec3 uEye;
          uniform float uRadius,uWeight;
          varying float vRadius,vOpacity;
          void main(){
            vec2 p = mod(position.xy*1740.-uEye.xy+870.,1740.)-870.;
            float height=(position.z-.5)*95.;
            vec2 absolute=p+uEye.xy;
            vRadius=length(absolute)/uRadius;
            float range=length(vec3(p,height-uEye.z));
            vOpacity=smoothstep(position.z-.12,position.z+.08,uWeight)*(1.-smoothstep(330.,860.,range))*smoothstep(18.,65.,range);
            vec4 view=modelViewMatrix*vec4(vec3(absolute,height)/uRadius,1.);
            gl_Position=projectionMatrix*view;
            gl_PointSize=clamp((80.+position.z*120.)/max(2.,-view.z),1.,4.);
            #include <logdepthbuf_vertex>
          }
        `
        }
        fragmentShader={
          /* glsl */ `
          #include <logdepthbuf_pars_fragment>
          uniform vec2 uBand;
          uniform vec3 uColor;
          varying float vRadius,vOpacity;
          ${ringProfile}
          void main(){
            #include <logdepthbuf_fragment>
            float shape=1.-smoothstep(.2,.48,length(gl_PointCoord-.5));
            float alpha=shape*vOpacity*ringDensity(vRadius,uBand.x,uBand.y,.0015)*.65;
            gl_FragColor=vec4(uColor*.58,alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
        }
      />
    </points>
  );
}
