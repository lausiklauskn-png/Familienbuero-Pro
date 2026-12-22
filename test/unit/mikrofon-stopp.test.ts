// Familienbüro Pro: „Stopp“, bevor das Mikrofon offen ist, lässt es nie an (Befund HS-WPP, 22.12.2026). Mit dem echten, gepinnten Sprachkern.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { aufnehmen, geraetErkennung } from '../../familienbuero/sprachkern/spracherkennung.mjs';
import { aufnehmenSicher } from '../../lib/sprache/aufnahme-sicher';
import { diktatStarten, diktieren } from '../../lib/sprache/diktat';

vi.mock('../../lib/sprache/erkennung', async (original) => ({
  ...(await original<typeof import('../../lib/sprache/erkennung')>()),
  standLesen: vi.fn(async () => ({})),
  wegJetzt: () => 'geraet',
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
