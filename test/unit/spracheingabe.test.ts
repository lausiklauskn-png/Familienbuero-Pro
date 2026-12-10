// Familienbüro Pro: Spracheingabe (Nachtsitzung 01.12.2026). Jeder Wächter hat eine Gegenprobe daneben.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
// @ts-expect-error -- reines Node-Skript ohne Typen
import { pruefen, DATEIEN, ZIEL } from '../../bin/sprachkern-nachziehen.mjs';
// @ts-expect-error -- reines Node-Skript ohne Typen
import { einbauen, ISOLATION_ALT } from '../../handy/plugins-einbauen.mjs';
import { einfuegen, mikroEinsetzen } from '../../lib/sprache/editor-mikro';
import { googleHoeren, sprachfensterEinrichten } from '../../lib/sprache/google';
import { SPRACHE_SPEICHER, WAHL_SPEICHER, standLesen, wahl } from '../../lib/sprache/erkennung';
import { istStille, trefferquote } from '../../familienbuero/sprachkern/spracherkennung.mjs';

const warte = () => new Promise((r) => setTimeout(r, 0));

describe('Sprachkern mit Pin', () => {
  it('liegt byte-gleich mit den Pins da', () => {
    expect(pruefen()).toEqual([]);
  });
  it('Gegenprobe: ein geändertes Byte fällt auf', () => {
    const kopie = mkdtempSync(join(tmpdir(), 'sprachkern-'));
    try {
      cpSync(ZIEL, kopie, { recursive: true });
      const p = join(kopie, DATEIEN[1]);
      const b = readFileSync(p);
      b[100] = b[100] === 32 ? 33 : 32;
      writeFileSync(p, b);
      expect(pruefen(kopie)).toEqual([`anders als der Pin: ${DATEIEN[1]}`]);
    } finally {
      rmSync(kopie, { recursive: true, force: true });
    }
  });
  it('Stille geht nie ans Modell, Trefferquote zählt Wörter', () => {
    expect(istStille(new Float32Array(16000))).toBe(true);
    expect(trefferquote('Sehr geehrte Damen und Herren', 'sehr geehrte Damen und Herren', 'de').quote).toBe(1);
  });
});

/** Gestellte Spracherkennung des Browsers: jede Instanz merkt sich, wer ihr Ergebnisse schicken darf. */
class FalscheErkennung {
  static letzte: FalscheErkennung | null = null;
  lang = '';
  continuous = false;
  interimResults = true;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  gestartet = false;
  start() {
    this.gestartet = true;
    FalscheErkennung.letzte = this;
  }
  stop() {
    this.onend?.();
  }
  abort() {
    this.onend?.();
  }
  sage(t: string) {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] });
  }
}

function editorRahmen(): { doc: Document; tippe: ReturnType<typeof vi.fn> } {
  const rahmen = document.createElement('iframe');
  document.body.append(rahmen);
  const doc = rahmen.contentDocument!;
  doc.body.innerHTML = '<div id="box-right-btn-group"><div class="hedset"><button id="x">x</button></div></div>';
  const tippe = vi.fn();
  (rahmen.contentWindow as unknown as { editor: unknown }).editor = { pluginMethod_InputText: tippe };
  return { doc, tippe };
}

