import { useEffect, useMemo } from 'react';
import { BackSide, Mesh } from 'three';
import type { ConstructionData } from '@/engine/stations/destination';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { useProductionAsset } from '@/features/assets/useProductionAsset';
import { LitShipAsset } from '@/features/spacecraft/components/ShipEffects';
import { brass, Fabricator, graphite, ivory, petrol, type Shop, silver } from './fabrication';

// A lab backdrop at finite distance, kept out of the system catalogue and flight authority.
const vertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vRay;
void main(){
 vRay=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 #include <logdepthbuf_vertex>
}`;
const fragment = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vRay;
uniform float night;
uniform float orbit;
uniform float tropical;
uniform float field;
float hash(vec2 p){
 vec3 a=fract(vec3(p.xyx)*.1031);
 a+=dot(a,a.yzx+33.33);
 return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
float fbm(vec2 p){
 float a=.5,r=0.;
 for(int i=0;i<5;i++){r+=a*noise(p);p=mat2(1.7,-1.2,1.2,1.7)*p;a*=.5;}
 return r;
}
void main(){
 #include <logdepthbuf_fragment>
 vec3 d=normalize(vRay);
 vec2 p=vec2(atan(d.x,-d.z),d.y);
 vec3 sun=normalize(vec3(-1.28,.315,-1.));
 float glare=pow(max(0.,dot(d,sun)),10.);
 vec3 sky=mix(vec3(.84,.47,.29),vec3(.041,.185,.63),smoothstep(.02,.42,d.y));
 vec2 stars=vec2(p.x,asin(d.y))*310.;
 float star=step(.994,hash(floor(stars)))*(1.-smoothstep(.02,.29,length(fract(stars)-.5)));
 vec3 space=vec3(.003,.008,.024)+vec3(.41,.69,1.)*star;
 if(orbit>.5){
 vec3 pole=normalize(vec3(-.32,-1.,-.33));
 vec3 east=normalize(cross(pole,vec3(0.,0.,1.)));
 float limb=dot(d,pole)-.435;
 vec2 globe=vec2(dot(d,east),dot(d,cross(east,pole)));
 float clouds=fbm(globe*10.+sin(globe.yx*12.)*.58);
 sky=space+vec3(.01,.35,1.75)*exp(-abs(limb)*66.);
 sky+=vec3(.21,.57,1.)*exp(-abs(limb)*280.);
 if(limb>0.)sky+=vec3(.004,.024,.094)+vec3(.13,.21,.37)*smoothstep(.44,.8,clouds)+vec3(1.4,.78,.26)*step(.73,fbm(globe*184.))*smoothstep(.08,.38,limb);
 }else{
 float cloud=fbm(p*vec2(8.,22.));
 vec3 dusk=vec3(1.,.455,.17);
 sky=mix(sky,vec3(.044,.30,.78),tropical*.75);
 vec3 vapour=mix(vec3(.33,.32,.46),vec3(1.,.84,.66),smoothstep(.49,.69,cloud));
 sky=mix(sky,vapour+glare*dusk*.94,smoothstep(.46,.625,cloud));
 float halo=distance(d,sun);
 sky+=(glare*.26+1.24*exp(-halo*7.)+8.*exp(-halo*64.))*dusk*(1.-tropical*.85);
 sky+=vec3(1.5,1.05,.79)*(1.-smoothstep(.014,.019,halo))*(1.-tropical);
 if(field>.5)sky=mix(sky,vec3(.69,.85,.98),.47);
 if(field<-.5)sky=mix(sky,vec3(.99,.31,.095),.61);
 sky=mix(sky,space+vec3(.027,.058,.13)*(1.-abs(d.y)),night);
 for(int i=0;i<3;i++){
 float layer=float(i);
 float ridge=.017+(.246-.085*layer)*fbm(vec2(p.x*9.+7.*layer,7.));
 if(d.y<ridge){
 float slope=fbm(vec2(p.x*73.+d.y*24.,d.y*56.));
 sky=mix(vec3(.26,.39,.56),vec3(.042,.174,.133),layer*.45)*(.57+slope*.78);
 sky+=vec3(.18,.19,.16)*smoothstep(.159,.3,d.y+slope*.056);
 sky=mix(sky,vec3(.64,.56,.52),(.18-.056*layer)*glare);
 sky+=vec3(.19,.084,.023)*glare*glare*(1.-tropical);
 if(field>.5)sky=mix(vec3(.124,.22,.33),vec3(.8,.92,1.),smoothstep(.3,.68,slope+.25*d.y))*(1.-layer*.18);
 if(field<-.5)sky=mix(vec3(.06,.029,.035),vec3(.39,.115,.056),slope)*(1.-layer*.2);
 sky*=1.-night*.89;
 }
 }
 if(d.y<-.028){
 vec2 wave=d.xz*(28./d.y);
 float ripples=mix(.5,noise(wave),smoothstep(.075,.32,-d.y)*.65);
 sky=mix(vec3(.012,.178,.274),vec3(.08,.425,.56),ripples);
 sky+=vec3(1.,.72,.43)*smoothstep(.58,.87,ripples)*pow(max(0.,dot(normalize(d.xz),normalize(sun.xz))),18.)*2.4;
 if(field>.5)sky=vec3(.59,.79,.96)*(.78+.36*ripples);
 if(field<-.5)sky=mix(vec3(.048,.019,.016),vec3(2.5,.31,.025),smoothstep(.59,.75,ripples));
 sky*=1.-night*.91;
 }
 }
 gl_FragColor=vec4(sky,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

function apron(shop: Shop) {
  const b = new Fabricator(shop);
  b.block('steel', graphite, -11, -1.06, -15.5, 17, 0.67, 32, 0.22);
  b.rod('steel', silver, -11, -0.685, -15.5, 5.63, 0.092);
  b.ring('guide', 0, -11, -0.616, -15.5, 5.4, 0.039);
  b.ring('lamp', 0, -11, -0.615, -15.5, 4.87, 0.023);
  for (let i = 0; i < 17; i++) {
    const x = -37 + Math.sin(i * 1.6) * 7,
      z = 12 - i * 4;
    const y = (1 + Math.cos(i * 4.3)) * 0.97 + 0.83;
    b.block('enamel', ivory, x, y * 0.5 - 1, z, 3, y + 1, 3.8, 0.14);
    b.block('steel', petrol, x, y - 0.98, z, 3.1, 0.38, 3.81);
  }
  b.rod('enamel', ivory, -19.2, 1, -27.8, 0.72, 8);
  for (const [y, r, h, color] of [
    [4.39, 1.25, 0.84, ivory],
    [4.92, 1.73, 0.27, brass],
    [5.49, 1.54, 0.95, petrol],
    [6.02, 1.8, 0.21, ivory],
    [6.28, 1.19, 0.44, graphite],
  ] as const)
    b.rod('enamel', color, -19.2, y, -27.8, r, h);
  b.ring('amber', 0, -19.2, 5.18, -27.8, 1.55, 0.078);
  b.rod('steel', graphite, -19.2, 7.12, -27.8, 0.05, 2);
  for (let i = 0; i < 12; i++) {
    const phi = (Math.PI * i) / 6;
    b.rod(
      'steel',
      ivory,
      -19.2 + Math.cos(phi) * 1.53,
      5.49,
      -27.8 + Math.sin(phi) * 1.53,
      0.042,
      1.21,
    );
  }
  if (shop.style === 'Port Helios') {
    for (const x of [-15, -16]) b.block('steel', brass, x, 4, -19.2, 0.32, 10, 0.34);
    b.block('steel', brass, -15.5, 9, -18, 1.5, 0.69, 12);
    b.block('steel', graphite, -15.5, 6.6, -15.5, 0.05, 4.6, 0.049);
    b.block('steel', brass, -15.5, 4.24, -15.5, 1.12, 0.28, 0.36);
  }
  return b.finish();
}

function LandingPad({ shop }: { shop: Shop }) {
  const pad = useMemo(() => apron(shop), [shop]);
  useEffect(
    () => () => {
      for (const m of pad.children) if (m instanceof Mesh) m.geometry.dispose();
    },
    [pad],
  );
  const lease = useProductionAsset(productionAsset('meridian-peregrine'));
  return (
    <>
      <primitive object={pad} dispose={null} />
      <mesh
        position={[-11, -0.615, -15.5]}
        rotation-x={-Math.PI / 2}
        material={shop.materials.shadow}
      >
        <planeGeometry args={[9, 8]} />
      </mesh>
      {lease.status === 'ready' && (
        <group position={[-11, 0.01, -15.5]} rotation-y={-0.28}>
          <LitShipAsset asset={lease.asset} lod={0} parked />
        </group>
      )}
    </>
  );
}

export function Outlook({
  shop,
  pad = true,
  environment,
}: {
  shop: Shop;
  pad?: boolean;
  environment: ConstructionData['environment'];
}) {
  const orbit = environment === 'orbit' || shop.style === 'Solara Orbital';
  const uniforms = useMemo(
    () => ({
      night: { value: shop.light === 'Daylight' ? 0 : 1 },
      orbit: { value: Number(orbit) },
      field: { value: environment === 'ice' ? 1 : environment === 'volcanic' ? -1 : 0 },
      tropical: { value: Number(shop.style === 'Pelagos Haven') },
    }),
    [shop, orbit, environment],
  );
  return (
    <>
      <mesh renderOrder={2}>
        <sphereGeometry args={[1850, 40, 24]} />
        <shaderMaterial
          side={BackSide}
          vertexShader={vertex}
          fragmentShader={fragment}
          uniforms={uniforms}
        />
      </mesh>
      {pad && !orbit && <LandingPad shop={shop} />}
    </>
  );
}
