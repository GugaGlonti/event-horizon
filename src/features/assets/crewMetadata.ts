import { options } from '@/engine/characters/appearance';
import { suitIds, suits } from '@/engine/characters/surfacePilot';
import { characterStarts } from '@/engine/realms/characterLab';
import { courseIds } from '@/engine/realms/courseIds';
import { families, lineups } from '@/features/characters/characterLineups';
import {
  actorKey,
  clipKey,
  type Fitting,
  familyId,
  fittingKey,
  type RegisterAsset,
  rigKey,
  type StageTarget,
  scenarioKey,
  suitKey,
  type UsageKind,
} from './usage';

export const courses = [
  { id: courseIds.survey, name: 'Collision course' },
  { id: courseIds.moving, name: 'Moving station' },
  { id: courseIds.sealed, name: 'Sealed chamber' },
] as const;
export const fields = Object.keys(options) as Fitting[];
export const pilot = { type: 'stage', family: 'dogs', actor: 'crew-pilot' } as const;

export function crewMetadata(register: RegisterAsset) {
  function add(
    key: string,
    kind: UsageKind,
    label: string,
    stage: StageTarget,
    members?: string[],
  ) {
    register({ key, kind, label, stage, ...(members ? { members } : {}) });
  }
  for (const family of families) {
    const { pages, label } = lineups[family];
    const models = pages.flat();
    const first = models[0];
    if (!first) continue;
    add(
      familyId(family),
      'Families',
      `${label}s`,
      {
        type: 'stage',
        family,
        actor: first.id,
      },
      models.map((m) => actorKey(m.id)),
    );
    for (const model of models) {
      const stage = { type: 'stage', family, actor: model.id } as const;
      add(actorKey(model.id), 'Characters', model.name, stage, [
        rigKey(model.id),
        ...model.animations.map((c) => clipKey(model.id, c.name)),
      ]);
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
      add(fittingKey(field, value), 'Wardrobe', `${field} / ${value}`, {
        ...pilot,
        fitting: { field, value },
      });
    }
  for (const id of suitIds) add(suitKey(id), 'Suits', suits[id].name, { ...pilot, suit: id });
  for (const { id, name } of [...courses, ...characterStarts]) {
    const target = courses.some((c) => c.id === id)
      ? { ...pilot, course: id }
      : { type: 'visit' as const, id };
    register({
      key: scenarioKey(id),
      kind: 'Walking Scenarios',
      label: name,
      scenario: { target, roles: [] },
    });
  }
}
