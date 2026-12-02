// Familienbüro Pro: KI-Kern · Schlüssel und verschlüsselte Ablage auf dem Gerät.
// Übernommen aus der Privaten Akte src/kikern/schluessel.ts @ 385d391 (siehe HERKUNFT.md); nur das Format der Ablage ist ein eigenes.
// Der API-Schlüssel des Nutzers ist ein bezahlter Zugang. Er wird nie im Klartext abgelegt und steht in keiner Meldung.
// Verschlüsselt wird mit AES-GCM-256; der Schlüssel dafür ist per HKDF aus einem Geheimnis abgeleitet, das die App hereinreicht
// (im Familienbüro ein Geheimnis dieses Geräts im Speicher der App: ein Eintrag gilt für Schreiben, Tabellen und Folien –
// Klaus 01.12.2026: „einmal eingeben wäre am besten“). Reine Rechnung ohne DOM und ohne Netz.

export const SCHLUESSEL_FORMAT = 'familyprojekt-ki-ablage-familienbuero';
/** Direkt zur Seite, auf der man einen Schlüssel anlegt (Klaus 01.12.2026: „wie bei meinem Rezeptbuch … immer wichtig“). */
export const SCHLUESSEL_SEITE = 'https://console.anthropic.com/settings/keys';
export type Paket = { format: typeof SCHLUESSEL_FORMAT; v: 1; zweck: string; k: string; iv: string; daten: string };

const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('Verschlüsselung ist in dieser Umgebung nicht verfügbar.');
  return s;
};
const unhex = (s: string) => Uint8Array.from(s.match(/../g) || [], (h) => parseInt(h, 16));
const b64 = (b: ArrayBuffer | Uint8Array) => {
  let s = '';
  for (const x of new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const text = new TextEncoder();

/** Prüft nur die Form. Ob der Schlüssel gilt, weiß allein die API. Die Meldung nennt den Schlüssel nie. */
export function schluesselForm(roh: string): { ok: true; wert: string } | { ok: false; grund: string } {
  const s = String(roh || '').trim();
  if (!s) return { ok: false, grund: 'Das Feld ist leer.' };
  if (/\s/.test(s))
    return {
      ok: false,
      grund: 'Im Schlüssel stehen Leerzeichen oder Zeilenumbrüche. Bitte nur den Schlüssel einfügen.',
    };
  if (!s.startsWith('sk-ant-')) return { ok: false, grund: 'Ein Schlüssel von Anthropic beginnt mit „sk-ant-“.' };
  if (s.length < 40 || s.length > 400)
    return { ok: false, grund: 'Die Länge passt nicht zu einem Schlüssel von Anthropic.' };
  if (!/^[A-Za-z0-9_-]+$/.test(s))
    return { ok: false, grund: 'Im Schlüssel stehen Zeichen, die dort nicht vorkommen.' };
  return { ok: true, wert: s };
}

/** Für die Anzeige: nur die letzten vier Zeichen. */
export const schluesselEnde = (s: string) => `… ${s.slice(-4)}`;

async function ableiten(geheimHex: string, zweck: string): Promise<CryptoKey> {
  if (!/^[0-9a-f]{64}$/i.test(geheimHex)) throw new Error('Das Geheimnis hat nicht die erwartete Form.');
  const basis = await subtle().importKey('raw', unhex(geheimHex), 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: text.encode(SCHLUESSEL_FORMAT), info: text.encode(`${zweck}-v1`) },
    basis,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Verschließt einen Text. `zweck` trennt die Ablagen (Schlüssel, Protokoll); `k` nennt, zu welchem Geheimnis das Paket gehört. */
export async function zu(geheimHex: string, k: string, zweck: string, klartext: string): Promise<Paket> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const daten = await subtle().encrypt(
    { name: 'AES-GCM', iv, additionalData: text.encode(`${zweck}|${k}`) },
    await ableiten(geheimHex, zweck),
    text.encode(klartext),
  );
  return { format: SCHLUESSEL_FORMAT, v: 1, zweck, k, iv: b64(iv), daten: b64(daten) };
}

export const istPaket = (d: unknown): d is Paket => {
  const p = d as Partial<Paket> | null;
  return Boolean(
    p &&
    p.format === SCHLUESSEL_FORMAT &&
    p.v === 1 &&
    typeof p.zweck === 'string' &&
    typeof p.k === 'string' &&
    typeof p.iv === 'string' &&
    typeof p.daten === 'string',
  );
};

/** Öffnet ein Paket. Falsches Geheimnis, falscher Zweck oder ein verändertes Paket: Fehler, nie ein halber Text. */
export async function auf(geheimHex: string, zweck: string, paket: unknown): Promise<string> {
  if (!istPaket(paket) || paket.zweck !== zweck) throw new Error('Das Paket hat nicht die erwartete Form.');
  const roh = await subtle().decrypt(
    { name: 'AES-GCM', iv: unb64(paket.iv), additionalData: text.encode(`${zweck}|${paket.k}`) },
    await ableiten(geheimHex, zweck),
    unb64(paket.daten),
  );
  return new TextDecoder().decode(roh);
}
