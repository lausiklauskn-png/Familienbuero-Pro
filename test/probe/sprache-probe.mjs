// Familienbüro Pro: Probe der Seite „Spracheingabe“ (sprache.html) im echten Browser, mit gestellter Spracherkennung.
// Aufruf: Seite ausliefern (z. B. `npx vite --port 5180` oder dist über bin/einfacher-server.mjs), dann
//   PROBE_URL=http://localhost:5180/sprache.html node test/probe/sprache-probe.mjs
// Prüft Gruppe, Testfeld (Google gestellt), Handy 360 px ohne Querlaufen, Kontrast; Gegenprobe ohne Spracherkennung.
import { chromium } from '@playwright/test';

const URL_ = process.env.PROBE_URL || 'http://localhost:5180/sprache.html';
let gruen = 0;
let rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
const STELLEN = (mitErkennung) => `
  localStorage.setItem('fb-diktat-sprache', JSON.stringify('de-DE'));
  ${
    mitErkennung
      ? `class Falsch { constructor(){ this.lang=''; this.onresult=null; this.onend=null; this.onerror=null; }
      start(){ window.__lauf = this; }
      stop(){ const t = document.querySelector('.satz')?.textContent.replace(/^„|“$/g,'') || ''; this.onresult?.({resultIndex:0, results:[Object.assign([{transcript:t}],{isFinal:true})]}); setTimeout(()=>this.onend?.(),20); }
      abort(){ this.onend?.(); } }
    window.SpeechRecognition = Falsch; window.webkitSpeechRecognition = Falsch;`
      : 'delete window.SpeechRecognition; delete window.webkitSpeechRecognition;'
  }`;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});
