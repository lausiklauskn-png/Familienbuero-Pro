// Familienbüro Pro: In den Hüllen (Windows über Tauri, Android über Capacitor) liegt alles im Paket. Ein Offline-Worker darf dort nicht
// arbeiten: er lieferte nach einem Update alte Dateien aus, und beim Start fehlten Dateien, die nicht in seinem Vorrat liegen (Fund in
// BookLedgerPro, 22.12.2026: 6 von 17 Starts ohne Hülle). Der gebaute Stand läuft unter den echten Adressen der Hüllen; ausgeliefert
// wird aus `dist` über eine Weiche. Gegenprobe: im Browser ohne Hülle meldet sich der Worker weiter an.
// Aufruf: pnpm run build && node bin/einfacher-server.mjs dist && node test/probe/huelle-worker-probe.mjs
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:https';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const WURZEL = resolve(process.env.ORDNER || 'dist');
const STARTS = Number(process.env.STARTS || 6);
let gruen = 0;
let rot = 0;
const soll = (ok, name) => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}`);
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
const tmp = mkdtempSync(join(tmpdir(), 'huelle-'));
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-days',
    '2',
    '-subj',
    '/CN=localhost',
    '-keyout',
    join(tmp, 'k'),
    '-out',
    join(tmp, 'c'),
  ],
  { stdio: 'ignore' },
);
/** Ausgeliefert wie im Paket; `alt` ersetzt einzelne Dateien (die Fassung davor). */
const alt = new Map();
const server = createServer({ key: readFileSync(join(tmp, 'k')), cert: readFileSync(join(tmp, 'c')) }, (q, a) => {
  let pfad = decodeURIComponent(new URL(q.url, 'https://x').pathname);
  if (pfad === '/langsam.png') return setTimeout(() => a.writeHead(204).end(), 1500);
  if (pfad.endsWith('/')) pfad += 'index.html';
  // Tauri sucht eine Datei ohne Endung auch als „….html“ (tauri::manager::webview); die Web-App bekommt das vom Server, Capacitor nicht.
  if (!/^localhost(?::|$)/.test(q.headers.host || '') && !existsSync(join(WURZEL, pfad))) pfad += '.html';
  const datei = join(WURZEL, pfad);
  if (alt.has(pfad)) return a.writeHead(200, { 'Content-Type': TYP[extname(pfad)] }).end(alt.get(pfad));
  if (!datei.startsWith(WURZEL) || !existsSync(datei) || !statSync(datei).isFile()) return a.writeHead(404).end();
  a.writeHead(200, { 'Content-Type': TYP[extname(datei)] || 'application/octet-stream' }).end(readFileSync(datei));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const port = server.address().port;

const HUELLEN = {
  'Windows (Tauri)': {
    adresse: 'https://tauri.localhost',
    marke: () => (window.__TAURI_INTERNALS__ = { invoke: async () => null }),
  },
  'Android (Capacitor)': {
    adresse: 'https://localhost',
    marke: () => (window.Capacitor = { isNativePlatform: () => true, Plugins: {} }),
  },
};
const browserMit = async (ordner, marke) => {
  const c = await chromium.launchPersistentContext(join(tmp, ordner), {
    ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}),
    ignoreHTTPSErrors: true,
    locale: 'de-DE',
    args: [`--host-resolver-rules=MAP * 127.0.0.1:${port}`, '--ignore-certificate-errors', '--no-proxy-server'],
  });
  if (marke) await c.addInitScript(marke);
  // Der Editor horcht erst auf „load“, wenn sein Programm da ist. Auf einem schnellen Rechner ist „load“ dann vorbei, und nichts meldet
  // sich an; ein langsamer Teil der Seite kehrt das um. Darum hier immer der langsame Fall.
  await c.addInitScript(() => {
    if (top === window)
      new MutationObserver((_, o) => {
        if (!document.body) return;
        o.disconnect();
        const bild = document.createElement('img');
        bild.src = '/langsam.png';
        bild.hidden = true;
        document.body.append(bild);
      }).observe(document, { childList: true, subtree: true });
  });
  return c;
};
const zustand = (p) =>
  p.evaluate(async () => {
    const l = await navigator.serviceWorker.getRegistrations();
    return {
      worker: l.map((r) => (r.active || r.waiting || r.installing)?.scriptURL || '').filter((u) => /\/sw\.js/.test(u))
        .length,
      gesteuert: /\/sw\.js/.test(navigator.serviceWorker.controller?.scriptURL || ''),
      vorrat: (await caches.keys()).filter((n) => n.startsWith('document-editor')).length,
    };
  });
const editorAuf = async (c, adresse) => {
  const p = await c.newPage();
  await p.goto(`${adresse}/editor.html?new=docx&locale=de`);
  await p.waitForFunction(() => document.querySelector('iframe[name="frameEditor"]'), null, { timeout: 60000 });
  await p.waitForTimeout(2500);
  return p;
};
try {
  for (const [name, h] of Object.entries(HUELLEN)) {
    const ordner = name.slice(0, 7);
    let mit = 0,
      vorrat = 0,
      fehlt = 0;
    for (let i = 0; i < STARTS; i++) {
      // Jeder Start ist ein eigener Browser auf demselben Profil, ohne Wartezeit dazwischen.
      const c = await browserMit(ordner, h.marke);
      const p = await editorAuf(c, h.adresse);
      const z = await zustand(p);
      if (z.worker || z.gesteuert) mit++;
      if (z.vorrat) vorrat++;
      await p.goto(`${h.adresse}/workflow-pdf/index.html`);
      const da = await p
        .waitForFunction(() => window.FB_BRUECKE && window.__wfpdf && document.querySelector('#fb-zurueck'), null, {
          timeout: 20000,
        })
        .then(
          () => true,
          () => false,
        );
      if (!da) fehlt++;
      await c.close();
    }
    soll(mit === 0, `${name}: kein Offline-Worker (${mit} von ${STARTS} Starts mit)`);
    soll(vorrat === 0, `${name}: kein Vorrat angelegt (${vorrat} von ${STARTS})`);
    soll(fehlt === 0, `${name}: eigene Teile des PDF-Programms bei jedem Start da (${fehlt} fehlten)`);
  }
  // Update von einer Fassung, die den Worker noch angemeldet hatte: er und sein Vorrat verschwinden, auf der Startseite wie im Editor.
  const tauri = HUELLEN['Windows (Tauri)'];
  for (const seite of ['index.html', 'editor.html?new=docx&locale=de']) {
    const ordner = `alt-${seite.slice(0, 5)}`;
    const neu = readFileSync(join(WURZEL, 'sw.js'), 'utf8');
    alt.set(
      '/sw.js',
      neu
        .replace('if (IN_DER_HUELLE) return void', 'if (false) return void')
        .replaceAll('if (IN_DER_HUELLE)', 'if (false)'),
    );
    let c = await browserMit(ordner, null);
    let q = await c.newPage();
    await q.goto(`${tauri.adresse}/was-kann.html`);
    await q.evaluate(async () => {
      await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
    });
    const vorher = await zustand(q);
    await c.close();
    alt.clear();
    c = await browserMit(ordner, tauri.marke);
    q = await c.newPage();
    await q.goto(`${tauri.adresse}/${seite}`);
    await q.waitForTimeout(5000);
    const erste = await zustand(q);
    // Auf dieser einen Seite kann der alte Worker noch einmal in seinen Vorrat schreiben; der nächste Seitenwechsel räumt ihn ab.
    await q.goto(`${tauri.adresse}/index.html`);
    await q.waitForTimeout(3000);
    const nachher = await zustand(q);
    await c.close();
    soll(
      vorher.worker === 1 &&
        vorher.vorrat > 0 &&
        erste.worker === 0 &&
        nachher.worker === 0 &&
        !nachher.gesteuert &&
        nachher.vorrat === 0,
      `Update, ${seite.split('?')[0]}: alter Worker und Vorrat sind nach einem Seitenwechsel weg (vorher ${vorher.worker}/${vorher.vorrat}, nachher ${nachher.worker}/${nachher.vorrat})`,
    );
  }
  const web = await browserMit('web');
  const p = await editorAuf(web, 'https://familie.example');
  await p.waitForTimeout(3000);
  soll((await zustand(p)).worker > 0, 'Gegenprobe Browser ohne Hülle: der Offline-Worker meldet sich weiter an');
  await web.close();
} finally {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
