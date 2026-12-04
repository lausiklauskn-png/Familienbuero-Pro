# Plan: Familienbüro Pro an den gemeinsamen Pro-Tresor (Klaus 01.12.2026)

Klaus: _„Familienbüro auch an den Pro-Tresor anschließen, als Plan festhalten.“_ **Gebaut seit 03.12.2026 nur der eigene Ordner im Tresor (Sitzungskette „Ein Arbeitsplatz“, siehe CLAUDE.md); der Rest ist offen.** Vor dem Bau: Vorschau an
Klaus, Ja je Punkt.

## Ausgangslage (01.12.2026)

- Familienbüro Pro speichert in der Android-App nach `Dokumente/Familienbuero` (`saveInAndroidShell`, `lib/save-target.ts`), in der
  Web-App als Download, unter Windows frei gewählt. Die Liste „Zuletzt bearbeitet“ liegt im Speicher der WebView bzw. des Browsers.
- Die Private Akte öffnet das Familienbüro nur (eigenes Fenster), sie übergibt keine Datei. Ein Dokument muss man heute selbst
  hinüber- und zurücktragen.
- Alle anderen Pro-Apps hängen am gemeinsamen Tresor `SD-Karte/Family_Projekt_de` (Klaus' Tablet, eingerichtet 11.11./01.12.):
  Familienakte, Private Brain Pro, BookLedgerPro, Workflow PDF Pro, Private Akte (Eingangsfach), Datei-Organizer Pro (beim ersten Übergeben).
- `Dokumente/Familienbuero` liegt weder im Tresor noch in einer Sicherung.

## Ziel

1. **Eigene Ablage im Tresor:** Familienbüro Pro schreibt fertige Dokumente (docx, xlsx, pptx, pdf) verschlüsselt in ein eigenes Fach im
   Tresor, statt nur nach `Dokumente/Familienbuero`. Ohne Tresor bleibt der heutige Weg.
2. **Eingangsfach „Eingang-Familienbuero“:** Familienakte und Private Akte legen eine Unterlage dort ab („Mit Familienbüro bearbeiten“);
   das Familienbüro holt sie beim Öffnen, öffnet sie im Editor und legt das Ergebnis über deren Eingangsfach **als neue Fassung** zurück
   (das Original bleibt, wie bei Workflow PDF in der Akte).
3. **Liste „Zuletzt bearbeitet“** zeigt auch Dokumente aus dem Tresor, mit Herkunft (welche App).

## Weg in Schritten

1. **Tresor-Paket übernehmen, nicht nachbauen:** `de.familyprojekt.tresor` byte-gleich mit Pin aus Workflow PDF Pro
   (`android/app/src/main/java/de/familyprojekt/tresor/`, `tools/tresor/pins.mjs`). Neues Fach `familienbuero` und Eingangsfach
   `eingang-familienbuero` **dort** im Paket ergänzen (Quelle Workflow PDF Pro), dann in allen Pro-Apps nachziehen.
2. **Plugin in der Hülle** (`handy/vorlagen/`, eingesetzt von `handy/plugins-einbauen.mjs`, wie ModellAblage/Sprachfenster): zustand,
   verbinden (Androids Ordnerwahl, `Family_Projekt_de` wiederfinden an `tresorordner.json`), entsperren, ablegen, eingang, lesen, quittieren.
   Passwort nur im nativen Dialog, Merken im Android-Schlüsselspeicher.
3. **Startseite:** Kasten „Tresor“ (Zustand, Ort, „Tresor verbinden“), keine Erklärtexte (Regel der App), Erklärung hinter „?“.
4. **Speichern:** `lib/save-target.ts` bekommt das Ziel „Pro-Tresor“ (Vorrang, wenn verbunden und offen); sonst wie heute.
5. **Akte → Familienbüro → Akte:** Gegenstück in Familienakte und Private Akte („Mit Familienbüro bearbeiten“ an einer Unterlage),
   je in deren Repo; Rückweg über das vorhandene Eingangsfach mit Quittung nach dem Ablegen.
6. **Windows:** zuerst ohne Tresor (wie Familienakte/Private Akte unter Windows mit eigener Java-Engine – eigener Schritt).

## Proben

- Plugin-Probe mit gestellter Hülle (zustand → verbinden → ablegen → eingang → quittieren), Gegenprobe: ohne Quittung kommt die Unterlage
  wieder; falsches Passwort öffnet nichts.
- Paket-Pin-Probe (ein Byte geändert → rot).
- Rundweg in einem Browser mit gestellter Brücke: Unterlage aus der Akte im Editor, gespeichert, als neue Fassung zurück.

## Was nicht passieren darf

- Nichts im Tresor löschen (Regel des Pakets); nichts überschreiben – immer neue Fassung.
- Kein zweiter Tresor: ein vorhandenes `tresorordner.json` wird erkannt, nie ein neues angelegt, wenn eines da ist.
- Keine Passwörter im Repo oder Chat; nichts veröffentlichen ohne Klaus' Wort.
- Der Büro-Kern (`public/sdkjs`, `public/web-apps`) bleibt unverändert; alles Neue in `lib/`, `familienbuero/`, `handy/`.
