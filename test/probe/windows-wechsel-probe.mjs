// Familienbüro Pro für Windows: Wechsel von einer installierten Fassung, deren Offline-Worker noch angemeldet ist (22.12.2026). Zwei gebaute
// Stände unter https://tauri.localhost; der neue einmal mit dem Startskript windows/ohne-worker.js und einmal ohne (Gegenprobe).
// Das echte WebView2 misst windows/pruefung/wechsel.mjs im Ablauf windows.yml.
// Aufruf: ALT=<dist von 0.1.14> [NEU=dist] [PROFILE=3] [STARTS=5] node test/probe/windows-wechsel-probe.mjs
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:https';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ALT = resolve(process.env.ALT || '');
const NEU = resolve(process.env.NEU || 'dist');
const PROFILE = Number(process.env.PROFILE || 3);
const STARTS = Number(process.env.STARTS || 5);
if (!process.env.ALT || !existsSync(join(ALT, 'sw.js'))) throw new Error('ALT=<gebauter alter Stand> fehlt');
const skript = readFileSync(resolve('windows/ohne-worker.js'), 'utf8');
const fassung = (ordner) =>
  readFileSync(join(ordner, 'index.html'), 'utf8').match(/id="fassung"[^>]*>[^<]*?(\d+\.\d+\.\d+)/)?.[1] ||
  readFileSync(join(ordner, 'index.html'), 'utf8').match(/\b0\.\d+\.\d+\b/)?.[0];
let gruen = 0;
let rot = 0;
const soll = (gut, was) => {
  if (gut) gruen++;
  else rot++;
  console.log(`${gut ? '✓' : '✗ ROT'} ${was}`);
};
const TYP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const tmp = mkdtempSync(join(tmpdir(), 'wechsel-'));
execFileSync(
  'openssl',
  `req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=tauri.localhost -keyout ${join(tmp, 'k')} -out ${join(tmp, 'c')}`.split(
    ' ',
  ),
  { stdio: 'ignore' },
);
let wurzel = ALT;
let ohneBruecke = false;
const server = createServer({ key: readFileSync(join(tmp, 'k')), cert: readFileSync(join(tmp, 'c')) }, (q, a) => {
  let pfad = decodeURIComponent(new URL(q.url, 'https://x').pathname);
  if (pfad.endsWith('/')) pfad += 'index.html';
  if (!existsSync(join(wurzel, pfad))) pfad += '.html';
  const datei = join(wurzel, pfad);
  if (ohneBruecke && pfad.includes('fb-wfpdf-bruecke')) return a.writeHead(404).end();
  if (!datei.startsWith(wurzel) || !existsSync(datei) || !statSync(datei).isFile()) return a.writeHead(404).end();
  a.writeHead(200, { 'Content-Type': TYP[extname(datei)] || 'application/octet-stream' }).end(readFileSync(datei));
});
await new Promise((g) => server.listen(0, '127.0.0.1', g));
const port = server.address().port;
const U = 'https://tauri.localhost';

const browser = async (profil, mitSkript) => {
  const c = await chromium.launchPersistentContext(join(tmp, profil), {
    ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}),
    ignoreHTTPSErrors: true,
    locale: 'de-DE',
    args: [`--host-resolver-rules=MAP * 127.0.0.1:${port}`, '--ignore-certificate-errors', '--no-proxy-server'],
  });
  await c.addInitScript(() => (window.__TAURI_INTERNALS__ = { invoke: async () => null }));
  if (mitSkript) await c.addInitScript(skript);
  return c;
};
const lage = (p) =>
  p.evaluate(async () => ({
    fassung: document.body.innerText.match(/\b0\.\d+\.\d+\b/)?.[0],
    gesteuert: /\/sw\.js/.test(navigator.serviceWorker.controller?.scriptURL || ''),
    worker: (await navigator.serviceWorker.getRegistrations()).filter((r) =>
      /\/sw\.js/.test((r.active || r.waiting || r.installing)?.scriptURL || ''),
    ).length,
    vorrat: (await caches.keys()).filter((n) => n.startsWith('document-editor')).length,
    fremd: (await caches.keys()).includes('transformers-cache'),
    merke: localStorage.getItem('probe-merke'),
    neuGeladen: Number(sessionStorage.getItem('fb_ohne_worker')) || 0,
  }));

