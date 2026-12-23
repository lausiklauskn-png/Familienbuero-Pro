// Typen des Familienbüros zur byte-gleich übernommenen Datei daneben (nur, was hier benutzt wird).
interface Fund {
  wert: string;
  art: string;
}
export function fremdeFunde(text: string, von?: string): Fund[];
export function bekannteFunde(text: string, bekannte: Fund[]): Fund[];
export function andereSchrift(text: string): string[];
export function spracheOhneRegeln(text: string): string;
