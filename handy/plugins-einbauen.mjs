// Familienbüro Pro: Spracheingabe in der Android-App (Nachtsitzung 01.12.2026). Läuft im Ablauf nach `cap add android`,
// vor `cap sync`. Das Android-Projekt entsteht bei jedem Lauf frisch; hier kommen dazu:
//   1. SprachfensterPlugin.java („ProSpeech“): Androids Sprachfenster für die Erkennung „Google“ -- die WebView hat keine
//      (dazu AndroidDiktatPlugin.java „AndroidDiktat“: Androids Erkennung OHNE Fenster, Wahl „Android“, Klaus 02.12.2026)
//      eigene Spracherkennung. Aus handy/vorlagen/SprachfensterPlugin.java.vorlage.
//   2. ModellAblagePlugin.java („ModellAblage“): gemeinsame Ablage der Sprachmodelle (Ordnerwahl, Lesen unter
//      https://localhost/_modellablage/, Schreibkanal MxAblageSchreiben, Prüfsumme, Mikrofon-Erlaubnis). Byte-gleiche Vorlage
//      aus Mein Mixarium (handy/vorlagen/HERKUNFT.json), eingesetzt wird nur das Paket -- und EINE benannte Abweichung:
//      die Kopfzeilen COOP/COEP für die Hauptseite bleiben aus. Mit COEP auf der Seite des Editors bräuchte jeder Rahmen
//      darin (der Editor-Rahmen von ONLYOFFICE, seine Hilfsrahmen) ebenfalls COEP, sonst blockiert Chrome ihn. Whisper
//      rechnet darum auf einem Kern (am Tab S6 lässt die WebView ohnehin nur einen zu, Bauregel Sage).
//   4. Update-Fähnchen (Klaus 01.12.2026, Muster Private Akte): DoUpdatesPlugin, UpdateFeed, Json, PluginWorker, NativeUtil byte-gleich
//      aus dem Datei-Organizer (handy/vorlagen/update/, Pin HERKUNFT.json) unter de/familyprojekt/dateiorganizer/; das Ziel aus
//      handy/update-ziel.json als vier Meta-Daten, REQUEST_INSTALL_PACKAGES, Ed25519-Bibliothek, Cache-Ordner update/ im FileProvider.
//   5. Ein Arbeitsplatz (Klaus 03.12.2026): ArbeitsplatzPlugin („FbArbeitsplatz“, eigene Vorlage) und Freigaben (wer welche Ordnerfreigabe
//      benutzt); dazu das Tresor-Paket de.familyprojekt.tresor byte-gleich aus Workflow-PDF-Pro (handy/vorlagen/tresor/, Pin HERKUNFT.json)
//      für Hauptordner.suchen. Zweite benannte Abweichung an der Modellablage: sie gibt ihre alte Freigabe nur zurück, wenn
//      Freigaben.inGebrauch nein sagt (Fehler aus Private Brain Pro 1.0.67: sonst verlöre der Arbeitsplatz oder das Backup den Zugriff).
//   6. Handy-Ränder (22.12.2026): FensterRaender byte-gleich aus Workflow-PDF-Pro (handy/vorlagen/fenster/, Pin HERKUNFT.json) samt Einzeltest;
//      eine Zeile nach super.onCreate. Capacitors eigener Abstand ist dafür aus (SystemBars.insetsHandling in capacitor.config.json).
//      Dazu TastaturHilfe (23.12.2026): verbindet die Bildschirmtastatur neu, wenn sie nach dem Antippen eines Textfelds mit nichts verbunden ist.
//      TastenStreifen: Android 15 mit dunklem System zeigt die Handy-Tasten sonst kaum sichtbar.
//   7. AndroidDiktatPluginTest: das Diktat-Plugin auf nachgestelltem Android (Robolectric, nur für Tests, nicht in der APK).
//   3. MainActivity meldet die Plugins an; Manifest: RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, Abfrage RECOGNIZE_SPEECH;
//      Gradle: androidx.webkit (für den Schreibkanal).
// Jede Stelle muss genau einmal treffen, sonst Abbruch ohne Änderung (die Vorlage von Capacitor hat sich geändert).
//   node plugins-einbauen.mjs [android-Ordner]      (Aufruf aus handy/)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPIEGEL } from './maven-spiegel.mjs';

