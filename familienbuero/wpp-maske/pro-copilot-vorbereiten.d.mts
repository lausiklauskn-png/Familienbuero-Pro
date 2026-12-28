// Typen des Familienbüros zur byte-gleich übernommenen Datei daneben (nur, was hier benutzt wird).
type Merke = (wert: string, art: string) => string;
export function ebnen(t: unknown): string;
export function dateiNamen(t: string, merke: Merke): string;
export function geklebteNamen(t: string, namen: string[], merke: Merke): string;
export function nummernFinden(t: string, merke: Merke): string;
export function werteVerdecken(t: string, werte: Array<{ wert: string; art: string }>, merke: Merke): string;
export function istFirma(name: string, personen?: string[]): boolean;
export function namenAusBeschriftung(text: string, merke: Merke): string;
export function nameUnterFeld(text: string, merke: Merke): string;
export function nurTitel(x: string): boolean;
export function nieName(x: string): boolean;
export function titelWort(x: string): boolean;
export function nachSchnitt(text: string, o?: { max?: number; vorne?: boolean; hinten?: boolean }): string;
export function istPersoenlich(label: string, typ?: string, wert?: string, heute?: Date): boolean;
export function zeilenAusStuecken(items: unknown[], hochkant?: number): string;
