#!/usr/bin/env node
// Familienbüro Pro: die Maske der Familienakte byte-gleich mit Pin (Klaus 01.12.2026: „dieselbe Maske wie in der Familienakte,
// fest im Familienbüro“). Sie läuft ohne die Familienakte; verbessert wird sie nur dort und hier nachgezogen -- NIE von Hand.
// Übernommen wird, was über die Importe an den Einstiegen hängt (das Werkzeug folgt ihnen selbst), dazu Modul 25 aus Sage.
//   node bin/maske-nachziehen.mjs [--quelle <Klon von Meine-Familienakte>] [--stand <commit>]   # nur Stände auf main
//   node bin/maske-nachziehen.mjs --pruefen [--ordner X]                                       # gegen die Pins (SHA-256)
// Ein Stand, der nicht auf main der Familienakte liegt, wird nur mit --nicht-main übernommen und dann als Probe vermerkt:
// --pruefen lehnt eine solche Übernahme ab, damit sie nie unbemerkt in die App kommt.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ZIEL = 'familienbuero/maske';
export const PINS = 'familienbuero/maske.herkunft.json';
/** Einstiege, die das Familienbüro braucht: Tor und Prüfliste, Profile, die Gesundheitsprüfung. */
export const EINSTIEGE = ['lib/claude-tor.ts', 'lib/maske-profil.ts', 'lib/family-privacy.ts'];
/** Nicht über Importe erreichbar (Antwort der Familienakte, 01.12.2026, Frage 6): Modul 25 aus Sage. */
export const DAZU = { 'native/25_pseudonym.js': 'public/native/25_pseudonym.js' };
const sha = (b) => createHash('sha256').update(b).digest('hex');

/** Die relativen Importe einer Datei (statisch, auch `import type` und `export … from`). */
export function importe(text) {
  const liste = [];
  for (const m of text.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s*["'](\.{1,2}\/[^"']+)["']/gm)) liste.push(m[1]);
  for (const m of text.matchAll(/^\s*import\s*["'](\.{1,2}\/[^"']+)["']/gm)) liste.push(m[1]);
  // Auch Typen, die mitten im Text geholt werden: `import("./gehalt.ts").Gehalt` und dynamische Importe.
  for (const m of text.matchAll(/\bimport\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g)) liste.push(m[1]);
  return liste;
}

/** Alle Dateien unter `ordner`, als Pfade mit Schrägstrich. */
function alle(ordner, vor = '') {
  if (!existsSync(ordner)) return [];
  return readdirSync(ordner).flatMap((n) => {
    const p = join(ordner, n);
    return statSync(p).isDirectory() ? alle(p, `${vor}${n}/`) : [`${vor}${n}`];
  });
}

/** Fehlerliste: leer = alles gleich, nichts fehlt, nichts ist dazugekommen. Ob der Stand auf main liegt, sagt `probe` im Pin
 *  (siehe `--pruefen`: dort eine deutliche Warnung; vor dem Zusammenführen wird von main nachgezogen). */
export function pruefen(ordner = join(WURZEL, ZIEL), pins = JSON.parse(readFileSync(join(WURZEL, PINS), 'utf8'))) {
  const fehler = [];
  for (const [d, h] of Object.entries(pins.dateien)) {
    const p = join(ordner, d);
    if (!existsSync(p)) fehler.push(`fehlt: ${d}`);
    else if (sha(readFileSync(p)) !== h) fehler.push(`anders als der Pin: ${d}`);
  }
  for (const d of alle(ordner)) if (!(d in pins.dateien)) fehler.push(`nicht im Pin: ${d}`);
  return fehler;
}

const arg = (n) => {
  const i = process.argv.indexOf('--' + n);
  return i < 0 ? undefined : process.argv[i + 1];
};
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--pruefen')) {
    const fehler = pruefen(arg('ordner') ? resolve(arg('ordner')) : undefined);
    if (fehler.length) {
      console.error('Maske: ' + fehler.join(' · ') + ' -- nur über bin/maske-nachziehen.mjs ändern.');
      process.exit(1);
    }
    const pins = JSON.parse(readFileSync(join(WURZEL, PINS), 'utf8'));
    if (pins.probe)
      console.warn(
        `Maske: WARNUNG – Stand ${pins.commit.slice(0, 7)} liegt nicht auf main der Familienakte (Probe). Vor dem Zusammenführen von main nachziehen.`,
      );
    console.log(
      `Maske: ${Object.keys(pins.dateien).length} Dateien gleich mit den Pins (Familienakte @ ${pins.commit.slice(0, 7)}).`,
    );
  } else {
    const quelle = resolve(arg('quelle') || join(WURZEL, '..', 'Meine-Familienakte'));
    const git = (...a) => execFileSync('git', ['-C', quelle, ...a]);
    const commit = git('rev-parse', arg('stand') || 'origin/main')
      .toString()
      .trim();
    let aufMain = true;
    try {
      git('merge-base', '--is-ancestor', commit, 'origin/main');
    } catch {
      aufMain = false;
    }
    if (!aufMain && !process.argv.includes('--nicht-main')) {
      console.error(
        `Maske: ${commit.slice(0, 7)} liegt nicht auf main der Familienakte. Nur Stände von main werden übernommen.`,
      );
      process.exit(1);
    }
    const dateien = {},
      inhalt = new Map();
    const offen = [...EINSTIEGE];
    while (offen.length) {
      const d = offen.shift();
      if (inhalt.has(d)) continue;
      const b = git('show', `${commit}:${d}`);
      inhalt.set(d, b);
      for (const i of importe(b.toString('utf8'))) offen.push(posix.normalize(posix.join(posix.dirname(d), i)));
    }
    rmSync(join(WURZEL, ZIEL), { recursive: true, force: true });
    const schreibe = (ziel, b) => {
      mkdirSync(dirname(join(WURZEL, ZIEL, ziel)), { recursive: true });
      writeFileSync(join(WURZEL, ZIEL, ziel), b);
      dateien[ziel] = sha(b);
    };
    for (const [d, b] of [...inhalt].sort(([a], [b2]) => a.localeCompare(b2))) schreibe(d, b);
    for (const [ziel, von] of Object.entries(DAZU)) schreibe(ziel, git('show', `${commit}:${von}`));
    const pins = {
      repo: 'lausiklauskn-png/Meine-Familienakte',
      commit,
      ...(aufMain ? {} : { probe: true }),
      einstiege: EINSTIEGE,
      dazu: DAZU,
      dateien,
    };
    writeFileSync(join(WURZEL, PINS), JSON.stringify(pins, null, 2) + '\n');
    console.log(
      `Maske @ ${commit.slice(0, 7)}${aufMain ? '' : ' (PROBE, nicht auf main)'} übernommen: ${Object.keys(dateien).length} Dateien.`,
    );
  }
}
