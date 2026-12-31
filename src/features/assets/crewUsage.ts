import { type Appearance, options, standard } from '@/engine/characters/appearance';
import { Concourse } from '@/engine/characters/concourse';
import { roamingResidentsEnabled } from '@/engine/characters/residentConfig';
import { recommendedSuit, suitIds, suits } from '@/engine/characters/surfacePilot';
import { type PortSite, walkingBerth, walkingPorts } from '@/engine/characters/walkingPorts';
import { SHIP_MODELS } from '@/engine/fleet/definitions';
import { productions } from '@/engine/fleet/story/productions';
import { characterStarts } from '@/engine/realms/characterLab';
import { stationStarts } from '@/engine/realms/stationVisits';
import { sites } from '@/engine/realms/structureSites';
import { movingCourse, sealedChamber, walkingCourse } from '@/engine/realms/walkingCourse';
import { crewIds, families, lineups } from '@/features/characters/characterLineups';
import {
  castClips,
  pilotClips,
  populations,
  stationClips,
  workerFitting,
} from '@/features/characters/crewBindings';
import { motionActors, originalMotion, studyMotions } from '@/features/characters/motionStudy';
import { productionAsset } from './assetCatalogue';
import {
  type AssetTarget,
  actorKey,
  clipKey,
  type Fitting,
  familyId,
  fittingKey,
  type Installation,
  rigKey,
  type StageTarget,
  scenarioKey,
  suitKey,
  total,
  type Usage,
  type UsageIndex,
  type UsageKind,
} from './usage';

const fields = Object.keys(options) as Fitting[];
const pilot = { type: 'stage', family: 'dogs', actor: 'crew-pilot' } as const;

