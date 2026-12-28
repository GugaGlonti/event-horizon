import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  InstancedMesh,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rimeLiftX, rimeLiftZ, rimeSchedule } from '@/engine/characters/rimeLift';
import { type OrbitalSite, orbitalSite, walkingPorts } from '@/engine/characters/walkingPorts';
import { type CityLayout, generateCityLayout } from '@/engine/planetary/cityLayout';
import { cityPaving, PAVING_STRIDE } from '@/engine/planetary/cityPaving';
import { type CityState, destroyed } from '@/engine/planetary/cityState';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { urbanPlan } from '@/engine/planetary/urbanPlan';
import { resolveRealm } from '@/engine/realms/realmWorlds';
import type { Site } from '@/engine/realms/structureSites';
import { terminalAt } from '@/engine/stations/pelagosTerminals';
import { spanCatalogue } from '@/engine/stations/portFrames';
import { type PortModel, portModels, portVariant } from '@/engine/stations/portModules';
import { rime } from '@/engine/stations/rime';
import type { StationDefinition } from '@/engine/stations/stationTypes';
import { productionAsset } from '@/features/assets/assetCatalogue';
import { portInserts } from '@/features/characters/PortInserts';
import { gates } from '@/features/characters/TerminalGates';
import { createBuildingGeometry } from '@/features/planets/rendering/buildingGeometry';
import {
  cityConstruction,
  disposeConstruction,
  roadMatrix,
} from '@/features/planets/rendering/cityConstruction';
import { urbanNames, urbanSite } from '@/features/planets/rendering/urbanBuildings';
import { urbanGeometry } from '@/features/planets/rendering/urbanGeometry';
import { transitArchitecture } from '@/features/planets/rendering/urbanTransitGeometry';
import { disposeTransit } from '@/features/planets/rendering/urbanTransitParts';
import { boardingArea, boardingPanels } from '@/features/stations/BerthAccess';
import { berthMarkings } from '@/features/stations/berthMarkings';
import { eclipseGeometry } from '@/features/stations/eclipseGeometry';
import { foundryGeometry } from '@/features/stations/foundryGeometry';
import { foundrySigns } from '@/features/stations/foundrySigns';
import { havenGeometry } from '@/features/stations/havenGeometry';
import { portGeometry } from '@/features/stations/heliosGeometry';
import { mantaInterior } from '@/features/stations/mantaBay';
import { counts, liftTransforms, movingParts } from '@/features/stations/mantaElevators';
import { mantaHull, mantaLip } from '@/features/stations/mantaHull';
import { mantaPromenade } from '@/features/stations/mantaPromenade';
import { mantaSigns } from '@/features/stations/mantaSigns';
import { decks } from '@/features/stations/RimeFloor';
import { rimeApron } from '@/features/stations/rimeApron';
import { RimeBuilder } from '@/features/stations/rimeBuilder';
import { rimeExterior } from '@/features/stations/rimeExterior';
import { rimeHall } from '@/features/stations/rimeHall';
import { rimeRelay } from '@/features/stations/rimeRelay';
import { rimeRooms } from '@/features/stations/rimeRooms';
import { rimeCar, rimeGate, rimeVertical } from '@/features/stations/rimeVertical';
import { orbitalStructureSource, stationBoxGeometry } from '@/features/stations/stationFinish';
import { portSigns } from '@/features/stations/TerminalScene';
import {
  constructionArea,
  geometryCount,
  guideSections,
  kitSource,
  owner,
  type Source,
  type SourceRange,
  Survey,
  urbanArea,
} from './architectureMetrics';
import { kits } from './registry';

function variantIndex(id: string, label: string) {
  const index = kits.find((k) => k.id === id)?.variants.indexOf(label) ?? -1;
  if (index < 0) throw Error(`Missing production variant ${id} / ${label}`);
  return index;
}

