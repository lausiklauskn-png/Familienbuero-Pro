// Familienbüro Pro: „Stopp“, bevor das Mikrofon offen ist, lässt es nie an (Befund HS-WPP, 22.12.2026). Mit dem echten, gepinnten Sprachkern.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aufnehmen, geraetErkennung } from '../../familienbuero/sprachkern/spracherkennung.mjs';
import { aufnehmenSicher } from '../../lib/sprache/aufnahme-sicher';
import { androidHoeren } from '../../lib/sprache/android-diktat';
import { diktatStarten, diktieren } from '../../lib/sprache/diktat';
import { MIKRO_SPEICHER, mikrofonVorschalten } from '../../lib/sprache/mikrofon';

let weg: 'geraet' | 'android' = 'geraet';
vi.mock('../../lib/sprache/erkennung', async (original) => ({
  ...(await original<typeof import('../../lib/sprache/erkennung')>()),
  standLesen: vi.fn(async () => ({})),
  wegJetzt: () => weg,
}));

/** Ein Mikrofon, das erst auf `auf()` aufgeht (Erlaubnis-Abfrage, langsames Bluetooth), und zählt, was noch an ist. */
function mikrofon() {
  let auf = () => {};
  const spuren: { an: boolean }[] = [];
  const getUserMedia = vi.fn(
    () =>
      new Promise((g) => {
        auf = () => {
          const spur = { an: true };
          spuren.push(spur);
          g({ getTracks: () => [{ stop: () => (spur.an = false) }] });
        };
      }),
  );
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  return { getUserMedia, auf: () => auf(), offen: () => spuren.filter((s) => s.an).length, spuren };
}
class Ton {
  sampleRate = 16000;
  destination = {};
  createMediaStreamSource = () => ({ connect() {}, disconnect() {} });
  createScriptProcessor = () => ({ onaudioprocess: null, connect() {}, disconnect() {} });
  close = async () => {};
}
const warte = (ms = 5) => new Promise((g) => setTimeout(g, ms));
const w = window as unknown as Record<string, unknown>;
beforeEach(() => {
  w.AudioContext = Ton;
  (globalThis as Record<string, unknown>).AudioContext = Ton;
});
afterEach(() => {
  weg = 'geraet';
  localStorage.clear();
  delete w.Capacitor;
  delete (navigator as unknown as Record<string, unknown>).mediaDevices;
});

describe('Stopp vor dem Öffnen des Mikrofons', () => {
  it('Gegenprobe: der gepinnte Sprachkern allein lässt es an und wird nie fertig', async () => {
    const m = mikrofon(),
      a = aufnehmen({});
    let fertig = false;
    void a.fertig.then(() => (fertig = true));
    a.stopp();
    m.auf();
    await warte(20);
    // Wird das hier rot, ist die Quelle behoben: dann kann aufnahme-sicher.ts weg.
    expect([m.offen(), fertig]).toEqual([1, false]);
  });
  it('mit aufnehmenSicher: sofort fertig, und ein Mikrofon, das noch aufgeht, geht gleich wieder zu', async () => {
    const m = mikrofon(),
      a = aufnehmenSicher({});
    a.stopp();
    expect((await a.fertig).sek).toBe(0);
    m.auf();
    await warte();
    expect([m.spuren.length, m.offen()]).toEqual([1, 0]);
  });
  it('ein Stopp danach beendet wie bisher, ein abgelehntes Mikrofon meldet sich wie bisher', async () => {
    const m = mikrofon(),
      a = aufnehmenSicher({});
    m.auf();
    await warte();
    expect(m.offen()).toBe(1);
    a.stopp();
    await a.fertig;
    expect(m.offen()).toBe(0);
    m.getUserMedia.mockRejectedValueOnce(Object.assign(new Error('nein'), { name: 'NotAllowedError' }));
    await expect(aufnehmenSicher({}).fertig).rejects.toMatchObject({ name: 'NotAllowedError' });
  });
  it('die Erkennung endet nach frühem Stopp mit „nichts gehört“', async () => {
    const m = mikrofon(),
      r = new (geraetErkennung({ aufnahme: aufnehmenSicher }))(),
      ereignisse: string[] = [];
    r.onerror = (e) => ereignisse.push(e.error);
    r.onend = () => ereignisse.push('ende');
    r.start();
    r.stop();
    m.auf();
    await warte();
    expect(ereignisse).toEqual(['no-speech', 'ende']);
    expect(m.offen()).toBe(0);
  });
});

