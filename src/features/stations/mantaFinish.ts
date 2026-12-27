import {
  Color,
  DataTexture,
  DoubleSide,
  type Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  RedFormat,
  Scene,
  ShaderMaterial,
  Vector3,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { focalPixels, projectedRadius } from '@/engine/rendering/renderLod';
import { mantaBlockers } from '@/engine/stations/mantaLounge';
import { mantaLoungeGeometry } from './mantaLoungeGeometry';

// Bake contact falloff from the same footprints used by the walker.
// One 128 KiB tile covers the room, including small stool bases.
function contactField() {
  const data = new Uint8Array(256 * 512);
  for (const [x, z, width, depth, , a] of mantaBlockers) {
    const c = Math.cos(a),
      s = Math.sin(a);
    const sx = (Math.abs(width * c) + Math.abs(depth * s)) / 2 + 1;
    const sz = (Math.abs(width * s) + Math.abs(depth * c)) / 2 + 1;
    const j0 = Math.max(0, Math.floor(((z - sz + 24) * 512) / 48));
    const i0 = Math.max(0, Math.floor(((x - sx + 13) * 256) / 26));
    for (let j = j0; j < Math.min(512, ((z + sz + 24) * 512) / 48); j++) {
      for (let i = i0; i < Math.min(256, ((x + sx + 13) * 256) / 26); i++) {
        const dx = ((i + 0.5) * 26) / 256 - 13 - x,
          dz = ((j + 0.5) * 48) / 512 - 24 - z;
        const u = Math.abs(dx * c - dz * s) - width * 0.5;
        const v = Math.abs(dz * c + dx * s) - depth * 0.5;
        const d = Math.max(0, Math.max(u, v));
        const b = 255 * Math.exp(-d * (width < 0.6 ? 6 : 3.85));
        const k = i + j * 256;
        data[k] = Math.max(data[k] ?? 0, b);
      }
    }
  }
  const t = new DataTexture(data, 256, 512, RedFormat);
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

const vertexShader = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 p,eye,n;
  varying vec4 paint;
  attribute vec4 finish;
  void main(){
    p=position;
    n=normal;
    paint=vec4(pow(finish.rgb/255.,vec3(2.2)),finish.w);
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    eye=-mvPosition.xyz*mat3(modelViewMatrix);
    gl_Position=projectionMatrix*mvPosition;
    #include <logdepthbuf_vertex>
  }
`;
const fragmentHead = `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 p,eye,n;
  varying vec4 paint;
  const vec3 warm=vec3(1.,.53,.21);
  float noise2d(vec2 xy){
    vec3 u=fract(xy.xyx*vec3(.1031,.103,.0973));
    u+=dot(u,u.yzx+33.33);
    return fract((u.x+u.y)*u.z);
  }
  float terrazzo(vec2 pt){
    vec2 h=floor(pt);
    float d=length(fract(pt)-.5);
    float v=noise2d(h);
    float aa=clamp(1.3-max(fwidth(pt.x),fwidth(pt.y)),0.,1.);
    return 1.+aa*(v-.5)*.8*(1.-smoothstep(.06,.3,d));
  }
`;
const shellFragment =
  fragmentHead +
  `
  void main(){
    #include <logdepthbuf_fragment>
    vec3 V=normalize(eye),N=normalize(n);
    if(dot(V,N)<0.)N=-N;
    vec3 R=reflect(-V,N);
    float facing=abs(dot(V,N));
    float spec=pow(max(0.,1.-facing),3.);
    vec3 ivory=vec3(1.,.757,.56);
    float sun=max(0.,dot(N,normalize(vec3(.8,.61,.41))));
    float key=dot(N,normalize(vec3(-.57,.79,.43)));
    float top=N.y*.5+.5;
    float ao=.48+.52*smoothstep(-.05,.42,p.y);
    vec3 light=ivory*(.313+.35*top+.272*key)+vec3(.43,.58,.82)*sun*(.35+.66*smoothstep(-2.,12.,p.x));
    float vault=abs(abs(p.x+2.-.88*sin(p.z*.166))-1.84-.75*cos(p.z*.18));
    light+=warm*.63*exp(-vault*2.3-abs(p.y-8.3));
    light+=warm*.233*smoothstep(6.7,8.55,p.y);
    float bar=length(p.xz-vec2(-8.7,10.7));
    float cove=exp(-abs(3.38-p.y)*1.13-abs(bar-3.05)*.69);
    light+=warm*(cove*2.7+exp(-abs(p.y-1.11)*4.88-abs(bar-4.45)*2.1)*2.64);
    vec3 lamp=p-vec3(3.93,.958,8.45);
    vec3 lamp2=p-vec3(6.54,.958,7.25);
    vec3 lamp3=p-vec3(7.58,.958,10.4);
    light+=warm*.52/(.108+min(dot(lamp,lamp),min(dot(lamp2,lamp2),dot(lamp3,lamp3))));
    if(p.z < -23.3){
      float rib=abs(mod(p.z+25.4,2.8)-1.4);
      light=vec3(1.,.48,.14)*(.31+2.01*exp(-rib*2.7));
    }
    if(p.y<.03&&paint.w>3.5){
      vec2 t=p.xz-vec2(4.2,8.45),u=p.xz-vec2(6.8,7.25),v=p.xz-vec2(7.85,10.4);
      ao*=.18+.82*smoothstep(.04,.44,min(dot(t,t),min(dot(u,u),dot(v,v))));
    }
    vec3 color=paint.rgb*ao*light;
    float grain=noise2d(floor(gl_FragCoord.xy));
    vec2 uv=vec2(p.x+p.z,p.y+.35*p.z);
    if(paint.w<.5){
      color*=terrazzo(uv*83.)*(.92+.16*grain);
      color+=spec*.038;
    }else if(paint.w<1.5){
      float bars=.2+1.44*pow(.5+.5*sin(R.x*16.+R.z*14.),4.);
      float stripe=exp(-abs(R.y-.36)*8.)+exp(-abs(R.y+.076)*34.);
      color=paint.rgb*(.052+.22*light+stripe*bars*2.1)+spec*.15;
      color+=vec3(.13,.15,.17)*pow(max(0.,R.x),5.);
    }else if(paint.w<2.5){
      color=paint.rgb*vec3(3.2,1.65,.85)*(1.16-.74*spec);
    }else if(paint.w<3.5){
      float knot=sin(uv.x*160.+3.*sin(uv.y*5.+sin(uv.x*22.)));
      color*=.69+.043*knot+.14*grain;
      color+=warm*.14*spec;
    }else{
      color*=.51+.21*grain;
      color+=ivory*.034*spec+vec3(.044,.008,.003)*top;
    }
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const floorFragment =
  fragmentHead +
  `
  uniform sampler2D image,contacts;
  uniform mat4 mirror;
  uniform float power;
  void main(){
    #include <logdepthbuf_fragment>
    vec2 q=p.xz;
    float aa=max(.001,length(fwidth(q)));
    float grain=noise2d(floor(gl_FragCoord.xy));
    float curve=abs(q.x-(-1.43+.75*sin(-q.y*.211-.26)));
    vec3 color=vec3(.637,.478,.344);
    if(q.y<-23.45)color*=vec3(.92,.56,.27);
    color=mix(color,vec3(.78,.422,.169),1.-smoothstep(.018-aa,.018+aa,abs(curve-.28)));
    color=mix(vec3(.52,.111,.032),color,smoothstep(.243-aa,.243+aa,curve));
    color*=terrazzo(q*76.)*terrazzo(q*43.)*(.785+.25*grain);
    float seat=length(q-vec2(6.,8.7))-4.63;
    float cafe=length(q-vec2(-8.7,10.7))-4.5;

    vec4 uv=mirror*vec4(p,1.);
    vec2 st=uv.xy/uv.w*.5+.5;
    float edge=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
    float mask=power*smoothstep(0.,.04,edge)*step(.0,uv.w);
    vec2 jitter=vec2(noise2d(floor(q*172.)),grain)-.5;
    vec3 reflection=texture2D(image,st+jitter*vec2(.003,.009),.47).rgb;
    float fresnel=pow(1.-abs(normalize(eye).y),3.);
    color=mix(color,reflection,(.125+.41*fresnel)*mask);
    float pool=exp(-abs(cafe)*1.85)+exp(-abs(seat)*3.2);
    color+=warm*(.083*pool+.51*dot(reflection,vec3(.32))*mask*smoothstep(.54,.91,reflection.r));
    color*=1.-.71*texture2D(contacts,q/vec2(26.,48.)+.5).r*step(-24.,q.y);
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function mantaMaterials() {
  const parts = mantaLoungeGeometry();
  const contacts = contactField();
  const target = new WebGLRenderTarget(448, 256, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  });
  const mirror = new Matrix4(),
    power = { value: 0 };
  const shell = new ShaderMaterial({
    vertexShader,
    fragmentShader: shellFragment,
    side: DoubleSide,
  });
  const deck = new ShaderMaterial({
    vertexShader,
    fragmentShader: floorFragment,
    side: DoubleSide,
    uniforms: {
      contacts: { value: contacts },
      mirror: { value: mirror },
      power,
      image: { value: target.texture },
    },
  });
  const glass = new ShaderMaterial({
    vertexShader,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    forceSinglePass: true,
    fragmentShader:
      fragmentHead +
      `
    void main(){
      #include <logdepthbuf_fragment>
      float rim=1.-abs(dot(normalize(eye),normalize(n)));
      gl_FragColor=vec4(.435,.642,.79,.064+.13*rim*rim);
      #include <colorspace_fragment>
    }
  `,
  });
  // Reflect only the static room batch, never the active world, HUD,
  // visitors or flight effects. Reproject the last capture between updates.
  const scene = new Scene(),
    eye = new PerspectiveCamera(),
    view = new Matrix4(),
    last = new Matrix4(),
    aim = new Vector3();
  scene.add(new Mesh(parts.shell, shell));
  scene.background = new Color(0x9ab8cd);
  let elapsed = 1,
    detail = true;
  const materials = { shell, deck, glass };
  const bytes = Object.values(parts).reduce(
    (sum, g) =>
      sum +
      (g.index?.array.byteLength ?? 0) +
      Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, 0),
    0,
  );
  return {
    parts,
    materials,
    bytes: bytes + 256 * 512 + 448 * 256 * 10,
    capture(
      gl: Pick<WebGLRenderer, 'render' | 'getRenderTarget' | 'setRenderTarget'>,
      camera: PerspectiveCamera,
      room: Group,
      dt: number,
      height: number,
    ) {
      room.updateWorldMatrix(true, false);
      camera.updateWorldMatrix(true, false);
      view.copy(room.matrixWorld).invert().multiply(camera.matrixWorld);
      eye.position.setFromMatrixPosition(view);
      const { x, y, z } = eye.position;
      const pixels = projectedRadius(
        13,
        eye.position.length(),
        focalPixels(height, camera.projectionMatrix.elements[5]),
      );
      room.visible = pixels > (room.visible ? 4.5 : 5.25);
      detail = pixels > (detail ? 31 : 37);
      parts.shell.setDrawRange(0, detail ? Infinity : parts.shell.userData.shellIndices);
      if (Math.abs(x) > 14 || y < 0 || y > 10.25 || Math.abs(z) > 25) {
        power.value = 0;
        return;
      }
      elapsed += dt;
      if (
        power.value &&
        (elapsed < 1 / 24 ||
          (last.equals(view) && eye.projectionMatrix.equals(camera.projectionMatrix)))
      )
        return;
      elapsed = 0;
      last.copy(view);
      eye.position.y = -y;
      aim.setFromMatrixColumn(view, 2).negate();
      aim.y *= -1;
      eye.up.set(0, -1, 0);
      eye.lookAt(aim.add(eye.position));
      eye.projectionMatrix.copy(camera.projectionMatrix);
      eye.far = camera.far;
      eye.updateMatrixWorld();
      mirror.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      const prev = gl.getRenderTarget();
      try {
        gl.setRenderTarget(target);
        gl.render(scene, eye);
        power.value = 1;
      } finally {
        gl.setRenderTarget(prev);
      }
    },
    dispose() {
      target.dispose();
      contacts.dispose();
      for (const g of Object.values(parts)) g.dispose();
      for (const m of Object.values(materials)) m.dispose();
    },
  };
}
