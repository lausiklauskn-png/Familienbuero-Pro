# „Text ändern“ – gemeinsamer Baustein

Eingabe: Bytes einer PDF, eine Zeile, neuer Text. Ausgabe: **neue Bytes**. Der Baustein speichert nichts, ändert die Eingabe nicht, kennt keine App und braucht kein Netz. Akten legen das Ergebnis als neue, mit dem Original verknüpfte Fassung ab (`vorher` = SHA-256 des Ausgangsstands).

Laden (klassische Skripte oder `import` nur wegen der Wirkung, sie setzen `globalThis.WFP…`): `text-kern.js`, `text-bild.js`, `text-aendern.js`, im Browser dazu `text-umgebung.js`. Vorher `globalThis.PDFLib` setzen (pdf-lib). Nur `text-umgebung.js` benutzt das DOM.

```js
const U = WFPTextUmgebung.browser({ schriften: new URL('textkern/schriften/', location.href).href });
const r = await WFPTextAendern.zeilen({ bytes, seite: 0, woerter, gelesen });      // r.zeilen, r.mass, r.grund, r.zu (geschützt)
const e = await WFPTextAendern.aendern({ bytes, seite: 0, zeile: r.zeilen[3], neu: 'Mit besten Grüßen', woerter, gelesen, zeilen: r.zeilen }, U);
// e.bytes, e.vorher, e.nachher, e.art, e.woerter (neue Wörter der Seite), e.hinweise, e.verloren
```

| Aufruf | Wirkung |
|---|---|
| `zeilen({ bytes, seite, woerter?, gelesen?, mass? })` | Zeilen mit `text`, `art`, `lage` (`x y b h` in % der angezeigten Seite, `winkel` in Grad), `hoehe` (Schriftgröße in Punkt); `farbe` nur bei echtem Text, am Scan nicht; bei `art: 'text'` auch `schrift` (`name`, `familie`, `fett`, `kursiv`). Am Scan fehlt `schrift`: dafür `schriftErkennen`. `art`: `text` (echter Text) · `scan` (Bild mit gelesenem Text) · `bild` (nur mit dem Notweg) |
| `schriftErkennen({ …, zeile }, U)` | `{ familie: 'sans' \| 'serif' \| 'mono' \| 'calibri', fett, kursiv, groesse, geraten }`. Echter Text: aus der Datei. Scan: aus den Schriftpunkten geraten (`geraten: true`, 0,2–0,4 s). `null`, wenn es sich nicht sagen lässt |
| `aendern({ …, zeile, neu, eng?, alsBild?, stil? }, U)` | ändert den **sichtbaren** Text: Textoperatoren bzw. Schriftpunkte im Scan **und** die unsichtbare Textschicht. Es entsteht kein Textfeld. `stil: { familie, fett, kursiv }` = von Hand gewählt, gilt für die geänderten Wörter, bei gleichem Text für die ganze Zeile |
| `berichtigen({ …, zeile, neu }, U)` | berichtigt **nur die Textschicht** (Verleser); das Bild bleibt Punkt für Punkt gleich. Ohne Textschicht in der Datei bleiben die Bytes gleich, nur `woerter` ändern sich (`geschichtet: false`) |
| `unterschrieben(bytes)` | digital unterschrieben? Vor dem Ändern warnen, danach ist die Unterschrift ungültig |
| `woerterVon(bytes, seite, U)` | Wörter aus der Textschicht |

`woerter`: `[[text, x %, y %, breite %, höhe %], …]` der angezeigten Seite, `gelesen: true`, wenn sie aus der Texterkennung stammen.

**Fehler** (nichts ist dann geändert): `.zuLang` – mit `.moeglich = { eng, klein }` passt es kleiner gesetzt: die Person fragen, dann mit `eng: true`; ohne: kürzen lassen · `.zeichen` – Zeichen, die keine Schrift hat: nennen, nie still ersetzen · `.unsicher` – Grund, warum es einzeln nicht geht: Notweg anbieten (`alsBild: true`, die Seite wird zum 200-dpi-Bild, der übrige Text liegt unsichtbar darüber) · „encrypt“ im Text – geschützte PDF.

