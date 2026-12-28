import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  DoubleSide,
  type Mesh,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
  Vector4,
} from 'three';
import {
  eclipseCar,
  eclipseDoor,
  eclipseRoom,
  keel,
  liftGallery,
  orreryAxisHeight,
  orreryMidX,
} from '@/engine/stations/eclipse';
import type { FlightSession } from '@/features/flight/FlightSession';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { coronaFinish, shieldFinish, trussFinish } from './eclipseFinish';
import { eclipseGeometry } from './eclipseGeometry';
import { podFinish } from './eclipsePodFinish';
import { doorPocket } from './elevatorDoor';
import { stationElevatorFinish } from './elevatorFinish';

const finishes = { shield: shieldFinish, truss: trussFinish, pod: podFinish };

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
function local(shader: Shader) {
  shader.vertexShader =
    'varying vec3 vEclipse,vFace;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vEclipse=position;vFace=normal;',
    );
  shader.fragmentShader = `varying vec3 vEclipse,vFace;\n${shader.fragmentShader}`;
}
const metal = (shader: Shader) => {
  local(shader);
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
  vec3 p=vEclipse;vec3 n=normalize(vFace);
  float lighting=.155+max(0.,dot(n,normalize(vec3(-.34,.73,.62))));
  float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
  vec3 surface=diffuseColor.rgb;
  float noise=fract(sin(dot(floor((p.xy+p.z*vec2(.31,.77))*286.),vec2(33.54,17.92)))*1234.13);
  vec3 uv=abs(n);
  vec2 panel=uv.x>.75?p.zy:(uv.y>.75?p.xz:p.xy);
  vec2 seam=abs(fract(panel/vec2(4.5,2.7)+.5)-.5);
  float relief=smoothstep(.005,.024,min(seam.x,seam.y));
  float brush=mix(relief,1.,smoothstep(.013,.24,length(fwidth(panel))));
  float catchLight=pow(max(0.,dot(normal,normalize(normalize(vViewPosition)+vec3(.35,.68,.5)))),18.);
  outgoingLight=outgoingLight*.082+surface*vec3(1.,.839,.65)*(lighting+.12*noise)*(.67+.33*brush)
    +(.084*edge+.22*catchLight)*vec3(1.,.8,.61);
  // Brushed metal on the vertical shaft and cylindrical gangways.
  vec3 q = p - vec3(${keel.mastX}, ${keel.y}, ${keel.mastZ});
  // Warm the lift landing and the recessed side frames from their strip lights.
  float floorY=p.y-(${eclipseRoom[1].toFixed(1)});
  float liner=abs(q.z)-${liftGallery.side.toFixed(2)};
  bool gallery=abs(q.x)<38.2 && liner<0.2;
  vec2 section=vec2(floorY-${orreryAxisHeight.toFixed(1)}, q.z-${keel.roomZ.toFixed(1)});
  bool aft=q.x< -3. && q.x> -39. && dot(section,section)<64.;
  if((gallery || aft) && floorY>-.33 && floorY<6.7){
    float wash=exp(-abs(floorY-3.84)*2.1)+.32*exp(-abs(floorY-.33)*3.);
    vec3 warm=vec3(1.,.61,.3);
    vec3 ambient=vec3(.142,.116,.099)+warm*(.108+.36*wash+.078*noise);
    float lamps=exp(-abs(abs(q.x)-7.)*.9)+exp(-abs(abs(q.x)-23.)*.9)+exp(-abs(abs(q.x)-37.)*.9);
    outgoingLight=surface*ambient+warm*(.044*catchLight+.026*edge);
    if(gallery && floorY<.1) outgoingLight+=warm*(.068*lamps+.032*exp(-abs(liner+2.6)));
  }
  if ((abs(q.x) < 12. && abs(q.z) < 12. && q.y > 10. && q.y < 69.) ||
      (q.z > 15. && q.z < 35. && abs(q.y)<3.4 && surface.r > .14)) {
    vec3 eye = inverseTransformDirection(normalize(vViewPosition),viewMatrix);
    vec3 refl=reflect(-eye,n);
    float glint=pow(max(0.,dot(refl,normalize(vec3(.39,.24,.89)))),11.);
    float strip=pow(max(0.,dot(n,normalize(vec3(-.64,.12,.76)))),28.);
    outgoingLight=surface*vec3(1.,.92,.8)*(.09+pow(max(0.,dot(n,normalize(vec3(-.53,.61,.58)))),2.)*.86)
        +mix(surface,vec3(1.,.78,.5),.46)*(.96*glint+.42*strip+.13*edge);
  }
  #include <opaque_fragment>`,
  );
};
const interior = (shader: Shader) => {
  local(shader);
  shader.fragmentShader =
    `
 vec2 fixtureOffset(vec2 xz){
   if(xz.x < -3.) return vec2(mod(xz.x+3.,4.5)-2.25,abs(xz.y)-5.18);
   return vec2(mod(xz.x-1.955,4.7)-2.35,abs(xz.y)-4.96);
 }
 ` +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
 vec3 p=vEclipse-vec3(${eclipseRoom.join(',')});
 vec3 N=normalize(vFace);
 vec3 viewDir=normalize(vViewPosition);
 float fresnel=pow(1.-clamp(dot(normal,viewDir),0.,1.),3.);
 float distanceLamp=length(p-vec3(9.,2.,1.54));
 float lamp=1./(1.+distanceLamp*distanceLamp);
 vec3 aux=vec3(fixtureOffset(p.xz),p.y-2.21);
 float fixture=1./(.31+dot(aux,aux));
 float bounce=exp(-abs(p.y-.05)*2.)*(.54+.46*cos(4.3*p.z));
 float grain=fract(sin(dot(floor(p.xy*341.+p.z*129.),vec2(3.63,27.2)))*1437.4);
 vec3 warm=vec3(1.,.57,.23);
 vec3 tint=vec3(.13,.116,.111)+warm*(.104+.49*fixture+1.85*lamp+.12*bounce);
 float shade=.42+.63*abs(dot(N,normalize(vec3(.4,.83,.3))));
 float occlusion=1.-.4*exp(-abs(p.y)*3.9)-.23*exp(-abs(abs(p.z)-4.21)*3.);
 float ring=length(p.yz-vec2(${orreryAxisHeight.toFixed(1)},0.));
 if(abs(p.x-(${orreryMidX.toFixed(1)}))>${(16.5 - orreryMidX).toFixed(1)}){
   float ribLight=exp(-abs(ring-4.8)*1.32);
   float gasket=.62+.38*smoothstep(.003,.027,abs(fract(ring*6.)-.5));
   tint*=gasket*(1.+.83*ribLight);
 }
 float gold=step(.24,diffuseColor.r)*(1.-step(.6,diffuseColor.b));
 float reflection=pow(max(0.,dot(normal,normalize(viewDir+vec3(.45,.7,.62)))),26.);
 vec3 orb=p-vec3(10.63,1.94,.23);
 if(length(orb)<.157){
   vec3 gn=normalize(orb);
   reflection+=pow(max(0.,dot(gn,normalize(vec3(-.72,.59,.22)))),20.);
   shade=.3+.65*max(0.,gn.y)+.4*abs(gn.z);
   tint=warm*.86;
 }
 float trim=pow(max(0.,dot(normal,normalize(viewDir+vec3(-.71,.12,-.39)))),16.);
 outgoingLight=outgoingLight*.065+diffuseColor.rgb*tint*shade*(.79+.31*grain)*occlusion+
    vec3(1.,.63,.37)*(.041*fresnel+.026*lamp+(.128+gold*.47)*(reflection+trim*.5));
 if(p.y<.03&&abs(N.y)>.88){
   vec3 reflected=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
   vec2 reflectedLamp=p.xz+reflected.xz*2.18/max(.04,reflected.y);
   vec2 offset=fixtureOffset(reflectedLamp);
   float floorLamp=exp(-abs(offset.y)*.86-abs(offset.x)*1.85);
   float strip=.12*exp(-abs(abs(p.z)-3.36)*3.)+.067*exp(-abs(p.z-.72)*1.8);
   float foot=clamp(2.*abs(length((p.xz-vec2(10.,.92))*vec2(.65,1.))-1.48),0.,1.);
   outgoingLight=outgoingLight*(.42+.2*foot)+warm*(strip+.48*floorLamp)*(.39+.61*grain);
 }
 #include <opaque_fragment>`,
    );
};
const windowFinish: MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  shader.vertexShader =
    'varying vec2 pane;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n pane=vec2(position.y,abs(normal.z));',
    );
  shader.fragmentShader =
    'varying vec2 pane;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
     float alpha=.043;
     if(pane.y>.999){
       float edge=exp(-max(0.,${(eclipseRoom[1] + 3.7).toFixed(2)}-pane.x)*4.);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.55,.16),edge);
       alpha=.074+.34*edge;
     }
     diffuseColor.a*=alpha;`,
    );
};
export function EclipseStation({ session }: { session: FlightSession }) {
  const pieces = useMemo(eclipseGeometry, []);
  const pockets = useMemo(() => {
    function opening(floor: number) {
      const plane = new Vector4(0, 1, 0, floor + 4);
      return {
        floor,
        plane,
        metal: doorPocket(plane, stationElevatorFinish),
        light: doorPocket(plane),
      };
    }
    return { lower: opening(keel.y + keel.deck), upper: opening(eclipseRoom[1]) };
  }, []);
  const meshes = useRef<(Mesh | null)[]>([]);
  useFrame(() => {
    const time = session.renderWorld.time;
    for (let i = 0; i < pieces.length; i++) {
      const piece = pieces[i];
      const mesh = meshes.current[i];
      if (!mesh || !piece?.motion) continue;
      mesh.position.y =
        piece.motion === 'lift'
          ? eclipseCar(time) - keel.deck
          : 4.1 * eclipseDoor(time, piece.motion === 'upper');
      if (piece.motion !== 'lift') {
        const pocket = pockets[piece.motion];
        pocket.plane.w = pocket.floor + 4 - mesh.position.y;
      }
    }
  });
  useEffect(() => {
    let bytes = 0;
    for (const { geometry: g } of pieces) {
      bytes += g.index?.array.byteLength ?? 0;
      for (const a of Object.values(g.attributes)) bytes += a.array.byteLength;
    }
    const release = reserveVisualBytes(bytes);
    return () => {
      release?.();
      for (const p of pieces) p.geometry.dispose();
    };
  }, [pieces]);
  return (
    <>
      {pieces.map(({ name, material, geometry, motion }, i) => (
        <mesh
          key={geometry.uuid}
          name={name}
          ref={(mesh) => {
            meshes.current[i] = mesh;
          }}
        >
          <primitive attach="geometry" object={geometry} />
          {material === 'metal' || material === 'interior' ? (
            <meshStandardMaterial
              vertexColors
              side={DoubleSide}
              alphaHash
              metalness={0.24}
              roughness={0.43}
              onBeforeCompile={
                motion
                  ? motion === 'lift'
                    ? stationElevatorFinish
                    : pockets[motion].metal
                  : material === 'metal'
                    ? metal
                    : interior
              }
            />
          ) : material === 'shield' || material === 'truss' || material === 'pod' ? (
            <meshBasicMaterial
              vertexColors
              side={DoubleSide}
              alphaHash
              toneMapped={false}
              onBeforeCompile={finishes[material]}
            />
          ) : material === 'corona' ? (
            <meshBasicMaterial
              transparent
              depthWrite={false}
              forceSinglePass
              blending={AdditiveBlending}
              side={DoubleSide}
              toneMapped={false}
              onBeforeCompile={coronaFinish}
            />
          ) : material === 'glass' ? (
            <meshBasicMaterial
              vertexColors
              transparent
              depthWrite={false}
              forceSinglePass
              side={DoubleSide}
              onBeforeCompile={windowFinish}
            />
          ) : (
            <meshBasicMaterial
              vertexColors
              side={DoubleSide}
              alphaHash
              toneMapped={false}
              {...(motion && motion !== 'lift' ? { onBeforeCompile: pockets[motion].light } : {})}
            />
          )}
        </mesh>
      ))}
    </>
  );
}
