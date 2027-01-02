import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function playLauncher(page, { base, button, leave, menu, ready, report, output }) {
  const search = page.getByRole('searchbox', { name: 'Search realms' });
  const card = (id) => page.locator(`[data-launch-id="${id}"]`);
  const picker = page.getByRole('main', { name: 'Realm selection' });
  const keys = page.keyboard;
  const active = () => page.evaluate(() => document.activeElement?.dataset.launchId);
  const recents = 'event-horizon:realm-picker:recent:v1';
  const recent = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), recents);
  const groups = {
    Play: ['event-horizon', 'chapter'],
    'Test Realms': [
      'flight-range',
      'combat-arena',
      'ground-combat',
      'character-lab',
      'docking-lab',
      'planetary-lab',
      'capital-lab',
      'fleet-lab',
      'story-lab',
      'transition-range',
      'sandbox',
    ],
    'Development Tools': ['structure-lab', 'performance'],
  };
  const expected = Object.values(groups).flat();
  const exit = async (id) => {
    await picker.waitFor();
    assert.equal(await active(), id);
    assert.equal(await page.locator('canvas').count(), 0);
  };
  for (const [width, height] of [
    [980, 600],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(base);
    await search.waitFor();
    await page.evaluate(
      (key) => localStorage.setItem(key, JSON.stringify(['character-lab'])),
      recents,
    );
    await page.reload();
    await search.waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((image) => image.decode()));
    });
    for (const [name, ids] of Object.entries(groups)) {
      const section = page.getByRole('region', { name, exact: true });
      assert.deepEqual(
        await section
          .locator('[data-launch-id]')
          .evaluateAll((buttons) => buttons.map((b) => b.dataset.launchId)),
        ids,
      );
    }
    assert.equal(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
      true,
    );
    assert.match(await card('character-lab').textContent(), /recently visited/i);
    assert.doesNotMatch(await card('structure-lab').textContent(), /recently visited/i);
    await page.screenshot({ path: join(output, `picker-${width}.png`) });
    await search.press('ArrowDown');
    const visited = [];
    for (let i = 0; i < 24 && visited.length < expected.length; i++) {
      const id = await active();
      if (id) visited.push(id);
      await keys.press('Tab');
    }
    assert.deepEqual(visited, expected);
    for (const id of expected) await card(id).click({ trial: true });
    report.checks.push({ width, height, tabOrder: visited, pointerTargets: expected.length });

    const keyboard = width === 980;
    const enter = async (id) => {
      if (keyboard) await card(id).press('Enter');
      else await card(id).click();
    };
    for (const [term, id, control] of [
      [
        'walking',
        'character-lab',
        page.getByRole('searchbox', { name: /Search walking scenarios/i }),
      ],
      ['wardrobe', 'wardrobe', page.getByRole('heading', { name: 'Pilot fitting' })],
      ['compare motion', 'motion', page.getByRole('main', { name: 'Motion review' })],
      [
        'interiors',
        'interiors',
        page.getByRole('tab', { name: 'Interiors', exact: true, selected: true }),
      ],
      [
        'landing spots',
        'landing',
        page.getByRole('tab', { name: 'Landing Spots', exact: true, selected: true }),
      ],
      ['reuse', 'reuse', page.getByRole('button', { name: 'Reuse Opportunities', pressed: true })],
      [
        'Characters & Interiors',
        'characters',
        page.getByRole('button', { name: 'Characters', exact: true, pressed: true }),
      ],
    ]) {
      await search.fill(term);
      if (keyboard && (await page.locator('[data-launch-id]').count()) === 1)
        await search.press('Enter');
      else await enter(id);
      await control.waitFor();
      if (id === 'character-lab') {
        assert.deepEqual(await recent(), ['character-lab']);
        await page.locator('button[value="survey-course"]').waitFor();
        await page.locator('button[value="landed-p8"]').waitFor();
      }
      if (id === 'wardrobe') {
        assert.equal(new URL(page.url()).searchParams.get('actor'), 'crew-pilot');
        await button(page, 'Cancel').click();
      }
      if (id === 'motion') await button(page, 'Return to stage').click();
      await button(
        page,
        ['wardrobe', 'characters', 'motion', 'character-lab'].includes(id)
          ? 'Return to realm selection'
          : 'Exit library',
      ).click();
      await exit(id);
      assert.equal(await search.inputValue(), term);
      report.checks.push({ width, term, id });
    }
    await button(page, 'Clear search').click();
    assert(await search.evaluate((e) => e === document.activeElement));
    await search.fill('no results here');
    await page.getByText('No realms or tools match this search.').waitFor();
    await search.press('Escape');
    assert.equal(await search.inputValue(), '');
    for (const id of expected) {
      await enter(id);
      if (id === 'story-lab') {
        await ready(page, id, 'resume');
        await menu(page);
        await page
          .getByRole('combobox', { name: 'Scenario', exact: true })
          .selectOption('mission-01-clearing');
        await button(page, 'Start scenario').click();
        await page.locator('[data-chapter="clearing"]').waitFor();
        await button(page, 'Leave chapter').click();
      } else if (id === 'chapter') {
        await page.locator('[data-chapter="credits"]').waitFor();
        await button(page, 'Leave chapter').click();
      } else if (id === 'character-lab') {
        await page.locator('button[value="survey-course"]').click();
        await page.locator('[data-walk]').waitFor();
        assert.equal((await recent())[0], 'character-lab');
        await button(page, 'Back to stage').click();
        await button(page, 'Return to realm selection').click();
      } else if (id === 'structure-lab') {
        await page.getByRole('tabpanel', { name: 'All Assets' }).waitFor();
        assert.equal(await page.locator('canvas').count(), 0);
        await button(page, 'Exit library').click();
      } else if (id === 'performance') {
        await page.locator('[data-active-realm="performance"]').waitFor();
        await keys.press('Escape');
      } else {
        await ready(page, id);
        await leave(page);
      }
      await exit(id);
      report.checks.push({ width, id, keyboard });
    }
  }
}
