import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { indirectShader } from '@/engine/rendering/indirectShader';
import { starShadowGLSL } from '@/engine/rendering/starShadow';
import { createSurfaceLight, type SurfaceLight } from '@/engine/rendering/surfaceLighting';
import { signCanvas } from './signCanvas';

export const rimeFinish = {
  ivory: 0xf0dfc8,
  orange: 0xdd6026,
  petrol: 0x193740,
  steel: 0x48515d,
  rubber: 0x25212a,
  brass: 0xc6894a,
  snow: 0xd9e8ff,
  glass: 0x8dbed8,
  quilt: 0xc5622e,
  amber: 0xffb051,
  white: 0xfff1cd,
  cyan: 0x73faff,
  window: 0xffaa50,
  red: 0xff4930,
  black: 0x13181f,
};
export type RimeMaterial = keyof typeof rimeFinish | number;
type XYZ = readonly [number, number, number];
const up = new Vector3(0, 1, 0);
function finish(
  interior: boolean,
  power: { value: number },
  daylight: { value: number },
  incident: SurfaceLight,
  tint = new Color(0xffffff),
) {
  return new ShaderMaterial({
    side: DoubleSide,
    vertexColors: true,
    uniforms: {
      ...incident,
      power,
      daylight,
      tint: { value: tint },
      indoor: { value: Number(interior) },
    },
    vertexShader: `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec3 surface;
    varying vec3 base,props,n,v,point,normalLocal;
    varying vec2 tex;
    void main(){
      base=color*color;props=surface*vec3(2.35,1.6,1.);point=position;tex=uv;normalLocal=normal;
      n=normalMatrix*normal;
      vec4 mvPosition=modelViewMatrix*vec4(position,1.);
      v=-mvPosition.xyz;
      gl_Position=projectionMatrix*mvPosition;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader: `
    #include <common>
    #include <logdepthbuf_pars_fragment>
    varying vec3 base,props,n,v,point,normalLocal;
    varying vec2 tex;
    uniform float indoor,daylight,power;
    ${starShadowGLSL}
    uniform mat4 uCoverFrame;
    ${indirectShader}
    uniform vec3 tint, uStarDirection, uStarColor;
    uniform float uStarIntensity, uStarVisibility, uLightView;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 N=normalize(n),V=normalize(v);
      float rim=pow(1.-abs(dot(N,V)),3.);
      vec3 l=mat3(viewMatrix)*uStarDirection;
      float a=max(0.,dot(N,l));
      float top=normalLocal.y*.5+.5;
      vec3 warm=vec3(1.,.72,.47);
      vec3 sun=mix(vec3(.4,.51,.89),vec3(1.,.97,.94),daylight);
      float visible=starShadow(cameraPosition-v*mat3(viewMatrix),a).x;
      vec3 direct=uStarColor*(visible*a*uStarIntensity/PI);
      vec3 indirect=mix(sun*(.016+.22*daylight)*(.35+.65*top),
        environmentFill(N*mat3(viewMatrix)),uFillUp.w);
      vec3 outside=indirect+direct;
      vec3 glow=mix(vec3(.25,.056,.031),vec3(1.,.75,.56),power);
      float facing=dot(normalize(normalLocal),normalize(vec3(-.72,.75,.32)));
      float upLight=mix(.18,1.,smoothstep(-.8,1.,facing));
      float ao=.53+.47*smoothstep(0.,.75,point.y);
      vec3 inside=glow*(.135+.44*upLight+.28*top)*ao;
      // Warm spill from each bay's sconces and pendants, with cool skylight
      // along the sill. The watch desk is lit by its brass task lamp.
      vec3 lamp=point.z < -30.?vec3(5.+10.*floor(point.x*.1),2.7,-69.):vec3(1.4,1.96,-6.);
      vec3 ray=lamp-point;
      float spot=max(dot(normalize(ray),normalize(normalLocal)),0.);
      inside+=power*vec3(1.,.51,.19)*(.24+spot)*2.42/(.64+dot(ray,ray));
      inside+=vec3(.11,.18,.27)*max(0.,normalLocal.z)*(.55+.6*daylight);
      vec3 cup=point-vec3(-43.,2.46,-79.);
      cup.x=mod(cup.x+.83,1.66)-.83;
      if(point.x<-39.5&&point.x>-46.)inside+=power*vec3(1.38,.73,.32)/(.48+dot(cup,cup));
      outside*=.76+.18*step(.5,top)+.16*smoothstep(0.,9.,point.y);
      outside+=vec3(.33,.135,.04)*exp(-abs(point.z+68.)*.28-abs(point.y-4.)*.4)*power;
      vec3 rgb=base*mix(outside,inside,indoor);
      if(indoor>.5 && point.z > -12. && point.y<.085){
        float radius=length(point.xz);
        float sill=exp(-abs(10.24-radius)*1.95);
        float pool=exp(-length((point.xz-vec2(1.37,-6.5))*vec2(1.4,.75)));
        float rail=exp(-abs(abs(point.x)-.94)*6.);
        rgb+=vec3(.28,.116,.026)*(sill+pool)*power;
        rgb+=vec3(.025,.121,.137)*rail;
        rgb+=vec3(.028,.062,.1)*smoothstep(5.,10.,radius)*(.7+.3*daylight);
      }
      if(props.z>.5){
        vec2 st=tex*vec2(12.,9.);
        vec2 cell=abs(fract(vec2(st.x-st.y,st.x+st.y))-.5)*2.;
        float edge=max(cell.x,cell.y);
        rgb*=1.14-.35*pow(edge,4.)-.22*smoothstep(.92,.99,edge);
      }
      vec3 refl=reflect(-V,N);
      float shine=pow(max(0.,dot(normalize(V+l),N)),30.)*a*uStarIntensity;
      float stripe=exp(-abs(refl.y-.52)*16.)+.42*exp(-abs(refl.y+.32)*36.);
      float grain=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.005837))));
      rgb*=.929+grain*.142;
      rgb+=props.y*stripe*(vec3(.02)+base*.21)*mix(sun,warm,indoor);
      vec2 uvEdge=min(tex,1.-tex);
      float border=min(uvEdge.x,uvEdge.y);
      if(border>=0.)rgb*=.71+.29*smoothstep(.0,.044,border);
      rgb+=(shine*.23+rim*.076)*props.y*mix(sun,warm,indoor);
      if(uLightView==1.)rgb=base*direct*(1.-indoor);
      if(uLightView==2.)rgb=base*indirect*(1.-indoor);
      if(uLightView==3.)rgb=base*indoor*inside;
      if(uLightView==4.)rgb=vec3(0.);
      if(uLightView==5.)rgb=vec3(uStarVisibility*visible);
      if(props.x>0.)rgb=(uLightView==0. || uLightView==4.?1.:0.)*base*props.x*mix(.35,1.,power)*(base.b>base.r?vec3(.7,1.,1.):vec3(1.55,.97,.59));
      gl_FragColor=vec4(rgb*mix(tint,vec3(1.),props.x>0.?0.:.45),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
}

