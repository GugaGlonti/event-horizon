/** Select a charted station through the same controls used in flight. */
export async function engageDocking(page, target = 'Solara Orbital') {
  await page.keyboard.press('m');
  if (target === 'Port Helios') {
    await page.getByRole('button', { name: 'Target Pelagos', exact: true }).click();
    await page.getByRole('button', { name: 'Planet', exact: true }).click();
    await page
      .getByRole('complementary', { name: 'Planetary destinations' })
      .getByRole('button', { name: /Port Helios/i })
      .click();
  } else {
    await page.getByRole('button', { name: `Target ${target}`, exact: true }).click();
  }
  await page.getByRole('button', { name: 'GO', exact: true }).click();
}