describe('Mikrofon im Editor', () => {
  const w = window as unknown as Record<string, unknown>;
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    FalscheErkennung.letzte = null;
    w.SpeechRecognition = FalscheErkennung;
    w.webkitSpeechRecognition = FalscheErkennung;
  });
  afterEach(() => {
    delete w.SpeechRecognition;
    delete w.webkitSpeechRecognition;
    delete w.Capacitor;
  });

  it('sitzt in der Kopfleiste und fügt Gesprochenes an der Cursorstelle ein', async () => {
    localStorage.setItem(SPRACHE_SPEICHER, JSON.stringify('de-DE'));
    const { doc, tippe } = editorRahmen();
    expect(mikroEinsetzen(doc)).toBe(true);
    const knopf = doc.getElementById('fb-mikro-knopf')!;
    expect(doc.querySelector('.hedset')!.firstElementChild!.id).toBe('fb-mikro');
    expect(doc.getElementById('fb-mikro-sprache')!.textContent).toMatch(/^🌐/);
    knopf.click();
    await vi.waitFor(() => expect(FalscheErkennung.letzte?.gestartet).toBe(true));
    expect(FalscheErkennung.letzte!.lang).toBe('de-DE');
    expect(knopf.getAttribute('aria-pressed')).toBe('true');
    FalscheErkennung.letzte!.sage('Sehr geehrte Damen und Herren,');
    FalscheErkennung.letzte!.sage('vielen Dank');
    expect(tippe.mock.calls).toEqual([['Sehr geehrte Damen und Herren,'], [' vielen Dank']]);
    knopf.click();
    await warte();
    expect(knopf.getAttribute('aria-pressed')).toBe('false');
  });

  it('Sprache des Diktats wählbar und gemerkt', async () => {
    const { doc } = editorRahmen();
    mikroEinsetzen(doc);
    doc.getElementById('fb-mikro-sprache')!.click();
    (doc.querySelector('[data-sprache="en-GB"]') as HTMLElement).click();
    expect(doc.getElementById('fb-mikro-sprache')!.title).toMatch(/English/);
    doc.getElementById('fb-mikro-knopf')!.click();
    await vi.waitFor(() => expect(FalscheErkennung.letzte?.lang).toBe('en-GB'));
  });

  // Regel Klaus 10.12.2026: „Was ich beim Klicken auf einen Knopf erwarte, muss auf dem Knopf stehen – nicht, was gerade ist.“
  // Zehn Diktatsprachen → der Knopf heißt „🌐 Sprache“ (englische Oberfläche „🌐 Language“) und öffnet die Liste; die aktive
  // Sprache trägt dort den Haken. Auf dem Knopf steht nie das Kurzzeichen der gewählten Sprache.
  for (const [geraet, wort] of [
    ['de-DE', 'Sprache'],
    ['en-GB', 'Language'],
  ] as const) {
    it(`Sprachknopf zeigt das Ziel, nicht den Stand (Gerät ${geraet})`, () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue([geraet]);
      for (const [gewaehlt, kurz] of [
        ['de-DE', 'DE'],
        ['en-GB', 'EN'],
      ]) {
        localStorage.setItem(SPRACHE_SPEICHER, JSON.stringify(gewaehlt));
        const { doc } = editorRahmen();
        mikroEinsetzen(doc);
        const sk = doc.getElementById('fb-mikro-sprache')!;
        expect(sk.textContent).toBe('🌐' + wort);
        expect(sk.textContent).not.toContain(kurz);
        sk.click();
        const haken = [...doc.querySelectorAll<HTMLElement>('#fb-mikro-wahl button')].filter(
          (b) => b.querySelector('.fb-haken')!.textContent === '✓',
        );
        expect(haken.map((b) => b.dataset.sprache)).toEqual([gewaehlt]);
        expect(haken[0].getAttribute('aria-pressed')).toBe('true');
        doc.getElementById('fb-mikro')!.remove();
        doc.getElementById('fb-mikro-wahl')!.remove();
      }
      vi.restoreAllMocks();
    });
  }

  it('Gegenprobe: ohne Schnittstelle des Editors wird nicht eingefügt, sondern gemeldet', async () => {
    const { doc } = editorRahmen();
    const win = doc.defaultView as unknown as { editor: unknown };
    win.editor = {};
    expect(einfuegen(doc.defaultView!, 'x')).toBe(false);
    mikroEinsetzen(doc);
    doc.getElementById('fb-mikro-knopf')!.click();
    await vi.waitFor(() => expect(FalscheErkennung.letzte?.gestartet).toBe(true));
    FalscheErkennung.letzte!.sage('Hallo');
    expect(doc.getElementById('fb-mikro-stand')!.hidden).toBe(false);
    expect(doc.getElementById('fb-mikro-stand')!.textContent).toMatch(/Zwischenablage|clipboard/);
  });

  it('Gegenprobe: ohne Google und ohne Modell kein Knopf, der nichts tut', () => {
    delete w.SpeechRecognition;
    delete w.webkitSpeechRecognition;
    const { doc } = editorRahmen();
    expect(mikroEinsetzen(doc)).toBe(false);
    expect(doc.getElementById('fb-mikro')).toBeNull();
  });
});

describe('Google in der Android-App: Androids Sprachfenster', () => {
  const w = window as unknown as Record<string, unknown>;
  afterEach(() => {
    delete w.SpeechRecognition;
    delete w.webkitSpeechRecognition;
    delete w.Capacitor;
  });
  it('ersetzt die fehlende Spracherkennung und hört einmal je Tipp', async () => {
    const listen = vi.fn().mockResolvedValue({ text: 'Termin am Montag', cancelled: false });
    w.Capacitor = { isNativePlatform: () => true, Plugins: { ProSpeech: { listen } } };
    expect(sprachfensterEinrichten()).toBe(true);
    const texte: string[] = [];
    const ende = new Promise<string | undefined>((gut) =>
      googleHoeren('de-DE', { beiText: (t) => texte.push(t), beiEnde: gut }),
    );
    expect(await ende).toBeUndefined();
    expect(texte).toEqual(['Termin am Montag']);
    expect(listen).toHaveBeenCalledTimes(1);
    expect(listen.mock.calls[0][0].language).toBe('de-DE');
  });
  it('Gegenprobe: im Browser (kein Capacitor) bleibt die Erkennung des Browsers', () => {
    w.SpeechRecognition = FalscheErkennung;
    expect(sprachfensterEinrichten()).toBe(false);
    expect(w.SpeechRecognition).toBe(FalscheErkennung);
  });
});

describe('Wahl der Erkennung', () => {
  it('ab Werk Google', () => {
    localStorage.clear();
    expect(wahl().weg).toBe('google');
  });
  it('„Auf dem Gerät“ ohne Modell fällt still auf Google zurück', async () => {
    localStorage.setItem(WAHL_SPEICHER, JSON.stringify({ weg: 'geraet', stufe: 'mittel' }));
    await standLesen();
    expect(wahl().weg).toBe('google');
  });
});