**`hinweise`:** `anhang`, `notiz` – dort steht der alte Wortlaut noch (gehört der Person, wird nicht angetastet). Titel, XMP und Lesezeichen zieht der Baustein selbst mit, wenn der alte Text auf keiner Seite mehr steht.

**Umgebung `U`:** `schrift(stil) → Bytes` (Dateiname: `WFPTextAendern.schriftDatei(stil)`), dazu für Scans, Notweg und Bildvergleich `zeichnen(bytes, seite, mass)`, `leinwand(b, h)`, `gesicht(stil)`, `jpeg(leinwand, güte)`. In Node reicht `schrift`: dann gehen echter Text und Textschicht, geprüft wird nur der Text, nicht das Bild.

**Vor der Rückgabe geprüft:** alter Text weg, neuer lesbar, außerhalb der Stelle kein Bildpunkt anders. **Grenzen:** Zeile für Zeile, kein Umbruch in eine neue Zeile; Arabisch/Hebräisch/Chinesisch ohne Ersatzschrift; Schrift am Scan ist geraten (zehn Kandidaten).

Dateien, Prüfsummen, Lizenzen, Liste der Apps: `HERKUNFT.json` (`node tools/native/textkern-pins.mjs`).

## Was die Hülle der App liefert

- **Laden:** erst `PDFLib` und `pdfjsLib` (mit gesetztem `workerSrc`), dann die vier Dateien. Ihre Reihenfolge untereinander ist gleich (gemessen: vorwärts und rückwärts dasselbe Ergebnis), empfohlen `text-kern`, `text-bild`, `text-aendern`, `text-umgebung`.
- **Speichern, Rückgängig, Oberfläche** macht die App. Der Kern braucht **keine Datenbank, keinen Speicherschlüssel, keinen Worker, kein COOP/COEP und kein fremdes Netz**; er holt nur seine Schriftdateien aus dem Ordner der App (gemessen auf einer nicht isolierten Seite: 0 Datenbanken, 0 Einträge).
- **`woerter`** aus der eigenen Texterkennung, danach `e.woerter` an ihrer Stelle ablegen (Suche, Copilot und Maske lesen sonst den alten Wortlaut).
- **Vor dem Ändern** `unterschrieben(bytes)` fragen, **nach** jedem Wechsel des Dokuments die Zeilen neu holen: eine Zeile gehört zu genau diesen Bytes.

## Teilweise geänderte Zeile am Scan (23.12.2026)

Nach einer Änderung steht die Zeile halb im Bild und halb als echter Text. `zeilen()` liefert sie weiter als **eine** Zeile (`art: 'scan'`, ganzer Text), sie ist an jeder Stelle wieder änderbar; Grundlinie, Neigung, Schrift und Größe bleiben die der ersten Änderung. Erst wenn alles ersetzt ist, wird sie `art: 'text'`. **Aufrufe und Felder unverändert**; die App muss nur wie bisher `e.woerter` übernehmen und die Zeilen neu holen. `e.woerter` trägt die neuen Wörter jetzt an der Stelle der alten, nicht mehr am Ende der Liste. `berichtigen()` lehnt ein eingesetztes Wort ab (`.unsicher`), es ist sichtbarer Text. Fremder echter Text über einem Scan (nicht von diesem Baustein) bleibt eine eigene Zeile, daneben bleiben die Stücke des Scans antippbar.

## Fragen der Apps (gemessen 22.12.2026)

