// Familienbüro Pro: KI-Kern · Anbieter (übernommen aus der Privaten Akte src/kikern/anbieter.ts @ 385d391, siehe HERKUNFT.md)
// Anbieter (Klaus 01.12.2026: „später sollen noch andere Anbieter, nicht nur Claude, über API
// angebunden werden können“). Eine Liste, eine Stelle: Schlüssel-Form, Schlüssel-Seite, Modelle und die Auskunft „EU oder
// nicht“ hängen am Anbieter, nicht am Fenster. Heute steht genau einer darin.
//
// Der Lauf (lauf.ts) spricht intern das Nachrichten-Format von Anthropic (Nachrichten, Werkzeug-Aufrufe, Werkzeug-Ergebnisse).
// Ein weiterer Anbieter bringt einen eigenen Boten mit (Typ `Bote` in lauf.ts), der dieses Format in seines übersetzt und die
// Antwort zurück – Fenster, Werkzeuge, Karten, Maske und Protokoll bleiben, wie sie sind. Seine Preise kommen in kosten.ts
// (PREISE, je Modell), seine Zeile hier in ANBIETER. Reine Daten: kein Netz, kein DOM.
import { SCHLUESSEL_SEITE, schluesselForm } from './schluessel';
import { MODELL_VORGABE } from './kosten';

export type SchluesselUrteil = { ok: true; wert: string } | { ok: false; grund: string };
export type Anbieter = {
  id: string;
  /** Wie die KI im Fenster heißt („Direkt mit Claude“). */
  name: string;
  /** Wer dahintersteht – für den Hinweis beim Eintragen des Schlüssels. */
  firma: string;
  /** Sitzt der Anbieter in der EU? Wenn nicht, bestätigt die Person das einmal beim Schlüssel. */
  eu: boolean;
  /** Seite, auf der man einen Schlüssel anlegt. */
  schluesselSeite: string;
  /** Prüft nur die Form des Schlüssels; die Meldung nennt ihn nie. */
  schluesselForm: (roh: string) => SchluesselUrteil;
  modelle: Array<{ id: string; name: string; hinweis: string }>;
  /** Modell ab Werk (eine id aus `modelle`). */
  vorgabe: string;
};

export const ANBIETER: Anbieter[] = [
  {
    id: 'anthropic',
    name: 'Claude',
    firma: 'Anthropic',
    eu: false,
    schluesselSeite: SCHLUESSEL_SEITE,
    schluesselForm,
    modelle: [
      { id: 'claude-opus-5-5', name: 'Opus 5.5', hinweis: 'gründlich' },
      { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5', hinweis: 'ausgewogen' },
      { id: 'claude-haiku-5-5', name: 'Haiku 5.5', hinweis: 'günstig' },
    ],
    vorgabe: MODELL_VORGABE,
  },
];
export const ANBIETER_VORGABE = ANBIETER[0].id;
/** Der Anbieter zu einer Kennung; alles Unbekannte fällt auf den ersten (nie auf „keinen“). */
export const anbieterVon = (id: unknown): Anbieter => ANBIETER.find((a) => a.id === id) || ANBIETER[0];
/** Beschriftung eines Modells in der Auswahl: „Opus 5.5 · gründlich“. */
export const modellText = (m: { name: string; hinweis: string }) => `${m.name} · ${m.hinweis}`;
