// Familienbüro Pro für Windows: Wechsel von einer installierten Fassung mit angemeldetem Offline-Worker, im echten WebView2 (22.12.2026).
// Läuft im Ablauf windows.yml mit pruefen = ja. Installiert die veröffentlichte alte Fassung, meldet dort den Worker an, wie ihr Editor es
// bei langsamem Laden tat, installiert die neue darüber und startet sie mehrmals. Dasselbe mit einem Bau ohne Startskript (Gegenprobe).
//   node wechsel.mjs <Ordner mit alt-, neu- und ohne-setup.exe> <alte Fassung> <neue Fassung> [ja|nur-alt|ocr]
// ocr: liest nur mit der Fassung in alt-setup.exe eine erfundene Seite mit „Genau“ (Frage HS5: hängt der Lesekern im WebView2?).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const [ordner, altNr, neuNr, art = 'ja'] = process.argv.slice(2);
const [altSetup, neuSetup, ohneSetup] = ['alt', 'neu', 'ohne'].map((n) => join(ordner, `${n}-setup.exe`));
const LOKAL = process.env.LOCALAPPDATA;
const EXE = join(LOKAL, 'Familienbüro Pro', 'familienbuero.exe');
const PROFIL = join(LOKAL, 'de.familyprojekt.familienbuero');
const PORT = 9333;
const STARTS = Number(process.env.STARTS || 6);
const RUNDEN = Number(process.env.RUNDEN || 3);
const warte = (ms) => new Promise((g) => setTimeout(g, ms));
let gruen = 0;
let rot = 0;
const soll = (gut, was) => {
  if (gut) gruen++;
  else rot++;
  console.log(`${gut ? '✓' : '✗ ROT'} ${was}`);
};
const installieren = (datei) => {
  execFileSync(datei, ['/S'], { stdio: 'inherit' });
  if (!existsSync(EXE)) throw new Error(`nicht installiert: ${EXE}`);
};

const still = (programm, ...args) => {
  try {
    return execFileSync(programm, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    return `${e.stdout || ''}${e.stderr || e.message}`;
  }
};
// Läuft der Prüfrechner mit Verwalterrechten, übergeht WebView2 die Umgebungsvariable. Die Richtlinie des Rechners gilt dann trotzdem.
const ZUSATZ = `--remote-debugging-port=${PORT} --remote-allow-origins=*`;
for (const name of ['familienbuero.exe', '*'])
  still(
    'reg',
    'add',
    'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments',
    '/v',
    name,
    '/t',
    'REG_SZ',
    '/d',
    ZUSATZ,
    '/f',
  );
const diagnose = () =>
  console.log(
    still(
      'powershell',
      '-NoProfile',
      '-Command',
      "Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'familienbuero|msedgewebview2' } | ForEach-Object { $_.ProcessId.ToString() + ' ' + $_.CommandLine.Substring(0, [Math]::Min(700, $_.CommandLine.Length)) }; Get-NetTCPConnection -State Listen | Where-Object LocalPort -eq 9333",
    ),
  );

async function starten() {
  const kind = spawn(EXE, [], {
    stdio: 'ignore',
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: ZUSATZ },
  });
  let ws;
  let nr = 0;
  const offen = new Map();
  const verbinden = async () => {
    for (let i = 0; i < 120; i++) {
      const s = await fetch(`http://127.0.0.1:${PORT}/json`)
        .then((r) => r.json())
        .then((l) => l.find((z) => z.type === 'page' && z.url.startsWith('https://tauri.localhost')))
        .catch(() => null);
      if (s) {
        ws = new WebSocket(s.webSocketDebuggerUrl);
        await new Promise((g, n) => ((ws.onopen = g), (ws.onerror = () => n(new Error('Verbindung')))));
        ws.onmessage = (m) => {
          const d = JSON.parse(m.data);
          offen.get(d.id)?.(d);
          offen.delete(d.id);
        };
        return;
      }
      await warte(500);
    }
    diagnose();
    throw new Error('Die App hat keine Seite geöffnet');
  };
  await verbinden();
  const rechne = async (ausdruck) => {
    const d = await new Promise((g, n) => {
      const id = ++nr;
      offen.set(id, g);
      ws.send(
        JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: { expression: `(async () => (${ausdruck}))()`, awaitPromise: true, returnByValue: true },
        }),
      );
      setTimeout(() => n(new Error('keine Antwort')), 30000);
    });
    return d.result?.result?.value;
  };
  /** Wartet, bis der Ausdruck wahr ist; ein Seitenwechsel dazwischen stört nicht. */
  const bis = async (ausdruck, sekunden = 60) => {
    for (let i = 0; i < sekunden * 2; i++) {
      if (await rechne(ausdruck).catch(() => false)) return true;
      await warte(500);
    }
    return false;
  };
  return {
    rechne,
    bis,
    async nach(pfad) {
      await rechne(`void setTimeout(() => location.assign('${pfad}'), 20)`);
      await warte(1500);
    },
    async zu() {
      ws.close();
      try {
        execFileSync('taskkill', ['/PID', String(kind.pid)], { stdio: 'ignore' });
      } catch {
        /* dann gleich mit Nachdruck */
      }
      for (let i = 0; i < 20 && kind.exitCode === null; i++) await warte(250);
      try {
        execFileSync('taskkill', ['/F', '/T', '/PID', String(kind.pid)], { stdio: 'ignore' });
      } catch {
        /* schon zu */
      }
      await warte(2500);
    },
  };
}
const LAGE = `({ fassung: document.body.innerText.match(/\\b0\\.\\d+\\.\\d+\\b/)?.[0], gesteuert: /\\/sw\\.js/.test(navigator.serviceWorker.controller?.scriptURL || ''), worker: (await navigator.serviceWorker.getRegistrations()).filter((r) => /\\/sw\\.js/.test((r.active || r.waiting || r.installing)?.scriptURL || '')).length, vorrat: (await caches.keys()).filter((n) => n.startsWith('document-editor')).length, merke: localStorage.getItem('probe-merke'), neuGeladen: Number(sessionStorage.getItem('fb_ohne_worker')) || 0, webview: navigator.userAgent.match(/Edg\\/(\\S+)/)?.[1] })`;
const DA = `/\\b0\\.\\d+\\.\\d+\\b/.test(document.body?.innerText || '')`;

