// Familienbüro Pro: Co-Pilot · Angaben in fremdsprachigen Texten (Messung 22.12.2026: russisch 9 von 11, englisch 6 von 12 lesbar).
// Gefunden wird im gemeinsamen Baustein aus Workflow PDF Pro (familienbuero/wpp-maske/pro-copilot-fremd.mjs, byte-gleich, nie hier
// nachbauen); verdeckt wird im Tor (tor-dicht.ts) wie jede andere Angabe. Hier steht nur die Übersetzung der Funde in Begriffe.
import {
  andereSchrift,
  bekannteFunde,
  fremdeFunde,
  spracheOhneRegeln,
} from '../../familienbuero/wpp-maske/pro-copilot-fremd.mjs';

export interface FremdeAngabe {
  wert: string;
  art: string;
}
/** Namen, Anschriften, Orte, Geburtsdaten, Nummern und Telefon mit fremdem Kennzeichen; dazu schon bekannte Personen in anderer Form
 *  (gebeugt, in Großbuchstaben, lateinisch geschrieben). In einem deutschen Text greifen nur eindeutig fremde Kennwörter. */
export function fremdeAngaben(text: string, bekannte: FremdeAngabe[] = []): FremdeAngabe[] {
  const funde: FremdeAngabe[] = fremdeFunde(text, 'auto');
  // Ein Name in einer Schrift ohne Regeln („王小明“ im deutschen Brief) geht ganz verdeckt hinaus. Ist der ganze Text so geschrieben, wird
  // vorher gefragt (bruecke.ts, ki-maske.ts).
  if (!spracheOhneRegeln(text)) for (const wert of andereSchrift(text)) funde.push({ wert, art: 'NAME' });
  return [...funde, ...bekannteFunde(text, [...bekannte, ...funde])];
}
