import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  DoubleSide,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
} from 'three';
import { dockZ, foundryId, foundryRoom } from '@/engine/stations/foundry';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { fracturedOre, metalNoise, rockNoise, weatheredSteel } from './foundryFinish';
import { foundryGeometry, yardLights } from './foundryGeometry';
import { foundrySigns } from './foundrySigns';
import { passageBore } from './passageBore';

const bore = passageBore(foundryId, [0, 0, dockZ]);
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
    const basis = kind === 'rock' ? 'varying mat3 vStationBasis;\n' : '';
    if (basis)
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vStationBasis=normalMatrix;',
      );
    shader.vertexShader = `${basis}varying vec3 place,faceNormal,localView;\n${shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n place=position;faceNormal=normal;localView=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix)-position;')}`;
    shader.fragmentShader = `${basis}
 varying vec3 place,faceNormal,localView;
 ${kind === 'rock' ? rockNoise : metalNoise}
 ${shader.fragmentShader.replace(
   kind === 'room' ? '#include <opaque_fragment>' : '#include <normal_fragment_maps>',
   `
 ${kind === 'room' ? '' : '#include <normal_fragment_maps>'}
 vec3 p=place,n=normalize(faceNormal)*(gl_FrontFacing?1.:-1.);
 vec3 an=abs(n);
 vec2 q=an.z>max(an.x,an.y)?p.xy:(an.y>an.x?p.xz:p.zy);
 vec3 albedo=diffuseColor.rgb;

 float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
 ${
   kind === 'rock'
     ? fracturedOre
     : kind === 'steel'
       ? weatheredSteel
       : `
 p-=vec3(${foundryRoom.x},${foundryRoom.y},${foundryRoom.z}.);
 float counter=exp(-.51*length(vec3(p.x+3.68,(p.y-1.42)*1.32,max(0.,abs(p.z-1.)-2.51))));
 float lamps=exp(-.19*abs(p.x)-.19*abs(mod(p.z,6.)-3.));
 float yard=exp(-.17*abs(p.x-4.8)-.129*abs(p.y-2.4));
 vec3 key=vec3(.045,.044,.055)+vec3(.51,.319,.18)*lamps+vec3(.164,.209,.31)*yard;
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
 surfaceSpill=albedo*(key+vec3(.78,.45,.171)*counter)*polish*(.8+.2*seam)+sheen;
 outgoingLight*=.055;
 `
 }
 ${kind === 'room' ? '#include <opaque_fragment>' : ''}`,
 )}`;
  };
}
const paints = { room: finish('room'), steel: finish('steel'), rock: finish('rock') };

function lampHalo(shader: Shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
    float r=length(gl_PointCoord-.5)*2.;
    diffuseColor.a*=.47*exp(-5.*r)+.117*(1.-smoothstep(.0,1.,r));
    #include <opaque_fragment>`,
  );
}
export function FoundryStation() {
  const parts = useMemo(foundryGeometry, []);
  const glow = useMemo(yardLights, []);
  const signs = useMemo(foundrySigns, []);
  useEffect(() => {
    const list = [...Object.values(parts), signs.geometry, glow];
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
  }, [parts, signs, glow]);
  return (
    <>
      <points name="lab:exterior">
        <primitive attach="geometry" object={glow} />
        <pointsMaterial
          transparent
          size={36}
          color="#ffac59"
          depthWrite={false}
          toneMapped={false}
          blending={AdditiveBlending}
          onBeforeCompile={lampHalo}
        />
      </points>
      {(['rock', 'steel', 'room'] as const).map((k) => (
        <mesh
          key={k}
          userData={{ starCaster: k === 'room' ? 0 : 2 }}
          name={k === 'room' ? 'lab:hall' : 'lab:exterior'}
        >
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
