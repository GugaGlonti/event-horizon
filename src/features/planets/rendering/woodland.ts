import {
  Box3,
  BufferAttribute,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  ShaderMaterial,
  Sphere,
  type Texture,
  Vector3,
} from 'three';
import { CANOPY_STRIDE, type CanopyTile } from '@/engine/planetary/scenery';
import { SCENERY_REGION_FACTOR, type SceneryTile } from '@/engine/planetary/sceneryCells';
import { lodDither } from '@/engine/rendering/renderLod';
import type { ReadySceneryTile } from './sceneryStream';
import { valleyMist, type valleyMistUniforms } from './valleyMist';
import { reserveVisualBytes } from './visualBudget';

const vertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec3 root, groundNormal;
  attribute vec4 crown;
  attribute float detail;
  uniform vec3 uEye, uSun;
  uniform float uRadius, uFade, uWeight, uDistance, uShade;
  varying vec2 vUv;
  varying vec4 vHaze, vLight;
  varying vec3 vPaint;
  ${valleyMist}

  void main() {
    vec3 up = normalize(root);
    vec3 delta = root-uEye;
    float distance = length(delta);
    vec3 ray = delta/max(.001,distance);
    float h = crown.y;
    float w = abs(crown.x);
    float variation = crown.w;
    float fir = 1.-step(0.,crown.x);
    vec3 side = cross(ray, up);
    if(dot(side,side)<.00001) side=cross(up,vec3(.37,.79,.51));
    side=normalize(side);
    vec3 vertical = normalize(mix(up, cross(side,ray),smoothstep(.37,.93,-dot(ray,up))));
    float day = smoothstep(-.075,.46,dot(up,uSun));
    float exposure = max(0.,dot(groundNormal,uSun));
    float shadow = position.z;
    float footprint = 1.-smoothstep(uDistance*.63,uDistance,length(delta-up*dot(delta,up)));
    float fade = uWeight*uFade*footprint*(1.-smoothstep(1400.,3400.,distance));
    float clearance = length(delta+up*(h*.5));
    fade *= smoothstep(max(w,h)*.47+2.,max(w,h)*.47+6.,clearance);
    if (shadow>.5) fade *= uShade*day*(1.-smoothstep(185.,510.,distance))*smoothstep(.04,.31,exposure)*smoothstep(max(20.,h*.91),max(42.,h*1.52),distance);
    // Exclude covered cards and off-range shadow quads before rasterization.
    if(fade<.01 || (shadow<.5 && detail>=.999)) {
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    vec3 point;
    if(shadow>.5) {
      // Project from the crown onto the local terrain tangent. Limit the length at sunset.
      vec3 along = up-uSun*min(2.4,dot(up,groundNormal)/max(.08,dot(uSun,groundNormal)));
      along -= groundNormal*dot(along,groundNormal);
      vec3 across = cross(groundNormal,along);
      if(dot(across,across)<.0001) across=side;
      across=normalize(across);
      point=root+groundNormal*1.03+along*(h*position.y*.62)
        +across*(position.x*w*1.04)+cross(across,groundNormal)*((position.y-.5)*w*.82);
      vUv=position.xy-vec2(0.,.5);
    } else {
      point=root+up*(h*.49)+side*(position.x*w*1.13)
        +vertical*((position.y-.5)*h*1.12);
      float mirror = variation < .5 ? -1. : 1.;
      // KTX2 scans top to bottom. Fir views occupy the upper row.
      vUv=(vec2(position.x*mirror+.5,1.-position.y)+vec2(step(.5,fract(variation*2.)),1.-fir))*.5;
    }
    vec3 leaves = mix(vec3(.024,.108,.053),vec3(.171,.284,.064),smoothstep(.17,.95,variation));
    vec3 pine = mix(vec3(.009,.049,.043),vec3(.040,.146,.065),variation);
    vPaint = mix(leaves,pine,fir)*crown.z;
    if(fir<.5 && variation>.935) vPaint=mix(vec3(.32,.083,.045),vec3(.6,.302,.058),(variation-.935)/.065);
    vLight = vec4(dot(side,uSun),day*(.35+.79*exposure),fade,shadow>.5 ? -1. : detail);
    vHaze=valleyInscatter(uEye/uRadius,ray,distance/uRadius,uSun);
    float air=1.-exp(-distance*.000102*day);
    vHaze.rgb+=vec3(.17,.335,.47)*air*(1.-vHaze.a);
    vHaze.a+=air*(1.-vHaze.a);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
    #include <logdepthbuf_vertex>
  }
`;

const fragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D uAtlas;
  varying vec2 vUv;
  varying vec4 vHaze,vLight;
  varying vec3 vPaint;
  ${lodDither}
  void main(){
    #include <logdepthbuf_fragment>
    float mask=lodNoise();
    if(vLight.z<.01 || mask<vLight.w) discard;
    float opacity=vLight.z;
    vec3 color;
    if(vLight.w<0.) {
      float edge=1.-smoothstep(.14,.53,length(vUv));
      opacity*=edge*.60;
      if(opacity<.02) discard;
      color=vec3(.013,.036,.034);
    } else {
      vec4 texel=texture2D(uAtlas,vUv);
      if(texel.a<.27) discard;
      opacity*=smoothstep(.24,.56,texel.a);
      vec3 sampleData=texel.rgb/max(.52,texel.a);
      float sun=clamp(sampleData.x+.35*(sampleData.y-.5)*vLight.x,.045,1.);
      vec3 pigment=mix(vPaint,vec3(.115,.062,.032),smoothstep(.25,.78,sampleData.z));
      color=pigment*(vec3(.085,.15,.22)+vLight.y*vec3(1.29,1.08,.76)*sun*sun*2.65);
    }
    gl_FragColor=vec4(color*(1.-vHaze.a)+vHaze.rgb,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function tileKey(tile: SceneryTile) {
  const scale = tile.lod === 'regional' ? 1 : SCENERY_REGION_FACTOR;
  return `${tile.face}/${Math.floor(tile.x / scale)}/${Math.floor(tile.y / scale)}`;
}

function createStand(packet: CanopyTile, uniforms: ShaderMaterial['uniforms']) {
  const count = packet.trees.length / CANOPY_STRIDE;
  const release = reserveVisualBytes(packet.trees.byteLength + count * 4 + 128);
  if (!release) return;
  const geometry = new InstancedBufferGeometry();
  geometry.instanceCount = count;
  geometry.setAttribute(
    'position',
    new BufferAttribute(
      new Float32Array([
        -0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5, 1, 1, 0.5, 1, 1,
      ]),
      3,
    ),
  );
  geometry.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  const data = new InstancedInterleavedBuffer(packet.trees, CANOPY_STRIDE);
  const detail = new InstancedBufferAttribute(new Float32Array(count), 1).setUsage(
    DynamicDrawUsage,
  );
  geometry.setAttribute('root', new InterleavedBufferAttribute(data, 3, 0));
  geometry.setAttribute('crown', new InterleavedBufferAttribute(data, 4, 3));
  geometry.setAttribute('groundNormal', new InterleavedBufferAttribute(data, 3, 7));
  geometry.setAttribute('detail', detail);
  const box = new Box3();
  const point = new Vector3();
  for (let i = 0; i < packet.trees.length; i += CANOPY_STRIDE)
    box.expandByPoint(point.fromArray(packet.trees, i));
  geometry.boundingSphere = box.expandByScalar(110).getBoundingSphere(new Sphere());
  const fade = { value: 0 };
  const material = new ShaderMaterial({
    uniforms: { ...uniforms, uFade: fade },
    vertexShader: vertex,
    fragmentShader: fragment,
    side: DoubleSide,
    transparent: true,
    forceSinglePass: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = -1;
  return {
    mesh,
    detail,
    fade,
    packet,
    count,
    touched: false,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      release();
    },
  };
}

export function createWoodland(
  radius: number,
  eye: Vector3,
  sun: Vector3,
  mist: ReturnType<typeof valleyMistUniforms>,
  weight: { value: number },
) {
  const root = new Group();
  const stands = new Map<string, NonNullable<ReturnType<typeof createStand>>>();
  const uniforms = {
    ...mist.uniforms,
    uEye: { value: eye },
    uSun: { value: sun },
    uRadius: { value: radius },
    uWeight: weight,
    uAtlas: { value: null as Texture | null },
    uDistance: { value: 1500 },
    uShade: { value: 1 },
  };
  return {
    root,
    sync(
      ready: readonly ReadySceneryTile[],
      atlas: Texture | null,
      distance: number,
      shadows: boolean,
    ) {
      if (!atlas) {
        for (const stand of stands.values()) stand.dispose();
        stands.clear();
        uniforms.uAtlas.value = null;
        return 0;
      }
      uniforms.uAtlas.value = atlas;
      uniforms.uDistance.value = distance;
      uniforms.uShade.value = shadows ? 1 : 0;
      const active = new Set<string>();
      let trees = 0;
      for (const { tile, canopy, fade } of ready) {
        if (!canopy) continue;
        const key = tileKey(tile);
        let stand = stands.get(key);
        if (stand && stand.packet !== canopy) {
          stand.dispose();
          stands.delete(key);
          stand = undefined;
        }
        if (!stand) {
          stand = createStand(canopy, uniforms);
          if (!stand) continue;
          root.add(stand.mesh);
          stands.set(key, stand);
        }
        active.add(key);
        stand.fade.value = fade;
        if (stand.touched) {
          stand.detail.array.fill(0);
          stand.detail.needsUpdate = true;
          stand.touched = false;
        }
        trees += stand.count;
      }
      for (const [key, stand] of stands) {
        if (active.has(key)) continue;
        stand.dispose();
        stands.delete(key);
      }
      return trees;
    },
    stand(tile: SceneryTile) {
      return stands.get(tileKey(tile));
    },
    dispose() {
      for (const stand of stands.values()) stand.dispose();
      stands.clear();
    },
  };
}

export type Woodland = ReturnType<typeof createWoodland>;
