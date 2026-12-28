import { type BufferGeometry, Group, type Material, Mesh, Vector4 } from 'three';
import { projectedRadius } from '@/engine/rendering/renderLod';
import { localX, localZ } from '@/engine/stations/structureFrame';
import type { Assembly, Seam } from '@/engine/stations/structureKit';
import { portal } from '@/engine/stations/structureKit';
import type { StructureRun } from '@/engine/stations/structureWalk';
import { doorPocket } from '@/features/stations/elevatorDoor';
import { detailRange, junction, retire, silhouette } from './constructionShell';
import { brass, Fabricator, graphite, ivory, type Shop, sides } from './fabrication';
import { kits } from './registry';
import { transferHall } from './transferHall';
import { wayfinding } from './wayfinding';

// One glazed cap per exposed end and one illuminated collar at each connection.
function collar(shop: Shop, s: Seam) {
  const b = new Fabricator(shop);
  const { width: w, height: h } = s;
  const { width: a, height: v } = s.opening ?? portal;
  if (s.cap) {
    b.block('glass', 0, 0, h / 2, 0, w, h, 0.08);
    const count = Math.ceil(w / 2);
    for (let i = 0; i <= count; i++)
      b.block('steel', graphite, -w / 2 + (i * w) / count, h / 2, 0, 0.084, h, 0.1);
    for (const y of [0.14, h - 0.14]) b.block('steel', brass, 0, y, 0, w, 0.24, 0.14);
    b.block('amber', 0, 0, 0.28, 0, w, 0.026, 0.148);
  } else {
    if (h > v) b.block('enamel', ivory, 0, (h + v) / 2, 0, w, h - v, 0.12);
    if (w > a)
      for (const d of sides)
        b.block('enamel', ivory, (d * (a + w)) / 4, v / 2, 0, (w - a) / 2, v, 0.12);
    b.arch('steel', shop.trim, a + 0.22, v + 0.1, 0.44, 0.17, 0, 0.21);
    b.arch('amber', 0, a + 0.072, v + 0.026, 0.366, 0.029, 0, 0.218, 0);
  }
  return b.finish();
}