export function addCrewUsage(index: UsageIndex) {
  function add(key: string, kind: UsageKind, label: string, stage: StageTarget): Usage {
    const row: Usage = {
      key,
      kind,
      label,
      stage,
      direct: 0,
      locations: 0,
      indirect: 0,
      placements: [],
      references: [],
      assignments: [],
      examples: [],
    };
    index.set(key, row);
    return row;
  }
  function bind(key: string, use: string | Installation) {
    const row = index.get(key);
    if (!row) throw Error(`Missing crew asset ${key}`);
    if (typeof use === 'string') row.assignments?.push(use);
    else row.placements.push(use);
  }
  for (const family of families) {
    const { pages, label } = lineups[family];
    const models = pages.flat();
    const first = models[0];
    if (!first) continue;
    const group = add(familyId(family), 'Families', `${label}s`, {
      type: 'stage',
      family,
      actor: first.id,
    });
    group.members = models.map((m) => actorKey(m.id));
    for (const model of models) {
      const stage = { type: 'stage', family, actor: model.id } as const;
      const actor = add(actorKey(model.id), 'Characters', model.name, stage);
      actor.members = [rigKey(model.id), ...model.animations.map((c) => clipKey(model.id, c.name))];
      add(rigKey(model.id), 'Rigs', `${model.name} · skeleton`, stage);
      for (const { name } of model.animations) {
        add(clipKey(model.id, name), 'Animations', `${model.name} / ${name}`, {
          ...stage,
          clip: name,
        });
      }
    }
  }
  for (const field of fields)
    for (const value of options[field]) {
      const entry = add(fittingKey(field, value), 'Wardrobe', `${field} / ${value}`, {
        ...pilot,
        fitting: { field, value },
      });
      entry.assignments?.push(`Pilot fitting · selectable ${field}`);
    }
  for (const id of suitIds) {
    const entry = add(suitKey(id), 'Suits', suits[id].name, { ...pilot, suit: id });
    entry.assignments?.push('Surface equipment selector');
    for (const air of ['clear', 'thin', 'toxic', 'dust', 'vacuum'] as const) {
      for (const thermal of ['cold', 'mild', 'heat'] as const) {
        if (recommendedSuit({ air, thermal, celsius: 0, gravity: 0, density: 0 }) === id)
          entry.assignments?.push(`Recommended · ${air} / ${thermal}`);
      }
    }
  }

  function keys(id: string, clips: readonly string[], look?: Appearance) {
    const actor = index.get(actorKey(id));
    if (!actor?.stage) throw Error(`Unlisted character ${id}`);
    return [
      actor.key,
      familyId(actor.stage.family),
      rigKey(id),
      ...clips.map((name) => clipKey(id, name)),
      ...(look ? fields.map((field) => fittingKey(field, look[field])) : []),
    ];
  }
  // The comparison borrows existing clips. It creates no production roles or new GLBs.
  for (const id of motionActors) {
    const row = index.get(actorKey(id));
    if (!row?.stage) continue;
    const clips = [...new Set(studyMotions(id).map(originalMotion))];
    for (const key of keys(id, clips)) {
      const clip = index.get(key)?.stage?.clip;
      index.get(key)?.examples?.push({
        name: `Motion review · ${row.label}`,
        target: { ...row.stage, course: 'motion-review', clip: clip ?? clips[0] ?? 'Idle' },
      });
    }
  }
  function occupants(deck: Concourse) {
    const roles: { id: string; label: string; assets: string[] }[] = [];
    for (const c of deck.contacts)
      if (c.verb === 'talk')
        roles.push({
          id: c.id,
          label: c.label,
          assets: keys(`crew-${c.id}`, stationClips(c.id === 'pip')),
        });
    for (const [i, p] of [...deck.residents, ...deck.workers].entries()) {
      const staff = deck.staff.find((s) => s.body === p.body);
      roles.push({
        id: p.id,
        label: staff?.name ?? p.id,
        assets: keys(pilot.actor, pilotClips, workerFitting(i)),
      });
    }
    if (roamingResidentsEnabled && deck.wing)
      roles.push({
        id: 'attendant',
        label: 'Attendant',
        assets: keys(pilot.actor, pilotClips, workerFitting(4)),
      });
    return roles;
  }
  for (const key of keys(pilot.actor, pilotClips, standard))
    bind(key, 'Player pilot · boarding and walking');
  const cockpitPilot = keys(pilot.actor, ['Controls']);
  for (const model of Object.values(SHIP_MODELS)) {
    const assignment = `${productionAsset(model.asset).name} · cockpit forepaws`;
    for (const key of cockpitPilot) bind(key, assignment);
  }
  // The same contacts are reachable from multiple pads at a single destination.
  for (const site of Object.keys(walkingPorts) as PortSite[]) {
    const deck = new Concourse(site, 'standard', walkingPorts[site].ports[0]);
    for (const { id, label, assets } of occupants(deck))
      for (const key of assets) bind(key, { site, id, label, count: 1 });
  }
  // These are static scenario bindings. A running visit can change pilot and suit.
  function scenario(id: string, name: string, target: AssetTarget) {
    const roles: { key: string; name: string }[] = [];
    const row: Usage = {
      key: scenarioKey(id),
      kind: 'Walking Scenarios',
      label: name,
      scenario: { target, roles },
      direct: 0,
      locations: 0,
      indirect: 0,
      placements: [],
      references: [],
    };
    index.set(row.key, row);
    return (label: string, assets: string[], start = target) => {
      const actor = assets[0];
      if (!actor) return;
      roles.push({ key: actor, name: label });
      row.indirect++;
      for (const key of assets)
        index.get(key)?.examples?.push({ target: start, name: `${name} · ${label}` });
    };
  }
  for (const [deck, name] of [
    [walkingCourse, 'Collision course'],
    [movingCourse, 'Moving station'],
    [sealedChamber, 'Sealed chamber'],
  ] as const) {
    const start = { ...pilot, course: deck.id };
    const role = scenario(deck.id, name, start);
    for (const actor of crewIds)
      role(index.get(actorKey(actor))?.label ?? actor, keys(actor, pilotClips.slice(0, -1)), {
        ...start,
        actor,
      });
  }
  for (const start of characterStarts) {
    const role = scenario(start.id, start.name, { type: 'visit', id: start.id });
    if (start.id === 'flight-baseline') continue;
    role('Pilot', keys(pilot.actor, pilotClips));
    const loc = start.location;
    if (loc.kind !== 'berth' || !loc.port) continue;
    const native = stationStarts.some((s) => s.id === start.id);
    const system = native ? sites.find((s) => s.station.id === loc.station)?.system : undefined;
    const berth = walkingBerth(loc.station, loc.port, system);
    if (!berth) continue;
    const deck = new Concourse(
      berth.key,
      populations[start.id],
      berth.pad,
      false,
      undefined,
      berth.site,
      !native || start.id === 'orbital-lounge',
    );
    for (const person of occupants(deck)) role(person.label, person.assets);
  }
  for (const key of keys(pilot.actor, pilotClips)) {
    const item = index.get(key);
    item?.examples?.push({
      target: item.stage ?? pilot,
      name: 'Story & Missions · Arrivals · Pilot',
    });
  }
  for (const { title, scene } of Object.values(productions))
    for (const id of ['pilot', 'socket'] as const) {
      const actor = `crew-${id}` as const;
      const clips = new Set(
        scene.cues.flatMap((c) => (c.kind === 'pose' && c.role === id ? [c.clip] : [])),
      );
      for (const key of keys(actor, [...clips])) {
        const item = index.get(key);
        const target = item?.stage ?? index.get(actorKey(actor))?.stage;
        if (target) item?.examples?.push({ target, name: `Story & Missions · ${title} · ${id}` });
      }
    }
  for (const id of ['pip', 'socket', 'juniper'] as const) {
    for (const key of keys(`crew-${id}`, castClips(id))) {
      const item = index.get(key);
      const target = item?.stage ?? index.get(actorKey(`crew-${id}`))?.stage;
      if (target) item?.examples?.push({ target, name: `Story & Missions · Arrivals · ${id}` });
    }
  }
  const performances = {
    'crew-whiteout': ['Idle', 'Run', 'Stressed', 'Angry', 'Walk', 'Talk', 'Listen', 'Controls'],
    'crew-latch': ['Idle', 'Talk', 'Happy', 'Run', 'Listen', 'Angry'],
    'crew-gravel': ['Study', 'Talk', 'Walk', 'Stressed'],
    'crew-pewter': ['Study', 'Stressed', 'Run', 'Angry', 'Sit', 'Stand'],
  } as const;
  for (const actor of Object.keys(performances) as (keyof typeof performances)[]) {
    for (const key of keys(actor, [...performances[actor]])) {
      const item = index.get(key);
      const target = item?.stage ?? index.get(actorKey(actor))?.stage;
      if (target) item?.examples?.push({ target, name: `Chapter I · ${actor.slice(5)}` });
    }
  }
  for (const row of index.values()) {
    if (!row.stage) continue;
    row.direct = total(row.placements);
    row.locations = new Set(row.placements.map((p) => p.site)).size;
    row.indirect = row.examples?.length ?? 0;
  }
}
