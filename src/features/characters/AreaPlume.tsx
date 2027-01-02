import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, NormalBlending, type ShaderMaterial } from 'three';
import type { GroundArsenal } from '@/engine/characters/groundArsenal';
import type { Canister } from '@/engine/characters/throwables';

// Camera-facing patches in a single draw. The centers stay in deck space.
// Lifetime and motion come from the authoritative field clock.
const vertexShader = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 seed;
uniform float time;
uniform float smoke;
varying vec2 vUv;
varying float phase;
varying float key;
void main(){
 vUv=uv;
 key=seed.w;
 phase=fract(time*mix(1.7,.1,smoke)+key);
 vec3 p=seed.xyz;
 p.y+=mix(phase*.15,.07*sin(phase*6.28),smoke);
 vec4 eye=modelViewMatrix*vec4(p,1.);
 float scale=length(modelMatrix[0].xyz);
 vec2 extent=mix(vec2(.19,.35)*(1.-.52*phase),vec2(.98),smoke);
 eye.xy+=position.xy*scale*extent;
 gl_Position=projectionMatrix*eye;
 #include <logdepthbuf_vertex>
}`;
const fragmentShader = `
#include <logdepthbuf_pars_fragment>
uniform float time;
uniform float fade;
uniform float smoke;
varying vec2 vUv;
varying float phase;
varying float key;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*4375.55);}
float noise(vec2 p){
 vec2 ip=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(ip),hash(ip+vec2(1,0)),f.x),mix(hash(ip+vec2(0,1)),hash(ip+vec2(1,1)),f.x),f.y);
}
void main(){
 #include <logdepthbuf_fragment>
 vec2 p=vUv*2.-1.;
 float r=dot(p,p);
 if(r>1.) discard;
 vec2 drift=p*2.+vec2(key,-time*mix(3.,.22,smoke));
 float n=.66*noise(drift)+.34*noise(drift*2.7);
 float a=1.-smoothstep(.07,.96,r+.54*(n-.5));
 if(smoke>.5){
   gl_FragColor=vec4(mix(vec3(.29,.335,.37),vec3(.69,.73,.75),n+vUv.y*.15),fade*a*.69);
 }else{
   vec3 tint=mix(vec3(1.,.028,.002),vec3(1.,.48,.05),a*n*(1.-phase));
   gl_FragColor=vec4(tint,fade*a*(1.-phase)*.59);
 }
 #include <colorspace_fragment>
}`;
export function AreaPlume({
  body,
  gun,
  reduced,
}: {
  body: Canister;
  gun: GroundArsenal;
  reduced: boolean;
}) {
  const smoke = body.kind === 'smoke';
  const material = useRef<ShaderMaterial>(null);
  const seeds = useMemo(() => {
    const values: number[] = [];
    const n = smoke ? 44 : 90;
    for (let i = 0; i < n; i++) {
      const radius = Math.sqrt(i / n) * (smoke ? 0.7 : 0.97);
      const x = Math.cos(i * 2.4) * radius,
        z = Math.sin(i * 2.4) * radius;
      if (!smoke && gun.throws.reach(body.point, x * body.spec.radius, z * body.spec.radius) < 1)
        continue;
      values.push(x, smoke ? 0.06 + (i % 6) * 0.097 : 0.046, z, i * 0.618);
    }
    return new Float32Array(values);
  }, [body, gun, smoke]);
  const uniforms = useMemo(
    () => ({ time: { value: 0 }, fade: { value: 1 }, smoke: { value: Number(smoke) } }),
    [smoke],
  );
  useFrame(() => {
    const u = material.current?.uniforms;
    if (!u?.time || !u.fade) return;
    u.time.value = reduced ? 0 : body.age;
    u.fade.value = Math.min(1, Math.max(0, body.duration - body.age) * 3);
  });
  return (
    <instancedMesh args={[undefined, undefined, seeds.length / 4]} frustumCulled={false}>
      <planeGeometry>
        <instancedBufferAttribute attach="attributes-seed" args={[seeds, 4]} />
      </planeGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={smoke ? NormalBlending : AdditiveBlending}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
      />
    </instancedMesh>
  );
}
