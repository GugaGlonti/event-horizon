import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { engageDocking } from './engageDocking.mjs';

const mainProfile = 'event-horizon:realm:event-horizon:profile:v1';
const destinations = [
  'Vesper',
  'Aether',
  'Nivalis',
  'Meridian',
  'Kharon',
  'Ignis',
  'Elysion',
  'Pelagia',
  'Umbra',
  'Solara',
];

/** Fly a single disposable Main session using the same inputs and HUD a pilot uses. */
export async function playMainEndurance(page, output, report) {
  const seconds = Math.max(45, Math.min(7200, Number(process.env.MAIN_ENDURANCE_SECONDS) || 1800));
  const started = performance.now();
  const deadline = started + seconds * 1000;
  const evidence = join(output, 'endurance-live.json');
  report.enduranceStartedAt = new Date().toISOString();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const system = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key))?.systemId, mainProfile);
  const pilot = page.getByText('Flight active', { exact: true });
  const respawn = page.getByRole('button', { name: 'Respawn', exact: true });
  const guidance = page.getByRole('region', { name: 'Planetary and docking guidance' });
  const telemetry = page.getByRole('region', { name: 'Flight telemetry' });
  const diagnostics = page.getByRole('complementary', { name: 'Rendering diagnostics' });
  const hold = async (key, ms) => {
    await page.keyboard.down(key);
    try {
      await delay(ms);
    } finally {
      await page.keyboard.up(key);
    }
  };
  async function check(action, task) {
    const begin = performance.now();
    let outcome = 'completed';
    try {
      await task();
    } catch (error) {
      outcome = error instanceof Error ? error.message.split('\n')[0] : String(error);
    }
    const { metrics } = await cdp.send('Performance.getMetrics');
    const counters = Object.fromEntries(
      metrics
        .filter(({ name }) =>
          ['JSHeapUsedSize', 'Nodes', 'JSEventListeners', 'TaskDuration'].includes(name),
        )
        .map(({ name, value }) => [name, value]),
    );
    report.checks.push({
      action,
      outcome,
      system: await system(),
      elapsedSeconds: Math.round((performance.now() - started) / 1000),
      actionSeconds: Number(((performance.now() - begin) / 1000).toFixed(2)),
      guidance: await guidance
        .first()
        .textContent({ timeout: 500 })
        .catch(() => null),
      instruments: await telemetry
        .first()
        .textContent({ timeout: 500 })
        .catch(() => null),
      renderer: await diagnostics
        .first()
        .textContent({ timeout: 500 })
        .catch(() => null),
      counters,
      workers: page.workers().length,
    });
    await writeFile(evidence, JSON.stringify(report, null, 2));
    console.log(`${report.checks.at(-1).elapsedSeconds}s ${action} / ${outcome}`);
  }
  async function canPilot() {
    if (await respawn.isVisible()) {
      await respawn.click();
      await pilot.waitFor({ timeout: 8000 });
    }
  }
  async function flyLocal() {
    await canPilot();
    await hold('s', 2600);
    await page.keyboard.press('c');
    await hold('w', 470);
    await hold('e', 720);
    await hold('ArrowUp', 280);
    await delay(2400);
    await hold('s', 2200);
    await page.keyboard.press('m');
    await page.getByRole('region', { name: 'Local system chart', exact: true }).waitFor();
    const local = page.getByRole('complementary', { name: 'Local celestial bodies' });
    if (await local.isVisible()) {
      const target = local.getByRole('button', { name: /^Target / }).nth(1);
      if (await target.isVisible()) await target.click();
      await page.keyboard.press('Escape');
    }
    await page.keyboard.press('c');
    await hold('q', 700);
    if (
      (
        await guidance
          .first()
          .textContent({ timeout: 500 })
          .catch(() => '')
      )?.includes('Raise / lower')
    ) {
      await hold('v', 5200);
      await hold('r', 4800);
      await hold('v', 1100);
    } else {
      await hold('w', 950);
      await hold('ArrowRight', 520);
      await hold('d', 1200);
      await delay(2400);
      await hold('s', 2600);
    }
    await page.keyboard.press('c');
  }
  async function dockSolara() {
    await engageDocking(page);
    await page
      .getByText(/^Berth secured \/ (service fees apply|services free)$/)
      .waitFor({ timeout: 85000 });
    await page.screenshot({ path: join(output, 'endurance-solara-hangar.png') });
    await page.keyboard.press('Tab');
    const clearing = page.getByText('Clearing berth / controls return when clear', { exact: true });
    await clearing.waitFor();
    await clearing.waitFor({ state: 'hidden', timeout: 20000 });
  }
  async function jump(name) {
    await canPilot();
    const undock = page.getByRole('button', { name: /^Undock\b/i });
    if (await undock.isVisible()) {
      await page.keyboard.press('Tab');
      const clearing = page.getByText('Clearing berth / controls return when clear', {
        exact: true,
      });
      await clearing.waitFor();
      await clearing.waitFor({ state: 'hidden', timeout: 20000 });
    }
    const source = await system();
    await page.keyboard.press('m');
    await page.getByRole('button', { name: 'Galaxy', exact: true }).click();
    const destination = page.getByRole('button', { name: `Select ${name}`, exact: true });
    await destination.waitFor({ timeout: 10000 });
    await destination.click();
    await page
      .getByRole('button', { name: 'Engage hyperdrive', exact: true })
      .click({ timeout: 10000 });
    await page.waitForFunction(
      ({ key, previous }) => {
        const current = JSON.parse(localStorage.getItem(key))?.systemId;
        return current && current !== previous;
      },
      { key: mainProfile, previous: source },
      { timeout: 75000 },
    );
    await page.getByText(`Local space : ${name}`, { exact: true }).waitFor();
    await pilot.waitFor({ timeout: 15000 });
    await page.screenshot({ path: join(output, `endurance-${await system()}.png`) });
  }
  async function engage() {
    await canPilot();
    await hold('s', 3000);
    await page.keyboard.press('f');
    await page.keyboard.press('n');
    await hold('Space', 4000);
    await hold('w', 2400);
    await hold('e', 390);
    await hold('Space', 3500);
    await canPilot();
    if (
      (
        await telemetry
          .first()
          .textContent({ timeout: 1000 })
          .catch(() => null)
      )
        ?.toUpperCase()
        .includes('COMBAT')
    ) {
      await page.keyboard.press('f');
    }
  }

  try {
    await check('Solara Orbital assisted docking and undocking', dockSolara);
    let visit = 0;
    while (performance.now() < deadline) {
      await check('Local course, chart, cameras and planetary handling', flyLocal);
      if (visit % 3 === 1 && performance.now() < deadline)
        await check('Combat maneuver and cannon fire', engage);
      if (performance.now() >= deadline) break;
      const name = destinations[visit++ % destinations.length];
      if ((await system()) !== name.toLowerCase()) await check(`Jump to ${name}`, () => jump(name));
      if (!(await pilot.isVisible())) {
        await page.keyboard.press('Escape');
        await canPilot();
      }
    }
  } finally {
    report.mainEnduranceSeconds = Number(((performance.now() - started) / 1000).toFixed(2));
    await writeFile(evidence, JSON.stringify(report, null, 2));
    await cdp.detach();
  }
}
