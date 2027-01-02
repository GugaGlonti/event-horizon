import { useEffect, useMemo } from 'react';
import {
  BufferGeometry,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  type Vector3,
} from 'three';
import { rime } from '@/engine/stations/rime';
import { apronEnd, pavingLevel } from './rimeShelter';

// One static, filtered noise tile. Share its mip chain between the frost,
// brushed plate grain and broken reflections without a screen-space pass.
function frostTile() {
  const pixels = new Uint8Array(256 * 256);
  let seed = 210721;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const texture = new DataTexture(pixels, 256, 256, RedFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

export function decks() {
  const points: number[] = [],
    triangles: number[] = [];
  function floor(x: number, width: number, front: number, back: number) {
    const y = 0.002;
    const i = points.length / 3,
      a = x - width / 2,
      b = x + width / 2;
    points.push(a, y, back, a, y, front, b, y, front, b, y, back);
    triangles.push(i, i + 1, i + 2, i + 2, i + 3, i);
  }
  // The regional arterial is 15 m wide with a 30 cm crown. Follow that
  // profile at the city end, and keep both street ramps clear all the way
  // down to their walking level. All three strips share the same UV field.
  const sidewalk = pavingLevel(64) + 0.097;
  const road = pavingLevel(64) + 0.316;
  const flat = pavingLevel(50) + 0.003;
  const ramp = pavingLevel(64) + 0.095;
  const ends = [
    [-110, sidewalk],
    [-22.5, sidewalk],
    [-22, ramp],
    [-18, ramp],
    [-17.5, sidewalk],
    [-8.05, sidewalk],
    [-7.54, road],
    [7.54, road],
    [8.05, sidewalk],
    [77.5, sidewalk],
    [78, ramp],
    [82, ramp],
    [82.5, sidewalk],
    [110, sidewalk],
  ] as const;
  for (const [j, [x, y]] of ends.entries()) {
    const k = points.length / 3;
    points.push(x, flat, rime.front, x, flat, 50, x, y, 64, x, Math.max(y, sidewalk), apronEnd);
    if (j === 0) continue;
    for (let i = k; i < k + 3; i++) triangles.push(i - 4, i - 3, i + 1, i + 1, i, i - 4);
  }
  floor(0, 2 * rime.halfWidth, rime.front, rime.back);
  for (const x of rime.padX) floor(x + rime.gate, 6, rime.mouth, rime.front);
  const surface = new BufferGeometry();
  if (import.meta.env.DEV) surface.userData.owner = 'RimeFloor/Apron and walking decks';
  surface.setAttribute('position', new Float32BufferAttribute(points, 3));
  surface.setIndex(triangles);
  return surface;
}

const vertexShader = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 local,eye;
  void main(){
    local=position;
    vec4 mvPosition=modelViewMatrix*vec4(position,1.);
    eye=-mvPosition.xyz*mat3(modelViewMatrix);
    gl_Position=projectionMatrix*mvPosition;
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader = `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 local,eye;
  uniform sampler2D grain;
  uniform float power,daylight;
  uniform vec3 uPowder;
  const vec3 amber=vec3(1.,.393,.085);
  const vec3 neon=vec3(.039,.918,1.31);
  const vec3 gold=vec3(.94,.478,.104);
  float aa;
  float noiseAt(vec2 st){return texture2D(grain,st/256.).x;}
  float paint(float d){return 1.-smoothstep(-aa,aa,d);}
  float strip(float d,float w){return paint(abs(d)-w);}
  float rect(vec2 p,vec2 size){vec2 q=abs(p)-size;return max(q.x,q.y);}
  float nearGrid(float x,float stride){return mod(x+.5*stride,stride)-.5*stride;}
  float pool(vec2 p,vec2 r){p/=r;return 1./(1.+dot(p,p));}
  float line(vec2 p,vec2 a,vec2 b){
    vec2 d=b-a;
    vec2 q=p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.);
    return length(q);
  }
  float numerals(vec2 p,bool second){
    p.x+=p.y*.09;
    vec2 oval=abs(p+vec2(4.32,0.))-vec2(1.09,2.77);
    float zero=abs(length(max(oval,vec2(0.)))+min(max(oval.x,oval.y),0.)-1.42)-.89;
    vec2 q=p-vec2(4.09,0.);
    float d;
    if(second){
      vec2 top=abs(q-vec2(0.,-2.27))-vec2(1.13,.53);
      d=abs(length(max(top,vec2(0.)))+min(max(top.x,top.y),0.)-1.39)-.89;
      d=max(d,min(q.y+1.79,-q.x));
      d=min(d,line(q,vec2(1.72,-.47),vec2(-2.39,3.8))-.93);
      d=min(d,rect(q-vec2(.01,4.18),vec2(3.38,.898)));
    }else{
      d=rect(q-vec2(.41,0.),vec2(1.062,5.08));
      d=min(d,line(q,vec2(-2.24,-2.62),vec2(.41,-4.18))-.898);
    }
    return min(d,zero);
  }

  // The highlights stretch towards the viewer. Small, irregular changes in
  // the plate roughness split each streak into reflected bands of light.
  float streak(vec2 delta,vec2 view,float radius,float reach){
    float along=dot(delta,view);
    float across=dot(delta,vec2(-view.y,view.x));
    return pool(vec2(across,along),vec2(radius,along>0.?reach:radius));
  }
  vec3 plating(vec2 p,vec3 base,float size,float grainFactor){
    vec2 pos=p/size;
    vec2 edge=abs(fract(pos+.5)-.5);
    float seam=min(edge.x,edge.y)*size;
    float id=noiseAt(floor(pos)+.5);
    vec3 surface=base*(.91+.18*id+grainFactor);
    surface*=1.-.72*paint(seam-.0032*size);
    surface+=vec3(.13,.092,.057)*strip(seam-.0061*size,.0019*size);
    vec2 bolt=(edge-.032)*size;
    surface*=1.-.8*paint(length(bolt)-.009*size);
    surface+=vec3(.303,.222,.145)*paint(length(bolt-.002*size)-.0058*size);
    return surface;
  }
  vec3 apron(vec2 p,vec2 view,float rim){
    vec2 pad=vec2(p.x-sign(p.x)*50.,p.y);
    float r=length(pad);
    float g=noiseAt(p*2.7);
    float ripples=noiseAt(p*vec2(.41,3.9));
    float poolMap=noiseAt(p*vec2(.16,.29))+.6*g+.29*ripples;
    float wet=smoothstep(.71,1.29,poolMap);
    float rough=(.4+.6*ripples)*(.48+wet);
    vec3 base=vec3(.064,.077,.113)*(.61+.45*daylight);
    vec3 c=plating(p,base,12.5,(g-.5)*.24-.21*wet);
    c+=rim*vec3(.048,.049,.097)*rough;
    float runway=min(abs(p.x),abs(abs(p.x)-101.));
    c=mix(c,vec3(.63,.577,.487),.57*strip(runway,.19));
    float stripe=strip(pad.x,.52)*step(45.,p.y);
    stripe=max(stripe,paint(rect(pad-vec2(0.,40.),vec2(12.,5.)))*strip(nearGrid(pad.x+pad.y,6.),1.49));
    c=mix(c,gold*(.71+.28*g),stripe);

    // Recessed segmented perimeter lens and orange approach inset.
    float turn=atan(pad.x,pad.y);
    float sector=nearGrid(turn,PI/12.);
    float segment=paint((abs(sector)-.118)*32.);
    c=mix(c,vec3(.026,.036,.055),.83*strip(r-33.,2.55));
    c=mix(c,vec3(.28,.296,.345),strip(r-35.48,.093));
    c=mix(c,gold*.76,strip(r-34.42,.16));
    float lens=strip(r-32.,.632)*segment;
    c+=neon*(1.28*lens+.149/(1.+pow(abs(r-32.),2.)))*(.72+.28*power);
    c+=gold*.51*strip(r-29.18,.06)*paint(abs(sector)*32.-.79);
    float type=numerals(pad-vec2(0.,16.),p.x>0.);
    c*=1.-.71*paint(type-.226);
    c=mix(c,vec3(.927,.847,.747)*(.82+.18*g),paint(type));

    vec2 stripeLight=vec2(nearGrid(p.x,101.),nearGrid(p.y-7.,14.));
    vec2 ringLight=pad-34.48*vec2(sin(turn-nearGrid(turn,PI/4.)),cos(turn-nearGrid(turn,PI/4.)));
    float halo=pool(stripeLight,vec2(.49))+.87*pool(ringLight,vec2(1.23));
    // The NE lamp is flush with the public street link.
    c+=gold*paint(rect(ringLight,vec2(.92,.56)))*step(.6,turn)*step(turn,.98);
    float lamps=streak(stripeLight,view,.44,4.7)+streak(ringLight,view,.97,10.1);
    float terminal=pool(vec2(nearGrid(p.x,20.),p.y+63.),vec2(1.08,24.));
    float glass=pool(vec2(abs(pad.x-19.8)-4.,max(abs(p.y+39.)-25.,0.)),vec2(1.88,2.31));
    c+=amber*(halo*1.41+rough*(lamps*.67+.67*terminal+.43*glass))*(.5+.5*power);
    float shadow=paint(rect(pad,vec2(8.68,8.64))-.37);
    vec2 workshop=pad-vec2(18.,37.);
    float windowGlow=pool(vec2(abs(workshop.x)-3.4,workshop.y-6.),vec2(1.02,4.35));
    vec2 shelter=pad-vec2(30.,39.);
    float guard=pool(vec2(abs(shelter.x)-2.41,max(0.,abs(shelter.y)-11.)),vec2(.72,2.4));
    c+=amber*rough*(windowGlow*.78+guard*.29)*(.39+.61*power);
    shadow=max(shadow,paint(rect(workshop,vec2(6.6,6.1))));
    shadow=max(shadow,paint(rect(shelter,vec2(2.04,11.))));
    shadow=max(shadow,paint(rect(pad-vec2(19.8,-39.),vec2(3.25,29.3))));
    c*=1.-shadow*.47;

    // The swept pad, inset lights, covered ramps and centre street stay clear.
    // Outside their edges the same transported powder collects behind the gallery.
    float open=smoothstep(36.,41.,r)*smoothstep(1.3,2.4,runway);
    open*=smoothstep(7.5,9.,abs(p.x)+max(0.,50.-p.y));
    open*=smoothstep(.2,1.8,rect(pad-vec2(0.,40.),vec2(12.,5.)));
    open*=smoothstep(1.1,2.2,abs(pad.x)+max(0.,45.-p.y));
    open*=smoothstep(2.4,4.,abs(pad.x-30.)+max(0.,24.-p.y));
    open*=smoothstep(0.,1.4,rect(workshop,vec2(6.7,6.2)));
    vec2 side=pad-vec2(19.8,-39.);
    open*=smoothstep(0.,1.8,rect(side,vec2(3.5,29.3)));
    vec2 flow=uPowder.xy;
    vec2 along=normalize(flow+vec2(.0001,0.));
    vec2 wind=vec2(dot(p,along),dot(p,vec2(-along.y,along.x)));
    wind.y+=.88*sin(.163*p.x-.21*p.y)+.93*noiseAt(.168*p);
    float powder=noiseAt(wind*vec2(.088,.286))+.57*noiseAt(wind*vec2(.183,.719))+.24*g;
    float lee=1.-smoothstep(0.,7.,rect(side-flow*7.,vec2(3.5,29.3)));
    float bank=max((abs(p.x)-83.)*.034,(-p.y-51.)*.057);
    float depth=uPowder.z*(.7+lee*length(flow)+clamp(bank,0.,.9));
    float cover=smoothstep(.72,1.68,powder+depth*.095)*smoothstep(0.,2.,depth);
    c=mix(c,vec3(.52,.63,.914)*(.48+.52*daylight),open*cover);
    return c;
  }

  vec3 terminal(vec2 p,vec2 view,float rim){
    bool link=p.y>-68.;
    float deck=nearGrid(p.x-19.8,100.);
    float galleryX=nearGrid(deck-50.,100.);
    float g=noiseAt(p*54.);
    float pebble=noiseAt(p*17.);
    float sweep=noiseAt(p*vec2(2.,21.));
    float broken=.53+.45*pebble+.4*sweep;
    float warm=.23+.77*power;
    vec3 color=mix(vec3(.067,.07,.092),vec3(.082,.069,.083),warm);
    color+=rim*vec3(.034,.033,.049)*broken;
    vec3 c=plating(p+vec2(0.,.5),color,2.5,(g-.5)*.19+(pebble-.5)*.21);
    float lamp=0.;
    float guidance;
    if(link){
      vec2 lateral=vec2(abs(galleryX)-2.57,nearGrid(p.y+68.,58.75/12.));
      lamp=.26*pool(vec2(lateral.x,0.),vec2(.72));
      lamp+=.74*streak(vec2(sign(galleryX)*lateral.x,lateral.y),view,.168,1.85);
      lamp+=.19*pool(vec2(abs(galleryX)-2.07,0.),vec2(.238));
      guidance=abs(galleryX-1.);
    }else{
      float tile=nearGrid(p.x,10.);
      vec2 d=vec2(tile-sign(tile)*3.47,p.y+70.18);
      lamp=.93*streak(d,view,.207,3.76);
      lamp+=.57*streak(vec2(nearGrid(p.x-5.,10.),p.y+70.13),view,.22,2.91);
      lamp+=.37*pool(d,vec2(.582,1.36));
      lamp+=.235*pool(vec2(nearGrid(p.x-5.,10.),p.y+77.8),vec2(.371,1.477));
      float pastry=pool(vec2(p.x+43.1,p.y+78.7),vec2(2.94,1.93));
      lamp+=pastry*(.33+.94*pool(vec2(nearGrid(p.x,1.18),0.),vec2(.138)));
      lamp+=.24*pool(vec2(p.y+78.88,0.),vec2(.567));
      lamp+=.112*pool(vec2(p.y+70.18,0.),vec2(.58));
      lamp+=.22*pool(vec2(nearGrid(p.x,4.),p.y+85.8),vec2(.523,2.1));
      c+=vec3(.035,.056,.127)*pool(vec2(p.y+70.,0.),vec2(2.57))*daylight;
      guidance=abs(p.y+71.92);
      guidance=min(guidance,length(vec2(galleryX-1.,min(p.y+71.92,0.))));
      vec2 kiosk=vec2(abs(p.x+43.)-3.1,p.y+76.);
      guidance=min(guidance,length(vec2(max(kiosk.x,0.),kiosk.y)));
      guidance=min(guidance,length(vec2(kiosk.x,kiosk.y-clamp(kiosk.y,-2.81,0.))));
    }
    float spec=pool(vec2(nearGrid(p.x-5.,10.),p.y+70.31),vec2(.29,1.73));
    spec+=pool(vec2(nearGrid(p.x,1.18),p.y+78.25),vec2(.157,1.39))*pool(vec2(p.x+44.5,0.),vec2(2.86));
    // Mirror the fixed lamp rows in the polished plate. The specular
    // image follows the eye, with a small transverse brushed-metal blur.
    vec2 reflected=p-eye.xz*(.98/max(abs(eye.y),.46));
    reflected+=vec2(pebble-.5,sweep-.5)*.24;
    if(!link){
      float dx=nearGrid(reflected.x,10.);
      vec2 seats=vec2(dx-sign(dx)*3.47,reflected.y+69.56);
      spec+=1.29*streak(seats,view,.19,2.4)*(1.-smoothstep(.89,1.51,abs(seats.x)));
      spec+=.7*streak(vec2(nearGrid(reflected.x-5.,10.),reflected.y+69.58),view,.169,2.553);
      vec2 cafe=vec2(nearGrid(reflected.x,1.18),reflected.y+78.89);
      spec+=1.4*pool(cafe,vec2(.21,.596))*pool(vec2(reflected.x+44.5,0.),vec2(4.541));
      spec+=.69*streak(vec2(nearGrid(reflected.x-5.,10.),reflected.y+78.61),view,.177,2.4);
    }
    c+=amber*(lamp*.8+.88*spec)*broken*warm;
    c=mix(c,vec3(.58,.343,.193),paint(guidance-.139));
    c=mix(c,vec3(.027,.031,.047),paint(guidance-.12));
    c+=neon*(2.45*paint(guidance-.041)+.12/(1.+433.*guidance*guidance))*(.53+.47*power);
    return c;
  }
  void main(){
    #include <logdepthbuf_fragment>
    vec3 v=normalize(eye);
    vec2 view=v.xz/max(length(v.xz),.001);
    float rim=pow(1.-clamp(abs(v.y),0.,1.),2.);
    vec2 p=local.xz;
    aa=max(.0004,.46*length(fwidth(p)));
    vec3 c=local.y< -1.?apron(p,view,rim):terminal(p,view,rim);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }
`;

type Feed = { value: number };
const online = { value: 1 };
export function RimeFloor({
  powder,
  power = online,
  daylight = online,
}: {
  powder: { value: Vector3 };
  power?: Feed;
  daylight?: Feed;
}) {
  const geometry = useMemo(decks, []);
  const grain = useMemo(frostTile, []);
  // Keep the same feed objects as the rest of the station. Fiber copies
  // shader uniforms when they are supplied as declarative material props.
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { grain: { value: grain }, daylight, power, uPowder: powder },
        vertexShader,
        fragmentShader,
        toneMapped: false,
      }),
    [grain, daylight, power, powder],
  );
  useEffect(() => () => material.dispose(), [material]);
  useEffect(
    () => () => {
      grain.dispose();
      geometry.dispose();
    },
    [grain, geometry],
  );
  return <mesh geometry={geometry} material={material} dispose={null} />;
}
