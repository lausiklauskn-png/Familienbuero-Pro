import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- Bauskript ohne Typen
import { randlosEntfernen } from '../../handy/ohne-randlos.mjs';
// @ts-expect-error -- Bauskript ohne Typen
import { einbauen } from '../../handy/plugins-einbauen.mjs';

const wurzel = resolve(__dirname, '../..');
const lies = (pfad: string): string => readFileSync(resolve(wurzel, pfad), 'utf8');

/**
 * Familienbüro Pro: Einstellungen der Hüllen, ohne die dort kein Dokument aufgeht.
 * Am Gerät lässt sich hier nichts prüfen, darum sind sie wenigstens festgehalten.
 */
describe('Hüllen (Android, Windows)', () => {
  it('liefert in der APK Dateien ohne Endung aus statt der Startseite', () => {
    // Die Schriften heißen fonts/000 ... ohne Endung. Mit html5mode (Vorgabe: an)
    // bekäme der Editor dafür index.html und könnte keine Schrift laden.
    const config = JSON.parse(lies('handy/capacitor.config.json'));
    expect(config.server.html5mode).toBe(false);
    // Ohne html5mode liefert Capacitor Pfade ohne Punkt gar nicht aus (APK 0.1.1: code -26).
    // Darum wird die Bedingung im Quelltext der Hülle erweitert, bevor Gradle sie baut.
    const ablauf = lies('.github/workflows/android.yml');
    expect(ablauf.indexOf('node capacitor-anpassen.mjs')).toBeGreaterThan(ablauf.indexOf('npm install'));
    expect(ablauf.indexOf('node capacitor-anpassen.mjs')).toBeLessThan(ablauf.indexOf('npx cap add android'));
    expect(lies('handy/capacitor-anpassen.mjs')).toContain('if (periodIndex >= 0 || !html5mode)');
    expect(lies('public/sdkjs/common/AllFonts.js')).toMatch(/__fonts_files"\] = \[\s*"000"/);
  });

  it('meldet sich in beiden Hüllen für Word-, Excel- und PowerPoint-Dateien an', () => {
    const android = lies('handy/manifest-anpassen.mjs');
    for (const art of ['wordprocessingml.document', 'spreadsheetml.sheet', 'presentationml.presentation']) {
      expect(android).toContain(art);
    }
    expect(lies('.github/workflows/android.yml')).toContain('node manifest-anpassen.mjs');
    expect(JSON.parse(lies('handy/package.json')).dependencies).toHaveProperty('@capacitor/app');

    const windows = JSON.parse(lies('windows/src-tauri/tauri.conf.json'));
    const endungen = windows.bundle.fileAssociations.flatMap((eintrag: { ext: string[] }) => eintrag.ext);
    expect(endungen.sort()).toEqual(['docx', 'pptx', 'xlsx']);
    expect(lies('windows/src-tauri/src/main.rs')).toContain('generate_handler![startdatei_name, startdatei_inhalt]');
  });

  it('Android startet bei Schriftgröße, Sprache, Farbmodus und Touch nicht neu (Getipptes bliebe sonst weg)', () => {
    // Die Vorlage von Capacitor 8.5.3 (android-template), wie `cap add android` sie anlegt.
    const vorlage = lies('test/fixtures/capacitor-8.5.3-AndroidManifest.xml');
    const umstellungen = (m: string) =>
      (m.match(/<activity\b[^>]*android:configChanges="([^"]*)"[^>]*android:name="\.MainActivity"/) || [
        '',
        '',
      ])[1].split('|');
    const noetig = [
      'fontScale',
      'fontWeightAdjustment',
      'locale',
      'layoutDirection',
      'uiMode',
      'colorMode',
      'touchscreen',
      'density',
    ];
    // Gegenprobe: die Vorlage allein lässt mehrere weg.
    expect(noetig.filter((n) => !umstellungen(vorlage).includes(n))).toEqual([
      'fontScale',
      'fontWeightAdjustment',
      'layoutDirection',
      'colorMode',
      'touchscreen',
    ]);
    const ordner = mkdtempSync(join(tmpdir(), 'manifest-'));
    try {
      const pfad = join(ordner, 'AndroidManifest.xml');
      writeFileSync(pfad, vorlage);
      const lauf = () => execFileSync(process.execPath, [resolve(wurzel, 'handy/manifest-anpassen.mjs'), pfad]);
      lauf();
      const eins = readFileSync(pfad, 'utf8');
      const werte = umstellungen(eins);
      for (const n of [...noetig, ...umstellungen(vorlage)]) expect(werte, n).toContain(n);
      expect(new Set(werte).size).toBe(werte.length);
      expect(eins).toContain('android.intent.action.EDIT');
      expect(eins).toMatch(/<activity\b[^>]*windowSoftInputMode="adjustResize"[^>]*android:name="\.MainActivity"/);
      expect(vorlage).not.toContain('windowSoftInputMode');
      // Sonst ist nichts verändert: ohne die beiden Zusätze steht wieder die Vorlage da.
      const ohne = eins
        .replace(/ *<intent-filter android:label[\s\S]*?<\/intent-filter>\n(?= {8}<\/activity>)/, '')
        .replace(' android:windowSoftInputMode="adjustResize"', '')
        .replace(/configChanges="[^"]*"/, `configChanges="${umstellungen(vorlage).join('|')}"`);
      expect(ohne.replace(/\s+/g, ' ')).toBe(vorlage.replace(/\s+/g, ' '));
      lauf(); // ein zweiter Lauf ändert nichts
      expect(readFileSync(pfad, 'utf8')).toBe(eins);
      // Sieht die Vorlage anders aus, bricht der Ablauf ab, statt still nichts zu tun.
      writeFileSync(pfad, vorlage.replace(/android:configChanges="[^"]*"/, ''));
      expect(() =>
        execFileSync(process.execPath, [resolve(wurzel, 'handy/manifest-anpassen.mjs'), pfad], { stdio: 'pipe' }),
      ).toThrow();
    } finally {
      rmSync(ordner, { recursive: true, force: true });
    }
  });

  it('lädt die Annahme der Datei auf Start- und Editorseite und trägt in allen Hüllen dieselbe Fassung', () => {
    expect(lies('familienbuero/start.html')).toContain('./oeffnen-mit.js');
    expect(lies('editor.html')).toContain('/oeffnen-mit.js');
    const fassung = JSON.parse(lies('familienbuero/fassung.json')).fassung;
    expect(JSON.parse(lies('handy/package.json')).version).toBe(fassung);
    expect(JSON.parse(lies('windows/package.json')).version).toBe(fassung);
    expect(JSON.parse(lies('windows/src-tauri/tauri.conf.json')).version).toBe(fassung);
    expect(lies('windows/src-tauri/Cargo.toml')).toContain(`version = "${fassung}"`);
  });

  it('Handy-Ränder: FensterRaender byte-gleich, eine Zeile nach super.onCreate, Capacitors eigener Abstand aus', () => {
    const appId = 'de.familyprojekt.familienbuero';
    const java = `/p/app/src/main/java/${appId.replaceAll('.', '/')}`;
    const vorlage: Record<string, string> = {
      [`${java}/MainActivity.java`]: `package ${appId};\n\nimport com.getcapacitor.BridgeActivity;\n\npublic class MainActivity extends BridgeActivity {}\n`,
      '/p/app/src/main/AndroidManifest.xml':
        '<manifest>\n    <application></application>\n    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>\n',
      '/p/app/build.gradle': 'android {}\n\ndependencies {\n    implementation fileTree()\n}\n',
      '/p/app/src/main/res/xml/file_paths.xml': '<paths>\n</paths>\n',
    };
    const bauen = (statt?: string) =>
      einbauen('/p', appId, (p: string) => {
        if (statt && p.endsWith('capacitor.config.json')) return statt;
        return vorlage[p] ?? readFileSync(p, 'utf8');
      }).dateien as Record<string, string>;
    const r = bauen();
    expect(r[`${java}/MainActivity.java`]).toMatch(
      /super\.onCreate\(savedInstanceState\);\n\s*de\.familyprojekt\.fenster\.FensterRaender\.anInhalt\(this\);/,
    );
    const pin = JSON.parse(lies('handy/vorlagen/fenster/HERKUNFT.json'));
    expect(Object.keys(pin.dateien)).toEqual([
      'FensterRaender.java',
      'FensterRaenderTest.java',
      'TastaturHilfe.java',
      'TastaturHilfeTest.java',
      'TastenStreifen.java',
      'TastenStreifenTest.java',
    ]);
    // Tastatur, die nach dem Antippen mit nichts verbunden ist: angelegt nach dem Start, jede Berührung kommt an und geht weiter.
    const haupt = r[`${java}/MainActivity.java`];
    expect(haupt).toMatch(
      /anInhalt\(this\);\n\s*de\.familyprojekt\.fenster\.TastenStreifen\.anwenden\(this\);\n\s*if \(bridge != null\) tastaturHilfe = new de\.familyprojekt\.fenster\.TastaturHilfe\(this, bridge\.getWebView\(\)\);/,
    );
    expect(haupt).toMatch(
      /super\.onConfigurationChanged\(neu\);\n\s*de\.familyprojekt\.fenster\.TastenStreifen\.anwenden\(this\);/,
    );
    expect(haupt).toMatch(/tastaturHilfe\.beruehrt\(e\);\n\s*return super\.dispatchTouchEvent\(e\);/);
    for (const [d, sha] of Object.entries(pin.dateien)) {
      const inhalt = r[`/p/app/src/${d.includes('Test') ? 'test' : 'main'}/java/de/familyprojekt/fenster/${d}`];
      expect(createHash('sha256').update(inhalt).digest('hex'), d).toBe(sha);
    }
    // Gegenprobe: setzt Capacitor den Abstand auch noch, bricht der Einbau ab.
    const doppelt = lies('handy/capacitor.config.json').replace(
      '"insetsHandling": "disable"',
      '"insetsHandling": "css"',
    );
    expect(() => bauen(doppelt)).toThrow(/insetsHandling/);
    const ablauf = lies('.github/workflows/android.yml');
    expect(ablauf).toMatch(/gradlew --no-daemon testDebugUnitTest assembleDebug/);
  });

  it('Android-Paket: keine eigene Seite zeichnet randlos, der Kern bleibt unberührt', () => {
    const ordner = mkdtempSync(join(tmpdir(), 'randlos-'));
    try {
      mkdirSync(join(ordner, 'web-apps/apps'), { recursive: true });
      mkdirSync(join(ordner, 'workflow-pdf'));
      const kern = '<meta name="viewport" content="width=device-width, viewport-fit=cover">';
      writeFileSync(join(ordner, 'web-apps/apps/index.html'), kern);
      writeFileSync(join(ordner, 'was-kann.html'), lies('familienbuero/was-kann.html'));
      writeFileSync(join(ordner, 'workflow-pdf/index.html'), lies('familienbuero/workflow-pdf/index.html'));
      writeFileSync(join(ordner, 'index.html'), lies('familienbuero/start.html'));
      // Gegenprobe: ohne den Schritt verlangen zwei Seiten die randlose Darstellung.
      expect(randlosEntfernen(ordner).sort()).toEqual(['was-kann.html', join('workflow-pdf', 'index.html')]);
      expect(randlosEntfernen(ordner)).toEqual([]);
      for (const p of readdirSync(ordner, { recursive: true }) as string[])
        if (p.endsWith('.html') && !p.startsWith('web-apps')) {
          const seite = readFileSync(join(ordner, p), 'utf8');
          expect(seite, p).not.toContain('viewport-fit');
          expect(seite, p).toMatch(/name="viewport" content="width=device-width/);
        }
      expect(readFileSync(join(ordner, 'web-apps/apps/index.html'), 'utf8')).toBe(kern);
      // Steht die Angabe woanders, bricht der Ablauf ab, statt sie zu übersehen.
      writeFileSync(join(ordner, 'neu.html'), "<meta content='viewport-fit=cover' name='viewport'>");
      expect(() => randlosEntfernen(ordner)).toThrow(/neu\.html/);
    } finally {
      rmSync(ordner, { recursive: true, force: true });
    }
    const ablauf = lies('.github/workflows/android.yml');
    // Die Messfassung für den Emulator (mitlesbar) darf nie zusammen mit einer Ausgabe entstehen.
    const sperre = ablauf.indexOf(
      "if: inputs.emulator == 'ja' && (inputs.veroeffentlichen == 'ja' || inputs.signieren == 'ja')\n        run: |\n          echo \"::error::",
    );
    expect(sperre).toBeGreaterThan(0);
    expect(sperre).toBeLessThan(ablauf.indexOf('webContentsDebuggingEnabled'));
    expect(JSON.parse(lies('handy/capacitor.config.json')).android.webContentsDebuggingEnabled).toBe(false);
    const schritt = ablauf.indexOf('node handy/ohne-randlos.mjs dist');
    expect(schritt).toBeGreaterThan(ablauf.indexOf('node bin/einfacher-server.mjs dist'));
    expect(schritt).toBeLessThan(ablauf.indexOf('npx cap add android'));
  });

  it('Android: veröffentlicht wird nur die dauerhaft signierte APK, nie die Test-APK mit Wegwerf-Schlüssel', () => {
    const ablauf = lies('.github/workflows/android.yml');
    const [bau, ausgabe] = ablauf.split('\n  veroeffentlichen:\n    name:');
    const hinaus = /gh release|softprops|rsync|scp /;
    expect(bau).toContain('assembleDebug');
    expect(bau).not.toMatch(hinaus);
    expect(ausgabe).toContain("github.ref == 'refs/heads/main'");
    expect(ausgabe).not.toMatch(/app-debug|familienbuero-android\n|emulator-apks/);
    expect(ausgabe.indexOf('sign-apk')).toBeGreaterThan(0);
    expect(ausgabe.indexOf('gh release create')).toBeGreaterThan(ausgabe.indexOf('sign-apk'));
    expect(ausgabe.match(/gh release create/g)).toHaveLength(1);
  });

  it('Android-Bau: Googles Spiegel vor Maven Central in Projekt und Modulen, Gradle-Vorrat in der CI', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'spiegel-'));
    try {
      const quellen = 'repositories {\n    google()\n    mavenCentral()\n}\n';
      const projekt = join(tmp, 'android'),
        modul = join(tmp, 'modul');
      mkdirSync(projekt);
      mkdirSync(modul);
      writeFileSync(join(projekt, 'settings.gradle'), "include ':app'\n");
      writeFileSync(
        join(projekt, 'capacitor.settings.gradle'),
        "project(':modul').projectDir = new File('../modul')\n",
      );
      writeFileSync(join(projekt, 'build.gradle'), `buildscript {\n${quellen}}\nallprojects {\n${quellen}}\n`);
      writeFileSync(join(modul, 'build.gradle'), quellen);
      const lauf = () =>
        execFileSync(process.execPath, [resolve(wurzel, 'handy/maven-spiegel.mjs'), projekt], { stdio: 'pipe' });
      lauf();
      const einmal = readFileSync(join(projekt, 'build.gradle'), 'utf8');
      const reihe = /google\(\)\s+maven \{ url = "https:\/\/maven-central\.storage[^\n]+\s+mavenCentral\(\)/g;
      expect(einmal.match(reihe)).toHaveLength(2);
      expect(readFileSync(join(modul, 'build.gradle'), 'utf8').match(reihe)).toHaveLength(1);
      lauf();
      expect(readFileSync(join(projekt, 'build.gradle'), 'utf8')).toBe(einmal);
      // Gegenprobe: sieht die Vorlage anders aus, bricht der Schritt ab.
      writeFileSync(join(projekt, 'build.gradle'), 'repositories { jcenter() }\n');
      expect(lauf).toThrow();
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
    const ablauf = lies('.github/workflows/android.yml');
    const stelle = (x: string) => {
      expect(ablauf, x).toContain(x);
      return ablauf.indexOf(x);
    };
    expect(stelle('node maven-spiegel.mjs android')).toBeGreaterThan(stelle('npx cap sync android'));
    expect(stelle('~/.gradle/caches')).toBeLessThan(stelle('./gradlew'));
  });
});
