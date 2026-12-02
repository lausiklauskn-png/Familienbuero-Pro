// Familienbüro Pro: Typen für bin/maske-nachziehen.mjs (für die Proben).
export const ZIEL: string;
export const PINS: string;
export const EINSTIEGE: string[];
export const DAZU: Record<string, string>;
export function importe(text: string): string[];
export function pruefen(
  ordner?: string,
  pins?: { commit: string; probe?: boolean; dateien: Record<string, string> },
): string[];