- **Bloßes Seitenbild ohne PDF:** geht nicht (Fehler beim Lesen). Vorher in eine einseitige PDF legen: `PDFDocument.create()`, `embedJpg`/`embedPng`, Seite in der Größe des Bildes, `drawImage`, `save()`. JPEG und PNG gehen danach wie ein Scan (0,6–0,8 s je Änderung). Ein **durchsichtiges PNG** wird abgelehnt („Bildart nicht einzeln änderbar“): erst auf Weiß zeichnen und als JPEG einbetten.
- **Scan ohne Textebene und ohne `woerter`:** `zeilen()` liefert eine leere Liste, kein Fehler. Erst die Texterkennung der App laufen lassen, dann mit `woerter` und `gelesen: true`. Eine Textebene muss nicht in der Datei stehen.
- **Fehlende Schrift:** ist die Schrift des Dokuments nur teilweise eingebettet, nimmt der Kern eine mitgelieferte derselben Art (Liberation Sans/Serif/Mono, Carlito) in passender Breite. Fehlt ein Zeichen auch dort (Chinesisch, Arabisch …), Fehler mit `.zeichen`, nichts geändert.
- **Ist der alte Text wirklich weg?** *Textebene:* ja, die Textoperatoren sind ersetzt, dazu unsichtbare Schicht, `ActualText`, Titel, XMP, Lesezeichen; alte Seiteninhalte bleiben nicht als Rest in der Datei (Proben B, C, N, S). *Scan:* ja, die Schriftpunkte im Bild selbst sind durch das Papier ersetzt (Probe F: 0 dunkle Punkte an der Stelle, J: kein Strich), dazu die unsichtbare Schicht. Es liegt nie nur ein Kasten darüber. **Aber:** das aufgehobene Original der App enthält den alten Text natürlich noch, ebenso Anhänge und Notizen (`hinweise`) – beides nicht mit weitergeben.
- **Woran erkennt eine App, dass etwas geändert wurde?** Am Ergebnis: `nachher !== vorher`. Der Kern schreibt selbst nichts. In Workflow PDF Pro geht die Datei über `bytesAblegen` → `WPPDateiMitText` (mit Seitentext `DB.put('files', …)` und `DB.put('texte', …)`, ohne ihn `DB.putFile`), der Vermerk am Dokument über `WPPDocAendern` (`DB.aendern`), das Original einmal über `DB.put('files', { id: '‹id›~vorText' … })`. Wer nur auf `DB.aendern` hört, sieht den Vermerk, nicht die Datei.

- **Ohne eigene Datenbank und ohne Speichern-Fenster** (Private Akte): genau so ist der Kern gebaut – Bytes, Seite und Zeile hinein, neue Bytes heraus, die Eingabe bleibt unverändert. Eine Meldung je Änderung gibt die App selbst: jeder Aufruf von `aendern`/`berichtigen` ist eine Änderung (`art`, `woerter`, `hinweise`, `verloren`, Prüfwerte davor und danach).
- **Programmname:** der Kern schreibt keinen. Hersteller und Ersteller der PDF bleiben, wie sie sind, in der Ausgabe steht kein App-Name (gemessen). `window.WPP_PROGRAMM` gilt nur für `pro-markieren.js`.
- **Unterschriebene PDF:** `unterschrieben(bytes)` sagt es; der Kern lehnt nicht ab und entfernt die Unterschrift nicht, sie ist nach der Änderung ungültig. Darum fragt die App vorher (Workflow PDF Pro: „Digital unterschrieben … Trotzdem ändern“; der Copilot ändert solche Dokumente nie).
- **Form der Wörter:** `[Text, x, y, Breite, Höhe]` in Prozent der angezeigten Seite, Ursprung oben links – dieselbe wie in der Privaten Akte. Weitere Felder dahinter stören nicht.
- **Nicht im Baustein:** die Bedienung (Doppeltipp, Eingabe an der Stelle, „Aa“, Rückgängig) steckt in `native/pro-text-aendern.js` und hängt an der Dokumentansicht von Workflow PDF Pro. Sie ist Vorlage, kein Teil zum byte-gleichen Übernehmen.

## Proben zum Mitnehmen

Muster `tools/native/muster-text/*.pdf` (erfunden), `test-text-aendern.mjs` mit `gegenprobe-text-aendern.mjs`. Ohne die Oberfläche von Workflow PDF Pro läuft Teil K (Baustein allein in Node). Die Prüfungen an der Datei gelten für jede App: B, C (Text), F, J, O, AA (Scan), L (berichtigen), N (Titel, Unterschrift), BB (Schrift von Hand). Dazu gehören die Sabotagen mit denselben Buchstaben, die in `native/textkern/` greifen.
