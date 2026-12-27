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
import { terminalAt } from '@/engine/stations/pelagosTerminals';
import { rime } from '@/engine/stations/rime';
import { solaraId } from '@/engine/stations/solara';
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
  const sources: { id: string; start: number }[] = [];
  const lamps = station.ports.map((port, index) => {
    if (import.meta.env.DEV)
      sources.push({ id: `berthMarkings/Berth guides#${port.id}`, start: vertices });
    rotation.fromArray(port.orientation);
    offset.fromArray(port.position);
    const hangar = port.kind === 'hangar',
      surface = port.kind === 'surface';
    const y = (port.kind === 'external' ? -9 : -6) + 0.14;
    const radius = surface ? 29 : 19;
    const stripe = (x: number, z: number, w: number, d: number, paint: Color) =>
      add(new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y + 0.045, z), paint);
    if (station.id === rime.id) {
      const start = vertices;
      for (let i = 0; i < 32; i++)
        add(
          new RingGeometry(30.36, 30.94, 8, 1, (i * Math.PI) / 16, 0.15)
            .rotateX(-Math.PI / 2)
            .translate(0, -5.67, 0),
          open,
        );
      return { start, end: vertices, key: `${station.id}/${port.id}`, paint: open };
    }
    if (station.id === solaraId) {
      const r = hangar ? 26 : 24;
      const circle = (inner: number, outer: number, paint: Color, height: number) =>
        add(
          new RingGeometry(inner, outer, 96).rotateX(-Math.PI / 2).translate(0, y + height, 0),
          paint,
        );
      circle(r - 1.6, r + 1.6, steel, 0);
      if (hangar) {
        circle(r - 0.7, r + 0.7, amber, 0.02);
        circle(r - 0.3, r + 0.3, new Color('#fff0af'), 0.04);
        for (let i = 0; i < 6; i++) stripe(0, -29 - i * 4, 5.6, 1.4, amber);
      } else {
        for (let i = 0; i < 3; i++)
          for (const s of [-1, 1])
            add(
              new PlaneGeometry(10, 2.4)
                .rotateX(-Math.PI / 2)
                .rotateY(-s * 0.5)
                .translate(s * 4.2, y + 0.08, 7 * i - 6),
              amber,
            );
      }
      const start = vertices;
      if (!hangar) circle(r - 0.71, r + 0.71, open, 0.04);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++) stripe(s * (r + 2.5), 6 * i - 12, 1.2, 3.8, open);
        if (hangar) add(new BoxGeometry(1.25, 44, 1).translate(s * 87, 30, 174), open);
      }
      return { start, end: vertices, key: `${station.id}/${port.id}`, paint: open };
    }
    if (terminalAt(station.id)) {
      const ring = (
        r: number,
        w: number,
        h: number,
        paint: Color,
        start = 0,
        arc = 2 * Math.PI,
      ) => {
        add(
          new RingGeometry(r - w, r, Math.max(4, Math.ceil(arc * 16)), 1, start, arc)
            .rotateX(-Math.PI / 2)
            .translate(0, y + h, 0),
          paint,
        );
      };
      ring(32, 32, 0, new Color('#273649'));
      for (let i = 0; i < 24; i++) {
        ring(25.8, 10, 0.008, new Color(i % 2 ? '#314155' : '#2e3e52'), (i * Math.PI) / 12, 0.252);
      }
      stripe(0, 0, 19, 19, new Color('#111e2a'));
      ring(31.5, 0.38, 0.015, ivory);
      ring(29, 0.38, 0.02, amber);
      ring(26.5, 0.25, 0.02, steel);
      for (let i = 0; i < 32; i++) {
        ring(30.8, 0.73, 0.02, i % 4 === 0 ? amber : steel, (i * Math.PI) / 16, 0.15);
      }
      for (const side of [-1, 1]) {
        stripe(37 * side, 0, 0.58, 94, ivory);
        stripe(36 * side, 0, 0.4, 94, amber);
        for (let i = 0; i < 3; i++)
          add(
            new PlaneGeometry(10, 2.1)
              .rotateX(-Math.PI / 2)
              .rotateY(-side * 0.48)
              .translate(side * 4.25, y + 0.05, 34 + i * 5),
            amber,
          );
        for (let i = 0; i < 14; i++) stripe(40 * side, 6 * i - 39, 2.8, 1.6, amber);
      }
      const start = vertices;
      for (let i = 0; i < 16; i++) ring(28.3, 0.86, 0.04, open, (i * Math.PI) / 8 + 0.07, 0.23);
      return { start, end: vertices, key: `${station.id}/${port.id}`, paint: open };
    }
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
    }
    const start = vertices;
    for (const side of [-1, 1]) {
      const x = side * (radius + 7);
      add(new BoxGeometry(2.4, 2, 2 * radius + 6).translate(x, y + 0.7, 0), open);
      for (const end of [-1, 1])
        add(new BoxGeometry(2.5, 6, 2.5).translate(x, y + 3, end * radius), open);
    }
    return { start, end: vertices, key: `${station.id}/${port.id}`, paint: open };
  });
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!geometry) throw new Error('Invalid docking markings');
  if (import.meta.env.DEV) geometry.userData.sources = sources;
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
