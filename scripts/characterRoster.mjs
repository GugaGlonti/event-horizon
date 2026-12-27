import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const root = 'public/assets/characters/';
const read = async (file) => JSON.parse(await readFile(root + file, 'utf8'));
const roster = {};
for (const group of (await read('manifest.json')).factions) {
  assert(/^[a-z][a-z0-9-]*$/.test(group.id));
  const { characters } = await read(group.manifest);
  for (const entry of characters) {
    const c = await read(`${group.id}/${entry.profile}`);
    assert(c.id === entry.id && c.factionId === group.id && !roster[c.id]);
    assert(/^[a-z][a-z0-9-]*$/.test(c.id) && c.id !== 'pilot');
    assert.equal(entry.profile, `${c.id}/profile.json`);
    assert.equal(c.portrait, 'portrait.webp');
    for (const action of ['idle', 'laugh']) {
      assert.equal(c.animations[action].src, `animations/${action}.webp`);
    }
    const folder = `${group.id}/${c.id}`;
    const clips = ['portrait.webp', 'animations/idle.webp', 'animations/laugh.webp'];
    for (const mood of ['neutral', 'happy', 'angry', 'serious', 'stressed']) {
      assert.equal(c.moods[mood].still, `expressions/${mood}.webp`);
      assert.equal(c.moods[mood].talk, `animations/talk-${mood}.webp`);
      clips.push(c.moods[mood].still, c.moods[mood].talk);
    }
    for (const path of clips) {
      const data = await readFile(`${root + folder}/${path}`);
      assert.equal(data.toString('ascii', 8, 12), 'WEBP');
      assert.equal(data.includes(Buffer.from('ANMF')), path.startsWith('animations/'));
    }
    const { name, species, role, disposition, bio, sampleLine } = c;
    roster[c.id] = {
      folder,
      name,
      species: c.breed ?? species,
      role,
      disposition,
      bio,
      sampleLine,
    };
  }
}
const output = 'src/engine/fleet/roster.json';
const contents = `${JSON.stringify(roster, null, 2)}\n`;
if (process.argv.includes('--check')) {
  assert(
    (await readFile(output, 'utf8')) === contents,
    'Stale roster. Run npm run characters:sync',
  );
} else if (
  (await readFile(output, 'utf8').catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  })) !== contents
) {
  await writeFile(output, contents);
}
console.log(Object.keys(roster).length, 'crew profiles validated');
