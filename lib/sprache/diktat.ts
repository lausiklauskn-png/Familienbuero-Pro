/**
 * Familienbüro Pro: Diktat -- hört mit dem gewählten Weg zu und meldet fertige Textstücke.
 * Google über google.ts (derselbe Weg wie im Testfeld), „Android“ über android-diktat.ts (nur Android-App, ohne Fenster),
 * „Auf dem Gerät“ über Whisper aus dem Sprachkern mit dem gewählten Mikrofon (mikrofon.ts):
 * aufnehmen bis Ruhe -> Stille geht nie ans Modell -> erkennen -> Text -> nächster Lauf, bis „Fertig“.
 * Fehlt etwas (Modell weg, Rechnen scheitert), geht es still zu Google zurück.
 */
import {
  freigeben,
  freigebenImHintergrund,
  geraetErkennung,
  type ErkennungsLauf,
} from '../../familienbuero/sprachkern/spracherkennung.mjs';
import { mikroErlaubnis } from '../../familienbuero/sprachkern/modellablage.mjs';
import { googleHoeren, googleMoeglich, sprachfensterEinrichten } from './google';
import { WEITER_SPEICHER, standLesen, wahl, wegJetzt } from './erkennung';
import { androidDiktat, androidHoeren, androidMoeglich } from './android-diktat';
import { androidMikrofon, mikrofonVorschalten } from './mikrofon';

export type Phase = '' | 'hoert' | 'laedt' | 'erkennt';
export interface DiktatHandlungen {
  beiText(text: string): void;
  beiPhase(p: Phase): void;
  /** fehler: Kennung (not-allowed, audio-capture, nicht-da, geraet …); leer = normal beendet. */
  beiEnde(fehler?: string): void;
}

/** Gibt es überhaupt einen Weg? (Google da, oder eine Stufe gewählt.) */
export function diktatMoeglich(win: Window = window): boolean {
  sprachfensterEinrichten(win);
  return googleMoeglich(win) || androidMoeglich(win) || wahl().weg === 'geraet';
}

let hintergrund = false;

export async function diktieren(
  sprache: string,
  h: DiktatHandlungen,
  win: Window = window,
): Promise<{ stopp(): void }> {
  sprachfensterEinrichten(win);
  const s = await standLesen();
  const weg = wegJetzt(sprache, s, win);
  if (weg === 'android')
    return androidHoeren(sprache, { beiText: h.beiText, beiEnde: h.beiEnde }, win, androidMikrofon());
  if (weg === 'google') return googleHoeren(sprache, { beiText: h.beiText, beiEnde: h.beiEnde }, win);
  mikrofonVorschalten(win);
  // Android-App mit gewähltem Bluetooth-/USB-Mikrofon: für die Dauer des Diktats dorthin leiten.
  const P = androidDiktat(win);
  const mik = androidMikrofon();
  const umleiten = !!(P?.mikrofonSetzen && mik > 0);
  if (umleiten) await Promise.resolve(P!.mikrofonSetzen!({ id: mik })).catch(() => undefined);
  const zurueck = (): void => {
    if (umleiten) void Promise.resolve(P!.mikrofonLoesen?.()).catch(() => undefined);
  };
  const ende = h.beiEnde;
  h = { ...h, beiEnde: (f) => (zurueck(), ende(f)) };

  if (!(await mikroErlaubnis({ wo: 'editor', schluessel: WEITER_SPEICHER, vorher: freigeben }))) {
    h.beiEnde('not-allowed');
    return { stopp() {} };
  }
  if (!hintergrund) {
    // Ist die App im Hintergrund, kommt das Modell aus dem Arbeitsspeicher (die Dateien bleiben).
    hintergrund = true;
    freigebenImHintergrund(win.document);
  }
  const Klasse = geraetErkennung({ stufe: wahl().stufe, beiPhase: (p) => h.beiPhase(p) });
  let aus = false;
  let lauf: ErkennungsLauf | null = null;
  let google: { stopp(): void } | null = null;
  const naechster = (): void => {
    const r = new Klasse();
    lauf = r;
    r.lang = sprache;
    let fehler = '';
    r.onresult = (e) => {
      const t = e.results[0]?.[0]?.transcript?.trim();
      if (t) h.beiText(t);
    };
    r.onerror = (e) => {
      if (e.error !== 'no-speech') fehler = e.error;
    };
    r.onend = () => {
      if (aus) return;
      if (fehler === 'geraet' && googleMoeglich(win)) {
        // Whisper ging nicht (fail-soft): weiter mit Google.
        google = googleHoeren(sprache, { beiText: h.beiText, beiEnde: h.beiEnde }, win);
        return;
      }
      if (fehler) {
        aus = true;
        h.beiEnde(fehler);
        return;
      }
      naechster();
    };
    r.start();
  };
  naechster();
  return {
    stopp() {
      if (google) {
        google.stopp();
        return;
      }
      if (aus) return;
      aus = true;
      // Laufende Aufnahme beenden: was gesprochen wurde, wird noch erkannt und eingefügt.
      const r = lauf;
      if (r) {
        const ende = r.onend;
        r.onend = () => {
          ende?.();
          h.beiEnde();
        };
        r.onresult = (e) => {
          const t = e.results[0]?.[0]?.transcript?.trim();
          if (t) h.beiText(t);
        };
        r.stop();
      } else h.beiEnde();
    },
  };
}