try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, locale: 'de-DE' });
  const page = await ctx.newPage();
  await page.addInitScript(STELLEN(true));
  await page.goto(URL_);
  await page.waitForSelector('#spracherkennung');
  soll((await page.textContent('#titel')) === 'Einstellungen', 'Titel „Einstellungen“');
  soll((await page.getAttribute('[data-weg="google"][role=radio]', 'aria-checked')) === 'true', 'ab Werk Google');
  soll(await page.isDisabled('[data-weg="geraet"][role=radio]'), '„Auf dem Gerät“ ohne Stufe nicht wählbar');
  soll((await page.locator('.stufe').count()) === 3, 'drei Stufen Klein/Mittel/Groß');
  soll((await page.locator('[data-a="laden"]').count()) === 3, 'je Stufe „Herunterladen“');
  soll((await page.textContent('.stufe[data-st="mittel"]')).includes('empfohlen'), 'Mittel „empfohlen“');
  soll((await page.locator('.info-text').count()) === 0, 'Erklärung hinter ⓘ, anfangs zu');
  // Eine Liste mit Zustand (22.12.2026): Zeilen 36 px, anfangs zu, Zustand rechts, immer nur ein Abschnitt offen.
  const offen = (pg) => pg.locator('.es-rumpf:visible').evaluateAll((l) => l.map((e) => e.id).join());
  soll((await offen(page)) === '', 'Liste: anfangs alle Abschnitte zu');
  const zeilen = await page.$$eval('#seite .es-tipp', (l) => l.map((b) => b.offsetHeight));
  soll(zeilen.length === 3 && zeilen.every((h) => h === 36), `Liste: drei Zeilen zu 36 px (${zeilen})`);
  soll((await page.textContent('[data-es="erkennung"] .es-zustand')) === 'Google', 'Zustand der Zeile: Google');
  await page.click('[data-es="sprache"]');
  soll((await offen(page)) === 'es-sprache', 'Tipp klappt „Sprache“ auf');
  await page.selectOption('#diktat-sprache', { index: 1 });
  const gewaehlt = await page.$eval('#diktat-sprache', (e) => e.selectedOptions[0].textContent);
  soll(
    (await page.textContent('[data-es="sprache"] .es-zustand')).startsWith(gewaehlt) &&
      (await offen(page)) === 'es-sprache',
    `Zustand folgt der Wahl (${gewaehlt}), der Abschnitt bleibt offen`,
  );
  await page.selectOption('#diktat-sprache', { index: 0 });
  await page.click('[data-a="info"][data-id="gruppe"]');
  soll((await offen(page)) === 'es-erkennung', 'ⓘ öffnet seinen Abschnitt, der andere geht zu');
  soll((await page.locator('.info-text:visible').count()) === 1, 'ⓘ öffnet die Erklärung');
  await page.click('[data-a="info"][data-id="gruppe"]');
  soll((await page.locator('.ablage').count()) === 0, 'ohne Android-App keine Ablage-Zeile');
  await page.click('[data-es="testfeld"]');
  await page.click('[data-a="test-los"][data-weg="google"]');
  await page.waitForSelector('[data-a="test-stopp"]');
  await page.click('[data-a="test-stopp"]');
  await page.waitForSelector('.erg[data-weg="google"]');
  const karte = await page.textContent('.erg[data-weg="google"]');
  soll(/Trefferquote 100 %/.test(karte), 'Testfeld: Google-Karte mit Trefferquote 100 % (gestellt)');
  soll(/Dauer \d/.test(karte), 'Testfeld: Dauer gemessen');
  soll(await page.isDisabled('[data-a="test-los"][data-weg="geraet"]'), 'Whisper-Knopf ohne Stufe gesperrt');
  const hoch = await page.evaluate(() =>
    Math.max(...[...document.querySelectorAll('.knopf, .chip')].map((b) => b.getBoundingClientRect().height)),
  );
  soll(hoch <= 40, `Knöpfe einzeilig (höchstens ${Math.round(hoch)} px)`);
  const breit = await page.evaluate(() => document.documentElement.scrollWidth);
  soll(breit <= 360, `360 px ohne Querlaufen (${breit})`);
  const kontrast = await page.evaluate(() => {
    const rgb = (s) =>
      s
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number);
    const lum = ([r, g, b]) => {
      const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const grund = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const c = getComputedStyle(e).backgroundColor;
        const a = c.match(/[\d.]+/g);
        if (a && (a.length < 4 || Number(a[3]) > 0.5)) return rgb(c);
      }
      return [243, 246, 251];
    };
    let schlecht = [];
    for (const el of document.querySelectorAll(
      'small, .hin, .chip, .knopf.hell, .zahlen, .satz, .zeile > span:first-child',
    )) {
      const fg = lum(rgb(getComputedStyle(el).color));
      const bg = lum(grund(el));
      const k = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      if (k < 4.5) schlecht.push(`${el.className || el.tagName}:${k.toFixed(2)}`);
    }
    return schlecht;
  });
  soll(kontrast.length === 0, `Kontrast ≥ 4,5:1 ${kontrast.join(' ')}`);
  await page.close();

  // Gegenprobe: ohne Spracherkennung ist Google im Testfeld gesperrt.
  const p2 = await ctx.newPage();
  await p2.addInitScript(STELLEN(false));
  await p2.goto(URL_);
  await p2.waitForSelector('#spracherkennung');
  await p2.click('[data-es="testfeld"]');
  soll(
    await p2.isDisabled('[data-a="test-los"][data-weg="google"]'),
    'Gegenprobe: ohne Spracherkennung Google gesperrt',
  );
  soll((await p2.locator('[data-weg="android"]').count()) === 0, 'Browser: keine Wahl „Android“');
  const knoepfe = (pg) => pg.locator('#spracherkennung [data-a="weg"][role=radio]').allTextContents();
  const web = await knoepfe(p2);
  soll(web.join(' · ') === 'Google · Auf dem Gerät', `Browser: 2 Knöpfe (${web.join(' · ')})`);
  // Gegenprobe: Android-App, aber das Plugin ist nicht eingebaut -> nur 2 Knöpfe (die Probe sähe ein fehlendes Plugin).
  const p4 = await ctx.newPage();
  await p4.addInitScript(`${STELLEN(true)}
    window.Capacitor = { isNativePlatform: () => true, Plugins: {} };`);
  await p4.goto(URL_);
  await p4.waitForSelector('#spracherkennung');
  soll(
    (await knoepfe(p4)).length === 2,
    'Gegenprobe: App ohne Plugin AndroidDiktat zeigt nur 2 Knöpfe (rot erwartet → hier grün)',
  );
  await p4.close();

  // Android-App (Klaus 02.12.2026): dritte Wahl „Android“, Mikrofon-Zeile mit Bluetooth, Testknopf.
  const p3 = await ctx.newPage();
  await p3.addInitScript(`${STELLEN(true)}
    const h = {};
    window.__start = [];
    window.Capacitor = { isNativePlatform: () => true, Plugins: { AndroidDiktat: {
      verfuegbar: async () => ({ da: true }),
      start: async (o) => { window.__start.push(o); setTimeout(() => (h.teil||[]).forEach(f => f({ text: 'Termin am Montag', fertig: true })), 30); return {}; },
      stop: async () => { (h.ende||[]).forEach(f => f({})); return {}; },
      mikrofone: async () => ({ mikrofone: [{ id: 7, art: 'bluetooth', name: 'Funkgerät' }], waehlbar: true }),
      mikrofonSetzen: async () => ({ ok: true }), mikrofonLoesen: async () => ({}),
      addListener: (e, f) => { (h[e] ||= []).push(f); return { remove() { h[e] = h[e].filter(x => x !== f); } }; },
    } } };`);
  await p3.goto(URL_);
  await p3.waitForSelector('#spracherkennung');
  const app = await knoepfe(p3);
  soll(
    app.join(' · ') === 'Google · Android · Auf dem Gerät',
    `App: 3 Knöpfe in der Reihenfolge der Pro-Apps (${app.join(' · ')})`,
  );
  await p3.click('[data-a="info"][data-id="gruppe"]');
  soll(
    /Android: die Spracherkennung des Systems/.test(await p3.textContent('#spracherkennung')),
    'App: ⓘ erklärt „Android“',
  );
  soll(
    (await p3.getAttribute('[data-weg="android"][role=radio]', 'aria-checked')) === 'true',
    'App: ab Werk „Android“',
  );
  soll(
    (await p3.getAttribute('[data-weg="google"][role=radio]', 'aria-checked')) === 'false',
    'App: Google dann nicht gewählt',
  );
  soll(
    (await p3.textContent('#mikrofon')).includes('Bluetooth: Funkgerät'),
    'App: Mikrofon-Zeile zeigt das Bluetooth-Mikrofon',
  );
  await p3.click('[data-es="sprache"]');
  await p3.selectOption('#mikrofon', 'android:7');
  soll((await p3.evaluate(() => localStorage.getItem('fb-mikrofon'))) === 'android:7', 'App: Mikrofon-Wahl gemerkt');
  await p3.click('[data-es="testfeld"]');
  await p3.click('[data-a="test-los"][data-weg="android"]');
  await p3.waitForTimeout(150);
  await p3.click('[data-a="test-stopp"]');
  await p3.waitForSelector('.erg[data-weg="android"]', { timeout: 5000 }).catch(() => null);
  soll((await p3.locator('.erg[data-weg="android"]').count()) === 1, 'App: Testfeld hat eine Karte „Android“');
  soll((await p3.evaluate(() => window.__start[0]?.mikrofon)) === 7, 'App: Test hört über das gewählte Mikrofon');
  await p3.click('[data-es="erkennung"]');
  await p3.click('[data-weg="google"][role=radio]');
  soll((await p3.getAttribute('[data-weg="google"][role=radio]', 'aria-checked')) === 'true', 'App: Google wählbar');
  soll(
    await p3.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    'App: 360 px ohne Querlaufen',
  );
} finally {
  await browser.close();
}
console.log(`${gruen} grün · ${rot} ROT`);
process.exitCode = rot ? 1 : 0;