const urbanFiles: Readonly<Record<string, string>> = {
  transit: 'urbanTransitGeometry.ts',
  gardens: 'northGardens.ts',
  research: 'rimeHeights.ts',
  reef: 'havenMarina.ts',
  marina: 'heliosSolar.ts',
  'lots-civic': 'heliosSolar.ts',
};
function urbanSource(id: string, cityId: string, area: string): Source {
  const [type, family] = id.split('#')[0]?.split('/') ?? [];
  const file =
    family === 'Public walk' ? 'urbanGeometry.ts' : (urbanFiles[area] ?? 'urbanGeometry.ts');
  const key = id.split('#')[1];
  if (!family || !key) throw Error(`Invalid city owner ${id}`);
  if (type === 'urbanKit') {
    const transit = area === 'transit' && family === '16';
    const variant = transit
      ? urbanSite(cityId) === 'helios'
        ? 1
        : 0
      : variantIndex(family, portVariant);
    return kitSource(
      id,
      area,
      { id: family, variant, ...(transit ? { adapted: true } : {}) },
      'Authored',
      transit ? 'Platform plates' : family === '06' ? 'Waiting bank' : 'Street shelter',
      file,
    );
  }
  const procedural = type === 'urban' && area !== 'transit';
  return {
    id,
    family,
    file,
    area: type === 'urbanVenue' ? `venue-${key}` : area,
    origin: procedural
      ? 'Procedural Architecture'
      : type === 'urbanLandmark' ||
          type === 'urbanBespoke' ||
          type === 'urbanVenue' ||
          area === 'transit'
        ? 'Bespoke Architecture'
        : 'Unclassified',
    placement: procedural ? 'Procedural' : 'Authored',
  };
}

