import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';
import { orbitalSite, walkingPorts } from '@/engine/characters/walkingPorts';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { yawRotation } from '@/engine/planetary/cityPlan';
import { MAIN_REALM } from '@/engine/realms/realmWorlds';
import { areasFor, sectionRange, selectedAreas } from '@/engine/realms/structureAreas';
import { sites } from '@/engine/realms/structureSites';
import { instanceSelection } from '@/features/planets/rendering/inspectionInstances';
import { urbanGeometry } from '@/features/planets/rendering/urbanGeometry';
import { berthMarkings } from '@/features/stations/berthMarkings';
import { havenGeometry } from '@/features/stations/havenGeometry';
import { portGeometry } from '@/features/stations/heliosGeometry';
import { mantaInterior } from '@/features/stations/mantaBay';
import { mantaPromenade } from '@/features/stations/mantaPromenade';
import {
  groundInventory,
  installedSource,
  inventory,
  stationInventory,
  streetInventory,
} from '@/features/structures/architectureInventory';
import { slices, sourceMask } from '@/features/structures/architectureMask';
import {
  constructionArea,
  geometryCount,
  guideSections,
  kitSource,
  locate,
  origins,
  owner,
  type SourceRange,
  Survey,
  scoped,
  shares,
  solarOwner,
  urbanArea,
} from '@/features/structures/architectureMetrics';

