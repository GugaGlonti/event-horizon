import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function playStoryContacts(browser, base, out) {
  const page = await browser.newPage({ viewport: { width: 1060, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(32000);
  const state = () => page.evaluate(() => window.eventHorizonLab?.status());
  const press = (k) => page.keyboard.press(k);
  const capture = async (name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, `${name}.png`) });
  };
  const wait = (field, value, timeout = 32000) =>
    page.waitForFunction(([k, v]) => window.eventHorizonLab?.status()?.[k] === v, [field, value], {
      timeout,
    });
  const button = (name) => page.getByRole('button', { name });
  const fly = async (id) => {
    await page.goto(new URL(`/?realm=story-lab&scenario=${id}`, base).href);
    await wait('flightPhase', 'flying');
    await page.getByRole('region', { name: 'Story & Missions Laboratory' }).waitFor();
  };
  const walk = async (k, goal, run = false) => {
    if (run) await page.keyboard.down('Shift');
    await page.keyboard.down(k);
    try {
      await page.waitForFunction(
        ([axis, goal, sign]) => {
          const s = window.eventHorizonLab.status();
          return s.foot && (s.foot[axis] - goal) * sign >= 0;
        },
        ['ad'.includes(k) ? 'x' : 'z', goal, 'aw'.includes(k) ? 1 : -1],
        { timeout: 42000 },
      );
    } finally {
      await page.keyboard.up(k);
      if (run) await page.keyboard.up('Shift');
    }
    await page.waitForTimeout(400);
  };
  try {
    await fly('approach');
    await press('Escape');
    await page.getByRole('tab', { name: 'Operations' }).click();
    await button(/^Story$/i).click();
    await button(/^Open chart$/i).click();
    const search = page.getByRole('combobox', { name: 'Search destinations' });
    await search.waitFor();
    assert(await search.evaluate((node) => node === document.activeElement));
    await wait('flightPhase', 'flying');
    const strip = page.getByRole('region', { name: 'Mission contacts' });
    await strip.getByRole('button', { name: /Pip/i }).click();
    await capture('story-chart');
    await strip.getByRole('button', { name: 'Cancel' }).click();
    const socket = strip.getByRole('button', { name: /Socket/i });
    await socket.focus();
    await press('Enter');
    await strip.getByRole('button', { name: /Set course/i }).press('Enter');
    await capture('story-chase');
    console.log('plotted', (await state()).story);
    assert.equal((await state()).story.pinned, 'Socket');
    await press('c');
    await capture('story-cockpit');
    await press('x');
    assert.equal((await state()).story.pinned, null);
    await press('m');
    await socket.click();
    await button(/Set course/i).click();
    await wait('padStatus', 'landed', 100000);
    console.log('landed', (await state()).berth);
    await wait('pilotAsset', 'ready');
    await capture('story-landing');
    assert.equal((await state()).story.pinned, 'Socket');
    await press('Tab');
    await wait('padStatus', 'none');
    await press('m');
    await socket.click();
    await button(/Set course/i).click();
    await wait('padStatus', 'landed', 100000);
    await wait('pilotAsset', 'ready');
    const pad = (await state()).berth;
    assert.equal((await state()).story.pinned, 'Socket');
    const socketX = pad === 'pad-1' ? 100 : pad === 'pad-3' ? -100 : 0;
    await press('f');
    await wait('pilot', 'walking');
    await wait('destination', 'socket');
    await capture('story-guide');
    await walk('s', -4.52);
    await walk('a', 19.32, true);
    await walk('s', -93.8, true);
    await walk(socketX > 19.8 ? 'a' : 'd', socketX + (socketX > 19.8 ? -0.48 : 0.48), true);
    await walk('s', -96.5);
    await press('c');
    await wait('target', 'socket');
    await press('e');
    await wait('interaction', 'socket');
    await capture('story-offer');
    await button(/Mission briefing/i).press('Enter');
    const local = page.getByRole('dialog', { name: 'Local briefing' });
    const reply = async (name) => local.getByRole('button', { name }).press('Enter');
    await local.locator('img[src*="talk-neutral"]').waitFor();
    await reply('Advance');
    await local.locator('img[src*="talk-serious"]').waitFor();
    await reply('Has anyone reported this?');
    await reply('Confirm reply');
    await local.locator('img[src*="talk-angry"]').waitFor();
    await capture('story-question');
    await local.locator('img[src*="idle"]').waitFor();
    await reply('Accept mission');
    await reply('Confirm reply');
    await wait('interaction', null);
    assert.equal((await state()).story.checkpoint, 'departure');
    await press('Escape');
    await page.getByRole('tab', { name: 'Operations' }).click();
    await page.getByText('Replay transcript').click();
    await capture('story-journal');
    await button(/^Abandon$/i).click();
    await button(/^Cancel$/i).click();
    assert.equal((await state()).story.checkpoint, 'departure');
    await button(/^Abandon$/i).click();
    await button(/Confirm abandon/i).click();
    assert.equal((await state()).story.checkpoint, null);
    assert.deepEqual(errors, []);
    console.log('Contact mission and journal verified');
  } catch (e) {
    await capture('story-error');
    const s = await state();
    console.log(
      (await page.locator('body').textContent()).slice(0, 1250),
      s?.story,
      s?.foot,
      s?.pilot,
      s?.destination,
      s?.padStatus,
      s?.blocked,
      errors,
    );
    throw e;
  } finally {
    await page.close();
  }
}
