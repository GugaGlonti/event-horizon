import { Color, Vector3 } from 'three';
import { isCapital } from '@/engine/combat/capital';
import type { CombatShip, ImpactWeapon, Projectile } from '@/engine/combat/combatTypes';
import { COMBAT_ENTITY_LIMITS } from '@/engine/combat/config';
import { fittedGun } from '@/engine/combat/weapons';

function signature(tint: string, length: number, width: number, style = 0) {
  return { color: new Color(tint), length, width, style };
}

export const signatures = {
  pulse: signature('#29ff9b', 5.8, 0.78),
  repeater: signature('#1ebfff', 8.4, 0.51),
  arc: signature('#b052ff', 7.4, 1.34, 1),
  hostile: signature('#ff4c29', 5.9, 0.8),
  turret: signature('#ff6934', 38, 4.6),
  battery: signature('#6affdf', 38, 4.6),
  flak: signature('#ff9224', 3.9, 0.48),
  missile: signature('#ff9b3b', 5.6, 1.1, 1),
  rail: signature('#5fc9ff', 0, 0, 2),
};

export function impactSignature(weapon: ImpactWeapon, team: CombatShip['team']) {
  if (team === 'hostile' && weapon === 'battery') return signatures.turret;
  if (team === 'hostile' && weapon === 'pulse') return signatures.hostile;
  return signatures[weapon];
}

export function gunSignature(
  id: string,
  team: CombatShip['team'],
  fit?: CombatShip['config']['fit'],
) {
  return impactSignature(isCapital(id) ? 'battery' : fittedGun(fit), team);
}
export function shotSignature(shot: Projectile, owner?: CombatShip) {
  if (shot.kind !== 'gun') return signatures[shot.kind];
  if (shot.gun) return impactSignature(shot.gun, shot.team);
  return gunSignature(shot.owner, shot.team, owner?.config.fit);
}

export const trailSlots = 32,
  trailSteps = 12;
export const impactBudget = 1792;
export const ribbonCapacity =
  impactBudget +
  COMBAT_ENTITY_LIMITS.projectiles * 2 +
  trailSlots * trailSteps +
  COMBAT_ENTITY_LIMITS.tracers * 32 +
  COMBAT_ENTITY_LIMITS.ships +
  COMBAT_ENTITY_LIMITS.events * 2;

/** Logical samples survive render origin changes, including across snapshot replacement. */
export class MissileWake {
  id = -1;
  count = 0;
  private first = 0;
  private readonly history = Array.from({ length: trailSteps }, () => new Vector3());
  private readonly times = new Float64Array(trailSteps);
  updated = -1;

  track(id: number, position: Vector3, time: number) {
    const previous = this.history[this.first];
    const dt = time - (this.times[this.first] ?? 0);
    if (
      id !== this.id ||
      dt < 0 ||
      dt > 0.16 ||
      !previous ||
      previous.distanceToSquared(position) > 200 ** 2
    ) {
      this.count = 0;
      this.id = id;
    } else if (dt < 0.018) return;
    this.first = (this.first + 1) % trailSteps;
    this.history[this.first]?.copy(position);
    this.times[this.first] = time;
    this.count = Math.min(this.count + 1, trailSteps);
  }

  read(age: number, target: Vector3) {
    const p = this.history[(this.first + trailSteps - age) % trailSteps];
    if (!p || age >= this.count) return false;
    target.copy(p);
    return true;
  }
}

export class WeaponRibbons {
  readonly head = new Float32Array(ribbonCapacity * 4);
  readonly tail = new Float32Array(ribbonCapacity * 4);
  readonly tint = new Float32Array(ribbonCapacity * 4);
  count = 0;
  // Style 0 pulse, 1 arc/plume, 2 continuous trail, 3 flare.
  write(a: Vector3, b: Vector3, width: number, color: Color, power: number, style = 0) {
    if (this.count >= ribbonCapacity || power <= 0.001 || width <= 0) return;
    const k = 4 * this.count++;
    a.toArray(this.tail, k);
    this.tail[k + 3] = width;
    b.toArray(this.head, k);
    this.head[k + 3] = style;
    color.toArray(this.tint, k);
    this.tint[k + 3] = power;
  }
}

export const ribbonVertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aTail,aHead,aTint;
  varying vec2 vUV;
  varying vec4 vTint;
  varying float vMode;
  void main(){
    vec3 a=(modelViewMatrix*vec4(aTail.xyz,1.)).xyz;
    vec3 b=(modelViewMatrix*vec4(aHead.xyz,1.)).xyz;
    float mode=aHead.w;
    float radius=aTail.w;
    vec3 p;
    vUV=position.xy;vTint=aTint;vMode=mode;
    if(mode>2.5){
      p=b;
      p.xy+=position.xy*radius;
      vTint.a*=smoothstep(.36,1.5,-p.z);
    }else{
      // Clip segments crossing the near plane before computing projected directions.
      if(a.z>-.08&&b.z>-.08){gl_Position=vec4(0.,0.,2.,1.);return;}
      if(a.z>-.08)a=mix(a,b,(-.08-a.z)/(b.z-a.z));
      if(b.z>-.08)b=mix(b,a,(-.08-b.z)/(a.z-b.z));
      vec2 along=b.xy*a.z-a.xy*b.z;
      float len=length(along);
      along=len<.000001?vec2(1.,0.):-along/len;
      p=mix(a,b,position.x*.5+.5);
      // The minimum visible width is in screen space. Magnifying a distant
      // fight must not turn each subpixel round into a ship-sized flare.
      float pixelScale=min(1.,1.66/projectionMatrix[1][1]);
      float r=max(radius,-p.z*pixelScale*(mode>1.5?.0024:.0036));
      vec2 across=vec2(-along.y,along.x);
      float face=1.-smoothstep(.0001,.05,len/max(.01,a.z*b.z));
      p.xy+=across*position.y*r;
      if(mode<1.5)p.xy+=along*position.x*r*face;
      vTint.a*=smoothstep(.16,1.15,-p.z);
    }
    gl_Position=projectionMatrix*vec4(p,1.);
    #include <logdepthbuf_vertex>
  }`;
export const ribbonFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec2 vUV;
  varying vec4 vTint;
  varying float vMode;
  uniform float uClock;
  void main(){
    #include <logdepthbuf_fragment>
    float core,alpha;
    if(vMode>2.5){
      float d=length(vUV);
      core=exp(-92.*d*d);
      alpha=core+.48*exp(-8.*d*d)+.18*exp(-32.*abs(vUV.y))*(1.-abs(vUV.x));
    }else{
      float t=vUV.x*.5+.5;
      float w=.28+.73*pow(max(0.,sin(3.14159*pow(t,1.8))),.56);
      float edge=smoothstep(.0,.36,t)*(1.-smoothstep(.82,1.,t));
      if(vMode>1.5){w=1.;edge=1.;}
      else if(vMode>.5)w*=1.+.14*sin(16.*t+uClock*36.)+.11*sin(28.*t-uClock*23.);
      float q=abs(vUV.y)/w;
      core=exp(-82.*q*q);
      alpha=(core*.95+exp(-12.*q*q)*.68+exp(-4.*q*q)*.33)*edge;
      if(vMode>.5&&vMode<1.5){
        float arc=abs(vUV.y-.28*sin(18.*t+uClock*26.)*sin(t*3.14159));
        alpha+=.67*exp(-74.*arc)*edge;
      }
    }
    alpha*=vTint.w;
    if(alpha<.005)discard;
    gl_FragColor=vec4(mix(vTint.rgb,vec3(1.),.96*core),min(1.,alpha));
    #include <colorspace_fragment>
  }`;