describe('Architectural inventory', () => {
  it.each(sites.filter((site) => orbitalSite(site.id)))(
    'assigns $id permanent architecture to its built sections in berth coordinates',
    (site) => {
      const { id, station } = site;
      if (!orbitalSite(id)) throw Error('Missing orbital deck');
      const areas = areasFor(site);
      const survey = new Survey();
      const berth = station.ports[0];
      if (!berth) throw Error('Missing berth');
      expect(berth.id).toBe(walkingPorts[id].ports[0]);
      const guides = berthMarkings(station);
      if (!guides) throw Error('Missing orbital guides');
      const { geometry } = guides;
      try {
        const sections = guideSections(station.id, geometry.userData.sources);
        const count = geometryCount(geometry);
        expect(
          sectionRange(
            sections,
            count,
            selectedAreas(areas, site.id === 'orbital' ? 'hangar' : 'dock'),
          ),
        ).toEqual({
          start: 0,
          count,
        });
        expect(sectionRange(sections, count, selectedAreas(areas, 'hangar'))).toEqual({
          start: 0,
          count: site.id === 'orbital' ? count : sections[1]?.start,
        });
      } finally {
        geometry.dispose();
      }
      stationInventory(survey, new Matrix4().makeTranslation(...berth.position).invert(), id);
      const rows = survey.result();
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.origin, row.id).not.toBe('Unclassified');
        expect(
          areas.some((a) => a.id === row.area),
          row.id,
        ).toBe(true);
        expect(row.triangles, row.id).toBeGreaterThan(0);
      }
      expect(scoped(rows, areas, 'traffic')).toEqual([]);
      const room =
        site.id === 'orbital' ? 'promenade' : site.id === 'eclipse' ? 'observatory' : 'hall';
      const view =
        site.id === 'orbital'
          ? site.views.find((v) => v.name === 'Pelagos gallery')
          : site.views[2];
      if (!view || !('eye' in view)) throw Error('Missing room view');
      expect(
        scoped(rows, areas, room).some((r) => r.bounds.containsPoint(new Vector3(...view.eye))),
      ).toBe(true);
      if (site.id === 'eclipse') {
        const spine = rows.filter((row) => row.area === 'spine');
        expect(spine.filter((row) => row.family === 'Spine coupling')).toHaveLength(8);
        expect(spine.some((row) => /solar|array|power boom/i.test(row.family))).toBe(false);
      } else if (site.id !== 'orbital') expect(rows.some((r) => r.kit?.id === '20')).toBe(true);
    },
  );
  it.each(sites.filter((site) => site.station.walkways?.design === 'exchange'))(
    'measures $id exterior and the transfer galleries',
    async (site) => {
      const rows = await inventory(site);
      const areas = areasFor(site);
      expect(scoped(rows, areas, 'exterior')[0]).toMatchObject({
        id: 'StationScene/Orbital structure',
        origin: 'Shared Assets',
      });
      expect(scoped(rows, areas, 'berths').length).toBeGreaterThan(0);
      expect(rows.every((row) => row.triangles && row.origin !== 'Unclassified')).toBe(true);
    },
  );
  it('measures a pitched road and a rotated elevated deck in berth coordinates', () => {
    const rime = MAIN_REALM.systems
      .flatMap((s) => s.bodies.flatMap((b) => b.settlements ?? []))
      .find((c) => c.id === 'rime-regional-0');
    if (!rime?.survey) throw Error('Missing Rime Survey');
    const survey = new Survey();
    groundInventory(survey, new Matrix4().makeTranslation(-20, -8, -250), rime, {
      ...generateCityLayout(rime),
      roads: [
        {
          center: [40, 13, 305],
          size: [100, 0.24, 10],
          orientation: yawRotation(Math.PI / 2),
          grade: -0.1,
        },
      ],
      foundations: [
        {
          id: 'quay',
          kind: 'public',
          center: [20, 50, 250],
          width: 80,
          depth: 40,
          yaw: Math.PI / 2,
          bottom: 0,
          stage: 1,
        },
      ],
    });
    const rows = survey.result();
    const road = rows.find((p) => p.id === 'street/0');
    expect(road?.bounds.min.y).toBeCloseTo(0.12);
    expect(road?.bounds.max.y).toBeCloseTo(10.12);
    expect(road?.bounds.min.z).toBeCloseTo(5);
    expect(road?.bounds.max.z).toBeCloseTo(105);
    const deck = rows.find((p) => p.id === 'lot/quay');
    expect(deck?.triangles).toBe(2);
    expect(deck?.bounds.min.distanceTo(new Vector3(-20, 42, -40))).toBeLessThan(1e-8);
    expect(deck?.bounds.max.distanceTo(new Vector3(20, 42, 40))).toBeLessThan(1e-8);
    expect(rows.find((r) => r.family === 'Retaining panel')?.kit).toMatchObject({
      id: '18',
      variant: 1,
    });
    expect(rows.find((r) => r.family === 'Drain')?.kit).toMatchObject({ id: '19', variant: 0 });
    for (const row of rows) {
      expect(row.area).toBe(constructionArea(row.id));
      expect(row.placement).toBe('Procedural');
      expect(row.origin).not.toBe('Unclassified');
    }
  });
  it.each(sites.filter((site) => site.category === 'Cities'))(
    'maps $id venues and transit to production models',
    (site) => {
      const areas = areasFor(site);
      const plan = areas.find((a) => a.street)?.street?.plan;
      const city = MAIN_REALM.systems
        .flatMap((s) => s.bodies.flatMap((b) => b.settlements ?? []))
        .find((c) => c.id === plan?.id);
      if (!city || !plan) throw Error('Missing settlement');
      const survey = new Survey();
      streetInventory(survey, new Matrix4(), city);
      const rows = survey.result();
      const district = scoped(rows, areas, 'high-street');
      expect(district.length).toBeGreaterThan(0);
      for (const child of areas.filter((a) => a.venue)) {
        expect(
          scoped(district, areas, child.id).some(
            (r) => r.triangles && r.origin === 'Bespoke Architecture',
          ),
        ).toBe(true);
      }
      const garden = scoped(rows, areas, 'gardens');
      expect(garden.filter((r) => r.kit?.id === '06')).toHaveLength(2);
      expect(garden.filter((r) => r.kit?.id === '19')).toHaveLength(site.id === 'helios' ? 0 : 1);
      const transit = scoped(rows, areas, 'transit');
      expect(transit.some((r) => r.id === 'urban/Transit skyway#express')).toBe(
        site.id === 'helios',
      );
      expect(transit.filter((r) => r.kit?.id === '16').map((r) => r.kit?.variant)).toEqual(
        site.id === 'helios' ? [1, 1] : [0, 0],
      );

      const outer = site.id === 'helios' ? 'marina' : site.id === 'haven' ? 'reef' : 'research';
      expect(areas.some((a) => a.id === outer)).toBe(true);
      expect(scoped(rows, areas, outer).length).toBeGreaterThan(0);
      const venues = new Set(plan.venues.map((v) => v.id));
      for (const row of rows) {
        expect(row.origin, row.id).not.toBe('Unclassified');
        expect(urbanArea(row.id, venues), row.id).toBe(row.area);
        expect(
          areas.some((a) => a.id === row.area),
          row.id,
        ).toBe(true);
      }
      const proxy = urbanGeometry(plan, false);
      try {
        const ids = proxy.flatMap((g) => (g.userData.sources as SourceRange[]).map((r) => r.id));
        for (const v of venues)
          expect(
            ids.some((id) => urbanArea(id, venues) === `venue-${v}`),
            v,
          ).toBe(true);
      } finally {
        for (const g of proxy) g.dispose();
      }
      if (site.id === 'helios') {
        expect(scoped(rows, areas, 'lots-civic').filter((r) => r.id === solarOwner)).toHaveLength(
          1,
        );
        const damaged = new Survey();
        streetInventory(damaged, new Matrix4(), city, false);
        expect(damaged.result().some((r) => r.id === solarOwner)).toBe(false);
      }
    },
  );
  it('keeps the kit variant separate from the placement method and sums real instances', () => {
    const s = new Survey();
    const kit = kitSource(
      'lot/bridge-1',
      'hall',
      { id: '20', variant: 1, adapted: true },
      'Procedural',
      'Boarding bridge',
      'orbital',
    );
    const box = new BoxGeometry(2, 3, 7),
      flat = box.toNonIndexed();
    s.add(kit, box);
    s.add(
      { ...kit, id: 'lot/bridge-2' },
      flat,
      new Matrix4()
        .makeRotationY(Math.PI / 2)
        .scale(new Vector3(1, 2, 1))
        .setPosition(20, 5, 0),
    );
    const rows = s.result();
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({
      placement: 'Procedural',
      origin: 'Modular Kits',
      kit: { id: '20', variant: 1, adapted: true },
    });
    expect(rows[1]?.bounds.getSize(new Vector3()).distanceTo(new Vector3(7, 6, 2))).toBeLessThan(
      1e-10,
    );
    expect(shares(rows, 'triangles')).toEqual({ total: 24, missing: 0 });
    expect(shares(rows, 'instances').total).toBe(2);
    expect(rows[1] && locate(rows[1])).toMatchObject({ target: [20, 5, 0] });
    box.dispose();
    flat.dispose();
  });
  it('counts shared cells once, accepts another floor and avoids filling the empty envelope', () => {
    const s = new Survey(),
      a = owner('mantaPromenade/Hull', 'hangar');
    const deck = new PlaneGeometry(10, 10).rotateX(-Math.PI / 2);
    s.add(a, deck);
    s.add(a, deck, new Matrix4().makeTranslation(0, 40, 0));
    s.add(owner('mantaBay/Overlay', 'hall'), deck);
    expect(s.result().map((x) => [x.coverage, x.triangles])).toEqual([
      [200, 4],
      [0, 2],
    ]);
    expect(() => s.add({ ...a, area: 'hall' }, deck)).toThrow('Conflicting');
    deck.dispose();
  });
  it('reconciles all three scope denominators including missing and unclassified contributions', () => {
    const site = sites.find((s) => s.id === 'foundry');
    if (!site) throw Error('Missing Foundry');
    const areas = areasFor(site);
    const s = new Survey(),
      g = new BoxGeometry();
    s.add(owner('mantaPromenade/Shell', 'hangar'), g);
    s.add(owner('unregistered/Extension', 'dock'), g, new Matrix4().makeTranslation(10, 0, 0));
    s.add(owner('StationScene/Deck', 'hangar'), g, new Matrix4().makeTranslation(-10, 0, 0));
    s.record(owner('foundryExterior/Shell', 'exterior')).coverage = null;
    const rows = s.result();
    expect(rows[1]?.origin).toBe('Unclassified');
    expect(shares(scoped(rows, areas, 'all'), 'coverage').missing).toBe(1);
    expect(scoped(rows, areas, 'hangar')).toHaveLength(2);
    const dock = scoped(rows, areas, 'dock');
    expect(dock).toHaveLength(3);
    for (const metric of ['coverage', 'instances', 'triangles'] as const) {
      const total = shares(dock, metric).total;
      expect(
        origins.reduce(
          (sum, o) =>
            sum +
            shares(
              dock.filter((p) => p.origin === o),
              metric,
            ).total /
              total,
          0,
        ),
      ).toBeCloseTo(1);
      expect(shares([], metric)).toEqual({ total: 0, missing: 0 });
    }
    g.dispose();
  });
  it('never promotes metadata-only use in Rime to a kit model', () => {
    expect(owner('rimeApron/Insulated gallery#1', 'port').origin).toBe('Bespoke Architecture');
    expect(owner('terminalGeometry/Boarding gallery#1', 'port').origin).toBe('Shared Assets');
  });
  it.each([portGeometry, havenGeometry, mantaInterior, mantaPromenade])(
    'partitions every index in %s into nonoverlapping sources',
    (builder) => {
      for (const g of Object.values(builder())) {
        const ranges: SourceRange[] = g.userData.sources;
        expect(ranges[0]?.start).toBe(0);
        const total = geometryCount(g);
        const ids = new Set(ranges.map((r) => r.id));
        const sum = Array.from(ids).reduce(
          (n, id) => n + slices(ranges, total, (x) => x === id).reduce((t, r) => t + r.count, 0),
          0,
        );
        expect(sum).toBe(total);
        expect([...ids].every((id) => installedSource(id, 'all').origin !== 'Unclassified')).toBe(
          true,
        );
        g.dispose();
      }
    },
  );
});

