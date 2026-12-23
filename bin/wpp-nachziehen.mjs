#!/usr/bin/env node
// Familienbüro Pro: Bedien-Bausteine der Dokumentansicht aus Workflow PDF Pro, byte-gleich nach familienbuero/wpp/
// (Freigabe Klaus 22.12.2026, Liste dort: docs/UEBERNAHME-ANDERE-APPS.md). Der eingebettete Klon Workflow PDF trägt
// denselben Kern wie Workflow PDF Pro; die Bausteine laufen darum unverändert davor:
//   Schutz vor Datenverlust (native-ocr.js: Schreiben je Angabe, Dateifolge je Dokument, Tipp-Brücke), Dokumentkopf und
//   schwebende Werkzeugleiste (native-dokument.*), Markieren (pro-markieren.*), Seiten ziehen und Zusammenführen,
//   Einstellungen als eine Liste mit Zustand (native-einstellungen.*, dazu pro-bedienung.* für ⓘ und Kästen),
//   PDFs ohne Reste schreiben (pro-pdf-rein.js um PDFDocument.save, native-pdf-rein.js: Anschluss und schon abgelegte Dateien).
// Der Bau legt sie nach dist/workflow-pdf/native/ (dort sucht native-dokument.js seine Schrift). Farben und Anschluss
// gehören dem Familienbüro: familienbuero/wfpdf/. Nur in Workflow-PDF-Pro ändern, dann hier nachziehen – NIE von Hand.
//   node bin/wpp-nachziehen.mjs [--quelle ../lausiklauskn-png/workflow-pdf-pro]   danach: node bin/wfpdf-nachziehen.mjs
//   … --stand <Commit> --nur pro-pdf-rein.js,native-pdf-rein.js   nur diese Dateien von einem freigegebenen Zwischenstand; der Pin
//     nennt ihn unter „einzeln“. Der nächste volle Nachzug von main räumt das wieder ab.
//   node bin/wpp-nachziehen.mjs --pruefen
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ZIEL = 'familienbuero/wpp';
export const PINS = 'familienbuero/wpp.herkunft.json';
/**
 * Kommen mit Workflow PDF Pro 1.0.33 dazu: der Textkern (auch für die Schriften gelesener Scans im Schreibprogramm,
 * lib/pdf-import/textkern.ts), „Text ändern“ und das Geradeziehen im Seitenraster. Solange der Pin älter ist, fehlen sie ohne
 * Fehler; der erste volle Nachzug von 1.0.33 nimmt sie auf, danach gelten sie wie jede andere Datei.
 */
export const AB_1033 = [
  'pro-text-aendern.css',
  'textkern/text-kern.js',
  'textkern/text-bild.js',
  'textkern/text-aendern.js',
  'textkern/text-umgebung.js',
  'pro-text-aendern.js',
  'native-scan-gerade.js',
  'native-seiten-gerade.js',
  'textkern/HERKUNFT.json',
  'textkern/SCHNITTSTELLE.md',
  ...['LiberationSans', 'LiberationSerif', 'LiberationMono', 'Carlito'].flatMap((f) =>
    ['Regular', 'Bold', 'Italic', 'BoldItalic'].map((s) => `textkern/schriften/${f}-${s}.ttf`),
  ),
  'textkern/schriften/OFL-Liberation.txt',
  'textkern/schriften/OFL-Carlito.txt',
];
const gepinnt = JSON.parse(readFileSync(join(WURZEL, PINS), 'utf8')).dateien;
const jetzt = (namen) => namen.filter((n) => !AB_1033.includes(n) || gepinnt[n]);
/** Reihenfolge wie in tools/native/prepare-web.mjs von Workflow PDF Pro. */
const ALLE_STILE = [
  'pro-bedienung.css',
  'pro-markieren.css',
  'pro-zusammen.css',
  'pro-text-aendern.css',
  'native-dokument.css',
  'native-einstellungen.css',
];
const ALLE_SKRIPTE = [
  'native-texte.js',
  'pro-bedienung.js',
  'native-ocr.js',
  'pro-markieren.js',
  'pro-ziehen.js',
  'pro-zusammen.js',
  'pro-pdf-rein.js',
  'native-pdf-rein.js',
  'textkern/text-kern.js',
  'textkern/text-bild.js',
  'textkern/text-aendern.js',
  'textkern/text-umgebung.js',
  'pro-text-aendern.js',
  'native-dokument.js',
  'native-scan-gerade.js',
  'native-seiten-gerade.js',
  'native-einstellungen.js',
];
const BEIGABEN = ['schriften/NotoSansArabic-Regular.ttf', 'schriften/OFL-NotoSansArabic.txt'];
const ALLE = [...new Set([...ALLE_STILE, ...ALLE_SKRIPTE, ...BEIGABEN, ...AB_1033])];
export const STILE = jetzt(ALLE_STILE);
export const SKRIPTE = jetzt(ALLE_SKRIPTE);
export const DATEIEN = jetzt(ALLE);

const sha = (b) => createHash('sha256').update(b).digest('hex');
const pinsLesen = (wurzel) => JSON.parse(readFileSync(join(wurzel, PINS), 'utf8'));

/** Adresse im Klon; die Prüfsumme in der Adresse umgeht alte Vorräte nach einem Nachzug. */
export function adresse(name, wurzel = WURZEL) {
  const h = pinsLesen(wurzel).dateien[name];
  if (!h) throw new Error('kein Pin für ' + name);
  return `native/${name}?v=${h.slice(0, 10)}`;
}

