import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import {
  EqualDepth,
  Matrix4,
  Mesh,
  type Object3D,
  Quaternion,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import type { VectorLike } from '@/engine/math/linear';
import { bodyRotation } from '@/engine/planetary/coordinates';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { InstrumentDisplay } from '@/features/flight/instrumentModes';

// Work in metres about a fixed point on the rotating body. Subtract the floating
// origin in doubles, before the GPU sees either the grid or its course vector.
export class VisionFrame {
  private readonly overlays = new Set<Mesh>();
  private enabled = false;
  set visible(next: boolean) {
    if (this.enabled === next) return;
    this.enabled = next;
    for (const mesh of this.overlays) mesh.visible = next;
  }
  get visible() {
    return this.enabled;
  }
  register(mesh: Mesh) {
    mesh.visible = this.enabled;
    this.overlays.add(mesh);
    return () => this.overlays.delete(mesh);
  }

  private readonly spin = new Quaternion();
  private readonly local = new Vector3();
  private readonly east = new Vector3();
  private readonly north = new Vector3();
  private readonly anchor = new Vector3();
  private readonly grid = new Matrix4();
  private readonly centre = new Vector3();
  readonly uniforms = {
    uGrid: { value: new Matrix4() },
    uCourse: { value: new Vector4() },
    uPilot: { value: new Vector3() },
  };

  update(
    body: CelestialDefinition,
    time: number,
    centre: VectorLike,
    origin: VectorLike,
    pilot: VectorLike,
    course: InstrumentDisplay['course'],
  ) {
    const { spin, local, east, north, anchor, grid, uniforms } = this;
    bodyRotation(body, time, spin).invert();
    local.subVectors(pilot, centre).applyQuaternion(spin).normalize();
    east.set(-local.z, 0, local.x);
    if (east.lengthSq() < 1e-12) east.set(0, 0, 1);
    east.normalize();
    north.crossVectors(east, local);
    if (anchor.dot(local) < 0.99) {
      anchor.copy(local);
      grid.makeBasis(east, north, local).transpose();
    }
    const transform = uniforms.uGrid.value;
    transform.makeRotationFromQuaternion(spin).premultiply(grid);
    this.centre.subVectors(origin, centre).applyMatrix4(transform);
    this.centre.z -= body.radius;
    transform.setPosition(this.centre);
    uniforms.uPilot.value.subVectors(pilot, origin).applyMatrix4(transform);
    const track = uniforms.uCourse.value;
    track.set(0, 0, 0, 0);
    if (course?.bearing != null) {
      const angle = (course.bearing * Math.PI) / 180;
      east
        .multiplyScalar(Math.sin(angle))
        .addScaledVector(north, Math.cos(angle))
        .transformDirection(grid);
      track.set(east.x, east.y, east.z, course.groundRange);
    }
  }
}

export const VisionContext = createContext<VisionFrame | null>(null);

// Draw after snow (2.5) and precipitation (2.8), before the route (4). Only
// fragments at the original surface depth survive, even inside a fitted deck.
export function SyntheticSurface({
  patch,
}: {
  patch?: { uMorph: { value: number }; uPatchOrigins: { value: Vector3[] } };
}) {
  const vision = useContext(VisionContext);
  const holder = useRef<Object3D>(null);
  useLayoutEffect(() => {
    const node = holder.current;
    const source = node?.parent;
    if (!vision || !node || !(source instanceof Mesh)) return;
    const grouped = Array.isArray(source.material);
    const base = grouped ? source.material[0] : source.material;
    if (!(base instanceof ShaderMaterial)) return;
    const material = new ShaderMaterial({
      vertexShader: base.vertexShader,
      fragmentShader: gridShader + base.fragmentShader,
      // Even when ocean colour uses the stencil shortcut, reproduce its analytical depth.
      defines: { ...base.defines, WATER_SHADE: false, SYNTHETIC_VISION: 1 },
      uniforms: { ...base.uniforms, ...vision.uniforms, ...patch },
      side: base.side,
      depthFunc: EqualDepth,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const overlay = new Mesh(source.geometry, grouped ? [material] : material);
    overlay.frustumCulled = source.frustumCulled;
    overlay.renderOrder = 3.5;
    const unregister = vision.register(overlay);
    node.add(overlay);
    return () => {
      unregister();
      node.remove(overlay);
      material.dispose();
    };
  }, [vision, patch]);
  return vision ? <object3D ref={holder} /> : null;
}

const gridShader = /* glsl */ `
  uniform mat4 uGrid;
  uniform vec3 uPilot;
  uniform vec4 uCourse;

  // Fade a subdivision before neighbouring lines merge on a foreshortened face.
  float wire(vec2 p, vec2 pixel, float spacing, float width) {
    vec2 gap=abs(fract(p/spacing+.5)-.5)*spacing/pixel;
    vec2 ink=(1.-smoothstep(vec2(width-.5),vec2(width+.5),gap))
       *(1.-smoothstep(vec2(.045),vec2(.18),pixel/spacing));
    return max(ink.x,ink.y);
  }
  vec4 visionGrid(vec3 world, bool water) {
    vec3 point=(uGrid*vec4(world,1.)).xyz;
    vec3 delta=point-uPilot;
    vec2 pixel=max(fwidth(point.xy),vec2(.001));
    float range=length(delta);
    float spacing=water?80.:40.;
    float fine=wire(point.xy,pixel,spacing,.56);
    float major=wire(point.xy,pixel,spacing*4.,.78);
    float farGrid=wire(point.xy,pixel,spacing*16.,.85);
    float ink=max(fine*.50,max(major*.74,farGrid*.82));
    // Keep a subtle silhouette when the last rows disappear at a crest.
    vec3 tint=water?vec3(.11,.76,1.):vec3(.23,1.,.60);
    float alpha=water?.17:.09;
    if(water) {
      float dash=abs(fract((point.x+point.y)/20.)-.5);
      ink*=mix(.12,1.,smoothstep(.10,.18,dash));
    }
    float along=dot(delta,uCourse.xyz);
    float lateral=abs(dot(delta.xy,vec2(-uCourse.y,uCourse.x)));
    float aa=max(.12,fwidth(lateral));
    float stripe=1.-smoothstep(1.+aa,1.+2.5*aa,lateral);
    if (along>8. && along<uCourse.w && fract(along/56.)<.65) {
      tint=mix(tint,vec3(1.,.75,.28),stripe);
      ink=max(ink,.94*stripe);
    }
    float horizon=max(6000.,abs(uPilot.z)*4.);
    float fade=1.-smoothstep(horizon*.66,horizon,range);
    return vec4(tint, max(alpha,ink)*fade*smoothstep(3.,16.,range));
  }
`;