export function streetInventory(
  s: Survey,
  base: Matrix4,
  city: SettlementDefinition,
  landmark = true,
) {
  const plan = urbanPlan(city);
  if (!plan) return;
  const venues = new Set(plan.venues.map((v) => v.id));
  const meshes = urbanGeometry(plan, true, landmark);
  try {
    for (const g of meshes) {
      if (g.userData.urbanMaterial === 3) continue; // Canal water is environmental.
      const ranges: SourceRange[] = g.userData.sources ?? [];
      if (geometryCount(g) && ranges[0]?.start !== 0) throw Error('Missing street provenance');
      for (const [i, r] of ranges.entries()) {
        const end = ranges[i + 1]?.start ?? geometryCount(g);
        if (!r.id || r.start === end) continue;
        s.add(
          urbanSource(r.id, city.id, urbanArea(r.id, venues) ?? 'high-street'),
          g,
          base,
          r.start,
          end,
        );
      }
    }
  } finally {
    for (const g of meshes) g.dispose();
  }
  const platforms = transitArchitecture(city);
  platforms.updateMatrixWorld(true);
  try {
    platforms.traverse((mesh) => {
      if (!(mesh instanceof Mesh)) return;
      const id = mesh.userData.owner ?? mesh.parent?.userData.owner;
      if (!id) throw Error('Missing transit provenance');
      s.add(
        urbanSource(id, city.id, 'transit'),
        mesh.geometry,
        new Matrix4().multiplyMatrices(base, mesh.matrixWorld),
      );
    });
  } finally {
    disposeTransit(platforms);
  }
}
export function installedSource(id: string, part: string): Source {
  const family = id.slice(0, id.indexOf('#')).split('/')[1];
  if (id.startsWith('portParts/') && family) {
    const key = portModels[family as PortModel];
    const variant = kits.find((k) => k.id === key)?.variants.indexOf(portVariant) ?? -1;
    if (variant < 0) throw Error(`Unregistered production variant ${family}`);
    return kitSource(id, part, { id: key, variant }, 'Authored', family, 'portParts.ts');
  }
  if (id.startsWith('portFrames/') && family) {
    const span = spanCatalogue.find(
      (span) => family === span.model || (span.id === '20' && family === 'Solara array'),
    );
    if (!span) throw Error(`Missing production span ${family}`);
    const variant = kits.find((k) => k.id === span.id)?.variants.indexOf(span.name) ?? -1;
    if (variant < 0) throw Error(`Unregistered span ${family}`);
    const file = {
      '01': 'terminalGeometry.ts',
      '18': 'heliosSpan.ts',
      '20': 'solaraFrames.ts',
      '21': 'rimeSpan.ts',
      '22': 'havenTideglass.ts',
    }[span.id];
    return kitSource(id, part, { id: span.id, variant }, 'Authored', family, file);
  }
  const lift = (name: string, model: string, instances = 1): Source => ({
    ...kitSource(
      id,
      part,
      { id: '26', variant: variantIndex('26', name) },
      'Authored',
      model,
      id.split('/')[0] ?? '',
    ),
    instances,
  });
  if (id.startsWith('mantaArcade/Lift shaft#')) return lift('Solara Orbital', 'Shaft');
  if (id === 'mantaElevators/Panoramic cabin') return lift('Solara Orbital', 'Cabin', counts.car);
  if (id === 'mantaElevators/Sliding leaf')
    return lift('Solara Orbital', 'Sliding leaf', counts.door);
  if (id === 'mantaElevators/Floor indicator')
    return lift('Solara Orbital', 'Indicator', counts.indicator);
  if (id === 'rimeVertical/Lift shaft') return lift('Rime Survey', 'Shaft');
  if (id === 'rimeVertical/Cabin') return lift('Rime Survey', 'Cabin');
  if (id === 'rimeVertical/Gate') return lift('Rime Survey', 'Gate', 2);
  if (id.startsWith('eclipseGeometry/Observatory lift#')) {
    const model = new Map([
      ['guides', 'Shaft'],
      ['cabin', 'Cabin'],
      ['lower', 'Lower door'],
      ['upper', 'Upper door'],
    ]).get(id.split('#')[1] ?? '');
    if (model) return lift('Nivalis Observatory', model);
  }
  const kit = id.startsWith('passengerParts/') ? '01' : id.startsWith('medical/') ? '14' : null;
  return kit && family
    ? kitSource(
        id,
        part,
        { id: kit, variant: 0, adapted: true },
        'Authored',
        family,
        kit === '01' ? 'passengerParts.ts' : 'kits/medical.ts',
      )
    : owner(id, part);
}
function read(s: Survey, g: BufferGeometry, frame: Matrix4, area: string, guides?: string) {
  const ranges: SourceRange[] = g.userData.sources ?? [{ id: g.userData.owner, start: 0 }];
  const sections: SourceRange[] = guides
    ? guideSections(guides, ranges)
    : (g.userData.sections ?? []);
  for (const [i, r] of ranges.entries()) {
    const end = ranges[i + 1]?.start ?? geometryCount(g);
    if (end === r.start || r.id === '') continue;
    if (!r.id) throw Error('Missing architectural owner');
    const part = sections.findLast((a) => a.start <= r.start)?.id ?? area;
    const source = installedSource(r.id, part);
    s.add(source, g, frame, r.start, end);
  }
}
function installations(
  s: Survey,
  items: { matrix: Matrix4 }[],
  owners: string[],
  frame: Matrix4,
  area: string,
) {
  if (items.length !== owners.length) throw Error('Missing port panel provenance');
  const batches = new Map<string, { matrix: Matrix4 }[]>();
  items.forEach((item, i) => {
    const id = owners[i];
    if (!id) throw Error('Missing owner');
    const group = batches.get(id) ?? [];
    group.push(item);
    batches.set(id, group);
  });
  for (const [id, batch] of batches) {
    panels(s, installedSource(id, area), batch, frame);
  }
}
function panels(s: Survey, source: Source, items: { matrix: Matrix4 }[], frame: Matrix4) {
  const box = new BoxGeometry(),
    m = new Matrix4();
  try {
    for (const panel of items) s.add(source, box, m.multiplyMatrices(frame, panel.matrix));
  } finally {
    box.dispose();
  }
}
// Decode vertex streams in the worker without KTX2 textures or a WebGL renderer.
// A missing binary still has a manifest cost, never an invented solid bounding box.
async function landmark(s: Survey, sources: [Source, Matrix4][], id: string) {
  const asset = productionAsset(id),
    lod = asset.lods[0];
  if (s.sourcesOnly) {
    for (const [source] of sources) s.record({ ...source, file: asset.source, modelId: asset.id });
    return;
  }
  if (!lod) throw Error('Missing reference LOD');
  const plain = new MeshBasicMaterial();
  const models: Mesh[] = [];
  try {
    try {
      const result = await fetch(`${import.meta.env.BASE_URL}assets/${asset.file}`);
      if (!result.ok) throw Error('Asset unavailable');
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
      loader.register(() => ({ name: 'inspection-positions', loadMaterial: async () => plain }));
      const { scene } = await loader.parseAsync(await result.arrayBuffer(), '');
      scene.updateMatrixWorld(true);
      scene.getObjectByName(lod.node)?.traverse((o) => {
        if (o instanceof Mesh) models.push(o);
      });
    } catch {
      // Use only the independently verified manifest fields below.
    }
    const complete =
      models.reduce((sum, m) => sum + geometryCount(m.geometry) / 3, 0) === lod.triangles;
    for (const [original, frame] of sources) {
      const source = { ...original, file: asset.source, modelId: asset.id };
      if (complete) {
        for (const mesh of models)
          s.add(source, mesh.geometry, new Matrix4().multiplyMatrices(frame, mesh.matrixWorld));
      } else {
        const entry = s.record(source);
        entry.coverage = null;
        entry.triangles = lod.triangles;
        entry.bounds.min.fromArray(lod.minimum);
        entry.bounds.max.fromArray(lod.maximum);
        entry.bounds.applyMatrix4(frame);
      }
    }
  } finally {
    plain.dispose();
    for (const m of models) m.geometry.dispose();
  }
}
function signs(s: Survey, batch: ReturnType<typeof mantaSigns>, frame: Matrix4, area: string) {
  try {
    read(s, batch.geometry, frame, area);
  } finally {
    batch.geometry.dispose();
    batch.texture.dispose();
  }
}
// Build the same permanent meshes as StationScene. Moving craft and the
// eclipse corona are presentation, and do not contribute architectural area.
export function stationInventory(s: Survey, base: Matrix4, site: OrbitalSite) {
  if (site === 'orbital') {
    const promenade = mantaPromenade();
    const lifts = movingParts();
    const parts = { hull: mantaHull(), lip: mantaLip(), ...mantaInterior() };
    try {
      for (const g of Object.values(parts)) read(s, g, base, g === parts.hull ? 'ring' : 'hangar');
      read(s, parts.lip, base.clone().multiply(new Matrix4().makeRotationY(Math.PI)), 'hangar');
      for (const g of Object.values(promenade)) read(s, g, base, 'promenade');
      liftTransforms(6, new Matrix4(), (key, _, matrix) =>
        read(s, lifts[key], base.clone().multiply(matrix), 'promenade'),
      );
    } finally {
      for (const g of Object.values(parts)) g.dispose();
      for (const g of Object.values(promenade)) g.dispose();
      for (const g of Object.values(lifts)) g.dispose();
    }
  } else if (site === 'eclipse') {
    const models = eclipseGeometry();
    try {
      for (const { geometry, material, name } of models) {
        if (material !== 'corona') read(s, geometry, base, name.slice(4));
      }
    } finally {
      for (const { geometry } of models) geometry.dispose();
    }
  } else {
    const models = foundryGeometry();
    try {
      for (const [part, g] of Object.entries(models)) {
        read(s, g, base, ['room', 'lighting', 'glass'].includes(part) ? 'hall' : 'exterior');
      }
    } finally {
      for (const g of Object.values(models)) g.dispose();
    }
  }
  const pilot = walkingPorts[site];
  const world = resolveRealm('structure-lab', true)?.systems.find((v) => v.id === pilot.system);
  const station = world?.stations?.find((v) => v.id === pilot.station);
  if (!world || !station) throw Error('Missing inspection station');
  boardingInventory(s, base, station);
}
function boardingInventory(s: Survey, base: Matrix4, station: StationDefinition) {
  const area = boardingArea(station.id);
  const owners: string[] = [];
  const boarding = boardingPanels(station, owners);
  installations(s, boarding.pieces, owners, base, area);
  for (const sign of boarding.signs) {
    const geometry = new PlaneGeometry(sign.width, sign.width * 0.375)
      .rotateY(sign.yaw ?? -Math.PI / 2)
      .translate(...sign.at);
    s.add(owner('BerthAccess/Transfer galleries', area), geometry, base);
    geometry.dispose();
  }
}
function orbitalExterior(s: Survey, base: Matrix4, station: StationDefinition) {
  const geometry = stationBoxGeometry(false);
  const source = owner(orbitalStructureSource, 'exterior');
  const matrix = new Matrix4(),
    center = new Vector3(),
    orientation = new Quaternion(),
    size = new Vector3();
  try {
    for (const box of station.boxes) {
      if (box.access) continue;
      matrix
        .compose(
          center.fromArray(box.center),
          orientation.fromArray(box.orientation ?? [0, 0, 0, 1]),
          size.fromArray(box.size),
        )
        .premultiply(base);
      s.add(source, geometry, matrix);
    }
  } finally {
    geometry.dispose();
  }
  boardingInventory(s, base, station);
}
async function orbital(s: Survey, base: Matrix4, site: OrbitalSite) {
  stationInventory(s, base, site);
  if (site === 'foundry') signs(s, foundrySigns(), base, 'exterior');
  if (site !== 'orbital') return;
  signs(s, mantaSigns(), base, 'hangar');
}
function port(s: Survey, base: Matrix4, station: StationDefinition, z: number) {
  const local = base.clone().multiply(new Matrix4().makeTranslation(0, 0, z));
  const site = terminalAt(station.id);
  if (site) {
    const models = Object.values(site.site === 'haven' ? havenGeometry() : portGeometry());
    try {
      for (const g of models) {
        read(s, g, local, 'port');
      }
    } finally {
      for (const g of models) g.dispose();
    }
    signs(s, portSigns(site), local, 'port');
    for (const [i, x] of site.padX.entries()) {
      const door = new BoxGeometry(5.8, 3.5, 0.25).translate(x + site.gate, 8.35, site.front);
      s.add(owner(`TerminalScene/Security screen#${i}`, 'port'), door, local);
      door.dispose();
    }
  } else if (station.id === rime.id) {
    const main = local.clone().multiply(new Matrix4().makeTranslation(0, rime.deck, 0));
    const tower = main
      .clone()
      .multiply(
        new Matrix4().makeRotationY(rime.turn).setPosition(rime.towerX, rime.upper, rime.towerZ),
      );
    for (const model of [rimeExterior, rimeApron, rimeVertical, rimeHall, rimeRooms, rimeRelay]) {
      const b = new RimeBuilder();
      model(b);
      b.measure((g) => read(s, g, model === rimeRelay ? tower : main, 'port'));
    }
    const car = new RimeBuilder();
    rimeCar(car);
    car.measure((g) => read(s, g, main, 'port'));
    const gate = new RimeBuilder();
    rimeGate(gate);
    const lower = main.clone().multiply(new Matrix4().makeTranslation(rimeLiftX + 2, 0, rimeLiftZ));
    const upper = main
      .clone()
      .multiply(new Matrix4().makeTranslation(rimeLiftX - 2, rimeSchedule.top, rimeLiftZ));
    gate.measure((g) => {
      read(s, g, lower, 'port');
      read(s, g, upper, 'port');
    });
    const floor = decks();
    read(s, floor, main, 'port');
    floor.dispose();
  } else throw Error('Unregistered terminal');
  const owners: string[] = [];
  const pieces = gates(site ?? rime, owners);
  installations(s, pieces, owners, local, 'port');
  for (const g of portInserts(site?.site ?? 'rime')) {
    try {
      read(s, g, local, 'port');
    } finally {
      g.dispose();
    }
  }
  const slab = station.boxes.at(-1);
  if (slab) {
    const foundation = new RoundedBoxGeometry(1, 1, 1, 1, 0.018);
    s.add(
      owner('StationScene/Apron foundation', 'port'),
      foundation,
      base
        .clone()
        .multiply(
          new Matrix4().compose(
            new Vector3().fromArray(slab.center),
            new Quaternion().fromArray(slab.orientation ?? [0, 0, 0, 1]),
            new Vector3().fromArray(slab.size),
          ),
        ),
    );
    foundation.dispose();
  }
}

