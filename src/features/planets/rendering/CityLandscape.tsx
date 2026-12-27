import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { ShaderMaterial } from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  IcosahedronGeometry,
  type InstancedMesh,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Object3D,
  RingGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GARDEN_STRIDE } from '@/engine/planetary/cityGardens';
import type { CityBuilding } from '@/engine/planetary/cityLayout';
import { MARINA } from '@/engine/planetary/cityPlan';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import type { GridLighting } from './CityLights';
import type { CityRenderLayout } from './planetGenerationJobs';
import { reserveVisualBytes } from './visualBudget';

export function PavingGeometry({ paving }: { paving: CityRenderLayout['paving'] }) {
  const geometry = useMemo(() => {
    const data = new InterleavedBuffer(paving.vertices, 10),
      g = new BufferGeometry();
    g.setIndex(new BufferAttribute(paving.indices, 1));
    g.setAttribute('position', new InterleavedBufferAttribute(data, 3, 0));
    g.setAttribute('uv', new InterleavedBufferAttribute(data, 2, 3));
    g.setAttribute('lotSpan', new InterleavedBufferAttribute(data, 2, 5));
    g.setAttribute('color', new InterleavedBufferAttribute(data, 3, 7));
    return g;
  }, [paving]);
  useEffect(() => {
    const release = reserveVisualBytes(paving.vertices.byteLength + paving.indices.byteLength);
    return () => {
      geometry.dispose();
      release?.();
    };
  }, [geometry, paving]);
  return <primitive object={geometry} attach="geometry" />;
}

