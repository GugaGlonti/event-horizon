/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { Group, Object3D, PerspectiveCamera, Quaternion, Vector2, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SHIP_MODELS } from '@/engine/fleet/definitions';
import { factoryFit, fitStats } from '@/engine/fleet/shipFit';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { localChart } from '@/features/exploration/localChart';
import { CollisionProjection } from '@/features/flight/camera/CollisionProjection';
import { screenSheet } from '@/features/flight/cockpit/computer';
import { flightDeck } from '@/features/flight/cockpit/deck';
import { fittings, LocalHorizon, speedArc } from '@/features/flight/cockpit/flightReference';
import { instrumentFaces, navFits } from '@/features/flight/cockpit/instrumentAtlas';

import { cargoPanel } from '@/features/flight/cockpit/workPanels';

const fixtures = {
  swift: ['nav', 'velocity', 'systems'],
  osprey: ['nav', 'survey', 'attitude', 'hull', 'fuel'],
  gantry: ['nav', 'lift', 'radar', 'hull', 'fuel'],
  nomad: ['nav', 'freight', 'radar', 'hull', 'fuel'],
  parallax: ['nav', 'science', 'radar', 'hull', 'fuel'],
  finch: ['nav', 'survey', 'attitude', 'hull', 'fuel'],
  bastion: ['nav', 'tactical', 'armor', 'fuel'],
  rampart: ['nav', 'radar', 'defense'],
  peregrine: ['nav', 'systems', 'attitude'],
  tern: ['nav', 'radar', 'hull', 'fuel', 'velocity'],
  mule: ['nav', 'radar', 'hull', 'fuel', 'velocity'],
  harrow: ['nav', 'systems', 'tactical'],
  wayfarer: ['nav', 'systems', 'survey'],
} as const;

describe('Cockpit flight references', () => {
  it('cycles fitted rows and clamps a live page when optional readings disappear', () => {
    const lines = Array.from({ length: 9 }, (_, i): [string, string] => [String(i), 'value']);
    const screen = { title: 'Route', status: 'Manual', lines };
    expect(screenSheet(screen, 1).lines).toEqual(lines.slice(4, 8));
    expect(screenSheet(screen, 2)).toMatchObject({ next: 0, lines: [lines[8]] });
    lines.pop();
    expect(screenSheet(screen, 2)).toMatchObject({ index: 1, next: 0, count: 2 });
    expect(screenSheet({ ...screen, lines: [] }, 1)).toMatchObject({ index: 0, next: 0, count: 1 });
  });

  it('keeps pitch and bank relative to the local vertical as the planet rotates', () => {
    const horizon = new LocalHorizon();
    const centre = new Vector3(1e9, -2e8, 1e9);
    const attitude = new Quaternion()
      .setFromAxisAngle(new Vector3(1, 0, 0), (-7 * Math.PI) / 180)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.3));
    for (const angle of [0, Math.PI / 2, Math.PI, 5]) {
      const rotation = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), angle);
      const pilot = new Vector3(0, 10000, 0).applyQuaternion(rotation).add(centre);
      expect(horizon.sample(pilot, centre, rotation.multiply(attitude))).toBe(true);
      expect(horizon.pitch).toBeCloseTo(-7, 6);
      expect(horizon.roll).toBeCloseTo(0.3, 6);
    }
    expect(horizon.sample(centre, centre, attitude)).toBe(false);
    expect(horizon.sample(new Vector3(0, 0, -1), new Vector3(), new Quaternion())).toBe(true);
    expect(horizon.pitch).toBeCloseTo(90);
    expect(Number.isFinite(horizon.roll)).toBe(true);
  });

  it('sweeps the speed dial continuously through approach, cruise and top speed', () => {
    const arc = (speed: number) => speedArc(speed, 100000);
    expect(arc(-1)).toBe(0);
    expect(arc(0)).toBe(0);
    for (const speed of [1, 200, 2000, 5000, 99999]) {
      expect(arc(speed)).toBeGreaterThan(arc(speed - 1));
      expect(arc(speed + 0.01)).toBeCloseTo(arc(speed), 3);
    }
    expect(arc(100000)).toBe(1);
    expect(arc(120000)).toBe(1);
    expect(speedArc(81000, 81000)).toBe(1);
  });
});

