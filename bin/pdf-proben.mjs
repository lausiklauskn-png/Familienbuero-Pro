#!/usr/bin/env node
// Familienbüro Pro: die Browser-Proben des PDF-Teils am gebauten Stand, für die CI (Datenschutz, 22.12.2026) und von Hand.
// Liefert `dist` selbst aus (freier Port) und lässt die Proben laufen. Grün ist nur eine Probe, die mit Code 0 endet UND am
// Ende „N grün, 0 rot“ mit N > 0 meldet: ein Rot nur im Text oder eine Probe, die nichts prüft, fällt so auch auf.
//   pnpm run build && node bin/einfacher-server.mjs dist && node bin/pdf-proben.mjs [Name …] [--ordner dist] [--zugleich 2]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

export const PROBEN = [
  'pdf-rein',
  'wfpdf-datenverlust',
  'wpp-dokument',
  'wfpdf',
  'wfpdf-suche',
  'wfpdf-bedeutung',
  'wfpdf-ausfuellbar',
  'ki-maske',
  'recht',
];
const TYP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/** Urteil über eine Probe aus Fehlercode und Ausgabe. */
export function urteil(code, ausgabe) {
  const m = [...ausgabe.matchAll(/(\d+) grün, (\d+) rot/g)].at(-1);
  if (!m) return { ok: false, satz: `keine Schlusszeile (Code ${code})` };
  return { ok: code === 0 && Number(m[1]) > 0 && Number(m[2]) === 0, satz: `${m[0]} (Code ${code})` };
}

function ausliefern(ordner) {
  const wurzel = resolve(ordner);
  const server = createServer((anfrage, antwort) => {
    const pfad = join(wurzel, decodeURIComponent(new URL(anfrage.url, 'http://x').pathname));
    if (!pfad.startsWith(wurzel + sep) || !existsSync(pfad) || !statSync(pfad).isFile())
      return antwort.writeHead(404).end();
    antwort.writeHead(200, { 'Content-Type': TYP[extname(pfad)] || 'application/octet-stream' });
    createReadStream(pfad).pipe(antwort);
  });
  return new Promise((gut) => server.listen(0, '127.0.0.1', () => gut(server)));
}

function laufen(name, url) {
  const eigener = chromium.executablePath();
  const env = { ...process.env, PROBE_URL: url };
  if (!env.CHROMIUM && existsSync(eigener)) env.CHROMIUM = eigener;
  return new Promise((gut) => {
    const start = Date.now();
    const kind = spawn(process.execPath, [`test/probe/${name}-probe.mjs`], { env });
    let aus = '';
    kind.stdout.on('data', (d) => (aus += d));
    kind.stderr.on('data', (d) => (aus += d));
    const grenze = setTimeout(() => kind.kill('SIGKILL'), 8 * 60_000);
    kind.on('close', (code) => {
      clearTimeout(grenze);
      gut({ name, ...urteil(code, aus), aus, sekunden: Math.round((Date.now() - start) / 1000) });
    });
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = process.argv.slice(2);
  const wert = (n, sonst) => (arg.includes(n) ? arg.splice(arg.indexOf(n), 2)[1] : sonst);
  const ordner = wert('--ordner', 'dist');
  const zugleich = Number(wert('--zugleich', '2'));
  if (!existsSync(join(ordner, 'workflow-pdf/index.html'))) {
    console.error(`${ordner}/workflow-pdf/index.html fehlt: erst bauen.`);
    process.exit(1);
  }
  const server = await ausliefern(ordner);
  const url = `http://127.0.0.1:${server.address().port}/workflow-pdf/index.html`;
  const offen = arg.length ? arg : [...PROBEN];
  let rot = 0;
  const reihe = async () => {
    for (let name = offen.shift(); name; name = offen.shift()) {
      const e = await laufen(name, url);
      if (!e.ok) rot++;
      console.log(`\n=== ${e.ok ? '✓' : '✗ ROT'} ${name}: ${e.satz}, ${e.sekunden} s ===\n${e.aus.trim()}`);
    }
  };
  await Promise.all(Array.from({ length: zugleich }, reihe));
  server.close();
  console.log(`\nPDF-Proben: ${rot ? `${rot} rot` : 'alle grün'}`);
  process.exit(rot ? 1 : 0);
}
