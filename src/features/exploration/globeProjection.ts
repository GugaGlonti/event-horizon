import { Matrix3 } from 'three';
import { MathUtils, Vector3 } from '@/engine/math/linear';
import { navigationContacts } from '@/engine/navigation/contacts';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import type { StarSystemDefinition } from '@/engine/world/worldTypes';

export function surveyBody(
  system: StarSystemDefinition,
  targetId: string | null,
  nearbyId?: string | null,
) {
  const contact = navigationContacts(system).find((candidate) => candidate.id === targetId);
  const id = contact?.surface || contact?.kind === 'station' ? contact.parentId : targetId;
  const worlds = system.bodies.filter((body) => body.kind !== 'star');
  const selected = worlds.find((body) => body.id === id);
  if (selected || nearbyId === undefined) return selected;
  return worlds.find((body) => body.id === nearbyId) ?? worlds[0];
}

export interface GlobeCenter {
  latitude: number;
  longitude: number;
}

// The shader uses the inverse (transpose) of this frame to sample the body-fixed cube map.
// Grid east is increasing longitude, including across the ±π seam.
export class GlobeProjection {
  readonly frame = new Matrix3();
  readonly east = new Vector3();
  readonly north = new Vector3();
  readonly front = new Vector3();
  latitude = 0;
  longitude = 0;

  constructor(center: GlobeCenter) {
    this.face(center.latitude, center.longitude);
  }

  face(latitude: number, longitude: number) {
    this.latitude = MathUtils.clamp(latitude, -Math.PI / 2, Math.PI / 2);
    this.longitude = Math.atan2(Math.sin(longitude), Math.cos(longitude));
    const { east, north, front } = this;
    surfaceDirection(this.latitude, this.longitude, front);
    east.set(-Math.sin(longitude), 0, Math.cos(longitude));
    north.crossVectors(east, front);
    this.frame.set(east.x, east.y, east.z, north.x, north.y, north.z, front.x, front.y, front.z);
  }

  // Orthographic coordinates, in units of globe radius, with screen Y pointing down.
  project(direction: Readonly<Vector3>) {
    return {
      x: this.east.dot(direction),
      y: -this.north.dot(direction),
      visible: this.front.dot(direction) >= 0,
    };
  }

  /** Restart strokes at the limb so a hidden span never cuts across the near hemisphere. */
  track(directions: readonly Readonly<Vector3>[]) {
    let path = '';
    let drawing = false;
    for (const point of directions) {
      if (this.front.dot(point) < 0) {
        drawing = false;
        continue;
      }
      path += `${drawing ? 'L' : 'M'}${(this.east.dot(point) * 100).toFixed(3)},${(-this.north.dot(point) * 100).toFixed(3)}`;
      drawing = true;
    }
    return path;
  }
}

// One portrait by the star, then pairs staggered above and below it.
export function globePortraitOffset(index: number) {
  return { x: 30 + 22 * Math.ceil(index / 2), y: index === 0 ? 0 : index % 2 ? -13 : 13 };
}

/** Keep true anchors on the sphere and fan out only overlapping hit targets, in CSS pixels. */
export function placeGlobePin(
  x: number,
  y: number,
  occupied: readonly { x: number; y: number }[],
  radius: number,
  portraits: readonly { x: number; y: number }[] = [],
) {
  const spacing = 26;
  const free = (px: number, py: number) =>
    Math.hypot(px, py) <= radius + 1 &&
    occupied.every((p) => Math.hypot(px - p.x, py - p.y) >= spacing - 0.1);
  for (let ring = 0; ring <= 4; ring++) {
    const count = Math.max(1, ring * 8);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const px = x + Math.cos(angle) * spacing * ring;
      const py = y + Math.sin(angle) * spacing * ring;
      if (!free(px, py)) continue;
      if (!portraits.length) return { x: px, y: py };
      // Flip the entire cluster at the limb before moving the port.
      if (portraits.every((p) => free(px + p.x, py + p.y))) return { x: px, y: py, side: 1 };
      if (portraits.every((p) => free(px - p.x, py + p.y))) return { x: px, y: py, side: -1 };
    }
  }
  return { x, y };
}
