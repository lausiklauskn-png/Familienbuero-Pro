# KI-Kern des Familienbüros – Herkunft

**Eigener Kern, kein Klon.** Klaus 01.12.2026: jede der vier Apps (Familienakte, Private Akte, Private Brain Pro, Familienbüro)
trägt ihren eigenen KI-Kern fest eingebaut und arbeitet unabhängig über die API. Das Familienbüro ist nicht in der Privaten
Akte eingebaut, darum hat es diesen Kern.

|               |                                                                                         |
| ------------- | --------------------------------------------------------------------------------------- |
| Ausgangsstand | Private Akte `src/kikern/{lauf,werkzeuge,kosten,schluessel,anbieter}.ts`                |
| Commit        | `385d391` (Zweig `ccr-b39d508c-zdxfzy`, PR #138 dort; Fassung 0.9.21, unveröffentlicht) |
| Davor         | Familienakte `lib/claudekern/` @ `ed73a08` (2.28.91)                                    |
| Übernommen am | 01.12.2026                                                                              |
| Seitdem       | eigenständig; **kein Pin, kein Nachziehen-Werkzeug**                                    |

**Folge:** eine Verbesserung am Kern einer anderen App kommt hier nicht von selbst an und umgekehrt. Sie wird von Hand
nachgezogen, mit Probe. Aus dem Familienbüro (AGPL-3.0) geht kein Code in die anderen Apps zurück.

**Die Maske gehört nicht zum Kern.** Sie kommt byte-gleich aus der Familienakte, mit Pin und Nachziehen-Werkzeug, und wird mit
der App ausgeliefert (läuft ohne die Familienakte). Stand 01.12.2026: noch nicht eingebaut – sie wird erst von `main` der
Familienakte geholt, wenn dort PR #279 (enge Maske F1, Funde 1–3) angekommen ist. Ohne Maske geht „durch die Maske“ nicht hinaus.

## Was gegenüber dem Ausgangsstand geändert ist

- **`kosten.ts`, `anbieter.ts`:** unverändert bis auf den Kopf.
- **`schluessel.ts`:** eigenes Ablage-Format `familyprojekt-ki-ablage-familienbuero`. Die Prüfung des Anfangs „sk-ant-“ steht als `startsWith` (Lint-Regel dieses Repos; gleiches Verhalten). Ein Eintrag gilt für Schreiben, Tabellen
  und Folien (Klaus 01.12.2026: „einmal eingeben“).
- **`werkzeuge.ts`:** die Liste des Familienbüros – 5 lesende (`dokument_lesen`, `markierung_lesen`, `bereich_lesen`, `zaehlen`,
  `suchen`) und 5 Vorschläge (`text_vorschlagen`, `zellen_vorschlagen`, `hervorheben_vorschlagen`, `kommentar_vorschlagen`,
  `folientext_vorschlagen`). Kein Werkzeug löscht, speichert oder sendet. Werkzeugliste zum Abhaken (F12): ab Werk an sind
  Lesen, Zählen, Suchen, Text- und Zellenvorschlag; Hervorheben, Kommentar und Folientext sind ab Werk aus.
- **`lauf.ts`:** eigene Anweisung (`SYSTEM`), eigene Stück-Arten und Vorschläge; der Riegel für das Löschen von Mails entfällt
  (es gibt hier nichts zu löschen); ein ausgeschaltetes Werkzeug bekommt eine eigene Antwort (`WERKZEUG_AUS`), damit die KI sagen
  kann, was einzuschalten ist. Ein Stück behält seine Zeilen bis zur Maske (Fund 3 der Familienakte).

- **Bilder zur Frage (F6):** `Bild`, `bildGueltig`, `MAX_BILDER` wie in der Familienakte (dort PR #279): höchstens vier, sie gehen
  unverdeckt hinaus, das Protokoll zählt sie.

Probe: `test/unit/kikern.test.ts` (ohne Browser, ohne Netz; Bote, Tor und Ausführer gestellt; je Zusicherung eine Gegenprobe).
