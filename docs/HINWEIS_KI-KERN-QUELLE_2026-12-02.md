# Hinweis: Quelle des KI-Kerns und Pin (Klaus 02.12.2026)

Klaus 02.12.2026: der KI-Kern soll in allen Pro-Apps gleich sein und mit **Pin** nachgezogen werden – so wie die Maske. Die Entscheidung
„eigener Kern je App“ (01.12.2026) ist damit zurückgenommen. Ausführlicher Plan: `Private-Akte/docs/PLAN_2026-12-02_KI-KERN-MIT-PIN.md`.

## Für das Familienbüro heißt das

| Baustein           | Quelle                                                                                            | wie das Familienbüro ihn bekommt                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Maske              | Familienakte                                                                                      | mit Pin über `bin/maske-nachziehen.mjs` (schon so)                                                                                                       |
| Whisper-Sprachkern | Mein-Rezeptbuch                                                                                   | mit Pin über `bin/sprachkern-nachziehen.mjs` (schon so)                                                                                                  |
| **KI-Kern**        | **Familienakte `lib/claudekern/`** – sobald sie nach dem Muster des Familienbüros nachgezogen hat | **mit Pin** über ein Werkzeug `bin/kikern-nachziehen.mjs` (noch zu bauen, Vorbild `bin/maske-nachziehen.mjs`) statt der eigenen Fassung in `lib/kikern/` |

- **Das Familienbüro ist nicht die Quelle.** Es steht unter AGPL-3.0 und gibt keinen Code an die anderen Apps ab (`lib/kikern/HERKUNFT.md`).
  Was hier am Kern besser gebaut ist, wird in der Quelle nachgebaut und kommt über den Pin zurück.
- **Gemeinsam (Pin):** `lauf.ts`, `kosten.ts`, `anbieter.ts`, `schluessel.ts`. **Eigener App-Teil (kein Pin):** die Werkzeugliste (5 lesende,
  5 Vorschläge), die Anweisung `SYSTEM`, die Vorschlags-Arten, der Name der Schlüssel-Ablage `familyprojekt-ki-ablage-familienbuero`.
  Dafür muss die Quelle Werkzeugliste und Anweisung übergeben bekommen statt sie selbst zu kennen (Umbau in der Familienakte, einmal).
- **Die Quelle kann umziehen** (zum Beispiel wenn die Familienakte stillgelegt wird): sie steht in jeder App nur in der Pin-Datei
  (`repo`, `pfad`, `commit`). Ein Umzug ist dort eine Zeile. Ein eigenes Repo nur für den Kern entscheidet Klaus.

## Startauftrag (erst, wenn die Familienakte nachgezogen hat)

```
Repo Familienbuero-Pro. Lies CLAUDE.md, dann docs/HINWEIS_KI-KERN-QUELLE_2026-12-02.md und
Private-Akte/docs/PLAN_2026-12-02_KI-KERN-MIT-PIN.md.
Baue bin/kikern-nachziehen.mjs nach dem Vorbild bin/maske-nachziehen.mjs (Quelle Familienakte lib/claudekern, Pin mit SHA-256,
--pruefen im Bau). Ersetze lib/kikern/{lauf,kosten,anbieter,schluessel}.ts durch den Pin, die Werkzeugliste und Anweisung des
Familienbüros bleiben eigener App-Teil. test/unit/kikern.test.ts muss danach unverändert grün sein. Gegenprobe: ein Byte → rot.
```
