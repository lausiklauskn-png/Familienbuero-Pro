// Familienbüro Pro: Probe des Mikrofons im echten Editor (Text, Tabelle, Folien) mit gestellter Spracherkennung.
// Aufruf: App ausliefern (z. B. `npx vite --port 5180`), dann
//   PROBE_BASIS=http://localhost:5180 [BREITE=360] node test/probe/editor-mikro-probe.mjs
// Gegenprobe im Lauf: ohne Spracherkennung (und ohne Modell) erscheint kein Knopf.
import { chromium } from '@playwright/test';

const BASIS = process.env.PROBE_BASIS || 'http://localhost:5180';
const BREITE = Number(process.env.BREITE || 1280);
let gruen = 0;
let rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
};
const ERKENNUNG = `localStorage.setItem('fb-diktat-sprache', JSON.stringify('de-DE'));
class Falsch { constructor(){ this.lang=''; } start(){ window.__lauf = this; } stop(){ this.onend?.(); } abort(){ this.onend?.(); }
  sage(t){ this.onresult?.({resultIndex:0, results:[Object.assign([{transcript:t}],{isFinal:true})]}); } }
window.SpeechRecognition = Falsch; window.webkitSpeechRecognition = Falsch;`;
const OHNE = 'delete window.SpeechRecognition; delete window.webkitSpeechRecognition;';
// Android-App (gestellt): Plugin AndroidDiktat; die EINE Wahl der Einstellungen (fb-spracherkennung) gilt für alle Programme.
const ANDROID = (weg) => `${ERKENNUNG}
localStorage.setItem('fb-spracherkennung', JSON.stringify({ weg: '${weg}' }));
window.__start = [];
const h = {};
window.Capacitor = { isNativePlatform: () => true, Plugins: { AndroidDiktat: {
  verfuegbar: async () => ({ da: true }),
  start: async (o) => { window.__start.push(o); setTimeout(() => (h.teil||[]).forEach(f => f({ text: 'Termin am Montag', fertig: true })), 50); return {}; },
  stop: async () => { (h.ende||[]).forEach(f => f({})); return {}; },
  addListener: (e, f) => { (h[e] ||= []).push(f); return { remove() { h[e] = h[e].filter(x => x !== f); } }; },
} } };`;

// Regel Klaus 10.12.2026: auf dem Knopf steht das Ziel, nicht der Stand. Zehn Diktatsprachen → „🌐 Sprache“ (englisch
// „🌐 Language“; unter 480 px nur 🌐), die Liste trägt den Haken an der gewählten Sprache. Nie das Kurzzeichen der gewählten Sprache.
const zielKnopf = (f, wort, gewaehlt) =>
  f.evaluate(
    ([wort, gewaehlt]) => {
      const k = document.getElementById('fb-mikro-sprache');
      const sichtbar = k.innerText.trim();
      const erwartet = window.innerWidth <= 480 ? '🌐' : '🌐' + wort;
      const r = k.getBoundingClientRect();
      return {
        ok:
          sichtbar.replace(/\s+/g, '') === erwartet &&
          !/^(DE|EN|FR|ES|IT|PT|PL|TR|RU|UK)$/.test(sichtbar) &&
          r.right <= window.innerWidth,
        sichtbar,
        gewaehlt,
      };
    },
    [wort, gewaehlt],
  );
const hakenListe = async (f) => {
  await f.click('#fb-mikro-sprache');
  const h = await f.evaluate(() =>
    [...document.querySelectorAll('#fb-mikro-wahl button')]
      .filter((b) => b.querySelector('.fb-haken')?.textContent === '✓')
      .map((b) => b.dataset.sprache),
  );
  await f.click('#fb-mikro-sprache');
  return h;
};

