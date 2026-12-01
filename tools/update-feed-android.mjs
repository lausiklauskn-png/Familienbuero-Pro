#!/usr/bin/env node
// Baut aktuell-android.json für family-projekt.de/updates/<app>/ aus der signierten APK (nur im Veröffentlichen-Zweig des Laufs
// android.yml). Format wie im Datei-Organizer und in der Private Akte; App-Name und Dateiname aus handy/update-ziel.json.
//   node tools/update-feed-android.mjs <apk> <ausgabe/aktuell-android.json> --fassung X.Y.Z --nummer N
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const arg = (n) => {
  const i = process.argv.indexOf('--' + n);
  return i < 0 ? '' : process.argv[i + 1];
};
const [apk, aus] = process.argv.slice(2),
  version = arg('fassung'),
  code = Number(arg('nummer'));
const ziel = JSON.parse(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'handy', 'update-ziel.json'), 'utf8'),
  ),
  datei = basename(apk || '');
if (!/^\d+\.\d+\.\d+$/.test(version) || !(code > 0) || datei !== `${ziel.datei}-${version}.apk`)
  throw Error('APK, Fassung oder Nummer passt nicht: ' + datei + ' / ' + version + ' / ' + code);
const bytes = readFileSync(apk);
const feed = {
  format: 1,
  app: ziel.app,
  version,
  datum: new Date().toISOString().slice(0, 10),
  quelle: process.env.GITHUB_SHA || '',
  android: {
    datei,
    groesse: statSync(apk).size,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    versionCode: code,
  },
};
writeFileSync(aus, JSON.stringify(feed, null, 2) + '\n');
console.log(
  'aktuell-android.json: ' + version + ' (Code ' + code + ') · ' + datei + ' · ' + feed.android.groesse + ' B',
);
