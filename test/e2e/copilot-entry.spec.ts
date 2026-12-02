import { expect, test } from './lib/l0';

/**
 * Familienbüro Pro: bei deutscher Oberfläche ist der Co-Pilot „Mit KI arbeiten“ der einzige KI-Eingang (Klaus 01.12.2026);
 * der Assistent der Vorlage sendet ohne Maske und wird dort nicht angelegt. In jeder anderen Sprache bleibt die Vorlage.
 * Ausführlich (Maske, Karten, Anfrage an Anthropic) prüfen test/probe/copilot-*-probe.mjs.
 */
for (const ext of ['docx', 'xlsx', 'pptx']) {
  test(`${ext}: Deutsch zeigt den Co-Piloten statt des Assistenten der Vorlage`, async ({ page }) => {
    test.setTimeout(120_000);
    const anthropic: string[] = [];
    page.on('request', (r) => {
      if (/anthropic\.com/.test(r.url())) anthropic.push(r.url());
    });
    await page.goto(`/editor?new=${ext}&locale=de`);
    await page.waitForFunction(() => Boolean(window.__ooFrames.readyEditor()));
    const stern = page.locator('#cp-stern');
    await expect(stern).toBeVisible();
    await expect(page.locator('.agent-onboarding')).toHaveCount(0);
    await expect(page.frameLocator('iframe[name="frameEditor"]').locator('.agent-sidebar-entry')).toHaveCount(0);
    // Der Weg der Vorlage zum Assistenten öffnet hier den Co-Piloten.
    await page.evaluate(() => (window as unknown as { __toggleAgentPanel?: () => void }).__toggleAgentPanel?.());
    await expect(page.locator('#cp')).toBeVisible();
    await expect(stern).toBeHidden();
    await expect(page.locator('[data-tafel="schluessel"]')).toBeVisible();
    await expect(page.locator('#cp-ohne-maske')).toHaveCount(0);
    await page.locator('#cp [data-c="zu"]').click();
    await expect(page.locator('#cp')).toBeHidden();
    await expect(stern).toBeVisible();
    expect(anthropic).toEqual([]);
  });
}

test('Englisch: kein Co-Pilot, der Assistent der Vorlage bleibt', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/editor?new=docx&locale=en');
  await page.waitForFunction(() => Boolean(window.__ooFrames.readyEditor()));
  await expect(page.frameLocator('iframe[name="frameEditor"]').locator('.agent-sidebar-entry')).toBeVisible();
  await expect(page.locator('#cp-stern')).toHaveCount(0);
});
