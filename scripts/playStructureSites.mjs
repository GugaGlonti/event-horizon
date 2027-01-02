import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { inspectArchitecture } from './inspectArchitecture.mjs';
import { walkToRelay } from './walkToRelay.mjs';

const [base = 'http://127.0.0.1:43170', output = 'test-results/sites'] = process.argv.slice(2);
const suite = process.argv[4];
const stationSuite = suite === 'stations' || suite === 'station-inspection';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE || undefined,
  args: ['--enable-webgl', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
});
const viewport = { width: 1600, height: 900 };
const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
page.setDefaultTimeout(25000);
const errors = [];
const report = { viewport, errors, views: {} };
const stationSystems = {
  orbital: 'solara',
  eclipse: 'nivalis',
  foundry: 'kharon',
  'vesper-outpost': 'vesper',
  'meridian-orbital': 'meridian',
  'pelagia-orbital': 'pelagia',
  'ignis-orbital': 'ignis',
  'elysion-orbital': 'elysion',
};
const stationIds = Object.keys(stationSystems);
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error' || /WebGL.*warning|Multiple instances|same key/i.test(m.text()))
    errors.push(m.text().slice(0, 320));
});
const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
const click = (name) => page.getByRole('button', { name, exact: true }).click();
const field = (name) => page.getByRole('combobox', { name, exact: true });
const catalogue = (name) => page.getByRole('region', { name, exact: true });
const selected = (name) =>
  catalogue(name).locator('button[aria-pressed=true]').getAttribute('value');
