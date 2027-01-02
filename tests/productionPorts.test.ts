import { Box3, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { neutralWalk } from '@/engine/characters/CharacterController';
import { haven } from '@/engine/stations/haven';
import { helios } from '@/engine/stations/helios';
import { spanCatalogue } from '@/engine/stations/portFrames';
import { portModels, portSample, portVariant } from '@/engine/stations/portModules';
import { rime } from '@/engine/stations/rime';
import { validateKit } from '@/engine/stations/structureKit';
import { structureWalk } from '@/engine/stations/structureWalk';
import { portInserts } from '@/features/characters/PortInserts';
import { gates } from '@/features/characters/TerminalGates';
import { assemblies, productionExamples } from '@/features/structures/assemblies';
import { paintShop } from '@/features/structures/fabrication';
import { kits } from '@/features/structures/registry';

describe('production port components', () => {
  it.each([helios, haven, rime])(
    '$name owns its services independently of landing guidance',
    (port) => {
      const tags: string[] = [];
      const parts = gates(port, tags);
      expect(tags).toHaveLength(parts.length);
      const ids = [...new Set(tags)];
      expect(ids.filter((id) => id.startsWith('portParts/Landing marks#'))).toHaveLength(0);
      expect(ids.filter((id) => /portParts\/(Intake desk|Receiver)#/.test(id)).sort()).toEqual(
        port.site === 'rime'
          ? ['portParts/Receiver#survey']
          : ['portParts/Intake desk#gun-shop', 'portParts/Intake desk#reception'],
      );
      expect(parts.every((part) => part.matrix.elements.every(Number.isFinite))).toBe(true);
      for (const g of portInserts(port.site)) {
        expect(g.getAttribute('position').count).toBeGreaterThan(0);
        expect(g.userData.sources[0].start).toBe(0);
        g.dispose();
      }
    },
  );
  it('keeps the production landing kit flush with its host floor and free of walking barriers', () => {
    const sample = portSample('08');
    expect(sample.obstacles).toHaveLength(0);
    const shop = paintShop('Signature', 'Daylight', false);
    try {
      const spec = kits.find((k) => k.id === '08');
      if (!spec) throw Error('Missing hangar kit');
      const models = spec.models(shop, sample);
      try {
        for (const piece of sample.pieces) {
          expect(piece.solid).toBeUndefined();
          const model = models[piece.model];
          if (!model) throw Error(piece.model);
          const bounds = new Box3().setFromObject(model);
          expect(bounds.max.y + piece.at[1]).toBeLessThan(0.02);
        }
      } finally {
        for (const group of Object.values(models))
          group.traverse((node) => {
            if (node instanceof Mesh) node.geometry.dispose();
          });
      }
    } finally {
      shop.dispose();
    }
  });
  it('resolves every installed part in the running kit catalogue', () => {
    for (const [name, id] of Object.entries(portModels)) {
      const spec = kits.find((k) => k.id === id);
      if (!spec) throw Error(id);
      const i = spec.variants.indexOf(portVariant);
      expect(i).toBeGreaterThan(0);
      const p = validateKit(spec.plan(i));
      expect(p).toEqual(portSample(id));
      expect(p.pieces.some((piece) => piece.model === name)).toBe(true);
    }
  });
  it('builds every production variant from the registered geometry without a canvas', () => {
    const shop = paintShop('Signature', 'Emergency', false);
    try {
      for (const spec of kits) {
        const name = spanCatalogue.find((span) => span.id === spec.id)?.name ?? portVariant;
        const i = spec.variants.indexOf(name);
        if (i < 0) continue;
        const plan = validateKit(spec.plan(i));
        const models = spec.models(shop, plan);
        try {
          for (const piece of plan.pieces)
            expect(models[piece.model]?.children.length, piece.model).toBeGreaterThan(0);
        } finally {
          for (const group of Object.values(models))
            group.traverse((node) => {
              if (node instanceof Mesh) node.geometry.dispose();
            });
        }
      }
    } finally {
      shop.dispose();
    }
  });
  for (const [id, title] of productionExamples)
    it(`traverses ${title} in both directions`, () => {
      const a = assemblies.find((item) => item.id === id)?.build();
      if (!a) throw Error(id);
      for (const [i, section] of a.sections.entries()) {
        expect(() => structureWalk(a, i), section.plan.name).not.toThrow();
      }
      const run = structureWalk(a);
      const p = run.pilot.pose.position;
      for (const forward of [1, -1]) {
        const target = forward > 0 ? 3 - a.length : 1;
        for (let tick = 0; tick < 120 * 45 && forward * (p.z - target) > 0; tick++) {
          const d = run.nearby();
          run.step(
            { ...neutralWalk, forward, run: true },
            1 / 120,
            !!d && d.source.kind === 'switch' && !d.target,
          );
        }
        expect(forward * (p.z - target), String(p.z)).toBeLessThanOrEqual(0);
      }
    });
});
