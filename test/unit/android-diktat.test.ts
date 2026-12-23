// Familienbüro Pro: Erkennung „Android“ und Mikrofon-Wahl (Klaus 02.12.2026). Jeder Wächter hat eine Gegenprobe.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-expect-error -- reines Node-Skript ohne Typen
import { einbauen } from '../../handy/plugins-einbauen.mjs';
import { androidHoeren, androidMoeglich } from '../../lib/sprache/android-diktat';
import { MIKRO_SPEICHER, androidMikrofon, mikrofone, mikrofonVorschalten } from '../../lib/sprache/mikrofon';
import { WAHL_SPEICHER, wahl, wegJetzt, type Stand } from '../../lib/sprache/erkennung';
import { diktatStarten, diktieren } from '../../lib/sprache/diktat';

const warte = () => new Promise((r) => setTimeout(r, 0));
const w = window as unknown as Record<string, unknown>;

/** Gestelltes Plugin wie das Java-Gegenstück: Ereignisse teil/ende, start/stop. */
function gestellt(opt: { startFehler?: string } = {}) {
  const hoerer: Record<string, Array<(d: unknown) => void>> = {};
  const P = {
    verfuegbar: vi.fn().mockResolvedValue({ da: true }),
    start: vi.fn(async () => {
      if (opt.startFehler) throw { code: opt.startFehler };
      return {};
    }),
    stop: vi.fn(async () => {
      for (const f of hoerer.ende || []) f({});
    }),
    mikrofone: vi.fn().mockResolvedValue({
      mikrofone: [{ id: 7, art: 'bluetooth', name: 'Funkgerät' }],
      waehlbar: true,
    }),
    mikrofonSetzen: vi.fn().mockResolvedValue({ ok: true }),
    mikrofonLoesen: vi.fn().mockResolvedValue({}),
    addListener: vi.fn((e: string, f: (d: unknown) => void) => {
      (hoerer[e] ||= []).push(f);
      return { remove: () => (hoerer[e] = (hoerer[e] || []).filter((x) => x !== f)) };
    }),
    sende: (e: string, d: unknown) => (hoerer[e] || []).forEach((f) => f(d)),
  };
  w.Capacitor = { isNativePlatform: () => true, Plugins: { AndroidDiktat: P } };
  return P;
}

afterEach(() => {
  delete w.SpeechRecognition;
  delete w.webkitSpeechRecognition;
  delete w.Capacitor;
  localStorage.clear();
});

