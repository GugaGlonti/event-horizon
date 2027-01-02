import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { options } from '../src/engine/characters/appearance';
import { boardingLayouts } from '../src/engine/characters/boardingLayout';
import { Concourse } from '../src/engine/characters/concourse';
import { localDialogue, radioContacts } from '../src/engine/characters/crewDialogue';
import { voiceFor } from '../src/engine/characters/dialogueContent';
import { suits } from '../src/engine/characters/surfacePilot';
import { type PortSite, walkingPorts } from '../src/engine/characters/walkingPorts';
import { board, faces, factions, partners, roster } from '../src/engine/fleet/career';
import { lines as chapterLines } from '../src/engine/fleet/story/chapterOne/lines';
import { type Line, dialogue as missions } from '../src/engine/fleet/story/dialogue';
import { productionAssets } from '../src/features/assets/assetCatalogue';
import { gear, movementPlan, pilotGear } from './characterCoverage';

const io = new NodeIO();
const assets = productionAssets.filter((a) => a.category === 'character');
async function model(id: string) {
  const asset = assets.find((entry) => entry.id === `crew-${id}`);
  if (!asset) return null;
  const { file, source, lods } = asset;
  // Inspect the actual GLB without decoding mesh buffers or starting the renderer.
  const { json } = await io.binaryToJSON(await readFile(`public/assets/${file}`));
  const clips = (json.animations ?? []).map((a) => {
    assert(a.name && a.channels.length, `Invalid clip in ${file}`);
    return a.name;
  });
  assert.equal(new Set(clips).size, clips.length, `Duplicate clips in ${file}`);
  const joints = new Set(json.skins?.flatMap((skin) => skin.joints)).size;
  return { file, source, joints, clips, triangles: lods[0]?.triangles };
}

const ports = (Object.keys(walkingPorts) as PortSite[]).map((site) => {
  const deck = new Concourse(site);
  return {
    name: deck.port.name,
    conversations: deck.contacts.flatMap((c) =>
      c.verb === 'talk' ? [localDialogue(c.id, site)] : [],
    ),
  };
});
const records = await Promise.all(
  faces.map(async (id) => {
    const profile = roster[id];
    const faction = profile.folder.split('/')[0];
    assert(faction);
    const radio = radioContacts.find((call) => call.speaker === id);
    const meetings = ports.flatMap(({ name, conversations }) => {
      const exchange = conversations.find((call) => call.speaker === id);
      return exchange ? [{ location: name, exchange }] : [];
    });
    const dialogue: { location: string; lines: Pick<Line, 'id' | 'mood' | 'text'>[] }[] = [
      ...(radio ? [{ location: 'Crew radio', exchange: radio }] : []),
      ...meetings,
    ].map(({ location, exchange }) => ({
      location,
      lines: [exchange.greeting, ...exchange.replies],
    }));
    const drafts = missions.all.filter((line) => line.speaker === id);
    if (drafts.length) dialogue.push({ location: 'Story & Missions', lines: drafts });
    const cast = new Map([
      ['whiteout', 'PALE DOG'],
      ['latch', 'DARK DOG'],
      ['gravel', 'FIRST BEAR'],
      ['pewter', 'SECOND BEAR'],
    ]);
    const part = cast.get(id);
    if (part)
      dialogue.push({
        location: 'Chapter I · provisional',
        lines: chapterLines
          .filter((l) => l.speaker === part)
          .map((l) => ({
            id: `chapter-one.${l.phase}-${l.at}`,
            mood: 'serious',
            text: l.text,
          })),
      });
    const rehearsal = {
      pip: 'Seated courier',
      socket: 'Mechanic on rounds',
      juniper: 'Perched relay keeper',
    };
    const roles = [
      ...(part ? [`Chapter I · ${part} (provisional)`] : []),
      ...(id === 'socket' ? ['Dead Air · Relay test', 'Last Contact · Recorder recovery'] : []),
      ...(id === 'juniper' ? ['Dead Air · Intercom', 'Last Contact · Archived call'] : []),
      ...(id === 'pip' || id === 'socket' || id === 'juniper'
        ? [`Story & Missions · ${rehearsal[id]}`]
        : []),
      ...Object.values(factions)
        .filter((f) => f.agent === id)
        .map((f) => `${f.name} agent`),
      ...Object.values(board)
        .filter((b) => b.provider === id)
        .map((b) => b.title),
      ...(partners.some((p) => p === id) ? ['Wing partner'] : []),
    ];
    return {
      id,
      ...profile,
      faction,
      model: await model(id),
      plan: movementPlan(faction, id),
      gear: gear[id] ?? null,
      voice: voiceFor(id),
      roles,
      dialogue,
    };
  }),
);
const pilot = {
  id: 'pilot',
  name: 'Flight pilot',
  gear: pilotGear,
  species: 'Border collie',
  faction: 'dogs',
  model: await model('pilot'),
  plan: movementPlan('dogs', 'pilot'),
  options,
  suits,
  ships: Object.keys(boardingLayouts),
  ports: ports.map((p) => p.name),
};
assert.equal(
  records.filter((r) => r.model).length + Number(!!pilot.model),
  assets.length,
  'A character model has no matching profile or pilot ID',
);
const page = 'docs/character-tracker.html';
const html = await readFile(page, 'utf8');
const start = '<script id="inventory" type="application/json">';
const end = '</script>';
const at = html.indexOf(start) + start.length;
const until = html.indexOf(end, at);
assert(at >= start.length && until > at, 'Missing inventory block');
const json = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c');
const data = `\n{"pilot":${json(pilot)},"crew":[\n${records.map(json).join(',\n')}\n]}\n`;
if (html.slice(at, until) !== data) {
  assert(!process.argv.includes('--check'), 'Stale character tracker. Run npm run characters:sync');
  await writeFile(page, html.slice(0, at) + data + html.slice(until));
}
console.log(`${records.length} profiles and ${assets.length} models indexed in ${page}`);
