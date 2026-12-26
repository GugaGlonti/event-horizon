import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StationDefinition } from '@/engine/stations/stationTypes';

const open = new Color('#56fff3'),
  busy = new Color('#ff833a'),
  assigned = new Color('#a6ff6a');

// A single draw includes deck paint, signal bars and the hangar frame. Only
// signal vertices change color when authority grants or releases a lease.
export function berthMarkings(station: StationDefinition) {
  const parts: BufferGeometry[] = [];
  const rotation = new Quaternion(),
    offset = new Vector3();
  let vertices = 0;
  function add(source: BufferGeometry, paint: Color) {
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    geometry.applyQuaternion(rotation).translate(offset.x, offset.y, offset.z);
    const count = geometry.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) paint.toArray(colors, 3 * i);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    parts.push(geometry);
    vertices += count;
  }
  const ivory = new Color('#e3ebd7'),
    amber = new Color('#ffac46'),
    steel = new Color('#162637');
  const lamps = station.ports.map((port, index) => {
    rotation.fromArray(port.orientation);
    offset.fromArray(port.position);
    const hangar = port.kind === 'hangar',
      surface = port.kind === 'surface';
    const y = (port.kind === 'external' ? -9 : -6) + 0.14;
    const radius = surface ? 29 : 19;
    const stripe = (x: number, z: number, w: number, d: number, paint: Color) =>
      add(new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y + 0.045, z), paint);
    add(
      new RingGeometry(0, radius + 4, 8, 1, Math.PI / 8).rotateX(-Math.PI / 2).translate(0, y, 0),
      steel,
    );
    for (let i = 0; i < 8; i++) {
      add(
        new RingGeometry(radius - 1.7, radius, 6, 1, (i * Math.PI) / 4 + 0.06, 0.665)
          .rotateX(-Math.PI / 2)
          .translate(0, y + 0.04, 0),
        i % 2 ? ivory : amber,
      );
    }
    for (let i = 0; i <= index; i++) stripe((i - index * 0.5) * 4, 0, 2.4, 12, ivory);
    for (const side of [-1, 1]) {
      stripe(side * (radius + 4), 0, 1.3, 2 * radius + 8, amber);
      for (let i = 0; i < 5; i++) stripe(side * (radius + 6), i * 6 - 12, 1.7, 3, ivory);
      if (surface) {
        // Paint on the apron only. The approach corridor stays physically empty.
        for (let i = 0; i < 3; i++) {
          add(
            new PlaneGeometry(14, 1.7)
              .rotateX(-Math.PI / 2)
              .rotateY(-side * 0.48)
              .translate(side * 6.4, y + 0.05, 34 + i * 5),
            i === 0 ? amber : ivory,
          );
        }
        stripe(side * 44, 0, 2.4, 92, amber);
        for (let i = 0; i < 8; i++) stripe(side * 40, 7 + i * 5, 4, 1.6, ivory);
      }
      if (hangar) {
        for (let i = 0; i < 7; i++) {
          const z = 145 - i * 36;
          add(new BoxGeometry(1.8, 96, 4).translate(side * 84, 49, z), steel);
          add(new BoxGeometry(1.9, 39, 2).translate(side * 83.8, 58, z + 2), ivory);
          add(new BoxGeometry(5, 2, 4).translate(side * 69, 102, z), amber);
          stripe(side * 15, z, 1.6, 16, amber);
        }
        add(new BoxGeometry(2, 2, 280).translate(side * 78, 99, 20), open);
      }
    }
    if (hangar) {
      // Service hatch flush against the rear bulkhead, clear of the flight corridor.
      const hatch = (inner: number, outer: number, depth: number, paint: Color) =>
        add(
          new RingGeometry(inner, outer, 8, 1, Math.PI / 8).translate(0, 42, -160 + depth),
          paint,
        );
      hatch(0, 40, 0.22, steel);
      hatch(32, 34, 0.3, amber);
      hatch(23, 25, 0.3, ivory);
      for (const side of [-1, 1]) {
        add(new PlaneGeometry(1.3, 40).translate(side * 2, 42, -159.6), ivory);
        for (let i = 0; i < 4; i++)
          add(new PlaneGeometry(10, 2).translate(side * 47, 32 + i * 7, -159.6), amber);
      }
    }
    const start = vertices;
    for (const side of [-1, 1]) {
      const x = side * (radius + 7);
      add(new BoxGeometry(2.4, 2, 2 * radius + 6).translate(x, y + 0.7, 0), open);
      for (const end of [-1, 1])
        add(new BoxGeometry(2.5, 6, 2.5).translate(x, y + 3, end * radius), open);
      if (hangar) add(new BoxGeometry(4, 92, 3).translate(side * 89, 47, 171), open);
    }
    if (hangar) add(new BoxGeometry(164, 1.8, 3).translate(0, 104.8, 171), open);
    return { start, end: vertices, key: `${station.id}/${port.id}`, paint: open };
  });
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!geometry) throw new Error('Invalid docking markings');
  const color = geometry.getAttribute('color');
  return {
    geometry,
    update(occupancy: ReadonlyMap<string, string> | undefined, player: string) {
      for (const lamp of lamps) {
        const occupant = occupancy?.get(lamp.key);
        const paint = occupant === player ? assigned : occupant ? busy : open;
        if (paint === lamp.paint) continue;
        lamp.paint = paint;
        for (let i = lamp.start; i < lamp.end; i++) color.setXYZ(i, paint.r, paint.g, paint.b);
        color.needsUpdate = true;
      }
    },
  };
}
