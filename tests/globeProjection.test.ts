import { Vector3 as ThreeVector } from 'three';
import { describe, expect, it } from 'vitest';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { SYSTEMS } from '@/features/exploration/data/systems';
import {
  GlobeProjection,
  globePortraitOffset,
  placeGlobePin,
  surveyBody,
} from '@/features/exploration/globeProjection';

describe('body-fixed survey globe', () => {
  it('waits for a world selection when browsing a system without a ship position', () => {
    const system = SYSTEMS.find((s) => s.id === 'vesper');
    if (!system) throw new Error('Missing Vesper');
    expect(surveyBody(system, null)).toBeUndefined();
    expect(surveyBody(system, 'pelagos')).toBeUndefined();
    expect(surveyBody(system, 'vesper-star')).toBeUndefined();
    expect(surveyBody(system, 'nacre')?.kind).toBe('gas-giant');
    expect(surveyBody(system, 'mote')?.kind).toBe('moon');
  });

  it('follows planet and moon selections and keeps surface targets on their parent world', () => {
    const system = SYSTEMS.find((s) => s.id === 'solara');
    if (!system) throw new Error('Missing Solara');
    expect(surveyBody(system, null, 'cairn')?.id).toBe('cairn');
    expect(surveyBody(system, 'lyra', 'cairn')?.id).toBe('lyra');
    expect(surveyBody(system, 'pelagos-survey', 'cairn')?.id).toBe('pelagos');
    expect(surveyBody(system, 'aureole', 'cairn')?.kind).toBe('gas-giant');
    expect(surveyBody(system, 'solara-star', 'lyra')?.id).toBe('lyra');
    expect(surveyBody({ ...system, bodies: [] }, null, null)).toBeUndefined();
  });

  it('keeps north up and east right across the longitude seam', () => {
    const view = new GlobeProjection({ latitude: 0, longitude: Math.PI - 0.1 });
    const east = view.project(surfaceDirection(0, -Math.PI + 0.1));
    expect(east.visible).toBe(true);
    expect(east.x).toBeCloseTo(Math.sin(0.2));
    expect(view.project(surfaceDirection(0.3, Math.PI - 0.1)).y).toBeLessThan(0);
    view.face(0, Math.PI * 3);
    expect(view.project(surfaceDirection(0, 0)).visible).toBe(false);
  });

  it.each([-Math.PI / 2, -0.5, 0, 0.7, Math.PI / 2])(
    'samples the correct body direction beneath each pin at latitude %f',
    (latitude) => {
      const view = new GlobeProjection({ latitude, longitude: 2.24 });
      const inverse = view.frame.clone().transpose();
      const direction = surfaceDirection(latitude * 0.6, 1.96);
      const pin = view.project(direction);
      expect(pin.visible).toBe(true);
      const depth = Math.sqrt(1 - pin.x ** 2 - pin.y ** 2);
      const sampled = new ThreeVector(pin.x, -pin.y, depth).applyMatrix3(inverse);
      expect(direction.distanceTo(sampled)).toBeLessThan(1e-10);
      expect(view.project(direction.negate()).visible).toBe(false);
    },
  );

  it('stops at the poles and never draws a line through the hidden hemisphere', () => {
    const view = new GlobeProjection({ latitude: Math.PI, longitude: 0 });
    expect(view.latitude).toBeCloseTo(Math.PI / 2);
    const track = [0.2, 0.1, -0.1, -0.2, 0.1, 0.2].map((lat, i) => surfaceDirection(lat, i * 0.7));
    expect(view.track(track).match(/[ML]/g)).toEqual(['M', 'L', 'M', 'L']);
    view.face(-Math.PI, Math.PI);
    expect(view.latitude).toBeCloseTo(-Math.PI / 2);
    expect(view.track(track.slice(0, 2))).toBe('');
  });

  it('separates a dense group near the limb without displacing isolated contacts', () => {
    const occupied = [{ x: 113, y: 0 }];
    for (let i = 0; i < 8; i++) {
      const pin = placeGlobePin(112 - i, i, occupied, 115);
      expect(Math.hypot(pin.x, pin.y)).toBeLessThanOrEqual(116);
      for (const other of occupied)
        expect(Math.hypot(pin.x - other.x, pin.y - other.y)).toBeGreaterThanOrEqual(24);
      occupied.push(pin);
    }
    expect(placeGlobePin(-20, 10, occupied, 115)).toEqual({ x: -20, y: 10 });
  });

  it('reserves all three portrait positions and flips the cluster at the limb', () => {
    const crew = [0, 1, 2].map(globePortraitOffset);
    const port = placeGlobePin(0, 0, [], 115, crew);
    expect(port).toEqual({ x: 0, y: 0, side: 1 });
    const occupied = [port, ...crew];
    for (const face of crew) {
      const nearby = placeGlobePin(face.x, face.y, occupied, 115);
      for (const other of occupied) {
        expect(Math.hypot(nearby.x - other.x, nearby.y - other.y)).toBeGreaterThanOrEqual(24);
        if (other !== face)
          expect(Math.hypot(face.x - other.x, face.y - other.y)).toBeGreaterThanOrEqual(24);
      }
      expect(placeGlobePin(0, 0, [face], 115, crew).side).toBe(-1);
    }
    expect(placeGlobePin(110, 0, [], 115, crew)).toEqual({ x: 110, y: 0, side: -1 });
  });
});
