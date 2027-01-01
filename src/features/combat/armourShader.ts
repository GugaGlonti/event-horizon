import { Matrix4, type MeshStandardMaterial, Vector3, Vector4 } from 'three';
import type { ImpactWeapon } from '@/engine/combat/combatTypes';

export const scarLimit = 6;

// Rim radius, penetration and aspect are relative to the impact footprint.
// The last field selects the material response in the shader.
export const armourProfiles = {
  pulse: { rim: 0.36, depth: 0.175, aspect: 1.08, kind: 0 },
  repeater: { rim: 0.27, depth: 0.13, aspect: 1.56, kind: 1 },
  arc: { rim: 0.38, depth: 0.11, aspect: 1.07, kind: 2 },
  rail: { rim: 0.294, depth: 0.253, aspect: 1.38, kind: 3 },
  missile: { rim: 0.43, depth: 0.175, aspect: 1.03, kind: 4 },
  battery: { rim: 0.41, depth: 0.18, aspect: 1.21, kind: 5 },
  flak: { rim: 0.29, depth: 0.16, aspect: 1.15, kind: 6 },
} satisfies Record<ImpactWeapon, { rim: number; depth: number; aspect: number; kind: number }>;

export class ArmourUniforms {
  readonly uScarCount = { value: 0 };
  readonly uFit = { value: Array.from({ length: scarLimit }, () => new Matrix4()) };
  readonly uPit = { value: Array.from({ length: scarLimit }, () => new Vector4()) };
  readonly uDrive = { value: Array.from({ length: scarLimit }, () => new Vector3()) };
  readonly uAlloy = { value: Array.from({ length: scarLimit }, () => new Vector4()) };
}

