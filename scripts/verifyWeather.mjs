// Run with tsx against a dedicated Vite server pointing at this loopback authority.
// The fixture sets the initial clock and approach only. All pilot commands go through the UI.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { serverConfig } from '../server/config';
import { createGameServer } from '../server/createServer';
import { COMBAT_ENTITY_LIMITS } from '../src/engine/combat/config';
import { surfaceDirection } from '../src/engine/planetary/coordinates';
import { weatherAt } from '../src/engine/planetary/environment';
import { freshSnowAt } from '../src/engine/planetary/snow';
import { MAX_STORMS, stormCellsAt } from '../src/engine/planetary/stormCells';
import { chartCondition } from '../src/features/exploration/surveyWeather';
import { placeRimePair } from './planetaryFixtures';

const [url, directory, sky = 'storm'] = process.argv.slice(2);
assert(['storm', 'clear'].includes(sky));
assert(directory && new URL(url).hostname === '127.0.0.1');
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXECUTABLE,
  args: ['--enable-webgl', '--use-angle=metal'],
});
const errors = [];
let timer, game, page;
async function connect(name) {
  const pilot = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  pilot.setDefaultTimeout(45000);
  pilot.on('pageerror', (e) => errors.push(e.message));
  pilot.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 180));
  });
  await pilot.goto(url);
  await pilot.evaluate(() =>
    localStorage.setItem(
      'event-horizon:realm:event-horizon:profile:v1',
      JSON.stringify({ systemId: 'vesper' }),
    ),
  );
  await pilot.reload();
  await pilot.locator('[data-realm-id="event-horizon"]').click();
  await pilot.getByText('Flight active', { exact: true }).waitFor();
  await pilot.keyboard.press('Escape');
  await pilot.getByRole('tab', { name: 'Multiplayer', exact: true }).click();
  await pilot.getByRole('textbox', { name: 'Guest callsign' }).fill(name);
  await pilot.getByRole('button', { name: 'Connect multiplayer', exact: true }).click();
  await pilot.getByText('Network: online', { exact: true }).waitFor();
  await pilot.keyboard.press('Escape');
  return pilot;
}

async function until(test, message, seconds = 30) {
  const deadline = performance.now() + seconds * 1000;
  while (!test()) {
    if (performance.now() > deadline) throw Error(message);
    await delay(50);
  }
}

