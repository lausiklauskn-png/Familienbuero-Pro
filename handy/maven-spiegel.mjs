// Familienbüro Pro: Android-Bau, wenn Maven Central drosselt (429, Lauf 51079373750 vom 22.12.2026). Vorbild Familienakte (#400):
// zuerst Googles Spiegel von Maven Central, dann Maven Central selbst, dann repo1. Dort steht es fest in android/build.gradle; hier
// entsteht das Projekt bei jedem Lauf frisch, und jedes Capacitor-Modul bringt eine eigene Quellenliste mit. Darum läuft dieses
// Skript nach `cap sync`:
//   node maven-spiegel.mjs android
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SPIEGEL = 'https://maven-central.storage-download.googleapis.com/maven2/';
const REPO1 = 'https://repo1.maven.org/maven2/';

/** Setzt den Spiegel vor jedes `mavenCentral()`; ein zweiter Lauf ändert nichts. */
export function mitSpiegel(gradle) {
  return gradle.replace(/^([ \t]*)mavenCentral\(\)[ \t]*$/gm, (zeile, ein, ort) =>
    gradle.slice(0, ort).trimEnd().endsWith(`maven { url = "${SPIEGEL}" }`)
      ? zeile
      : `${ein}maven { url = "${SPIEGEL}" }\n${ein}mavenCentral()\n${ein}maven { url = "${REPO1}" }`,
  );
}
/** Steht in jedem Block mit `mavenCentral()` der Spiegel davor? */
export function spiegelZuerst(gradle) {
  const bloecke = gradle.match(/repositories\s*\{(?:[^{}]|\{[^{}]*\})*\}/g) || [];
  const mit = bloecke.filter((b) => b.includes('mavenCentral()'));
  return mit.length > 0 && mit.every((b) => b.includes(SPIEGEL) && b.indexOf(SPIEGEL) < b.indexOf('mavenCentral()'));
}

/** Alle build.gradle mit eigener Quellenliste: das Projekt und die Module aus den beiden settings-Dateien. */
export function gradleDateien(projekt) {
  const ordner = [projekt];
  for (const n of ['settings.gradle', 'capacitor.settings.gradle']) {
    const text = readFileSync(join(projekt, n), 'utf8');
    for (const m of text.matchAll(/projectDir\s*=\s*new File\('([^']+)'\)/g)) ordner.push(resolve(projekt, m[1]));
  }
  return ordner
    .map((o) => join(o, 'build.gradle'))
    .filter((d) => existsSync(d) && readFileSync(d, 'utf8').includes('mavenCentral()'));
}

export function spiegelEinsetzen(projekt) {
  const dateien = gradleDateien(projekt);
  if (!dateien.includes(join(projekt, 'build.gradle')))
    throw new Error('android/build.gradle ohne mavenCentral(): die Vorlage von Capacitor hat sich geändert.');
  for (const d of dateien) {
    const neu = mitSpiegel(readFileSync(d, 'utf8'));
    if (!spiegelZuerst(neu)) throw new Error(`${d}: Quellenliste sieht anders aus als erwartet.`);
    writeFileSync(d, neu);
  }
  return dateien;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const hier = dirname(fileURLToPath(import.meta.url));
  const dateien = spiegelEinsetzen(resolve(process.argv[2] || join(hier, 'android')));
  console.log(`Maven: Googles Spiegel zuerst in ${dateien.length} Dateien.`);
}