const generated = (id: string, family: string, file: string, area: string): Source => ({
  id,
  family,
  file,
  area,
  origin: 'Procedural Architecture',
  placement: 'Procedural',
});

function constructionSource(id: string, cityId: string): Source {
  const area = constructionArea(id);
  const family = id.split('#')[0]?.split('/')[1];
  if (!area || !family) throw Error(`Invalid city construction owner ${id}`);
  const site = urbanSite(cityId);
  if (id.startsWith('foundation/Retaining panel#')) {
    const variant = variantIndex(
      '18',
      site === 'rime' ? 'Orbital freight yard' : 'Grand air terminal',
    );
    return kitSource(
      id,
      area,
      { id: '18', variant },
      'Procedural',
      family,
      'kits/infrastructure.ts',
    );
  }
  if (id.startsWith('street/Drain#')) {
    const variant = variantIndex('19', site === 'haven' ? 'Market promenade' : 'Civic boulevard');
    return kitSource(id, area, { id: '19', variant }, 'Procedural', family, 'kits/streets.ts');
  }
  return generated(id, family, 'cityConstruction.ts', area);
}

export function groundInventory(
  s: Survey,
  base: Matrix4,
  city: SettlementDefinition,
  layout: CityLayout,
) {
  const m = new Matrix4();
  const roadway = new PlaneGeometry().rotateX(-Math.PI / 2).translate(0, 0.5, 0);
  const paving = cityPaving(city, layout.blocks, layout.foundations);
  const pavement = new BufferGeometry();
  pavement.setIndex(new BufferAttribute(paving.indices, 1));
  pavement.setAttribute(
    'position',
    new InterleavedBufferAttribute(new InterleavedBuffer(paving.vertices, PAVING_STRIDE), 3, 0),
  );
  try {
    for (const [i, b] of layout.roads.entries()) {
      roadMatrix(b, m).premultiply(base);
      s.add(generated(`street/${i}`, 'Street segment', 'cityPlan.ts', 'roads'), roadway, m);
    }
    for (const [i, { id, start }] of paving.sources.entries()) {
      const area = constructionArea(id);
      if (!area) throw Error(`Missing paving area for ${id}`);
      s.add(
        generated(id, id === 'lot/apron' ? 'Approach paving' : 'Lot paving', 'cityPaving.ts', area),
        pavement,
        base,
        start,
        paving.sources[i + 1]?.start ?? paving.indices.length,
      );
    }
  } finally {
    roadway.dispose();
    pavement.dispose();
  }
  // Read every transform, including split batches past the shader's 2,048
  // instance limit. Repeated pieces keep the same keys as the live draw.
  const works = cityConstruction(city, layout);
  try {
    works.updateMatrixWorld(true);
    for (const mesh of works.children) {
      if (!(mesh instanceof InstancedMesh)) throw Error('Unexpected foundation geometry');
      const ids: string[] = mesh.userData.ids;
      if (ids.length !== mesh.count) throw Error('Missing foundation transforms');
      for (const [i, id] of ids.entries()) {
        mesh.getMatrixAt(i, m);
        m.premultiply(mesh.matrixWorld).premultiply(base);
        s.add(constructionSource(id, city.id), mesh.geometry, m);
      }
    }
  } finally {
    disposeConstruction(works);
  }
}

