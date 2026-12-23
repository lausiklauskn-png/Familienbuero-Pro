/**
 * Familienbüro Pro: Spracheingabe -- die Wahl der Erkennung und der Stand der Modelle (Nachtsitzung 01.12.2026).
 *
 * Drei Wege (Bauregel Sage docs/components/21_spracheingabe.md § „Dritter Weg“; Bauanleitung docs/BAUANLEITUNG_SPRACHEINGABE.md):
 *   - Google: die Spracherkennung des Browsers; in der Android-App das Sprachfenster des Systems (google.ts).
 *   - Auf dem Gerät: Whisper aus dem gemeinsamen Sprachkern (familienbuero/sprachkern/, byte-gleich mit Pin).
 *   - Android (Klaus 02.12.2026, nur Android-App): Androids Erkennung ohne Fenster, wie die Tastatur (android-diktat.ts).
 *     Unter Windows gibt es keinen dritten Weg (Klaus: die Spracheingabe von Windows ist zu schlecht).
 * Ab Werk in der Android-App „Android“, sonst Google; „Auf dem Gerät“ gilt erst, wenn eine Stufe da ist. Gemerkt wird je
 * Gerät (localStorage, Schema `fb-…`).
 */
import {
  ABLAGE,
  STUFEN_FOLGE,
  belegt,
  stufeDa,
  wegFuer,
  type Stufe,
} from '../../familienbuero/sprachkern/spracherkennung.mjs';
import {
  WHISPER_ORDNER,
  geladenVon,
  nativAndroid,
  paket,
  paketGroesse,
  vorhanden,
  type Nativ,
} from '../../familienbuero/sprachkern/modellablage.mjs';
import { geraeteSprache, text } from '../../familienbuero/sprachkern/sprache.mjs';
import { androidMoeglich } from './android-diktat';

export const APP_NAME = 'Familienbüro Pro';
export const WAHL_SPEICHER = 'fb-spracherkennung';
export const SPRACHE_SPEICHER = 'fb-diktat-sprache';
/** „Weiter nach der Mikrofon-Erlaubnis“ (modellablage.mjs mikroErlaubnis/weiterNachStart). */
export const WEITER_SPEICHER = 'fb-spracherkennung-weiter';

export type Weg = 'google' | 'geraet' | 'android';

export interface Wahl {
  weg: Weg;
  stufe: Stufe;
  jeSprache: Record<string, string>;
}

/** Sprachen fürs Diktat (Kennung der Spracherkennung, Kurzzeichen, Name). */
export const DIKTAT_SPRACHEN: [string, string, string][] = [
  ['de-DE', 'DE', 'Deutsch'],
  ['en-GB', 'EN', 'English'],
  ['fr-FR', 'FR', 'Français'],
  ['es-ES', 'ES', 'Español'],
  ['it-IT', 'IT', 'Italiano'],
  ['pt-PT', 'PT', 'Português'],
  ['pl-PL', 'PL', 'Polski'],
  ['tr-TR', 'TR', 'Türkçe'],
  ['ru-RU', 'RU', 'Русский'],
  ['uk-UA', 'UK', 'Українська'],
];

/** Sprache der Oberfläche: Deutsch auf deutschen Geräten, sonst Englisch. */
export function ui(): string {
  return geraeteSprache() === 'de' ? 'de' : 'en';
}
export const L = (de: string, en: string): string => text(ui(), de, en);

function lesen<T>(schluessel: string, vorgabe: T): T {
  try {
    const wert = localStorage.getItem(schluessel);
    return wert ? (JSON.parse(wert) as T) : vorgabe;
  } catch {
    return vorgabe;
  }
}
function schreiben(schluessel: string, wert: unknown): void {
  try {
    localStorage.setItem(schluessel, JSON.stringify(wert));
  } catch {
    // Ohne Speicher gilt die Wahl bis zum Schließen.
  }
}

export function wahl(): Wahl {
  const w = lesen<Partial<Wahl>>(WAHL_SPEICHER, {});
  return {
    weg:
      w.weg === 'geraet' || w.weg === 'android' || w.weg === 'google'
        ? w.weg
        : androidMoeglich()
          ? 'android'
          : 'google',
    stufe: (STUFEN_FOLGE as string[]).includes(String(w.stufe)) ? (w.stufe as Stufe) : 'mittel',
    jeSprache: w.jeSprache && typeof w.jeSprache === 'object' ? w.jeSprache : {},
  };
}
/** Hat die Person „Android“ selbst gewählt (nicht nur die Vorgabe)? Dann wechselt die App nie von sich aus zu Google. */
export function androidGewaehlt(): boolean {
  try {
    return (JSON.parse(localStorage.getItem(WAHL_SPEICHER) || 'null') as { weg?: unknown } | null)?.weg === 'android';
  } catch {
    return false;
  }
}
export function wahlSichern(w: Wahl): void {
  schreiben(WAHL_SPEICHER, w);
}