export function Marina({ city, grid }: { city: SettlementDefinition; grid: GridLighting }) {
  const geometry = useMemo(() => {
    const { inner, outer, start, end } = MARINA;
    // Rotate from XY to XZ. A negative angle puts the basin on the port side.
    const g = new RingGeometry(city.radius * inner, city.radius * outer, 72, 8, -end, end - start);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (i % 73) / 72, Math.floor(i / 73) / 8);
    return g.rotateX(-Math.PI / 2);
  }, [city]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const uniforms = useMemo(
    () => ({ uNight: grid.night, uSupply: grid.supply, uClock: grid.time }),
    [grid],
  );
  const material = useRef<ShaderMaterial>(null);
  useFrame(() => {
    const u = material.current?.uniforms;
    if (!u?.uNight || !u.uSupply || !u.uClock) return;
    u.uNight.value = grid.night.value;
    u.uSupply.value = grid.supply.value;
    u.uClock.value = grid.time.value;
  });
  return (
    <mesh position-y={0.15}>
      <primitive object={geometry} attach="geometry" />
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUV,vPos;
      void main(){
        vUV=uv;vPos=position.xz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`}
        fragmentShader={`
      #include <logdepthbuf_pars_fragment>
      uniform float uNight,uSupply,uClock;
      varying vec2 vUV,vPos;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 edge=min(vUV,1.-vUV)*vec2(1140.,576.);
        float d=min(edge.x,edge.y);
        float px=max(1.,length(fwidth(vPos)));
        float glint=sin(.41*vPos.y+sin(vPos.x*.126+vPos.y*.016)*1.63)+sin(.19*vPos.y+vPos.x*.032);
        glint+=sin(dot(vPos,vec2(.17,.18)))*sin(vPos.x*.052)*.63;
        vec3 water=mix(vec3(.045,.58,.54),vec3(.008,.181,.28),smoothstep(8.,154.,d));
        water+=vec3(.22,.37,.43)*smoothstep(1.56,2.1,glint)*(1.-smoothstep(2.,11.,px));
        float wall=1.-smoothstep(8.-px,8.+px,d);
        float path=step(2.,mod(vUV.x*1140.,6.));
        water=mix(water,vec3(.33,.31,.25)*(.72+.28*path),wall);
        float sun=1.-uNight;
        float ripples=glint*.44+sin(vPos.y*.31+uClock*1.8);
        float arc=vUV.x*1140.+ripples*4.;
        float strip=pow(max(0.,cos(arc*.108)),7.)+.64*pow(max(0.,cos(arc*.027)),6.);
        vec3 hue=mix(vec3(.035,.55,1.),vec3(1.,.46,.096),smoothstep(-.3,.24,sin(arc*.034)));
        vec3 mirror=hue*strip*(.26+.2*ripples)*exp(-d*.014)*uNight*uSupply;
        mirror=max(vec3(0.),mirror)*(1.-smoothstep(3.,16.,px));
        gl_FragColor=vec4(water*(.061+.939*sun)+mirror+vec3(.17,.61,.8)*(1.-smoothstep(0.,6.,d))*uSupply,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}
      />
    </mesh>
  );
}

const tints = ['#3c863f', '#73b943', '#318775', '#b0c956', '#ef99ae'];
function parkTree(hillside: boolean) {
  // A flat shadow disc projects out of a sloping verge. Extend the trunk
  // below the surveyed root and use the same batch for a second bough.
  const root = hillside ? 0.13 : 0;
  const trunk = new CylinderGeometry(0.044, 0.075, 0.62 + root, 3, 1, true)
    .translate(0, 0.31 - root / 2, 0)
    .toNonIndexed();
  const crown = new IcosahedronGeometry(0.52).scale(1, 0.79, 0.96).translate(0, 0.69, 0);
  const base = hillside
    ? new IcosahedronGeometry(0.35).scale(1, 0.83, 0.93).translate(0.26, 0.56, -0.12)
    : new CircleGeometry(0.62, 5).rotateX(-Math.PI / 2).toNonIndexed();
  for (const part of [trunk, crown, base]) {
    const pos = part.getAttribute('position'),
      colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const shade =
        part === trunk ? 0.27 : part === crown || hillside ? 0.4 + pos.getY(i) * 0.78 : 0.1;
      colors.set([shade, shade, shade], i * 3);
    }
    part.setAttribute('color', new BufferAttribute(colors, 3));
  }
  const combined = mergeGeometries([trunk, crown, base]);
  trunk.dispose();
  crown.dispose();
  base.dispose();
  if (!combined) throw new Error('Invalid garden geometry');
  return combined;
}
export function ParkRows({ rows, hillside }: { rows: Float32Array; hillside: boolean }) {
  const batch = useRef<InstancedMesh>(null);
  const tree = useMemo(() => parkTree(hillside), [hillside]);
  const admitted = useRef(false);
  useFrame(({ camera }) => {
    const mesh = batch.current;
    if (mesh?.parent)
      mesh.visible = admitted.current && mesh.parent.position.distanceTo(camera.position) < 18000;
  });
  useLayoutEffect(() => {
    const mesh = batch.current;
    if (!mesh) return;
    const release = reserveVisualBytes(
      (rows.length / GARDEN_STRIDE) * 76 + tree.getAttribute('position').count * 44,
    );
    admitted.current = Boolean(release);
    const transform = new Object3D(),
      color = new Color();
    for (let i = 0; i < rows.length; i += GARDEN_STRIDE) {
      const size = rows[i + 2] ?? 1;
      transform.position.set(rows[i] ?? 0, rows[i + 5] ?? 0, rows[i + 1] ?? 0);
      transform.rotation.y = rows[i + 3] ?? 0;
      transform.scale.setScalar(size);
      transform.updateMatrix();
      mesh.setMatrixAt(i / GARDEN_STRIDE, transform.matrix);
      mesh.setColorAt(i / GARDEN_STRIDE, color.set(tints[rows[i + 4] ?? 0] ?? '#69984b'));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    return () => {
      release?.();
      tree.dispose();
    };
  }, [rows, tree]);
  return (
    <instancedMesh ref={batch} args={[tree, undefined, rows.length / GARDEN_STRIDE]}>
      <meshLambertMaterial
        vertexColors
        onBeforeCompile={(shader) => {
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vPark;')
            .replace(
              '#include <project_vertex>',
              `#include <project_vertex>
        vPark=1.-smoothstep(5300.,14000.,-mvPosition.z);`,
            );
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vPark;')
            .replace(
              '#include <alphahash_fragment>',
              `if(vPark<1. && vPark<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))) discard;`,
            );
        }}
      />
    </instancedMesh>
  );
}

// A flush burn decal leaves a clear, traversable lot. There is deliberately
// no raised rubble outside the authoritative collision representation.
export function ScorchedLots({ lots }: { lots: readonly CityBuilding[] }) {
  const batch = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = batch.current;
    if (!mesh) return;
    const transform = new Object3D();
    for (const [index, b] of lots.entries()) {
      transform.position.set(b.center[0], b.center[1] - b.size[1] * 0.5 + 0.17, b.center[2]);
      transform.quaternion.fromArray(b.orientation ?? [0, 0, 0, 1]);
      transform.rotateX(-Math.PI / 2);
      transform.scale.set(b.size[0], b.size[2], 1);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    const release = reserveVisualBytes(lots.length * 64);
    return () => release?.();
  }, [lots]);
  return (
    <instancedMesh ref={batch} args={[undefined, undefined, lots.length]}>
      <planeGeometry />
      <shaderMaterial
        vertexShader={`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUV;
      void main(){
        vUV=uv;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        #include <logdepthbuf_vertex>
      }`}
        fragmentShader={`
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUV;
      void main(){
        #include <logdepthbuf_fragment>
        vec2 p=abs(vUV-.5);
        float grit=fract(sin(dot(floor(vUV*31.),vec2(73.,29.)))*671.3);
        float edge=max(p.x,p.y)+grit*.054;
        if(edge>.49)discard;
        float ash=step(.39,edge)*.034+.008+.023*grit;
        gl_FragColor=vec4(ash,ash*.81,ash*.74,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}
      />
    </instancedMesh>
  );
}
