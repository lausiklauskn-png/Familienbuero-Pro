// Familienbüro Pro: Probe der Karte „Arbeitsplatz und Backup“ (sprache.html) im echten Browser. Ein Arbeitsplatz, Klaus 03.12.2026.
// Aufruf: Seite ausliefern (z. B. `npx vite --port 5180` oder dist über bin/einfacher-server.mjs), dann
//   PROBE_URL=http://localhost:5180/sprache.html node test/probe/arbeitsplatz-probe.mjs
// Web-App: echte Ordner-Griffe des Browsers (privater Speicher des Ursprungs statt der Ordnerwahl). Android: gestellte Hülle.
// Prüft ⓘ anfangs zu, keine Kästen im Kasten, 360 px ohne Querlaufen, Sichern/Einlesen ohne Doppelungen, Umzug-Hinweis;
// Gegenprobe: ohne Ordnerwahl und ohne Hülle keine Karte.
import { chromium } from '@playwright/test';

const URL_ = process.env.PROBE_URL || 'http://localhost:5180/sprache.html';
let gruen = 0;
let rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};

const WEB = `
  window.showDirectoryPicker = async (o) => {
    const wurzel = await navigator.storage.getDirectory();
    return wurzel.getDirectoryHandle(o && o.id === 'fb-backup' ? 'SSD' : 'SD', { create: true });
  };`;
const ANDROID = `
  (() => {
    const b64 = (s) => btoa(unescape(encodeURIComponent(s)));
    const orte = { arbeit: new Map(), backup: new Map(), vorher: new Map() };
    const alt = new Map([['Brief.docx', b64('Brief')], ['Liste.xlsx', b64('Liste')]]);
    const sha = async (d) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', Uint8Array.from(atob(d), (c) => c.charCodeAt(0)))), (x) => x.toString(16).padStart(2, '0')).join('');
    const z = { arbeit: null, backup: null, vorher: false };
    window.__orte = orte;
    window.Capacitor = { isNativePlatform: () => true, Plugins: {
      FbArbeitsplatz: {
        zustand: async () => JSON.parse(JSON.stringify(z)),
        waehlen: async ({ zweck }) => {
          const anzeige = zweck === 'arbeit' ? 'SD-Karte/Family_Projekt_de/Familienbuero' : 'SD-Karte/Familienbuero-Backup';
          z[zweck] = { anzeige, ort: zweck === 'arbeit' ? 'family' : 'backup', datentraeger: 'sd', erreichbar: true, ...(zweck === 'arbeit' ? { aktiv: false } : {}) };
          return { anzeige, ort: z[zweck].ort, datentraeger: 'sd', gleicherDatentraeger: zweck === 'backup' };
        },
        aktivieren: async () => { z.arbeit.aktiv = true; return { aktiv: true }; },
        liste: async ({ ort }) => ({ dateien: await Promise.all([...orte[ort]].map(async ([name, d]) => ({ name, sha256: await sha(d) }))) }),
        lesen: async ({ ort, name }) => ({ daten: orte[ort].get(name) }),
        schreiben: async ({ ort, name, daten, ueberschreiben }) => {
          if (orte[ort].has(name) && !ueberschreiben) throw new Error('FB_DATEI_DA');
          orte[ort].set(name, daten); return { name, sha256: await sha(daten) };
        },
      },
      Filesystem: {
        readdir: async () => ({ files: [...alt.keys()].map((name) => ({ name, type: 'file' })) }),
        readFile: async ({ path }) => ({ data: alt.get(path.split('/').pop()) }),
        writeFile: async () => ({}),
      },
    } };
  })();`;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});
const meldung = async (page) => {
  await page.waitForSelector('#meldung:not([hidden])');
  const t = await page.textContent('#meldung');
  await page.evaluate(() => (document.getElementById('meldung').hidden = true));
  return t;
};
const fertig = (page) =>
  page.waitForFunction(
    () =>
      !document.querySelector(
        '#arbeitsplatz button[disabled]:not([data-ap="einlesen"]):not([data-ap="sichern"]):not([data-ap="backup"])',
      ),
  );
