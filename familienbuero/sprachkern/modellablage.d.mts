// Familienbüro Pro: Typen zum gepinnten Sprachkern (die .mjs daneben sind byte-gleich, nie von Hand ändern).
export const WHISPER_ORDNER: string;
export const BEDEUTUNG_ORDNER: string;
export interface Paket {
  art: string;
  ordner: string;
  unter: string;
  name: string;
  modell: string;
  revision: string;
  gross: Record<string, [string, number]>;
  klein: string[];
}
export function paket(art: string): Paket;
export function paketGroesse(p: Paket): number;
export function hfUrl(p: Paket, datei: string, host?: string): string;
export interface Nativ {
  basis: string;
  url(pfad: string): string;
  stand(): Promise<{ gewaehlt?: boolean; ort?: string; binaer?: boolean }>;
  wahl(): Promise<{ ort?: string }>;
}
export function nativAndroid(g?: unknown): Nativ | null;
export function vorhanden(nativ: Nativ, p: Paket): Promise<'ja' | 'nein' | 'falsch'>;
export function holen(
  nativ: Nativ,
  p: Paket,
  o: {
    app: string;
    quelle: (datei: string) => Promise<Response>;
    fortschritt?: (a: number, g: number, t: number) => void;
  },
): Promise<'vorhanden' | 'geladen'>;
export function umziehen(
  nativ: Nativ,
  p: Paket,
  o: { app: string; cache: Cache | null; fortschritt?: (a: number, g: number, t: number) => void },
): Promise<'umgezogen' | 'vorhanden' | 'nichts'>;
export function entfernen(nativ: Nativ, p: Paket, app: string): Promise<void>;
export function eintragen(nativ: Nativ, ordner: string, app: string): Promise<unknown>;
export function andereApps(nativ: Nativ, ordner: string, app: string): Promise<string[]>;
export function geladenVon(nativ: Nativ, p: Paket): Promise<string>;
export class PinFehler extends Error {}
export function mikroErlaubnis(o?: { wo?: string; vorher?: () => void; schluessel?: string }): Promise<boolean>;
export function weiterNachStart(o: { schluessel: string }): { wo: string; zeit: number } | null;