// Every model owns a small set of merged batches. Build in local space so
// material grain and panel normals stay fixed as the planet rotates.
export class RimeBuilder {
  private parts: { kind: RimeMaterial; g: BufferGeometry }[] = [];
  private labels: { canvas: HTMLCanvasElement | OffscreenCanvas; g: PlaneGeometry }[] = [];
  private owner = '';
  source(id: string) {
    if (import.meta.env.DEV) this.owner = id;
  }
  // Inspect the same primitives before atlas packing and material batching.
  measure(read: (g: BufferGeometry, kind?: RimeMaterial) => void) {
    try {
      for (const { g, kind } of this.parts) read(g, kind);
      for (const { g } of this.labels) read(g);
    } finally {
      for (const { g } of this.parts) g.dispose();
      for (const { g } of this.labels) g.dispose();
      this.parts.length = this.labels.length = 0;
    }
  }
  readonly far: boolean;
  constructor(far = false) {
    this.far = far;
  }
  add(kind: RimeMaterial, g: BufferGeometry) {
    if (import.meta.env.DEV) g.userData.owner = this.owner;
    this.parts.push({ kind, g });
    return g;
  }
  box(
    m: RimeMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    bevel = 0,
    turn = 0,
  ) {
    const g =
      bevel > 0 && !this.far ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new BoxGeometry(w, h, d);
    return this.add(m, g.rotateY(turn).translate(x, y, z));
  }
  rod(
    m: RimeMaterial,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    segments = 16,
    topRadius = r,
  ) {
    return this.add(m, new CylinderGeometry(topRadius, r, h, segments).translate(x, y, z));
  }
  ball(
    m: RimeMaterial,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    segments = 12,
  ) {
    return this.add(
      m,
      new SphereGeometry(1, segments, Math.max(4, Math.floor(segments * 0.66)))
        .scale(rx, ry, rz)
        .translate(x, y, z),
    );
  }
  ring(m: RimeMaterial, x: number, y: number, z: number, r: number, tube: number, segments = 48) {
    return this.add(
      m,
      new TorusGeometry(r, tube, 6, segments).rotateX(-Math.PI / 2).translate(x, y, z),
    );
  }
  line(m: RimeMaterial, start: XYZ, end: XYZ, radius: number, segments = 8) {
    const a = new Vector3(...start),
      b = new Vector3(...end);
    const mid = a.clone().lerp(b, 0.5);
    const g = new CylinderGeometry(radius, radius, a.distanceTo(b), segments);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(up, b.sub(a).normalize()));
    return this.add(m, g.translate(mid.x, mid.y, mid.z));
  }
  panel(
    canvas: HTMLCanvasElement | OffscreenCanvas,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    turn = 0,
  ) {
    const g = new PlaneGeometry(w, h).rotateY(turn).translate(x, y, z);
    if (import.meta.env.DEV) g.userData.owner = this.owner;
    this.labels.push({ canvas, g });
    return g;
  }
  text(
    text: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    turn = 0,
    color = '#ffe6ac',
    background = '',
  ) {
    const c = signCanvas();
    c.width = Math.min(1536, Math.ceil((110 * w) / h));
    c.height = 110;
    const ctx = c.getContext('2d');
    if (!ctx) throw Error('Missing Rime sign canvas');
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 92px sans-serif';
    ctx.fillStyle = color;
    ctx.shadowColor = '#ff9136';
    ctx.shadowBlur = 6;
    ctx.fillText(text, c.width * 0.5, 58, c.width * 0.97);
    return this.panel(c, x, y, z, w, h, turn);
  }
  build(
    indoor: boolean,
    power: { value: number },
    daylight: { value: number },
    tint = new Color(0xffffff),
    incident = createSurfaceLight(),
  ) {
    const group = new Group(),
      solids: BufferGeometry[] = [],
      panes: BufferGeometry[] = [];
    const resources: { dispose(): void }[] = [];
    const batch = (items: BufferGeometry[], mat: ShaderMaterial | MeshBasicMaterial) => {
      resources.push(mat);
      if (!items.length) return;
      const merged = mergeGeometries(items);
      if (import.meta.env.DEV) {
        const sources: { id: string; start: number }[] = [];
        let start = 0;
        for (const g of items) {
          const id = g.userData.owner;
          if (id !== sources.at(-1)?.id) sources.push({ id, start });
          start += g.index?.count ?? g.getAttribute('position').count;
        }
        merged.userData.sources = sources;
      }
      for (const g of items) g.dispose();
      resources.push(merged);
      group.add(new Mesh(merged, mat));
    };
    for (const { kind, g } of this.parts) {
      const b = g.index ? g.toNonIndexed() : g;
      if (import.meta.env.DEV) b.userData.owner = g.userData.owner;
      if (b !== g) g.dispose();
      for (const name of Object.keys(b.attributes))
        if (!['position', 'normal', 'uv'].includes(name)) b.deleteAttribute(name);
      const count = b.getAttribute('position').count;
      if (!b.getAttribute('normal')) b.computeVertexNormals();
      if (!b.getAttribute('uv'))
        b.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
      if (kind === 'glass') {
        panes.push(b);
        continue;
      }
      const c = new Color(typeof kind === 'number' ? kind : rimeFinish[kind]);
      const colors = new Uint8Array(count * 3),
        props = new Uint8Array(count * 3);
      const lit =
        kind === 'amber' || kind === 'white' || kind === 'cyan' || kind === 'red'
          ? 2.35
          : kind === 'window'
            ? 1.5
            : 0;
      const rgb = c.toArray().map((channel) => Math.round(Math.sqrt(channel) * 255));
      const response = kind === 'rubber' || kind === 'quilt' ? 0.18 : kind === 'brass' ? 1.6 : 0.74;
      for (let i = 0; i < count * 3; i += 3) {
        colors.set(rgb, i);
        props[i] = Math.round((lit * 255) / 2.35);
        props[i + 1] = Math.round((response * 255) / 1.6);
        props[i + 2] = kind === 'quilt' ? 255 : 0;
      }
      b.setAttribute('color', new BufferAttribute(colors, 3, true));
      b.setAttribute('surface', new BufferAttribute(props, 3, true));
      solids.push(b);
    }
    batch(solids, finish(indoor, power, daylight, incident, tint));
    if (panes.length)
      batch(
        panes,
        new MeshBasicMaterial({
          transparent: true,
          opacity: 0.115,
          side: DoubleSide,
          depthWrite: false,
          color: rimeFinish.glass,
          forceSinglePass: true,
        }),
      );
    // Pack signs together. Leave a mip gutter between adjacent images.
    const sorted = this.labels.sort((a, b) => b.canvas.height - a.canvas.height);
    while (sorted.length) {
      const size = 2048;
      const page = [];
      const labels: BufferGeometry[] = [];
      let x = 2,
        y = 2,
        row = 0;
      while (sorted.length) {
        const label = sorted[0];
        if (!label) break;
        const { canvas: c, g } = label;
        const scale = Math.min(1, 2040 / Math.max(c.width, c.height));
        const w = Math.ceil(c.width * scale),
          h = Math.ceil(c.height * scale);
        if (x + w > size - 2) {
          x = 2;
          y += row + 4;
          row = 0;
        }
        if (y + h > size - 2) break;
        page.push({ c, g, x, y, w, h });
        x += w + 4;
        row = Math.max(row, h);
        sorted.shift();
      }
      const canvas = signCanvas();
      canvas.width = Math.max(...page.map((p) => p.x + p.w + 2));
      canvas.height = Math.max(...page.map((p) => p.y + p.h + 2));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error('Missing Rime sign canvas');
      for (const { c, g, x, y, w, h } of page) {
        ctx.drawImage(c, x, y, w, h);
        const uv = g.getAttribute('uv');
        for (let i = 0; i < uv.count; i++)
          uv.setXY(
            i,
            (x + uv.getX(i) * w) / canvas.width,
            1 - (y + (1 - uv.getY(i)) * h) / canvas.height,
          );
        labels.push(g);
      }
      const map = new CanvasTexture(canvas);
      map.colorSpace = SRGBColorSpace;
      map.anisotropy = 4;
      resources.push(map);
      batch(
        labels,
        new MeshBasicMaterial({
          map,
          color: tint,
          transparent: true,
          alphaTest: 0.06,
          depthWrite: false,
          toneMapped: false,
        }),
      );
    }
    this.parts.length = 0;
    return {
      group,
      dispose() {
        for (const r of resources) r.dispose();
      },
    };
  }
}
