import { useThree } from '@react-three/fiber';
import { useContext, useLayoutEffect, useMemo } from 'react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { InspectionKey, rememberCamera } from '@/features/assets/inspectionCamera';
import { halfTurn } from './fabrication';

export function useOrbit(target: [number, number, number]) {
  const { camera, gl, invalidate, size } = useThree();
  const key = useContext(InspectionKey);
  useLayoutEffect(() => {
    if (!size.width || !size.height) return;
    const controls = new OrbitControls(camera, gl.domElement);
    controls.target.set(...target);
    controls.minDistance = 1;
    controls.maxDistance = 2300;
    const release = rememberCamera(key, camera, controls.target);
    controls.update();
    controls.addEventListener('change', invalidateOnMove);
    function invalidateOnMove() {
      invalidate();
    }
    invalidate();
    return () => {
      controls.removeEventListener('change', invalidateOnMove);
      release();
      controls.dispose();
    };
  }, [target, camera, gl, invalidate, size, key]);
}

export function Guide({
  start,
  end,
}: {
  start: [number, number, number];
  end: [number, number, number];
}) {
  const points = useMemo(() => {
    const xyz = [];
    for (let i = 0; i < 10; i++) {
      for (const t of [i * 0.1, i * 0.1 + 0.056]) {
        xyz.push(
          start[0] + (end[0] - start[0]) * t,
          start[1] + (end[1] - start[1]) * t,
          start[2] + (end[2] - start[2]) * t,
        );
      }
    }
    return new Float32Array(xyz);
  }, [start, end]);
  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[points, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#83e9db" toneMapped={false} />
    </lineSegments>
  );
}

const vertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 point;
void main(){
 point=position.xy*vec2(1.,-1.);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 #include <logdepthbuf_vertex>
}`;
const fragment = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 point;
uniform float exploded;
uniform float power;
float footprint(vec2 p,vec2 size){return length(max(abs(p)-size,0.));}
void main(){
 #include <logdepthbuf_fragment>
 vec2 grid=abs(fract(point/.85-.5)-.5)/fwidth(point/.85);
 float line=1.-min(min(grid.x,grid.y),1.);
 float fade=1.-smoothstep(3.,12.,length(point));
 float contact=exp(-4.*footprint(point,vec2(3.,2.)));
 vec2 seat=point-vec2(0.,4.35);
 contact+=exploded*exp(-6.*footprint(seat,vec2(1.59,.4)));
 vec2 glazing=point-vec2(-4.93,0.);
 vec2 airlock=point-vec2(5.24,0.);
 vec2 a=mat2(.444,.896,-.896,.444)*glazing;
 vec2 b=mat2(.606,-.796,.796,.606)*airlock;
 contact+=exploded*(exp(-4.7*footprint(a,vec2(2.,.09)))+exp(-5.*footprint(b,vec2(2.,.12))));
 vec3 ink=vec3(.00182,.007,.0116);
 vec3 color=ink+fade*(vec3(.001,.006,.009)+line*vec3(.006,.045,.068));
 vec2 spot=(abs(point)-vec2(2.27,2.1))*vec2(1.,.55);
 vec2 planter=(seat-vec2(1.15,.42))*vec2(1.,.58);
 color*=1.-min(.96,contact*.93);
 color+=power*vec3(.8,.31,.05)*(.51*exp(-10.*length(spot))+exploded*.48*exp(-10.*length(planter)));
 vec2 lockLamp=(point-vec2(6.09,1.39))*vec2(1.,.4);
 color+=power*exploded*vec3(1.,.28,.046)*.33*exp(-9.*length(lockLamp));
 color+=power*vec3(.24,.089,.023)*.24*exp(-6.*length(spot*vec2(1.,.51)));
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
}`;
export function StudioFloor({
  exploded,
  isolated,
  dark,
}: {
  exploded: boolean;
  isolated: boolean;
  dark: boolean;
}) {
  const uniforms = useMemo(
    () => ({
      exploded: { value: Number(!isolated && exploded) },
      power: { value: isolated || dark ? 0 : 1 },
    }),
    [exploded, isolated, dark],
  );
  return (
    <mesh position-y={-0.286} rotation-x={-halfTurn}>
      <planeGeometry args={[42, 42]} />
      <shaderMaterial
        vertexShader={vertex}
        fragmentShader={fragment}
        uniforms={uniforms}
        toneMapped={false}
      />
    </mesh>
  );
}
