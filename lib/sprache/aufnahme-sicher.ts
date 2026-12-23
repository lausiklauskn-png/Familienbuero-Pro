/**
 * Familienbüro Pro: Aufnahme für Whisper („Auf dem Gerät“) mit sicherem Ende (Befund HS-WPP, 22.12.2026; Vorlage Workflow PDF Pro @ a026375).
 *
 * Der gepinnte Sprachkern verschluckt einen Stopp, der kommt, bevor das Mikrofon offen ist: danach geht es auf, bleibt an, und die Aufnahme
 * wird nie fertig. Hier beendet ein früher Stopp sofort (leerer Ton = nichts gehört), und ein Mikrofon, das dann noch aufgeht, wird im selben
 * Augenblick geschlossen. Der Sprachkern bleibt unverändert; ist er an der Quelle behoben, kann diese Datei weg (Probe mikrofon-stopp.test.ts).
 *
 * Dazu (Befund PB, 22.12.2026): Scheitert der Kern, nachdem das Mikrofon offen ist (kein Tonkanal frei), ließ er es an; hier geht es zu.
 * `vorher` läuft vor dem Öffnen (in der Android-App das gewählte Mikrofon einstellen); ein Stopp währenddessen gilt auch.
 */
import { aufnehmen, type Aufnahme } from '../../familienbuero/sprachkern/spracherkennung.mjs';

export function aufnehmenSicher(o: Parameters<typeof aufnehmen>[0] = {}, vorher?: () => Promise<unknown>): Aufnahme {
  const medien = globalThis.navigator?.mediaDevices;
  let zu = false;
  let offen: MediaStream | null = null;
  const schliessen = (s: MediaStream | null): void => s?.getTracks().forEach((t) => t.stop());
  let leer = (): void => {};
  const frueh = new Promise<Awaited<Aufnahme['fertig']>>((gut) => {
    leer = () => gut({ audio: new Float32Array(0), rate: 16000, sek: 0 });
  });
  const kern = aufnehmen({
    ...o,
    medien: medien && {
      getUserMedia: async (c) => {
        const beendet = (): DOMException => new DOMException('beendet', 'AbortError');
        if (vorher) await vorher();
        if (zu) throw beendet();
        const strom = await medien.getUserMedia(c);
        if (zu) {
          schliessen(strom);
          throw beendet();
        }
        offen = strom;
        return strom;
      },
    },
  });
  // Fängt auch den Fehler ab, auf den nach einem frühen Stopp niemand mehr wartet.
  kern.fertig.catch(() => schliessen(offen));
  return {
    fertig: Promise.race([kern.fertig, frueh]),
    stopp() {
      if (zu) return;
      zu = true;
      if (!offen) return leer();
      // Vom Öffnen bis der Kern zuhört vergeht kein Tipp mehr (nur Rückrufe im selben Zug): ab hier endet er richtig.
      kern.stopp();
    },
  };
}