describe('Android-Paket', () => {
  const appId = 'de.familyprojekt.familienbuero';
  const java = `/p/app/src/main/java/${appId.replaceAll('.', '/')}`;
  const leer = `package ${appId};\n\nimport com.getcapacitor.BridgeActivity;\n\npublic class MainActivity extends BridgeActivity {}\n`;
  const dateien: Record<string, string> = {
    [`${java}/MainActivity.java`]: leer,
    '/p/app/src/main/AndroidManifest.xml':
      '<manifest>\n    <application></application>\n    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>\n',
    '/p/app/build.gradle': 'android {}\n\ndependencies {\n    implementation fileTree()\n}\n',
    '/p/app/src/main/res/xml/file_paths.xml': '<paths>\n    <cache-path name="my_cache_images" path="." />\n</paths>\n',
  };
  const lies = (p: string) => dateien[p] ?? readFileSync(p, 'utf8');
  it('trägt Plugins, Erlaubnisse und androidx.webkit ein', () => {
    const r = einbauen('/p', appId, lies).dateien as Record<string, string>;
    const m = r['/p/app/src/main/AndroidManifest.xml'];
    expect(m).toContain('android.permission.RECORD_AUDIO');
    expect(m).toContain('android.permission.MODIFY_AUDIO_SETTINGS');
    expect(m).toContain('android.speech.action.RECOGNIZE_SPEECH');
    expect(r['/p/app/build.gradle']).toContain('androidx.webkit:webkit');
    expect(r[`${java}/MainActivity.java`]).toContain('registerPlugin(ModellAblagePlugin.class)');
    expect(r[`${java}/MainActivity.java`]).toContain('registerPlugin(SprachfensterPlugin.class)');
    const ablage = r[`${java}/ModellAblagePlugin.java`];
    expect(ablage.startsWith(`package ${appId};`)).toBe(true);
    expect(ablage).toContain('@CapacitorPlugin(name = "ModellAblage"');
    // Benannte Abweichung: keine COOP/COEP-Kopfzeilen auf der Seite des Editors.
    expect(ablage).not.toContain(ISOLATION_ALT);
    expect(r[`${java}/SprachfensterPlugin.java`]).toContain('@CapacitorPlugin(name = "ProSpeech")');
  });
  it('Gegenprobe: eine veränderte MainActivity bricht ab, statt zu raten', () => {
    const anders = { ...dateien, [`${java}/MainActivity.java`]: leer.replace('{}', '{ }') };
    expect(() => einbauen('/p', appId, (p: string) => anders[p] ?? readFileSync(p, 'utf8'))).toThrow(/MainActivity/);
  });
  it('Update-Fähnchen: DoUpdates byte-gleich, angemeldet, Ziel als Meta-Daten, Erlaubnis, Ed25519, update/ (Klaus 01.12.2026)', async () => {
    const { createHash } = await import('node:crypto');
    const r = einbauen('/p', appId, lies).dateien as Record<string, string>;
    const m = r['/p/app/src/main/AndroidManifest.xml'];
    const ziel = JSON.parse(readFileSync('handy/update-ziel.json', 'utf8'));
    for (const k of ['basis', 'schluessel', 'app', 'datei'])
      expect(m).toContain(`<meta-data android:name="de.familyprojekt.update.${k}" android:value="${ziel[k]}" />`);
    expect(m.indexOf('de.familyprojekt.update.basis')).toBeLessThan(m.indexOf('</application>'));
    expect(m.split('REQUEST_INSTALL_PACKAGES').length - 1).toBe(1);
    expect(r['/p/app/build.gradle'].split('net.i2p.crypto:eddsa').length - 1).toBe(1);
    expect(r['/p/app/src/main/res/xml/file_paths.xml']).toContain('<cache-path name="update" path="update/" />');
    expect(r[`${java}/MainActivity.java`]).toContain(
      'registerPlugin(de.familyprojekt.dateiorganizer.DoUpdatesPlugin.class)',
    );
    const pin = JSON.parse(readFileSync('handy/vorlagen/update/HERKUNFT.json', 'utf8'));
    for (const [d, sha] of Object.entries(pin.dateien)) {
      expect(
        createHash('sha256')
          .update(readFileSync(`handy/vorlagen/update/${d}`))
          .digest('hex'),
      ).toBe(sha);
      expect(r[`/p/app/src/main/java/de/familyprojekt/dateiorganizer/${d}`]).toBe(
        readFileSync(`handy/vorlagen/update/${d}`, 'utf8'),
      );
    }
  });
  it('Vorlage der Modell-Ablage ist byte-gleich mit dem Pin', async () => {
    const { createHash } = await import('node:crypto');
    const pins = JSON.parse(readFileSync('handy/vorlagen/HERKUNFT.json', 'utf8'));
    const ist = createHash('sha256')
      .update(readFileSync('handy/vorlagen/ModellAblagePlugin.java.vorlage'))
      .digest('hex');
    expect(ist).toBe(pins['ModellAblagePlugin.java.vorlage'].sha256);
  });
});
