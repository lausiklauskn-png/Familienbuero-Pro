# CLAUDE.md — Familienbüro Pro

Diese Datei liest jede Sitzung zuerst. Sie enthält den aktuellen Stand und die festen Regeln.
Die ursprüngliche Arbeitsanweisung der Vorlage (chinesisch, sehr ausführlich zu Editor-Kern, Tests und
Schriftkatalog) liegt archiviert unter `docs/vorlage/CLAUDE-der-Vorlage.md`.

## Was das ist

Familienbüro Pro ist ein Büropaket für zu Hause: Word-, Excel- und PowerPoint-Dateien öffnen, bearbeiten,
speichern – ohne Konto, ohne Server, alles auf dem Gerät. Schwester-App der Familienakte
(`lausiklauskn-png/Meine-Familienakte`), entstanden in der Nacht 16./17.11.2026 aus einer Wette mit Jens.

- **Kern:** die ONLYOFFICE-Editoren 9.3 (sdkjs, web-apps) samt Umwandler x2t als WebAssembly.
- **Grundlage:** `ranuts/document` @ `d1c9b03` (macht den Kern ohne Server lauffähig). Git-Remote `vorlage`.
- **Lizenz:** AGPL-3.0. Der Quelltext bleibt offen, `LICENSE` und `NOTICE` bleiben erhalten, der
  Herkunftshinweis bleibt in der App (Startseite „Lizenzhinweis“, im Editor „Datei → Über“).
  Nicht als geschlossenes Produkt ausgeben. Keine Microsoft-Namen oder -Logos als Produktname.

## Stand (17.11.2026, Fassung 0.1.3; ausgegeben ist 0.1.2 – APK und Windows 0.1.3 erst nach Klaus' Test der Web-App)

- **PWA online:** https://lausiklauskn-png.github.io/Familienbuero-Pro/ (GitHub Pages, Quelle „GitHub Actions“,
  Ablauf `.github/workflows/pages.yml` bei jedem Stand auf `main`). Von Klaus am Tablet installiert und gestartet.
- **Geschenkbox für Jens:** `…/Familienbuero-Pro/geschenk/` (Quelle `familienbuero/geschenk/index.html`, kommt
  beim Bau nach `dist/geschenk/`; nur Bild, Buch und der Anhänger als direkter Weg zur App).
- **Startseite:** `familienbuero/start.html` → wird von `bin/build-pages.mjs` als `index.html` geschrieben
  (`{{FASSUNG}}` aus `familienbuero/fassung.json`). Nur Überschrift, eine Zeile, vier Kacheln, „Zuletzt
  bearbeitet“, Lizenzhinweis. **Keine Erklärtexte** (Klaus 17.11.: wer die App nutzt, kennt Word und Excel).
  Einzige Ausnahme (Klaus 01.12.): unter der Zeile das Wackel-Knöpfchen „✦ Was kann es?“ → `was-kann.html`
  (Quelle `familienbuero/was-kann.html`, Probe `test/unit/was-kann.test.ts`); es wackelt, bis es einmal angetippt wurde.
  Stil: hell, Milchglas-Kopf, Kacheln mit Verlauf und Lichtschein – modern, nicht „klobig“.
- **Kopf:** Fassung links vom Namen. **Die Versionsnummer ist der Update-Knopf** (Antippen prüft; liegt eine
  neue Fassung bereit, erscheint das Fähnchen in der Versionsnummer). „Installieren“ erscheint nur, wenn der
  Browser die Installation anbietet, und verschwindet danach.
- **Sprache folgt dem Gerät:** Deutsch auf deutsch eingestellten Geräten, sonst das unveränderte englische
  Verhalten der Vorlage. Deutsch heißt: eigene Vorlagen für Textdokument (A4, Calibri 11) und Folien (16:9)
  aus `lib/leer-docx.ts` / `lib/leer-pptx.ts` (erzeugt aus `familienbuero/leer.*`), deutsche Dateinamen,
  Region de-DE, Zentimeter. Anschluss in `lib/document.ts`, `lib/onlyoffice-editor.ts`.
- **Farben (Klaus 17.11.):** die helle Standardansicht („Klassisch Hell“) startet in blassen Wasserfarben mit
  Pinselverlauf in der Kopfleiste – wie die Kacheln der Startseite: Schreiben blau, Tabellen grün, Folien
  koralle. Runder Farbknopf rechts in der Kopfleiste: Wie die Kachel · Wasserblau · Wassergrün · Helles Gelb ·
  Koralle · Kräftig (die dunklen Familienakte-Farben aus `lib/onlyoffice/guards/chrome.ts`). **Je Programm** und Gerät
  gemerkt (`fb-farbe-text`, `-tabelle`, `-folien`, `-pdf`, Workflow PDF `-wfpdf`; Klaus 17.11.: eine neue Farbe in einem
  Programm ändert die anderen nicht). Die übrigen Ansichten des Editors (Ansicht → Thema) bleiben unverändert, dort kein Knopf.
  `lib/onlyoffice/farbpalette.ts`, Probe `test/unit/farbpalette.test.ts`.
- **Geschenk nur mit der Web-App (Klaus 17.11., für Jens):** `…/geschenk/web/` (`familienbuero/geschenk/web/index.html`):
  Box, Buch, der Anhänger öffnet die Web-App direkt – ohne APK und Windows, solange die am Gerät ungeprüft sind.
- **Geschenkbox:** nach Box und Buch eine dritte Seite mit Browser, Android, Windows und den Voraussetzungen
  der Offline-KI; Bilder als WebP (Datei 0,7 MB, damit die Vorschau im Chat sie lädt).
- **Workflow PDF als eigener Teil (Klaus 17.11.: „Als eigener Teil daneben“):** Kachel „PDF“ auf der Startseite
  öffnet `workflow-pdf/index.html` – byte-gleicher Klon des Repos `lausiklauskn-png/Workflow-PDF` unter
  `familienbuero/workflow-pdf/` (seit 10.12.2026 Workflow PDF 1.2.2 @ dff5a88: Lesekern „Seiten putzen“ (Fassung 2) + PaddleOCR, „Stapel prüfen“, gescannte PDFs beim Öffnen erkannt, Prüfung beim Öffnen; siehe unten; Pins `familienbuero/workflow-pdf.herkunft.json`, eigene Lizenz im Ordner;
  getrenntes Programm, nicht mit dem Büro-Kern verwoben). **Nie von Hand ändern, nur
  `node bin/wfpdf-nachziehen.mjs`** (`--pruefen` vergleicht; läuft im Bau). Eigen: Brücke und Farben in
  `familienbuero/wfpdf/` (eigene Datenbank `FamilienbueroWFPDF1`, kein eigener Worker, „⟳“ ohne fremde
  Vorräte, Pfeil zurück zur Startseite). Farben: Wasserfarben-Rot mit Pinselverlauf und dieselbe Farbwahl wie im
  Editor (Knopf im Kopf, eigener Schlüssel `fb-farbe-wfpdf`; ohne Wahl rot, „Kräftig“ = eigene Farben von Workflow PDF). Grund: das eingebaute PDF-Programm des Büro-Kerns speichert eine
  bearbeitete PDF als Word-Datei. Workflow PDF ist der Scanner und das Ausfüll-Werkzeug (Felder erkennen); den Text einer PDF bearbeitet man im Schreibprogramm.
- **PDF im Schreibprogramm bearbeiten (Klaus 17.11.: „wie in Corel“):** eine über „Datei öffnen“ gewählte PDF geht bei
  deutscher Oberfläche bearbeitbar im Schreibprogramm auf (`pdfBearbeitbar` in `lib/pdf-import/index.ts`, Anschluss in
  `openLocalFile`, `lib/document.ts`): jede Textzeile als Textrahmen an ihrer Stelle (Spalten und Tabellenzellen als eigene
  Rahmen) mit Fett/Kursiv (aus dem Schriftnamen), Schriftfarbe (aus dem Seitenbild gelesen) und der Laufweite des Originals
  (`w:w`, damit die Ersatzschrift nicht umbricht; die Breiten kommen aus festen Tabellen, `textBreite` in `modell.ts`,
  **nicht aus einer Messung am Gerät** – sonst liefern Tablet, APK und Rechner verschiedene Ergebnisse); die Bilder der Seite als eigene, bewegliche Objekte; alles Übrige (Linien,
  Tabellenrahmen, Flächen) als Seitenbild im Hintergrund, in dem jedes Textstück in der Farbe seines Untergrunds übermalt
  ist (weiße Schrift auf rotem Balken hinterlässt den roten Balken, nicht Weiß). Gesperrte Schrift („B E I U N S“, kommt aus dem
  PDF-Leser mit Leerzeichen zwischen den Buchstaben) wird wieder zu Wörtern mit Zeichenabstand (`w:spacing`, mindestens ein
  Zehntel der Schriftgröße); die Rahmen sind 15 % breiter als der Text, damit nichts in die nächste Zeile rutscht. **Texterkennung in Bildern:** bis 0.1.12 blieben Seiten ohne Textebene
  ein Bild (Klaus 17.11.); seit 0.1.13 liest sie der Knopf „OCR“ (Abschnitt unten). Scannen bleibt Sache der Kachel „PDF“. Menü „Datei“ hat dazu „Öffnen“ und (nur im Schreibprogramm) „PDF importieren“ mit der Wahl „Als Fließtext“
  (Überschriften, Absätze, ohne Bilder) oder „Seitengetreu“ (wie oben) (`lib/onlyoffice/datei-menue.ts`). Bau: `lesen.ts`
  (PDF.js, Seitenbild, Bilder, Farben), `modell.ts` (Zeilen, Läufe, Absätze, Bildkästen, `kastenFarben`, `schriftArt`),
  `docx.ts`, eigener ZIP-Schreiber `zip.ts`. **Die Zeichnungen einer Seite hängen am ersten Textrahmen** – ein eigener
  Absatz am Seitenanfang wird vom Editor verdrängt und das Bild fehlt. Beim Lesen steht ein Ladebalken „Seite n von m“ in
  der gewählten Farbe der App (`ladebalken`). Grenzen: Ersatzschriften (Arial/Times/Courier), schräg liegende oder
  beschnittene Bilder bleiben im Hintergrund, Text auf Fotos oder Verläufen hinterlässt einen einfarbigen Fleck; das
  Ergebnis ist eine Word-Datei (als PDF über „Herunterladen als“). Geprüft an einem 27-seitigen Heft mit farbigen Kästen
  und Tabellen. Probe `test/unit/pdf-import.test.ts`.
- **PDF als Folien (Klaus 17.11.):** im Folienprogramm baut „Datei → PDF importieren“ ohne Rückfrage Folien
  (`lib/pdf-import/pptx.ts`, Schema aus der leeren Vorlage in `pptx-thema.ts`): jede Seite eine Folie in der Größe der Seite,
  Seitenbild als Folienhintergrund, Bilder als eigene Objekte, jede Zeile/Spalte als eigenes Textfeld ohne Umbruch mit Farbe,
  Fett/Kursiv und Sperrung. Für Tabellen nicht gebaut.
- **KI-Assistent, Schlüssel (Klaus 17.11.):** unter dem Feld „API-Schlüssel“ steht „API-Schlüssel holen ›“ zur Schlüsselseite des
  gewählten Dienstes (`KEY_PAGES` in `lib/agent-plugin/ui/settings-view.ts`; beim lokalen Dienst kein Link).
- **Ladeanzeige (Klaus 17.11., langsamer Rechner):** solange die Editorseite lädt, dreht sich das Zeichen der App – als
  Startzeichen `#fb-start` schon in `editor.html` (Stil und Wegräumen dort in der Seite, weil der Programmcode zu spät
  kommen kann; es weicht der Ladeanzeige, dem Editor-Rahmen oder der Startfläche) und in der Ladeanzeige `lib/loading.ts`
  statt des Punktekreises. Keine Prozentzahl: für das Laden der App gibt es keinen ehrlichen Gesamtwert (bei PDFs zählt der
  Ladebalken die Seiten). Probe `test/unit/lade-zeichen.test.ts`.
- **Reiterleiste am Handy (Klaus 17.11.):** Datei/Startseite/… lässt sich mit dem Finger schieben, die kleinen
  Pfeile entfallen bei Berührung; bis 760 px weichen Dateiname und Beschriftung „Bearbeitung“ aus der Zeile
  (`lib/onlyoffice/guards/chrome.ts`).
- **PDF-Betrachter des Kerns (Klaus 17.11.):** „Hand“ und „Auswählen“ sind ausgeblendet (Leiste und Fußzeile,
  nur `pdfeditor`; `lib/onlyoffice/guards/chrome.ts`).
- **Unterordner:** die App läuft unter `/Familienbuero-Pro/`. Dafür relative Pfade in Startseite, Editor,
  Verlauf; `public/sw.js` (BASE/lokal), `public/sw-register.js`, `public/landing-prefetch.js`,
  `lib/offline-worker-control.ts` (`appRoot`), `lib/onlyoffice/guards/x2t-worker.ts`.
- **Für einfache Server** (`bin/einfacher-server.mjs`, läuft nach dem Bau): entpackt den Umwandler
  (GitHub Pages sendet kein `Content-Encoding: br`), nimmt die Werbe- und Hilfeseiten der Vorlage (alle
  Sprachen) aus dem veröffentlichten Stand, prüft den Offline-Vorrat des Workers gegen.
- **Schriftkatalog:** `Calibri` hat fett/kursiv bekommen (`public/sdkjs/common/AllFonts.js`); vorher erschien
  fette Calibri-Schrift mit verschobenen Zeichen. Regeln zum Katalog: `docs/fonts.md`.
- **Windows:** `windows/` (Tauri 2, NSIS), Ablauf `windows.yml` (von Hand, `veroeffentlichen=ja` → Release
  `windows-v<Fassung>`). Nicht code-signiert.
- **Android:** `handy/` (Capacitor; das Android-Projekt entsteht bei jedem Lauf frisch), Ablauf `android.yml`
  (von Hand, `veroeffentlichen=ja` → Release `android-v<Fassung>`, dauerhaft signiert). Speichern nach
  Dokumente/Familienbuero (`saveInAndroidShell` in `lib/save-target.ts`). Nur die Test-APK am Lauf trägt einen Wegwerf-Schlüssel.
