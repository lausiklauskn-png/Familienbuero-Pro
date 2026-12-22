/**
 * Familienbüro Pro: Aufnahme für Whisper („Auf dem Gerät“) mit sicherem Ende (Befund HS-WPP, 22.12.2026; Vorlage Workflow PDF Pro @ a026375).
 *
 * Der gepinnte Sprachkern verschluckt einen Stopp, der kommt, bevor das Mikrofon offen ist: danach geht es auf, bleibt an, und die Aufnahme
 * wird nie fertig. Hier beendet ein früher Stopp sofort (leerer Ton = nichts gehört), und ein Mikrofon, das dann noch aufgeht, wird im selben
 * Augenblick geschlossen. Der Sprachkern bleibt unverändert; ist er an der Quelle behoben, kann diese Datei weg (Probe mikrofon-stopp.test.ts).
 */
import { aufnehmen, type Aufnahme } from '../../familienbuero/sprachkern/spracherkennung.mjs';

export function aufnehmenSicher(o: Parameters<typeof aufnehmen>[0] = {}): Aufnahme {
  const medien = globalThis.navigator?.mediaDevices;
  let zu = false;
  let offen = false;
  let leer = (): void => {};
  const vorher = new Promise<Awaited<Aufnahme['fertig']>>((gut) => {
    leer = () => gut({ audio: new Float32Array(0), rate: 16000, sek: 0 });
  });
  const kern = aufnehmen({
    ...o,
    medien: medien && {
      getUserMedia: async (c) => {
        const strom = await medien.getUserMedia(c);
        if (zu) {
          strom.getTracks().forEach((t) => t.stop());
          throw new DOMException('beendet', 'AbortError');
        }
        offen = true;
        return strom;
      },
    },
  });
  kern.fertig.catch(() => {}); // nach einem frühen Stopp wartet niemand mehr darauf
  return {
    fertig: Promise.race([kern.fertig, vorher]),
    stopp() {
      if (zu) return;
      zu = true;
      if (!offen) return leer();
      // Vom Öffnen bis der Kern zuhört vergeht kein Tipp mehr (nur Rückrufe im selben Zug): ab hier endet er richtig.
      kern.stopp();
    },
  };
}
