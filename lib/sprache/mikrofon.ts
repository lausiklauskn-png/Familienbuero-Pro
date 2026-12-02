/**
 * Familienbüro Pro: Mikrofon wählen (Klaus 02.12.2026: „andere Mikrofone … Mikrofone wählen, das wäre sinnvoll“).
 *
 * Gilt für „Auf dem Gerät“ (Whisper): der Sprachkern nimmt über navigator.mediaDevices.getUserMedia auf, und hier wird
 * die gewählte Geräte-Kennung davor geschaltet -- der Kern (familienbuero/sprachkern/, mit Pin) bleibt unverändert.
 * In der Android-App (Klaus 02.12.2026: Bluetooth-Mikrofon über einen Hub) kommt die Liste vom Plugin „AndroidDiktat“
 * (Bluetooth, USB, Kabel; Android 12+), Kennung „android:<id>“: das Plugin leitet den Ton des Geräts für die Dauer des
 * Diktats dorthin -- für „Android“ und für Whisper. Androids Sprachfenster („Google“) und Google im Browser hören immer
 * das Mikrofon, das das Gerät bzw. Windows vorgibt.
 * Ist das gewählte Mikrofon weg (abgesteckt, Bluetooth aus), nimmt die Aufnahme still das des Geräts.
 */
import { androidDiktat } from './android-diktat';

const ANDROID = 'android:';
/** Die Kennung des Plugins, wenn ein Mikrofon der Android-App gewählt ist, sonst 0. */
export function androidMikrofon(): number {
  const id = mikrofonWahl();
  return id.startsWith(ANDROID) ? Number(id.slice(ANDROID.length)) || 0 : 0;
}
const ART: Record<string, [string, string]> = {
  bluetooth: ['Bluetooth', 'Bluetooth'],
  usb: ['USB', 'USB'],
  kabel: ['Kabel', 'Wired'],
};
export const MIKRO_SPEICHER = 'fb-mikrofon';

export interface Mikrofon {
  id: string;
  name: string;
}

export function mikrofonWahl(): string {
  try {
    return localStorage.getItem(MIKRO_SPEICHER) || '';
  } catch {
    return '';
  }
}
export function mikrofonSichern(id: string): void {
  try {
    if (id) localStorage.setItem(MIKRO_SPEICHER, id);
    else localStorage.removeItem(MIKRO_SPEICHER);
  } catch {
    // Ohne Speicher gilt die Wahl bis zum Schließen.
  }
}

/** Die Mikrofone dieses Geräts. Namen gibt der Browser erst nach einer Mikrofon-Erlaubnis heraus. */
export async function mikrofone(win: Window = window, de = true): Promise<Mikrofon[]> {
  const P = androidDiktat(win);
  if (P?.mikrofone) {
    try {
      const r = await P.mikrofone();
      return (r.mikrofone || []).map((m) => {
        const art = ART[m.art]?.[de ? 0 : 1] || m.art;
        return { id: ANDROID + m.id, name: m.name ? `${art}: ${m.name}` : art };
      });
    } catch {
      return [];
    }
  }
  const md = win.navigator?.mediaDevices;
  if (!md?.enumerateDevices) return [];
  try {
    const alle = await md.enumerateDevices();
    let n = 0;
    return alle
      .filter(
        (d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications',
      )
      .map((d) => ({ id: d.deviceId, name: d.label || `Mikrofon ${++n}` }));
  } catch {
    return [];
  }
}

type Medien = MediaDevices & { __fbMikrofon?: boolean };

/** Schaltet die gewählte Kennung vor jede Mikrofon-Anfrage dieser Seite. Einmal je Fenster. */
export function mikrofonVorschalten(win: Window = window): boolean {
  const md = win.navigator?.mediaDevices as Medien | undefined;
  if (!md || typeof md.getUserMedia !== 'function') return false;
  if (md.__fbMikrofon) return true;
  const original = md.getUserMedia.bind(md);
  md.getUserMedia = async (c?: MediaStreamConstraints): Promise<MediaStream> => {
    const id = mikrofonWahl().startsWith(ANDROID) ? '' : mikrofonWahl();
    const audio = c?.audio;
    if (!id || !audio || (typeof audio === 'object' && audio.deviceId)) return original(c);
    const mit: MediaStreamConstraints = {
      ...c,
      audio: { ...(typeof audio === 'object' ? audio : {}), deviceId: { exact: id } },
    };
    try {
      return await original(mit);
    } catch (e) {
      const name = (e as { name?: string })?.name || '';
      // Das gewählte Mikrofon ist nicht (mehr) da: das des Geräts nehmen.
      if (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'NotReadableError')
        return original(c);
      throw e;
    }
  };
  md.__fbMikrofon = true;
  return true;
}
