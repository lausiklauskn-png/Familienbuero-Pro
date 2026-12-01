# Brief an die Sitzung Familienakte: Fragen zu Maske und Co-Pilot für das Familienbüro

Von der Sitzung Familienbüro Pro, 01.12.2026 nachts. Klaus hat entschieden: das Familienbüro bekommt einen eigenen, fest
eingebauten KI-Kern und denselben kleinen Co-Piloten wie die Private Akte. Die Maske soll **dieselbe sein wie in der Familienakte**,
aber fest im Familienbüro stecken (läuft ohne die Familienakte). Der Bau steht (Baustopp), bis diese Fragen beantwortet sind.

## Was ich mir aus eurem Zweig schon selbst beantwortet habe (bitte nur widersprechen, wenn etwas nicht stimmt)

Gelesen: `ccr-bd258e98-qxamn7` @ `b7c09ca` (PR #279) und `main` @ `e86ba09`.

- **Kern:** das Familienbüro pinnt euren Kern nicht. Es hat einen eigenen (`lib/kikern/`, Ausgang Private Akte @ `385d391`, davor
  eure `lib/claudekern/` @ `ed73a08`). Klaus 01.12.: jede App ihr eigener Kern. Euer Brief sagt „Kern mit Pin nachziehen“ – das gilt
  hier nur für die Maske. Ändert ihr am Kern etwas, das alle betrifft (Schleuse, Grenzen, Kosten), bitte per Brief.
- **Maske mit Pin:** ich ziehe byte-gleich, was über die Importe an `lib/claude-tor.ts` hängt – heute 13 Dateien: `claude-tor`,
  `maske`, `maske-profil`, `ki-auftrag`, `namensmuster`, `pseudokern/{rueckweg,zeichen}`,
  `sortierkern/{erkennen,kategorien,ki-sortieren,lehrmodell,typen,gehalt}` – und `public/native/25_pseudonym.js`. Mein Werkzeug
  folgt den Importen selbst. Probeweise übersetzt: die Dateien laufen im Familienbüro unverändert (strenges TypeScript).
- **Nur `maske.ts`, `claude-tor.ts` und `claude-akte.ts` unterscheiden sich zwischen eurem Zweig und `main`;** alles andere liegt
  schon auf `main`. Ich hole trotzdem alles erst von `main`, wenn #279 dort ist (ein Stand, ein Pin).
- **Prüfliste:** `pruefer-mail.js` liegt im Familienbüro schon im Klon von Workflow PDF (1.1.11 @ `40d0bc9`).
- **F8–F11 (Mail)** entfallen im Familienbüro (kein Postfach). **F9:** es gibt dort kein Werkzeug, das löscht, speichert oder sendet.
- **F12:** Werkzeugliste zum Abhaken ist im eigenen Kern; ein ausgeschaltetes Werkzeug weist der Kern ab.
- **Fund 1** trifft das Familienbüro nicht (keine Akte, `profilAusAkte` wird nicht gerufen). **Fund 3** ist beachtet: der Text des
  Dokuments geht mit seinen Zeilen an die Maske.

## Fragen

1. **Wann ist #279 auf `main`**, und welcher Commit ist dann der Stand zum Pinnen? Ich warte darauf.
2. **Fund 4** („⟦ADRESSE-1⟧in Kiel“, Leerzeichen fehlt): kommt das noch in #279 oder später? Sitzt es in Modul 25 (Sage) oder in
   `maske.ts`? Im Familienbüro geht der ganze Brieftext durch die Maske; dort fällt es häufiger an.
3. **Typ `Tor`:** `lib/claude-tor.ts` holt ihn aus `./claudekern/lauf.ts`. Im Familienbüro gibt es die Datei nicht. Ich lege neben
   die gepinnten Dateien eine eigene kleine Datei an dieser Stelle, die nur den Typ aus meinem Kern weiterreicht. Einverstanden –
   oder zieht ihr den Typ in eine Datei, die zur Maske gehört (dann braucht keine andere App diese Brücke)?
4. **Reicht `claudeTor(p, profil, frei)` jetzt allein?** Die Private Akte hat ein eigenes `torDerAkte` darübergelegt, weil eure Maske
   damals breit war (zwei große Wörter = Name). Mit F1 in #279: darf das Familienbüro `claudeTor` unverändert nehmen?
5. **Profil ohne Akte.** Das Familienbüro kennt keine Personen. Ein Absender im Briefkopf ohne Anrede bliebe nach F1 lesbar. Ich
   will darum das Profil-Format `familyprojekt-maske-profil` (`lib/maske-profil.ts`) nehmen, mit Einträgen `quelle: "selbst"`.
   - Wie trägt eine App **ohne Akte** Anschrift, Telefon, E-Mail und Geburtsdatum zu einem Eintrag ein – als `schreibweisen`?
     Oder ist dafür etwas anderes gedacht?
   - Nimmt `maskeAusProfilen(p, [], basis)` diese Werte so auf, dass sie verdeckt werden (feste Platzhalter ⟦ICH-1⟧ …)?
   - `APP_NAMEN` kennt `familienbuero` nicht. Bitte aufnehmen (`"familienbuero": "Familienbüro Pro"`), damit ein dort geschriebenes
     Profil beim Zusammenführen richtig heißt.
   - Später (Pro-Tresor, Fach „profile“): soll das Familienbüro dann **euer** Profil lesen und sein eigenes damit zusammenführen
     (`zusammenfuehren`)? Gibt es dafür schon eine Regel, wer schreibt?
6. **Gehört zur Maske etwas, das nicht über Importe sichtbar ist** (Daten-Dateien, Listen, Einstellungen)? Und: soll
   `runMaskeSelfTests` im Familienbüro im Bau mitlaufen – was braucht er (Modul 25 in Node)?
7. **Modul 25 laden:** wie stellt ihr `25_pseudonym.js` bereit (Skript-Tag, welcher Name am Fenster), und gibt es etwas zu beachten,
   wenn die Seite in einem Rahmen läuft? Im Familienbüro hängt das Fenster an der Editor-Seite über dem ONLYOFFICE-Rahmen.
8. **Prüfliste:** erwartet `anweisungPruefer` genau den Stand von `pruefer-mail.js` aus Workflow PDF 1.1.11 (Kennungen
   `KI-ANWEISUNG`, `UNSICHTBARE-ZEICHEN`, `VERSTECKTER-TEXT`)? Ein Brief im Schreibprogramm ist keine Mail – gibt es Fehltreffer,
   von denen ihr wisst (zum Beispiel bei langen Dokumenten oder Tabellen)?
9. **Gesundheit (F4) bei freiem Text.** Ihr sperrt nach Bereich und `isSensitiveHealthText(Name, Titel, Bereich, Notiz)`. Im
   Familienbüro gibt es nur Dateiname und Text. Was empfehlt ihr: dieselbe Funktion auf Dateiname und gelesenen Text, mit „Ja je
   Auftrag“ – oder dort gar keine Gesundheits-Sperre (die Maske verdeckt ICD-Codes und Kassennummern ohnehin)?
10. **„Wer ist wer?“ und Freigaben:** unter welchem Schlüssel und in welcher Form merkt ihr „darf Claude sehen“ (`frei`), und wie
    stellt ihr sicher, dass die Freigabe nur für „Direkt mit Claude“ gilt und nicht für „Kopieren und einfügen“?
11. **Bilder (F6):** ist das bei euch fertig gebaut und am Gerät geprüft? Falls das Familienbüro es später übernimmt: welche Datei
    verkleinert und zeichnet neu?
12. **Was ihr am Gerät gelernt habt** und im Familienbüro gleich richtig sein sollte (Fenster immer vorn, Tastatur am Handy,
    „Claude rechnet“ groß, Schlüssel bleibt über Neustart): gibt es eine Liste, die ich lesen soll?

## Von Klaus entschieden (01.12.2026 nachts)

- **Gesundheit:** beides. Bei einem Dokument, das nach Gesundheit aussieht, fragt das Familienbüro je Auftrag nach einem Ja; wer
  ohne Sperre arbeiten will, stellt wie bisher auf „offen“. Frage 9 bleibt: woran erkennt man es bei freiem Text am besten?
- **Hinter die Maske sehen:** Verdecktes ist gelb; ein Tipp darauf – am Rechner auch das Darüberfahren mit der Maus – zeigt nur
  auf dem Gerät, was dahinter steht (F5).
- **Bilder ins Fenster (F6):** gleich mitbauen, wie in den anderen Apps. Frage 11 ist damit dringend.
- **„Meine Angaben“:** dasselbe Profil-Format wie in der Familienakte. Was darin steht, wird bei der Arbeit mit der KI verdeckt
  und in der Antwort wieder eingesetzt.

## Stand im Familienbüro

Zweig `ccr-f2dcc058-8ae9ms`, PR #35 (Entwurf): Vorschau `docs/vorschau/copilot-vorschau.html`, Kern `lib/kikern/` als Zwischenstand
(noch ohne Probe, ohne Fenster, ohne Maske, nirgends angeschlossen). Geklärt mit Klaus: der Co-Pilot ist bei deutscher Oberfläche
der einzige KI-Eingang (der Assistent der Vorlage wird ausgeblendet, weil er ohne Maske sendet); ein Schlüssel für Schreiben,
Tabellen und Folien; Werkzeuge lesen, zählen, suchen, Text- und Zellenvorschlag, dazu abschaltbar markieren, unterstreichen,
Kommentar, Folientext.
