import assert from 'node:assert/strict';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Metres relative to the P-8 start of each scenario. The two clinics and their
// side counters now open on the same long aisle. Rime has one workshop.
const wingRoutes = {
  'haven-wing': { aisle: -94, desk: -65, sideDesk: 165, side: 'supply' },
  'helios-emergency': { aisle: -94, desk: -4, sideDesk: 225, side: 'power' },
  'rime-wing': { aisle: -73.5, desk: 121, sideDesk: 122.35, side: 'antenna' },
};
const galleryX = 19.8;

export async function playExcursions({
  page,
  button,
  ready,
  hold,
  from,
  leave,
  output,
  report,
  menu,
  exportVisit,
  profile,
}) {
  const key = (k) => page.keyboard.press(k);
  const turn = async () => {
    await key('c');
    await delay(400);
  };
  const lab = async () => {
    await page.locator('[data-launch-id="structure-lab"]').click();
    await page.getByRole('tab', { name: 'Characters & Interiors' }).click();
    await page.getByText('Ready', { exact: true }).waitFor();
  };
  const wings = report.suite === 'wings';
  report.stops = [];
  const capture = async (name) => {
    if (!profile) await delay(450);
    const state = await from(page);
    if (state?.pilot) {
      const { draws, triangles, frameMs, visualMiB, terrainPatches } = state.rendering;
      report.stops.push({
        name,
        draws,
        triangles,
        frameMs,
        visualMiB,
        terrainPatches,
        ...(wings
          ? { foot: state.foot, wing: state.wing, fixtures: state.rendering.fixtures }
          : {}),
      });
    }
    if (!profile) await page.screenshot({ path: join(output, `${name}.jpg`), quality: 93 });
  };
  const reach = async (k, point, run = false, facing = 'forward') => {
    const rotated = facing === 'side';
    const axis = (rotated ? 'ws' : 'ad').includes(k) ? 'x' : 'z';
    const positive = (rotated ? 'dw' : 'aw').includes(k) !== (facing === 'back');
    if (run) await page.keyboard.down('Shift');
    try {
      await hold(
        page,
        k,
        ([axis, goal, sign]) => {
          const s = window.eventHorizonLab.status();
          return s.foot && (s.foot[axis] - goal) * sign >= 0;
        },
        [axis, point, positive ? 1 : -1],
        // Crossing the terminal between the two counters takes over 50 seconds.
        wings && run ? 96000 : 26000,
      );
    } finally {
      if (run) await page.keyboard.up('Shift');
    }
    await delay(400);
  };
  const across = async (x) => {
    const dx = x - (await from(page)).foot.x;
    if (Math.abs(dx) <= 0.35) return;
    const run = Math.abs(dx) > 6;
    // Release just before the centreline so braking ends at the doorway.
    await reach(dx > 0 ? 'a' : 'd', x - Math.sign(dx) * (run ? 0.48 : 0.1), run);
  };
  const wait = (field, value) =>
    page.waitForFunction(([k, v]) => window.eventHorizonLab.status()[k] === v, [field, value], {
      timeout: 20000,
    });
  const main = () =>
    page.evaluate(() =>
      Object.keys(localStorage)
        .filter((k) => k.includes(':main:') || k.includes(':realm:event-horizon:'))
        .map((k) => [k, localStorage.getItem(k)]),
    );
  const before = await main();
  const minimap = report.suite === 'minimap';
  const select = process.env.EXCURSION;
  const flights = wings
    ? [
        ['haven-wing', 'Pelagos Haven'],
        ['rime-wing', 'Rime Survey'],
        ['helios-emergency', 'Helios · emergency'],
      ]
    : [
        ['pelagos-field', 'Pelagos field'],
        ['crowded-room', 'Lounge visit'],
        ['helios-apron', 'Port Helios · day'],
        ['helios-night', 'Port Helios · night'],
      ];
  if (select && !flights.some(([id]) => id === select) && !(select === 'wardrobe' && !profile))
    throw new Error('Unknown excursion or unsupported profile');
  if (minimap && select && !['crowded-room', 'helios-apron'].includes(select))
    throw new Error('Pick crowded-room or helios-apron for the minimap');
  if (!wings && !minimap && !profile && (!select || select === 'wardrobe')) {
    await lab();
    await button(page, 'Customize pilot').click();
    for (const name of ['Cinnamon', 'Socks', 'Short', 'Cobalt', 'Jade', 'Flight cap']) {
      await page
        .locator('select')
        .filter({ has: page.locator('option', { hasText: name }) })
        .selectOption(name);
    }
    await capture('fitting');
    await button(page, 'Seated').click();
    await page.getByText('Ready', { exact: true }).waitFor();
    await capture('seat');
    await button(page, 'Save pilot').click();
    await page.reload();
    await page.getByText('Ready', { exact: true }).waitFor();
    await button(page, 'Customize pilot').click();
    assert.deepEqual(
      await page.locator('select').evaluateAll((nodes) => nodes.map((n) => n.value)),
      ['Cinnamon', 'Socks', 'Short', 'Cobalt', 'Jade', 'Flight cap'],
    );
    await button(page, 'Cancel').click();
    await button(page, 'Return to realm selection').click();
    report.checks.push({ fitting: 'saved and reloaded' });
  }
  for (const [id, title] of flights) {
    if (select && id !== select) continue;
    if (minimap && !['crowded-room', 'helios-apron'].includes(id)) continue;
    await lab();
    await button(page, title).click();
    await ready(page, 'character-lab', id);
    await wait('pilotAsset', 'ready');
    const start = await from(page);
    assert.equal(start.blocked, '');
    assert.equal(start.surface.phase, 'landed');
    const crewMap = minimap && id === 'helios-apron';
    if (crewMap) {
      await key('m');
      await button(page, 'Target Pelagos').click();
      await button(page, 'Planet').click();
      const chart = page.getByRole('complementary', { name: 'Planetary destinations' });
      const port = chart.getByRole('button', {
        name: /Port Helios.*Crew in Arrivals.*Pip.*Socket.*Juniper/i,
      });
      const marker = button(page, 'Chart Port Helios');
      await marker.waitFor();
      assert.deepEqual(
        await marker.locator('img').evaluateAll((images) => images.map((image) => image.alt)),
        ['Pip', 'Socket', 'Juniper'],
      );
      for (const name of ['Pip', 'Socket', 'Juniper']) {
        const portrait = marker.getByRole('img', { name });
        await portrait.evaluate((image) => image.decode());
      }
      await marker.getByRole('img', { name: 'Juniper' }).click();
      assert.equal(await port.getAttribute('aria-pressed'), 'true');
      await port.scrollIntoViewIfNeeded();
      for (const name of ['Pip', 'Socket', 'Juniper']) {
        const portrait = port.getByText(name, { exact: true }).locator('img');
        await portrait.evaluate((image) => image.decode());
        assert.equal(await portrait.getAttribute('alt'), name);
      }
      await capture('helios-crew-cluster');
      assert.equal(await chart.getByText('Miso').count(), 0);
      await key('Escape');
    }
    if (id === 'crowded-room') {
      await key('c');
      await wait('camera', 'cockpit');
      await capture('cockpit');
    }
    if (profile) {
      await delay(5000);
      await menu(page);
      await button(page, 'Record 60 seconds').click();
      await wait('flightPhase', 'flying');
    }
    await key('f');
    await wait('pilot', 'walking');
    await page.getByRole('region', { name: 'Walking minimap' }).waitFor();
    await capture(`${id}-exit`);
    await wait('destination', null);
    if (crewMap) {
      const routes = page.getByLabel('Walking route');
      assert.equal(await routes.locator('option img').count(), 3);
      await routes.click();
      await key('Escape');
      assert.equal((await from(page)).flightPhase, 'flying');
      await routes.selectOption('socket');
      await wait('destination', 'socket');
      if (await routes.locator('selectedcontent').count())
        await routes.locator('selectedcontent img[alt="Socket"]').waitFor();
      await routes.selectOption('');
      await wait('destination', null);
    }
    if (id === 'pelagos-field') {
      await reach('a', 24, true);
      await capture('river');
      await page.keyboard.down('a');
      await wait('boundary', 'edge');
      await capture('water-stop');
      await page.keyboard.up('a');
      const bank = await from(page);
      assert(bank.foot.x > 29 && bank.foot.x < 32 && bank.footY < -4);
      assert(bank.grounded);
      await reach('d', 3.9, true);
    } else if (id === 'crowded-room') {
      assert.equal(await button(page, 'Helios crew map').count(), 0);
      await page.setViewportSize({ width: 980, height: 600 });
      await page.getByLabel('Walking route').selectOption('orbital');
      await wait('destination', 'orbital');
      await reach('s', -4.48);
      await capture('orbital-minimap');
      await page.setViewportSize({ width: 1366, height: 768 });
      if (minimap) {
        await page.reload();
        await ready(page, 'character-lab', id);
        await wait('pilotAsset', 'ready');
        await wait('destination', 'orbital');
      }
      await page.getByLabel('Walking route').selectOption('ship');
      await wait('destination', 'ship');
      await reach('w', -1.6);
      report.checks.push({ id, destination: 'ship', restored: minimap });
    } else {
      await reach('s', -4.52);
      await reach('a', 8.62, true);
      if (id === 'rime-wing') {
        await wait('door', 0);
        await capture(`${id}-door`);
        await key('e');
        await wait('door', 1);
        await reach('a', 9.95);
        await delay(3300);
        assert.equal((await from(page)).door, 1);
      }
      await capture(`${id}-access`);
      if (minimap || wings) {
        const destination = wings ? (id === 'rime-wing' ? 'relay' : 'clinic') : 'socket';
        if (crewMap) {
          for (const [name, target] of [
            ['Pip', 'pip'],
            ['Juniper', 'juniper'],
            ['Socket', 'socket'],
          ]) {
            await button(page, 'Helios crew map').click();
            const pins = page.getByRole('group', { name: 'Crew map pins' });
            const pin = pins.getByRole('button', { name: `Walk to ${name}` });
            const portrait = pin.getByRole('img', { name });
            await portrait.evaluate((image) => image.decode());
            assert((await portrait.getAttribute('src')).includes(`/${target}/`));
            if (target === 'pip') {
              assert.equal(await pins.getByRole('button').count(), 3);
              await capture('helios-crew-pins');
            }
            if (target === 'socket') {
              await key('Shift+Tab');
              assert(await pin.evaluate((node) => node === document.activeElement));
              await key('Enter');
            } else await portrait.click();
            await wait('destination', target);
          }
        } else await page.getByLabel('Walking route').selectOption(destination);
        await wait('destination', destination);
        const result = await from(page);
        assert.equal(result.interaction, null);
        assert.equal(result.credits, start.credits);
        await capture(`${id}-guide`);
        const route = wingRoutes[id];
        const polar = id === 'rime-wing';
        if (wings) {
          await across(galleryX);
          await reach('s', route.aisle + 0.46, true);
          await across(route.desk);
          await reach('s', polar ? -76.7 : -97);
          await capture(`${id}-approach`);
          assert.equal((await from(page)).wing.ready, true);
          await reach('s', polar ? -81 : -102);
          await capture(`${id}-inside`);
          await reach('s', polar ? -83.91 : -105.23);
          await turn();
        } else {
          await across(galleryX);
          await reach('s', -93.8, true);
          await across(0);
          await reach('s', -96.5);
          await turn();
        }
        if (crewMap) {
          const minimap = page.getByRole('region', { name: 'Walking minimap' });
          const portrait = minimap.getByRole('img', { name: 'Socket' });
          await portrait.evaluate((image) => image.decode());
          assert.equal(await minimap.getByRole('img').count(), 1);
          await page.getByLabel('Walking route').selectOption('');
          await wait('destination', null);
          await portrait.click();
          await wait('destination', 'socket');
          await button(page, 'E · Talk to Socket').locator('img').waitFor();
          await page
            .getByText(/^Guide ·/i)
            .locator('img')
            .waitFor();
          await capture('helios-minimap-socket');
        }
        await wait('target', destination);
        await key('e');
        await wait('interaction', destination);
        await capture(`${id}-arrived`);
        await key('Escape');
        if (wings) {
          const { side, sideDesk, aisle } = route;
          if (polar) {
            await reach('s', -82.8, false, 'back');
            await reach('d', sideDesk, false, 'back');
          } else {
            await reach('s', aisle - 0.48, true, 'back');
            await turn();
            await across(sideDesk);
            await reach('s', -105.2);
            await turn();
          }
          await wait('target', side);
          await key('e');
          await wait('interaction', side);
          await capture(`${id}-side`);
          if (side === 'power') {
            const reserve = (await from(page)).rendering.fixtures;
            assert.equal(reserve.active, reserve.safety);
            await button(page, 'Restore normal lights').click();
            assert.equal((await from(page)).wing.emergency, false);
            await capture(`${id}-restored`);
            const powered = (await from(page)).rendering.fixtures;
            assert.ok(powered.active > powered.safety);
          }
          await key('Escape');
          if (polar) await reach('a', route.desk + 0.2, false, 'back');
          await reach('s', aisle - 0.46, true, 'back');
          await turn();
          await across(galleryX);
          assert.equal((await from(page)).wing.ready, false);
          if (side === 'power') {
            await across(route.desk);
            await reach('s', -103, true);
            await capture(`${id}-revisit`);
            const revisit = await from(page);
            assert.equal(revisit.wing.emergency, false);
            assert.ok(revisit.rendering.fixtures.active > revisit.rendering.fixtures.safety);
            assert.equal((await from(page)).wing.ready, true);
            await reach('w', aisle - 0.46, true);
            await across(galleryX);
          }
        }
        await key('b');
        assert.equal((await from(page)).destination, destination);
        if (crewMap) {
          await reach('s', -94.3, false, 'back');
          await turn();
          await across(galleryX);
        }
        await reach('w', -5.06, true);
        await reach('d', 11.58, true);
        if (id === 'rime-wing') {
          await key('e');
          await wait('door', 1);
        }
        await reach('d', 3.75, true);
        await reach('w', -1.6);
        report.checks.push({ id, destination });
      } else {
        await reach('a', 17.64, true);
        await wait('room', 'Terminal apron');
        await capture(`${id}-access`);
        await reach('w', 24, true);
        await wait('room', 'Public apron');
        assert.equal((await from(page)).footY, -5.76);
        await capture(`${id}-apron`);
        await reach('s', -4.24, true);
        await reach('d', 3.75, true);
        await reach('w', -1.6);
      }
    }
    const finish = await from(page);
    assert.equal(finish.shipId, start.shipId);
    assert.equal(finish.leases, start.leases);
    await key('f');
    await wait('pilot', 'seated');
    if (id === 'crowded-room' && !minimap) {
      await wait('camera', 'cockpit');
      await capture('cockpit-return');
    }
    await key('Tab');
    await page.waitForFunction(() => window.eventHorizonLab.status().surface.phase === 'flying');
    await capture(`${id}-departed`);
    report.checks.push({ id, departed: true, grounded: finish.grounded, room: finish.room });
    if (profile) await exportVisit(page, `${id}-profile.json`);
    await leave(page);
  }
  assert.deepEqual(await main(), before);
}
