// Familienbüro Pro: Typen zum gepinnten Sprachkern (die .mjs daneben sind byte-gleich, nie von Hand ändern).
export type Stufe = 'klein' | 'mittel' | 'gross';
export const TRANSFORMERS_URL: string;
export const STUFEN: Record<Stufe, { modell: string; revision: string; dateien: Record<string, [string, number]> }>;
export const STUFEN_FOLGE: Stufe[];
export function stufenName(stufe: string, sprache?: string): string;
export function ladeGroesse(stufe: string): number;
export function mb(byte: number): number;
export type Urteil = 'passt' | 'knapp' | 'zu-wenig' | 'unbekannt';
export function speicherUrteil(stufe: string, gb: number | null): Urteil;
export function urteilText(urteil: Urteil, gb: number | null, sprache?: string): string;
export function wegFuer(
  sprache: string,
  wahl?: { weg?: string; jeSprache?: Record<string, string> },
  geladen?: boolean,
): 'google' | 'geraet';
export function istStille(audio: Float32Array, rate?: number, schwelle?: number): boolean;
export function trefferquote(
  soll: string,
  ist: string,
  sprache?: string,
): { quote: number; fehler: number; woerter: number; getroffen: number };
export function probesatz(sprache?: string, n?: number, art?: string): string;
export const QUELLE: { host: string };
export const ABLAGE: { basis: string; unter: Record<string, string>; groesse: Record<string, number> };
export function stufeDa(stufe: string, cs?: CacheStorage): Promise<boolean>;
export function belegt(stufe: string, cs?: CacheStorage): Promise<number>;
export function stufeLoeschen(stufe: string, cs?: CacheStorage): Promise<void>;
export function rechenStand(): { worker: boolean; kerne: number; isoliert: boolean; geteilt?: boolean };
export function freigeben(): void;
export function geladeneStufe(): string | null;
export function stufeLaden(
  stufe: string,
  o?: { fortschritt?: (anteil: number, geladen: number, gesamt: number) => void; url?: string; arbeiter?: boolean },
): Promise<unknown>;
export function erkenne(
  audio16k: Float32Array,
  o?: { stufe?: string; sprache?: string; url?: string },
): Promise<{ text: string; ms: number; stille: boolean }>;
export function freigebenImHintergrund(doc?: Document): () => void;
export interface Aufnahme {
  fertig: Promise<{ audio: Float32Array; rate: number; sek: number }>;
  stopp(): void;
}
export function aufnehmen(o?: {
  maxSek?: number;
  stilleEnde?: number;
  beiPegel?: (p: number) => void;
  medien?: Pick<MediaDevices, 'getUserMedia'>;
}): Aufnahme;
export interface ErkennungsLauf {
  lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string; message?: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export function geraetErkennung(o?: {
  stufe?: string;
  beiArbeit?: (an: boolean) => void;
  beiPhase?: (p: '' | 'hoert' | 'laedt' | 'erkennt') => void;
  url?: string;
  aufnahme?: typeof aufnehmen;
}): new () => ErkennungsLauf;