const common = /* glsl */ `
#define SCAR_LIMIT ${scarLimit}
uniform int uScarCount;
uniform vec4 uPit[SCAR_LIMIT],uAlloy[SCAR_LIMIT];
uniform vec3 uDrive[SCAR_LIMIT];
uniform mat4 uFit[SCAR_LIMIT];
varying vec3 vArmour;
float rnd2(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float grit2(vec2 p){
 vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(rnd2(a),rnd2(a+vec2(1,0)),f.x),mix(rnd2(a+vec2(0,1)),rnd2(a+1.),f.x),f.y);
}
float rimR(vec2 xy,vec4 par){
 float a=atan(xy.y,xy.x+1e-7);
 return length(xy)/par.x+.188*(grit2(xy*11.+par.z)-.5)+.086*(grit2(xy*26.-par.z)-.5)+.057*sin(7.*a+par.z)+.032*sin(15.*a+par.z);
}
float depthGate(vec3 q){
 return (1.-smoothstep(.20,.44,abs(q.z)))*(1.-smoothstep(.70,1.02,length(q.xy)));
}
`;
const displacement = /* glsl */ `
float displace(vec3 q,vec4 par,int kind){
 if(par.w<0.||length(q)>.78)return 0.;
 float d=rimR(q.xy,par);
 float bowl=(1.-smoothstep(.44,1.,d))*(1.-.21*d);
 float lip=exp(-pow(abs(d-1.026)*6.25,2.))*(.048+.255*pow(grit2(q.xy*9.+par.z),1.45));
 float twist=(grit2(q.xy*37.+par.z)-.5)*.045*(1.-smoothstep(.91,1.36,d));
 // Kinetic hits cut in, explosive hits peel a wider lip.
 if(kind==4||kind==5)lip*=1.38;
 if(kind==3)bowl=1.-smoothstep(.64,1.,d);
 if(kind==2)lip*=.46;
 return (lip-bowl+twist)*par.y*depthGate(q)*smoothstep(0.,.062,par.w);
}
`;
const finish = /* glsl */ `
void sear(vec3 q,vec4 par,vec3 hue,vec3 drive,inout vec3 base,inout float rough,inout float metal,inout vec3 glow,inout float bump,inout float weight,inout float cave,int kind){
 float age=par.w;
 if(age<0.||length(q)>1.16)return;
 vec2 p=q.xy;
 // Include depth on bevels to keep hot veins from stretching down a sidewall.
 p+=vec2(.31,-.23)*q.z;
 float seed=par.z,gate=depthGate(q);
 float d=length(vec2(rimR(p,par),q.z/par.x));
 float a=atan(p.y,p.x+1e-7);
 float rad=length(p);
 float grit=grit2(p*175.+seed)*.52+grit2(p*81.-seed)*.29+grit2(p*36.)*.19;
 float coarse=grit2(p*18.+seed);
 float smoke=grit2(p*5.-seed)*.53+coarse*.29+grit*.18;
 float angle=a*2.7+seed+grit2(p*10.)*.24+grit2(p*40.)*.06;
 float ray=abs(fract(angle)-.5);
 float fissure=(1.-smoothstep(.002,.021,ray))*(1.-smoothstep(1.02,1.42+smoke,d));
 // Arc burns fork across the paint. A flak pellet pits the nearby face.
 if(kind==2){
   float branch=abs(fract(a*1.41+seed+grit2(p*8.)*.68+grit2(p*33.)*.15)-.5);
   fissure=max(fissure,(1.-smoothstep(.004,.04,branch))*(1.-smoothstep(.59,.98,rad)));
 }
 float fragmentHeat=1.;
 if(kind==6 && rad>.32){
   vec2 cell=mat2(4.2,2.1,-2.1,4.2)*p+seed;
   vec2 id=floor(cell);
   vec2 centre=.21+.58*vec2(rnd2(id+19.),rnd2(id+37.));
   vec2 pit=fract(cell)-centre;
   float mass=rnd2(id+81.);
   float size=mix(.055,.175,mass);
   float offset=length(pit*vec2(1.14,.91))+(.5-grit)*.066;
   float chip=(1.-smoothstep(size*.31,size,offset))*step(.63,rnd2(id));
   d=mix(d,.19,chip);
   fragmentHeat=mix(1.,.14+.66*mass,step(.01,chip));
 }
 float crust=d+.32*(grit-.5)+.21*(coarse-.5);
 cave=max(cave,gate*(1.-smoothstep(.38,1.01,d)));
 float edge=exp(-abs(crust-1.)*7.);
 float charred=(1.-smoothstep(1.15,2.13,d+1.1*(smoke-.5)));
 float paintLoss=1.-smoothstep(1.04,1.20,crust-.24*grit2(p*53.));
 float core=1.-smoothstep(.54,.91,crust);
 float streak=grit2(vec2(atan(p.y,p.x+1e-7)*39.,rad*6.));
 float powder=(1.-smoothstep(.35,1.,rad+.39*(smoke-.5)))*(.28+.39*streak);
 float speck=smoothstep(.72,.79,grit)*charred;
 vec3 alloy=mix(vec3(.045,.054,.072),vec3(.54,.58,.61),pow(grit,2.7));
 vec3 black=vec3(.004,.0038,.0043)+.029*grit*grit;
 vec3 pit=mix(alloy,black,core);
 vec3 soot=mix(base,vec3(.014,.011,.014),clamp(powder+charred*.78,0.,.96));
 vec3 tint=mix(soot,pit,max(paintLoss,speck));
 tint=mix(tint,vec3(.21,.16,.12),edge*.28);
 tint*=1.-.74*core;
 tint=mix(tint,black,fissure);
 float coverage=clamp(charred+powder+paintLoss+fissure,0.,1.)*gate;
 base=mix(base,tint,gate);
 metal=mix(metal,mix(.08,.74,paintLoss*(1.-core)),coverage);
 rough=mix(rough,.91-.48*paintLoss*(1.-core)+.14*(grit-.5),coverage);
 float heat=exp(-age*(kind==5?.28:kind==1?.96:.48));
 float stream=exp(-abs(d-.855)*6.)*(.44+grit+coarse*.6);
 float lava=stream+edge*.77+fissure*.79+.35*core*grit+(.43*core+1.4*charred)*exp(-age*3.);
 if(kind==2)lava+=fissure*1.5;
 float energy=pow(lava*heat*fragmentHeat,1.33)*1.44;
 vec3 ember=vec3(energy*2.,pow(energy,1.48)*.35,pow(energy,2.)*.032);
 glow=glow*(1.-coverage)+gate*mix(ember,hue*energy*1.6,(kind==2?.96*exp(-age*.74):.9*exp(-age*3.1)));
 bump+=coverage*(grit*.0013+coarse*.003+edge*.0038-fissure*.005)*length(drive);
 weight=max(weight,coverage);
}
`;

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];
export function shadeArmour(
  shader: Shader,
  uniforms: ArmourUniforms,
  transform: Matrix4,
  refined: { value: boolean },
) {
  Object.assign(shader.uniforms, uniforms, { uPart: { value: transform }, uRefined: refined });
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
     uniform mat4 uPart;
     uniform bool uRefined;
     ${common}
     ${displacement}`,
    )
    .replace(
      '#include <project_vertex>',
      `
     vArmour=(uPart*vec4(transformed,1.)).xyz;
     if(uRefined){
       vec3 push=vec3(0.);
       for(int i=0;i<SCAR_LIMIT;i++){
         if(i>=uScarCount)break;
         vec3 q=(uFit[i]*vec4(vArmour,1.)).xyz;
         vec3 delta=uDrive[i]*displace(q,uPit[i],int(uAlloy[i].w));
         // Overlapping holes deepen without summing a stack of full craters.
         if(dot(delta,delta)>dot(push,push))push=delta;
       }
       transformed+=inverse(mat3(uPart))*push;
     }
     #include <project_vertex>`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
    ${common}
    ${finish}`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
    float relief=0.,weight=0.,cave=0.;
    vec3 plateFace=cross(dFdx(vArmour),dFdy(vArmour));
    for(int i=0;i<SCAR_LIMIT;i++){
      if(i>=uScarCount)break;
      vec3 q=(uFit[i]*vec4(vArmour,1.)).xyz;
      // Thin fins and wings have another painted surface close behind the hit.
      if(dot(plateFace,uDrive[i]) < -.52*length(plateFace)*length(uDrive[i]))continue;
      sear(q,uPit[i],uAlloy[i].rgb,uDrive[i],diffuseColor.rgb,roughnessFactor,metalnessFactor,totalEmissiveRadiance,relief,weight,cave,int(uAlloy[i].w));
    }
    vec3 dpdx=dFdx(-vViewPosition),dpdy=dFdy(-vViewPosition);
    vec3 fn=normalize(cross(dpdx,dpdy));
    vec3 dx=cross(dpdy,fn),dy=cross(fn,dpdx);
    vec3 grad=dx*dFdx(relief)+dy*dFdy(relief);
    vec3 changed=normalize(fn-grad/max(.0000001,dot(dpdx,dx)));
    if(weight>0.)normal=normalize(mix(normal,changed,weight));`,
    )
    .replace(
      '#include <opaque_fragment>',
      `outgoingLight=mix(outgoingLight,totalEmissiveRadiance,.77*cave);
    #include <opaque_fragment>`,
    );
}
