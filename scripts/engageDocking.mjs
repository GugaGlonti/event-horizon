/** Select a charted station through the same controls used in flight. */
export async function engageDocking(page, target = 'Solara Orbital') {
  await page.keyboard.press('m');
  if (target === 'Port Helios') {
    await page.getByRole('button', { name: 'Autopilot to spaceport at Port Helios' }).click();
    return;
  }
  await page.getByRole('button', { name: `Target ${target}`, exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Engage autopilot', exact: true }).waitFor();
  await page.keyboard.press('Tab');
}
