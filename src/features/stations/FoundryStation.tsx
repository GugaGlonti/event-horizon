import { useEffect, useMemo } from 'react';
import { DoubleSide, type MeshBasicMaterial, type MeshStandardMaterial } from 'three';
import { foundryId, foundryRoom } from '@/engine/stations/foundry';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { foundryGeometry } from './foundryGeometry';
import { foundrySigns } from './foundrySigns';
import { passageBore } from './passageBore';

const bore = passageBore(foundryId, [0, 0, 110]);
type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
const glass: MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <color_fragment>',
    '#include <color_fragment>\n diffuseColor.a*=.106;',
  );
};
function finish(kind: 'rock' | 'steel' | 'room') {
  return (shader: Shader) => {
    if (kind === 'steel') bore(shader);
    shader.vertexShader = `varying vec3 place,faceNormal,localView;\n${shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n place=position;faceNormal=normal;localView=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix)-position;')}`;
    shader.fragmentShader = `
 varying vec3 place,faceNormal,localView;
 float grain(vec2 p){
   vec3 t=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
   t+=dot(t,t.yzx+33.33);
   return fract((t.x+t.y)*t.z);
 }
 float field(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);
 }
 ${shader.fragmentShader.replace(
   '#include <opaque_fragment>',
   `
 vec3 p=place,n=normalize(faceNormal)*(gl_FrontFacing?1.:-1.);
 vec3 an=abs(n);
 vec2 q=an.z>max(an.x,an.y)?p.xy:(an.y>an.x?p.xz:p.zy);
 vec3 albedo=diffuseColor.rgb;
 float slope=clamp(dot(n,normalize(vec3(.47,.87,.344))),0.,1.);
 float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
 ${
   kind === 'rock'
     ? `
 q=p.xy+vec2(.312,-.653)*p.z;
 vec3 facet=normalize(cross(dFdx(p),dFdy(p)));
 slope=mix(slope,clamp(dot(facet,normalize(vec3(.47,.87,.344))),0.,1.),.26);
 float stratum=field(q*.108)+.5*field(q*.316)+.25*field(q*.837)+.12*field(q*2.88);
 float veins=abs(fract(stratum*.72+p.y*.028+.012*p.x)-.5);
 float fracture=1.-smoothstep(.007,.068,veins);
 float ore=.06+.9*stratum;
 ore*=.77+.39*field(q*3.1)+.14*field(q*6.92);
 vec3 key=vec3(.085,.108,.142)+vec3(1.06,.92,.79)*slope;
 outgoingLight=albedo*key*ore*(1.-.52*fracture)+outgoingLight*.149+vec3(.033,.028,.024)*rim;
 `
     : kind === 'steel'
       ? `
 vec2 p1=abs(fract(q/vec2(6.7,3.8)+.5)-.5)*vec2(6.7,3.8);
 float px=length(fwidth(q));
 float panel=(1.-smoothstep(.018,.052+.33*px,min(p1.x,p1.y)))*(1.-smoothstep(.16,2.,px));
 float rust=.56+field(q*.14)*.48+field(q*1.63)*.27-.47*panel;
 float wash=exp(-abs(p.z-12.)*.012-abs(p.x-81.)*.015);
 vec3 key=vec3(.134,.133,.154)+vec3(1.1,.94,.892)*slope+vec3(.72,.58,.41)*wash+vec3(.75,.53,.27)*exp(-abs(p.y-7.)*.12-abs(p.x-42.)*.08);
 outgoingLight=albedo*rust*key+outgoingLight*.28+vec3(.058,.059,.055)*rim;
 `
       : `
 p-=vec3(${foundryRoom.x},${foundryRoom.y},${foundryRoom.z}.);
 float counter=exp(-.51*length(vec3(p.x+3.68,(p.y-1.42)*1.32,max(0.,abs(p.z-1.)-2.51))));
 float lamps=exp(-.19*abs(p.x)-.19*abs(mod(p.z,6.)-3.));
 float yard=exp(-.17*abs(p.x-4.8)-.129*abs(p.y-2.4));
 vec3 key=vec3(.045,.044,.055)+vec3(.51,.319,.18)*(lamps+.16*slope)+vec3(.164,.209,.31)*yard;
 float polish=.68+.41*field(q*1.61)+.18*grain(floor(q*119.));
 vec3 reflected=vec3(1.,.52,.203)*(lamps*.48+counter*1.13)+vec3(.24,.42,.71)*yard;
 float seam=smoothstep(.04,.1,abs(mod(p.z+3.,6.)-3.));
 vec3 eye=normalize(localView);
 vec3 ray=reflect(-eye,n);
 float filaments=pow(max(0.,dot(ray,normalize(vec3(.18,.64,-.45)))),15.);
 vec3 sheen=reflected*(.007+rim*.153+filaments*.29);
 if(p.y<.024 && n.y>.6){
   vec3 lamp=p+ray*7.12/max(.12,ray.y);
   float d=length(vec2(lamp.x-.08,mod(lamp.z,6.)-3.));
   float varnish=field(q*13.)*.23+field(q*.88)*.34;
   float stools=length(vec2(p.x+2.034,mod(p.z+.06,2.12)-1.06));
   float occlusion=1.-.86*counter;
   if(abs(p.z-1.)<3.12)occlusion*=smoothstep(.21,.57,stools);
   key*=occlusion;
   sheen+=varnish*(vec3(.87,.46,.16)*exp(-d*.95)+vec3(.08,.14,.21)*yard*abs(eye.x));
 }
 outgoingLight=albedo*(key+vec3(.78,.45,.171)*counter)*polish*(.8+.2*seam)+outgoingLight*.055+sheen;
 `
 }
 #include <opaque_fragment>`,
 )}`;
  };
}
const paints = { room: finish('room'), steel: finish('steel'), rock: finish('rock') };

export function FoundryStation() {
  const parts = useMemo(foundryGeometry, []);
  const signs = useMemo(foundrySigns, []);
  useEffect(() => {
    const list = [...Object.values(parts), signs.geometry];
    const bytes = list.reduce(
      (s, g) =>
        s +
        (g.index?.array.byteLength ?? 0) +
        Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, 0),
      0,
    );
    const release = reserveVisualBytes(bytes + Math.ceil((1024 * 1024 * 16) / 3));
    return () => {
      for (const g of list) g.dispose();
      signs.texture.dispose();
      release?.();
    };
  }, [parts, signs]);
  return (
    <>
      {(['rock', 'steel', 'room'] as const).map((k) => (
        <mesh key={k} name={k === 'room' ? 'lab:hall' : 'lab:exterior'}>
          <primitive attach="geometry" object={parts[k]} />
          <meshStandardMaterial
            side={DoubleSide}
            alphaHash
            vertexColors
            roughness={k === 'rock' ? 0.94 : 0.43}
            metalness={0.15}
            onBeforeCompile={paints[k]}
            customProgramCacheKey={() => `foundry/${k}`}
          />
        </mesh>
      ))}
      {(['lamps', 'lighting'] as const).map((k) => (
        <mesh key={k} name={k === 'lamps' ? 'lab:exterior' : 'lab:hall'}>
          <primitive attach="geometry" object={parts[k]} />
          <meshBasicMaterial
            alphaHash
            side={DoubleSide}
            vertexColors
            toneMapped={false}
            onBeforeCompile={bore}
            customProgramCacheKey={() => foundryId}
          />
        </mesh>
      ))}
      <mesh name="lab:all">
        <primitive attach="geometry" object={parts.glass} />
        <meshBasicMaterial transparent depthWrite={false} vertexColors onBeforeCompile={glass} />
      </mesh>
      <mesh name="lab:all">
        <primitive attach="geometry" object={signs.geometry} />
        <meshBasicMaterial
          transparent
          depthWrite={false}
          alphaTest={0.08}
          map={signs.texture}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
