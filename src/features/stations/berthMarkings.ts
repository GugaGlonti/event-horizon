import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surveyDeckY } from '@/engine/characters/surveyWorkshop';
import type { StationDefinition } from '@/engine/stations/stationTypes';
import { landingPaint, type Stripe } from './landingPaint';

const open = new Color('#56fff3'),
  busy = new Color('#ff833a'),
  assigned = new Color('#a6ff6a');
const ivory = new Color('#eddfc7'),
  amber = new Color('#ffb453');

// Optional paint is one draw. Only the signal vertices follow live leases.
export function berthMarkings(station: StationDefinition) {
  if (!station.guidance?.length) return null;
  const parts: BufferGeometry[] = [];
  const sources: { id: string; start: number }[] = [];
  const lamps: { start: number; end: number; key: string; paint: Color }[] = [];
  let vertices = 0;
  for (const guide of station.guidance) {
    const port = station.ports.find((p) => p.id === guide.portId);
    if (!port) continue;
    const offset = new Vector3().fromArray(port.position);
    const rotation = new Quaternion().fromArray(port.orientation);
    const stripe =
      (color: Color): Stripe =>
      (x, z, w, d, yaw = 0) => {
        const plane = new PlaneGeometry(w, d);
        const geometry = plane.toNonIndexed();
        plane.dispose();
        geometry
          .rotateX(-Math.PI / 2)
          .rotateY(yaw)
          .translate(x, surveyDeckY + 0.016, z)
          .applyQuaternion(rotation)
          .translate(offset.x, offset.y, offset.z);
        const count = geometry.getAttribute('position').count;
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) color.toArray(colors, 3 * i);
        geometry.setAttribute('color', new BufferAttribute(colors, 3));
        parts.push(geometry);
        vertices += count;
      };
    const start = vertices;
    const signal = stripe(open);
    let lampStart: number | undefined;
    landingPaint(guide, stripe(ivory), stripe(amber), (...args) => {
      lampStart ??= vertices;
      signal(...args);
    });
    if (vertices === start) continue;
    if (import.meta.env.DEV) sources.push({ id: `portParts/Landing marks#${port.id}`, start });
    if (lampStart !== undefined)
      lamps.push({ start: lampStart, end: vertices, key: `${station.id}/${port.id}`, paint: open });
  }
  if (!parts.length) return null;
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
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
