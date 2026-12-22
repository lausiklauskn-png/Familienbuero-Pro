import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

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
      // Sonst ist nichts verändert: ohne die beiden Zusätze steht wieder die Vorlage da.
      const ohne = eins
        .replace(/ *<intent-filter android:label[\s\S]*?<\/intent-filter>\n(?= {8}<\/activity>)/, '')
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
});
