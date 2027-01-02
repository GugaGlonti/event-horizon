import { useFrame } from '@react-three/fiber';
import { type RefObject, useLayoutEffect, useState } from 'react';
import {
  type BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Mesh,
  type PerspectiveCamera,
  Vector3,
} from 'three';
import type { RenderOrigin } from '@/engine/world/RenderOrigin';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import { atmosphereRadius, celestialOrder, cloudBaseRadius, effectLayer } from './planetDepth';

interface View {
  renderWorld: SystemRuntime;
  origin: RenderOrigin;
}

// Retain the normal ordering between the wreck, smoke, sparks and additive lights
// within the one-metre tie break before the atmosphere coverage pass.
export function effectOrder(orbital: number, local: number) {
  return orbital ? orbital + local * 1e-10 : local;
}

function setCount(mesh: Mesh, count: number) {
  if (mesh instanceof InstancedMesh) mesh.count = count;
  else if (mesh.geometry instanceof InstancedBufferGeometry) mesh.geometry.instanceCount = count;
}

// These world-space batches are rebuilt every frame. Only allocate a second set
// of instance buffers if a single submission straddles the atmosphere. Share the
// live material, including its clock, and leave the simulation's effects intact.
class Split {
  readonly mesh: Mesh;
  private readonly attributes: [BufferAttribute, BufferAttribute][] = [];

  constructor(source: Mesh) {
    const geometry = source.geometry.clone();
    if (source instanceof InstancedMesh) {
      const copy = new InstancedMesh(geometry, source.material, source.instanceMatrix.count);
      this.attributes.push([source.instanceMatrix, copy.instanceMatrix]);
      if (source.instanceColor) {
        copy.instanceColor = new InstancedBufferAttribute(
          new Float32Array(source.instanceColor.array.length),
          3,
        );
        this.attributes.push([source.instanceColor, copy.instanceColor]);
      }
      this.mesh = copy;
    } else this.mesh = new Mesh(geometry, source.material);
    for (const [name, attr] of Object.entries(source.geometry.attributes)) {
      if (attr instanceof InstancedBufferAttribute)
        this.attributes.push([attr, geometry.getAttribute(name) as InstancedBufferAttribute]);
    }
    this.mesh.frustumCulled = false;
    source.add(this.mesh);
  }

  partition(source: Mesh, count: number, orbital: Uint8Array, totalFar: number) {
    for (const [input, output] of this.attributes) {
      let near = 0,
        far = 0;
      for (let i = 0; i < count; i++) {
        if (orbital[i]) output.copyAt(far++, input, i);
        else {
          if (near !== i) input.copyAt(near, input, i);
          near++;
        }
      }
      output.clearUpdateRanges();
      output.addUpdateRange(0, far * output.itemSize);
      output.needsUpdate = true;
    }
    setCount(source, count - totalFar);
    setCount(this.mesh, totalFar);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    if (this.mesh instanceof InstancedMesh) this.mesh.dispose();
  }
}

export class AtmosphericBatch {
  private split: Split | undefined;
  private orbital = new Uint8Array(0);
  private readonly centre = new Vector3();
  private readonly eye = new Vector3();
  private readonly point = new Vector3();
  private readonly end = new Vector3();

  update(
    mesh: Mesh,
    view: View,
    camera: Pick<PerspectiveCamera, 'position' | 'far'>,
    order: number,
    start?: string,
    finish?: string,
  ) {
    mesh.renderOrder = order;
    if (this.split) this.split.mesh.visible = false;
    const geometry = mesh.geometry;
    const count =
      mesh instanceof InstancedMesh
        ? mesh.count
        : geometry instanceof InstancedBufferGeometry
          ? geometry.instanceCount
          : 0;
    if (!count || !Number.isFinite(count)) return;
    const { renderWorld, origin } = view;
    const first = start ? geometry.getAttribute(start) : undefined;
    const last = finish ? geometry.getAttribute(finish) : undefined;
    const capacity = mesh instanceof InstancedMesh ? mesh.instanceMatrix.count : first?.count;
    if (!capacity) return;
    // The longest effect batches cover 60 km plus shot lengths. Reject
    // unrelated bodies once per batch instead of once for every spark.
    const reach = 65_000 + camera.position.length();
    let far = 0,
      behind = 0;
    for (const body of renderWorld.definition.bodies) {
      const radius = atmosphereRadius(body);
      if (!radius) continue;
      const position = renderWorld.positions.get(body.id);
      if (!position) continue;
      const centre = origin.toRender(position, this.centre);
      const eye = this.eye.subVectors(camera.position, centre);
      const distance = eye.length();
      if (Math.abs(distance - radius) > reach) continue;
      if (this.orbital.length < count) this.orbital = new Uint8Array(capacity);
      if (!far) this.orbital.fill(0, 0, count);
      const base = cloudBaseRadius(body, radius, distance);
      let layer: ReturnType<typeof effectLayer> = null;
      for (let i = 0; i < count; i++) {
        if (first) this.point.fromBufferAttribute(first, i);
        else if (mesh instanceof InstancedMesh)
          this.point.fromArray(mesh.instanceMatrix.array, i * 16 + 12);
        if (last) this.point.lerp(this.end.fromBufferAttribute(last, i), 0.5);
        const point = this.point.sub(centre);
        const pass = effectLayer(point.x, point.y, point.z, eye.x, eye.y, eye.z, radius, base);
        if (!pass) continue;
        if (layer !== 'orbital') layer = pass;
        if (!this.orbital[i]) far++;
        this.orbital[i] = 1;
      }
      if (layer) behind = Math.min(behind, celestialOrder(distance, camera.far, layer));
    }
    if (!far) return;
    const beforeSky = effectOrder(behind, order);
    if (far === count) {
      mesh.renderOrder = beforeSky;
      return;
    }
    this.split ??= new Split(mesh);
    this.split.partition(mesh, count, this.orbital, far);
    this.split.mesh.visible = true;
    this.split.mesh.renderOrder = beforeSky;
  }

  dispose() {
    this.split?.dispose();
    this.split = undefined;
  }
}

// Register after the producer's frame callback so every attribute is current.
export function useAtmosphericBatch(
  view: View,
  ref: RefObject<Mesh | null>,
  order: number,
  start?: string,
  finish?: string,
) {
  const [batch] = useState(() => new AtmosphericBatch());
  useLayoutEffect(() => () => batch.dispose(), [batch]);
  useFrame(({ camera }) => {
    if (ref.current) batch.update(ref.current, view, camera, order, start, finish);
  });
}
