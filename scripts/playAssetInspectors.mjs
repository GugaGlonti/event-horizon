import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function playAssetInspectors({ page, base, shot, report }) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
  const field = (name) => page.getByLabel(name, { exact: true });
  const row = (key) => page.locator(`[data-inspector-key="${key}"]`);
  const models = () => tab('3D Models');
  const ready = () => page.getByText('Ready', { exact: true }).waitFor();
  const canvas = page.locator('canvas');
  async function selected(fields) {
    await page.waitForFunction((wanted) => {
      const query = new URLSearchParams(location.search);
      return Object.entries(wanted).every(([key, v]) => query.get(key) === v);
    }, fields);
    assert.equal(await canvas.count(), 1);
  }
  async function playing(name) {
    const first = await field(name).inputValue();
    await page.waitForFunction(
      ({ name, first }) => document.querySelector(`input[aria-label="${name}"]`)?.value !== first,
      { name, first },
    );
  }
  const actor = 'crew-pip';
  const clip = 'Walk';
  const walk = { actor, clip, mode: 'Profile' };
  const study = { actor, clip, mode: 'compare' };
  await page.setViewportSize({ width: 980, height: 600 });
  await page.goto(new URL('?realm=assets&tab=characters', base).href);
  await ready();
  const search = field('Search characters');
  await search.fill('crew-pip dog');
  await field('Group by type').check();
  await search.press('ArrowDown');
  await page.keyboard.press('Enter');
  await ready();
  await page.getByRole('combobox', { name: 'Animation', exact: true }).selectOption(clip);
  await selected(walk);
  await playing('Animation position');
  await shot('pip-stage');
  await models();
  await page.waitForFunction(() => {
    const data = JSON.parse(document.querySelector('[data-readout]')?.dataset.readout ?? '{}');
    return data.status === 'Pip' && data.calls > 0 && data.triangles > 0;
  });
  await selected({ asset: actor, clip, mode: 'Showroom' });
  assert.equal(await field('Animation').inputValue(), clip);
  await field('Search models').fill('crew-pip dog');
  assert.equal(await row('actor/crew-pip').getAttribute('aria-pressed'), 'true');
  await shot('pip-production');
  const before = await canvas.screenshot();
  await page.waitForTimeout(240);
  assert(!before.equals(await canvas.screenshot()), 'Production pose stayed frozen');
  await button('Compare motion ↗').click();
  const compare = field('Side by side');
  await compare.waitFor();
  await compare.getByRole('status').waitFor({ state: 'hidden' });
  await selected(study);
  await playing('Revised cycle');
  await button('Pause').click();
  const frame = await field('Revised cycle').inputValue();
  await button('Next frame').click();
  await page.waitForFunction(
    (f) => document.querySelector('[aria-label="Revised cycle"]').value !== f,
    frame,
  );
  await button('Match cycles').click();
  await shot('pip-motion');
  await button('Return to stage').click();
  await ready();
  await selected(walk);
  await button('Characters').click();
  assert.equal(await search.inputValue(), 'crew-pip dog');
  assert(await field('Group by type').isChecked());
  await button('Compare motion').click();
  await compare.waitFor();
  await selected(study);
  await field('All characters').selectOption('crew-cowl');
  await button('Slither').click();
  await compare.getByRole('status').waitFor({ state: 'hidden' });
  await selected({ actor: 'crew-cowl', clip: 'Slither', mode: 'compare' });
  assert.equal(await button('Walk').count(), 0);
  await button('Return to stage').click();
  await ready();
  await selected({ actor: 'crew-cowl', clip: 'Slither', mode: 'Profile' });
  await button('Rigs').click();
  await field('Search rigs').fill('pip skeleton');
  await row('rig/crew-pip').click();
  await ready();
  await selected({ actor, category: 'Rigs' });
  assert.equal(
    await page.locator('#assets-content').getAttribute('data-selected-asset'),
    'rig/crew-pip',
  );
  await shot('rig');
  report({
    actor,
    clip,
    productionPoseChanged: true,
    comparison: 'play, pause, step and return',
    rig: 'rig/crew-pip',
    species: 'Cowl / Slither',
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  const coat = page.getByRole('combobox', { name: /^coat$/i });
  const saved = () =>
    page.evaluate(() => JSON.parse(sessionStorage.getItem('event-horizon:character-lab:pilot:v1')));
  await field('Search rigs').fill('crew-pilot');
  await row('rig/crew-pilot').click();
  await ready();
  const combat = 'Fire rifle · recoil';
  await page.getByRole('combobox', { name: 'Animation', exact: true }).selectOption(combat);
  await button('Compare motion').click();
  await compare.waitFor();
  await button('Return to stage').click();
  await ready();
  await selected({ actor: 'crew-pilot', clip: combat });
  await button('Customize pilot').click();
  await coat.selectOption('Cinnamon');
  await button('Save pilot').click();
  const original = await saved();
  assert.equal(original.coat, 'Cinnamon');
  await button('Customize pilot').click();
  await coat.selectOption('Silver');
  await button('Seated').click();
  await models();
  await selected({ asset: 'crew-pilot' });
  await button('Character stage ↗').click();
  await ready();
  await selected({ actor: 'crew-pilot', category: 'Wardrobe', mode: 'Cockpit' });
  assert.equal(await coat.inputValue(), 'Silver');
  assert(!page.url().includes('Silver'));
  await button('Cancel').click();
  assert.deepEqual(await saved(), original);
  await button('Customize pilot').click();
  assert.equal(await coat.inputValue(), 'Cinnamon');
  await button('Cancel').click();
  await models();
  await button('Single-seat').click();
  await field('Search models').fill('peregrine single-seat');
  await row('model/meridian-peregrine').click();
  await page.getByLabel('Asset statistics').getByText('Meridian P-8 Peregrine').waitFor();
  await field('Level of detail').selectOption('0');
  await page.waitForFunction(
    () => JSON.parse(document.querySelector('[data-readout]').dataset.readout).triangles > 0,
  );
  await button('Materials').click();
  await field('Material channel').selectOption('normal');
  await field('Compare with factory PBR').check();
  await selected({ asset: 'meridian-peregrine', mode: 'Materials' });
  const manifest = JSON.parse(await readFile('src/features/assets/manifest.json', 'utf8'));
  const close = manifest.assets.find((asset) => asset.id === 'meridian-peregrine').lods[0];
  await page.waitForFunction((triangles) => {
    const data = JSON.parse(document.querySelector('[data-readout]')?.dataset.readout ?? '{}');
    return (
      data.status === 'Meridian P-8 Peregrine' && data.calls > 1 && data.triangles >= 2 * triangles
    );
  }, close.triangles);
  await shot('factory');
  await button('Exit library').click();
  await page.getByRole('heading', { name: 'Select realm' }).waitFor();
  assert.equal(await canvas.count(), 0);
  report({
    pilot: 'save, seated draft, production, stage, cancel, reopen',
    combat,
    factory: 'meridian-peregrine',
    canvasesAtExit: 0,
  });

  // Keep the tracker's own viewer and hashes usable alongside the shared inspector.
  await page.goto(new URL('/docs/character-tracker.html#pip', base).href);
  const library = page.getByRole('link', { name: 'Asset Library ↗' });
  await library.waitFor();
  assert.equal(
    new URL(await library.getAttribute('href'), page.url()).searchParams.has('clip'),
    false,
  );
  await page.locator('#clips [data-motion="Walk"]').click();
  await library.click();
  await page.getByLabel('Model controls').getByLabel('Animation', { exact: true }).waitFor();
  await selected({ tab: 'models', asset: actor, clip });
  await page.waitForFunction(
    () => JSON.parse(document.querySelector('[data-readout]')?.dataset.readout ?? '{}').calls > 0,
  );
  await tab('Characters & Interiors');
  await ready();
  await selected(walk);
  report({ tracker: actor, clip, inspectors: ['models', 'characters'] });
}
