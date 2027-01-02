import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { LightningStrike } from '@/engine/planetary/lightning';
import { seededRandom } from '@/engine/planetary/seededRandom';

const steps = 32;
const forks = 5;
const branchSteps = 8;
const vertices = (steps + forks * branchSteps) * 6;

function pointAt(path: Vector3[], index: number) {
  const point = path[index];
  if (!point) throw Error('Invalid bolt subdivision');
  return point;
}

/** One reusable strip of camera-facing segments, in metres relative to the cloud end. */
export class LightningBolt extends BufferGeometry {
  private readonly points = Array.from({ length: steps + 1 }, () => new Vector3());
  private readonly branch = Array.from({ length: branchSteps + 1 }, () => new Vector3());
  private readonly position = new BufferAttribute(new Float32Array(vertices * 3), 3);
  private readonly direction = new BufferAttribute(new Float32Array(vertices * 3), 3);
  private readonly edge = new BufferAttribute(new Float32Array(vertices * 2), 2);
  private readonly delta = new Vector3();
  private previous = '';

  constructor() {
    super();
    this.setAttribute('position', this.position);
    this.setAttribute('axis', this.direction);
    this.setAttribute('edge', this.edge);
  }

  update(event: LightningStrike) {
    if (event.id === this.previous) return;
    this.previous = event.id;
    const random = seededRandom(event.seed || 1);
    let vertex = 0;
    const trace = (path: Vector3[], width: number) => {
      const n = path.length - 1;
      for (let span = n; span > 1; span /= 2) {
        for (let i = 0; i < n; i += span) {
          const a = pointAt(path, i),
            b = pointAt(path, i + span);
          const jitter = 0.32 * a.distanceTo(b);
          const mid = pointAt(path, i + span / 2).lerpVectors(a, b, 0.5);
          mid.x += (random() - 0.5) * jitter;
          mid.y += (random() - 0.5) * jitter;
          mid.z += (random() - 0.5) * jitter;
        }
      }
      for (let i = 0; i < n; i++) {
        const a = pointAt(path, i),
          b = pointAt(path, i + 1);
        const d = this.delta.subVectors(b, a);
        for (let k = 0; k < 6; k++) {
          const point = k === 0 || k === 1 || k === 4 ? a : b;
          this.position.setXYZ(vertex, point.x, point.y, point.z);
          this.direction.setXYZ(vertex, d.x, d.y, d.z);
          this.edge.setXY(
            vertex++,
            k === 0 || k === 2 || k === 3 ? -1 : 1,
            width * (1 - (0.55 * i) / n),
          );
        }
      }
    };
    const end = pointAt(this.points, steps).copy(event.end).sub(event.start);
    trace(this.points, 1);
    const spread = end.length() * 0.35;
    for (let i = 0; i < forks; i++) {
      const root = pointAt(this.points, 2 + i * 5 + Math.floor(random() * 5));
      pointAt(this.branch, 0).copy(root);
      pointAt(this.branch, branchSteps)
        .set(random() - 0.5, random() - 0.5, random() - 0.5)
        .multiplyScalar(spread)
        .add(root)
        .addScaledVector(end, 0.12);
      trace(this.branch, 0.42);
    }
    this.position.needsUpdate = this.direction.needsUpdate = this.edge.needsUpdate = true;
  }
}

export const boltVertex = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 axis;
attribute vec2 edge;
varying vec2 vEdge;
void main(){
  vec4 point=modelViewMatrix*vec4(position,1.);
  vec3 direction=mat3(modelViewMatrix)*axis;
  vec2 normal2=normalize(vec2(-direction.y,direction.x)+vec2(.00001));
  point.xy+=normal2*edge.x*edge.y*max(1.,-point.z)*.014;
  vEdge=edge;
  gl_Position=projectionMatrix*point;
  #include <logdepthbuf_vertex>
}`;
export const boltFragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uPulse;
varying vec2 vEdge;
void main(){
  #include <logdepthbuf_fragment>
  float d=abs(vEdge.x);
  vec3 light=vec3(.29,.50,1.)*exp(-4.*d)+vec3(1.,1.,1.15)*exp(-85.*d*d);
  gl_FragColor=vec4(light,uPulse*sqrt(vEdge.y));
  #include <colorspace_fragment>
}`;
