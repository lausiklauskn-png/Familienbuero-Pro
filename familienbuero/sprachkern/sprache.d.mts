// Familienbüro Pro: Typen zum gepinnten Sprachkern (die .mjs daneben sind byte-gleich, nie von Hand ändern).
export const SPRACHEN: [string, string][];
export function geraeteSprache(nav?: Navigator): string;
export function text(code: string, de: string, en?: string): string;
export function fuelle(muster: string, ...werte: unknown[]): string;
export function gebiet(code: string): string;