- **In beiden Hüllen gibt es keinen Offline-Worker** (`isNativeShell`). Bis 0.1.16 stimmte das nur für die Startseite: der Editor meldete ihn an, wenn die Seite langsam lud
  (Windows: aktiv mit Vorrat; Android: Anmeldung scheiterte, halber Vorrat blieb). Seit 0.1.17 meldet `index.ts` ihn dort nicht an, Startseite und Editor räumen Reste auf
  (`raeumeWorkerAuf`), und `public/sw.js` tut unter `tauri.localhost` und `https://localhost` nichts. Probe `test/probe/huelle-worker-probe.mjs` 9 (Adressen der Hüllen nachgestellt,
  je 17 Starts), `huelle-worker.test.ts` 6. Echtes WebView2 nicht geprüft.
- **Android, Schriften (0.1.1):** die APK 0.1.0 öffnete kein Dokument („cellGetMetrics“/„m_pFaceInfo“ of null,
  leeres Schriftfeld). Ursache: Capacitor liefert für Adressen ohne Dateiendung die Startseite aus – die
  Schriftdateien heißen `fonts/000` … ohne Endung. Darum `"html5mode": false` in `handy/capacitor.config.json`;
  **nicht entfernen** (Probe `test/unit/huellen.test.ts`). Das allein reichte nicht: ohne html5mode liefert
  Capacitor Pfade ohne Punkt gar nicht aus (APK 0.1.1: „Schriftarten nicht hochgeladen“, code -26).
  Seit 0.1.2 erweitert `handy/capacitor-anpassen.mjs` im Ablauf die Bedingung in `WebViewLocalServer.java`
  (nach `npm install`, vor `cap add`); der Schritt bricht ab, wenn die Stelle anders aussieht. Seiten in der APK immer mit `.html` ansteuern.
- **Android ohne Neustart (0.1.16):** `handy/manifest-anpassen.mjs` ergänzt `configChanges` (Schriftgröße, fette Schrift, Schreibrichtung, Farbmodus, Touch …;
  Werte wie Workflow PDF Pro `docs/ANDROID-GERAETE.md`), sonst startet Android die App bei der Umstellung neu und Getipptes ist weg. Bricht ab, wenn die Vorlage
  anders aussieht. Probe `huellen.test.ts` an Capacitors echter Vorlage. Offen von dort: Falz, Lesestelle, `adjustResize`, Emulator-Probe.
