import { BufferAttribute, BufferGeometry, Sphere, Vector3 } from 'three';
import type { UrbanPlan } from '@/engine/planetary/urbanPlan';
import { streetIrradiance } from './streetIrradiance';
import { urbanGeometry } from './urbanGeometry';

// Transfer the indexed batches unchanged, including normalized byte attributes,
// precalculated bounds and the development inspector's component ranges.
export function bakeStreetDetail(plan: UrbanPlan, landmark: boolean, transfer: ArrayBuffer[]) {
  const shapes = urbanGeometry(plan, true, landmark);
  const mask = streetIrradiance(plan, shapes);
  transfer.push(mask.buffer);
  const meshes = shapes.map((shape) => {
    const { index, boundingSphere } = shape;
    if (!index || !boundingSphere) throw new Error('Missing indexed street geometry');
    const position = shape.getAttribute('position').array;
    const normal = shape.getAttribute('normal').array;
    const color = shape.getAttribute('color').array;
    const indices = index.array;
    for (const attr of [position, normal, color, indices]) {
      if (!(attr.buffer instanceof ArrayBuffer))
        throw new Error('Expected transferable street buffers');
      transfer.push(attr.buffer);
    }
    const { center, radius } = boundingSphere;
    return {
      position,
      normal,
      color,
      indices,
      center: center.toArray(),
      radius,
      userData: shape.userData,
    };
  });
  return { meshes, mask };
}

export type StreetDetail = ReturnType<typeof bakeStreetDetail>;

export function restoreStreetDetail({ meshes }: StreetDetail) {
  return meshes.map(({ position, normal, color, indices, center, radius, userData }) => {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new BufferAttribute(position, 3));
    shape.setAttribute('normal', new BufferAttribute(normal, 3, true));
    shape.setAttribute('color', new BufferAttribute(color, 3, true));
    shape.setIndex(new BufferAttribute(indices, 1));
    shape.boundingSphere = new Sphere(new Vector3().fromArray(center), radius);
    shape.userData = userData;
    return shape;
  });
}
