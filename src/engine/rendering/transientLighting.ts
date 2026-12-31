import { type Color, type Vector3, Vector4 } from 'three';

const capacity = 6;
/** Fixed-size render-space light list shared by hulls, fittings and cockpit metal.
 * No global point lights, shadow maps or per-shot shader permutations. */
export class TransientLighting {
  readonly uFlashCount = { value: 0 };
  readonly uFlashPoint = { value: Array.from({ length: capacity }, () => new Vector4()) };
  readonly uFlashPower = { value: Array.from({ length: capacity }, () => new Vector4()) };
  private readonly score = new Float32Array(capacity);
  private eyeX = 0;
  private eyeY = 0;
  private eyeZ = 0;

  begin(eye: Vector3) {
    this.eyeX = eye.x;
    this.eyeY = eye.y;
    this.eyeZ = eye.z;
    this.uFlashCount.value = 0;
  }

  offer(point: Vector3, color: Color, radius: number, power: number) {
    if (power < 0.002 || radius <= 0) return;
    const distance =
      (point.x - this.eyeX) ** 2 + (point.y - this.eyeY) ** 2 + (point.z - this.eyeZ) ** 2;
    const rank = power / (1 + distance / (radius * radius));
    if (!Number.isFinite(rank) || rank < 0.000001) return;
    let index = this.uFlashCount.value;
    if (index === capacity) {
      index = 0;
      for (let i = 1; i < capacity; i++)
        if ((this.score[i] ?? 0) < (this.score[index] ?? 0)) index = i;
      if ((this.score[index] ?? 0) >= rank) return;
    } else this.uFlashCount.value++;
    this.score[index] = rank;
    this.uFlashPoint.value[index]?.set(point.x, point.y, point.z, 1 / (radius * radius));
    this.uFlashPower.value[index]?.set(color.r, color.g, color.b, power);
  }
}

export const transientShader = /* glsl */ `
uniform int uFlashCount;
uniform vec4 uFlashPoint[${capacity}],uFlashPower[${capacity}];
vec3 reflectedFlash(vec3 position,vec3 n,vec3 viewDir,vec3 base,float rough){
  vec3 radiance=vec3(0.);
  for(int i=0;i<${capacity};i++){
    if(i>=uFlashCount) break;
    vec3 delta=uFlashPoint[i].xyz-position;
    float d2=dot(delta,delta);
    float falloff=max(0.,1.-d2*uFlashPoint[i].w);
    if(falloff<=0.)continue;
    vec3 dir=delta*inversesqrt(max(d2,.00001));
    float exposure=.20+.8*max(0.,dot(n,dir));
    float shine=pow(max(0.,dot(reflect(-dir,n),viewDir)),mix(36.,5.,rough));
    radiance+=uFlashPower[i].rgb*uFlashPower[i].a*falloff*falloff*
      ((base+.065)*exposure+shine*(1.-rough*.7)*.34);
  }
  return radiance/(1.+radiance*.48);
}`;