describe('Fitted flight decks', () => {
  it('fits every flyable model, leaving the unfitted camera available', () => {
    expect(
      Object.keys(SHIP_MODELS).filter((id) =>
        flightDeck(SHIP_MODELS[id as keyof typeof SHIP_MODELS]),
      ),
    ).toHaveLength(Object.keys(SHIP_MODELS).length);
    expect(Object.keys(fixtures).sort()).toEqual(Object.keys(SHIP_MODELS).sort());
    expect(flightDeck({ asset: 'unfitted' })).toBeNull();
    expect(flightDeck(null)).toBeNull();
  });
  for (const [id, names] of Object.entries(fixtures)) {
    const model = SHIP_MODELS[id as keyof typeof fixtures];
    it(`maps ${id} displays to its production cockpit and keeps the atlas in bounds`, () => {
      const entry = productionAsset(model.asset);
      const bytes = readFileSync(new URL(`../public/assets/${entry.file}`, import.meta.url));
      const { nodes } = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as {
        nodes: {
          name: string;
          children?: number[];
          translation: number[];
          scale: number[];
          rotation?: number[];
        }[];
      };
      const interior = new Group();
      const cabin = nodes.find((n) => n.name === 'Interior');
      if (cabin?.translation) interior.position.fromArray(cabin.translation);
      interior.updateMatrix();
      for (const i of cabin?.children ?? []) {
        const node = nodes[i];
        if (!node) throw new Error('Dangling cockpit mount');
        const mount = new Object3D();
        mount.name = node.name;
        if (node.translation) mount.position.fromArray(node.translation);
        if (node.rotation) mount.quaternion.fromArray(node.rotation);
        if (node.scale) mount.scale.fromArray(node.scale);
        interior.add(mount);
      }
      expect(interior.getObjectByName('Control_stick')).toBeDefined();
      expect(interior.getObjectByName('Control_throttle')).toBeDefined();
      const deck = flightDeck(model);
      if (!deck) throw new Error('Missing deck');
      expect(fittings[deck]).toHaveLength(2);
      for (const control of ['Control_auto', 'Control_gear']) {
        expect(interior.getObjectByName(control)).toBeDefined();
      }
      const { panels, geometry, navFirst } = instrumentFaces(interior);
      expect(navFits(geometry, navFirst, model.camera, 1728, 972), deck).toBe(true);
      expect(navFits(geometry, navFirst, model.camera, 1024, 650), deck).toBe(false);
      expect(navFits(geometry, navFirst, [2, 0, 0], 1728, 972), deck).toBe(false);
      expect(panels.map((p) => p.name).sort()).toEqual(
        [...names, 'ident', 'port', 'starboard'].sort(),
      );
      for (const a of panels) {
        for (const b of panels) {
          if (a === b) continue;
          expect(
            a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
            `${a.name} overlaps ${b.name}`,
          ).toBe(true);
        }
      }
      const ident = panels.findIndex((p) => p.name === 'ident');
      const first = panels
        .slice(0, ident)
        .reduce((offset, panel) => offset + (panel.w === panel.h ? 66 : 4), 0);
      const uv = geometry.getAttribute('uv');
      const points = geometry.getAttribute('position');
      const normals = geometry.getAttribute('normal');
      const lens = geometry.getAttribute('lens');
      const eye = new Vector3().fromArray(model.camera);
      // Include the translated Nomad station in the same frame as the pilot.
      expect((points.getX(first) + points.getX(first + 2)) / 2).toBeCloseTo(eye.x, 5);
      let crystals = 0;
      for (let j = 0; j < uv.count; j++) {
        expect(uv.getX(j) > 0 && uv.getX(j) < 1 && uv.getY(j) > 0 && uv.getY(j) < 1).toBe(true);
        expect(points.getZ(j)).toBeLessThan(model.camera[2] - 0.5);
        const view = eye.clone().sub(new Vector3().fromBufferAttribute(points, j)).normalize();
        expect(new Vector3().fromBufferAttribute(normals, j).dot(view)).toBeGreaterThan(0.8);
        const u = lens.getX(j),
          v = lens.getY(j);
        if (lens.getZ(j) === 1) {
          if (u === 0 && v === 0) crystals++;
          else expect(Math.hypot(u, v)).toBeCloseTo(1);
        } else {
          expect(lens.getZ(j)).toBeLessThan(-1);
          expect(Math.abs(u * v)).toBe(1);
        }
      }
      expect(crystals).toBe(
        names.filter((n) => ['attitude', 'velocity', 'radar', 'armor'].includes(n)).length,
      );
      geometry.dispose();
    });
    it(`keeps ${id} collision cues off the deck and side frames`, () => {
      const projection = new CollisionProjection();
      for (const [width, height, fov] of [
        [1024, 650, 78],
        [1920, 1080, 90],
        [2560, 1080, 82],
      ] as const) {
        const camera = new PerspectiveCamera(fov, width / height, 0.1);
        camera.position.fromArray(model.camera);
        camera.updateMatrixWorld();
        projection.begin(
          camera,
          new Vector3(),
          { width, height },
          { renderPosition: new Vector3(), orientation: new Quaternion(), currentModel: model },
        );
        expect(projection.onScreen(new Vector2(width / 2, height / 2), 38)).toBe(true);
        expect(projection.onScreen(new Vector2(width * 0.06, height / 2), 24)).toBe(false);
        expect(projection.onScreen(new Vector2(width / 2, height * 0.72), 24)).toBe(false);
      }
    });
  }
  it('limits Nomad payload by the mass of its current fit even with a larger hold', () => {
    const fit = { ...factoryFit('nomad'), cargo: 5 };
    const stats = fitStats(fit);
    const room = Math.floor(SHIP_MODELS.nomad.maxMass - stats.mass);
    expect(room).toBeLessThan(stats.cargo - fit.cargo);
    expect(cargoPanel(fit).rows[2]).toEqual(['Available', `${room} t`]);
    expect(cargoPanel({ ...fit, cargo: fit.cargo + room }).rows[2]).toEqual(['Available', '0 t']);
  });
  it('shares north-up chart coordinates and separates overlapping orbital contacts', () => {
    const chart = localChart([
      { id: 'star', position: [0, 0, 0] },
      { id: 'body', position: [100, 100, 0] },
      { id: 'satellite', position: [100, 0, -10] },
      { id: 'dock', position: [100, 100, 0] },
    ]);
    const [x, y] = chart.project([100, 0, 0]);
    expect(x).toBeGreaterThan(50);
    expect(y).toBe(50);
    const contact = { parentId: 'body', name: 'test', radius: 1 };
    expect(chart.marker({ ...contact, id: 'satellite', kind: 'moon' })).toEqual([x, y - 7]);
    expect(chart.marker({ ...contact, id: 'dock', kind: 'station' })).toEqual([x + 8, y + 7]);
    expect(localChart([]).project([0, 0, 0])).toEqual([50, 50]);
  });
  it('keeps fine approach markings visible on the Swift and Mule without changing ranges', () => {
    for (const maximum of [81000, 100000]) {
      expect(speedArc(100, maximum)).toBeGreaterThan(0.18);
      expect(speedArc(100, maximum)).toBeLessThan(speedArc(1000, maximum));
      expect(speedArc(10000, maximum)).toBeLessThan(speedArc(maximum, maximum));
      expect(speedArc(maximum, maximum)).toBe(1);
    }
  });
});
