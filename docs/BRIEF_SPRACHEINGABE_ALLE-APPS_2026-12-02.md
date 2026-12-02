# Brief an die Sitzungen der anderen Apps: Spracheingabe und Mikrofon nachrüsten

Klaus 02.12.2026 (Sitzung Familienbüro): _„jeder App-Button, wo ein Mikrofon ist, soll“_ – dieselbe Spracheingabe wie im Familienbüro:
drei Erkennungen (Google · Android ohne Fenster · Whisper auf dem Gerät), Mikrofon wählbar (auch Bluetooth), unter Windows keine
Windows-Spracheingabe. **Bauanleitung mit Pins:** `Familienbuero-Pro/docs/BAUANLEITUNG_SPRACHEINGABE.md` (zuerst lesen).

Für **Private Brain Pro** und **Private Brain in der Privaten Akte** gibt es einen eigenen Brief:
`Familienbuero-Pro/docs/BRIEF_SPRACHEINGABE_PRIVATE-BRAIN_2026-12-02.md`.

## Quelle: die Familienakte (Klaus 02.12.2026)

_„Die Quelle soll normalerweise Familienakte sein, aber wenn Familienakte wegfällt, soll die Quelle jemand anders übernehmen. Das wird
noch geklärt.“_ **Reihenfolge:** zuerst die Familienakte (übernimmt die Bausteine byte-gleich vom Familienbüro und wird damit Quelle),
danach alle anderen mit Pin von der Familienakte. Dasselbe gilt für die gemeinsamen Teile des **Co-Piloten** (Fenster, Brücke, Kosten,
Schlüssel-Ablage, Prüfliste vor der Maske, Maske): Quelle Familienakte, mit Pin in die anderen Apps wie heute die Maske; die Werkzeugliste
bleibt je App eigen. Das ändert die Entscheidung „eigener Kern je App“ vom 01.12. für diese Teile – vor dem Bau mit Klaus abstimmen, welche
Teile genau. Ersatzquelle: offen.

## Für welche Apps

Jede App mit einem Mikrofon-Knopf: Familienakte (Notiz, Suche, Co-Pilot), Private Akte (Suche, Kalender-Notizen, Co-Pilot), Datei-Organizer
(„Finden“), Workflow PDF (wo es ein Mikrofon gibt), Rezeptbuch, Mixarium. Je App eine eigene Sitzung im eigenen Repo; dort gilt deren
`CLAUDE.md` (Fassung, Freigabe, Klone).

## Was zu tun ist (je App)

1. Die drei Bausteine byte-gleich übernehmen, SHA-256 gegen die Bauanleitung prüfen. Klone (z. B. Private Akte → Familienakte) **nicht**
   von Hand ändern: die Quell-App rüstet nach, der Klon wird nachgezogen.
2. Plugin in den Android-Bau einsetzen (nach `cap add android`): Datei, `registerPlugin`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, Abfrage
   `android.speech.RecognitionService`. Abbrechen statt raten, wenn die `MainActivity` anders aussieht.
3. **Eine** Weiche für alle Mikrofon-Knöpfe der App; ab Werk in der Android-App „Android“.
4. Die Einstellung an **einer** Stelle: Chips Google · Android · Auf dem Gerät, Zeile Mikrofon, Testfeld mit drei Knöpfen. Hat die App
   einen Co-Piloten, führt dessen Einstellung dorthin; die Wahl gilt für alle Knöpfe der App.
5. Bedienung: ein Knopf je Eingabefeld, Tipp hört, zweiter Tipp beendet, Text an die Cursorstelle. Nichts erscheint, wenn es keinen Weg
   gibt (kein Knopf, der nichts tut).
6. Proben nach dem Vorbild (Einzeltests und Browser-Probe mit gestelltem Plugin), je Wächter eine Gegenprobe.
7. Fassung erhöhen und ausgeben nach den Regeln der App.

## Offen und nicht zu raten

- Den Speicherschlüssel der Wahl **nicht** blind übernehmen: Apps, die eine Adresse teilen, teilen sich eine Wahl (Private Akte und Private
  Brain Pro: `pb_sprache_v1`). Wert `android` als dritte Möglichkeit ergänzen, ältere Fassungen müssen ihn ignorieren (dann Google).
- Am Gerät ist „Android ohne Fenster“ erst mit der APK Familienbüro 0.1.7 zu prüfen. Klaus' Befund aus diesem Test geht vor dem Nachrüsten
  der anderen Apps ein (er kann die Bausteine noch ändern – dann gelten die neuen SHA-256).

## Startauftrag (je App)

```
Repo <App>. Lies CLAUDE.md, dann Familienbuero-Pro/docs/BAUANLEITUNG_SPRACHEINGABE.md und
Familienbuero-Pro/docs/BRIEF_SPRACHEINGABE_ALLE-APPS_2026-12-02.md.
Rüste die Spracheingabe nach: drei Bausteine byte-gleich (SHA-256 prüfen), Plugin AndroidDiktat in den Android-Bau,
eine Weiche für alle Mikrofon-Knöpfe, Einstellung an einer Stelle (Google · Android · Auf dem Gerät, Mikrofon, Testfeld).
Windows: keine Windows-Spracheingabe. Proben mit Gegenprobe. Keine Daten und kein Schlüssel in ein Repo.
```