describe('Erkennung „Android“', () => {
  it('nimmt nur fertige Abschnitte, hört über Pausen weiter, endet erst auf Tipp', async () => {
    const P = gestellt();
    const texte: string[] = [];
    const teile: string[] = [];
    let ende: string | undefined | null = null;
    const h = androidHoeren('de-DE', {
      beiText: (t) => texte.push(t),
      beiTeil: (t) => teile.push(t),
      beiEnde: (f) => (ende = f),
    });
    await warte();
    expect(P.start).toHaveBeenCalledWith({ language: 'de-DE' });
    P.sende('teil', { text: 'Liebe Frau', fertig: false });
    P.sende('teil', { text: 'Liebe Frau Testfeld,', fertig: true });
    P.sende('teil', { text: 'wie besprochen', fertig: true });
    expect(teile).toEqual(['Liebe Frau']);
    expect(texte).toEqual(['Liebe Frau Testfeld,', 'wie besprochen']);
    expect(ende).toBeNull();
    h.stopp();
    await warte();
    expect(ende).toBeUndefined();
    P.sende('teil', { text: 'nachher', fertig: true });
    expect(texte).toHaveLength(2);
  });
  it('Gegenprobe: fehlende Erlaubnis kommt als not-allowed an, ohne Plugin als nicht-da', async () => {
    gestellt({ startFehler: 'DIKTAT_NOT_ALLOWED' });
    const f = await new Promise((gut) => androidHoeren('de-DE', { beiText: () => {}, beiEnde: gut }));
    expect(f).toBe('not-allowed');
    delete w.Capacitor;
    expect(androidMoeglich()).toBe(false);
    const g = await new Promise((gut) => androidHoeren('de-DE', { beiText: () => {}, beiEnde: gut }));
    expect(g).toBe('nicht-da');
  });
  it('ist in der App ab Werk gewählt; im Browser und unter Windows nie', () => {
    gestellt();
    expect(wahl().weg).toBe('android');
    expect(wegJetzt('de-DE', null as unknown as Stand)).toBe('android');
    delete w.Capacitor;
    localStorage.setItem(WAHL_SPEICHER, JSON.stringify({ weg: 'android' }));
    expect(wegJetzt('de-DE', null as unknown as Stand)).toBe('google');
  });
  it('diktieren() geht in der App über Android und gibt das gewählte Bluetooth-Mikrofon mit', async () => {
    const P = gestellt();
    localStorage.setItem(MIKRO_SPEICHER, 'android:7');
    const texte: string[] = [];
    diktieren('de-DE', { beiText: (t) => texte.push(t), beiPhase: () => {}, beiEnde: () => {} });
    await warte();
    expect(P.start).toHaveBeenCalledWith({ language: 'de-DE', mikrofon: 7 });
    P.sende('teil', { text: 'Hallo', fertig: true });
    expect(texte).toEqual(['Hallo']);
  });

  /** Dazu das Sprachfenster des Systems (Plugin ProSpeech). */
  const fenster = (antwort: { text?: string }) => {
    const listen = vi.fn(async () => antwort);
    (w.Capacitor as { Plugins: Record<string, unknown> }).Plugins.ProSpeech = { listen };
    return listen;
  };
  const h = () => ({ beiText: vi.fn(), beiPhase: vi.fn(), beiEnde: vi.fn(), beiWechsel: vi.fn() });

  it('schweigt der Dienst, übernimmt das Sprachfenster (Befund HS-WPP, 23.12.2026)', async () => {
    const P = gestellt();
    const listen = fenster({ text: 'Hallo' });
    const f = h();
    await diktieren('de-DE', f);
    await warte();
    P.sende('ende', { fehler: 'keine-antwort' });
    await warte();
    expect(listen).toHaveBeenCalledTimes(1);
    expect(f.beiText.mock.calls).toEqual([['Hallo']]);
    expect(f.beiEnde.mock.calls).toEqual([[undefined]]);
    expect(f.beiWechsel).toHaveBeenCalledTimes(1);
  });
  it('wer „Android“ selbst gewählt hat, landet nie von allein bei Google', async () => {
    localStorage.setItem(WAHL_SPEICHER, JSON.stringify({ weg: 'android' }));
    const P = gestellt();
    const listen = fenster({ text: 'x' });
    const f = h();
    await diktieren('de-DE', f);
    await warte();
    P.sende('ende', { fehler: 'keine-antwort' });
    await warte();
    expect([listen.mock.calls.length, f.beiWechsel.mock.calls.length]).toEqual([0, 0]);
    expect(f.beiEnde.mock.calls).toEqual([['keine-antwort']]);
  });
  it('Gegenproben: nach dem ersten Wort, nach „Fertig“, bei anderen Fehlern und ohne Sprachfenster kommt es nicht', async () => {
    const lauf = async (
      vorher: (P: ReturnType<typeof gestellt>, s: { stopp(): void }) => void,
      code: string,
      mit = true,
    ) => {
      const P = gestellt();
      const listen = mit ? fenster({ text: 'x' }) : vi.fn();
      if (!mit) {
        delete w.SpeechRecognition;
        delete w.webkitSpeechRecognition;
      }
      P.stop.mockImplementation(async () => {});
      const f = h();
      const s = await diktieren('de-DE', f);
      await warte();
      vorher(P, s);
      P.sende('ende', { fehler: code });
      await warte();
      return [listen.mock.calls.length, f.beiEnde.mock.calls[0]?.[0]];
    };
    const nichts = () => {};
    expect(await lauf((P) => P.sende('teil', { text: 'eins', fertig: true }), 'keine-antwort')).toEqual([
      0,
      'keine-antwort',
    ]);
    expect(await lauf((_, s) => s.stopp(), 'keine-antwort')).toEqual([0, 'keine-antwort']);
    expect(await lauf(nichts, 'not-allowed')).toEqual([0, 'not-allowed']);
    expect(await lauf(nichts, 'keine-antwort', false)).toEqual([0, 'keine-antwort']);
  });
  it('PDF-Teil: schweigt der Dienst, übernimmt auch dort das Sprachfenster', async () => {
    const P = gestellt();
    const listen = fenster({ text: 'Hallo' });
    const f = { Capacitor: w.Capacitor, localStorage } as unknown as {
      SpeechRecognition: new () => Record<string, unknown> & { start(): void };
    };
    try {
      new Function('window', readFileSync('familienbuero/wfpdf/fb-wfpdf-bruecke.js', 'utf8'))(f);
    } catch {
      // Farben und Rückweg brauchen die ganze Seite; die Weiche steht da schon.
    }
    const hoeren = async (vorher: () => void) => {
      const texte: string[] = [];
      const r = Object.assign(new f.SpeechRecognition(), {
        onresult: (e: { results: Array<Array<{ transcript: string }>> }) => texte.push(e.results[0][0].transcript),
        onerror: (e: { error: string }) => texte.push('!' + e.error),
        onend: () => texte.push('ende'),
      });
      r.start();
      await warte();
      vorher();
      P.sende('ende', { fehler: 'keine-antwort' });
      await warte();
      return texte;
    };
    expect(await hoeren(() => {})).toEqual(['Hallo', 'ende']);
    // Gegenprobe: nach dem ersten Wort bleibt es beim Fehler.
    expect(await hoeren(() => P.sende('teil', { text: 'eins', fertig: true }))).toEqual([
      'eins',
      '!audio-capture',
      'ende',
    ]);
    expect(listen).toHaveBeenCalledTimes(1);
    expect(listen).toHaveBeenCalledWith({ language: 'de-DE', prompt: 'Google: Jetzt sprechen' });
    // Selbst gewählt: kein Wechsel.
    localStorage.setItem(WAHL_SPEICHER, JSON.stringify({ weg: 'android' }));
    expect(await hoeren(() => {})).toEqual(['!audio-capture', 'ende']);
    expect(listen).toHaveBeenCalledTimes(1);
  });
  it('„Nichts gehört“ nur nach längerem Zuhören ohne ein Wort', async () => {
    const uhr = vi.spyOn(Date, 'now');
    try {
      const lauf = async (ms: number, wort = false) => {
        const P = gestellt();
        const f = h();
        uhr.mockReturnValue(1000);
        const d = diktatStarten('de-DE', f);
        await warte();
        if (wort) P.sende('teil', { text: 'eins', fertig: true });
        uhr.mockReturnValue(1000 + ms);
        d.stopp();
        await warte();
        return f.beiEnde.mock.calls;
      };
      expect(await lauf(9000)).toEqual([['no-speech']]);
      expect(await lauf(9000, true)).toEqual([[undefined]]);
      expect(await lauf(1000)).toEqual([[undefined]]);
    } finally {
      uhr.mockRestore();
    }
  });
});

