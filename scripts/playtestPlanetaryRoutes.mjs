import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

async function held(page, keys, ms) {
  for (const key of keys) await page.keyboard.down(key);
  try {
    await delay(ms);
  } finally {
    for (const key of [...keys].reverse()) await page.keyboard.up(key);
  }
}

async function throttleShortcut(page, key) {
  await page.keyboard.press(key);
  await delay(105);
  await page.keyboard.press(key);
}

export async function driveBoostRoute(page) {
  await throttleShortcut(page, 'w');
  await held(page, ['Shift'], 10500);
  await throttleShortcut(page, 's');
  await held(page, ['r', 'e'], 2600);
  await delay(2300);
  await held(page, ['w'], 750);
}

const routes = [
  ['planetary-lab', 'western-overlook'],
  ['planetary-lab', 'forest-corridor'],
  ['planetary-lab', 'silver-run'],
  ['planetary-lab', 'river-mist'],
  ['planetary-lab', 'alder-bend'],
  ['planetary-lab', 'barrier-islands'],
  ['planetary-lab', 'cairn-canyon'],
  ['planetary-lab', 'glacial-wall'],
  ['planetary-lab', 'pyra-caldera'],
  ['planetary-lab', 'serein-grove'],
  ['capital-lab', 'dawn'],
  ['capital-lab', 'weather'],
  ['capital-lab', 'night'],
  ['fleet-lab', 'planetary-stress'],
  ['fleet-lab', 'ridge-interceptor'],
  ['fleet-lab', 'pelagos-wayfarer'],
  ['fleet-lab', 'pelagos-rampart'],
  ['fleet-lab', 'pelagos-gantry'],
  ['fleet-lab', 'touchdown-mule'],
];

export async function playPlanetaryRoutes(
  page,
  output,
  report,
  { enter, scenario, leave, menu, from },
) {
  const seconds = Math.max(12, Math.min(140, Number(process.env.PLANETARY_ROUTE_SECONDS) || 55));
  const selected = process.env.PLANETARY_ROUTE?.split(',') ?? [];
  let active;
  const evidence = join(output, 'planetary-course-progress.json');
  for (const [realm, id] of routes) {
    if (selected.length && !selected.includes(id)) continue;
    if (realm !== active) {
      if (active) await leave(page);
      await enter(page, realm);
      active = realm;
    }
    await scenario(page, realm, id);
    await page.waitForFunction(
      () => window.eventHorizonLab?.status().rendering.terrainPatches >= 6,
      undefined,
      { timeout: 35000 },
    );
    for (let turn = 0; turn < 3 && (await from(page)).camera !== 'chase'; turn++)
      await page.keyboard.press('c');
    const photographer = [
      'western-overlook',
      'barrier-islands',
      'glacial-wall',
      'planetary-stress',
    ].includes(id);
    if (photographer) {
      await menu(page);
      await page.getByRole('spinbutton', { name: 'Flight field of view (degrees)' }).fill('47');
      await page.keyboard.press('Escape');
    }
    await delay(1100);
    const start = await from(page);
    await page.screenshot({ path: join(output, `${id}-start.png`) });
    let settled;
    if (['river-mist', 'alder-bend', 'forest-corridor', 'western-overlook'].includes(id)) {
      // Keep the original cold frame comparable while also recording the resident scene.
      await delay(4000);
      settled = await from(page);
      assert.equal(settled.rendering.workerFailures, 0);
      assert.equal(settled.rendering.scenery.modelFailures, 0);
      await page.screenshot({ path: join(output, `${id}-settled.png`) });
    }
    const started = performance.now();
    const samples = [];
    if (id === 'ridge-interceptor') {
      await throttleShortcut(page, 'w');
      await page.keyboard.down('Shift');
      try {
        await page.waitForFunction(() => window.eventHorizonLab?.status().speed > 2730, undefined, {
          timeout: 19500,
        });
      } finally {
        await page.keyboard.up('Shift');
      }
      await delay(300);
      samples.push(await from(page));
      await throttleShortcut(page, 's');
    } else if (id.startsWith('pelagos-') || id === 'touchdown-mule') {
      await held(page, ['v'], id === 'touchdown-mule' ? 12000 : 14000);
      samples.push(await from(page));
      await held(page, ['r'], 5600);
    } else if (id === 'planetary-stress') {
      await held(page, ['w'], 560);
      await delay(4200);
      samples.push(await from(page));
      await throttleShortcut(page, 's');
      await page.keyboard.press('g');
      await held(page, ['w', 'Space'], 1800);
      samples.push(await from(page));
    } else {
      await held(page, ['w'], 700);
    }
    let pass = 0;
    while (performance.now() - started < seconds * 1000) {
      const state = await from(page);
      samples.push(state);
      assert.equal(state.rendering.workerFailures, 0);
      assert.equal(state.rendering.scenery.modelFailures, 0);
      assert(state.rendering.terrainPatches >= 6);
      if (state.hull <= 0) break;
      if (state.surface.phase === 'landed') await page.keyboard.press('Tab');
      if (state.surface.altitude !== null && state.surface.altitude < 45)
        await held(page, ['r'], 3850);
      else if (pass % 4 === 0) {
        await page.keyboard.press('c');
        await held(page, [pass % 8 ? 'q' : 'e'], 430);
        await delay(2700);
      } else if (pass % 4 === 2) {
        await held(page, [state.surface.altitude > 1550 ? 'v' : 'r'], 3450);
      } else if (id !== 'planetary-stress' && state.speed < 100) {
        await held(page, ['w'], 670);
        await delay(2400);
      } else await delay(3100);
      if (photographer && pass % 5 === 1)
        await page.screenshot({ path: join(output, `${id}-flight-${pass}.png`) });
      pass++;
    }
    await page.screenshot({ path: join(output, `${id}-end.png`) });
    const end = await from(page);
    const flight = {
      realm,
      id,
      start,
      settled,
      end,
      samples,
      seconds: (performance.now() - started) / 1000,
      fastest: Math.max(...samples.map(({ speed }) => speed)),
      traffic: Math.max(...samples.map(({ traffic }) => traffic)),
    };
    report.checks.push(flight);
    await writeFile(evidence, JSON.stringify(report, null, 2));
    assert(
      samples.some(({ speed }) => speed > 30),
      `${id} must include moving flight.`,
    );
    if (id === 'ridge-interceptor') assert(flight.fastest > 2650, 'Expected a boosted Peregrine.');
    if (id === 'planetary-stress')
      assert(flight.traffic > 0, 'Expected nearby production couriers.');
    // A destroyed ship has no Laboratory tab. Preserve the final sample and
    // start the next route from the launcher, even if it uses the same realm.
    if (end.hull <= 0) {
      await leave(page);
      active = undefined;
    }
  }
  if (active) await leave(page);
}