async function district(s: Survey, base: Matrix4, city: SettlementDefinition, state?: CityState) {
  const layout = generateCityLayout(city),
    models = new Map<string, BufferGeometry>();
  const m = new Matrix4(),
    p = new Vector3(),
    q = new Quaternion(),
    size = new Vector3();
  const skyline = urbanSite(city.id);
  const variant = skyline ? variantIndex('18', urbanNames[skyline]) : undefined;
  try {
    for (const b of layout.buildings) {
      if (state && destroyed(state, b.id)) continue;
      const area = `lots-${b.districtId}`;
      if (b.template === 'observatory') {
        if (skyline === 'helios') continue;
        await landmark(
          s,
          [
            [
              {
                ...owner('helios-observatory', area),
                family: 'Solar observatory',
                placement: 'Procedural',
              },
              base,
            ],
          ],
          'helios-observatory',
        );
        continue;
      }
      let g = models.get(b.template);
      if (!g) {
        g = createBuildingGeometry(b.template, city.style, false, city.id);
        models.set(b.template, g);
      }
      m.compose(
        p.fromArray(b.center),
        q.fromArray(b.orientation ?? [0, 0, 0, 1]),
        size.fromArray(b.size),
      ).premultiply(base);
      const family = `${b.template} · ${b.use}`;
      const source =
        variant === undefined
          ? generated(b.id, family, 'buildingGeometry', area)
          : kitSource(b.id, area, { id: '18', variant }, 'Procedural', family, 'urbanBuildings.ts');
      s.add(source, g, m);
    }
    const showLandmark = layout.buildings.some(
      (b) => b.landmark && (!state || !destroyed(state, b.id)),
    );
    streetInventory(s, base, city, showLandmark);
    groundInventory(s, base, city, layout);
  } finally {
    for (const g of models.values()) g.dispose();
  }
}

export async function inventory(site: Site, sourcesOnly = false) {
  const { station, system } = site;
  const pad = station.ports[0];
  if (!pad) throw Error('Missing inspection berth');
  const city = system.bodies
    .find((b) => b.id === station.parentId)
    ?.settlements?.find((c) => `${c.id}-spaceport` === station.id);
  const frame = new Matrix4().makeTranslation(-pad.position[0], -pad.position[1], -pad.position[2]);
  const s = new Survey(sourcesOnly);
  if (city) port(s, frame, station, pad.position[2]);
  else if (orbitalSite(site.id)) await orbital(s, frame, site.id);
  else orbitalExterior(s, frame, station);
  const guides = berthMarkings(station);
  if (guides)
    try {
      read(
        s,
        guides.geometry,
        frame,
        city ? 'port' : 'hangar',
        city || site.id === 'orbital' ? undefined : station.id,
      );
    } finally {
      guides.geometry.dispose();
    }
  if (city) await district(s, frame, city, station.cityState);
  return s.result();
}