describe('Temporary component visibility', () => {
  it('preserves disjoint ranges and restores draw groups, materials and prior visibility', () => {
    const scene = new Scene(),
      root = new Group();
    scene.add(root);
    root.name = 'lab:station:test';
    const g = new BoxGeometry(),
      m = new MeshBasicMaterial();
    g.userData.sources = [
      { id: 'one', start: 0 },
      { id: 'two', start: 6 },
      { id: 'one', start: 12 },
    ];
    const original = g.groups;
    const mesh = new Mesh(g, m),
      sky = new Mesh(),
      off = new Mesh();
    off.visible = false;
    root.add(mesh);
    scene.add(sky, off);
    for (const action of ['Isolate', 'Hide', 'Highlight'] as const) {
      const mask = sourceMask(scene, 'test', { action, ids: new Set(['one']), name: 'one' });
      mask.before();
      expect(g.groups.map((r) => r.count)).toEqual(action === 'Hide' ? [6] : [6, 24]);
      expect(sky.visible).toBe(action === 'Hide');
      mask.after();
      expect(mesh.material).toBe(m);
      expect(g.groups).toBe(original);
      expect(off.visible).toBe(false);
      expect(sky.visible).toBe(true);
      mask.dispose();
    }
    g.dispose();
    m.dispose();
  });
  it('isolates a venue across material ranges and proxy replacement without hiding collision bounds', () => {
    const root = new Scene();
    root.name = 'lab:station:test';
    const pastry = 'urbanVenue/Bakery#pastry';
    const venueKit = 'urbanKit/06#pastry';
    const pavement = 'urban/Street#quay';
    const g = new BoxGeometry(),
      detail = new BoxGeometry();
    g.userData.sources = [
      { id: pastry, start: 0 },
      { id: pavement, start: 6 },
    ];
    detail.userData.sources = [
      { id: venueKit, start: 0 },
      { id: pavement, start: 12 },
      { id: pastry, start: 24 },
    ];
    const m = new MeshBasicMaterial();
    const mesh = new Mesh(g, m);
    const bounds = new Mesh(g, m);
    bounds.name = 'lab:bounds';
    root.add(mesh, bounds);
    const names = new Set(['pastry']);
    const mask = sourceMask(root, 'test', (id) => urbanArea(id, names) === 'venue-pastry');
    for (const geometry of [g, detail]) {
      mesh.geometry = geometry;
      const before = geometry.groups;
      mask.before();
      expect(bounds.visible).toBe(true);
      expect(geometry.groups.map((group) => group.count)).toEqual(geometry === g ? [6] : [12, 12]);
      mask.after();
      expect(geometry.groups).toBe(before);
      expect(mesh.material).toBe(m);
    }
    mask.dispose();
    g.dispose();
    detail.dispose();
    m.dispose();
  });
  it('maps a stable instance through different LOD order and replacement', () => {
    const scene = new Scene();
    scene.name = 'lab:station:test';
    const low = new Mesh(),
      high = new Mesh();
    const a = instanceSelection(['a', 'b']),
      b = instanceSelection(['b', 'a']);
    low.userData.mask = a;
    high.userData.mask = b;
    scene.add(low);
    const mask = sourceMask(scene, 'test', { action: 'Isolate', ids: new Set(['a']), name: 'one' });
    mask.before();
    expect(a.bits.value[0]).toBe(1);
    mask.after();
    scene.add(high);
    mask.before();
    expect(b.bits.value[0]).toBe(2);
    mask.after();
    expect(b.enabled.value).toBe(0);
    b.ids = ['a', 'b'];
    mask.before();
    expect(b.bits.value[0]).toBe(1);
    mask.after();
    scene.remove(low);
    mask.before();
    expect(a.enabled.value).toBe(0);
    mask.after();
    mask.dispose();
  });
});
