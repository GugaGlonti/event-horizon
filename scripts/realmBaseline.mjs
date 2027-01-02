import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { cpus, platform, release } from 'node:os';
import { gunzipSync, gzipSync } from 'node:zlib';
import { landingSites } from '../src/engine/realms/landingLab.ts';
import { REALMS } from '../src/engine/realms/realmDirectory.ts';
import { resolveRealm } from '../src/engine/realms/realmWorlds.ts';
import { areasFor } from '../src/engine/realms/structureAreas.ts';
import { sites } from '../src/engine/realms/structureSites.ts';
import { productionAssets } from '../src/features/assets/assetCatalogue.ts';
import { ranking, rankings, summarize } from '../src/features/assets/assetStatistics.ts';
import {
  categories,
  clipKey,
  matches,
  modelKey,
  total,
  uses,
} from '../src/features/assets/usage.ts';
import { lineups } from '../src/features/characters/characterLineups.ts';
import { stageOptions } from '../src/features/characters/combatPlayback.ts';
import { motionActors, studyMotions } from '../src/features/characters/motionStudy.ts';
import { scenarioDestination } from '../src/features/realms/launchDestinations.ts';
import { testFields, testUrl } from '../src/features/realms/testLinks.ts';
import { assemblies } from '../src/features/structures/assemblies.ts';
import { kits } from '../src/features/structures/registry.ts';
import { terrainModes } from '../src/features/structures/terrainSurvey.ts';
import { measureLibrary } from './measureRealmLibrary.mjs';
import { compareInventories } from './realmComparison.ts';

const [base = 'http://127.0.0.1:43170', mode] = process.argv.slice(2);
assert.ok(
  !mode || mode === '--capture',
  'Usage: npm run benchmark:realms -- <dev URL> [--capture]',
);
const cycles = Number(process.env.REALM_CYCLES ?? 20);
assert.ok(Number.isInteger(cycles) && cycles >= 2 && cycles <= 20, 'Use 2–20 cycles');
const output = 'test-results/milestone-16';
const reference = 'docs/verification/milestone-16/inventory.json.gz';
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();

function keyed(entries) {
  const map = new Map(entries);
  assert.equal(map.size, entries.length, 'Duplicate inventory key');
  return Object.fromEntries([...map.keys()].sort().map((key) => [key, map.get(key)]));
}

function inventory(rows) {
  const usage = keyed(rows.map((row) => [row.key, row]));
  const models = keyed(
    productionAssets.map((entry) => {
      const { id, category, animations } = entry;
      const key = modelKey(entry);
      assert.deepEqual(usage[key]?.production, { type: 'production', id });
      const clips = animations.map(({ name }) => {
        const clip = clipKey(id, name);
        assert.deepEqual(usage[clip]?.production, { type: 'production', id, clip: name });
        return clip;
      });
      return [id, { category, key, clips }];
    }),
  );
  const realms = REALMS.map(({ id }) => resolveRealm(id, true));
  const scenarios = keyed(
    realms.flatMap(({ metadata, scenarios }) =>
      scenarios.map((start) => {
        const fields = testFields(scenarioDestination(metadata.id, start.id));
        const link = testUrl(new URL(base), fields).search;
        return [`${metadata.id}/${start.id}`, { ...start, link }];
      }),
    ),
  );
  const index = new Map(Object.entries(usage));
  const groups = [...categories, 'Production models', 'Interiors', 'Furniture & Props'];
  const totals = keyed(
    groups.map((category) => {
      const members = rows.filter((row) => matches(row, category));
      return [
        category,
        {
          entries: members.length,
          ...summarize(members),
          main: members.reduce((n, r) => n + uses(r), 0),
          lab: members.reduce((n, r) => n + r.indirect, 0),
        },
      ];
    }),
  );
  for (const row of rows) {
    assert.equal(total(row.placements), row.direct, row.key);
    for (const key of row.members ?? []) assert.ok(usage[key], key);
  }
  return {
    realms: keyed(
      realms.map(({ metadata, systems, startSystemId, scenarios }) => [
        metadata.id,
        {
          ...metadata,
          startSystemId,
          systems: systems.map((s) => s.id),
          defaultScenario: scenarios[0]?.id,
          order: scenarios.map((s) => s.id),
        },
      ]),
    ),
    scenarios,
    models,
    lineups: keyed(
      Object.entries(lineups).map(([family, { pages }]) => [
        family,
        pages.map((page) => page.map((a) => a.id)),
      ]),
    ),
    stage: keyed(
      productionAssets
        .filter((a) => a.category === 'character')
        .map((a) => [a.id, stageOptions(a)]),
    ),
    comparison: keyed(motionActors.map((id) => [id, studyMotions(id)])),
    kits: keyed(kits.map(({ id, variants }) => [id, variants])),
    assemblies: keyed(
      assemblies.map((a) => [a.id, a.build().sections.map(({ plan }) => [plan.id, plan.name])]),
    ),
    sites: keyed(
      sites.map((s) => [
        s.id,
        {
          category: s.category,
          system: s.system.id,
          station: s.station.id,
          areas: areasFor(s).map(({ id, parent, views }) => ({
            id,
            parent,
            bookmarks: views.map((v) => v.name),
          })),
          layers: s.category === 'Cities' ? terrainModes : [],
        },
      ]),
    ),
    landing: keyed(
      landingSites.map((s) => [
        s.id,
        { system: s.system.id, station: s.station.id, ports: s.station.ports.map((p) => p.id) },
      ]),
    ),
    totals,
    rankings: keyed(
      groups.flatMap((group) =>
        rankings.map((order) => [
          `${group}/${order}`,
          ranking(index, group, order, '').map(({ row }) => row.key),
        ]),
      ),
    ),
    usage,
  };
}

