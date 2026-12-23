// Familienbüro Pro: meldet die App bei Android als Programm für Word-, Excel-
// und PowerPoint-Dateien an („Öffnen mit“). Das Android-Projekt entsteht bei
// jedem Lauf frisch, darum wird das Manifest hier nach `cap add android` ergänzt.
// Die Datei selbst nimmt public/oeffnen-mit.js entgegen.
// Dazu `configChanges`: fehlt dort eine Umstellung (Schriftgröße, fette Schrift, Sprache, Farbmodus, Touch …), startet Android
// die App neu und Getipptes ist weg. Capacitors Vorlage lässt mehrere weg; Werte wie Workflow PDF Pro (docs/ANDROID-GERAETE.md).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const UMSTELLUNGEN = [
  'orientation',
  'keyboardHidden',
  'keyboard',
  'screenSize',
  'locale',
  'layoutDirection',
  'smallestScreenSize',
  'screenLayout',
  'uiMode',
  'navigation',
  'density',
  'fontScale',
  'fontWeightAdjustment',
  'touchscreen',
  'colorMode',
  'grammaticalGender',
  'mcc',
  'mnc',
];

/** Ergänzt die fehlenden Umstellungen an der MainActivity; Vorhandenes bleibt. Wirft, wenn die Vorlage anders aussieht. */
export function umstellungenEintragen(manifest) {
  const activity = [...manifest.matchAll(/<activity\b[^>]*>/g)].filter((m) =>
    /android:name="\.MainActivity"/.test(m[0]),
  );
  if (activity.length !== 1) throw new Error('Manifest: MainActivity nicht eindeutig gefunden.');
  const alt = activity[0][0];
  const da = alt.match(/android:configChanges="([^"]*)"/);
  if (!da) throw new Error('Manifest: configChanges an der MainActivity fehlt – die Vorlage hat sich geändert.');
  const werte = [...new Set([...da[1].split('|').filter(Boolean), ...UMSTELLUNGEN])];
  // adjustResize: die Tastatur verkleinert das Fenster, statt es zu verschieben oder das Feld zu verdecken.
  if (/android:windowSoftInputMode="(?!adjustResize")/.test(alt))
    throw new Error('Manifest: windowSoftInputMode an der MainActivity ist schon anders gesetzt.');
  const tastatur = alt.includes('windowSoftInputMode') ? '' : ' android:windowSoftInputMode="adjustResize"';
  const neu = alt.replace(da[0], () => `android:configChanges="${werte.join('|')}"${tastatur}`);
  return manifest.replace(alt, () => neu);
}

const arten = [
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
];
const filter = `
            <intent-filter android:label="Familienbüro Pro">
                <action android:name="android.intent.action.VIEW" />
                <action android:name="android.intent.action.EDIT" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="content" />
                <data android:scheme="file" />
${arten.map((art) => `                <data android:mimeType="${art}" />`).join('\n')}
            </intent-filter>
`;

/** Meldet die App für „Öffnen mit“ an; schon Eingetragenes bleibt. */
export function oeffnenMitEintragen(manifest) {
  if (manifest.includes('android.intent.action.EDIT')) return manifest;
  const stelle = manifest.indexOf('</activity>');
  if (stelle < 0) throw new Error('Manifest: keine Activity gefunden.');
  return manifest.slice(0, stelle) + ' '.repeat(12) + filter.trimStart() + ' '.repeat(8) + manifest.slice(stelle);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pfad = process.argv[2] || 'android/app/src/main/AndroidManifest.xml';
  const manifest = umstellungenEintragen(oeffnenMitEintragen(readFileSync(pfad, 'utf8')));
  writeFileSync(pfad, manifest);
  console.log('Manifest: „Öffnen mit“ und alle Umstellungen ohne Neustart und adjustResize eingetragen.');
}
