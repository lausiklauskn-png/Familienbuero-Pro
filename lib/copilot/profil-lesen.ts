// Familienbüro Pro: „Meine Angaben“ lesen (verschlossen mit dem Geheimnis dieses Geräts). Gemeinsam für den Co-Piloten (bruecke.ts) und
// die Maske im PDF-Teil (ki-maske-klon.ts).
import { auf, istPaket } from '../kikern/schluessel';
import type { MaskeTeile } from './bruecke';

export const GERAET = 'fb-ki-geraet-v1';
export const PROFIL = 'fb-ki-profil-v1';
/** Beiseitegelegte Angaben, die sich nicht öffnen ließen: verschlossen wie sie waren, die neueste zuerst. */
export const PROFIL_KOPIE = 'fb-ki-profil-kopie-v1';

const lesen = (speicher: Pick<Storage, 'getItem'>, k: string): unknown => {
  try {
    return JSON.parse(speicher.getItem(k) || 'null');
  } catch {
    return null;
  }
};
/** Gespeichert, aber nicht zu öffnen. Das ist nicht „nichts gespeichert“: ohne die eigenen Namen ginge zu viel lesbar hinaus. */
export const PROFIL_ZU = 'Deine gespeicherten Angaben lassen sich nicht lesen. Es geht nichts hinaus.';
export class ProfilZu extends Error {
  constructor() {
    super(PROFIL_ZU);
    this.name = 'ProfilZu';
  }
}
/** `null`: nichts gespeichert. Wirft `ProfilZu`, wenn etwas da ist, sich aber nicht öffnen lässt. */
export async function profilLesen(speicher: Pick<Storage, 'getItem'>, m: MaskeTeile): Promise<unknown | null> {
  return oeffnen(speicher, m, speicher.getItem(PROFIL));
}
/** Die beiseitegelegten Fassungen, so wie sie gespeichert waren. */
export function kopienLesen(speicher: Pick<Storage, 'getItem'>): string[] {
  const l = lesen(speicher, PROFIL_KOPIE);
  return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : [];
}
export async function oeffnen(
  speicher: Pick<Storage, 'getItem'>,
  m: MaskeTeile,
  roh: string | null,
): Promise<unknown | null> {
  if (roh === null || roh === 'null') return null;
  const paket = lesen({ getItem: () => roh }, PROFIL),
    hex = lesen(speicher, GERAET);
  if (!istPaket(paket) || typeof hex !== 'string' || !/^[0-9a-f]{64}$/.test(hex)) throw new ProfilZu();
  try {
    return m.profil.ausText(await auf(hex, 'profil', paket));
  } catch {
    throw new ProfilZu();
  }
}