function alleDateien(ordner, basis = ordner) {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? alleDateien(join(ordner, e.name), basis) : [relative(basis, join(ordner, e.name))],
  );
}

/** Vergleicht den Ordner mit den Pins; leer = in Ordnung. */
export function pruefen(wurzel = WURZEL) {
  const { dateien } = pinsLesen(wurzel);
  const ziel = join(wurzel, ZIEL);
  const da = new Set(alleDateien(ziel).map((p) => p.split('\\').join('/')));
  const fehler = [];
  for (const name of DATEIEN) if (!dateien[name]) fehler.push('ohne Pin: ' + name);
  for (const [name, soll] of Object.entries(dateien)) {
    if (!da.has(name)) fehler.push('fehlt: ' + name);
    else if (sha(readFileSync(join(ziel, name))) !== soll) fehler.push('verändert: ' + name);
    da.delete(name);
  }
  for (const name of da) fehler.push('zusätzlich: ' + name);
  return fehler;
}

function nachziehen(quelle) {
  const git = (...a) => execFileSync('git', a, { cwd: quelle, encoding: 'utf8' }).trim();
  if (!existsSync(join(quelle, 'native/native-dokument.js'))) throw new Error('kein Workflow-PDF-Pro-Klon: ' + quelle);
  if (git('status', '--porcelain', '--untracked-files=no')) throw new Error('Quelle hat nicht eingecheckte Änderungen');
  // Ein Teil von 1.0.33 allein wäre halb: entweder alle neuen Dateien oder keine.
  const neu = AB_1033.filter((n) => existsSync(join(quelle, 'native', n)));
  if (neu.length && neu.length !== AB_1033.length)
    throw new Error('in der Quelle fehlen: ' + AB_1033.filter((n) => !neu.includes(n)).join(', '));
  const inhalt = new Map(
    ALLE.filter((n) => !AB_1033.includes(n) || neu.length).map((n) => [n, readFileSync(join(quelle, 'native', n))]),
  );
  const ziel = join(WURZEL, ZIEL);
  rmSync(ziel, { recursive: true, force: true });
  const dateien = {};
  for (const [name, bytes] of inhalt) {
    mkdirSync(dirname(join(ziel, name)), { recursive: true });
    writeFileSync(join(ziel, name), bytes);
    dateien[name] = sha(bytes);
  }
  const pins = {
    hinweis: 'Byte-gleich aus Workflow PDF Pro (native/). Nie von Hand ändern, nur bin/wpp-nachziehen.mjs.',
    repo: 'lausiklauskn-png/Workflow-PDF-Pro',
    commit: git('rev-parse', 'HEAD'),
    fassung: JSON.parse(readFileSync(join(quelle, 'package.json'), 'utf8')).version,
    ordner: ZIEL,
    dateien,
  };
  writeFileSync(join(WURZEL, PINS), JSON.stringify(pins, null, 2) + '\n');
  return pins;
}

function einzelnNachziehen(quelle, stand, namen) {
  const fremd = namen.filter((n) => !DATEIEN.includes(n));
  if (!/^[0-9a-f]{40}$/.test(stand) || !namen.length || fremd.length)
    throw new Error(`--stand braucht den vollen Commit, --nur bekannte Dateien (${fremd.join(', ')})`);
  const pins = pinsLesen(WURZEL);
  pins.einzeln = { ...pins.einzeln };
  for (const name of namen) {
    const bytes = execFileSync('git', ['show', `${stand}:native/${name}`], { cwd: quelle, maxBuffer: 1 << 26 });
    writeFileSync(join(WURZEL, ZIEL, name), bytes);
    pins.dateien[name] = sha(bytes);
    pins.einzeln[name] = stand;
  }
  writeFileSync(join(WURZEL, PINS), JSON.stringify(pins, null, 2) + '\n');
  return pins;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--pruefen')) {
    const fehler = pruefen();
    if (fehler.length) {
      console.error('Bausteine aus Workflow PDF Pro weichen von den Pins ab:\n  ' + fehler.join('\n  '));
      process.exit(1);
    }
    console.log('Bausteine aus Workflow PDF Pro: stimmen mit den Pins überein.');
  } else {
    const i = process.argv.indexOf('--quelle');
    const quelle = resolve(WURZEL, i > 0 ? process.argv[i + 1] : '../lausiklauskn-png/workflow-pdf-pro');
    const wert = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] || '' : null);
    if (wert('--nur') !== null) {
      const p = einzelnNachziehen(quelle, wert('--stand') || '', wert('--nur').split(',').filter(Boolean));
      for (const [n, c] of Object.entries(p.einzeln)) console.log(`${n} @ ${c.slice(0, 7)} · ${p.dateien[n]}`);
      console.log('Jetzt: node bin/wfpdf-nachziehen.mjs (setzt die Adressen in index.html neu).');
      process.exit(0);
    }
    const p = nachziehen(quelle);
    console.log(
      `Workflow PDF Pro ${p.fassung} @ ${p.commit.slice(0, 7)}: ${Object.keys(p.dateien).length} Dateien → ${ZIEL}/`,
    );
    console.log('Jetzt: node bin/wfpdf-nachziehen.mjs (setzt die Adressen in index.html neu).');
  }
}
