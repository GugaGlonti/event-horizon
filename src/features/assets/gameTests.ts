import { fleetGroups, portFits, SHIP_MODELS, type ShipModelId } from '@/engine/fleet/definitions';
import { characterStarts } from '@/engine/realms/characterLab';
import { landingSites } from '@/engine/realms/landingLab';
import { crew } from '@/features/characters/characterLineups';
import type { LinkFields } from '@/features/realms/testLinks';
import { structureOptions } from './assetLinks';
import { courses, pilot } from './crewMetadata';
import type { AssetRecord } from './searchCatalogue';

export type GameTest = { name: string; subject: string } & (
  | { kind: 'visit'; id: string }
  | { kind: 'characters' | 'architecture'; options: LinkFields }
);

const models = fleetGroups.flatMap((group) => group.models);

export function gameTests(item: AssetRecord): GameTest[] {
  const tests: GameTest[] = [];
  const scenario = item.scenario?.target;
  const actor = item.stage?.actor;
  const hull = models.find((id) => SHIP_MODELS[id].asset === item.production?.id);
  for (const course of courses) {
    for (const member of crew) {
      if (
        scenario?.type === 'stage'
          ? scenario.course !== course.id
          : member.id !== actor || (item.kind !== 'Characters' && item.kind !== 'Rigs')
      )
        continue;
      tests.push({
        kind: 'characters',
        name: course.name,
        subject: member.name,
        options: { actor: member.id, course: course.id, mode: 'Profile' },
      });
    }
  }
  for (const start of characterStarts) {
    if (
      scenario?.type === 'visit'
        ? scenario.id !== start.id
        : !(hull === start.fleetModel || (actor === pilot.actor && item.kind === 'Characters'))
    )
      continue;
    tests.push({
      kind: 'visit',
      id: start.id,
      name: start.name,
      subject: 'Flight pilot · fixed P-8 Peregrine',
    });
  }
  function landing(site: (typeof landingSites)[number], portId: string, model: ShipModelId) {
    const port = site.station.ports.find((p) => p.id === portId);
    if (!port || !portFits(model, port.clearance)) return;
    for (const mode of ['Approach', 'Boarding']) {
      tests.push({
        kind: 'architecture',
        name: `${site.name} / ${port.name} · ${mode}`,
        subject: SHIP_MODELS[model].name,
        options: { category: 'Landing Spots', asset: site.id, port: port.id, hull: model, mode },
      });
    }
  }
  const studio = landingSites[0];
  const spot = studio?.station.ports[0];
  if (hull && studio && spot) landing(studio, spot.id, hull);
  for (const target of item.targets) {
    if (target.type === 'kit' || target.type === 'assembly') {
      if (target.type === 'kit' && target.part) continue;
      tests.push({
        kind: 'architecture',
        name: item.label,
        subject: 'On foot · local deck',
        options: { ...structureOptions(target), mode: 'Walkthrough' },
      });
    } else if (
      target.type === 'site' &&
      item.kind !== 'Areas' &&
      target.site.station.ports.length
    ) {
      tests.push({
        kind: 'architecture',
        name: `${target.site.name} · Flight`,
        subject: 'Fixed P-8 Peregrine',
        options: { ...structureOptions(target), mode: 'Flight' },
      });
    } else if (target.type === 'pad') {
      for (const model of models) landing(target.site, target.port, model);
    }
  }
  return tests;
}