describe('Diktat im Editor und im Co-Piloten', () => {
  const h = () => ({ beiText: vi.fn(), beiPhase: vi.fn(), beiEnde: vi.fn() });
  it('Stopp während der Erlaubnis-Abfrage: endet sofort, das Mikrofon geht gar nicht erst auf', async () => {
    const m = mikrofon();
    let erlauben: (wert: unknown) => void = () => {};
    w.Capacitor = {
      Plugins: {
        ModellAblage: {
          checkPermissions: async () => ({ mikrofon: 'prompt' }),
          requestPermissions: () => new Promise((g) => (erlauben = g)),
        },
      },
    };
    const f = h(),
      d = diktatStarten('de-DE', f);
    await warte();
    d.stopp();
    d.stopp();
    expect(f.beiEnde).toHaveBeenCalledTimes(1);
    erlauben({ mikrofon: 'granted' });
    await warte(20);
    expect(m.getUserMedia).not.toHaveBeenCalled();
    expect(f.beiEnde).toHaveBeenCalledTimes(1);
  });
  it('Stopp, während das Mikrofon aufgeht: es bleibt nicht an, und es beginnt kein neuer Lauf', async () => {
    const m = mikrofon(),
      f = h(),
      d = diktatStarten('de-DE', f);
    await warte(20);
    expect(m.getUserMedia).toHaveBeenCalledTimes(1);
    d.stopp();
    m.auf();
    await warte(20);
    expect([m.offen(), m.getUserMedia.mock.calls.length, f.beiEnde.mock.calls.length]).toEqual([0, 1, 1]);
  });
  it('Gegenprobe: ohne Stopp hört es zu', async () => {
    const m = mikrofon(),
      f = h();
    const d = await diktieren('de-DE', f);
    await warte();
    m.auf();
    await warte();
    expect(m.offen()).toBe(1);
    expect(f.beiEnde).not.toHaveBeenCalled();
    d.stopp();
    await warte(20);
    expect(m.offen()).toBe(0);
  });
});

describe('Der Kern scheitert, nachdem das Mikrofon offen ist (Befund PB, Fall 1)', () => {
  const ohneTon = () => {
    class Kaputt extends Ton {
      createScriptProcessor = () => {
        throw new Error('kein Tonkanal frei');
      };
    }
    w.AudioContext = Kaputt;
    (globalThis as Record<string, unknown>).AudioContext = Kaputt;
  };
  it('Gegenprobe: der gepinnte Sprachkern allein lässt es an', async () => {
    ohneTon();
    const m = mikrofon(),
      a = aufnehmen({});
    m.auf();
    await expect(a.fertig).rejects.toThrow('kein Tonkanal frei');
    expect(m.offen()).toBe(1);
  });
  it('mit aufnehmenSicher geht es zu, und der Fehler kommt an', async () => {
    ohneTon();
    const m = mikrofon(),
      a = aufnehmenSicher({});
    m.auf();
    await expect(a.fertig).rejects.toThrow('kein Tonkanal frei');
    expect([m.spuren.length, m.offen()]).toEqual([1, 0]);
  });
});

/** Das Plugin wie im Java-Gegenstück: ein Stopp, bevor es läuft, meldet kein Ende und verhindert den Anfang nicht. */
function plugin() {
  const hoerer = new Set<(d: unknown) => void>();
  const an = { diktat: false, umgeleitet: false };
  const anfaenge: (() => void)[] = [];
  const setzen: (() => void)[] = [];
  const P = {
    start: vi.fn(
      () =>
        new Promise<object>((g) =>
          anfaenge.push(() => {
            an.diktat = true;
            g({});
          }),
        ),
    ),
    stop: vi.fn(async () => {
      if (!an.diktat) return;
      an.diktat = false;
      for (const f of hoerer) f({});
    }),
    mikrofonSetzen: vi.fn(
      () =>
        new Promise<object>((g) =>
          setzen.push(() => {
            an.umgeleitet = true;
            g({ ok: true });
          }),
        ),
    ),
    mikrofonLoesen: vi.fn(async () => void (an.umgeleitet = false)),
    addListener: (e: string, f: (d: unknown) => void) => {
      if (e === 'ende') hoerer.add(f);
      return { remove: () => hoerer.delete(f) };
    },
  };
  w.Capacitor = { isNativePlatform: () => true, Plugins: { AndroidDiktat: P } };
  localStorage.setItem(MIKRO_SPEICHER, 'android:7');
  return { P, an, anfaenge, setzen };
}