/** Gewählte Diktatsprache; ab Werk die des Geräts, sonst Deutsch. */
export function diktatSprache(): string {
  const gemerkt = lesen<string>(SPRACHE_SPEICHER, '');
  if (DIKTAT_SPRACHEN.some(([c]) => c === gemerkt)) return gemerkt;
  const geraet = (navigator.language || 'de').slice(0, 2).toLowerCase();
  return DIKTAT_SPRACHEN.find(([c]) => c.startsWith(geraet + '-'))?.[0] ?? 'de-DE';
}
export function diktatSpracheSichern(code: string): void {
  schreiben(SPRACHE_SPEICHER, code);
}
export const kurzzeichen = (code: string): string => DIKTAT_SPRACHEN.find(([c]) => c === code)?.[1] ?? code.slice(0, 2);

/** Stand der Modelle: was liegt wo, wie viel Platz. */
export interface Stand {
  nativ: Nativ | null;
  ablage: { gewaehlt: boolean; ort: string };
  da: Record<Stufe, boolean>;
  platz: Record<Stufe, number>;
  von: Partial<Record<Stufe, string>>;
}

let nativ: Nativ | null | undefined;
/** Nur in der Android-App mit dem Plugin „ModellAblage“; sonst null (PWA, Windows: keine Ordnerwahl). */
export function ablageNativ(): Nativ | null {
  if (nativ === undefined) nativ = nativAndroid();
  return nativ;
}

/** Liest den Stand aus dem Speicher und stellt ABLAGE im Kern ein (vor jeder Erkennung aus dem Ordner nötig). */
export async function standLesen(): Promise<Stand> {
  const n = ablageNativ();
  const s: Stand = {
    nativ: n,
    ablage: { gewaehlt: false, ort: '' },
    da: { klein: false, mittel: false, gross: false },
    platz: { klein: 0, mittel: 0, gross: 0 },
    von: {},
  };
  if (n) {
    try {
      const a = await n.stand();
      s.ablage = { gewaehlt: !!a.gewaehlt, ort: a.ort || '' };
    } catch {
      s.ablage.gewaehlt = false;
    }
  }
  ABLAGE.basis = s.ablage.gewaehlt && n ? n.url(WHISPER_ORDNER) + '/' : '';
  ABLAGE.unter = {};
  ABLAGE.groesse = {};
  if (s.ablage.gewaehlt && n) {
    for (const x of STUFEN_FOLGE) {
      const p = paket(x);
      try {
        if ((await vorhanden(n, p)) === 'ja') {
          ABLAGE.unter[x] = p.unter;
          ABLAGE.groesse[x] = paketGroesse(p);
          s.von[x] = await geladenVon(n, p);
        }
      } catch {
        // Ordner nicht lesbar: wie ohne Ablage.
      }
    }
  }
  for (const x of STUFEN_FOLGE) {
    s.da[x] = await stufeDa(x);
    s.platz[x] = s.da[x] ? await belegt(x) : 0;
  }
  // Die gewählte Stufe ist weg (gelöscht, Ordner fehlt): eine andere nehmen oder zurück zu Google.
  const w = wahl();
  if (w.weg === 'geraet' && !s.da[w.stufe]) {
    const ersatz = STUFEN_FOLGE.find((x) => s.da[x]);
    if (ersatz) w.stufe = ersatz;
    else w.weg = 'google';
    wahlSichern(w);
  }
  return s;
}

/** Welcher Weg gilt jetzt für diese Sprache? Ohne geladene Stufe Google; „Android“ nur in der Android-App. */
export function wegJetzt(sprache: string, s: Stand, win: Window = window): Weg {
  const w = wahl();
  // „Android“ nur, wo es das Plugin gibt (Android-App); sonst Google.
  if (w.weg === 'android') return androidMoeglich(win) ? 'android' : 'google';
  return wegFuer(sprache, w, s.da[w.stufe]);
}