try {
  // ---------- Web-App ----------
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'de-DE' });
  const page = await ctx.newPage();
  await page.addInitScript(WEB);
  await page.goto(URL_);
  await page.waitForSelector('#arbeitsplatz:not([hidden]) h2');
  soll(
    (await page.textContent('#arbeitsplatz h2')).includes('Arbeitsplatz und Backup'),
    'Karte „Arbeitsplatz und Backup“ steht über der Spracheingabe',
  );
  soll((await page.textContent('#titel')) === 'Einstellungen', 'Seitentitel „Einstellungen“');
  soll((await page.locator('#arbeitsplatz .info-text').count()) === 0, 'Erklärungen anfangs zu (ⓘ)');
  soll((await page.locator('#arbeitsplatz .info-knopf').count()) === 3, 'drei ⓘ: Regel, Arbeitsplatz, Backup');
  const zustand = (pg) => pg.$eval('#arbeitsplatz .es-zustand', (e) => `${e.dataset.zustand}: ${e.textContent}`);
  soll((await zustand(page)) === 'neutral: nicht gewählt', 'Web-App: ohne Wahl grau, kein roter Pflicht-Schritt');
  const ganz = (pg) => pg.$eval('#arbeitsplatz .es-zustand', (e) => e.scrollWidth <= e.clientWidth + 1);
  soll(await ganz(page), '360 px: der Zustand ist ganz zu lesen');
  await page.click('#arbeitsplatz [data-ap="info"][data-id="regel"]');
  soll(
    (await page.textContent('#arbeitsplatz .info-text')).includes('Ein Gerät, ein Arbeitsplatz'),
    'ⓘ zeigt die Regel',
  );
  soll(
    (await page.locator('#arbeitsplatz .karte, #arbeitsplatz .erg, #arbeitsplatz #test').count()) === 0,
    'keine Kästen im Kasten',
  );
  soll(await page.isDisabled('#arbeitsplatz [data-ap="backup"]'), 'Backup erst nach dem Arbeitsplatz');
  await page.click('#arbeitsplatz [data-ap="arbeit"]');
  soll(
    (await meldung(page)).includes('SD/Family_Projekt_de/Familienbuero'),
    'Speicher gewählt → Family_Projekt_de/Familienbuero angelegt',
  );
  soll(
    (await page.textContent('#ap-arbeit small')).includes('SD/Family_Projekt_de/Familienbuero'),
    'Zeile zeigt den Arbeitsplatz',
  );
  await fertig(page);
  soll((await zustand(page)) === 'offen: Backup?', 'Zustand: rot „Backup?“, solange kein Backup gewählt ist');
  await page.click('#arbeitsplatz [data-ap="backup"]');
  soll((await meldung(page)).includes('SSD/Familienbuero-Backup'), 'Backup → Familienbuero-Backup angelegt');
  await page.evaluate(async () => {
    const w = await navigator.storage.getDirectory();
    const a = await (await w.getDirectoryHandle('SD')).getDirectoryHandle('Family_Projekt_de');
    const f = await (await a.getDirectoryHandle('Familienbuero')).getFileHandle('Brief.docx', { create: true });
    const s = await f.createWritable();
    await s.write('Brief');
    await s.close();
    const b = await (await w.getDirectoryHandle('SSD')).getDirectoryHandle('Familienbuero-Backup');
    const g = await b.getFileHandle('Vom Laptop.docx', { create: true });
    const t = await g.createWritable();
    await t.write('Laptop');
    await t.close();
  });
  await fertig(page);
  await page.click('#arbeitsplatz [data-ap="sichern"]');
  soll((await meldung(page)).startsWith('1 neu · 0 schon da'), 'Sichern: die neue Datei kommt ins Backup');
  await fertig(page);
  await page.click('#arbeitsplatz [data-ap="sichern"]');
  soll((await meldung(page)).startsWith('0 neu · 1 schon da'), 'zweites Sichern: nichts doppelt');
  await fertig(page);
  await page.click('#arbeitsplatz [data-ap="einlesen"]');
  soll((await meldung(page)).startsWith('1 neu · 1 schon da'), 'Einlesen ergänzt nur die fehlende Datei');
  await fertig(page);
  await page.click('#arbeitsplatz [data-ap="einlesen"]');
  soll((await meldung(page)).startsWith('0 neu · 2 schon da'), 'zweites Einlesen: nichts doppelt');
  soll((await page.textContent('#ap-backup small')).includes('zuletzt'), 'Zeile zeigt, wann zuletzt gesichert');
  soll((await zustand(page)) === 'gut: eingerichtet ✓', 'Zustand: grün erst, wenn beides steht');
  soll(await page.evaluate(() => document.documentElement.scrollWidth <= 360), '360 px ohne Querlaufen');
  await page.screenshot({ path: process.env.BILD || '/tmp/arbeitsplatz-web.png', fullPage: false });
  await ctx.close();

  // ---------- Android-App (gestellte Hülle) ----------
  const ctx2 = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'de-DE' });
  const p2 = await ctx2.newPage();
  await p2.addInitScript(ANDROID);
  await p2.goto(URL_);
  await p2.waitForSelector('[data-es="arbeitsplatz"]');
  soll(
    (await zustand(p2)) === 'offen: Umzug?' || (await zustand(p2)) === 'offen: Speicher?',
    `Android: offener Schritt rot (${await zustand(p2)})`,
  );
  await p2.click('[data-es="arbeitsplatz"]');
  await p2.waitForSelector('#ap-umzug');
  soll(
    (await p2.textContent('#ap-umzug')).includes('2 Dokumente liegen noch unter Dokumente/Familienbuero'),
    'ruhiger Hinweis mit „In den Tresor umziehen“',
  );
  await p2.click('#arbeitsplatz [data-ap="umziehen"]');
  soll((await meldung(p2)).startsWith('2 neu'), 'Umzug: zwei Dateien kopiert und geprüft');
  await p2.waitForFunction(() => !document.querySelector('#ap-umzug'));
  soll(true, 'nach dem Umzug kein Hinweis mehr');
  soll(await p2.evaluate(() => window.__orte.arbeit.size === 2), 'beide im Arbeitsplatz');
  await p2.click('#arbeitsplatz [data-ap="backup"]');
  await meldung(p2);
  await p2.waitForSelector('#ap-gleich');
  soll((await p2.textContent('#ap-gleich')).includes('Gleicher Datenträger'), 'gleicher Datenträger: ruhiger Hinweis');
  soll((await zustand(p2)) === 'offen: Datenträger?', 'gleicher Datenträger ist nie grün');
  soll(await ganz(p2), 'Android 360 px: der Zustand ist ganz zu lesen');
  soll(await p2.evaluate(() => document.documentElement.scrollWidth <= 360), 'Android 360 px ohne Querlaufen');
  await ctx2.close();

  // ---------- Gegenprobe ----------
  const ctx3 = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'de-DE' });
  const p3 = await ctx3.newPage();
  await p3.addInitScript('delete window.showDirectoryPicker; delete window.Capacitor;');
  await p3.goto(URL_);
  await p3.waitForSelector('#spracherkennung');
  await p3.waitForTimeout(300);
  soll(await p3.isHidden('#arbeitsplatz'), 'Gegenprobe: ohne Ordnerwahl und Hülle keine Karte');
  await ctx3.close();
} finally {
  await browser.close();
}
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