describe('Android-App mit gewähltem Mikrofon (Befund PB, Fall 2)', () => {
  const h = () => ({ beiText: vi.fn(), beiPhase: vi.fn(), beiEnde: vi.fn() });
  it('Weg „Android“: Stopp, bevor das Plugin läuft, beendet sofort, und es bleibt nichts an', async () => {
    weg = 'android';
    const { P, an, anfaenge } = plugin(),
      f = h(),
      d = diktatStarten('de-DE', f);
    await warte();
    expect(P.start).toHaveBeenCalledWith({ language: 'de-DE', mikrofon: 7 });
    d.stopp();
    expect(f.beiEnde).toHaveBeenCalledTimes(1);
    anfaenge[0]();
    await warte();
    expect([an.diktat, f.beiEnde.mock.calls.length]).toEqual([false, 1]);
  });
  it('Gegenprobe: ohne Stopp hört es zu, und ein späterer Stopp wartet auf das Ende des Plugins', async () => {
    weg = 'android';
    const { an, anfaenge } = plugin(),
      f = h(),
      d = diktatStarten('de-DE', f);
    await warte();
    anfaenge[0]();
    await warte();
    expect([an.diktat, f.beiEnde.mock.calls.length]).toEqual([true, 0]);
    d.stopp();
    await warte();
    expect([an.diktat, f.beiEnde.mock.calls.length]).toEqual([false, 1]);
  });
  it('der verspätete Halt des alten Diktats beendet das neue nicht', async () => {
    const { an, anfaenge } = plugin();
    androidHoeren('de-DE', h()).stopp();
    const f = h();
    androidHoeren('de-DE', f);
    anfaenge[0]();
    anfaenge[1]();
    await warte();
    expect([an.diktat, f.beiEnde.mock.calls.length]).toEqual([true, 0]);
  });
  it('Weg „Auf dem Gerät“: Stopp, während das Mikrofon eingestellt wird: weder Erlaubnis-Frage noch Aufnahme, Umleitung zurück', async () => {
    const m = mikrofon(),
      { an, setzen } = plugin(),
      fragen = vi.fn(async () => ({ mikrofon: 'granted' }));
    (w.Capacitor as { Plugins: Record<string, unknown> }).Plugins.ModellAblage = {
      checkPermissions: async () => ({ mikrofon: 'prompt' }),
      requestPermissions: fragen,
    };
    const f = h(),
      d = diktatStarten('de-DE', f);
    await warte();
    d.stopp();
    setzen[0]();
    await warte(20);
    expect([m.getUserMedia.mock.calls.length, fragen.mock.calls.length, an.umgeleitet]).toEqual([0, 0, false]);
    expect(f.beiEnde).toHaveBeenCalledTimes(1);
  });
  it('Testfeld: Stopp während der Vorbereitung öffnet das Mikrofon nicht; Gegenprobe ohne Stopp', async () => {
    const m = mikrofon();
    let bereit = () => {};
    const vorher = () => new Promise<void>((g) => (bereit = g));
    const a = aufnehmenSicher({}, vorher);
    a.stopp();
    bereit();
    expect((await a.fertig).sek).toBe(0);
    await warte();
    expect(m.getUserMedia).not.toHaveBeenCalled();
    aufnehmenSicher({}, vorher);
    bereit();
    await warte();
    expect(m.getUserMedia).toHaveBeenCalledTimes(1);
  });
  it('PDF-Teil: die Weiche der Brücke hält es genauso; Gegenprobe ohne Stopp', async () => {
    const { an, anfaenge } = plugin();
    const fenster = { Capacitor: w.Capacitor, localStorage } as unknown as {
      SpeechRecognition: new () => { onend: () => void; start(): void; stop(): void };
    };
    const quelle = readFileSync('familienbuero/wfpdf/fb-wfpdf-bruecke.js', 'utf8');
    try {
      new Function('window', quelle)(fenster);
    } catch {
      // Farben und Rückweg brauchen die ganze Seite; die Weiche steht da schon.
    }
    const enden = vi.fn();
    const neu = () => Object.assign(new fenster.SpeechRecognition(), { onend: enden });
    const r = neu();
    r.start();
    r.stop();
    expect(enden).toHaveBeenCalledTimes(1);
    anfaenge[0]();
    await warte();
    expect([an.diktat, enden.mock.calls.length]).toEqual([false, 1]);
    neu().start();
    anfaenge[1]();
    await warte();
    expect([an.diktat, enden.mock.calls.length]).toEqual([true, 1]);
  });
});

describe('Browser mit fest gewähltem Mikrofon (Befund PB, Fall 3)', () => {
  it.each([
    ['es geht auf', false],
    ['es ist weg, das des Geräts springt ein', true],
  ])('Stopp während der Anfrage: es bleibt nicht an (%s); Gegenprobe mit dem Kern allein', async (_, fehlt) => {
    for (const [nehmen, offen] of [
      [aufnehmenSicher, 0],
      [aufnehmen, 1],
    ] as const) {
      const m = mikrofon();
      localStorage.setItem(MIKRO_SPEICHER, 'tisch');
      if (fehlt)
        m.getUserMedia.mockImplementationOnce(async () => {
          await warte(10);
          throw Object.assign(new Error('weg'), { name: 'OverconstrainedError' });
        });
      expect(mikrofonVorschalten(window)).toBe(true);
      const a = nehmen({});
      await warte(1);
      expect((m.getUserMedia.mock.calls as unknown[][])[0][0]).toMatchObject({
        audio: { deviceId: { exact: 'tisch' } },
      });
      a.stopp();
      await warte(20);
      m.auf();
      await warte();
      expect([m.spuren.length, m.offen()]).toEqual([1, offen]);
    }
  });
});