/** Die alte Fassung mit angemeldetem Worker, so wie ihr Editor ihn anmeldete, wenn die Seite langsam lud. */
async function alteFassung(profil) {
  wurzel = ALT;
  const c = await browser(profil, false);
  const p = await c.newPage();
  await p.goto(`${U}/index.html`);
  await p.evaluate(async () => {
    localStorage.setItem('probe-merke', 'bleibt');
    await (await caches.open('transformers-cache')).put('/modell', new Response('Modell'));
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  });
  await p.waitForTimeout(500);
  await p.goto(`${U}/index.html`);
  await p.goto(`${U}/editor.html?new=docx&locale=de`);
  await p.waitForFunction(() => document.querySelector('iframe[name="frameEditor"]'), null, { timeout: 60000 });
  await p.waitForTimeout(2000);
  await p.goto(`${U}/index.html`);
  const z = await lage(p);
  await c.close();
  return z;
}
async function neueFassung(profil, mitSkript) {
  wurzel = NEU;
  const starts = [];
  for (let i = 0; i < STARTS; i++) {
    const c = await browser(profil, mitSkript);
    const p = await c.newPage();
    await p.goto(`${U}/index.html`).catch(() => {});
    await p.waitForFunction(() => /\b0\.\d+\.\d+\b/.test(document.body?.innerText || ''), null, { timeout: 20000 });
    await p.waitForTimeout(400);
    const start = await lage(p);
    await p.goto(`${U}/editor.html?new=docx&locale=de`).catch(() => {});
    const editor = await p
      .waitForFunction(() => document.querySelector('iframe[name="frameEditor"]'), null, { timeout: 60000 })
      .then(
        () => true,
        () => false,
      );
    await p.waitForTimeout(1500);
    const geladen = await p.evaluate(() => performance.getEntriesByType('navigation')[0].workerStart > 0);
    // Vor dem PDF-Teil messen: dessen Brücke zeigt nur die eigenen Vorräte.
    const ende = await lage(p);
    await p.goto(`${U}/workflow-pdf/index.html`);
    const pdf = await p
      .waitForFunction(() => window.FB_BRUECKE && window.__wfpdf, null, { timeout: 20000 })
      .then(
        () => true,
        () => false,
      );
    const meldung = await p.evaluate(() => !!document.querySelector('[data-ohne-huelle]'));
    starts.push({ start, editor, geladen, pdf, ende, meldung });
    await c.close();
  }
  return starts;
}

try {
  const [altNr, neuNr] = [fassung(ALT), fassung(NEU)];
  console.log(`Wechsel ${altNr} → ${neuNr}, ${PROFILE} Profile mit je ${STARTS} Starts`);
  soll(altNr !== neuNr, 'zwei verschiedene Fassungen');
  for (const mit of [true, false]) {
    let falsch = 0;
    let erster = 0;
    let gestoert = 0;
    let neuGeladen = 0;
    const n = PROFILE * STARTS;
    for (let k = 0; k < PROFILE; k++) {
      const profil = `${mit ? 'mit' : 'ohne'}-${k}`;
      const vorher = await alteFassung(profil);
      if (k === 0)
        soll(
          vorher.gesteuert && vorher.vorrat > 0 && vorher.fassung === altNr,
          `${mit ? 'mit' : 'ohne'} Skript: Ausgangslage ${altNr} mit Worker und Vorrat (${vorher.vorrat})`,
        );
      const starts = await neueFassung(profil, mit);
      starts.forEach((s, i) => {
        const alt = s.start.fassung !== neuNr || s.start.gesteuert || s.geladen;
        if (alt) falsch++;
        if (alt && i === 0) erster++;
        if (s.start.worker || s.ende.worker || s.ende.vorrat || !s.editor || !s.pdf || s.meldung) gestoert++;
        if (i > 0 && s.ende.neuGeladen) neuGeladen++;
        if (mit && (s.ende.merke !== 'bleibt' || !s.ende.fremd)) gestoert++;
        if (mit && i === 0 && s.ende.neuGeladen !== 1) gestoert++;
      });
      if (process.env.ZEIG) console.log(JSON.stringify(starts));
    }
    if (mit) {
      soll(
        falsch === 0,
        `mit Skript: jeder Start zeigt ${neuNr} ohne Umweg über einen Worker (${falsch} von ${n} falsch)`,
      );
      soll(
        gestoert === 0,
        `mit Skript: kein Worker, kein Vorrat, Editor und PDF-Teil da, Daten bleiben (${gestoert} von ${n})`,
      );
      soll(neuGeladen === 0, `mit Skript: neu geladen wird nur beim ersten Start (${neuGeladen})`);
    } else
      soll(
        erster > 0,
        `Gegenprobe ohne Skript: den ersten Start bedient noch der alte Worker (${erster} von ${PROFILE}; insgesamt ${falsch} von ${n})`,
      );
  }
  // Fehlt die Brücke, läuft der PDF-Teil nicht in einer fremden Datenbank weiter.
  ohneBruecke = true;
  const c = await browser('bruecke', true);
  const p = await c.newPage();
  await p.goto(`${U}/workflow-pdf/index.html`);
  await p.waitForTimeout(1000);
  soll(
    await p.evaluate(() => !!document.querySelector('[data-ohne-huelle]') && document.body.inert),
    'PDF-Teil ohne Brücke: Meldung, keine Eingaben',
  );
  if (process.env.FOTOS) await p.screenshot({ path: join(process.env.FOTOS, 'pdf-ohne-bruecke.png') });
  ohneBruecke = false;
  await p.click('[data-ohne-huelle] button');
  await p.waitForFunction(() => window.FB_BRUECKE && window.__wfpdf, null, { timeout: 20000 });
  soll(await p.evaluate(() => !document.querySelector('[data-ohne-huelle]')), '„Neu laden“ hilft, sobald sie da ist');
  await c.close();
} finally {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
