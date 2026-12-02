# Brief an die Sitzung der Familienakte: der Co-Pilot wird ein gemeinsamer Baustein mit Pin

Klaus 02.12.2026 (Sitzung Familienbüro): _„Die Quelle soll normalerweise Familienakte sein, aber wenn Familienakte wegfällt, soll die Quelle
jemand anders übernehmen. Das wird noch geklärt.“_ Und auf die Frage, ob der Co-Pilot so übernommen wird: _„Ja, und den Co-Pilot übernehmen.“_

**Das ändert die Entscheidung vom 01.12.2026 („eigener KI-Kern je App“) für die gemeinsamen Teile.** Die Werkzeugliste bleibt je App eigen,
weil jede App andere Dinge kann.

## Heute (gelesen, nicht geraten)

| App               | Co-Pilot-Kern        | Herkunft                                                                                                |
| ----------------- | -------------------- | ------------------------------------------------------------------------------------------------------- |
| Familienakte      | `lib/claudekern/`    | Quelle                                                                                                  |
| Private Brain Pro | `assets/claudekern/` | byte-gleich aus der Familienakte, Pin (`tools/claudekern-nachziehen.mjs`)                               |
| Private Akte      | `src/kikern/`        | Ausgang Familienakte @ `ed73a08`, seitdem eigenständig, ohne Pin                                        |
| Familienbüro      | `lib/kikern/`        | Ausgang Private Akte @ `385d391`, ohne Pin                                                              |
| Maske (alle)      | Familienakte         | schon mit Pin (Familienbüro `bin/maske-nachziehen.mjs`, Private Brain `tools/maskekern-nachziehen.mjs`) |

Private Brain Pro zeigt schon, wie es geht: dort ist der Kern der Familienakte byte-gleich mit Pin.

## Was gemeinsam wird (Vorschlag, mit Klaus abstimmen)

1. **Kern ohne Werkzeuge:** ein Auftrag (Frage durch das Tor, Werkzeuge aufrufen, jedes Stück durch Prüfliste und Maske), Kosten und Grenzen
   (0,50 € je Auftrag, 5 € je Tag, Rückfrage), Schlüssel-Ablage, Anbieter-Stelle (für weitere Anbieter), Protokoll „Was hat Claude gesehen?“.
2. **Fenster:** klein · normal · Vollbild, Gelb = verdeckt, „Wer ist wer?“, Zeile „Offen: …“, Bilder (bis vier), Mikrofon über die
   gemeinsame Spracheingabe (`Familienbuero-Pro/docs/BAUANLEITUNG_SPRACHEINGABE.md`).
3. **Regeln F1–F12** unverändert, dazu der Fund vom 02.12.: **nie „Ort: Text“ in einer Zeile** vor der Maske.

**Je App eigen:** die Werkzeugliste (lesen/vorschlagen), der Ausführer, der Text der Werkzeuge.

## Vorgehen

1. In der Familienakte die gemeinsamen Teile in einen Ordner mit klarer Schnittstelle legen (Kern, Fenster, Stil), ohne app-eigene Werkzeuge.
2. Ein Nachzieh-Werkzeug wie `maske-nachziehen` (Pin: Commit von **main**, SHA-256 je Datei, `--pruefen` im Bau).
3. Die anderen Apps ziehen nach – je App eine eigene Sitzung, Reihenfolge: Private Brain Pro (hat schon den Kern), Familienbüro, Private Akte.
   Abweichungen der Apps vorher sammeln (Familienbüro: Dokument-Werkzeuge, Karten „Bestätigen“; Private Akte: Mail-Werkzeuge, Papierkorb-Stufe).
4. **Ersatzquelle:** offen (Klaus). Bis dahin die Familienakte.

## Startauftrag

```
Repo Meine-Familienakte. Lies CLAUDE.md, dann Familienbuero-Pro/docs/BRIEF_COPILOT-QUELLE-FAMILIENAKTE_2026-12-02.md.
Klaus 02.12.: die Familienakte ist die Quelle des Co-Piloten (gemeinsame Teile: Kern, Fenster, Stil, Regeln F1–F12),
die anderen Apps übernehmen mit Pin wie heute die Maske; die Werkzeugliste bleibt je App eigen.
Zuerst Klaus die Liste der gemeinsamen Teile zeigen und bestätigen lassen, dann den Ordner und das Nachzieh-Werkzeug bauen.
Keine Daten und kein Schlüssel in ein Repo.
```
