import { readScene, sceneLine } from '../src/engine/fleet/story/cinematic';
import { dialogue } from '../src/engine/fleet/story/dialogue';
import { discoverySchedule } from '../src/engine/fleet/story/labSchedule';
import { productions } from '../src/engine/fleet/story/productions';
import { compileSchedule, routeReport } from '../src/engine/fleet/story/schedule';
import { SYSTEMS } from '../src/engine/world/systems';

const missions = compileSchedule(discoverySchedule, SYSTEMS);
console.log('Beat | Requires | Berth | Checkpoints | Outcomes | Load · Time · Reward');
console.log(routeReport(missions));
for (const { entry, beat, card } of missions) {
  if (entry?.kind !== 'activity') continue;
  console.log(
    `Optional · ${beat} · ${entry.range / 1000} km · pay ${card.credits} CR ${entry.replay}`,
  );
  console.log(entry.hail, dialogue.radio(entry.hail).text);
}

console.log('Contact support · beat | evidence | introduction | assisted departure');
const reported = new Set<string>();
for (const { schedule } of Object.values(productions)) {
  for (const { beat, support } of compileSchedule(schedule, SYSTEMS)) {
    if (!support || reported.has(support.briefing)) continue;
    reported.add(support.briefing);
    const evidence = [support.fact, support.entitlement].filter(Boolean).join(' + ');
    console.log(`${beat} | ${evidence} | ${support.briefing} | ${support.departure.instruction}`);
    console.log(dialogue.get(support.briefing).text);
  }
}

const seconds = (t: number) => (t / 120).toFixed(3);
for (const { title, schedule, scene: input } of Object.values(productions)) {
  const mission = compileSchedule(schedule, SYSTEMS).find((m) => m.beat === input.beat);
  if (!mission?.dialogue?.briefing) throw Error(`Missing production binding for ${title}`);
  const scene = readScene(input, mission);
  console.log(`\n${title} / scene v${scene.version} · revision ${scene.revision}`);
  console.log(routeReport([mission]));
  console.log('Start–end seconds | Shot | Anchor | FOV');
  for (const [i, s] of scene.shots.entries()) {
    console.log(
      `${seconds(s.at)}–${seconds(scene.shots[i + 1]?.at ?? scene.exit.at)} | ${s.id} | ${s.anchor} | ${s.lens[0]} → ${s.endLens[0]}`,
    );
  }
  console.log('Cues and subtitles · seconds of scene time');
  for (const c of scene.cues) {
    const t = seconds(c.at);
    if (c.kind === 'title' || c.kind === 'line') {
      const label = c.kind === 'title' ? c.text : `${c.space} · ${c.line} · ${sceneLine(c).text}`;
      console.log(`${t}–${seconds(c.at + c.duration)} | ${label}`);
    } else if (c.kind === 'sound') console.log(`${t} | ${c.sound} · gain ${c.gain}`);
  }
  console.log(
    `${seconds(scene.prompt.at)} | ${scene.prompt.key} · ${scene.prompt.text} · ${seconds(scene.prompt.window)} s active · retry ${scene.prompt.retry}`,
  );
  console.log('Interactive dialogue and radio');
  const route = mission.dialogue;
  const ids = [
    ...dialogue.route(scene.exit.node, ['accept']),
    ...dialogue.route(
      route.terminal,
      mission.card.outcomes.map((o) => o.id),
    ),
  ];
  for (const id of ids) {
    const node = dialogue.get(id);
    console.log(id, node.text);
    for (const choice of node.choices ?? [])
      console.log(`  ${choice.label} → ${choice.next ?? choice.result}`);
  }
  for (const id of route.hail) console.log(id, dialogue.radio(id).text);
}