describe('Mikrofon wählen', () => {
  it('Android-App: Liste vom Plugin, Kennung „android:<id>“', async () => {
    gestellt();
    expect(await mikrofone()).toEqual([{ id: 'android:7', name: 'Bluetooth: Funkgerät' }]);
    localStorage.setItem(MIKRO_SPEICHER, 'android:7');
    expect(androidMikrofon()).toBe(7);
    localStorage.setItem(MIKRO_SPEICHER, 'abc');
    expect(androidMikrofon()).toBe(0);
  });
  it('Browser/Windows: das gewählte Gerät wird vor jede Aufnahme geschaltet, ein fehlendes fällt still zurück', async () => {
    const aufrufe: MediaStreamConstraints[] = [];
    const strom = {} as MediaStream;
    const gum = vi.fn(async (c: MediaStreamConstraints) => {
      aufrufe.push(c);
      const a = c.audio as MediaTrackConstraints;
      if (a && typeof a === 'object' && (a.deviceId as ConstrainDOMStringParameters)?.exact === 'weg')
        throw Object.assign(new Error('x'), { name: 'OverconstrainedError' });
      return strom;
    });
    const md = { getUserMedia: gum, enumerateDevices: vi.fn() } as unknown as MediaDevices;
    const fenster = { navigator: { mediaDevices: md } } as unknown as Window;
    expect(mikrofonVorschalten(fenster)).toBe(true);
    localStorage.setItem(MIKRO_SPEICHER, 'usb-1');
    await md.getUserMedia({ audio: true });
    expect(aufrufe[0].audio).toEqual({ deviceId: { exact: 'usb-1' } });
    localStorage.setItem(MIKRO_SPEICHER, 'weg');
    expect(await md.getUserMedia({ audio: true })).toBe(strom);
    expect(aufrufe[2]).toEqual({ audio: true });
    // Gegenprobe: ohne Wahl bleibt die Anfrage unverändert.
    localStorage.removeItem(MIKRO_SPEICHER);
    await md.getUserMedia({ audio: true });
    expect(aufrufe[3]).toEqual({ audio: true });
  });
});

describe('Android-Paket: AndroidDiktat', () => {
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
  it('angemeldet, mit Paketnamen, Erkennungsdienst sichtbar, ohne Fenster', () => {
    const r = einbauen('/p', appId, (p: string) => dateien[p] ?? readFileSync(p, 'utf8')).dateien as Record<
      string,
      string
    >;
    expect(r[`${java}/MainActivity.java`]).toContain('registerPlugin(AndroidDiktatPlugin.class)');
    const d = r[`${java}/AndroidDiktatPlugin.java`];
    expect(d.startsWith(`package ${appId};`)).toBe(true);
    expect(d).toContain('@CapacitorPlugin(name = "AndroidDiktat"');
    expect(d).toContain('SpeechRecognizer.createSpeechRecognizer');
    expect(d).not.toContain('startActivityForResult');
    expect(d).not.toContain('{appId}');
    expect(r['/p/app/src/main/AndroidManifest.xml']).toContain('android.speech.RecognitionService');
    // Der Einzeltest des Plugins läuft im Android-Bau mit und kommt nicht in die APK.
    const test = r[`${java.replace('/main/', '/test/')}/AndroidDiktatPluginTest.java`];
    expect(test.startsWith(`package ${appId};`)).toBe(true);
    expect(r['/p/app/build.gradle']).toContain('testImplementation "org.robolectric:robolectric:');
    expect(r['/p/app/build.gradle']).not.toMatch(/\n\s*implementation "org\.robolectric/);
  });
});
