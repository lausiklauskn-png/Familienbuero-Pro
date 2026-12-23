/**
 * Familienbüro Pro: Erkennung „Android“ (Klaus 02.12.2026) -- die Spracherkennung von Android ohne Fenster, wie die
 * Spracheingabe der Tastatur: sie hört weiter, bis „Fertig“ getippt wird, Pausen sind erlaubt. Nur in der Android-App
 * (Plugin „AndroidDiktat“, handy/vorlagen/AndroidDiktatPlugin.java.vorlage). Unter Windows und im Browser gibt es sie nicht.
 * Bauanleitung für die anderen Apps: docs/BAUANLEITUNG_SPRACHEINGABE.md.
 */

interface Abo {
  remove(): Promise<void> | void;
}
export interface AndroidDiktatPlugin {
  verfuegbar(): Promise<{ da?: boolean }>;
  start(o: { language: string; mikrofon?: number }): Promise<unknown>;
  stop(): Promise<unknown>;
  mikrofone?(): Promise<{ mikrofone?: Array<{ id: number; art: string; name?: string }>; waehlbar?: boolean }>;
  mikrofonSetzen?(o: { id: number }): Promise<{ ok?: boolean }>;
  mikrofonLoesen?(): Promise<unknown>;
  addListener(ereignis: 'teil', f: (d: { text?: string; fertig?: boolean }) => void): Promise<Abo> | Abo;
  addListener(ereignis: 'zustand', f: (d: { hoert?: boolean }) => void): Promise<Abo> | Abo;
  addListener(ereignis: 'ende', f: (d: { fehler?: string }) => void): Promise<Abo> | Abo;
}
interface CapFenster {
  Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { AndroidDiktat?: AndroidDiktatPlugin } };
}

/** Das Plugin, wenn diese Seite in der Android-App läuft und es angemeldet ist. */
export function androidDiktat(win: Window = window): AndroidDiktatPlugin | null {
  const w = win as unknown as CapFenster;
  const P = w.Capacitor?.Plugins?.AndroidDiktat;
  return w.Capacitor?.isNativePlatform?.() && P && typeof P.start === 'function' ? P : null;
}
export const androidMoeglich = (win: Window = window): boolean => androidDiktat(win) !== null;

export interface AndroidHandlungen {
  /** Ein fertiger Abschnitt. */
  beiText(text: string): void;
  /** Was gerade gehört wird (noch nicht fertig). */
  beiTeil?(text: string): void;
  /** Zu Ende (getippt oder Fehler). fehler: not-allowed, audio-capture, network, nicht-da, keine-antwort (Dienst schweigt), language-not-supported … */
  beiEnde(fehler?: string): void;
}

const CODE: Record<string, string> = {
  DIKTAT_NOT_ALLOWED: 'not-allowed',
  DIKTAT_UNAVAILABLE: 'nicht-da',
  DIKTAT_BAD_INPUT: 'language-not-supported',
};

/** Zählt die Diktate: ein verspäteter Halt des alten darf das neue nicht beenden. */
let dran = 0;

/**
 * Hört mit Androids Erkennung zu, bis stopp() kommt. Ein Stopp, bevor sie läuft (Android fragt nach der Erlaubnis, das gewählte Mikrofon
 * wird eingestellt), kannten Plugins bis 0.1.18 nicht: kein Ende, und danach finge es doch noch an. Darum endet es hier sofort, und was
 * dann noch anfängt, wird gleich beendet.
 */
export function androidHoeren(
  sprache: string,
  h: AndroidHandlungen,
  win: Window = window,
  mikrofon = 0,
): { stopp(): void } {
  const P = androidDiktat(win);
  if (!P) {
    h.beiEnde('nicht-da');
    return { stopp() {} };
  }
  const meins = ++dran;
  let zu = false;
  let laeuft = false;
  const abos: Array<Promise<Abo> | Abo> = [];
  const aufraeumen = (): void => {
    for (const a of abos) void Promise.resolve(a).then((x) => x?.remove?.());
    abos.length = 0;
  };
  const ende = (fehler?: string): void => {
    if (zu) return;
    zu = true;
    aufraeumen();
    h.beiEnde(fehler || undefined);
  };
  abos.push(
    P.addListener('teil', (d) => {
      const t = (d?.text || '').trim();
      if (!t || zu) return;
      if (d.fertig) h.beiText(t);
      else h.beiTeil?.(t);
    }),
    P.addListener('ende', (d) => ende(d?.fehler || undefined)),
  );
  const sp = /^[a-z]{2}-[A-Z]{2}$/.test(sprache) ? sprache : 'de-DE';
  Promise.resolve(P.start({ language: sp, ...(mikrofon > 0 ? { mikrofon } : {}) })).then(
    () => {
      laeuft = true;
      if (zu && meins === dran) Promise.resolve(P.stop()).catch(() => undefined);
    },
    (f: { code?: string; message?: string }) => ende(CODE[String(f?.code || '')] || 'nicht-da'),
  );
  return {
    stopp() {
      if (zu) return;
      if (!laeuft) ende();
      Promise.resolve(P.stop()).catch(() => ende());
    },
  };
}