async function rahmen(p) {
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const f = p.frames().find((x) => x.name() === 'frameEditor');
    if (f && (await f.$('#box-right-btn-group .hedset').catch(() => null))) return f;
    await p.waitForTimeout(1000);
  }
  return null;
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});
try {
  const ctx = await browser.newContext({ viewport: { width: BREITE, height: 800 }, locale: 'de-DE' });
  for (const art of ['docx', 'xlsx', 'pptx']) {
    const p = await ctx.newPage();
    await p.addInitScript(ERKENNUNG);
    await p.goto(`${BASIS}/editor.html?locale=de&new=${art}`);
    const f = await rahmen(p);
    await f.waitForSelector('#fb-mikro-knopf', { timeout: 20000 }).catch(() => null);
    soll(!!(await f.$('#fb-mikro-knopf')), `${art}: Mikrofon in der Kopfleiste`);
    const zk = await zielKnopf(f, 'Sprache', 'de-DE');
    soll(
      zk.ok,
      `${art}: Sprachknopf zeigt das Ziel „🌐 Sprache“, nicht „DE“ (sichtbar: ${JSON.stringify(zk.sichtbar)})`,
    );
    const hk = await hakenListe(f);
    soll(hk.length === 1 && hk[0] === 'de-DE', `${art}: Liste mit Haken an der gewählten Sprache (${hk.join(',')})`);
    await p.waitForTimeout(3000);
    await f.click('#fb-mikro-knopf');
    await p.waitForFunction(() => window.__lauf, null, { timeout: 10000 });
    soll((await f.getAttribute('#fb-mikro-knopf', 'aria-pressed')) === 'true', `${art}: hört zu (Knopf gedrückt)`);
    await p.evaluate(() => {
      window.__lauf.sage('Sehr geehrte Damen und Herren');
      window.__lauf.sage('vielen Dank');
    });
    await p.waitForTimeout(800);
    // Tabelle: der Text steht in der Zelle in Bearbeitung (Eingabezeile); Text und Folien: im Dokument.
    const text = await f.evaluate((a) => {
      const e = window.editor ?? window.Asc?.editor;
      if (a === 'xlsx') return document.querySelector('#ce-cell-content')?.value ?? '';
      e.asc_EditSelectAll?.();
      return e.pluginMethod_GetSelectedText?.({ TabSymbol: '\t', Numbering: false }) ?? '';
    }, art);
    soll(
      /Sehr geehrte Damen und Herren vielen Dank/.test(text),
      `${art}: Gesprochenes steht an der Cursorstelle (${JSON.stringify(text.trim())})`,
    );
    await f.click('#fb-mikro-knopf');
    soll((await f.getAttribute('#fb-mikro-knopf', 'aria-pressed')) === 'false', `${art}: zweiter Tipp beendet`);
    const quer = await f.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    soll(quer <= 0, `${art}: Kopfleiste läuft nicht quer (${BREITE} px)`);
    await p.close();
  }
  // Wahl „Android“ wirkt in Text, Tabelle und Folien; Gegenprobe: mit Wahl „Google“ geht nichts ans Plugin.
  for (const art of ['docx', 'xlsx', 'pptx']) {
    for (const weg of ['android', 'google']) {
      const p = await ctx.newPage();
      await p.addInitScript(ANDROID(weg));
      await p.goto(`${BASIS}/editor.html?locale=de&new=${art}`);
      const f = await rahmen(p);
      await f.waitForSelector('#fb-mikro-knopf', { timeout: 20000 }).catch(() => null);
      await p.waitForTimeout(3000);
      await f.click('#fb-mikro-knopf');
      await p.waitForTimeout(1500);
      const starts = await p.evaluate(() => window.__start.length);
      const browserLauf = await p.evaluate(() => !!window.__lauf);
      if (weg === 'android')
        soll(starts === 1 && !browserLauf, `${art}: Wahl „Android“ → Mikrofon nimmt das Android-Plugin`);
      else soll(starts === 0 && browserLauf, `Gegenprobe ${art}: Wahl „Google“ → nicht das Android-Plugin`);
      await f.click('#fb-mikro-knopf').catch(() => null);
      await p.close();
    }
  }
  // Englische Oberfläche, Diktat auf Englisch: „🌐 Language“, Haken an en-GB. Gegenprobe: das alte „EN“ fällt bei derselben Prüfung durch.
  const en = await browser.newContext({ viewport: { width: BREITE, height: 800 }, locale: 'en-GB' });
  const pe = await en.newPage();
  await pe.addInitScript(ERKENNUNG.replace("'de-DE'", "'en-GB'"));
  await pe.goto(`${BASIS}/editor.html?locale=en&new=docx`);
  const fe = await rahmen(pe);
  await fe.waitForSelector('#fb-mikro-sprache', { timeout: 20000 }).catch(() => null);
  const zke = await zielKnopf(fe, 'Language', 'en-GB');
  soll(
    zke.ok,
    `englisch: Sprachknopf zeigt das Ziel „🌐 Language“, nicht „EN“ (sichtbar: ${JSON.stringify(zke.sichtbar)})`,
  );
  const hke = await hakenListe(fe);
  soll(hke.length === 1 && hke[0] === 'en-GB', `englisch: Haken an der gewählten Sprache (${hke.join(',')})`);
  await fe.evaluate(() => (document.getElementById('fb-mikro-sprache').textContent = 'EN'));
  const alt = await zielKnopf(fe, 'Language', 'en-GB');
  soll(!alt.ok, 'Gegenprobe: die alte Beschriftung „EN“ (Stand statt Ziel) fällt durch (rot erwartet → hier grün)');
  await en.close();

  const p = await ctx.newPage();
  await p.addInitScript(OHNE);
  await p.goto(`${BASIS}/editor.html?locale=de&new=docx`);
  const f = await rahmen(p);
  await p.waitForTimeout(4000);
  soll(!(await f.$('#fb-mikro-knopf')), 'Gegenprobe: ohne Spracherkennung kein Mikrofon-Knopf');
} finally {
  await browser.close();
}
console.log(`${gruen} grün · ${rot} ROT`);
process.exitCode = rot ? 1 : 0;
