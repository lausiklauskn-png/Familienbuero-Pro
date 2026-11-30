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
  soll((await page.textContent('#titel')) === 'Spracheingabe', 'Titel „Spracheingabe“');
  soll((await page.getAttribute('[data-weg="google"][role=radio]', 'aria-checked')) === 'true', 'ab Werk Google');
  soll(await page.isDisabled('[data-weg="geraet"][role=radio]'), '„Auf dem Gerät“ ohne Stufe nicht wählbar');
  soll((await page.locator('.stufe').count()) === 3, 'drei Stufen Klein/Mittel/Groß');
  soll((await page.locator('[data-a="laden"]').count()) === 3, 'je Stufe „Herunterladen“');
  soll((await page.textContent('.stufe[data-st="mittel"]')).includes('empfohlen'), 'Mittel „empfohlen“');
  soll((await page.locator('.info-text').count()) === 0, 'Erklärung hinter ⓘ, anfangs zu');
  await page.click('[data-a="info"][data-id="gruppe"]');
  soll((await page.locator('.info-text').count()) === 1, 'ⓘ öffnet die Erklärung');
  await page.click('[data-a="info"][data-id="gruppe"]');
  soll((await page.locator('.ablage').count()) === 0, 'ohne Android-App keine Ablage-Zeile');
  await page.click('[data-a="test"]');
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
  await p2.click('[data-a="test"]');
  soll(
    await p2.isDisabled('[data-a="test-los"][data-weg="google"]'),
    'Gegenprobe: ohne Spracherkennung Google gesperrt',
  );
} finally {
  await browser.close();
}
console.log(`${gruen} grün · ${rot} ROT`);
process.exitCode = rot ? 1 : 0;
