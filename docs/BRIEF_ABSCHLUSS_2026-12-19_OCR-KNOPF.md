# Abschluss „Knopf OCR“ – Familienbüro Pro 0.1.13 (19.12.2026)

Auftrag: Hauptsitzung HS5 im Namen von Klaus (18.12.2026): im Familienbüro einen Knopf für die schon vorhandene Texterkennung.
Nach drei Vorschauen und Klaus' Wahl gebaut in #53 (main `2e3eeeb`), veröffentlicht als **0.1.13** (Web-App, Android, Windows).

## Gebaut

| Punkt        | Stand                                                                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Knopf        | rund, 32 × 32 (Ausnahme vom Knopfmaß 28, damit das „R“ lesbar ist), nur Klaus' O-C-R-Zeichen als SVG; Lampe 9 px in der freien Ecke unten rechts: grün `#3f9b5a` = an, rot `#c62828` = aus, ab Werk an |
| Wo           | Schreib- und Folienprogramm (dort gibt es den PDF-Import), vorn in der Kopfleiste; am Handy unter 760 px in der zweiten Zeile rechts neben „Mehr“ (Reiter oben bleiben wie ohne Knopf)                 |
| An           | Scan-Seiten (unter 20 Zeichen Textschicht) werden beim PDF-Import mit dem Lesekern des Klons gelesen (Seiten putzen + PaddleOCR „Genau“), schmale Zeile „Seite 2 von 4 wird gelesen …“                 |
| Weg          | wie die Textschicht einer PDF mit eingebautem Text (Vorbild „Ordnung auf Japanisch“): jede Zeile ein Textrahmen an ihrer Stelle, die Schrift im Seitenbild übermalt, der Scan bleibt Hintergrund       |
| Aus          | nichts wird gelesen, auch nicht beim Öffnen                                                                                                                                                            |
| Nachträglich | Einschalten bei offenem Scan-Dokument liest das gemerkte Original neu und öffnet es im selben Editor; bei Änderungen seit dem Import eine Rückfrage                                                    |
| Original     | unverändert                                                                                                                                                                                            |

## Proben

`test/unit/ocr.test.ts` 11, `test/unit/ocr-knopf.test.ts` 5; Browser `test/probe/ocr-probe.mjs` 34 gegen den gebauten Stand mit echtem
Lesekern und erfundenem 4-seitigem Scan: vorher kein Text, nachher 4/4 Seiten; **Gegenprobe Knopf aus → nichts gelesen**; nachträglich 4/4;
Maß, Lage der Lampe (ganz im Knopf, nicht über C/R), Kontrast (gegen hellen Rand 3,5:1 grün / 5,6:1 rot), Handy-Lage neben „Mehr“.
CI 16/16 auf dem gemergten Stand. Vitest gesamt 7382 grün.

## Veröffentlicht

Web-App über Pages (Lauf 50417117937), Android `android-v0.1.13` (Lauf 50417116765, APK 253 943 338 B, SHA-256
`ea16a0b819e92405c3f9a32bbdbdbb6ea64f1da142cff90cbcaa08578fa2b232`, versionCode 113), Windows `windows-v0.1.13` (Lauf 50417119033,
Setup 217 018 201 B, SHA-256 `719797a8f34b436b4598c3357af347eecb3020a9476804276e548e4d9646255a`). Beide ohne Anmeldung geladen und geprüft.
Nächste Fassung 0.1.14.

## Gelernt

- PDF.js übergibt die Bytes an seinen Worker – danach ist das `Uint8Array` leer. Ein Original vorher als Blob kopieren.
- Die Zeilenkästen von PaddleOCR: Oberkante ≈ Grundlinie − 0,8 Größen, Höhe hängt an Unterlängen – Schriftgröße darum aus Höhe und Breite.
- Proben am Handy mit Finger-Tippen (Touch) statt Maus-Klick: der Maus-Klick der Probe schob die Ansicht seitlich, echtes Tippen nicht.

## Offen / nicht geprüft

Am Tablet und am Handy nicht gemessen, nicht an echten Scans. Der Zweig `claude/ocr-knopf-bild` (Vorlage des Zeichens) liegt noch im
Repo; Löschen war dieser Sitzung nicht erlaubt.
