// Familienbüro Pro: Impressum, Datenschutz, Haftung und Lizenz stehen nur in den Einstellungen (Klaus 23.12.2026), von der Startseite mit
// höchstens zwei Tipps. Läuft in bin/pdf-proben.mjs am gebauten Stand; PROBE_URL zeigt auf den PDF-Teil, die Startseite liegt darüber.
import { chromium } from '@playwright/test';

const START = new URL('../index.html', process.env.PROBE_URL || 'http://localhost:5180/workflow-pdf/index.html').href;
let gruen = 0,
  rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
const RECHT = /Impressum|Datenschutzerkl|Haftung|Lizenz|Imprint|License|AGPL/i;
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
/** ersatz: Gegenprobe, eine Datei wird beim Ausliefern verändert. */
async function lauf(breite, hoehe, sprache, merke, ersatz) {
  const c = await browser.newContext({
    viewport: { width: breite, height: hoehe },
    locale: sprache,
    serviceWorkers: 'block',
  });
  if (ersatz)
    await c.route(ersatz.datei, async (r) => {
      const a = await r.fetch();
      return r.fulfill({ response: a, body: (await a.text()).replace(ersatz.alt, ersatz.neu) });
    });
  const pg = await c.newPage(),
    fehler = [],
    wo = `${breite} ${sprache}: `;
  pg.on('pageerror', (e) => fehler.push(`${e.message} ${pg.url()} ${String(e.stack).split('\n')[1]}`));
  await pg.goto(START);
  merke(!RECHT.test(await pg.innerText('body')), wo + 'die Startseite trägt nichts Rechtliches, auch keine Fußzeile');
  await pg.click('a.zahnrad');
  await pg.waitForSelector('#recht [data-recht]', { timeout: 10000 }).catch(() => {});
  const z = await pg.evaluate(() => {
    const r = [...document.querySelectorAll('#recht .es-tipp')].map((e) => e.getBoundingClientRect());
    return {
      n: r.length,
      h: Math.min(...r.map((x) => x.height)),
      quer: document.documentElement.scrollWidth - innerWidth,
    };
  });
  merke(z.n === 2 && z.h >= 28 && z.quer <= 0, wo + `zwei Zeilen in den Einstellungen ${JSON.stringify(z)}`);
  await pg.click('[data-es="lizenz"]', { timeout: 3000 }).catch(() => {});
  const text = await pg.innerText('#es-lizenz', { timeout: 3000 }).catch(() => '');
  merke(
    /AGPL-3\.0/.test(text) && /ONLYOFFICE/.test(text) && /Microsoft/.test(text),
    wo + 'zweiter Tipp: Lizenz mit allen Hinweisen',
  );
  const offen = await pg.evaluate(() =>
    [...document.querySelectorAll('.es[data-offen]')].map((e) => e.dataset.abschnitt),
  );
  await pg.click('[data-es="testfeld"]', { timeout: 3000 }).catch(() => {});
  const danach = await pg.evaluate(() =>
    [...document.querySelectorAll('.es[data-offen]')].map((e) => e.dataset.abschnitt),
  );
  merke(
    offen.join() === 'lizenz' && danach.join() === 'testfeld',
    wo + `immer nur ein Abschnitt offen (${offen} → ${danach})`,
  );
  for (const d of ['LICENSE', 'NOTICE'])
    merke((await c.request.get(new URL(d, START).href)).ok(), wo + `${d} ist da und verlinkt`);
  await pg.click('[data-recht="impressum"]', { timeout: 3000 }).catch(() => {});
  await pg.waitForURL(/impressum\.html/, { timeout: 5000 }).catch(() => {});
  const seite = await pg.innerText('body');
  merke(
    /§ 5 DDG/.test(seite) && /Datenschutz/.test(seite) && /Haftung/.test(seite),
    wo + 'zweiter Tipp: Impressum, Datenschutz, Haftung',
  );
  await pg.click('a:has-text("zurück")', { timeout: 3000 }).catch(() => {});
  await pg.waitForTimeout(500);
  merke(/sprache\.html/.test(pg.url()), wo + '„zurück“ führt wieder in die Einstellungen');
  merke(fehler.length === 0, wo + `keine Skriptfehler ${fehler.join(' | ')}`);
  await c.close();
}
await Promise.all([lauf(360, 740, 'de-DE', soll), lauf(1280, 800, 'de-DE', soll), lauf(360, 740, 'en-US', soll)]);
const gegen = async (name, ersatz) => {
  const falsch = [];
  await lauf(360, 740, 'de-DE', (ok, was) => void (ok || falsch.push(was)), ersatz);
  soll(falsch.length > 0, `Gegenprobe ${name} → ${falsch[0] || 'nicht bemerkt'}`);
};
await gegen('Fußzeile wieder auf der Startseite', {
  datei: START,
  alt: '</main>',
  neu: '</main><footer>Lizenzhinweis</footer>',
});
await gegen('keine Zeilen in den Einstellungen', { datei: '**/sprache.html', alt: 'id="recht"', neu: 'id="rechtweg"' });
await browser.close();
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
