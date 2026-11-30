#!/usr/bin/env node
// Familienbüro Pro: der gemeinsame Sprachkern (Spracherkennung auf dem Gerät mit Whisper, gemeinsame Ablage der
// Modelle, Sprachtexte) byte-gleich aus dem Küchen-Kern von Mein Rezeptbuch (kern/oberflaeche/). Nachtsitzung 01.12.2026,
// Bauregel Sage docs/BAUREGEL_WHISPER_ABLAGE.md. Nur dort ändern, hier nachziehen -- NIE von Hand.
//   node bin/sprachkern-nachziehen.mjs [--quelle <Klon von Mein-Rezeptbuch>] [--stand <commit>]
//   node bin/sprachkern-nachziehen.mjs --pruefen            # Dateien gegen die Pins (SHA-256)
//   node bin/sprachkern-nachziehen.mjs --pruefen --ordner X  # (für die Gegenprobe) einen anderen Ordner prüfen
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ZIEL = 'familienbuero/sprachkern';
export const PINS = 'familienbuero/sprachkern.herkunft.json';
export const DATEIEN = ['sprache.mjs', 'spracherkennung.mjs', 'modellablage.mjs'];
const QUELLPFAD = 'kern/oberflaeche';
const sha = (b) => createHash('sha256').update(b).digest('hex');

/** Fehlerliste: leer = alles gleich. */
export function pruefen(ordner = join(WURZEL, ZIEL), pins = JSON.parse(readFileSync(join(WURZEL, PINS), 'utf8'))) {
  const fehler = [];
  for (const d of DATEIEN) {
    const p = join(ordner, d);
    if (!existsSync(p)) fehler.push(`fehlt: ${d}`);
    else if (sha(readFileSync(p)) !== pins.dateien[d]) fehler.push(`anders als der Pin: ${d}`);
  }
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
      console.error('Sprachkern: ' + fehler.join(' · ') + ' -- nur über bin/sprachkern-nachziehen.mjs ändern.');
      process.exit(1);
    }
    console.log(`Sprachkern: ${DATEIEN.length} Dateien gleich mit den Pins.`);
  } else {
    const quelle = resolve(arg('quelle') || join(WURZEL, '..', 'Mein-Rezeptbuch'));
    const stand = arg('stand') || 'origin/main';
    const commit = execFileSync('git', ['-C', quelle, 'rev-parse', stand], { encoding: 'utf8' }).trim();
    mkdirSync(join(WURZEL, ZIEL), { recursive: true });
    const dateien = {};
    for (const d of DATEIEN) {
      const b = execFileSync('git', ['-C', quelle, 'show', `${commit}:${QUELLPFAD}/${d}`]);
      writeFileSync(join(WURZEL, ZIEL, d), b);
      dateien[d] = sha(b);
    }
    const pins = { repo: 'lausiklauskn-png/Mein-Rezeptbuch', pfad: QUELLPFAD, commit, dateien };
    writeFileSync(join(WURZEL, PINS), JSON.stringify(pins, null, 2) + '\n');
    console.log(`Sprachkern @ ${commit.slice(0, 7)} übernommen: ${DATEIEN.join(', ')}`);
  }
}
