# Abschluss „Ein Arbeitsplatz, zwei Fragen“ – Familienbüro Pro (04.12.2026, Welle A2)

Auftrag: Sitzungskette Klaus 03.12.2026 (`Privat-Brain-Pro/docs/KETTE_2026-12-03_EIN-ARBEITSPLATZ.md`), Zeile „A2, startet danach Welle B“.
Keine Fassung erhöht, nichts veröffentlicht (Stand bleibt 0.1.7 ausgegeben).

## Gebaut

| Punkt                               | Stand                                                                                                                                                                                                                                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arbeitsplatz im Tresor              | Speicher wählen → `Familienbuero/` im Pro-Tresor (am Inhalt gefunden) bzw. in `Family_Projekt_de/` (Android, Web-App, Windows über die Ordnerwahl des Browsers)                                                                                                                         |
| „In den Tresor umziehen“            | Android: Dokumente/Familienbuero (bisheriger Speicherort) und ein früherer Arbeitsplatz werden kopiert, jede Datei geprüft, erst dann umgestellt; alter Ordner bleibt                                                                                                                   |
| Speichern                           | Android nach dem Umzug in den Arbeitsplatz; Web-App/Windows: „Speichern unter“ öffnet im Arbeitsplatz                                                                                                                                                                                   |
| Backup                              | nur Speicher wählen → fester Ordner `Familienbuero-Backup/`, nie im Tresor; Hinweis bei gleichem Datenträger (Android); Auto-Backup einmal am Tag nach dem Speichern (Android)                                                                                                          |
| Einlesen ohne Doppelungen           | Kennung = SHA-256 des Inhalts; nur ergänzen, nie überschreiben, belegter Name → „ (2)“                                                                                                                                                                                                  |
| Fehler aus Private Brain Pro 1.0.67 | gefunden: die Modellablage (Vorlage aus Mein-Mixarium) gab ihre alte Freigabe ungeprüft zurück. Behoben beim Einbau mit `Freigaben.inGebrauch`; das neue Arbeitsplatz-Plugin fragt ebenso. Probe: jede `releasePersistableUriPermission` in allen eingesetzten Java-Dateien ist geprüft |
| ⓘ                                   | Erklärungen der neuen Karte hinter ⓘ, anfangs zu; eine Karte, keine Kästen im Kasten                                                                                                                                                                                                    |
| PWA                                 | gleich mit (Ordnerwahl des Browsers, nur Chromium; ohne sie keine Karte)                                                                                                                                                                                                                |

## Bedarf an anderen Repos (byte-gleiche Bausteine, hier nicht geändert)

1. **Tresor-Paket (Quelle Workflow-PDF-Pro), `Hauptordner.suchen`:** wie schon vom Datei-Organizer notiert – ein `Family_Projekt_de` ohne
   `tresorordner.json` ergibt `ANLEGEN_DARIN`; Vorschlagsname dort `Family-Projekt` statt `Family_Projekt_de`. Das Familienbüro behandelt den festen Namen
   selbst (wie der Datei-Organizer). Für den eigenen Ordner `Familienbuero` gibt es im Paket kein Fach; wird er dort als bekannter App-Ordner geführt, kann
   `imTresor` ihn als „innen“ erkennen (heute prüft das Familienbüro das selbst).
2. **ModellAblage-Vorlage (Quelle Mein-Mixarium `paket/android/ModellAblagePlugin.java.vorlage`):** gibt die alte Freigabe ohne Rückfrage zurück; außerdem
   wird bei einem abgewiesenen Ordner („Whisper-Sprachmodelle“) die alte Freigabe schon vorher zurückgegeben und die neue nicht gespeichert. Hier beim Einbau
   geprüft; die Vorlage braucht eine Stelle für die Prüfung, sonst trägt jede App den Fehler.
3. **Workflow PDF (Klon unter `familienbuero/workflow-pdf/`):** hat eigene Ablage im Browser-Speicher (`FamilienbueroWFPDF1`), nicht im Arbeitsplatz. Ob
   Workflow PDF denselben Arbeitsplatz nutzen soll, ist dort zu entscheiden.
4. **Sicherungskern (Meine-Familienakte):** nicht benutzt; das Familienbüro sichert nur Dateien (Dokumente), keine Datenbank.

## Am Gerät ungeprüft

SAF-Ordnerwahl mit Tresor-Suche, Anlegen von `Family_Projekt_de` auf der SD-Karte, Umzug mit echter Karte, Backup auf USB/SSD, Auto-Backup, Ordnerwahl
in WebView2 (Windows). Java nur gegen Platzhalter-Klassen übersetzt; Gradle in der CI.