const lists = new Set([
  'Construction kit',
  'Assembly',
  'Station',
  'City',
  'District / Facility',
  'Environment',
  'Landing spot',
]);
async function choices(name) {
  const options = lists.has(name)
    ? catalogue(name).locator('button[value]')
    : field(name).locator('option');
  await options.first().waitFor({ state: 'attached' });
  return options.evaluateAll((nodes) => nodes.map((n) => n.value));
}
async function choose(name, value) {
  if (lists.has(name)) {
    await catalogue(name).locator(`button[value="${value}"]`).click();
    assert.equal(await selected(name), value);
    return;
  }
  await field(name).selectOption(value);
  await field(name).blur();
}
const bookmark = (label) => choose('Bookmark', { label });
async function checkMantaDefault() {
  await page.locator('[data-view="Three-quarter"]').waitFor();
  assert.equal(await selected('Station'), 'orbital');
  assert.equal(await field('Bookmark').locator('option', { hasText: 'Twelve pads' }).count(), 1);
}
const shot = (name) => page.screenshot({ path: join(output, `${name}.jpg`), quality: 95 });
const read = () => page.evaluate(() => window.eventHorizonLab?.status());
async function ready(walk = false) {
  await page.waitForFunction((walk) => {
    const s = window.eventHorizonLab?.status();
    return (
      s?.realmId === 'structure-lab' &&
      s.flightPhase === 'flying' &&
      s.rendering.fps > 0 &&
      s.surface.phase === 'landed' &&
      (!walk || (s.pilot === 'walking' && s.grounded && s.pilotAsset === 'ready'))
    );
  }, walk);
  await page.getByText('Loading planetary terrain…', { exact: true }).waitFor({ state: 'hidden' });
  assert.equal(
    await page.locator('canvas:not([aria-label="Local terrain and deck plan"])').count(),
    1,
  );
}
async function capture(name, walk = false, measure = false) {
  await ready(walk);
  if (process.argv[4] === 'cities') {
    // A globe or a single face behind the city is not a ready terrain stream.
    await page.waitForFunction(() => {
      const r = window.eventHorizonLab?.status().rendering;
      return r && r.terrainPatches > 6 && r.terrainDepth >= 6 && r.cityBlocks > 0;
    });
  }
  await page.waitForTimeout(measure ? 2600 : 1200);
  const metrics = measure
    ? await page.evaluate(async () => {
        const frame = () => new Promise((r) => requestAnimationFrame(r));
        let last = await frame();
        const start = last;
        const times = [];
        do {
          const t = await frame();
          times.push(t - last);
          last = t;
        } while (last - start < 3000);
        times.sort((a, b) => a - b);
        return {
          fps: +((1000 * times.length) / (last - start)).toFixed(2),
          p95: times[Math.ceil(times.length * 0.95) - 1],
        };
      })
    : {};
  const s = await read();
  const { draws, triangles, geometries, textures, workerFailures } = s.rendering;
  assert.equal(workerFailures, 0);
  assert.equal(s.pilot, walk ? 'walking' : 'seated');
  const result = {
    ...metrics,
    ...(process.argv[4] === 'cities' && {
      terrainPatches: s.rendering.terrainPatches,
      terrainDepth: s.rendering.terrainDepth,
      terrainCache: s.rendering.terrainCache,
      cityBlocks: s.rendering.cityBlocks,
      cameraAltitude: s.rendering.cameraAltitude,
      detailBlocks: s.rendering.detailBlocks,
      visualMiB: s.rendering.visualMiB,
      missingTiles: s.rendering.scenery.missing,
      workerFailures,
    }),
    draws,
    triangles,
    geometries,
    textures,
    room: s.room,
    berth: s.berth,
  };
  console.log(name, JSON.stringify(result));
  report.views[name] = result;
  await shot(name);
  assert.deepEqual(errors, []);
}
async function scope(id, status) {
  await choose('District / Facility', id);
  assert.equal(await page.locator('[data-status]').getAttribute('data-status'), status);
  assert.equal(await field('Bookmark').inputValue(), '0');
  assert.equal(await field('Visibility').inputValue(), 'In Context');
}
async function compare(name, measure = false) {
  assert.deepEqual(await choices('Visibility'), ['In Context', 'Isolated', 'Highlighted']);
  for (const v of ['In Context', 'Isolated', 'Highlighted', 'In Context']) {
    await choose('Visibility', v);
    await capture(`${name}-${v.replace(' ', '').toLowerCase()}`, false, measure);
  }
  const draws = (v) => report.views[`${name}-${v}`].draws;
  assert(draws('isolated') < draws('incontext'));
  assert(draws('highlighted') > draws('incontext'));
}
async function checkNoclipSpeed(name, height) {
  const selector = field('Shift speed');
  const lift = async (shift) => {
    const start = await height();
    if (shift) await page.keyboard.down(shift);
    await page.keyboard.down('r');
    await page.waitForTimeout(650);
    await page.keyboard.up('r');
    if (shift) await page.keyboard.up(shift);
    await page.waitForTimeout(300);
    return (await height()) - start;
  };
  const normal = await lift();
  const before = await height();
  await selector.selectOption('25');
  await page.waitForTimeout(300);
  assert(Math.abs((await height()) - before) < 0.1, 'Speed change moved the camera');
  const boosted = await lift(name === 'kit' ? 'ShiftLeft' : 'ShiftRight');
  const released = await lift();
  assert(normal > 0 && released > 0 && boosted > 5 * Math.max(normal, released));
  assert.equal(
    await page.locator('footer').evaluate((el) => el.scrollWidth <= el.clientWidth),
    true,
  );
  await shot(`${name}-noclip`);
  report.views[name] = { normal, boosted, released };
  console.log(name, report.views[name]);
}
try {
  await page.goto(base);
  // The inspector intentionally keeps a separate orbit per bookmark for this tab.
  // Check all persistent storage and every other session key for accidental writes.
  const storage = () =>
    page.evaluate(() =>
      JSON.stringify([
        localStorage,
        Object.fromEntries(
          Object.entries(sessionStorage).filter(
            ([key]) => !key.startsWith('event-horizon:assets:camera:v1:'),
          ),
        ),
      ]),
    );

  await page.locator('[data-launch-id="structure-lab"]').click();
  await page.getByRole('tab', { name: 'Architecture', exact: true }).click();
  await page.locator('[aria-label="Parts catalogue"] img').nth(5).waitFor();
  assert.deepEqual(
    await page
      .getByRole('tablist', { name: 'Architecture categories' })
      .getByRole('tab')
      .allTextContents(),
    [
      'Kits',
      'Assemblies',
      'Interiors',
      'Furniture & Props',
      'Cities',
      'Space Stations',
      'Landing Spots',
    ],
  );
  assert.deepEqual(
    await choices('Construction kit'),
    Array.from({ length: 26 }, (_, i) => String(i + 1).padStart(2, '0')),
  );
  const before = await storage();
  await shot('kits');
  if (process.argv[4] === 'noclip') {
    report.viewport = { width: 1060, height: 630 };
    await page.setViewportSize(report.viewport);
    await click('Noclip');
    await click('Stats');
    await page.getByText(/Y [-.0-9]+ m · Z/).waitFor();
    assert.equal(await field('Shift speed').inputValue(), '0');
    await checkNoclipSpeed('kit', async () => {
      const stats = await page.locator('#lab-readout').textContent();
      return Number(stats.match(/Y ([-.0-9]+) m/)?.[1]);
    });
    await page.keyboard.press('Escape');
    assert.equal(await field('Shift speed').count(), 0);
  }
  await page.getByRole('tab', { name: 'Kits', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  assert.deepEqual(await choices('Assembly'), [
    'terminal',
    'route',
    'port',
    'campus',
    'wheel',
    'boarding',
    'reception',
    'medical',
    'engineering',
    'relay',
    'access',
  ]);
  await page.waitForTimeout(500);
  await shot('assemblies');
  if (!stationSuite && suite !== 'manta') {
    for (const name of ['Interiors', 'Furniture & Props', 'Cities']) {
      await page.keyboard.press('ArrowRight');
      await page.getByRole('tab', { name, exact: true, selected: true }).waitFor();
    }
    await ready();
    assert.deepEqual(await choices('City'), ['helios', 'haven', 'rime']);
  }
  if (suite === 'landing') {
    await ready();
    await page.getByRole('button', { name: /Inspect landing spots/i }).click();
    await ready();
    assert.equal(await selected('Environment'), 'helios');
    const hulls = await choices('Hull');
    assert.deepEqual(hulls.sort(), [
      'bastion',
      'finch',
      'gantry',
      'harrow',
      'mule',
      'nomad',
      'osprey',
      'parallax',
      'peregrine',
      'rampart',
      'swift',
      'tern',
      'wayfarer',
    ]);
    await choose('Landing spot', 'pad-3');
    await capture('helios-3');
    assert.equal((await read()).berth, 'pad-3');
    await page.getByLabel('Walkable surfaces').check();
    await click('Top');
    await capture('helios-support');
    const roundTrip = async (id, port) => {
      await page.getByRole('button', { name: 'F · Exit ship' }).waitFor();
      await page.keyboard.press('f');
      await capture(`${id}-walking`, true);
      assert.equal((await read()).berth, port);
      await page.getByRole('region', { name: 'Walking minimap' }).waitFor();
      const start = (await read()).foot;
      await page.keyboard.down('w');
      await page.waitForFunction(({ x, z }) => {
        const foot = window.eventHorizonLab?.status().foot;
        return foot && Math.hypot(foot.x - x, foot.z - z) > 0.1;
      }, start);
      await page.keyboard.up('w');
      await page.keyboard.press('f');
      await page.waitForFunction(() => window.eventHorizonLab?.status().pilot === 'seated');
      assert.equal((await read()).berth, port);
      await page.keyboard.press('Tab');
      await page.waitForFunction(() => window.eventHorizonLab?.status().surface.phase !== 'landed');
      await page.keyboard.press('Escape');
      await ready();
    };
    report.landing = [];
    async function workflows(id, host, port, model) {
      const marks = page.getByRole('checkbox', { name: 'Marks', exact: true });
      const original = await marks.isChecked();
      await marks.click();
      const approach = page.locator('aside p').filter({ hasText: /^Approach ·/ });
      const authored = await approach.textContent();
      await click('Edit');
      const x = page.getByLabel('Approach X', { exact: true });
      await x.fill(String(Number(await x.inputValue()) + 0.5));
      await click('Apply placement');
      const draft = await approach.textContent();
      assert.notEqual(draft, authored);
      await page.getByText(/· Draft/).waitFor();
      for (const mode of ['Boarding', 'Approach']) {
        await click(mode === 'Boarding' ? 'Test boarding' : 'Test landing');
        if (mode === 'Approach') {
          await page.waitForFunction(
            () =>
              window.eventHorizonLab?.status().scenarioId === 'landing-approach' &&
              window.eventHorizonLab.status().padStatus === 'aligning',
          );
          await shot(`${id}-inbound`);
          await page.waitForFunction(
            () => window.eventHorizonLab?.status().surface.phase === 'landed',
            null,
            { timeout: 90000 },
          );
        }
        await ready();
        const state = await read();
        assert.equal(state.scenarioId, `landing-${mode.toLowerCase()}`);
        assert.equal(state.model, model);
        assert.equal(state.berth, port);
        await roundTrip(`${id}-${mode}`, port);
        assert.equal(await selected('Environment'), host);
        assert.equal(await selected('Landing spot'), port);
        assert.equal(await field('Hull').inputValue(), model);
        assert.equal(await marks.isChecked(), !original);
        await page.getByText(/· Draft/).waitFor();
        assert.equal(await approach.textContent(), draft);
        report.landing.push({ host, port, model, mode, authored, draft, returned: true });
      }
      await click('Reset spot');
      await ready();
      assert.equal(await marks.isChecked(), original);
      assert.equal(await approach.textContent(), authored);
      assert.equal(await page.getByText(/· Draft/).count(), 0);
    }
    await workflows('helios', 'helios', 'pad-3', 'peregrine');
    await choose('Environment', 'landing-studio');
    await ready();
    await page.setViewportSize({ width: 980, height: 600 });
    for (const name of ['Marks', 'Signal', 'Lights', 'Number']) {
      const box = page.getByRole('checkbox', { name, exact: true });
      assert.equal(await box.isChecked(), false);
      await box.check();
    }
    await click('Edit');
    await page.getByLabel('Yaw (°)').fill('90');
    await click('Apply placement');
    await capture('empty-edited');
    await click('Reset spot');
    await ready();
    assert.equal(await page.getByLabel('Marks', { exact: true }).isChecked(), false);
    await choose('Environment', 'orbital');
    await ready();
    await choose('Landing spot', 'hangar-5');
    await ready();
    await choose('Hull', 'osprey');
    await capture('manta-osprey');
    assert.equal((await read()).model, 'osprey');
    await workflows('manta', 'orbital', 'hangar-5', 'osprey');
    await click('Open station ↗');
    await ready();
    assert.equal(await selected('Station'), 'orbital');
  } else if (process.argv[4] === 'noclip') {
    await ready();
    await click('Noclip');
    assert.equal(await field('Shift speed').inputValue(), '25');
    await field('Shift speed').selectOption('0');
    await page.getByText(/Shift 115 m\/s/).waitFor();
    if (Number.isFinite((await read()).rendering.cameraAltitude))
      await checkNoclipSpeed('city', async () => (await read()).rendering.cameraAltitude);
    else await field('Shift speed').selectOption('25');
    await page.getByText(/Shift 575 m\/s/).waitFor();
    assert.equal((await read()).surface.phase, 'landed');
    await click('Flight');
    assert.equal(await field('Shift speed').count(), 0);
    await ready();
  } else if (process.argv[4] === 'flight') {
    for (const id of ['helios', 'haven', 'rime', ...stationIds]) {
      if (id === 'orbital') {
        await page.setViewportSize({ width: 1060, height: 630 });
        await tab('Space Stations');
        await scope('hangar', 'Authored');
      } else if (id in stationSystems) {
        await choose('Station', id);
        if (id === 'eclipse' || id === 'foundry') await scope('hangar', 'Authored');
      } else if (id !== 'helios') await choose('City', id);
      await ready();
      if (id === 'eclipse' || id === 'foundry') {
        // The second hangar bookmark is a walkable berth on both authored stations.
        await bookmark('Berth exterior');
        await click('Noclip');
      } else if (id in stationSystems && id !== 'orbital') await bookmark('Berth approach');
      else await choose('Bookmark', '1');
      await page.getByRole('button', { name: 'Noclip', pressed: true }).waitFor();
      await page.keyboard.press('c');
      assert.equal((await read()).camera, 'chase');
      await choose('Visibility', 'Isolated');
      await click('Flight');
      const departure = `structure-${id}-flight`;
      await page.waitForFunction(
        (name) => window.eventHorizonLab?.status()?.scenarioId === name,
        departure,
      );
      await capture(`${id}-departure`);
      assert.equal(await field('Visibility').inputValue(), 'In Context');
      assert(await field('Visibility').isDisabled());
      assert.equal((await read()).model, 'peregrine');
      if (id === 'haven') await page.getByRole('button', { name: /Take off/i }).click();
      else await page.keyboard.press('Tab');
      await page.waitForFunction(
        () => window.eventHorizonLab.status().surface.phase === 'taking-off',
      );
      await page.waitForFunction(
        () => window.eventHorizonLab.status().surface.phase === 'flying',
        null,
        { timeout: 60000 },
      );
      assert.equal((await read()).berth, null);
      await page.keyboard.down('w');
      await page.waitForFunction(() => window.eventHorizonLab.status().speed > 45);
      await page.keyboard.up('w');
      await shot(`${id}-flying`);
      await page.keyboard.press('c');
      await page.waitForFunction(() => window.eventHorizonLab.status().camera === 'cockpit');
      await shot(`${id}-cockpit`);
      await click('Reset ship');
      await ready();
      assert.equal((await read()).scenarioId, departure);
      await click('Noclip');
      await page.waitForFunction((name) => {
        const s = window.eventHorizonLab?.status();
        return s && s.scenarioId !== name;
      }, departure);
      await ready();
      await page.keyboard.press('Tab');
      assert.equal((await read()).surface.phase, 'landed');
      assert.equal(await field('Visibility').inputValue(), 'Isolated');
    }
  } else if (process.argv[4] === 'cities' || process.argv[4] === 'rides') {
    const rides = process.argv[4] === 'rides';
    for (const id of ['helios', 'haven', 'rime']) {
      await choose('City', id);
      await choose('Lighting', id === 'rime' ? 'Twilight' : 'Day');
      if (!rides) {
        await capture(`${id}-overview`, false, true);
        await choose('Bookmark', '1');
        await capture(`${id}-flight`, false, true);
        const overview = report.views[`${id}-overview`];
        const flight = report.views[`${id}-flight`];
        assert(overview.cameraAltitude > flight.cameraAltitude);
        assert(flight.terrainDepth > overview.terrainDepth);
        assert(flight.detailBlocks.length > 0 && flight.detailBlocks.length <= 16);
        assert.notDeepEqual([...overview.detailBlocks].sort(), [...flight.detailBlocks].sort());
        await choose('Bookmark', '2');
        await capture(`${id}-street`, true, true);
        const street = report.views[`${id}-street`];
        assert.equal(street.cameraAltitude, undefined);
        for (const view of [overview, flight, street]) {
          assert(view.visualMiB <= 32 && view.terrainCache <= 384);
          assert.equal(view.missingTiles, 0);
          assert.equal(view.berth, overview.berth);
        }
        continue;
      }
      await scope('transit', 'Hybrid');
      await bookmark('Ride to North Gardens');
      await ready(true);
      const room = async (label, timeout = 14000) =>
        page.waitForFunction((t) => window.eventHorizonLab?.status()?.room?.includes(t), label, {
          timeout,
        });
      await room('Walk on');
      await shot(`${id}-platform`);
      await page.keyboard.down('w');
      await room('Walk off');
      await page.waitForTimeout(1310);
      await page.keyboard.up('w');
      await page.waitForTimeout(12800);
      await capture(`${id}-cruise`, true);
      assert(!report.views[`${id}-cruise`].room.includes('Walk'));
      await room('Walk off', 54000);
      await page.keyboard.down('s');
      await room('Walk on');
      await page.waitForTimeout(1150);
      await page.keyboard.up('s');
      await capture(`${id}-north`, true);
      assert(!report.views[`${id}-north`].room.includes('Walk off'));
    }
  } else if (process.argv[4] === 'manta') {
    await tab('Space Stations');
    await checkMantaDefault();
    await capture('manta', false, true);
    for (const name of [
      'Above',
      'Flight deck',
      'Twelve pads',
      'Rear entrance',
      'Elevator arcade',
      'Wing glazing',
    ]) {
      await bookmark(name);
      await capture(name);
    }
    for (const name of [
      'Ship platform',
      'West lifts',
      'West windows',
      'East lifts',
      'East windows',
      'Hangar overlook',
    ]) {
      await bookmark(name);
      await page.locator(`[data-view="${name}"]`).waitFor();
      await capture(name, true);
      const { room, footY } = await read();
      if (name.endsWith('lifts')) assert.equal(footY, -6);
      if (name === 'West lifts') {
        // Ride with normal walking controls. Allow the next car cycle if loading was slow.
        await page.keyboard.down('Shift');
        try {
          for (const direction of ['w', 's']) {
            const up = direction === 'w';
            await page.keyboard.down(direction);
            await page.waitForFunction(
              () => window.eventHorizonLab?.status()?.room === 'Lift 01',
              undefined,
              { timeout: 45000 },
            );
            await page.waitForFunction((up) => {
              const x = window.eventHorizonLab?.status()?.foot?.x;
              return up ? x < -35 : x > -36;
            }, up);
            await page.keyboard.up(direction);
            await page.waitForFunction((up) => {
              const h = window.eventHorizonLab?.status()?.footY;
              return up ? h >= 40 : h <= -6;
            }, up);
            await page.keyboard.down(direction);
            await page.waitForFunction((up) => {
              const x = window.eventHorizonLab?.status()?.foot?.x;
              return up ? x < -45 : x > -31;
            }, up);
            await page.keyboard.up(direction);
            await capture(up ? 'lift-arrival' : 'lift-return', true);
            assert.equal((await read()).room, up ? 'West observation gallery' : 'Manta Pad 01');
          }
        } finally {
          for (const key of ['w', 's', 'Shift']) await page.keyboard.up(key);
        }
      }
      if (name.endsWith('windows')) {
        assert.equal(room, `${name.split(' ')[0]} observation gallery`);
        assert.equal(footY, 40);
      }
    }
    await choose('Station', 'eclipse');
    await page.locator('[data-view="Eclipse approach"]').waitFor();
    await choose('Station', 'orbital');
    await checkMantaDefault();
    await tab('Kits');
    await tab('Space Stations');
    await checkMantaDefault();
    await ready();
  } else if (stationSuite) {
    await tab('Space Stations');
    assert.deepEqual(await choices('Station'), stationIds);
    for (const id of stationIds) {
      if (process.argv[5] && id !== process.argv[5]) continue;
      await choose('Station', id);
      const authoredRoom = { orbital: 'promenade', eclipse: 'observatory', foundry: 'hall' }[id];
      if (suite === 'station-inspection') {
        await ready();
        await click('Architecture Breakdown');
        const panel = page.getByRole('complementary', { name: 'Architecture Breakdown' });
        const total = panel.locator('[data-total]');
        await total.waitFor();
        await choose('Measurement', 'triangles');
        const count = async () => Number(await total.getAttribute('data-total'));
        const combined = await count();
        assert(combined > 0);
        await scope(authoredRoom ?? 'berths', 'Authored');
        const room = await count();
        assert(room > 0 && room < combined);
        await choose('Visibility', 'Isolated');
        await capture(`${id}-room-isolated`);
        await click('Architecture Breakdown');
        await click('Diagnostics');
        await capture(`${id}-diagnostics`);
        await click('Explore on foot');
        await capture(`${id}-room-walk`, true);
        if (id === 'foundry') {
          await bookmark('Upper catwalk');
          await capture('foundry-catwalk', true);
          assert(Math.abs((await read()).footY - 3.103) < 0.01);
          await click('Layout');
          await page.getByText('Catwalk · +4.5 m').waitFor();
          await shot('catwalk-layout');
          await click('Overview');
        }
        if (authoredRoom && id !== 'eclipse') {
          await scope('traffic', 'Authored');
          await choose('Visibility', 'Isolated');
          await capture(`${id}-operations`);
        }
        console.log(id, { combined, room });
        continue;
      }
      for (const [index, name] of ['exterior', 'walk', 'interior'].entries()) {
        if (id === 'orbital') {
          if (index === 0) await checkMantaDefault();
          else await bookmark(index === 1 ? 'East windows' : 'Flight deck');
        } else if (authoredRoom) await choose('Bookmark', String(index));
        else await choose('Bookmark', String([0, 3, 1][index]));
        await ready(index === 1);
        const before = (await read()).worldSeconds;
        await capture(`${id}-${name}`, index === 1, !!process.env.MEASURE_STATIONS);
        const current = await read();
        assert(current.worldSeconds > before);
        assert.equal(current.systemId, stationSystems[id]);
        const berth =
          id === 'orbital' ? 'hangar-1' : id === 'vesper-outpost' ? 'freight-1' : 'berth-1';
        assert.equal(current.berth, berth);
      }
      if (id === 'eclipse') {
        for (const [name, room] of [
          ['W deck', null],
          ['Instrument spine', null],
          ['Pad access', 'Survey Berth'],
          ['Arrivals gallery', 'Arrivals gallery'],
          ['Structural pod', 'Structural pod'],
          ['Orrery', 'Eclipse Observatory'],
        ]) {
          await bookmark(name);
          await capture(`eclipse-${name.toLowerCase().replaceAll(' ', '-')}`, !!room);
          if (room) {
            const state = await read();
            assert.equal(state.room, room);
            assert(Math.abs(state.footY + 1.397) < 0.01);
          }
        }
      }
    }
  } else if (process.argv[4] === 'architecture') {
    await inspectArchitecture({
      page,
      report,
      tab,
      click,
      field,
      catalogue,
      selected,
      choose,
      scope,
      capture,
      shot,
    });
  } else {
    await capture('helios', false, true);
    await scope('port', 'Authored');
    await compare('helios');
    await bookmark('Pad 01 Approach');
    await click('Noclip');
    await page.keyboard.down('w');
    await page.waitForTimeout(600);
    await page.keyboard.up('w');
    await capture('noclip');
    await click('Explore on foot');
    await capture('helios-pad', true);
    await choose('City', 'haven');
    await capture('haven');
    await scope('port', 'Authored');
    await compare('haven');
    await bookmark('Winter garden');
    await capture('garden', true);
    await choose('City', 'rime');
    await capture('city', false, true);
    await scope('lots-habitat', 'Procedural');
    await compare('residential');
    assert(await page.getByRole('button', { name: 'Explore on foot', exact: true }).isDisabled());
    await scope('port', 'Authored');
    await choose('Lighting', 'Twilight');
    await compare('post', true);
    await click('Reset view');
    await ready();
    assert.equal(await selected('District / Facility'), 'port');
    await bookmark('Pad 01 Approach');
    await capture('approach', false, true);
    await bookmark('Arrivals');
    await capture('hall', true, true);
    await click('Diagnostics');
    await capture('diagnostics', true);
    await click('Collision');
    await click('Explore on foot');
    report.route = await walkToRelay(page, output);
    await click('Layout');
    await page.locator('canvas').waitFor({ state: 'detached' });
    assert(!(await read()));
    await shot('layout');
    await click('Relay · +12 m');
    await shot('upper');
    await page.getByRole('button', { name: /Relay Skybridge/ }).click();
    await capture('bridge', true);
    await bookmark('Night Relay');
    await capture('relay', true, true);
    await bookmark('Night Shift Café');
    await capture('cafe', true);
    await page.keyboard.press('e');
    await page.getByRole('dialog').waitFor();
    await shot('order');
    await page.keyboard.press('Escape');
    await click('Lighting');
    for (const light of ['Night', 'Emergency', 'Day']) {
      await choose('Lighting', light);
      await capture(light, true);
      assert.equal((await read()).wing.emergency, light === 'Emergency');
    }
    await tab('Space Stations');
    await catalogue('Station').waitFor();
    assert.deepEqual(await choices('Station'), stationIds);
    await capture('orbital', false, true);
    await checkMantaDefault();
    await scope('promenade', 'Authored');
    await capture('promenade');
    await scope('ring', 'Authored');
    await choose('Visibility', 'Isolated');
    await capture('ring');
    await scope('hangar', 'Authored');
    await compare('survey', true);
    await bookmark('Ship platform');
    await capture('hangar', true);
    await click('Lighting');
    await choose('Lighting', 'Emergency');
    await capture('reserve', true);
    await page.setViewportSize({ width: 1060, height: 630 });
    for (let i = 0; i < 3; i++) {
      await tab('Cities');
      await capture(`city-${i}`);
      await tab('Space Stations');
      await capture(`station-${i}`);
    }
    for (const name of ['city', 'station']) {
      const counts = [0, 1, 2].map((n) => report.views[`${name}-${n}`]);
      for (const k of ['geometries', 'textures'])
        assert(Math.max(...counts.map((c) => c[k])) - Math.min(...counts.map((c) => c[k])) <= 3);
    }
    await tab('Assemblies');
    await page.waitForTimeout(1000);
    assert(!(await read()));
    await shot('compact');
  }
  await click('Exit library');
  await page.locator('canvas').waitFor({ state: 'detached' });
  assert.equal(await storage(), before);
  assert.deepEqual(errors, []);
} catch (e) {
  await shot('failure');
  console.error(errors);
  throw e;
} finally {
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
}
