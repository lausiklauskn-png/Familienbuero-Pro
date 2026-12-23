// Familienbüro Pro: „Meine Angaben“ lesen (verschlossen mit dem Geheimnis dieses Geräts). Gemeinsam für den Co-Piloten (bruecke.ts) und
// die Maske im PDF-Teil (ki-maske-klon.ts).
import { auf, istPaket } from '../kikern/schluessel';
import type { MaskeTeile } from './bruecke';

export const GERAET = 'fb-ki-geraet-v1';
export const PROFIL = 'fb-ki-profil-v1';

const lesen = (speicher: Pick<Storage, 'getItem'>, k: string): unknown => {
  try {
    return JSON.parse(speicher.getItem(k) || 'null');
  } catch {
    return null;
  }
};
export async function profilLesen(speicher: Pick<Storage, 'getItem'>, m: MaskeTeile): Promise<unknown | null> {
  const paket = lesen(speicher, PROFIL),
    hex = lesen(speicher, GERAET);
  if (!istPaket(paket) || typeof hex !== 'string' || !/^[0-9a-f]{64}$/.test(hex)) return null;
  try {
    return m.profil.ausText(await auf(hex, 'profil', paket));
  } catch {
    return null;
  }
}