- **Android-Bau gegen 429 (0.1.17, wie Familienakte #400):** Maven Central drosselte die CI (Lauf 51079373750). `handy/maven-spiegel.mjs` setzt nach `cap sync` Googles Spiegel
  vor `mavenCentral()`, im Projekt und in jedem Capacitor-Modul; dazu der Gradle-Zwischenspeicher in `android.yml`. Probe `huellen.test.ts`.
- **„Öffnen mit“ (0.1.1):** `public/oeffnen-mit.js` (Start- und Editorseite) nimmt in den Hüllen die im
  Dateimanager gewählte Datei entgegen und legt sie in die Übergabe von „Datei öffnen“. Android: Anmeldung
  im Manifest über `handy/manifest-anpassen.mjs` (läuft im Ablauf nach `cap add android`), Adresse über das
  Plugin `@capacitor/app`, Inhalt über `@capacitor/filesystem`. Windows: `fileAssociations` in
  `tauri.conf.json` (docx, xlsx, pptx), Pfad aus der Befehlszeile (`startdatei_*` in `main.rs`).

## Dokumentansicht aus Workflow PDF Pro (22.12.2026, Fassung 0.1.15)

Freigabe Klaus 22.12. über HS5; Liste in Workflow-PDF-Pro `docs/UEBERNAHME-ANDERE-APPS.md` (Bedienung übernehmen, Design bleibt eigen;
kein Demo-Modus im Familienbüro). Bausteine **byte-gleich mit Pin** aus Workflow PDF Pro 1.0.30 @ `562b166` unter `familienbuero/wpp/`
(`familienbuero/wpp.herkunft.json`), **nur** über `node bin/wpp-nachziehen.mjs`, danach `node bin/wfpdf-nachziehen.mjs` (setzt die Adressen mit
Prüfsumme in den Klon). Im Bau nach `workflow-pdf/native/` (dort sucht der Baustein seine Schrift). Der Kern beider Apps ist derselbe.

- **Schutz vor Datenverlust:** Schreiben je Angabe (`WPPDocAendern`), je Dokument schreibt nur einer die Datei, Tipp-Brücke beim Neuzeichnen
  (`native-ocr.js`). **Tresor-Notstand entfällt:** er schützt das 10-s-Sammeln des verschlüsselten Tresors, das es im Familienbüro nicht gibt.
- **Ansicht:** schmaler Dokumentkopf, schwebende Leiste (OCR · Markieren · Ausfüllen · Seiten · Ausgabe), Markieren/Radieren/Filter/Notizen als echte
  PDF-Anmerkungen, Seiten ziehen, Zusammenführen. Ausgeblendet, weil hier ohne eigene Wirkung: „KI ✦“, „Weiterleiten“ (`fb-wfpdf-thema.css`).
- **OCR im Klon:** an (ab Werk) legt eine unsichtbare Textschicht in die PDF **in der Bibliothek**; die Fassung davor bleibt als `‹id›~vorOcr`.
  Eigener Schalter, unabhängig vom OCR-Knopf im Editor (`fb-ocr`). Am Handy nur in der Leiste des Dokuments.
- **Anschluss** `familienbuero/wfpdf/fb-wpp-anschluss.js`: „Genau“ liest eine schlecht gelesene Seite nach; es bleibt der eine Lesekern-Anschluss des
  Klons. Brücke: „wpp**“ → „fb_wpp**“ (Workflow PDF Pro liegt am selben Ursprung).
- **Einstellungen als eine Liste mit Zustand** (rot „…?“ = offener Schritt, grün ✓ = erledigt, grau = Wahl; Zeile 36 px, nur ein Abschnitt offen,
  gemerkt). Eigene Seite `sprache.html`: `lib/einstellungen-liste.ts` (Arbeitsplatz und Backup · Spracherkennung · Sprache und Mikrofon · Testfeld,
  `fb-einst-offen`), Zustand des Arbeitsplatzes `zustandVon` in `lib/arbeitsplatz/seite.ts` – in der Web-App ist die Wahl freiwillig, dort nie rot.
  PDF-Klon: Baustein `native-einstellungen.*` + `pro-bedienung.*`, vorbereitet von `familienbuero/wfpdf/fb-wpp-einstellungen.js` (Texterkennung als
  Kasten, Satz „Speicher“ unter „Weiteres“, weil es hier keine Tresor-Ablage gibt). Brücke auch „pro**“ → „fb_pro**“. Proben:
  `einstellungen-liste.test.ts` 4, `sprache-probe.mjs` 35, `arbeitsplatz-probe.mjs` 30.
- Proben: `test/unit/wpp-bausteine.test.ts` 5, Browser `test/probe/wpp-dokument-probe.mjs` 61 (Teile laufen gleichzeitig, `NUR_TEIL=`, `FOTOS=`),
  `wfpdf-datenverlust-probe.mjs` 10, `wfpdf-probe.mjs` 32. Die Proben von Workflow PDF Pro laufen auch gegen den Klon (`WWW=` auf den Klon mit
  `native/` und `fb-*`); rot bleiben dort nur Teile, die dessen App-Hülle oder Bibliothek brauchen. Am Gerät ungeprüft.

## Fassung 0.1.16 nur für Android (22.12.2026, Entscheidung HS5)

Maske im Co-Piloten, Android ohne Neustart (Testbau ohne Veröffentlichung grün, Lauf 51066419070), CI-Job „PDF-Proben“. **Windows überspringt 0.1.16** (steht auf 0.1.14 und geht direkt auf 0.1.17). Grund: seit 0.1.15
bleibt eine im Seitenraster gelöschte Seite unsichtbar in der PDF. „Löschen“ ist darum bis 0.1.17 ausgeblendet (`fb-wfpdf-thema.css`, letzter Block; Probe
`wpp-dokument-probe.mjs`). Behoben in 0.1.17. Bilder: `docs/vorschau/0.1.16/`. Am Gerät ungeprüft.

## PDFs ohne Reste (22.12.2026, Fassung 0.1.17, Datenschutz)

In 0.1.15 blieben im PDF-Teil gelöschte Seiten unsichtbar in der Datei, in 0.1.16 war „Löschen“ ausgeblendet. Seit 0.1.17 schreibt der Baustein `pro-pdf-rein.js`
**Fassung 7** (Workflow PDF Pro 1.0.32, von HS5 freigegeben; Fassungen 1 bis 6 nicht) um `PDFDocument.save` alles ohne Reste; `native-pdf-rein.js` schließt ihn an und
bereinigt schon abgelegte Dateien beim ersten Lesen, nach einer Gegenprüfung. Gilt für Löschen, Als neues PDF, Zusammenführen, Aufteilen, Stapel, radierte Notizen und alte
Feldwerte. **pdf-lib wird nur in `workflow-pdf/index.html` geladen; jede neue Ladestelle braucht den Baustein** (Probe `wpp-bausteine.test.ts`).

- **Nie umgeschrieben** werden Dateien, die seit dem Einlesen nie geändert wurden (`unberuehrt`), fremde, unterschriebene und verschlüsselte.
- **Was zurückbleiben kann, wird gesagt:** ein Bild in einem gemeinsamen Verzeichnis (`gemeinsam`), eine frühere Fassung aus einem anderen Programm (`angehaengt`) und alles,
  was sich nicht aufräumen ließ. Hinweis einmal je Dokument, Vermerk `d.pdfRest`, Frage „Wirklich weitergeben?“ vor dem Teilen.
- Bausteine aus Workflow PDF Pro **1.0.32 @ `6f9e518`** (main), voller Nachzug. **Markieren:** kein Strich geht beim schnellen Weiterarbeiten, Dokumentwechsel oder Beenden verloren
  (vorher 0 von 8 nach einem Wechsel). Noch nicht gespeicherte Striche liegen in `WPPStricheNotstand1`; die Brücke macht daraus `FamilienbueroWPPStriche1`. **Jede neue Datenbank eines
  Bausteins gehört in `DBS`** (Probe `wpp-bausteine.test.ts`).
- **Zwei Fassungen auf einer Seite** (Fund K1, 23.12.2026): `native/pro-pdf-rein.js` muss VOR `assets/pro-pdf-rein.js` und `assets/pdf-rein-anschluss.js` stehen (so seit 0.1.18). Umgekehrt
  hält der Kern die ältere fest, hört von einem Rest nichts und warnt vor sauberen Dateien. Behoben im Kern 1.2.15, seitdem geht
  beides; die Reihenfolge bleibt. Probe in `pdf-rein-probe.mjs` (95), mit Gegenprobe.
- Einzeln nachziehen: `node bin/wpp-nachziehen.mjs --stand <Commit> --nur a.js,b.js` (Pin `einzeln`), danach `bin/wfpdf-nachziehen.mjs`.
- Proben `pdf-rein-probe.mjs` 74 (darin „Original byte-gleich“ mit Gegenprobe), `wpp-dokument-probe.mjs` 69 (Teil `striche`; gegen die alten Bausteine 4 rot). Am Gerät ungeprüft.

## Windows: Startskript gegen alte Offline-Worker (22.12.2026, seit 0.1.17)

`windows/ohne-worker.js` (Vorlage BookLedgerPro @ `5ec6581`, angepasst) läuft in der Windows-App vor jeder Seite: Es meldet einen Worker älterer Fassungen ab, lädt einmal neu und
lässt keinen neuen zu. Dafür steht das Fenster in `tauri.conf.json` mit `create: false` und entsteht in `main.rs`. Dokumente, Einstellungen und Sprachmodelle bleiben. Fehlt im PDF-Teil
die Brücke, kommt eine Meldung statt einer fremden Datenbank. Wechsel 0.1.14 → 0.1.17: `test/probe/windows-wechsel-probe.mjs` 9 (Browser, Gegenprobe ohne Skript) und
`windows/pruefung/wechsel.mjs` im echten WebView2 (`windows.yml` mit `pruefen=ja`, ohne Release).

## Handy-Ränder: Android-Tasten, Fensterleiste und quer (22.12.2026, seit 0.1.17)

- **`FensterRaender.java`** (gemeinsam für alle Pro-Apps, byte-gleich aus Workflow PDF Pro @ `69f31f3`, `handy/vorlagen/fenster/`) hält den Inhalt frei von Statusleiste, Tasten,
  Aussparung, Fensterleiste und Tastatur. `plugins-einbauen.mjs` setzt sie samt Einzeltest und einer Zeile nach `super.onCreate` ein. Capacitors eigener Abstand ist aus
  (`SystemBars.insetsHandling: disable`), sonst bricht der Einbau ab. In den Seiten keine Abstände von Hand: `env()` ist dort 0.
- **Keine Seite im Android-Paket verlangt `viewport-fit=cover`** (`handy/ohne-randlos.mjs` im Ablauf). Web-App und Windows behalten die Angabe, der Kern bleibt unberührt.
- **Co-Pilot am Handy quer:** das Eingabefeld lag unter dem Fensterrand. Bis 480 px Höhe nutzt das Fenster die ganze Höhe ohne Vorschlagszeile, bis 270 px (Tastatur) nur Kopf und Eingabe.
- **Kacheln unter Android 12:** der Bau schrieb `max-width: 900px` zu `width<=900px` um; ältere WebViews übergehen das, fünf abgeschnittene Kacheln standen in einer Reihe.
  `cssTarget` in `vite.config.ts` hält die alte Schreibweise, `bin/einfacher-server.mjs` bricht sonst ab. Offen: der Co-Pilot nutzt `svh`, das WebViews vor Fassung 108 nicht kennen.
- **Emulator:** `android.yml` mit `emulator=ja` (nie zusammen mit Signieren oder Veröffentlichen) misst `handy/raender-emulator.mjs` an Android 12 und 15: hochkant, quer, freies
  Fenster, Startseite und PDF-Teil; Gegenprobe ohne den Baustein. Bilder stehen verkleinert im Protokoll (Zeilen `BILD`). Nicht gemessen: Tastatur, Editor.
  Fehlermeldungen anderer Apps blendet die Messung aus (hide_error_dialogs), eigene Abstürze liest sie aus dem Ereignis-Protokoll.
- Proben `huellen.test.ts`, `wpp-dokument-probe.mjs` 69 (Teil `tasten`, mit Gegenprobe), `copilot-bau-probe.mjs` 33. Am Gerät ungeprüft.

## Ältere Importe aus dem Dokument heraus lesen (Klaus 22.12.2026, für 0.1.19)

Klaus: „ich habe es vergessen … dann direkt aus dem Dokument heraus den Scan starten“. Knopf „OCR“ einschalten (steht er schon auf Grün: aus und wieder an), `nachtraeglichLesen` in
`lib/pdf-import/index.ts`:

1. **Unverändert und Original gemerkt** → neu bauen, ohne Frage. Das Original liegt jetzt **je Dokument** in `FamilienbueroOCR1`, Schlüssel = SHA-256 der gebauten Datei (höchstens 20 Dokumente
   oder 200 MB, das älteste geht zuerst; nur für Dokumente mit ungelesenen Seiten, nach dem Lesen weg).
2. **Sonst aus dem Seitenbild im Dokument** (`im-dokument.ts`): der seitengetreue Import legt hinter jede Seite ein Bild „Seite1“, „Seite2“ …; Name und Lage überstehen das Speichern. Ergänzt werden
   nur ungelesene Seiten, alles andere bleibt, auch noch nicht gespeicherte Änderungen (`requestSaveDocument`). Kein Original nötig, keine Rückfrage. **Nur das Bild umhängen, nie seinen ganzen
   Lauf:** der Editor schreibt dort Getipptes in denselben Lauf.
3. **Fließtext und Folien** haben kein solches Bild: das Original mit demselben Namen, nach einer Rückfrage. Findet sich nichts zu lesen, sagt die App das und
   rät zum neuen Import (nur bei geöffneten Dateien, ein neues leeres Dokument bleibt still).

- „Geändert“ heißt: seit dem Öffnen je geändert, auch wenn inzwischen gespeichert. Danach gilt das Dokument als ungespeichert (`fb-ocr-ungespeichert`).
- `zip.ts` entpackt selbst, weil `deflate-raw` in WebViews vor 103 fehlt; jede Datei wird gegen ihre Prüfsumme geprüft.
- Grenze: Ein Scan mit einem Stempel ab 20 Zeichen gilt im Dokument als gelesen.
- Proben: `im-dokument.test.ts` 7, `ocr.test.ts`, `ocr-knopf.test.ts`; Browser `ocr-aeltere-probe.mjs` 20 (echter Editor und Lesekern, 1280 und 360 px, mit Gegenprobe), `ocr-probe.mjs` 34,
  `ocr-korrektur-probe.mjs` 46. Am Gerät und an echten Scans ungeprüft.

## Schriften gescannter Zeilen (für 0.1.19)

`lib/pdf-import/textkern.ts` fragt den Textkern des PDF-Teils (`schriftErkennen`) nach Schriftart, Größe, Fett und Kursiv jeder gelesenen Zeile; das Seitenbild kommt dafür in eine
einseitige PDF, die nur im Speicher lebt. Neu dabei: Calibri. Fehlt der Textkern, bleibt es bei Arial, das Lesen hängt nie daran. Rund 2 s mehr je Seite.

- Gemessen am Kandidaten `09b8c0f`: 19 von 24 erfundenen Zeilen ganz richtig. Fett und kursiv zugleich erkennt er noch nicht (1.0.34).
- Web-App ohne Netz: der Offline-Vorrat nimmt keine `.ttf` auf, dann bleibt es bei Arial.
- Fließtext: eine ganz fette oder kursive Zeile steht für sich.
- Proben `textkern.test.ts` 5, Browser `ocr-schriften-probe.mjs` 15 (echter Lesekern, Gegenprobe ohne Textkern). Nicht am Gerät, nicht an echten Scans.

## Maske: „Beschriftung: Wert“ und fremde Sprachen (Messung 22.12.2026, für 0.1.19)

- „Name: Jorin Mooskamp“ als einfache Zeile blieb bis 0.1.18 lesbar, Beschriftungen galten nur in Tabellen. `ausBeschriftung` in `tabellen-angaben.ts` liest sie jetzt auch dort, mehrere
  hintereinander und englisch („Address: …“); der Wert endet am Satzende. Eine Tabellenzeile zählt höchstens 300 Zellen (20 000 hielten die App über eine Minute an).
- Behoben mit WPP 1.0.33 (`lib/copilot/fremd.ts`). Ohne Profil blieben in 0.1.18 lesbar: russisch 9 von 11 Angaben (Namen, Anschrift, Geburtsdatum, Pass, Telefon mit 8, ИНН), englisch 6 von 12
  (Namen ohne „Mrs.“, Anschriften, Geburtsdaten). Namen aus dem Profil werden auch dort verdeckt, russisch gebeugt nicht.
- Ein Name mitten im Satz ohne Anrede bleibt in jeder Sprache lesbar.
- **Rufnummer direkt hinter „-“, „/“, „Nr. 4711,“ oder „03.01.2027-“** blieb in 0.1.18 lesbar (Fund HS5 23.12.2026; seine vier Beispiele waren hier schon dicht). `telefon.ts` beginnt jetzt überall
  außer mitten in einer Zahl und hinter einem Großbuchstaben. Probe `copilot-telefon.test.ts` 10: 33 Formen × 16 Anfänge × 11 Enden, mit Gegenprobe.

## „Mit KI übersetzen“ im PDF-Teil nur mit Maske (Datenschutz, für 0.1.19)

⚠ Fund der Privaten Akte, 23.12.2026, hier an der abgefangenen Anfrage nachgemessen: **bis 0.1.18 ging der Text im Klartext** an den gewählten Anbieter (nur mit eigenem Schlüssel und nach Rückfrage).
Keine Zwischenfassung (Entscheidung HS5).

- Der Kern ab 1.2.14 fragt `WFP.kiMaske`. Sie steht im **ersten Skript der Seite** (`fb-wfpdf-bruecke.js`, Abschnitt 2d), samt `kiMaskePflicht` für den Kern ab 1.2.15. Lädt die Maske nicht, geht nichts
  hinaus; fehlt die Brücke, startet der PDF-Teil nicht.
- Gerechnet wird in `lib/copilot/ki-maske.ts` mit dem Tor des Co-Piloten: erst das ganze Dokument lernen, dann jeden Absatz einzeln verdecken. Einträge mit persönlicher Beschriftung gehen ganz
  verdeckt hinaus. „darf die KI sehen“ gilt hier nicht. In einer Sprache ohne Regeln wird gefragt.
- Einstieg über Vite (`ki-maske-klon.ts`); die feste Adresse `dist/fb-ki-maske.js` schreibt `bin/ki-maske-adresse.mjs`.
- „Mit KI erkennen“ (Seiten als Bild) ist aus, siehe Abschnitt Kern 1.2.16.
- Proben `ki-maske.test.ts` 9, Browser `ki-maske-probe.mjs` 18 (echte Oberfläche, Anfrage abgefangen; Gegenproben ohne Anschluss, ohne Maske, ohne Brücke). Keine echte Anfrage, nicht am Gerät.

### Unabhängige Prüfung durch HS-WPP (23.12.2026, Stand 6f24c28 nicht freigegeben, behoben)

- **Ursache:** Was vorab verdeckt wird (Beschriftung, Fremdsprache, Rufnummer, was das offene Dokument oder eine frühere Nachricht verraten hat), nimmt der gepinnten Maske den Halt für das
  daneben („Dorf 7“ über „26912 Tönning“).
- **Das Netz** (`lib/copilot/netz.ts`, Vorschlag HS-WPP): Das ganze Tor der 0.1.18 läuft eingefroren mit (`familienbuero/maske-netz/0.1.18/`, **nie ändern**, Prüfsumme in der Probe), mit genau dem, was
  es damals gewusst hätte (Profil und alte Regeln, eigenes Gedächtnis je Gespräch). Verdeckt wird die **Vereinigung** (`stellen`, `vereinen` in `tor-dicht.ts`); was das Netz sperrt oder woran es scheitert,
  geht nicht hinaus. **Neue Funde nie an das Netz geben**, dann kann nichts neu lesbar werden.
- Vergleich `copilot-alt-neu.test.ts`: Zufallstexte gegen 0.1.18, am Tor und durch die ganze Brücke (Dokument markiert, drei Nachrichten, Kopieren), Ziel 0 neu lesbar. Von Hand mehr:
  `ZAHL=4000 SAAT=5 npx vitest run …` (rund 8 Minuten).
- **Zusammenhang (Fund PA):** Suchtreffer kommen ohne Nachbarzeilen, beim Vorlesen steht „[Absatz 3]“ zwischen Straße und Ort. Darum lernt `namenImDokument` am Gerät aus dem ganzen Dokument auch Anschriften
  und Geburtstage. Personentabellen auch mit „ · “, „ – “, „ / “ (`TRENNER`, nur mit Kopfzeile); „⟦NAME-1⟧ von der Heide“ geht ganz verdeckt hinaus (`NAME_WEITER`). Ohne Kopfzeile bleibt eine solche Zeile lesbar.
- Werte hinter einer Beschriftung enden vor kleingeschriebenem Satz, Betrag und Datum. „Mit KI übersetzen“ lernt das ganze Dokument einmal (100 Seiten rund 11 s). `nummernEinsetzen` ersetzt für reine
  Nummern das Suchmuster des Bausteins `werteVerdecken`, dessen Übersetzung je Nummer rund 170 ms kostete; Probe vergleicht beide.
- Je Befund eine Probe in `copilot-befunde.test.ts`. Der Co-Pilot fragt jetzt auch bei Sprachen ohne Maskenregeln (einmal je Gespräch); lassen sich „Meine Angaben“ nicht öffnen, geht nichts hinaus.
  Dann: „Erneut versuchen“, oder nach Rückfrage beiseitelegen (`fb-ki-profil-kopie-v1`, verschlossen); wird die Kopie wieder lesbar, lässt sie sich zurückholen, sonst „Alte Kopie löschen“ mit Rückfrage. Ein „alles löschen“ hat das Familienbüro nicht. Die Angaben liegen **nicht
  im Tresor**, das Geheimnis liegt im selben Speicher: nirgends anderes behaupten.
- Offen, wie in 0.1.18: „An Ida Brink, …“ mitten in der Zeile und „Eheleute Mara und Malte …“ hinter anderem Text können lesbar bleiben (kommt mit der gemeinsamen Maske).

## Mikrofon nach „Stopp“ aus (Befund HS-WPP 22.12.2026, für 0.1.19)

Bis 0.1.18 blieb das Mikrofon bei Whisper („Auf dem Gerät“) an, wenn „Fertig“ kam, bevor es offen war: der gepinnte Sprachkern (`aufnehmen`) verschluckt diesen Stopp. Und während
Android nach der Erlaubnis fragte, ging der Stopp im Editor und im Co-Piloten verloren. `lib/sprache/aufnahme-sicher.ts` beendet sofort und schließt ein Mikrofon, das noch aufgeht;
Editor und Co-Pilot starten **nur über `diktatStarten`** (gibt den Halt sofort zurück), das Testfeld nimmt `aufnehmenSicher`. Sprachkern unverändert; ist er an der Quelle behoben (MR, MX), wird
die erste Probe in `mikrofon-stopp.test.ts` (17, mit Gegenproben) rot: dann kann der Baustein weg. Browser `editor-mikro-probe.mjs` 25, `sprache-probe.mjs` 35. Echtes Mikrofon ungeprüft.

Drei weitere Fälle (Befund PB, 22.12.2026):

- **Kern scheitert nach dem Öffnen** (kein Tonkanal frei): das Mikrofon blieb an, `aufnehmenSicher` schließt es jetzt.
- **Android-App:** das Plugin kannte bis 0.1.18 keinen Stopp, bevor es läuft (Erlaubnis-Frage), und fing danach doch an; seit 0.1.19 sagt es den Anfang ab. `androidHoeren` und die Weiche der Brücke
  im PDF-Teil enden darum sofort und halten an, was dann noch anfängt. Im Testfeld läuft das Einstellen als `vorher` in `aufnehmenSicher`; „Fertig“ gilt auch währenddessen.
- **Browser mit fest gewähltem Mikrofon:** war schon dicht, auch wenn das Mikrofon des Geräts einspringt; jetzt mit Probe.
- Dazu im Plugin (`AndroidDiktatPlugin.java.vorlage`): der 3-Sekunden-Nachlauf eines Stopps beendete ein neues Diktat, das schon lief. Neue Prüfsummen in
  `docs/BAUANLEITUNG_SPRACHEINGABE.md`. `AndroidDiktatPluginTest` (Robolectric) läuft im Android-Bau mit; gegen die alte Fassung rot. Am Gerät ungeprüft.

**Stummer Dienst (Befund HS-WPP, 23.12.2026, Android 12):** nahm Androids Erkennung den Auftrag an und schwieg, hörte die App endlos zu. Das Plugin hat jetzt einen Wächter: 4 s ohne jede Antwort →
`keine-antwort`; verstummt er später 20 s lang, wird neu verbunden, beim dritten Mal in Folge Ende. Dann übernimmt das Sprachfenster des Systems mit dem
Hinweis „Jetzt hört Google zu“ (Editor, Co-Pilot, PDF-Teil), aber nur, wenn noch kein Wort kam und „Android“ bloß die Vorgabe ist; wer es selbst gewählt hat, bekommt nur die Meldung.
Über 3 s ohne ein Wort: „Nichts gehört.“ Unser Plugin nutzt kein `createOnDeviceSpeechRecognizer`. Proben `AndroidDiktatPluginTest` 9 (gegen die alte Fassung 3 rot), `android-diktat.test.ts` 11. Nicht am Gerät.

## Fassung 0.1.18 (22.12.2026, Android und Windows; Freigabe HS-WPP, Entscheidung HS5)

- **Klon auf Workflow PDF 1.2.13** @ `93a91f8`. Der Kern lädt `pro-pdf-rein.js` jetzt selbst (doppelt geladen ist gewollt, die neuere Fassung gilt). Vor dem Weitergeben
  warnt je Weg genau einer, Kern oder Baustein (`pdf-rein-probe.mjs` 91, mit Gegenprobe). Bei „ausfüllbar“ aus einer unterschriebenen PDF fragt es unnötig, bis WPP 1.0.33.
- `richter-sperre.js` gehört zum Kern und sperrt nur den KI-Richter im Mycel-Fenster (Modul 04). „Mit KI erkennen“ bleibt. Probe `workflow-pdf.test.ts`.
- **Telefonnummern ohne „Tel.“** (`lib/copilot/telefon.ts`): mit Klammern, „ / “, am Stück, auch hinter einer Zahl („Lindenweg 12 (04321) …“) oder „Fon.“. Angaben über 300 Zeichen
  werden zerlegt (`LANGE_ANGABE` in `tor-dicht.ts`), kurze Teile („Bo“, „A7“) bleiben dabei. Scheitert die Maske
  trotzdem, geht nichts hinaus, und es erscheint nur ein fester Satz (`stumm`, `fehlerSatz` in `bruecke.ts`). Probe `copilot-telefon.test.ts` 8.
- Grenzen, lesbar: „0 43 21 98 76 54“, „0 171 2345678“, „[0171] …“, zwei Leerzeichen oder „//“ nach der Vorwahl, Vollbreite- und arabische Ziffern, die zweite Nummer hinter „oder -55“,
  zwei Nummern nur mit Leerzeichen hintereinander, „06/19 04321/987654“, „Tel./(04321) …“, eine Nummer direkt hinter einem Großbuchstaben.
  Unnötig verdeckt, kommt richtig zurück: „Pos. 010 020 030 040“, „Kapitel 01-05 06-10“, „Nr.0815/4711“, „12 000 000 Euro“ (die gepinnte Maske selbst).

## Gescannten Text im Schreibprogramm korrigieren (Klaus 22.12.2026, Fassung 0.1.15)

Nachgestellt mit einem erfundenen Scan (gerade, 1,5° schief, mit Rand und Textschicht, ganze Seite mit Textschicht, mit Stempel):

- **Schiefer Scan → Zeilen riesig und übereinander:** die zurückgerechneten Kästen des Lesekerns wachsen mit der Zeilenlänge. `seiteErkennen`
  rechnet nicht mehr zurück, sondern meldet `winkel`; `lesen.ts` zieht das Seitenbild ebenso gerade (`geradeZiehen`). **Nie wieder zurückrechnen.**
- **Maus verschob die Zeile statt zu markieren, Doppelklick ohne Wirkung:** der Kern nimmt 10 Bildpunkte um jede Rahmenkante als Griff, eine Zeile ist
  nur ~20 hoch. Guard 20 `schmale-rahmen.ts`: Griff höchstens ein Fünftel der Rahmenhöhe (Kern unverändert).
- **Längere Korrektur lief in die nächste Zeile:** Rahmen reicht bis zur nächsten Spalte bzw. zum Seitenrand (`rahmenBreite`).
- **Zeilenanfang in Calibri 11:** der Lauf mit dem Seitenbild und die Absatzmarke tragen jetzt die Schrift der Zeile.
- **Scan mit Textschicht:** füllt ein Bild die halbe Seite (`scanBild`) und liegt der Text darauf, bleibt es Hintergrund; der Übermal-Kasten reicht bis
  zum Ende der gescannten Schrift. **Scan mit Stempel** (< 200 Zeichen echter Text) wird trotzdem gelesen, der Stempel nicht doppelt.
- Offen (gemeinsamer Baustein „Text ändern“ aus Workflow PDF Pro, hier nicht nachbauen): Fett/Kursiv und Schriftart des Scans, Umbruch über mehrere Zeilen.
- Proben `ocr-korrektur.test.ts` 6, `schmale-rahmen.test.ts` 3, Browser `test/probe/ocr-korrektur-probe.mjs` 46 (gegen den Bau 0.1.14: 15 rot). Nicht am Gerät.

**Workflow PDF 1.2.6 im Klon** (main @ `39dc2de`): lange Arbeit im Hintergrund schreibt über `WFP.dokSetzen` nur ihre eigenen Angaben. Die Brücke reicht es
unverändert durch; `wfpdf-datenverlust-probe.mjs` 12, Drehen beim Tippen in `wpp-dokument-probe.mjs` 61, je mit Gegenprobe.

## Veröffentlichung 0.1.21 – Android, Windows, Web-App (29.12.2026)

Von main `e0f86fd` (#72): `android-v0.1.21` (Lauf 52418874315, APK 258 058 256 B, SHA-256 `11bc576e…f93d`, versionCode 121), `windows-v0.1.21` (Lauf 52418893585, Setup
220 599 418 B, SHA-256 `cf33718f…6a63`), Pages (Lauf 52411965932). Nachweis `docs/VEROEFFENTLICHUNG-0.1.21.json` – **nicht erneut ausgeben; nächste Fassung 0.1.22.**

## Veröffentlichung 0.1.20 – Android, Windows, Web-App (26.12.2026)

Von main `a6739e0` (#70): `android-v0.1.20` (Lauf 51921075450, APK 258 013 112 B, SHA-256 `6f687c24…5325`, versionCode 120), `windows-v0.1.20` (Lauf 51921089990, Setup
220 594 857 B, SHA-256 `b1e134e9…3fce`), Pages (Lauf 51918075874). Nachweis `docs/VEROEFFENTLICHUNG-0.1.20.json` – **nicht erneut ausgeben; nächste Fassung 0.1.21.**
Enthalten ist nur die Suche im PDF-Teil; was unter „Offen“ noch mit 0.1.20 vorgemerkt ist, ist nicht dabei.

## Veröffentlichung 0.1.19 – Android, Windows, Web-App (23.12.2026)

Von main `7d8d544` (#67): `android-v0.1.19` (Lauf 51297223817, APK 258 000 626 B, SHA-256 `4bab6781…c29c`, versionCode 119), `windows-v0.1.19` (Lauf 51297227241, Setup
220 524 439 B, SHA-256 `ae79b038…92a9`), Pages (Lauf 51299886519). Nachweis `docs/VEROEFFENTLICHUNG-0.1.19.json` – **nicht erneut ausgeben; nächste Fassung 0.1.20.**
⚠ Pages musste HS5 von Hand starten: In der Squash-Nachricht stand der Vermerk, mit dem GitHub Läufe überspringt (aus Zwischen-Commits). **Ihn in keinem Commit mehr verwenden.**

## Veröffentlichung 0.1.18 – Android, Windows, Web-App (22.12.2026)

Von main `b2ce74a` (#66): `android-v0.1.18` (Lauf 51168980004, APK 254 273 432 B, SHA-256 `79692189…f577`, versionCode 118), `windows-v0.1.18` (Lauf 51171238916, Setup
217 298 978 B, SHA-256 `b03ad09b…e796`), Pages (Lauf 51168984266). „Genau“ liest im echten WebView2 (Lauf 51175652500). Nachweis `docs/VEROEFFENTLICHUNG-0.1.18.json` –
**nicht erneut ausgeben; nächste Fassung 0.1.19.**

## Veröffentlichung 0.1.17 – Android, Windows, Web-App (22.12.2026)

Von main `d8318ea` (#62): `android-v0.1.17` (Lauf 51138735365, APK 254 219 703 B, SHA-256 `cb1ace6e…6e91`, versionCode 117), `windows-v0.1.17` (Lauf 51140529997, Setup
217 258 091 B, SHA-256 `0c6bb667…1cbf`), Pages (Lauf 51138739440). Nachweis `docs/VEROEFFENTLICHUNG-0.1.17.json` – **nicht erneut ausgeben; nächste Fassung 0.1.18.**

## Veröffentlichung 0.1.16 – nur Android (22.12.2026)

`android-v0.1.16` von main `b6078f3` (Lauf 51079373750, zweiter Versuch nach 429 von Maven Central; APK 254 182 646 B, SHA-256 `64e80cd5…e795`, versionCode 116),
Web-App über Pages (Lauf 51079297076). Windows bleibt 0.1.14. Nachweis `docs/VEROEFFENTLICHUNG-0.1.16.json` – **nicht erneut ausgeben; nächste Fassung 0.1.17.**

## Veröffentlichung 0.1.15 – nur Android (22.12.2026)

**Android veröffentlicht** (ausgelöst von HS5, Stand main `186e0c3` = #59, dazu #57 und #60): `android-v0.1.15` (Lauf 51041381096, APK
254 178 462 B, SHA-256 `dbb6be63…3441`, versionCode 115, Zertifikat `f3c5b518…ff0c`; im selben Lauf auf den Update-Server gelegt und
von außen geprüft). Web-App über Pages vom selben Stand (Lauf 51041268748). Laut Hauptsitzung anonym geladen und gegen die `.sha256`-Datei
geprüft. **Windows 0.1.15 wird nicht veröffentlicht:** den Lauf 51041385729 hat die Hauptsitzung wegen eines Datenschutz-Funds abgebrochen
(gelöschte PDF-Seiten bleiben in der Datei). Die Behebung kommt mit **0.1.17** – 0.1.15 nicht erneut ausgeben. Marktplatz Spezial spiegelt
selbst: Android 0.1.15, Windows bleibt 0.1.14.

## Workflow PDF 1.2.5 im Klon: kein Datenverlust (21.12.2026, Fassung 0.1.14)

Klon nachgezogen auf Workflow-PDF main @ `82efe68` (PR #151, darin 1.2.3 #149): „Seite anhängen“ bleibt beim Dokument, das beim Start
offen war (vorher überschrieb ein Wechsel das andere), und das Ergebnis der Prüfung beim Öffnen wird mit `DB.aendern(store, id, fn)` in
einer Transaktion geschrieben (vorher ging eine gleichzeitige Änderung verloren). `aendern` nimmt eine Funktion: **ein Tor, das DB-Methoden
über eine feste Liste oder `structuredClone` weiterreicht, muss `aendern` anbieten.** Die Hülle hat keins (die Brücke benennt nur
Datenbanken um, unverändert); Probe `test/unit/workflow-pdf.test.ts` mit Gegenprobe. Browser `test/probe/wfpdf-datenverlust-probe.mjs` 9
(gebauter Stand; Gegenproben ohne Brücke, mit get/put, mit `app.js` aus 1.2.2 → B überschrieben) · `wfpdf-probe.mjs` 32. Am Gerät ungeprüft.

**Veröffentlicht 21.12.2026** (Hauptsitzung HS5, Stand main `22d6523` = #55): Web-App über Pages (Lauf 50922457114), Android
`android-v0.1.14` (Lauf 50922511249, APK 253 947 434 B, SHA-256 `b4cae1bd…61f7`, versionCode 114, Zertifikat `f3c5b518…ff0c`; im selben Lauf auch auf den
Update-Server gelegt und von außen geprüft), Windows `windows-v0.1.14` (Lauf 50922515191, Setup 217 019 070 B, SHA-256
`b91721dd…a996`). Größen und Prüfsummen gleich den Angaben an den Releases; ohne Anmeldung geprüft laut Hauptsitzung –
**nicht erneut ausgeben; nächste Fassung 0.1.15.** Marktplätze: keine Fassung einzutragen – Marktplatz Spezial spiegelt die Releases
selbst (family-project `server/spezial`), die Einträge in PWA Toolpoint und family-projekt.de tragen keine Nummer. Ob der Spiegel
0.1.14 schon zeigt, ist nicht gemessen.

## Texterkennung „OCR“ im Schreib- und Folienprogramm (Klaus 18.12.2026, Fassung 0.1.13)

**Veröffentlicht 19.12.2026** (Hauptsitzung HS5, Stand main `2e3eeeb` = #53): Web-App über Pages (Lauf 50417117937), Android `android-v0.1.13`
(Lauf 50417116765, APK 253 943 338 B, SHA-256 `ea16a0b8…b232`, versionCode 113, Zertifikat `f3c5b518…ff0c`), Windows `windows-v0.1.13`
(Lauf 50417119033, Setup 217 018 201 B, SHA-256 `719797a8…255a`). Beide Dateien ohne Anmeldung geladen, SHA-256 gleich der `.sha256`-Datei
bzw. der Prüfsumme der Veröffentlichung – **nicht erneut ausgeben; nächste Fassung 0.1.14.** Abschluss: `docs/BRIEF_ABSCHLUSS_2026-12-19_OCR-KNOPF.md`.

Klaus (über die Hauptsitzung, nach mehreren Vorschauen): **EIN runder Knopf mit Klaus' O-C-R-Zeichen** oben in der Kopfleiste
(Ring links weiß/rechts orange, C orange, R weiß; Vorlage `docs/vorlagen/ocr-knopf-vorlage.png` vom Zweig `claude/ocr-knopf-bild`,
als SVG nachgebaut, `OCR_ZEICHEN`), **kein Text**. Eine kleine Lampe unten rechts (Neon: heller Kern, weißer Rand, weicher Schein)
leuchtet **grün `#3f9b5a` = an, rot `#c62828` = aus** (Variante A), **ab Werk an**; der Name sagt, was ein Druck bewirkt
(`aria-label`/Hinweis „Texterkennung einschalten/ausschalten“). **Ausnahme vom Knopfmaß 28: 32 × 32**, weil bei 28 px das „R“
kaum lesbar war (Klaus: O, C, R müssen gut erkennbar sein). Zeichen 26 px oben links, Lampe 9 px (weißer Rand 1,5 px, Neon-Schein ~3 px) als Plakette in der freien Ecke
unten rechts – berührt nur den Ring, nicht C oder R, bleibt im 32er-Feld (Proben „Lampe ganz im Knopf“, „nicht über C oder R“). Kontrast in der Probe gemessen: Lampe gegen
hellen Rand 3,5:1 (grün) / 5,6:1 (rot), gegen Orange 1,4:1 / 2,2:1 (Grün und Orange trennt vor allem der Farbton – darum der weiße
Rand). Nur Schreib- und Folienprogramm (dort gibt es den PDF-Import), nicht in der Tabelle.
`lib/onlyoffice/ocr-knopf.ts` (gesetzt wie Farbknopf/Mikrofon vorn in die rechte Knopfgruppe), gemerkt `fb-ocr`.
**Handy (unter 760 px, Klaus' Wahl A):** der Knopf steht in der zweiten Zeile rechts neben „Mehr“ (Werkzeuge und „Mehr“ rücken
52 px nach links, 12 px Abstand zum Rand), die Reiter oben bleiben wie ohne Knopf (in der Kopfleiste hätte er „Startseite“ abgeschnitten: 141 → 71 px);
beim Drehen wechselt er den Platz (`ocrKnopfPlatzieren`).

- **Vorbild „Ordnung auf Japanisch“** (PDF mit eingebauter Textschicht): gescannte Seiten sollen danach genauso wirken. Darum geht
  das Ergebnis der Erkennung als „Stücke“ in **denselben Weg** wie eine Textschicht (`pdfLesen` in `lib/pdf-import/lesen.ts`): jede
  Zeile ein Textrahmen an ihrer Stelle, die Schrift im Seitenbild übermalt, der Scan bleibt Hintergrund (erkannte Seite: keine
  ausgeschnittenen Bilder, sonst läge der Scan über dem Text). Seite „ohne Text“ = unter 20 Zeichen Textschicht (wie die Scan-Suche).
- **Erkennung:** nur „Genau“ – der Lesekern aus dem Klon (`workflow-pdf/assets/lesekern/seite-putzen.js` + `paddle-leser.js`, per
  `<script>` geladen, Klon byte-gleich), putzen → PaddleOCR → Kästen zurückgerechnet (`lib/pdf-import/ocr.ts`). Gemessen am
  Lesekern: Oberkante des Zeilenkastens = Grundlinie − 0,8 Größen (= `oben`), Höhe hängt an Unterlängen → Größe aus Höhe UND
  Breite (≤ 1,1 × Höhe, nicht breiter als die Zeile im Scan). Wortkästen sind am Rand zu knapp → **ein Stück je Zeile**, nur eine
  große Lücke (Spalte) trennt. Scheitert die Erkennung, bleibt die Seite Bild, Meldung „Texterkennung ging nicht …“.
- **An:** beim Import (Datei öffnen PDF, „PDF importieren“ Fließtext/seitengetreu, Folien) werden Scan-Seiten gelesen; statt des
  Kastens eine **schmale Zeile** „Seite 2 von 4 wird gelesen …“ mit wackelnden Punkten (`fortschrittsZeile`). **Aus:** nichts wird
  gelesen. **Nachträglich:** Einschalten, während ein importiertes Dokument mit ungelesenen Scan-Seiten offen ist → das gemerkte
  Original (IndexedDB `FamilienbueroOCR1`, nur das letzte; Name = Datei im Editor) wird mit Erkennung neu gebaut und im selben Editor
  geöffnet, Zeile unter der Kopfleiste; seit dem Import geändert → eine Rückfrage. Original-PDF unverändert.
- ⚠ Gefunden: PDF.js übergibt die Bytes an seinen Worker – danach ist das `Uint8Array` leer; das Original darum vorher als Blob kopieren.
- Proben: `test/unit/ocr.test.ts` 11, `ocr-knopf.test.ts` 5; Browser `test/probe/ocr-probe.mjs` 34 (echter Lesekern, erfundener
  4-seitiger Scan: vorher kein Text, nachher 4/4 Seiten mit Text; **Gegenprobe Knopf aus → nichts gelesen**; nachträglich per Knopf
  4/4; 1280 und 360 px; Folien ja, Tabelle nein). Diagnose für Proben: `sessionStorage fb-ocr-lauf`. Nicht am Gerät, nicht an echten Scans.

## Workflow PDF 1.2.2 im Klon (10.12.2026, Fassung 0.1.12)

Klon nachgezogen auf Workflow-PDF main @ `dff5a88` (PR #148): Prüfung auf versteckte Anweisungen beim Öffnen (bis 60 Seiten von selbst,
ab 61 die Frage), Lesekern Fassung 2, Band-Fix. Das Prüfergebnis liegt als `pruefung` im Fach `docs` der bestehenden Datenbank – über die
Brücke `FamilienbueroWFPDF1`; Brücke unverändert. `wfpdf-probe.mjs` 32: Prüfung läuft beim Öffnen, Ergebnis von außen in `FamilienbueroWFPDF1`,
Gegenprobe ohne Brücke → Datenbank der Web-App; Umhüllung prüft jetzt gegen `WFPSeitePutzen.FASSUNG` (vorher fest 1). Fund in der Probe:
`waitForFunction` mit async-Prädikat wartet nicht (Promise gilt als wahr) – darum echtes Abwarten in einer Schleife.

## Workflow PDF 1.2.1 im Klon (09.12.2026, Fassung 0.1.11)

**Veröffentlicht 10.12.2026** (durch die Hauptsitzung, Stand main `e353f2d`): Web-App über Pages, Android `android-v0.1.11`
(Lauf 48441063951, APK 253 930 153 B), Windows `windows-v0.1.11` (Lauf 48442176793, Setup 216 881 564 B) – **nicht erneut ausgeben;
nächste Fassung 0.1.12.**

Klon nachgezogen auf Workflow-PDF main @ `65c815d` (PR #147): gescannte PDFs werden beim Öffnen erkannt, die Suche findet erkannten Text
und sagt währenddessen „Text wird noch erkannt“. Die Ergebnisse liegen im Fach `texte` der bestehenden Datenbank – über die Brücke
`FamilienbueroWFPDF1`; keine neue Datenbank, kein neuer Schlüssel, Brücke unverändert. `wfpdf-probe.mjs` 29: Bild-PDF erkannt, Suche
findet, Lesekern des Klons putzt, Ergebnis von außen in `FamilienbueroWFPDF1` (nicht `WorkflohPDF1`); Gegenprobe ohne Brücke.

## Wahl „Android“ geklärt (09.12.2026, Fassung 0.1.10)

**Veröffentlicht nur für Android** (Hauptsitzung, Stand main `99b8ad1`): `android-v0.1.10` (Lauf 48435431948, APK 253 926 057 B);
Windows 0.1.10 bewusst übersprungen (Windows ging von 0.1.9 direkt auf 0.1.11) – **nicht erneut ausgeben.**

Klaus sah unter Einstellungen › Spracherkennung nur „Google“ und „Auf dem Gerät“. Befund: die Wahl „Android“ ist seit 0.1.7 gebaut und
in der veröffentlichten APK 0.1.8 enthalten (Plugin `AndroidDiktat` in classes.dex, Knopf im Seitencode) – sie erscheint **nur in der
Android-App** (Web-App und Windows: 2 Knöpfe, so gewollt). Wer sie nicht sieht, ist in der Web-App/PWA oder in einer APK vor 0.1.7.
Neu: ⓘ erklärt „Android“ (wie Workflow PDF Pro, aber mit dem, was unser Plugin tut: ohne Fenster, hört bis „Fertig“; **kein**
`createOnDeviceSpeechRecognizer` wie in WPP – das am Tablet gelobte Verhalten bleibt). Probe `sprache-probe.mjs` 29: App 3 Knöpfe
Google · Android · Auf dem Gerät, Browser 2, Gegenprobe App ohne Plugin → 2.

- **EINE Wahl für alle Programme (Klaus 09.12.):** Text, Tabelle, Folien (`editor-mikro.ts`) und Co-Pilot (`fenster.ts`) gehen über
  `diktieren` (`lib/sprache/diktat.ts`) und lesen `fb-spracherkennung`. Der PDF-Klon (Workflow PDF) bekommt sie über die Brücke
  (`fb-wfpdf-bruecke.js?v=3`, Abschnitt 2c, Klon unverändert): in der Android-App setzt sie `window.SpeechRecognition` auf eine Weiche –
  „Android“ → `AndroidDiktat`, sonst Sprachfenster `ProSpeech` (wie „Google“ im Editor); „Auf dem Gerät“ gibt es im Klon nicht
  (dort Sprachfenster). Im Browser bleibt die Erkennung des Browsers. Proben je Programm mit Gegenprobe (Wahl „Google“ → nicht das
  Plugin): `editor-mikro-probe.mjs` 25, `copilot-fenster-probe.mjs` 38, `wfpdf-probe.mjs` 24 (dazu: ohne Brücke ignoriert der Klon die
  Wahl). Von Hand rot: `diktieren` ignoriert die Wahl → Co-Pilot-Probe rot.

## Workflow PDF 1.2.0 im Klon (09.12.2026, Fassung 0.1.9)

**Veröffentlicht 09.12.2026** (durch die Hauptsitzung, Stand main `92fb78e`): Web-App über Pages, Android `android-v0.1.9`
(Lauf 48429747552, APK 253 926 057 B, signiert, Update-Server mit Feed), Windows `windows-v0.1.9` (Lauf 48430951011, Setup 216 865 965 B) –
**nicht erneut ausgeben.**

Auftrag der Leitsitzung (Klaus hat bauen und zusammenführen freigegeben; Release-Abläufe startet die Hauptsitzung).
Klon nachgezogen auf Workflow-PDF main @ `ad056ce` (= PR #146 gemergt): Lesekern „Seiten putzen“, Texterkennung „Genau“
(PaddleOCR, ONNX Runtime Web) oder „Schnell“ (Tesseract), „Stapel prüfen“. Klon +28 MB (32 → 60 MB).

- **Brücke** (`fb-wfpdf-bruecke.js?v=2`): Tabelle `DBS` – auch die neue Datenbank `WorkflohPDFStapel1` → `FamilienbueroWFPDFStapel1`,
  sonst teilte der Klon den Stapel mit der Web-App Workflow PDF am selben Ursprung (github.io). Schlüssel `wfp_*` → `fb_wfp_*` wie `wfpdf_*`.
  Probe `test/unit/workflow-pdf.test.ts` sucht jeden Datenbanknamen im Klon in der Tabelle; Gegenprobe 1 Byte → rot.
- **Keine Isolation (COOP/COEP) in Web-App, APK und Windows** – benannte Grenze wie beim Sprachkern: sie würde die Editor-Rahmen
  blockieren. Folge: ab Werk „Schnell“ (Tesseract); „Genau“ ist wählbar und rechnet auf einem Faden. CSP: Web-App/Windows ohne
  (Tauri `csp: null`), Klon ohne eigene. Capacitor 8 liefert `.mjs` als JavaScript.
- **Kein eigener Stapel- oder Lesekern-Anschluss:** das Familienbüro nutzt nur den im Klon mitgelieferten (sonst doppelte Umhüllung von
  Tesseract, zwei Stapel-Werkzeuge). Unit-Probe prüft das, Browser-Probe zählt Leiste, Skripte, Einstellungsabschnitt und Umhüllung.
- Browser-Probe `test/probe/wfpdf-probe.mjs` 21 (gebauter Stand, beide Leser lesen eine gezeichnete Seite, Stapel einmal da, Datenbanknamen
  von außen gesehen, 360 px; Gegenproben ohne Brücke und mit doppeltem Stapel-Skript). Am Gerät ungeprüft.

## Ein Arbeitsplatz, zwei Fragen (Klaus 03.12.2026, Sitzungskette; Fassung 0.1.8)

**Ausgabe 0.1.8 (Klaus 04.12.2026: „Genehmigung für die Freigabe … Veröffentlichung“; Zuteilung der Hauptsitzung: diese Sitzung gibt Familienbuero-Pro aus):**
Web-App über Pages, Android `android-v0.1.8` (signiert, Update-Server mit Feed), Windows `windows-v0.1.8` – **nicht erneut ausgeben; nächste Fassung 0.1.9.**

Plan und Kette: Privat-Brain-Pro `docs/PLAN_2026-12-03_EIN-ARBEITSPLATZ-ZWEI-FRAGEN.md`, `docs/KETTE_2026-12-03_EIN-ARBEITSPLATZ.md`.
**Regel: Ein Gerät, ein Arbeitsplatz. Jede Kopie auf einem anderen Datenträger. Von Gerät zu Gerät über das Backup.** Der Nutzer wählt nur
den **Speicher**, nie einen Ordner. Abschluss dieser Sitzung: `docs/BRIEF_ABSCHLUSS_2026-12-04_EIN-ARBEITSPLATZ.md`.

- **„Arbeitsplatz und Backup“** (seit 0.1.15 eine Zeile der Einstellungsliste) oben auf der Einstellungsseite (`sprache.html`, Zahnrad; Titel jetzt „Einstellungen“), `lib/arbeitsplatz/seite.ts`:
  „Wo arbeitest du?“ und „Wohin sicherst du?“ je mit „Speicher wählen“, „Jetzt sichern“, „Backup einlesen“; Erklärungen hinter ⓘ, keine Kästen im Kasten.
- **Arbeitsplatz:** Pro-Tresor am Inhalt gefunden (`tresorordner.json`; Android über `Hauptordner.suchen` des Tresor-Pakets), sonst `Family_Projekt_de/`
  (vorhanden oder neu); darin der eigene Ordner **`Familienbuero/`** (unverschlüsselt, nur das Familienbüro schreibt hinein). Ein Fach, der eigene Ordner
  oder mehrere Tresore werden abgewiesen. Android speichert nach dem Umzug dorthin (`saveInAndroidShell` → `inArbeitsplatzSpeichern`), sonst wie bisher
  nach Dokumente/Familienbuero. Web-App/Windows: das „Speichern unter“-Fenster öffnet im Arbeitsplatz (`startIn`).
- **„In den Tresor umziehen“** (nur Android, ruhiger Hinweis solange Dokumente/Familienbuero Dateien hat oder nicht umgezogen ist): kopieren, jede Datei
  zurücklesen und prüfen (SHA-256), **erst dann** `aktivieren`; ein Fehler → nicht umgestellt. Der alte Ordner bleibt, ein früherer Arbeitsplatz ebenso.
- **Backup:** fester Ordner **`Familienbuero-Backup/`** im gewählten Speicher, nie im Tresor; Android meldet „Gleicher Datenträger wie der Arbeitsplatz“
  (`Freigaben.datentraeger`). Auto-Backup nur Android: nach dem Speichern höchstens einmal am Tag, still, wenn der Datenträger steckt (`fb-backup-zuletzt`).
- **Einlesen ergänzt nur** (`lib/arbeitsplatz/abgleich.ts`): Kennung = Inhalt (SHA-256); derselbe Inhalt unter jedem Namen gilt als da; belegter Name mit
  anderem Inhalt → „ (2)“ (Schreibung egal, SD-Karte); nie überschreiben, nie löschen. Dasselbe für Sichern und Umzug.
- **Android:** Plugin `FbArbeitsplatz` (`handy/vorlagen/ArbeitsplatzPlugin.java.vorlage`, eigen) und `Freigaben` (`Freigaben.java.vorlage`): **jede Rückgabe einer
  Ordnerfreigabe fragt vorher `Freigaben.inGebrauch`** (Arbeitsplatz, Backup, früherer Arbeitsplatz, Modellablage). Gefundener Fehler wie Private Brain Pro
  1.0.67: die Modellablage-Vorlage (Mein Mixarium, byte-gleich) gab ihre alte Freigabe ungeprüft zurück – `plugins-einbauen.mjs` setzt die Prüfung beim
  Einbau ein (benannte Abweichung, Vorlage unverändert). Tresor-Paket `de.familyprojekt.tresor` byte-gleich aus **Workflow-PDF-Pro @ 526875f** unter
  `handy/vorlagen/tresor/` (Pin `HERKUNFT.json`; nie von Hand, nur neu kopieren). Web: Ordner-Griffe in der Datenbank `FamilienbueroArbeitsplatz`.
- Proben: `test/unit/arbeitsplatz.test.ts` 25 (Gegenproben im Test; von Hand rot: ohne Inhalt-Kennung, Umstellen trotz Fehler, Modellablage ungeprüft,
  Speichern ohne Arbeitsplatz, Überschreiben im Abgleich) · Browser `test/probe/arbeitsplatz-probe.mjs` 23 (echte Ordner-Griffe des Browsers, gestellte
  Android-Hülle, 360 px, Gegenprobe ohne Ordnerwahl) · `sprache-probe.mjs` 25 · `pnpm run test` 7363 grün. Java nur gegen Platzhalter-Klassen übersetzt
  (javac), Gradle in der CI; **am Gerät ungeprüft** (SAF-Ordnerwahl, SD-Karte, USB, WebView2 unter Windows).

## Co-Pilot „Mit KI arbeiten“ (Klaus 01./02.12.2026, Fassung 0.1.6)

**Veröffentlicht 02.12.2026** (Klaus: „nach dem Zusammenführen die App veröffentlichen … die Windows-Version bauen“): Web-App über Pages
(PR #35), Android Release `android-v0.1.6` (signiert, Update-Server mit Feed), Windows Release `windows-v0.1.6` – **nicht erneut ausgeben;
nächste Fassung 0.1.7.**

Brief der Privaten Akte `docs/BRIEF_FAMILIENBUERO_2026-12-02_EIGENER-COPILOT.md` (dort), Entscheidungen F1–F12 der Familienakte.

- **Der einzige KI-Eingang bei deutscher Oberfläche** (Klaus, Frage 0): ✦-Knopf über dem Editor (`lib/copilot/einstieg.ts`,
  eingesetzt in `index.ts`). Der Assistent der Vorlage (`lib/agent-plugin`, sendet ohne Maske) wird dort nicht angelegt; in jeder
  anderen Sprache bleibt die Vorlage unverändert. Nicht im PDF-Betrachter des Kerns, nicht im eingebetteten Editor.
- **Eigener Kern** `lib/kikern/` (Ausgang Private Akte @ 385d391, kein Pin, `HERKUNFT.md`): feste Werkzeugliste des Familienbüros
  (lesen: Dokument, Markierung, Zellen, zählen, suchen – auch in importierter PDF; Vorschläge: Text, Zellen, markieren/unterstreichen,
  Kommentar, Folientext), Werkzeugliste zum Abhaken (F12, Hervorheben/Kommentar/Folientext ab Werk aus), Bilder (F6, bis vier),
  Kosten und Grenzen, Schlüssel-Ablage, Anbieter-Stelle. **Kein Werkzeug löscht, speichert oder sendet.**
- **Maske der Familienakte, mit Pin** (Stand: Familienakte main @ d0ca3f0 = PR #279, Fassung 2.28.92) unter `familienbuero/maske/` (`familienbuero/maske.herkunft.json`), **nur** über
  `node bin/maske-nachziehen.mjs [--quelle …] [--stand …]` (folgt den Importen von claude-tor, maske-profil, family-privacy; dazu
  Modul 25). Nur Stände von **main** der Familienakte; `--nicht-main` vermerkt `probe` (dann warnt `--pruefen` im Bau).
  Anschluss nur in `lib/copilot/maske-anschluss.ts`. Ohne Maske oder ohne Prüfliste (`workflow-pdf/assets/pruefer-mail.js`) geht
  aus dem Dokument nichts hinaus – in keinem Schalter.
- **Brücke** `lib/copilot/bruecke.ts`: Schlüssel AES-GCM mit Geheimnis des Geräts, **ein** Eintrag für Schreiben, Tabellen, Folien;
  im Browser nur bis zum Schließen (Sitzungsspeicher), in APK/Windows dauerhaft. Geändert wird nur in `bestaetigen` (Tipp an der
  Karte), angewandt in `lib/copilot/dokument.ts` (`anwenden`). „darf die KI sehen“ nur für den direkten Weg. Gesundheit
  (`isSensitiveHealthText` auf Name und Text): Rückfrage je Auftrag; „offen“ fragt auch. Profil „Meine Angaben“ im Format der
  Familienakte (Schreiber `familienbuero`), verschlossen auf dem Gerät.
- **Fenster** `lib/copilot/fenster.ts` (Stil `lib/copilot/stil.ts` = copilot.css der Akte + Ergänzungen): klein · normal · Vollbild,
  verschiebbar, Gelb = verdeckt (Tipp oder Maus zeigt den Wert, F5), „Wer ist wer?“, „Was hat Claude gesehen?“, Zeile „Offen: …“ mit ✕,
  Büroklammer/Einfügen/Hineinziehen für Bilder, Mikrofon über `lib/sprache/diktat.ts`. Handy: „Kopieren“ statt „Kopieren und
  einfügen“, Modellwahl hinter dem Zahnrad.
- ⚠ **Maske auf jedem Weg dicht (22.12.2026, Fassung 0.1.15; Fund in Workflow PDF Pro, hier mit abgefangener Anfrage nachgestellt):** die gepinnte Maske
  lässt Text mit drei ⟦WORT-n⟧ oder der Kopfzeile ⟦PSEUDONYMISIERT…⟧ ganz unverdeckt. Darum geht **jeder** Text nur über `lib/copilot/tor-dicht.ts` an sie
  (fremde ⟦…⟧ → ‹…›, am Gerät zurück; hält sie ihn trotzdem für „schon verdeckt“, geht nichts hinaus) – `claudeTor` nie direkt anschließen. Dazu: Namen aus
  dem offenen Dokument gelten auch für Frage, Dokumentname und Meldungen (`namenImDokument`, nur am Gerät gerechnet); Ablehnungen, „kommt nicht vor“ und
  Fehlersätze gehen verdeckt zurück (`satzHinaus`); nach „offen“ → Maske beginnt der Verlauf neu.
  **Seit 0.1.16** dazu die abgenommene Vorbereitung aus Workflow PDF Pro (`familienbuero/wpp-maske/pro-copilot-vorbereiten.mjs`, main @ `2904649`, byte-gleich,
  Pin `wpp-maske.herkunft.json`; die übrigen Copilot-Dateien von dort nutzt das Familienbüro nicht, es hat einen eigenen Kern): unsichtbare Trenner,
  besondere Leerzeichen, Versicherten- und Kartennummern, Namen in Dateinamen, eigene Angaben anders geschrieben; dazu alle Bindestriche. Verrät der alte Verlauf etwas, das jetzt
  verdeckt gehört (Freigabe zurückgenommen, Angabe später eingetragen), beginnt er neu, mit Hinweis (`verlaufVerraet`). Ein Name ohne Anrede, den auch das Dokument nicht als Namen verrät, bleibt lesbar.
  Proben `copilot-dicht.test.ts` 41 (darin 1500 Zufallstexte), `tabellen-angaben.test.ts` 8, `copilot-bau-probe.mjs` 33.
- **Regeln des Tors nach der unabhängigen Durchsicht (22.12.2026, 0.1.16):** bekannte Namen und Angaben setzt `tor-dicht.ts` selbst ein, die Maske bekommt sie nicht mehr
  (sonst teilten sich alle Angaben einer Person ⟦ICH-1⟧, und statt der Telefonnummer kam der Name zurück). **Jede Schreibweise hat ihren eigenen Platzhalter**, ⟦ICH-1⟧ steht nur
  für den Namen. Ganze Namen vor Nachnamen vor Namensteilen, sonst bleibt der Vorname stehen. Verglichen wird geglättet (Striche, Leerzeichen, Zeilentrenner), hinaus und
  zurück geht die Schreibweise des Dokuments (`schreibweisen`); nur unsichtbare Zeichen und zerlegte Umlaute werden bereinigt. Nach „offen“ führt der Lauf Platzhalter von vorher
  zurück; ein Name, den erst die Frage verrät, lässt den Verlauf neu beginnen. Leicht veränderte Platzhalter werden erkannt, unbekannte gemeldet;
  „[Name 1]“ nie, „[NAME-1]“ nur, wenn es nicht im Gesendeten stand (Musterbrief). Tabellen: `tabellen-angaben.ts`
  liest Kopfzeile und Beschriftung links, auch aus Tabellen, die als Text dastehen. Lange Zeilen: erst verdecken, dann schneiden (`Schnitt`). Fehlertexte beim Lesen gehen nie hinaus.
- **Assistent der Vorlage gesperrt (22.12.2026):** er sendet ohne Maske. `bin/einfacher-server.mjs` setzt in der veröffentlichten App die Marke `fb-assistent`; damit gibt es ihn in
  keiner Sprache und nicht eingebettet, und die Werkzeuge für eine KI im Browser (`lib/web-mcp.ts`) werden nicht angemeldet. Der Bau ohne dieses Skript und die Tests der Vorlage bleiben unverändert.
- **0.1.17:** weitere und englische Tabellenköpfe; fehlt in einer Text-Tabelle eine Zelle, gilt jede, die zu einem Kopf passt; Leerzeile beendet sie nicht; Namensteile zählen bei der
  Verlaufsprüfung; „Stellplatz 20,00 EUR“ und „Catering 12.10.2026“ bleiben lesbar; halbe und nackte Platzhalter werden zurückgeführt, Reste gemeldet. Weiter offen: Sachen in einer Spalte
  „Name“ werden verdeckt, wenn kein Warenkopf danebensteht; steht im Dokument selbst ‹NAME-1›, kommt es als ⟦NAME-1⟧ zurück.
- Die vierte Durchsicht hat den Masken-Stand `3615adae` freigegeben; danach nur deren kleine Reste (Geburtsdatum hinter einer Straße, kurze Vornamen, lange Namen, keine
  Krankheitsgruppe „[Psyche]“ mehr). Offen: eine Frist in einer Zeile mit fehlender Zelle gilt als Geburtsdatum (kommt richtig zurück).
- Freigegeben ist auch `766e943a`. Kleinigkeiten daraus, offen: eine Text-Tabelle, deren erste Zeile keinen Namen hat, kann lesbar bleiben (zuerst angehen); „Geburtstagsfeier Marktplatz
  12.10.2026“ gilt als Geburtsdatum; mit „Li“ im Profil wird „Li-Ion-Akku“ teils verdeckt.
- ⚠ **Straßen (Leck bis 0.1.16, behoben 0.1.17; Fund PA, DO, FA):** die Maske kennt nur klein angehängte Straßenwörter („Lindenweg 12“). „Karl-von-Ossietzky-Straße 5“, „Lange Straße 7“,
  „Platz der Republik 1“, „Kornmarkt 7“, „Am Alten Markt 7“ gingen lesbar hinaus. `lib/copilot/strassen.ts` (nach DO #234 und FA #471) sucht im verdeckten Text Wort für Wort von der
  Hausnummer nach vorn, **kein Muster über mehrere Wörter**; die Straße gilt danach auch ohne Nummer. Bindestrich-Ketten ab zwölf Strichen gehen ganz verdeckt hinaus: das Straßen-Muster der gepinnten
  Maske verdoppelt mit jedem Strich die Zeit, ab 30 stand die App (Fund HS-WPP). Probe `copilot-strassen.test.ts` 10 über das ganze Tor, mit Gegenproben. Offen: „lange straße 7“ ganz klein,
  „Schloßberg 3“ ohne Ort, „Lange Straße, 7“; einzelne Zählungen („Im Büro 3“) werden mitverdeckt und kommen richtig zurück.
- Grenzen: ein Name ohne Beschriftung, Anrede oder Profil bleibt lesbar; Tabellen ab 5000 Zellen werden für die Beschriftungen nur bis dort gelesen; 1200 Zeilen mit
  Geburtsdatum in einem Stück brauchen rund 6 s.
- ⚠ **Regel aus einem Fund dieser Sitzung:** Text geht mit seinen Zeilen an die Maske, und **nie „Ort: Text“ in einer Zeile** – der Ort
  steht auf eigener Zeile (`teileText`), eine Fundstelle beginnt an der Zeile (`ausschnittGrenzen`). Sonst verliert die Regel für die
  Empfängerzeile („An Mara Testfeld, …“) ihr „An“ und der Name geht lesbar hinaus.
- Proben: `test/unit/kikern.test.ts` 43 · `copilot-lesen` 16 · `copilot-bruecke` 23 · `copilot-maske` 15 (echte Maske, Funde 1–4) ·
  Browser `test/probe/copilot-dokument-probe.mjs` 34, `copilot-fenster-probe.mjs` 36, `copilot-echte-maske-probe.mjs` 13
  (gestellter Anbieter, kein Netz), `copilot-bau-probe.mjs` 20 (gebaut wie veröffentlicht, echter SDK-Weg, gestellte Antwort),
  E2E `test/e2e/copilot-entry.spec.ts`. Echte Anfrage an Anthropic hier nie gelaufen; am Gerät ungeprüft.
- Seite „Was kann das Familienbüro?“ auch als Artefakt: https://claude.ai/artifact/Wo79jG3y49WPeZ6kGZKzy3 (aus `familienbuero/was-kann.html`).

## Spracheingabe: Android ohne Fenster, Mikrofon wählen (Klaus 02.12.2026, Fassung 0.1.7)

**Veröffentlicht 02.12.2026** (Klaus: „APK und Windows-App online stellen“): Web-App über Pages (PR #41), Android `android-v0.1.7` (signiert,
Update-Server mit Feed – das Fähnchen meldet sich bei installierter 0.1.6), Windows `windows-v0.1.7` – **nicht erneut ausgeben; nächste Fassung 0.1.8.**
Private Brain Pro hat dieselbe Spracheingabe bekommen (dort PR #186 einer anderen Sitzung, nach dieser Bauanleitung mit Pin; nicht veröffentlicht).

Klaus nach dem Tablet-Test: das Diktat der Tastatur „ging wirklich sehr gut … kein Fenster … längere Pausen“. Dritte Wahl neben Google und
Whisper, unter Windows keine Windows-Spracheingabe; Mikrofon wählbar (Bluetooth über den Hub).

- **„Android“** (nur APK, dort ab Werk): Plugin `AndroidDiktat` (`handy/vorlagen/AndroidDiktatPlugin.java.vorlage`, eingesetzt von
  `handy/plugins-einbauen.mjs`, Abfrage `android.speech.RecognitionService`), `SpeechRecognizer` ohne Fenster, Neustart nach jedem
  Abschnitt bis „Fertig“. Brücke `lib/sprache/android-diktat.ts`, Weiche `wegJetzt`/`diktieren` (`erkennung.ts`, `diktat.ts`).
- **Mikrofon** `lib/sprache/mikrofon.ts` (`fb-mikrofon`): APK Bluetooth/USB/Kabel ab Android 12 (Umleiten für Android und Whisper),
  Browser/Windows `deviceId` vor `getUserMedia` (nur Whisper; Google nimmt das Standard-Mikrofon). Sprachkern unverändert.
- Einstellung `sprache.html`: Chips Google · Android · Auf dem Gerät, Zeile Mikrofon, Testknopf 🎙 Android; Co-Pilot › „Spracherkennung und Mikrofon“.
- **Quelle der gemeinsamen Teile (Klaus 02.12.):** normalerweise die Familienakte (Spracheingabe und die gemeinsamen Teile des Co-Piloten,
  mit Pin wie die Maske); fällt sie weg, übernimmt eine andere App – noch offen. Bis die Familienakte nachgerüstet hat, gilt der Stand hier.
- **Co-Pilot übernehmen (Klaus 02.12.: „Ja, und den Co-Pilot übernehmen“):** die gemeinsamen Teile kommen künftig aus der Familienakte mit Pin;
  das ändert „eigener Kern je App“ vom 01.12. für diese Teile. Brief mit Startauftrag: `docs/BRIEF_COPILOT-QUELLE-FAMILIENAKTE_2026-12-02.md`.
- **Pins für die anderen Apps:** `docs/BAUANLEITUNG_SPRACHEINGABE.md` (SHA-256 der drei Bausteine). Briefe:
  `docs/BRIEF_SPRACHEINGABE_ALLE-APPS_2026-12-02.md`, `docs/BRIEF_SPRACHEINGABE_PRIVATE-BRAIN_2026-12-02.md`.
- Dazu (PR #40): Editor ohne Übersetzung durch den Browser (Guard 19 `nicht-uebersetzen.ts`), Fehler des Co-Piloten deutsch.
- Proben: `test/unit/android-diktat.test.ts` 7 (vier Gegenproben von Hand), `test/probe/sprache-probe.mjs` 25 · `pnpm run test` grün.
  Am Gerät ungeprüft; Gradle nur in der CI.

## Whisper und gemeinsame Ablage (Nachtsitzung 01.12.2026, Fassung 0.1.4 / Code 104, nicht veröffentlicht)

Klaus 30.11.: „Familienbüro mit einer Spracheingabe versehen … zum Briefe schreiben im Word-Dokument oder in Excel oder in
PowerPoint – auf dieselbe Art wie bei den anderen Apps.“

- **Mikrofon im Editor** (`lib/sprache/editor-mikro.ts`, eingesetzt aus `guards/chrome.ts` wie der Farbknopf): rechts in der Kopfleiste
  von Text, Tabelle, Folien (nicht im PDF-Betrachter) ein Mikrofon und die Sprachmarke „DE“ (Tipp: Sprache wählen, gemerkt
  `fb-diktat-sprache`). Tipp aufs Mikrofon hört zu (Knopf rot), noch ein Tipp beendet. Text kommt über `editor.pluginMethod_InputText`
  (Tabelle: `Asc.editor`) an die Cursorstelle wie getippt; geht das nicht, in die Zwischenablage mit Meldung. Kein Knopf, wenn weder
  Google noch ein Modell da ist. Kern unverändert.
- **Einstellungen** `sprache.html` (Zahnrad der Startseite, `lib/sprache/einstellungen-seite.ts`): Gruppe „Spracherkennung“ – Google (ab Werk)
  oder „Auf dem Gerät“ (erst mit Stufe), Stufen Klein/Mittel/Groß (Herunterladen, Größe, Mülleimer, Mittel „empfohlen“), „Dieses Gerät“,
  Sprache des Diktats (je Sprache umschaltbar), Testfeld (Beispielsatz, Anderer/Eigener Satz, Knöpfe Google und Whisper, jeder bis
  „Fertig“, Karten mit Dauer, Trefferquote, Kerne, Platz, „nehmen“). Erklärungen hinter ⓘ, anfangs zu. Wahl `fb-spracherkennung`.
- **Google** geht immer über `lib/sprache/google.ts` (Editor und Testfeld derselbe Weg). In der APK: Androids Sprachfenster (Plugin
  `ProSpeech`, `handy/vorlagen/SprachfensterPlugin.java.vorlage` aus Datei-Organizer DoSpeechPlugin), einmal je Tipp.
- **Whisper** aus dem Sprachkern `familienbuero/sprachkern/` (Mein-Rezeptbuch @ 43f935b, Kern 0.36.0; Pins `familienbuero/sprachkern.herkunft.json`,
  **nur** `node bin/sprachkern-nachziehen.mjs [--quelle …] [--stand …]`, `--pruefen` im Bau und in `test/unit/spracheingabe.test.ts`; die `.d.mts` daneben
  sind unsere Typen). Stille geht nie ans Modell; Laden/Erkennen zeigt „Modell lädt/erkennt … N s“ mit drehenden Punkten (`lib/sprache/denkt.ts`);
  scheitert Whisper, weiter mit Google. Editor-CSP erlaubt dafür `https://cdn.jsdelivr.net/npm/` (transformers.js, onnxruntime-web).
- **Gemeinsame Ablage** nur in der APK: `handy/plugins-einbauen.mjs` (im Ablauf nach `cap add android`) setzt `ModellAblagePlugin`
  (Vorlage byte-gleich aus Mein Mixarium @ 76326c5, `handy/vorlagen/HERKUNFT.json`), `SprachfensterPlugin`, RECORD_AUDIO,
  MODIFY_AUDIO_SETTINGS, Abfrage RECOGNIZE_SPEECH, `androidx.webkit`. „Ablage wählen“ mit dem Satz „Lege einen Ordner ‚KI-Modelle‘ an …“,
  vor jedem Download erst dort nachsehen, Umzug aus dem App-Speicher, Mülleimer fragt nach anderen Apps. Mikrofon-Erlaubnis vorab (`mikroErlaubnis`).
- ⚠ **Benannte Abweichung:** COOP/COEP des Plugins bleiben aus (`false &&` in der erzeugten Java-Datei). Mit COEP auf der Editor-Seite
  bräuchte jeder Rahmen darin COEP, sonst blockiert Chrome den Editor-Rahmen. Whisper rechnet darum auf einem Kern.
- **Benannte Grenzen:** kein Bedeutungsmodell in dieser App (nichts erfunden) · Windows: keine Ordnerwahl, Whisper im Speicher der WebView
  wie in der PWA; ob WebView2 Google-Erkennung und Mikrofon zulässt, ist nicht gemessen · echtes Whisper hier nicht gelaufen (jsDelivr aus der
  Sitzung nicht erreichbar) · Probesätze aus der Küche (der Kern hat keine Briefsätze; „Eigener Satz“ geht) · am Tab S6 nicht gemessen.
- **Signiert ohne Veröffentlichen:** `android.yml` mit `signieren = ja` (nur `main`) signiert mit der dauerhaften Identität und legt die APK
  nur als Lauf-Anhang `familienbuero-android-signiert` ab – kein Release, kein Server.
- ⚠ `handy/android/` ist ignoriert (entsteht frisch): Vorlagen liegen darum in `handy/vorlagen/`. Der erste Lauf scheiterte genau daran.
- Proben: `test/unit/spracheingabe.test.ts` 14 (Pin + Gegenprobe ein Byte, Einfügen + Gegenprobe ohne Schnittstelle, kein Knopf ohne Weg,
  Sprachfenster + Gegenprobe Browser, Android-Paket + Gegenprobe veränderte MainActivity) · `test/probe/editor-mikro-probe.mjs` 19 grün
  (echter Editor Text/Tabelle/Folien, 1280 und 360 px, Gegenprobe ohne Erkennung) · `test/probe/sprache-probe.mjs` 16 grün (360 px, Kontrast,
  Testfeld mit gestelltem Google; Gegenprobe Kontrast von Hand rot) · `pnpm run test` 7225 grün · Lint, Format, tsc grün.

## Update-Fähnchen in der Android-App (Klaus 01.12.2026, Fassung 0.1.5 – nicht veröffentlicht)

- Muster Private Akte. Startseite: in der APK prüft die Versionsnummer beim Plugin `DoUpdates`; liegt ein Update bereit, steht daneben „Update X.Y.Z“
  (`#update-fahne`), Tipp lädt, prüft und öffnet Androids Installieren-Fenster. Still beim Start, beim Zurückholen, höchstens alle 15 min. PWA unverändert.
- Plugin byte-gleich aus dem Datei-Organizer unter `handy/vorlagen/update/` (Pin `HERKUNFT.json`; nie von Hand), eingesetzt von `handy/plugins-einbauen.mjs`
  (Schritt 4: Meta-Daten aus `handy/update-ziel.json`, REQUEST_INSTALL_PACKAGES, eddsa, `update/` im FileProvider). Feed `tools/update-feed-android.mjs`,
  Schritt „Update-Server“ in `android.yml` nur mit `veroeffentlichen = ja`; ohne öffentlichen Schlüssel übersprungen.
- **Eingerichtet:** öffentlicher Schlüssel in `handy/update-ziel.json`, Server-Ordner `familienbuero`, Geheimnisse `UPDATE_SIGNING_KEY`/`UPDATE_UPLOAD_KEY`
  in `android-production`; der Schritt „Update-Server“ lief mit 0.1.6 grün (erste Fassung mit Feed – das Fähnchen meldet sich ab 0.1.7). Proben `test/unit/spracheingabe.test.ts` (Gegenprobe ohne Anmeldung rot), Startseite mit gestellter Brücke. Gerät und Gradle ungeprüft.

## Dauerhafte Android-Signatur (Klaus 27.11.2026: „Eins mit festem Schlüssel“)

- Signier-Bausteine aus dem Datei-Organizer übernommen, nur Namen und Kennung geändert: `tools/signing/` (`cli.mjs` init/check/sign-apk,
  `identity.mjs`, `apk.mjs`, Probe `test-identity.mjs`). Freigabe `FB_SIGNING_UNLOCK` (64 Hexzeichen) nur als Secret der Umgebung
  `android-production`, nie im Repo oder Chat.
- `signing-identity.yml` (von Hand, nur main): **initialize** einmal → verschlüsseltes Paket und Fingerabdruck als PR
  `signing/android-identity`; danach **check**. Test-APKs (`android-v…-test`) und Windows-Releases verhindern das Anlegen nicht.
- `android.yml` mit `veroeffentlichen = ja` (nur main): Release-APK, signiert, Release **`android-v<Fassung>`** (keine Vorabfassung),
  Download bytegleich geprüft. Ohne „ja“ nur die Test-APK als Lauf-Anhang (kein Release mehr). versionName/versionCode kommen jetzt aus
  `handy/package.json` (Code = x·10000 + y·100 + z). Der Marktplatz Spezial (family-project) spiegelt die signierte APK von selbst.
- ⚠ Wer die Freigabe verliert, kann nach der ersten signierten Ausgabe keine Updates mehr ausgeben. Updates über family-projekt.de
  (eigener Feed in der App) sind noch nicht gebaut. Eine schon installierte Test-APK muss einmal deinstalliert werden.

## Suche nach Bedeutung nach der Bauregel (HS-WPP, 28.12.2026; Zweig `claude/fb-suche-bauregel`, Vorbereitung, nicht ausgegeben)

- Regel: Sage `docs/BAUREGEL_BEDEUTUNGSSUCHE.md`. **Gebaut wird sie im Kern** (Workflow PDF 1.2.23), hier nur byte-gleich nachgezogen; Familienbüro-Code dazu gibt es nicht, nur Brücke und `WFPEinordnenPause`.
  Kern 1.2.23 @ `d6118f1e` (main), Modul 03 `f5d632a5…` aus Sage. Ohne Zustimmung rechnet jeder nur mit einem Modell, das schon auf dem Gerät liegt. Der Kern hält nur die sichtbaren Seiten gezeichnet: Wer den Inhalt einer Seite braucht, nimmt `S.pdf`, nie die Leinwand. Ein halb gespeichertes Sprachmodell gilt als „nicht auf dem Gerät“: gestellte Modelle in Proben brauchen alle vier Dateien.
- Neu für die Person: hängt das Sprachmodell, startet es von selbst neu; geht es nicht, steht die Zahl der Dokumente da, mit „Erneut versuchen“, nie „bereit“. Beim Öffnen wird nichts neu gerechnet und kein Modell geladen.
- **Abweichung von § 8 (HS-WPP 28.12.2026):** Vektoren liegen unversiegelt in `FamilienbueroWFPDF1`, wie bei Rezeptbuch und Mixarium. Der PDF-Teil hat keinen Tresor und keinen Tresorschlüssel; PDFs und
  Seitentext liegen daneben lesbar. Eine Verschlüsselung des PDF-Teils steht als eigener Punkt im Plan. Nirgends behaupten, die Dokumente im PDF-Teil lägen verschlüsselt.
- Probe `wfpdf-bedeutung-probe.mjs` 23 (in `pdf-proben.mjs`): Prüfablauf (a)–(f) am gebauten Stand mit dem echten Modul 03 und gestellter Rechenbibliothek, dazu (g) „beim Tippen wartet es, ohne Fehlmeldung“;
  sieben Gegenproben. `wfpdf-suche-probe.mjs` zählt jetzt Texte statt Blöcke (der Kern rechnet den ersten Abschnitt allein). Nicht am Gerät.
- **Bausteine aus Workflow PDF Pro 1.0.38 @ `0b7c1270`**, voller Nachzug (von HS-WPP geprüft): Kern ab 1.2.20 lässt Dokumente ohne Seitenangaben gelten, und der alte `native-dokument.js` (1.0.33) hätte sie
  aus der Bibliothek als „Ausfüllbar“ **ohne Einträge** hinausgegeben. Jetzt holt er die Seiten vorher; geht das nicht, wird nichts geteilt und es steht da. Was in der Ausgabe fehlt, steht vor dem Teilen in einem
  Fenster. Kern ab 1.2.20 und diese Bausteine gehören zusammen. Dazu: Doppeltipp zoomt genau einmal, das Notizblatt rückt beim Drehen mit. Probe `wfpdf-ausfuellbar-probe.mjs` 16 (360 und 1280, zwei Gegenproben).

## Suche im PDF-Teil: Kern 1.2.18 (Klaus 25.12.2026, für 0.1.20)

- Die Suche nach Bedeutung läuft nach jeder Wortsuche; Alltagswörter („Krankschreibung“) finden die Arbeitsunfähigkeitsbescheinigung. Eingeschaltet bleibt sie an, Neues wird still eingeordnet,
  geladen wird das Modell nur nach einem Tipp. 500 Dokumente hängen nicht (der Kern legt Karten in Stücken nach).
- `fb-wpp-anschluss.js?v=2`: `window.WFPEinordnenPause` lässt das stille Einordnen warten, solange der Knopf „OCR“ liest oder jemand tippt oder wischt.
- Keine neue Datenbank, kein neuer Schlüssel; Brücke unverändert. Geladene KI-Modelle überstehen ein Update (`sw-modelle-bleiben.test.ts`).
- Probe `wfpdf-suche-probe.mjs` 29 (in `pdf-proben.mjs`, mit Gegenproben ohne Wortliste und ohne Anschluss; `FOTOS=<Ordner>`). Sprachmodell gestellt.
- Grenzen: die Wortliste kennt nur Deutsch, ein einzelnes Wort findet ohne sie nicht sicher. Nicht am Gerät.

## Workflow PDF Pro 1.0.33 und Kern 1.2.16 (23.12.2026, für 0.1.19)

- Kern von main @ `31bdc01` (1.2.16 ändert nur Hilfetexte, Datum der Datenschutzseite und das Löschen des Bildmodells). Seit 1.2.15: Speicherloch im Lesekern behoben, `kiMaskePflicht` (ohne Maske sperrt auch der Kern), PDF ohne Reste Fassung 9 im Kern. „Mit KI übersetzen“ geht über unsere Maske (Abschnitt oben).
- **„Mit KI erkennen“ ist im Familienbüro aus** (`WFP.wegeAus = ['kiErkennen']` in der Brücke; HS5 überließ die Wahl): es schickte ganze Seiten als Bild, das lässt sich nicht verdecken, und Felder findet
  die App auch auf dem Gerät. „Mit Chrome übersetzen“ und „Mit ChatGPT übersetzen“ bleiben, beide sagen „unverdeckt“ und gehen erst auf einen eigenen Tipp.
- **Datenschutzseite** `workflow-pdf/impressum.html` weicht kontrolliert ab (`patchImpressum` in `bin/wfpdf-nachziehen.mjs`): Maske statt „Klartext“, ohne den ausgeschalteten Weg, eigenes Datum.
- Bausteine aus Pro main @ `66e0cf5`: `pro-pdf-rein.js` Fassung 9 (`e0ad3d25…`) und `native-pdf-rein.js` (`c900796f…`), Textkern, „Text ändern“, Geradeziehen; dazu die Maskenregeln
  `pro-copilot-vorbereiten.mjs` (seit 0.1.21 `708eb25e…` aus WPP 1.0.35) und `pro-copilot-fremd.mjs` (`0d5813f0…`). Prüfsummen von HS5/HS-WPP freigegeben. `pro-copilot-maske.mjs` nutzt das Familienbüro nicht.
- **`TastaturHilfe.java`** (byte-gleich, `handy/vorlagen/fenster/`): verbindet die Android-Tastatur neu, wenn sie nach dem Antippen eines Textfelds mit nichts verbunden ist. Zwei Stellen in der erzeugten
  `MainActivity`. Dazu `TastenStreifen.java` (Android 15, dunkles System) und `adjustResize` im Manifest (`handy/manifest-anpassen.mjs`). `TastaturHilfe` wirkt auf Startseite, Einstellungen, Co-Pilot und PDF-Teil; **im Editor nicht**, dort sieht sie nur dessen Rahmen und greift nicht ein. Probe `huellen.test.ts`, `TastaturHilfeTest` im Android-Bau.
- **Fehlertexte der Maske nie anzeigen oder protokollieren.**
- Proben: `pdf-proben.mjs` pdf-rein 95 · wfpdf-datenverlust 12 · wpp-dokument 72 · wfpdf 32 · ki-maske 18; `ocr-schriften` 15, `ocr-korrektur` 46, `ocr-aeltere` 20. Nicht am Gerät.

## Offen

- **Impressum, Datenschutz, Haftung, Lizenz (Klaus 23.12.2026): erledigt für 0.1.21.** Nur noch in den Einstellungen, letzte zwei Zeilen der Liste (`lib/recht.ts`), keine Fußzeile; von der Startseite zwei Tipps (Zahnrad, Zeile).
  „Zurück“ auf der Impressum-Seite geht dahin, woher man kam (`patchImpressum`). Probe `recht` 29 in `pdf-proben.mjs`. Die Seite beschreibt weiter nur den PDF-Teil und heißt „Workfloh PDF“: der Rechtstext fürs ganze Familienbüro ist Klaus' Entscheidung.
- **Maske, vier Punkte (HS-WPP 23.12.2026): behoben für 0.1.21.** Wortlisten (`FLOSKEL`) nur mit Wortgrenze (Bitter, Danker sind Nachnamen; ein Wort allein gilt bei passender Zellenzahl als Name). Regeln: Text-Tabellen mit „ – “ oder „ / “ gehen nach einer Leerzeile weiter, wenn die Zeile
  wie eine Zeile der Tabelle aussieht (`wieEineZeile`), im Zweifel ja: der erste Stand ließ dort Namen lesbar, die 0.1.20 verdeckte (HS-WPP 28.12.2026, vor der Ausgabe gefunden). Eine einzelne Zeile
  dazwischen beendet sie nicht (außer bei Kommas). Wer daran ändert, vergleicht mit Zufallstabellen gegen die veröffentlichte Fassung; das Netz 0.1.18 enthält keine solchen Tabellen. Ein Ort aus einer Beschriftung ist kein Name (`orte` im Profil, ⟦ORT-n⟧): verdeckt nur genau so geschrieben und nicht hinter einem Artikel; neue Stellen, die Werte prüfen, nehmen
  `ortLesbar`, nie den kleingeschriebenen Vergleich. „vom Haus“, „vom Garten“ hinter „Frau Kira“: offen, nur notiert. Hinter „von/vom/zu“ zählt kein gewöhnliches Wort als Name (`nieName` aus dem Baustein, WPP 1.0.35). Nummern in einem Durchgang, Namensketten in
  Stücken. Rest liegt im eingefrorenen Netz 0.1.18 und bleibt: 1.000 Mitglieder rund 6 s, eine Kette mit 52.000 Zeichen rund 11 s, „Herr Osterloh zu Protokoll“ und „Frau Koch von Tisch 5“ zu weit verdeckt.
- **0.1.20, aus Workflow PDF Pro prüfen:** `native-fenster.js` (Lesestelle beim Drehen; nimmt der Leiste beim Öffnen den Platz vorab, sonst kann ein sehr früher Tipp in ein Feld danebengehen). Zeilen zu Absätzen: `absaetzeAus` (reine Funktion in `modell.ts`), HS-WPP übernimmt sie später.
- **Hüllen am Gerät ungeprüft:** weder das Windows-Programm noch die APK wurden je gestartet.
- **Updates über family-projekt.de** (Feed in der App): Vorgehen wie in der Familienakte (`docs/UPDATES-EIGENER-SERVER.md` dort).
- **Verlaufsseite** (`history`) trägt noch Kopfleiste und Sprachmenü der Vorlage.
- **Ostasiatische Schriften** (rund 100 MB) liegen noch im Paket; Entfernen heißt Katalog, Auswahl-Blob und
  Vorschaubilder gemeinsam ändern (`docs/fonts.md`).
- Rechtschreibprüfung ist im Kern abgeschaltet. Cambria, Segoe UI, Aptos fehlen im Katalog (Ersatzschrift).
- Noch nicht gebaut: Markieren und Notizen beim Lesen, eigene Schriften importieren, Post über Private Brain
  Pro, Anschluss an die Familienakte (Unterlagen öffnen, als neue Fassung zurücklegen).
- **Pro-Tresor (Klaus 01.12.2026, Plan):** der eigene Ordner im Tresor ist seit 03.12. gebaut (oben „Ein Arbeitsplatz“); offen bleiben Eingangsfach und
  Rundweg Akte → Familienbüro → Akte als neue Fassung sowie „Meine Angaben“ teilen. Plan: `docs/plans/PLAN_PRO-TRESOR.md`.
- „Besser als das Vorbild“: direkt auf dem Blatt ziehen statt Eingabefelder; was besser ist, hervorheben.

## Feste Regeln

- **Freibrief (Klaus 17.11.):** in diesem Repo darf ohne Rückfrage zusammengeführt und veröffentlicht werden
  (PWA, APK, Windows), sobald die Prüfungen grün sind. Eine veröffentlichte Fassung nicht erneut ausgeben;
  für eine neue die Fassung erhöhen (`familienbuero/fassung.json`, `windows/package.json`,
  `windows/src-tauri/Cargo.toml`, `windows/src-tauri/tauri.conf.json`, `handy/package.json`).
- **Keine Erklärtexte** in der App. Sichtbare Texte ohne Personennamen (Ausnahme: die Geschenkbox).
- **Der Kern wird nicht von Hand geändert:** `public/sdkjs/`, `public/web-apps/`, `public/fonts/` sind
  übernommene Bauten. Ausnahmen bisher: `AllFonts.js` (Calibri). Eigenes liegt in `familienbuero/`, `lib/`,
  `bin/`, `windows/`, `handy/` und ist mit „Familienbüro Pro:“ kommentiert.
- **Tests nicht abschalten, um grün zu werden.** Tests der Vorlage, die deren alte Startseite prüfen, sind an
  unsere Startseite angepasst (`'/'` aus den Seitenlisten); die Tests der entfernten fremden Arbeitsabläufe
  sind entfallen. Deutsches Verhalten gilt nur bei deutscher Oberfläche, damit die englischen Tests der
  Vorlage unverändert gelten.
- Keine Schlüssel, PINs oder Passwörter in Dateien oder im Chat.
- Codex-Kommentare an Pull Requests („Review failed“) nicht abwarten und nicht als Befund behandeln.

## Arbeiten

```bash
pnpm install --frozen-lockfile
pnpm run build                    # Web-Bau nach dist/
node bin/einfacher-server.mjs dist  # wie veröffentlicht (Umwandler entpackt, Seiten der Vorlage entfernt)
pnpm run lint:ts && pnpm run format:check && pnpm run test   # Lint, Format, Einzeltests
```

- Die Prüfung am Pull Request (`ci.yml`) läuft rund 15 Minuten: Lint, Einzeltests, Browser-Tests in drei
  Varianten. Die Browser-Tests laufen in dieser Umgebung nur mit dem hier installierten Chromium (eigene
  Playwright-Einstellung mit `executablePath: /opt/pw-browsers/chromium`, Video aus); einige Assistenten- und
  Speichertests schlagen damit lokal an, am Pull Request nicht.
- **PDF-Proben laufen seit 0.1.16 in der CI** (Job „PDF-Proben“): `node bin/pdf-proben.mjs` liefert `dist` selbst aus und lässt pdf-rein, wfpdf-datenverlust,
  wpp-dokument und wfpdf laufen (rund 1 Minute). Die übrigen Proben unter `test/probe/` laufen nur von Hand; vor „bereit“ laufen lassen und Zahlen nennen.
- Knopf-Durchlauf: `UI_CRAWL=1 … playwright test test/e2e/ui-crawl.spec.ts` klickt jeden Knopf der Leisten
  einmal (17.11.: 301 Knöpfe, kein Befund). Er prüft, dass nichts abstürzt, nicht die Funktion.
- Diese Umgebung erreicht `github.io` nicht; die veröffentlichte Seite kann nur Klaus ansehen.
