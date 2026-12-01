// Familienbüro Pro: Co-Pilot · der einzige Netzweg zur KI (eigener API-Schlüssel der Person).
// Übernommen aus der Familienakte app/claude-bote.ts @ e86ba09; hier ohne den Internetschalter der Akte.
// Die App ruft den Anbieter direkt an, niemand ruft die App an. Was hinausgeht, baut der Kern (lib/kikern/lauf.ts) und hat
// dort Schleuse und Maske schon hinter sich; hier wird nur gesendet. Der Schlüssel steht in keiner Meldung dieser Datei.
// Ein weiterer Anbieter bekommt hier einen eigenen Boten, der das Nachrichten-Format übersetzt (lib/kikern/anbieter.ts).
import Anthropic from '@anthropic-ai/sdk';
import type { Bote } from '../kikern/lauf';

export type BotenFehlerArt = 'schluessel' | 'recht' | 'tempo' | 'netz' | 'anfrage' | 'dienst';
export class BotenFehler extends Error {
  art: BotenFehlerArt;
  constructor(art: BotenFehlerArt, text: string) {
    super(text);
    this.art = art;
    this.name = 'BotenFehler';
  }
}

export function claudeBote(schluessel: string): Bote {
  const client = new Anthropic({
    apiKey: schluessel,
    // Der Schlüssel gehört der Person und liegt auf ihrem Gerät; die App ist der Client. Darum ist der direkte Aufruf gewollt.
    dangerouslyAllowBrowser: true,
    maxRetries: 2,
    fetch: (url, init) => window.fetch(url, init),
  });
  return {
    async sende(bitte, signal) {
      let nochmal = 0;
      for (;;) {
        try {
          // Strom statt einer einzelnen Antwort: lange Antworten laufen so in keine Zeitgrenze. Gebraucht wird nur das Ende.
          return await client.beta.messages.stream(bitte, { signal }).finalMessage();
        } catch (e) {
          if (signal?.aborted || e instanceof Anthropic.APIUserAbortError) throw new BotenFehler('netz', 'Angehalten.');
          if (e instanceof Anthropic.AuthenticationError)
            throw new BotenFehler(
              'schluessel',
              'Anthropic hat den Schlüssel abgelehnt. Bitte den Schlüssel prüfen oder einen neuen eintragen.',
            );
          if (e instanceof Anthropic.PermissionDeniedError)
            throw new BotenFehler('recht', 'Dieser Schlüssel darf das gewählte Modell nicht benutzen.');
          if (e instanceof Anthropic.RateLimitError)
            throw new BotenFehler(
              'tempo',
              'Anthropic nimmt gerade keine weitere Anfrage an (Grenze des Kontos). Bitte etwas warten.',
            );
          if (e instanceof Anthropic.BadRequestError)
            throw new BotenFehler('anfrage', `Anthropic hat die Anfrage abgewiesen: ${e.message}`);
          if (e instanceof Anthropic.APIConnectionError)
            throw new BotenFehler('netz', 'Anthropic ist gerade nicht erreichbar. Bitte die Verbindung prüfen.');
          if (e instanceof Anthropic.APIError)
            throw new BotenFehler(
              'dienst',
              `Anthropic meldet einen Fehler (${e.status ?? 'ohne Nummer'}). Bitte später noch einmal versuchen.`,
            );
          // Kein Fehler der API: ein Werkzeug-Aufruf kam unlesbar an oder die Verbindung brach mitten im Strom ab.
          if (nochmal++ >= 2)
            throw new BotenFehler('netz', 'Die Antwort kam mehrmals unvollständig an. Bitte noch einmal senden.');
        }
      }
    },
  };
}

/** Der Bote zu einem Anbieter. Heute gibt es einen; ein unbekannter Anbieter bekommt keinen Boten (nie einen fremden). */
export function boteFuer(anbieter: string, schluessel: string): Bote {
  if (anbieter === 'anthropic') return claudeBote(schluessel);
  throw new BotenFehler('anfrage', 'Für diesen Anbieter gibt es in dieser Fassung noch keinen Weg.');
}