function revision() {
  const paths = ['src', 'vite.config.ts', 'package-lock.json', 'public/assets/*.glb'];
  const dirty = git('status', '--porcelain', '-uall', '--no-renames', '-z', '--', ...paths);
  const localChanges = dirty ? dirty.split('\0').filter(Boolean) : [];
  const files = localChanges
    .filter((line) => !line.slice(0, 2).includes('D'))
    .map((line) => line.slice(3));
  const hashes = files.length ? git('hash-object', '--', ...files).split('\n') : [];
  return {
    head: git('rev-parse', 'HEAD'),
    localChanges,
    blobs: keyed(files.map((file, i) => [file, hashes[i]])),
  };
}

function timings(samples) {
  const warm = samples.slice(1);
  return Object.fromEntries(
    ['catalogueMs', 'architectureMs', 'previewMs', 'usageMs', 'exitMs'].map((field) => {
      const times = warm.map((row) => row[field]).sort((a, b) => a - b);
      const percentile = (p) => times[Math.ceil(p * times.length) - 1];
      return [
        field,
        { first: samples[0][field], warmMedian: percentile(0.5), warmP95: percentile(0.95) },
      ];
    }),
  );
}

const source = revision();
const { rows, report } = await measureLibrary(base, cycles);
assert.deepEqual(revision(), source, 'Source changed during capture. Repeat on a stable checkout.');
const current = inventory(rows);
const json = JSON.stringify(current);
const summary = {
  captured: new Date().toISOString(),
  head: source.head,
  localChanges: source.localChanges.length,
  os: `${platform()} ${release()}`,
  cpu: cpus()[0].model,
  ...report,
  timings: timings(report.samples),
  totals: current.totals,
  counts: Object.fromEntries(
    Object.entries(current).map(([name, group]) => [name, Object.keys(group).length]),
  ),
};
await mkdir(output, { recursive: true });
await writeFile(`${output}/source.json`, `${JSON.stringify(source, null, 2)}\n`);
await writeFile(`${output}/inventory.json.gz`, gzipSync(json, { level: 9 }));
await writeFile(`${output}/report.json`, `${JSON.stringify(summary, null, 2)}\n`);
console.log(output, summary.counts, summary.timings);
assert.deepEqual(report.errors, []);
if (mode !== '--capture') {
  const before = JSON.parse(gunzipSync(await readFile(reference)).toString());
  const changes = compareInventories(before, JSON.parse(json));
  await writeFile(`${output}/changes.json`, `${JSON.stringify(changes, null, 2)}\n`);
  console.log(changes.length, 'inventory differences', changes.slice(0, 10));
  if (changes.length) process.exitCode = 1;
}