export function buildKitModels(shop: Shop, assembly: Assembly) {
  const geometry = new Set<BufferGeometry>();
  function own(model: Group) {
    if (shop.external.has(model)) return model;
    model.traverse((o) => {
      if (o instanceof Mesh) geometry.add(o.geometry);
    });
    return model;
  }
  const signs = wayfinding(assembly, shop);
  for (const group of signs?.groups ?? []) own(group);
  const batches = assembly.sections.map(({ plan }) => {
    if (plan.id === 'hub' || plan.id === 'cross') {
      const models = plan.id === 'cross' ? junction(shop, plan) : transferHall(shop, plan);
      for (const g of Object.values(models)) own(g);
      return models as Record<string, Group>;
    }
    const spec = kits.find((k) => k.id === plan.id);
    if (!spec) throw Error(`Missing construction kit ${plan.id}`);
    const models = spec.models(shop, plan);
    for (const group of Object.values(models)) own(group);
    for (const [i, belt] of plan.belts.entries()) {
      const beltMaker = new Fabricator(shop);
      for (const side of sides)
        beltMaker.block(
          'guide',
          0,
          side * belt.width * 0.17,
          0,
          0,
          belt.width * 0.35,
          0.012,
          0.055,
        );
      models[`belt${i}`] = own(beltMaker.finish());
    }
    return models;
  });
  const joins = assembly.seams.map((s, i) => {
    const window = batches[0]?.Window;
    return s.cap &&
      window &&
      assembly.sections[0]?.plan.id === '01' &&
      (i === 0 || assembly.sections.length === 1)
      ? window
      : own(collar(shop, s));
  });
  return {
    batches,
    far: assembly.graph ? assembly.sections.map((s) => own(silhouette(shop, s.plan))) : [],
    signs,
    joins,
    dispose() {
      signs?.dispose();
      for (const g of geometry) g.dispose();
    },
  };
}
export type Built = ReturnType<typeof buildKitModels>;
export function assemble(
  assembly: Assembly,
  built: Built,
  run: StructureRun,
  mode: string,
  part: string | null,
  shop: Shop,
) {
  const root = new Group(),
    floor = new Group();
  root.add(floor);
  const slices: {
    x: number;
    half: number;
    front: number;
    back: number;
    group: Group;
    deck?: Group;
    far?: Group;
    turn?: number;
    resident?: boolean;
    base: number;
    top: number;
  }[] = [];
  const hub = assembly.sections.find((s) => s.plan.id === 'hub');
  const junction = hub ? hub.z + 2 - hub.plan.length : 0;
  const partitions = run.drives.filter((d) => d.source.partition);
  // Keep the entire section containing a closed partition. A close look through
  // a porthole can see the adjacent section as well. Collision stays resident.
  function visibility(
    cameraX: number,
    cameraZ: number,
    focal: number,
    mirror = false,
    cameraY = 0,
  ) {
    if (assembly.graph && (mode === 'Walkthrough' || mode === 'Noclip')) {
      for (const s of slices) {
        const dx = cameraX - s.x,
          dz = cameraZ - s.front;
        const u = localX(dx, dz, s.turn),
          v = localZ(dx, dz, s.turn);
        const distance = Math.hypot(
          Math.max(0, Math.abs(u) - s.half),
          Math.max(0, v, s.back - s.front - v),
          Math.max(0, s.base - cameraY, cameraY - s.top),
        );
        // All sectors of a ring border the same visible hub. Keep their skin
        // together until the whole wheel recedes.
        const span = assembly.graph.ringCenter
          ? assembly.width * 2.7
          : Math.max(s.half * 2, s.front - s.back);
        const active = detailRange(distance, focal, !!s.resident, span);
        if (!mirror) {
          if (!active && s.resident && s.deck) {
            retire(s.group);
            retire(s.deck);
          }
          s.resident = active;
        }
        const visible = mirror ? distance < 16 : active;
        if (s.far) s.far.visible = !mirror && !active;
        s.group.visible = visible;
        if (s.deck) s.deck.visible = visible;
      }
      return;
    }
    if (mode !== 'Walkthrough' || assembly.sections.length === 1) return;
    if (assembly.districts && hub) {
      const hallDistance = Math.max(0, junction - cameraZ, cameraZ - hub.z - 2);
      const nearHall = hallDistance < 27 || projectedRadius(1, hallDistance, focal) > 20;
      for (const s of slices) {
        const dz = Math.max(s.back - cameraZ, cameraZ - s.front, 0);
        const dx = Math.max(0, Math.abs(cameraX - s.x) - s.half);
        const distance = Math.hypot(dx, dz);
        // Keep the entire transfer hall envelope. When approaching from the
        // terminal, omit deeper rooms outside the sightline through their door.
        const wall =
          nearHall && s.front === s.back && (s.front === junction || s.front === hub.z + 2);
        const depth = junction - s.front;
        const hidden =
          cameraZ >= junction &&
          depth > 0 &&
          (Math.abs(cameraX - s.x) - portal.width / 2 - 1) * depth >
            (cameraZ - junction) * (s.half + portal.width / 2 + 1);
        const visible = mirror
          ? distance < 16
          : !!wall || (!hidden && (distance < 27 || projectedRadius(1, distance, focal) > 20));
        s.group.visible = visible;
        if (s.deck) s.deck.visible = visible;
      }
      return;
    }
    // Beyond the next room the reflected image is only a few blurred pixels.
    let front = mirror ? cameraZ + 15 : Infinity,
      back = mirror ? cameraZ - 15 : -Infinity;
    for (const door of partitions) {
      if (door.progress > 0) continue;
      const z = door.origin[2];
      if (Math.abs(cameraZ - z) < 3) continue;
      if (z > cameraZ) front = Math.min(front, z);
      else back = Math.max(back, z);
    }
    for (const slice of slices) {
      const visible = slice.front >= back && slice.back <= front;
      slice.group.visible = visible;
      if (slice.deck) slice.deck.visible = visible;
    }
  }
  const doors: Material[] = [];
  const dispose = () => {
    for (const material of doors) material.dispose();
  };
  const moving: (() => number)[] = [];
  const conveyors: ((dt: number) => void)[] = [];
  if (part) {
    const model = built.batches[0]?.[part];
    if (!model) throw Error(`Unknown part ${part}`);
    root.add(model.clone());
    return { root, floor, moving, visibility, conveyors, dispose };
  }
  const inspect = mode === 'Exploded' || mode === 'Assembled';
  for (const [i, { plan, x: base, y, z, turn = 0 }] of assembly.sections.entries()) {
    const models = built.batches[i];
    if (!models) throw Error('Missing kit models');
    const group = new Group(),
      deck = new Group();
    group.position.set(base, y, z);
    deck.position.copy(group.position);
    group.rotation.y = deck.rotation.y = turn;
    const far = built.far[i]?.clone();
    if (far) {
      far.position.copy(group.position);
      far.rotation.y = turn;
      far.visible = false;
      if (mode === 'Walkthrough' || mode === 'Noclip') root.add(far);
    }
    const signs = built.signs?.groups[i];
    if (signs && mode !== 'Exploded') {
      const copy = signs.clone();

      group.add(copy);
    }
    root.add(group);
    floor.add(deck);
    slices.push({
      base: y,
      top: y + plan.height,
      x: base + 2 * Math.sin(turn),
      turn,
      ...(far ? { far } : {}),
      half: plan.width / 2,
      group,
      deck,
      front: z + 2 * Math.cos(turn),
      back: z + 2 * Math.cos(turn) - plan.length,
    });
    if (!inspect)
      for (const [j, belt] of plan.belts.entries()) {
        const marker = models[`belt${j}`];
        if (!marker) continue;
        const [x, h, d] = belt.at;
        const n = Math.min(12, Math.ceil(belt.depth / 1.1));
        for (let k = 0; k < n; k++) {
          const stripe = marker.clone();
          group.add(stripe);
          let phase = (k + 0.5) / n;
          conveyors.push((dt) => {
            if (run.services.powered('power'))
              phase = (phase + 1 - (dt * belt.speed) / belt.depth) % 1;
            stripe.position.set(x, h + 0.021, d + (phase - 0.5) * belt.depth);
          });
        }
      }
    for (const item of plan.pieces) {
      if (item.layer === 'roof' && mode === 'Layout') continue;
      if (plan.id === '01' && item.model === 'Halo' && shop.style === 'Solara Orbital') continue;
      const source = models[item.model];
      if (!source) throw Error(`Unbuilt part ${item.model}`);
      const model = source.clone();
      const [x, h, d] = item.at;
      model.position.set(x, h, d);
      model.rotation.y = item.turn ?? 0;
      const circuit = item.poweredBy;
      if (circuit)
        moving.push(() => {
          model.visible = run.services.powered(circuit);
          return Number(model.visible);
        });
      if (mode === 'Exploded' && item.explode) {
        const [dx, dy, dz] = item.explode;
        model.position.x += dx;
        model.position.y += dy;
        model.position.z += dz;
      }
      const drive = run.bindings.get(item);
      if (!inspect && drive && item.travel) {
        const [tx, ty, tz] = item.travel;
        // A shared catalogue model can serve several floors with independent
        // openings. Only the door materials need per-instance uniforms.
        let pocket: Vector4 | undefined;
        let extent = 0;
        if (item.landing !== undefined && item.solid) {
          const plane = new Vector4(Math.sign(tx), Math.sign(ty), 0, 0);
          pocket = plane;
          extent = tx ? item.solid[0] / 2 : item.solid[1];
          model.traverse((node) => {
            if (!(node instanceof Mesh)) return;
            const source: Material = node.material;
            const material = source.clone();
            material.onBeforeCompile = doorPocket(plane, source.onBeforeCompile);
            material.customProgramCacheKey = () => `pocket/${source.customProgramCacheKey()}`;
            node.material = material;
            doors.push(material);
          });
        }
        moving.push(() => {
          const t =
            item.landing === undefined
              ? drive.progress
              : (drive.elevator?.opening(item.landing) ?? 0);
          if (pocket) pocket.w = extent - t * (Math.abs(tx) + ty);
          model.position.set(x + t * tx, h + t * ty, d + t * tz);
          return t;
        });
      }
      (item.layer === 'deck' ? deck : group).add(model);
    }
  }
  if (!inspect)
    assembly.seams.forEach((s, i) => {
      const model = built.joins[i]?.clone();
      if (!model) throw Error('Missing seam');
      model.position.set(s.x, s.y, s.z);
      model.rotation.y = s.turn ?? (i === 0 ? Math.PI : 0);
      slices.push({
        base: s.y,
        top: s.y + s.height,
        x: s.x,
        turn: s.turn ?? 0,
        half: s.width / 2,
        group: model,
        front: s.z,
        back: s.z,
      });
      root.add(model);
    });
  return { root, floor, moving, visibility, conveyors, dispose };
}