async function alteFassung() {
  rmSync(PROFIL, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  installieren(altSetup);
  let a = await starten();
  await a.bis(DA);
  const angemeldet = await a.rechne(
    `(localStorage.setItem('probe-merke', 'bleibt'), await navigator.serviceWorker.register('/sw.js').then(() => Promise.race([navigator.serviceWorker.ready.then(() => 'aktiv'), new Promise((g) => setTimeout(g, 25000, 'wartet noch'))]), (e) => 'abgelehnt: ' + e.message))`,
  );
  await warte(1500);
  await a.zu();
  a = await starten();
  await a.bis(DA);
  await warte(1000);
  const z = { ...(await a.rechne(LAGE)), angemeldet };
  await a.zu();
  return z;
}
async function neueFassung(setup) {
  installieren(setup);
  const l = [];
  for (let i = 0; i < STARTS; i++) {
    const a = await starten();
    const start = (await a.bis(DA)) && (await warte(700), await a.rechne(LAGE));
    await a.nach('/editor.html?new=docx&locale=de');
    const editor = await a.bis(`!!document.querySelector('iframe[name="frameEditor"]')`, 90);
    await warte(1500);
    const ende = await a.rechne(LAGE);
    await a.nach('/workflow-pdf/index.html');
    const pdf = await a.bis('!!(window.FB_BRUECKE && window.__wfpdf)', 30);
    l.push({ start, editor, ende, pdf });
    await a.zu();
  }
  return l;
}

if (art === 'ocr') {
  rmSync(PROFIL, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  installieren(altSetup);
  const a = await starten();
  await a.bis(DA);
  await a.nach('/workflow-pdf/index.html');
  soll(
    await a.bis('!!(window.__wfpdf && window.WFPSeitePutzen && window.WFPPaddleLeser)', 60),
    'PDF-Teil mit Lesekern geladen',
  );
  // Derselbe Weg wie der Knopf „OCR“ im Schreibprogramm (lib/pdf-import/ocr.ts): putzen, dann PaddleOCR. Zweimal: kalt und warm.
  for (const lauf of ['kalt', 'warm']) {
    await a.rechne(`(window.__ocr = null, void (async () => {
      const c = document.createElement('canvas'); c.width = 1240; c.height = 1754;
      const x = c.getContext('2d'); x.fillStyle = '#f6f3ec'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#1a1a1a'; x.font = '44px sans-serif';
      ['Stadtwerke Musterstadt', 'Musterweg 1, 12345 Musterstadt', 'Ihr Abschlag: 64,00 Euro'].forEach((t, i) => x.fillText(t, 130, 220 + i * 80));
      const ab = performance.now();
      const r = await WFPSeitePutzen.putzenImHintergrund(c), putzen = Math.round(performance.now() - ab);
      const { data } = await WFPPaddleLeser.lesen(r.leinwand, { frist: 150000 });
      window.__ocr = { text: data.text, putzen, ms: Math.round(performance.now() - ab) };
    })().catch((e) => (window.__ocr = { fehler: String(e) })), true)`);
    await a.bis('!!window.__ocr', 170);
    const e = (await a.rechne('window.__ocr')) || { fehler: 'keine Antwort in 170 s' };
    console.log(`  ${lauf}: ${JSON.stringify(e)}`);
    soll(/Stadtwerke/.test(e.text) && /64,00/.test(e.text), `„Genau“ liest die Seite (${lauf}, ${e.ms} ms)`);
  }
  console.log(
    `  ${JSON.stringify(await a.rechne(`({ fassung: '${altNr}', webview: navigator.userAgent.match(/Edg\\/(\\S+)/)?.[1], isoliert: self.crossOriginIsolated, sab: typeof SharedArrayBuffer, mehrfaden: WFPPaddleLeser.mehrfaden(), kerne: navigator.hardwareConcurrency })`))}`,
  );
  await a.zu();
  console.log(`\n${gruen} grün, ${rot} rot`);
  process.exit(rot ? 1 : 0);
}
if (art === 'nur-alt') {
  const z = await alteFassung();
  console.log(JSON.stringify(z));
  soll(
    z.fassung === altNr && z.gesteuert,
    `${altNr} läuft im WebView2 ${z.webview} mit Offline-Worker (${z.angemeldet})`,
  );
  console.log(`\n${gruen} grün, ${rot} rot`);
  process.exit(rot ? 1 : 0);
}
for (const [name, setup, mit] of [
  ['mit Startskript', neuSetup, true],
  ['Gegenprobe ohne Startskript', ohneSetup, false],
]) {
  let bedient = 0;
  let gestoert = 0;
  let spaeter = 0;
  for (let r = 0; r < RUNDEN; r++) {
    const vorher = await alteFassung();
    console.log(`  ${name}, Runde ${r + 1}, vorher: ${JSON.stringify(vorher)}`);
    soll(vorher.fassung === altNr && vorher.gesteuert, `${name}, Runde ${r + 1}: ${altNr} läuft mit Offline-Worker`);
    const l = await neueFassung(setup);
    l.forEach((s, i) => {
      console.log(`  Start ${i + 1}: ${JSON.stringify(s)}`);
      const alt = !s.start || s.start.fassung !== neuNr || s.start.gesteuert || s.ende?.gesteuert;
      if (alt) bedient++;
      if (alt || !s.editor || !s.pdf || s.ende?.worker || s.ende?.vorrat || s.ende?.merke !== 'bleibt') gestoert++;
      if (i > 0 && s.ende?.neuGeladen) spaeter++;
    });
  }
  const n = RUNDEN * STARTS;
  if (mit) {
    soll(
      gestoert === 0,
      `${name}: ${neuNr} ohne Worker und Vorrat, Editor und PDF-Teil da, Daten bleiben (${gestoert} von ${n} gestört)`,
    );
    soll(spaeter === 0, `${name}: neu geladen wird nur beim ersten Start (${spaeter})`);
  } else soll(bedient > 0, `${name}: der alte Worker bedient noch Starts (${bedient} von ${n}, gestört ${gestoert})`);
}
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
