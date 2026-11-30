/**
 * Familienbüro Pro: der EINE Weg zur Erkennung „Google“ -- das Mikrofon im Editor und das Testfeld gehen beide hier
 * durch (Mixarium 30.11.2026: im Testfeld hörte eine eigene Erkennung am Tablet nichts, das Diktat schon).
 *
 * Browser (Chrome, Edge): die Spracherkennung des Browsers (Ton geht zu Google). Sie hört, bis „Fertig“ getippt wird;
 * endet sie von selbst (Atempause), startet sie neu.
 * Android-App: die WebView hat keine Spracherkennung. Dort hört das Sprachfenster des Systems zu (Plugin „ProSpeech“,
 * handy/vorlagen/SprachfensterPlugin.java) -- einmal je Tipp, die App nimmt dabei nichts selbst auf.
 */

interface Treffer {
  isFinal?: boolean;
  [index: number]: { transcript: string };
}
interface Lauf {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  oneShot?: boolean;
  onresult: ((e: { resultIndex?: number; results: ArrayLike<Treffer> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type LaufKlasse = new () => Lauf;

interface ProSpeech {
  listen(o: { language: string; prompt?: string }): Promise<{ text?: string; cancelled?: boolean }>;
}
interface CapacitorFenster {
  Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { ProSpeech?: ProSpeech } };
  SpeechRecognition?: LaufKlasse;
  webkitSpeechRecognition?: LaufKlasse;
}

/** In der Android-App: das Sprachfenster des Systems an die Stelle der Spracherkennung des Browsers setzen. */
export function sprachfensterEinrichten(win: Window = window): boolean {
  const w = win as unknown as CapacitorFenster;
  const P = w.Capacitor?.Plugins?.ProSpeech;
  if (!w.Capacitor?.isNativePlatform?.() || !P?.listen) return false;
  class Sprachfenster implements Lauf {
    lang = 'de-DE';
    continuous = false;
    interimResults = false;
    oneShot = true;
    onresult: Lauf['onresult'] = null;
    onerror: Lauf['onerror'] = null;
    onend: Lauf['onend'] = null;
    private aus = false;
    start(): void {
      this.aus = false;
      const sprache = /^[a-z]{2}-[A-Z]{2}$/.test(this.lang) ? this.lang : 'de-DE';
      P!
        .listen({ language: sprache, prompt: sprache.startsWith('de') ? 'Jetzt sprechen' : 'Speak now' })
        .then((r) => {
          if (this.aus) return;
          const t = (r?.text || '').trim();
          if (t) this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] });
          else this.onerror?.({ error: 'no-speech' });
          this.onend?.();
        })
        .catch((f: { code?: string; message?: string }) => {
          if (this.aus) return;
          const c = String(f?.code || f?.message || '');
          this.onerror?.({
            error: /UNAVAILABLE/.test(c) ? 'audio-capture' : /BUSY/.test(c) ? 'aborted' : 'not-allowed',
          });
          this.onend?.();
        });
    }
    stop(): void {
      this.aus = true;
      this.onend?.();
    }
    abort(): void {
      this.stop();
    }
  }
  w.SpeechRecognition = Sprachfenster;
  w.webkitSpeechRecognition = Sprachfenster;
  return true;
}

function klasse(win: Window): LaufKlasse | undefined {
  const w = win as unknown as CapacitorFenster;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
export const googleMoeglich = (win: Window = window): boolean => typeof klasse(win) === 'function';

export interface GoogleHandlungen {
  /** Ein fertig erkannter Abschnitt. */
  beiText(text: string): void;
  /** Zu Ende (getippt oder Fehler). fehler: Kennung der Spracherkennung, z. B. 'not-allowed'. */
  beiEnde(fehler?: string): void;
}

/** Hört mit Google zu, bis stopp() kommt. Zurück: { stopp }. */
export function googleHoeren(sprache: string, h: GoogleHandlungen, win: Window = window): { stopp(): void } {
  const K = klasse(win);
  if (!K) {
    h.beiEnde('nicht-da');
    return { stopp() {} };
  }
  let gestoppt = false;
  let fehler = '';
  let lauf: Lauf | null = null;
  const neu = (): void => {
    const r = new K();
    lauf = r;
    r.lang = sprache;
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex ?? 0; i < e.results.length; i++) {
        const t = e.results[i];
        if (t && t.isFinal !== false && t[0]?.transcript?.trim()) h.beiText(t[0].transcript.trim());
      }
    };
    r.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') fehler = e.error;
    };
    r.onend = () => {
      // Das Sprachfenster (oneShot) hört einmal; die Browser-Erkennung endet bei einer Pause: dann weiter, bis „Fertig“.
      if (!gestoppt && !fehler && !r.oneShot) {
        try {
          neu();
          return;
        } catch {
          // Neustart geht nicht: Ende.
        }
      }
      gestoppt = true;
      h.beiEnde(fehler || undefined);
    };
    r.start();
  };
  try {
    neu();
  } catch {
    h.beiEnde('nicht-da');
  }
  return {
    stopp() {
      if (gestoppt) return;
      gestoppt = true;
      try {
        lauf?.stop();
      } catch {
        h.beiEnde();
      }
    },
  };
}
