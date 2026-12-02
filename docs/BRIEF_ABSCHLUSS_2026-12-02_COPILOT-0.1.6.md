# Abschlussbrief: Co-Pilot „Mit KI arbeiten“ im Familienbüro (Fassung 0.1.6)

Sitzung Familienbüro Pro, 01.12.2026 nachts bis 02.12.2026. Zweig `ccr-f2dcc058-8ae9ms`, PR #35.
Auftrag: Brief der Privaten Akte `docs/BRIEF_FAMILIENBUERO_2026-12-02_EIGENER-COPILOT.md` und Brief F1–F12 der Familienakte.

## Entschieden (Klaus, in dieser Sitzung)

- **0** Bei deutscher Oberfläche ist der Co-Pilot der einzige KI-Eingang; der Assistent der Vorlage (ohne Maske) tritt zurück.
- **1** Der Kern der Privaten Akte darf ins Familienbüro (die App bleibt bei Klaus, wird nicht weitergegeben).
- **2** Werkzeuge: lesen, **zählen**, **im Inhalt suchen** (auch in einer importierten PDF), Text und Zellen vorschlagen,
  **markieren und unterstreichen** („alle Wörter mit M“), Kommentar, Folientext.
- **3** Die Maske ist dieselbe wie in der Familienakte, fest eingebaut, läuft ohne die Familienakte (Pin + Nachziehen).
- **4** Ein Schlüssel für Schreiben, Tabellen und Folien; Pro-Tresor später.
- **5** Fenster wie in der Vorschau (über dem Editor, verschiebbar, klein · normal · Vollbild).
- Gesundheit: Rückfrage je Auftrag **und** wie bisher „offen“ ohne Sperre. Hinter Gelb sehen per Tipp und per Maus.
  Bilder gleich mitbauen. „Meine Angaben“ im Profil-Format der Familienakte.
- Startseite: Wackel-Knöpfchen „✦ Was kann es?“ mit der Seite „Was kann das Familienbüro?“ (Kommendes grün mit „ab 0.1.6“).
- Freibrief: nach Abschluss zusammenführen.

## Gebaut

Siehe `CLAUDE.md`, Abschnitt „Co-Pilot „Mit KI arbeiten““. Kurz: `lib/kikern/` (eigener Kern), `lib/copilot/` (Einstieg, Fenster,
Brücke, Dokument, Suche, Bote, Bild, Anschluss der Maske), `familienbuero/maske/` (Maske der Familienakte mit Pin,
`bin/maske-nachziehen.mjs`), `familienbuero/was-kann.html` + Knöpfchen auf der Startseite, Fassung 0.1.6.

## Fund dieser Sitzung (auch für Familienakte und Private Akte)

Steht vor einer Zeile ein Ort („Absatz 2: An Mara Testfeld, …“), greift die Regel der Maske für die Empfängerzeile nicht mehr – der
Name ginge lesbar hinaus. Der Co-Pilot setzt den Ort darum auf eine eigene Zeile und lässt Fundstellen an der Zeile beginnen. Die
Private Akte (`src/ki.ts`, PR #138: Notiz und Auszug werden vor der Maske zu einer Zeile gemacht) sollte das prüfen.

## Proben

Einzeltests 7327 grün, darunter neu: `kikern` 43, `copilot-lesen` 16, `copilot-bruecke` 23, `copilot-maske` 15 (echte Maske und
Modul 25, Selbsttests der Familienakte, Funde 1–4, Gegenproben), `was-kann` 4. Im echten Editor: `copilot-dokument-probe` 34,
`copilot-fenster-probe` 36, `copilot-echte-maske-probe` 13, `copilot-bau-probe` 20 (gebaut wie veröffentlicht, echter SDK-Weg mit
gestellter Antwort). Lint, Format, TypeScript grün. Gegenproben von Hand: Prüfliste weg und Freigabe im Kopierweg (rot), „Ort: Text“
in einer Zeile (rot).

**Nicht geprüft:** eine echte Anfrage an Anthropic (kein Netz zu Anthropic aus der Sitzung, kein Schlüssel), Android und Windows am
Gerät, Spracheingabe im Fenster mit echtem Mikrofon.

## Offen

1. **Maske von main nachziehen:** sie steht auf dem Stand 4f14309 (PR #279 der Familienakte, noch nicht auf main) und ist als Probe
   vermerkt. Sobald #279 auf main ist: `node bin/maske-nachziehen.mjs --quelle <Meine-Familienakte>` (zieht von main), Proben,
   dann zusammenführen. Vorher nicht.
2. APK und Windows 0.1.6 ausgeben erst auf Klaus' Wort (die Web-App kommt mit dem Zusammenführen).
3. Weitere Anbieter (ChatGPT, Gemini …) als eigene Boten in `lib/copilot/bote.ts` – geplant, nicht gebaut.
4. Pro-Tresor: Profil „Meine Angaben“ mit den anderen Apps teilen (Fach `profile`, je App eine Datei).

## Stundennachweis

| Zeit (UTC)         | Was                                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- |
| 01.12. 22:20–22:40 | Brief gelesen, Vorschau Handy/Tablet, PR #35                                                                          |
| 22:40–23:10        | Fragen 0–5 mit Klaus, Abgleich F1–F12 und Masken-Funde, Brief an die Familienakte                                     |
| 23:10–23:30        | Kern `lib/kikern/`, Probe 43                                                                                          |
| 23:30–00:00        | Anschluss an den Editor (am echten Editor erkundet), Zählen/Suchen, Brücke, Proben                                    |
| 02.12. 00:00–00:25 | Fenster, Einstieg, Bilder, Profil, Seite „Was kann es?“, Wackel-Knöpfchen, Maske mit Pin, Fund „Ort: Text“, Bau-Probe |

Rund zwei Stunden.

## Startauftrag (nächste Sitzung)

```
Repo Familienbuero-Pro, Zweig ccr-f2dcc058-8ae9ms, PR #35. Lies CLAUDE.md (Abschnitt Co-Pilot) und
docs/BRIEF_ABSCHLUSS_2026-12-02_COPILOT-0.1.6.md.
1. Ist PR #279 der Familienakte auf main? Dann: node bin/maske-nachziehen.mjs --quelle <Klon Meine-Familienakte>
   (nur main), Einzeltests, test/probe/copilot-*-probe.mjs, Bau; danach PR #35 zusammenführen (Freibrief Klaus 02.12.).
2. Erst auf Klaus' Wort: APK und Windows 0.1.6 ausgeben.
Keine Daten und kein Schlüssel in ein Repo. Proben mit erfundenen Daten.
```
