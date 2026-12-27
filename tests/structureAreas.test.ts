import { describe, expect, it } from 'vitest';
import { walkingPorts } from '@/engine/characters/walkingPorts';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { areasFor, sectionRange, selectedAreas } from '@/engine/realms/structureAreas';
import { sites } from '@/engine/realms/structureSites';
import { districtCircuit } from '@/features/planets/rendering/cityCircuits';
import { solaraExterior } from '@/features/stations/solaraExterior';
import { surveyHangar } from '@/features/stations/surveyHangar';

describe.each(sites)('$id inspection hierarchy', (site) => {
  const areas = areasFor(site);
  it('has a single root, valid descendants and an exterior start for every selection', () => {
    expect(areas.filter((a) => !a.parent)).toHaveLength(1);
    const root = areas[0];
    expect(root?.id).toBe('all');
    expect(root?.status).toBe(site.category === 'Cities' ? 'Hybrid' : 'Authored');
    expect(selectedAreas(areas, 'all').size).toBe(areas.length);
    for (const a of areas) {
      expect(a.views[0]).toHaveProperty('eye');
      expect(new Set(a.views.map((v) => v.name)).size).toBe(a.views.length);
      for (const v of a.views)
        if ('eye' in v) {
          expect([...v.eye, ...v.target, v.fov].every(Number.isFinite)).toBe(true);
          expect(v.eye).not.toEqual(v.target);
        }
    }
    for (const v of site.views) expect(areas.some((a) => a.views.includes(v))).toBe(true);
  });
  if (site.category === 'Cities') {
    it('resolves every generated building to the same district in drawing and collision', () => {
      const p = walkingPorts[site.id];
      const c = MAIN_REALM.systems
        .find((s) => s.id === p.system)
        ?.bodies.find((b) => b.id === p.body)
        ?.settlements?.find((c) => `${c.id}-spaceport` === p.station);
      if (!c) throw Error('Missing settlement');
      const layout = generateCityLayout(c);
      const port = areas.find((a) => a.id === 'port');
      expect(port?.status).toBe('Authored');
      expect(port?.boxes.some((b) => b.buildingId)).toBe(false);
      expect(port?.boxes.some((b) => b.urbanId)).toBe(false);
      const street = areas.find((a) => a.id === 'high-street');
      if (!street?.street) throw Error('Missing street');
      expect(areas[0]?.views[0]?.name).toBe('City Overview');
      expect(areas[0]?.views[1]).toHaveProperty('eye');
      expect(areas[0]?.views[2]).toEqual(street.views[1]);
      expect(areas[0]?.views[3]).toMatchObject({
        name: 'Orbital survey',
        eye: [0, 38000, 3800],
        fov: 9,
      });
      expect(areas[0]?.views[4]).toMatchObject({
        name: 'Bank',
        eye: [-552, 275, 146],
        target: [-95, 0, -290],
        fov: 52,
      });
      const terrain = areas[0]?.views.map((v) => v.name) ?? [];
      expect(terrain.includes('Shoreline')).toBe(site.id !== 'rime');
      expect(terrain).toContain('Orbital footprint');
      expect(terrain).toContain('Slope');
      expect(selectedAreas(areas, 'foundations')).toEqual(new Set(['foundations', 'decks']));
      expect(selectedAreas(areas, 'roads').has('decks')).toBe(false);
      const venues = street.street.plan.venues;
      expect(venues.length).toBeGreaterThan(0);
      expect(selectedAreas(areas, street.id)).toEqual(
        new Set([street.id, ...venues.map((v) => `venue-${v.id}`)]),
      );
      for (const v of venues) {
        const child = areas.find((a) => a.venue === v.id);
        expect(child?.parent).toBe(street.id);
        expect(child?.boxes.some((b) => b.urbanId === v.id)).toBe(true);
        expect(street.views).toContain(child?.views[1]);
      }
      const transit = areas.find((a) => a.id === 'transit');
      expect(transit?.boxes.length).toBeGreaterThan(0);
      expect(transit?.boxes.every((b) => b.urbanId?.includes('/transit/'))).toBe(true);
      const districts = areas.filter((a) => a.district);
      expect(districts).toHaveLength(layout.districts.length);
      expect(new Set(districts.map((a) => districtCircuit(a.district ?? ''))).size).toBe(
        districts.length,
      );
      for (const d of districts) {
        expect(d.views[1]?.name).toBe('Lot detail');
        const buildings = layout.buildings.filter((b) => b.districtId === d.district);
        expect(new Set(d.boxes.map((b) => b.buildingId))).toEqual(
          new Set(buildings.map((b) => b.id)),
        );
        expect(d.status).toBe(
          d.district === 'civic' && site.id === 'helios' ? 'Hybrid' : 'Procedural',
        );
        if (d.name.includes('commerce'))
          expect(buildings.some((b) => b.use === 'commerce')).toBe(true);
        if (d.name.includes('power')) expect(buildings.some((b) => b.use === 'power')).toBe(true);
      }
      expect(areas.some((a) => a.id === 'roads')).toBe(layout.roads.length > 0);
    });
  } else {
    it('matches each flight shape with its construction section', () => {
      expect(site.views[0]).toHaveProperty('eye');
      expect(site.views[1]).toHaveProperty('anchor');
      expect(site.views[2]).toHaveProperty('eye');
      const boxes = areas[0]?.boxes ?? [];
      expect(boxes.length).toBeGreaterThan(0);
      for (const b of boxes) {
        const id = b.section ?? 'hangar';
        const scope = areas.find((a) => a.id === id);
        expect(scope?.boxes, id).toContain(b);
        expect(scope?.parent).toBeTruthy();
      }
    });
    if (site.id !== 'orbital') return;
    it('restricts a hangar to its terminal and excludes the external piers', () => {
      expect(selectedAreas(areas, 'dock')).toEqual(
        new Set(['dock', 'hangar', 'hall', 'lounge', 'pier']),
      );
      expect(selectedAreas(areas, 'hangar')).toEqual(new Set(['hangar', 'hall', 'lounge']));
      const { hull, windows } = solaraExterior();
      const { bay, lamps, glass } = surveyHangar();
      for (const g of [hull, windows, bay, lamps]) {
        const all = sectionRange(
          g.userData.sections,
          g.index?.count ?? 0,
          selectedAreas(areas, 'all'),
        );
        expect(all).toEqual({ start: 0, count: g.index?.count });
        const hangar = sectionRange(
          g.userData.sections,
          g.index?.count ?? 0,
          selectedAreas(areas, 'hangar'),
        );
        if (g === hull || g === windows) expect(hangar).toBeNull();
        else {
          expect(hangar?.start).toBeGreaterThan(0);
          expect(hangar?.count).toBeGreaterThan(0);
        }
        expect(g.drawRange).toEqual({ start: 0, count: Infinity });
        g.dispose();
      }
      glass.dispose();
    });
  }
});
