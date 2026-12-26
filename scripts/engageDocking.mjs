/** Select a charted station through the same controls used in flight. */
export async function engageDocking(page, target = 'Solara Orbital') {
  await page.keyboard.press('m');
  const label = target === 'Port Helios' ? 'Target spaceport at Port Helios' : `Target ${target}`;
  await page.getByRole('button', { name: label, exact: true }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Engage autopilot', exact: true }).waitFor();
  await page.keyboard.press('Tab');
}