const HIER = dirname(fileURLToPath(import.meta.url));
export const ISOLATION_ALT = 'if (w != null && "localhost".equals(u.getHost()) && r.isForMainFrame()) {';
export const FREIGABE_ALT = 'if (alt != null && !alt.equals(u.toString())) try {';
export const FREIGABE_NEU =
  'if (alt != null && !alt.equals(u.toString()) && !Freigaben.inGebrauch(getContext(), alt, Freigaben.MODELLABLAGE)) /* Familienbüro Pro: nur, wenn kein anderer Teil die Freigabe braucht */ try {';
export const ISOLATION_NEU =
  'if (false && w != null && "localhost".equals(u.getHost()) && r.isForMainFrame()) { // Familienbüro Pro: ohne COOP/COEP (Editor-Rahmen)';

function einmal(text, alt, neu, was) {
  const n = text.split(alt).length - 1;
  if (n !== 1) throw new Error(`${was}: die Stelle trifft ${n}-mal statt einmal -- nicht geraten.`);
  return text.replace(alt, neu);
}

/** Baut die Dateien; gibt { dateien: {pfad: inhalt} } zurück, ohne zu schreiben (für die Probe). */
export function einbauen(projekt, appId, lies = (p) => readFileSync(p, 'utf8')) {
  const java = join(projekt, 'app', 'src', 'main', 'java', ...appId.split('.'));
  const aktivitaet = join(java, 'MainActivity.java');
  const manifestPfad = join(projekt, 'app', 'src', 'main', 'AndroidManifest.xml');
  const gradlePfad = join(projekt, 'app', 'build.gradle');
  const leer = `package ${appId};\n\nimport com.getcapacitor.BridgeActivity;\n\npublic class MainActivity extends BridgeActivity {}\n`;
  if (lies(aktivitaet).replace(/\r\n/g, '\n') !== leer)
    throw new Error('MainActivity.java ist nicht die leere Vorlage von Capacitor -- plugins-einbauen.mjs anpassen.');
  let manifest = lies(manifestPfad);
  if (!manifest.includes('android.permission.RECORD_AUDIO'))
    manifest = einmal(
      manifest,
      '<uses-permission android:name="android.permission.INTERNET" />',
      '<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.RECORD_AUDIO" />\n    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
      'Mikrofon-Erlaubnis',
    );
  if (!manifest.includes('android.speech.action.RECOGNIZE_SPEECH'))
    manifest = einmal(
      manifest,
      '</manifest>',
      '    <queries>\n        <intent><action android:name="android.speech.action.RECOGNIZE_SPEECH" /></intent>\n    </queries>\n</manifest>',
      'Abfrage Sprachfenster',
    );
  // Android-Spracheingabe ohne Fenster (AndroidDiktatPlugin): ab Android 11 sieht die App den Erkennungsdienst nur mit dieser Abfrage.
  if (!manifest.includes('android.speech.RecognitionService'))
    manifest = einmal(
      manifest,
      '    </queries>\n</manifest>',
      '        <intent><action android:name="android.speech.RecognitionService" /></intent>\n    </queries>\n</manifest>',
      'Abfrage Erkennungsdienst',
    );
  const ziel = JSON.parse(lies(join(HIER, 'update-ziel.json')));
  if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES'))
    manifest = einmal(
      manifest,
      '<uses-permission android:name="android.permission.INTERNET" />',
      '<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
      'Update-Erlaubnis',
    );
  if (!manifest.includes('de.familyprojekt.update.basis'))
    manifest = einmal(
      manifest,
      '</application>',
      ['basis', 'schluessel', 'app', 'datei']
        .map((k) => `    <meta-data android:name="de.familyprojekt.update.${k}" android:value="${ziel[k]}" />\n`)
        .join('') + '    </application>',
      'Update-Ziel',
    );
  const pfadePfad = join(projekt, 'app', 'src', 'main', 'res', 'xml', 'file_paths.xml');
  let pfade = lies(pfadePfad);
  if (!pfade.includes('path="update/"'))
    pfade = einmal(
      pfade,
      '</paths>',
      '    <cache-path name="update" path="update/" />\n</paths>',
      'FileProvider update/',
    );
  const updOrdner = join(projekt, 'app', 'src', 'main', 'java', 'de', 'familyprojekt', 'dateiorganizer');
  const update = Object.fromEntries(
    Object.keys(JSON.parse(lies(join(HIER, 'vorlagen', 'update', 'HERKUNFT.json'))).dateien).map((d) => [
      join(updOrdner, d),
      lies(join(HIER, 'vorlagen', 'update', d)),
    ]),
  );
  let gradle = lies(gradlePfad);
  if (!gradle.includes('net.i2p.crypto:eddsa'))
    gradle = einmal(
      gradle,
      '\ndependencies {\n',
      '\ndependencies {\n    implementation "net.i2p.crypto:eddsa:0.3.0"\n',
      'Ed25519',
    );
  if (!gradle.includes('androidx.webkit:webkit'))
    gradle = einmal(
      gradle,
      '\ndependencies {\n',
      `\ndependencies {\n    implementation "androidx.webkit:webkit:\${rootProject.ext.has('androidxWebkitVersion') ? rootProject.ext.androidxWebkitVersion : '1.12.1'}"\n`,
      'androidx.webkit',
    );
  if (!gradle.includes('org.robolectric:robolectric'))
    gradle =
      einmal(
        gradle,
        '\ndependencies {\n',
        '\ndependencies {\n    testImplementation "org.robolectric:robolectric:4.16.1"\n',
        'Robolectric',
      ) +
      `\n// Familienbüro Pro: das nachgestellte Android der Einzeltests kommt über Googles Spiegel (Maven Central drosselt).\ntasks.withType(Test).configureEach { systemProperty 'robolectric.dependency.repo.url', '${SPIEGEL.replace(/\/$/, '')}'; testLogging { events 'passed', 'failed', 'skipped' } }\n`;
  const ablage = einmal(
    einmal(
      lies(join(HIER, 'vorlagen', 'ModellAblagePlugin.java.vorlage')),
      ISOLATION_ALT,
      ISOLATION_NEU,
      'ModellAblage: COOP/COEP',
    ),
    FREIGABE_ALT,
    FREIGABE_NEU,
    'ModellAblage: Freigabe in Gebrauch',
  ).replaceAll('{appId}', appId);
  const arbeitsplatz = lies(join(HIER, 'vorlagen', 'ArbeitsplatzPlugin.java.vorlage')).replaceAll('{appId}', appId);
  const freigaben = lies(join(HIER, 'vorlagen', 'Freigaben.java.vorlage')).replaceAll('{appId}', appId);
  const tresorOrdner = join(projekt, 'app', 'src', 'main', 'java', 'de', 'familyprojekt', 'tresor');
  const tresor = Object.fromEntries(
    Object.keys(JSON.parse(lies(join(HIER, 'vorlagen', 'tresor', 'HERKUNFT.json'))).dateien).map((d) => [
      join(tresorOrdner, d),
      lies(join(HIER, 'vorlagen', 'tresor', d)),
    ]),
  );
  const fensterOrt = (art, d) => join(projekt, 'app', 'src', art, 'java', 'de', 'familyprojekt', 'fenster', d);
  const fenster = Object.fromEntries(
    Object.keys(JSON.parse(lies(join(HIER, 'vorlagen', 'fenster', 'HERKUNFT.json'))).dateien).map((d) => [
      fensterOrt(d.endsWith('Test.java') ? 'test' : 'main', d),
      lies(join(HIER, 'vorlagen', 'fenster', d)),
    ]),
  );
  // Zwei Abstände zugleich wären doppelt, keiner ließe die App unter die Tasten: beides gehört zusammen.
  if (JSON.parse(lies(join(HIER, 'capacitor.config.json'))).plugins?.SystemBars?.insetsHandling !== 'disable')
    throw new Error(
      'capacitor.config.json: SystemBars.insetsHandling muss „disable“ sein, sonst setzen zwei den Abstand.',
    );
  const sprachfenster = lies(join(HIER, 'vorlagen', 'SprachfensterPlugin.java.vorlage')).replaceAll('{appId}', appId);
  const diktat = lies(join(HIER, 'vorlagen', 'AndroidDiktatPlugin.java.vorlage')).replaceAll('{appId}', appId);
  const diktatTest = lies(join(HIER, 'vorlagen', 'test', 'AndroidDiktatPluginTest.java.vorlage')).replaceAll(
    '{appId}',
    appId,
  );
  const main = `package ${appId};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private de.familyprojekt.fenster.TastaturHilfe tastaturHilfe;

    @Override
    public boolean dispatchTouchEvent(android.view.MotionEvent e) {
        if (tastaturHilfe != null) tastaturHilfe.beruehrt(e);
        return super.dispatchTouchEvent(e);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SprachfensterPlugin.class);
        registerPlugin(AndroidDiktatPlugin.class);
        registerPlugin(ModellAblagePlugin.class);
        registerPlugin(ArbeitsplatzPlugin.class);
        registerPlugin(de.familyprojekt.dateiorganizer.DoUpdatesPlugin.class);
        super.onCreate(savedInstanceState);
        de.familyprojekt.fenster.FensterRaender.anInhalt(this);
        de.familyprojekt.fenster.TastenStreifen.anwenden(this);
        if (bridge != null) tastaturHilfe = new de.familyprojekt.fenster.TastaturHilfe(this, bridge.getWebView());
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration neu) {
        super.onConfigurationChanged(neu);
        de.familyprojekt.fenster.TastenStreifen.anwenden(this);
    }
}
`;
  return {
    dateien: {
      [manifestPfad]: manifest,
      [gradlePfad]: gradle,
      [aktivitaet]: main,
      [join(java, 'ModellAblagePlugin.java')]: ablage,
      [join(java, 'SprachfensterPlugin.java')]: sprachfenster,
      [join(java, 'AndroidDiktatPlugin.java')]: diktat,
      [join(java, 'ArbeitsplatzPlugin.java')]: arbeitsplatz,
      [join(projekt, 'app', 'src', 'test', 'java', ...appId.split('.'), 'AndroidDiktatPluginTest.java')]: diktatTest,
      [join(java, 'Freigaben.java')]: freigaben,
      [pfadePfad]: pfade,
      ...update,
      ...tresor,
      ...fenster,
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const projekt = resolve(process.argv[2] || 'android');
  const { appId } = JSON.parse(readFileSync(join(HIER, 'capacitor.config.json'), 'utf8'));
  if (!existsSync(projekt)) throw new Error(`fehlt: ${projekt}`);
  const { dateien } = einbauen(projekt, appId);
  for (const [p, inhalt] of Object.entries(dateien)) {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, inhalt);
  }
  console.log(
    `Spracheingabe eingebaut: ${appId} · Sprachfenster · Android-Diktat · Modell-Ablage (ohne COOP/COEP, Freigabe geprüft) · Arbeitsplatz · Tresor-Paket · Fensterränder · Tastatur · Mikrofon · androidx.webkit`,
  );
}
