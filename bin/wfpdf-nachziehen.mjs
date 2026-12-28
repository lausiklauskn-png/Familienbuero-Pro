#!/usr/bin/env node
// Familienbüro Pro: die App Workflow PDF byte-gleich als eigener Teil nach familienbuero/workflow-pdf/
// (Klaus 17.11.2026: „Als eigener Teil daneben“). Workflow PDF bleibt ein getrenntes Programm mit eigener
// Lizenz (LICENSE im Ordner); es ist nicht mit dem Büro-Kern verwoben. Vorbild: tools/wfpdf-app-nachziehen.mjs
// und tools/wfpdf-app-patch.mjs der Familienakte. Nur index.html und (Punkt 6) impressum.html weichen kontrolliert ab:
//   1. Brücke (familienbuero/wfpdf/fb-wfpdf-bruecke.js) als ERSTES Skript: eigene Bibliothek, kein Worker.
//   2. Farben (fb-wfpdf-thema.css) als letztes Stylesheet.
//   3. Keine eigene Service-Worker-Anmeldung.  4. Kein Mycel-Knoten (sbkim-init.js).
//   5. Dokumentansicht aus Workflow PDF Pro (familienbuero/wpp/, gepinnt über bin/wpp-nachziehen.mjs): Stile vor den
//      Farben, Skripte vor app.js; dazu der Anschluss fb-wpp-anschluss.js vor dem Lesekern-Anschluss des Klons.
//   6. impressum.html: Datenschutz passend zur Maske, ohne den ausgeschalteten Weg „Mit KI erkennen“.
// Pins (SHA-256 je Datei, Commit): familienbuero/workflow-pdf.herkunft.json.
// Nur in Workflow-PDF ändern, dann hier nachziehen -- NIE von Hand.
//   node bin/wfpdf-nachziehen.mjs             # Klon unter ../lausiklauskn-png/workflow-pdf (sonst WFPDF_KLON=…)
//   node bin/wfpdf-nachziehen.mjs --pruefen   # vergleicht den Ordner mit den Pins
import { lstatSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { SKRIPTE, STILE, adresse, pruefen as wppPruefen } from './wpp-nachziehen.mjs';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ZIEL = 'familienbuero/workflow-pdf';
export const PINS = 'familienbuero/workflow-pdf.herkunft.json';
// Ohne die Brücke fehlten die eigene Datenbank und die Maske vor der KI: dann startet der PDF-Teil nicht.
export const BRUECKE_ZEILE =
  '<script src="../fb-wfpdf-bruecke.js?v=9" onerror="document.documentElement.textContent=\'Der PDF-Teil ist nicht vollständig geladen. Bitte neu öffnen.\';window.stop()"></script>';
export const THEMA_ZEILE = '<link rel="stylesheet" href="../fb-wfpdf-thema.css?v=5">';
export const SW_ERSATZ = '<!-- Familienbüro Pro: kein eigener Service Worker im Klon -->';
export const MYCEL_ERSATZ = '<!-- Familienbüro Pro: kein Mycel-Knoten im Klon -->';
export const ANSCHLUSS_ZEILE = '<script defer src="../fb-wpp-anschluss.js?v=2"></script>';
/** Bereitet den Einstellungsdialog des Klons für die Liste vor; braucht pro-bedienung.js und lesekern-anschluss.js. */
export const EINSTELLUNGEN_ZEILE = '<script defer src="../fb-wpp-einstellungen.js?v=1"></script>';
/** Die Zeilen der Bausteine aus Workflow PDF Pro (Adresse mit Prüfsumme aus familienbuero/wpp.herkunft.json). */
export const wppStile = () => STILE.map((n) => `<link rel="stylesheet" href="${adresse(n)}">`).join('\n');
export const wppSkripte = () => SKRIPTE.map((n) => `<script defer src="${adresse(n)}"></script>`).join('\n');
const LESEKERN_ZEILE = /<script defer src="assets\/lesekern-anschluss\.js\?v=\d+"><\/script>/;
const APP_ZEILE = /<script defer src="assets\/app\.js\?v=\d+"><\/script>/;
const CHARSET = '<meta charset="utf-8">';
const SW_ZEILE =
  /<script>if\('serviceWorker' in navigator&&location\.protocol==='https:'\)navigator\.serviceWorker\.register\('sw\.js'\)\.catch\(function\(\)\{\}\);<\/script>/;
const MYCEL_ZEILE = /<script defer src="assets\/sbkim-init\.js\?v=\d+"><\/script>/;
// Nicht kopiert: Entwicklung, Repo-Papiere, eigener Service Worker, der Mycel-Knoten (Ordner `sbkim/`
// ganz oben). Nur Ordner der obersten Ebene: `vendor/sbkim/` trägt das Embedding für die
// Bedeutungssuche und muss mit -- eine Regel über alle Ebenen ließ es fehlen (17.11.2026).
const AUSGENOMMEN_ORDNER = new Set(['.git', '.github', 'node_modules', 'tests', 'tools', 'docs', 'sbkim']);
const AUSGENOMMEN_DATEI = new Set([
  'package.json',
  'package-lock.json',
  'README.md',
  'CLAUDE.md',
  'AGENTS.md',
  'RECHTE.md',
  'sw.js',
  '.gitignore',
  '.gitattributes',
]);
const sha = (b) => createHash('sha256').update(b).digest('hex');

/** Wirft, wenn eine Stelle fehlt: dann ist Workflow PDF anders gebaut -- nicht raten. */
export function patchIndex(html) {
  const s = String(html);
  if (!s.includes(CHARSET)) throw new Error('index.html: <meta charset> fehlt');
  if (!s.includes('</head>')) throw new Error('index.html: </head> fehlt');
  if (!SW_ZEILE.test(s)) throw new Error('index.html: Service-Worker-Anmeldung nicht gefunden');
  if (!MYCEL_ZEILE.test(s)) throw new Error('index.html: sbkim-init.js nicht gefunden');
  if (!LESEKERN_ZEILE.test(s)) throw new Error('index.html: lesekern-anschluss.js nicht gefunden');
  if (!APP_ZEILE.test(s)) throw new Error('index.html: app.js nicht gefunden');
  if (s.includes(BRUECKE_ZEILE) || s.includes(THEMA_ZEILE)) throw new Error('index.html: ist schon gepatcht');
  return s
    .replace(CHARSET, CHARSET + '\n' + BRUECKE_ZEILE)
    .replace(SW_ZEILE, SW_ERSATZ)
    .replace(MYCEL_ZEILE, MYCEL_ERSATZ)
    .replace(LESEKERN_ZEILE, (z) => ANSCHLUSS_ZEILE + '\n' + z)
    .replace(APP_ZEILE, (z) => wppSkripte() + '\n' + EINSTELLUNGEN_ZEILE + '\n' + z)
    .replace('</head>', wppStile() + '\n' + THEMA_ZEILE + '\n</head>');
}

// Datenschutzseite: im Familienbüro geht der Text verdeckt hinaus, und „Mit KI erkennen“ gibt es nicht (wegeAus in der Brücke).
const KLARTEXT = 'In der Web-Version geht er im Klartext hinaus, gefragt wird bei jedem Auftrag.';
export const VERDECKT =
  'Vorher ersetzt die App auf dem Gerät Namen, Anschriften, Nummern und andere persönliche Angaben, die sie erkennt, durch Platzhalter. Was sie nicht erkennt, geht lesbar hinaus. Lässt sich diese Maske nicht laden, wird nichts gesendet. Gefragt wird bei jedem Auftrag.';
export const WEGE_ZEILE = "<script>window.WFP={wegeAus:['kiErkennen']}</script>";
const STAND = /Stand: \d{2}\.\d{2}\.\d{4}\./;

/** Wirft wie patchIndex, wenn eine Stelle fehlt. */
// Die Seite öffnet sich auch aus den Einstellungen des Familienbüros (lib/recht.ts): „zurück“ führt dahin, woher man kam.
const ZURUECK = '<p><a href="./">← zurück zu Workfloh PDF</a></p>';
const ZURUECK_ERSATZ = '<p><a href="./" onclick="if(history.length>1){history.back();return false}">← zurück</a></p>';
export function patchImpressum(html) {
  const s = String(html);
  for (const [name, da] of [
    ['<meta charset>', s.includes(CHARSET)],
    ['Satz zum Klartext', s.split(KLARTEXT).length === 2],
    ['Stand', STAND.test(s)],
    ['Zurück', s.split(ZURUECK).length === 2],
    ['Abschnitt „kiErkennen“', s.includes('data-weg="kiErkennen"') && s.includes('window.WFP.wegeAus')],
  ])
    if (!da) throw new Error(`impressum.html: ${name} nicht gefunden`);
  return s
    .replace(CHARSET, CHARSET + '\n' + WEGE_ZEILE)
    .replace(KLARTEXT, VERDECKT)
    .replace(ZURUECK, ZURUECK_ERSATZ)
    .replace(STAND, 'Stand: 28.12.2026.');
}

export function istGepatcht(html) {
  const s = String(html);
  return (
    s.includes(BRUECKE_ZEILE) &&
    s.includes(THEMA_ZEILE) &&
    s.includes(SW_ERSATZ) &&
    s.includes(MYCEL_ERSATZ) &&
    s.includes(wppStile() + '\n' + THEMA_ZEILE) &&
    s.includes(ANSCHLUSS_ZEILE + '\n<script defer src="assets/lesekern-anschluss.js') &&
    s.includes(wppSkripte() + '\n' + EINSTELLUNGEN_ZEILE + '\n<script defer src="assets/app.js') &&
    !/serviceWorker\.register/.test(s) &&
    !/<script[^>]*sbkim-init\.js/.test(s) &&
    s.indexOf('<script') === s.indexOf(BRUECKE_ZEILE)
  );
}

const git = (klon, ...args) =>
  execFileSync('git', args, { cwd: klon, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function nachziehen(klon) {
  if (!existsSync(join(klon, 'index.html')) || !existsSync(join(klon, 'assets', 'app.js'))) {
    throw new Error('kein Workflow-PDF-Klon: ' + klon);
  }
  const commit = git(klon, 'rev-parse', 'HEAD').trim();
  if (git(klon, 'status', '--porcelain', '--untracked-files=no').trim()) {
    throw new Error('Workflow-PDF-Quelle hat nicht eingecheckte Änderungen');
  }
  const liste = git(klon, 'ls-files', '-z')
    .split('\0')
    .filter(Boolean)
    .filter((rel) => {
      const t = rel.split('/');
      return !(t.length > 1 && AUSGENOMMEN_ORDNER.has(t[0])) && !(t.length === 1 && AUSGENOMMEN_DATEI.has(t[0]));
    })
    .sort();
  const eintrag = { repo: 'lausiklauskn-png/Workflow-PDF', commit, ordner: ZIEL, dateien: {}, abweichungen: {} };
  const vorbereitet = new Map();
  for (const rel of liste) {
    if (!lstatSync(join(klon, rel)).isFile()) throw new Error('Keine normale Quelldatei: ' + rel);
    const roh = readFileSync(join(klon, rel));
    let out = roh;
    if (rel === 'index.html') {
      out = Buffer.from(patchIndex(roh.toString('utf8')), 'utf8');
      eintrag.abweichungen[rel] = { quelle: sha(roh) };
    } else if (rel === 'impressum.html') {
      out = Buffer.from(patchImpressum(roh.toString('utf8')), 'utf8');
      eintrag.abweichungen[rel] = { quelle: sha(roh) };
    }
    vorbereitet.set(rel, out);
    eintrag.dateien[rel] = sha(out);
  }
  const ziel = join(WURZEL, ZIEL);
  rmSync(ziel, { recursive: true, force: true });
  for (const [rel, out] of vorbereitet) {
    mkdirSync(join(ziel, dirname(rel)), { recursive: true });
    writeFileSync(join(ziel, rel), out);
  }
  return eintrag;
}

function alleDateien(ordner, basis = ordner) {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? alleDateien(join(ordner, e.name), basis) : [relative(basis, join(ordner, e.name))],
  );
}

/** Vergleicht den Ordner mit den Pins; gibt die Abweichungen zurück (leer = in Ordnung). */
export function pruefen(wurzel = WURZEL) {
  const pins = JSON.parse(readFileSync(join(wurzel, PINS), 'utf8'));
  const ziel = join(wurzel, ZIEL);
  const da = new Set(alleDateien(ziel).map((p) => p.split('\\').join('/')));
  const fehler = [];
  for (const [rel, soll] of Object.entries(pins.dateien)) {
    if (!da.has(rel)) fehler.push('fehlt: ' + rel);
    else if (sha(readFileSync(join(ziel, rel))) !== soll) fehler.push('verändert: ' + rel);
    da.delete(rel);
  }
  for (const rel of da) fehler.push('zusätzlich: ' + rel);
  if (!istGepatcht(readFileSync(join(ziel, 'index.html'), 'utf8'))) fehler.push('index.html: Abweichung unvollständig');
  return fehler;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--pruefen')) {
    const fehler = pruefen();
    if (fehler.length) {
      console.error('Workflow PDF weicht von den Pins ab:\n  ' + fehler.join('\n  '));
      process.exit(1);
    }
    console.log('Workflow PDF: Ordner stimmt mit den Pins überein.');
  } else {
    const wpp = wppPruefen();
    if (wpp.length) throw new Error('familienbuero/wpp weicht ab: ' + wpp.join(', '));
    const klon = resolve(WURZEL, process.env.WFPDF_KLON || '../lausiklauskn-png/workflow-pdf');
    const e = nachziehen(klon);
    const pins = {
      hinweis:
        'Byte-gleicher Klon von Workflow PDF; nur index.html und impressum.html tragen die kontrollierte Abweichung (bin/wfpdf-nachziehen.mjs). Nie von Hand ändern.',
      ...e,
    };
    writeFileSync(join(WURZEL, PINS), JSON.stringify(pins, null, 2) + '\n');
    console.log(`Workflow PDF ${e.commit.slice(0, 7)}: ${Object.keys(e.dateien).length} Dateien → ${ZIEL}/`);
  }
}