// Compare each client's latest published chart clock with authority at exactly that time.
// No readback of screen colors, interpolation of precipitation or clock writes during flight.
function observe(pilot) {
  return pilot.evaluate(async () => {
    const { useExplorationStore } = await import('/src/stores/explorationStore.ts');
    const { useMultiplayerStore } = await import('/src/stores/multiplayerStore.ts');
    const { SYSTEMS } = await import('/src/engine/world/systems.ts');
    const { surfaceDirection } = await import('/src/engine/planetary/coordinates.ts');
    const { weatherAt } = await import('/src/engine/planetary/environment.ts');
    const { freshSnowAt } = await import('/src/engine/planetary/snow.ts');
    const { stormCellsAt } = await import('/src/engine/planetary/stormCells.ts');
    const {
      systemId,
      chart: { time },
    } = useExplorationStore.getState();
    const { corrections, status, players } = useMultiplayerStore.getState();
    const body = SYSTEMS.find((s) => s.id === systemId).bodies.find((b) => b.id === 'rime');
    const site = body.settlements[0];
    const up = surfaceDirection(site.latitude, site.longitude);
    return {
      time,
      corrections,
      status,
      players,
      weather: weatherAt(body, time, up),
      snow: freshSnowAt(body, time, up),
      cells: stormCellsAt(body, time).map((c) => c.path.id),
    };
  });
}
try {
  game = await createGameServer(serverConfig({ SERVER_PORT: process.env.SERVER_PORT }));
  page = await connect('Approach');
  const other = await connect('Survey');
  await page.bringToFront();
  const [room] = game.rooms;
  const { world } = room;
  const { station, start } = placeRimePair(world, sky);
  const [pilot] = world.pilots.values();
  const body = world.system.definition.bodies.find((b) => b.id === 'rime');
  const site = body.settlements[0];
  const up = surfaceDirection(site.latitude, site.longitude);
  const ops = world.simulation.stations;
  const samples = [];
  let maxEvents = 0,
    maxCells = 0;
  timer = setInterval(() => {
    maxEvents = Math.max(maxEvents, world.simulation.events.length);
    maxCells = Math.max(maxCells, stormCellsAt(body, world.time).length);
  }, 50);
  async function record(stage) {
    const clients = await Promise.all([page, other].map(observe));
    for (const { time, status, players, weather, snow, cells } of clients) {
      assert.equal(status, 'online');
      assert.equal(players, 2);
      assert(Math.abs(time - world.time) < 2);
      assert.deepEqual(
        cells,
        stormCellsAt(body, time).map((c) => c.path.id),
      );
      const reference = weatherAt(body, time, up);
      assert.equal(weather.kind, reference.kind);
      assert.equal(weather.stormId, reference.stormId);
      for (const field of ['visibility', 'intensity', 'windEast', 'windNorth'])
        assert(Math.abs(weather[field] - reference[field]) < 1e-6);
      assert(Math.abs(snow - freshSnowAt(body, time, up)) < 1e-6);
    }
    const row = {
      stage,
      time: world.time,
      pad: ops.state(pilot.id).phase,
      mode: pilot.walk?.access.mode ?? 'seated',
      clients: clients.map((c) => ({
        time: c.time,
        corrections: c.corrections,
        kind: chartCondition(c.weather),
        intensity: c.weather.intensity,
        visibility: c.weather.visibility,
        snowCm: c.snow,
        cells: c.cells,
      })),
    };
    console.log(
      stage,
      row.time,
      row.pad,
      row.mode,
      row.clients.map((c) => [c.kind, c.corrections]),
    );
    samples.push(row);
  }
  const shot = (name) => page.screenshot({ path: join(directory, `${name}.jpg`), quality: 90 });
  await delay(1800);
  await record(sky === 'storm' ? 'whiteout' : 'clear');
  assert.equal(samples[0].clients[0].kind, sky === 'storm' ? 'blizzard' : 'clear');
  await page.keyboard.press('m');
  await page.getByRole('button', { name: 'Target Rime', exact: true }).click();
  await page.getByRole('button', { name: 'Weather', exact: true }).click();
  await page.locator('[data-site="rime-regional-0"]').click();
  await page.getByRole('button', { name: 'Expand Planet' }).click();
  await delay(800);
  await shot('approach');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Multiplayer', exact: true }).waitFor();
  const menuTime = world.time;
  await delay(2300);
  const menuElapsed = world.time - menuTime;
  assert(menuElapsed > 1);
  await page.keyboard.press('Escape');
  await until(() => world.time >= start + 22, 'storm did not move');
  await record('holding');
  if (sky === 'storm') assert.equal(samples[1].clients[0].kind, 'heavy snow');
  await shot('holding');
  await until(() => world.time >= start + 49, 'no improvement', 40);
  await page.keyboard.press('m');
  await page.getByRole('button', { name: 'GO', exact: true }).click();
  await until(() => ops.state(pilot.id).phase === 'landed', 'landing failed', 80);
  await record('landing');
  assert.equal(ops.state(pilot.id).portId, 'pad-1');
  const exit = page.getByRole('button', { name: 'F · Exit ship', exact: true });
  await exit.waitFor();
  await shot('landed');
  await page.keyboard.press('f');
  await until(() => pilot.walk?.access.mode === 'walking', 'no walk');
  await page.getByRole('button', { name: /F · Board/i }).waitFor();
  await record('walking');
  await shot('snow');
  await other.screenshot({ path: join(directory, 'observer.jpg'), quality: 90 });
  room.clients[0].ref.terminate();
  await until(() => !pilot.connected, 'no disconnect', 5);
  await until(() => pilot.connected, 'no reconnect', 14);
  await delay(1400);
  assert.equal(world.pilots.get(pilot.id), pilot);
  assert.equal(ops.occupancy.get(`${station}/pad-1`), pilot.id);
  assert.equal(pilot.walk.access.mode, 'walking');
  await record('reconnected');
  await page.keyboard.press('f');
  await exit.waitFor();
  await page.keyboard.press('Tab');
  await until(() => ops.state(pilot.id).phase === 'none', 'lease retained');
  await record('departure');
  assert.equal(pilot.ship.controller.surface.phase, 'flying');
  assert.equal(samples.at(-1).clients[0].kind, 'clear');
  assert(maxCells <= MAX_STORMS && maxEvents <= COMBAT_ENTITY_LIMITS.events);
  assert.deepEqual(errors, []);
  await writeFile(
    join(directory, 'rime.json'),
    JSON.stringify({ samples, maxCells, maxEvents, menuElapsed }, null, 2),
  );
} catch (error) {
  if (page) console.error((await page.locator('body').textContent()).slice(0, 1250), errors);
  throw error;
} finally {
  clearInterval(timer);
  await browser.close();
  await game?.close();
}
