import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  DoubleSide,
  type MeshBasicMaterial,
  type MeshStandardMaterial,
} from 'three';
import type { SurfaceLight } from '@/engine/rendering/surfaceLighting';
import {
  eclipseDeck,
  eclipseRoom,
  listeningDome,
  orreryAxisHeight,
  orreryMidX,
  structuralPod,
} from '@/engine/stations/eclipse';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';
import { coronaFinish, shieldFinish, trussFinish } from './eclipseFinish';
import { eclipseGeometry } from './eclipseGeometry';
import { podFinish } from './eclipsePodFinish';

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

  float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),4.);
  vec3 surface=diffuseColor.rgb;
  float noise=fract(sin(dot(floor((p.xy+p.z*vec2(.31,.77))*286.),vec2(33.54,17.92)))*1234.13);
  vec3 uv=abs(n);
  vec2 panel=uv.x>.75?p.zy:(uv.y>.75?p.xz:p.xy);
  vec2 seam=abs(fract(panel/vec2(4.5,2.7)+.5)-.5);
  float relief=smoothstep(.005,.024,min(seam.x,seam.y));
  float brush=mix(relief,1.,smoothstep(.013,.24,length(fwidth(panel))));
  float catchLight=pow(max(0.,dot(normal,normalize(normalize(vViewPosition)+vec3(.35,.68,.5)))),18.);
  outgoingLight*=vec3(1.,.839,.65)*(.94+.12*noise)*(.67+.33*brush);
  vec3 q = p - vec3(${eclipseDeck.mastX}, ${eclipseDeck.y}, ${eclipseDeck.mastZ});
  // Preserve the contrast of the matte flight deck and inset stencils in sunlight.
  if(q.z< -24. && p.x<0. && uv.y>.99 && surface.r<.08){
    outgoingLight*=.8+.2*brush;
  }
  // Warm the structural pod and recessed side frames from their strip lights.
  float floorY=p.y-(${eclipseRoom[1].toFixed(1)});
  float liner=abs(q.z)-${structuralPod.side.toFixed(2)};
  bool gallery=abs(q.x)<38.2 && liner<0.2;
  vec2 section=vec2(floorY-${orreryAxisHeight.toFixed(1)}, q.z-${eclipseDeck.roomZ.toFixed(1)});
  bool aft=q.x< -3. && q.x> -39. && dot(section,section)<64.;
  if((gallery || aft) && floorY>-.33 && floorY<6.7){
    float wash=exp(-abs(floorY-3.84)*2.1)+.32*exp(-abs(floorY-.33)*3.);
    vec3 warm=vec3(1.,.61,.3);
    vec3 ambient=vec3(.142,.116,.099)+warm*(.108+.36*wash+.078*noise);
    float lamps=exp(-abs(abs(q.x)-7.)*.9)+exp(-abs(abs(q.x)-23.)*.9)+exp(-abs(abs(q.x)-37.)*.9);
    surfaceSpill=surface*ambient+warm*(.044*catchLight+.026*edge);
    if(gallery && floorY<.1) {
      vec2 tile=abs(fract(q.xz/2.5+.5)-.5);
      float joint=smoothstep(.002,.009,min(tile.x,tile.y));
      float pool=exp(-abs(q.z)*.22);
      float table=length(q.xz-vec2(17.69,-.6));
      float shadow=smoothstep(1.4,2.9,table)*smoothstep(1.,2.8,length((q.xz+vec2(23.,.8))*vec2(.72,1.)));
      surfaceSpill=(.76+.24*joint)*(.43+.57*shadow)*(surfaceSpill+
        warm*(.055+.065*lamps+.032*exp(-abs(liner+2.6))+.052*pool));
    }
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
 if(p.z < -30. || p.x < -3.){
   tint=vec3(.39,.34,.31)+warm*(.28+fixture*.62);
   shade=.67+.58*abs(dot(N,normalize(vec3(.4,.83,.3))));
 }
 if(p.z > -30. && abs(p.x-(${orreryMidX.toFixed(1)}))>${(16.5 - orreryMidX).toFixed(1)}){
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
 if(p.y<.03&&abs(N.y)>.88&&p.z > -30.){
   vec3 reflected=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
   vec2 reflectedLamp=p.xz+reflected.xz*2.18/max(.04,reflected.y);
   vec2 offset=fixtureOffset(reflectedLamp);
   float floorLamp=exp(-abs(offset.y)*.86-abs(offset.x)*1.85);
   float strip=.12*exp(-abs(abs(p.z)-3.36)*3.)+.067*exp(-abs(p.z-.72)*1.8);
   float foot=clamp(2.*abs(length((p.xz-vec2(10.,.92))*vec2(.65,1.))-1.48),0.,1.);
   outgoingLight=outgoingLight*(.42+.2*foot)+warm*(strip+.48*floorLamp)*(.39+.61*grain);
 }
 // Radial seams, stitched liner, and the signal trace share the actual dome axis.
 vec2 dome=p.xz-vec2(${listeningDome.x},-${eclipseDeck.roomZ}.);
 if(dome.x<25.5 && p.z< -25.){
   float radius=length(dome);
   float sector=atan(dome.y,dome.x)*(${listeningDome.panes}./6.2831853);
   float arc=abs(fract(sector)-.5)*radius*.31416;
   float halo=exp(-radius*.15);
   if(p.y>7.85 && diffuseColor.g>.47){
     float quiltArc=abs(fract(sector*5.)-.5)*radius*.06283;
     float seam=min(abs(fract(radius*.68)-.5)*1.47,quiltArc);
     float quilt=.66+.24*smoothstep(.002,.034,seam)+.1*smoothstep(.025,.54,seam);
     outgoingLight=vec3(1.,.736,.486)*(.27+.91*halo)*quilt*(.71+.29*smoothstep(.05,.7,arc))*(.91+.13*grain);
   } else if(p.y<.04 && abs(N.y)>.9){
     float ringSeam=abs(fract(radius/5.+.5)-.5)*5.;
     float bevel=smoothstep(.008,.04,min(ringSeam,arc));
     float glow=.22*exp(-abs(radius-24.)*.84)+.19*halo;
     glow+=.033*cos(sector*6.28318)*smoothstep(8.,23.,radius);
     float desk=length(max(abs(dome-vec2(0.,-17.5))-vec2(5.,1.),0.));
     float seat=length(max(abs(dome-vec2(-11.5,17.7))-vec2(2.6,.6),0.));
     glow+=.32*exp(-length(dome-vec2(-14.86,17.46))*.67);
     glow+=.13*exp(-abs(desk-2.5)*1.4);
     float shadow=.44+.56*smoothstep(.04,1.9,min(desk,seat));
     float contact=smoothstep(4.5,6.1,radius);
     outgoingLight=(vec3(.112,.084,.061)+warm*glow)*(.52+.48*bevel)*(.92+.11*grain)*(.39+.61*contact)*shadow;
   } else if(p.y>1.233 && p.y<1.244 && radius<4.46){
     float grid=min(arc,abs(fract(radius*1.35+.5)-.5)*.74);
     float u=dot(dome,vec2(.72,-.694));
     float wave=.31*u+.07*sin(33.*u)+.09*sin(71.*u)+.54*pow(abs(sin(4.1*u)),26.)*cos(11.*u);
     float trace=abs(wave-dot(dome,vec2(.694,.72)));
     outgoingLight=vec3(.017,.077,.085)+warm*(.27*(1.-smoothstep(.007,.032,grid))+
       1.65*exp(-trace*16.));
   }
 }
 #include <opaque_fragment>`,
    );
};
const windowFinish: MeshBasicMaterial['onBeforeCompile'] = (shader) => {
  shader.vertexShader =
    'varying vec3 pane;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n pane=vec3(position.y,abs(normal.z),abs(normal.y));',
    );
  shader.fragmentShader =
    'varying vec3 pane;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
     float alpha=pane.z>.999?.43:.043;
     if(pane.y>.999){
       float edge=exp(-max(0.,${(eclipseRoom[1] + 3.7).toFixed(2)}-pane.x)*4.);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.55,.16),edge);
       alpha=.074+.34*edge;
     }
     diffuseColor.a*=alpha;`,
    );
};
export function EclipseStation({ incident }: { incident: SurfaceLight }) {
  const pieces = useMemo(eclipseGeometry, []);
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
      {pieces.map(({ name, material, geometry }) => (
        <mesh
          key={geometry.uuid}
          name={name}
          userData={{ starCaster: ['metal', 'shield', 'pod', 'truss'].includes(material) ? 2 : 0 }}
        >
          <primitive attach="geometry" object={geometry} />
          {material === 'metal' || material === 'interior' ? (
            <meshStandardMaterial
              vertexColors
              side={DoubleSide}
              alphaHash
              metalness={0.24}
              roughness={0.43}
              onBeforeCompile={material === 'metal' ? metal : interior}
            />
          ) : material === 'shield' || material === 'truss' || material === 'pod' ? (
            <meshStandardMaterial
              vertexColors
              side={DoubleSide}
              alphaHash
              roughness={material === 'shield' ? 0.66 : 0.39}
              metalness={0.24}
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
              onBeforeCompile={(shader, renderer) => {
                shader.uniforms.uStarIntensity = incident.uStarIntensity;
                shader.uniforms.uStarDirection = incident.uStarDirection;
                coronaFinish(shader, renderer);
              }}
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
            <meshBasicMaterial vertexColors side={DoubleSide} alphaHash toneMapped={false} />
          )}
        </mesh>
      ))}
    </>
  );
}
