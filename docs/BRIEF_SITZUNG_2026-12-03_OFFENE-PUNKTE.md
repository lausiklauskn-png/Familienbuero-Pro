# Brief für die nächste Sitzung: offene Punkte nach 0.1.6

Geschrieben 02.12.2026 am Ende der Co-Pilot-Sitzung. Ausgegeben ist **0.1.6** (Web-App, `android-v0.1.6` signiert mit Feed,
`windows-v0.1.6`) – **nicht erneut ausgeben; die nächste Fassung ist 0.1.7.** Vorgeschichte: `docs/BRIEF_ABSCHLUSS_2026-12-02_COPILOT-0.1.6.md`.

## Stand in den Märkten (geprüft 02.12.2026 an `main` beider Repos)

| Ort                                   | PWA Toolpoint (`PWA-Toolpoint` @ 33e6863)                                               | family-project (`family-project` @ 6aa0148)          |
| ------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| **Marktplatz Spezial** (Pro, Passkey) | ja – Karte `familienbuero-pro` in `assets/config/spezial.js`                            | ja – Karte und Spiegel `server/spezial/quellen.json` |
| **Regal als Web-App (PWA)**           | **nein** – keine Karte in `assets/config/listings.js`, kein `apps/eigen-familienbuero/` | **nein** – ebenso                                    |

- Der Spiegel nimmt je Art die neueste Freigabe ohne `test`/`preview` und ohne Vorabfassung: das sind jetzt `android-v0.1.6` und
  `windows-v0.1.6`. Ob der Server sie schon geholt hat, war aus der Sitzung nicht zu sehen (family-projekt.de und
  pwa-toolpoint.com sind von hier aus nicht erreichbar).
- Der Text der Spezial-Karte lautet noch „Briefe, Tabellen und Dokumente bearbeiten, mit ONLYOFFICE.“ – ohne Co-Pilot und
  Spracheingabe.
- Das Bild der Karte ist an Familienbüro @ `145b7e6` gepinnt (`assets/spezial/HERKUNFT.json`, SHA-256 `27fea4e2…`); das heutige
  `windows/src-tauri/icons/icon.png` hat einen anderen Hash (`1a672412…`). Ob das neue Zeichen hinein soll, entscheidet Klaus.

## Klaus' Antworten (02.12.2026) und was davon schon erledigt ist

Klaus: _„Zu 1 ja. Text und Bild auffrischen. Drei mache ich später. Vier mache ich auch später. Weitere KI-Anbieter einfügen. Das ist in
Ordnung. Auch 6 ist in Ordnung. Ja. 7 auch, soll geprüft werden von der Privaten Akte."_

1. ✅ **Familienbüro im Regal beider Märkte** – erledigt 02.12.: PWA Toolpoint #207 (Cache v126), family-project #410 (Cache v190),
   Kennung `eigen-familienbuero`, Büro, Sichttest ausstehend. Dazu Familienbüro #38: `sw-register.js` steht jetzt als erstes Skript mit
   Adresse, sonst hätte der Prüfer der Märkte (`MAX_SKRIPTE = 4`) die App für nicht installierbar gehalten. Messwerte kommen nachts.
2. ✅ **Spezial-Karte** – Text in beiden Märkten neu. **Das Bild blieb:** es ist schon das heutige Zeichen, nur auf 128 px verkleinert
   wie alle Spezial-Bilder; der „andere Hash“ oben kam allein vom Verkleinern (Fehlschluss dieser Sitzung).
3. **APK-Test 0.1.6** – macht Klaus später. Rückmeldungen gehen dann vor allem anderen.
4. **Ungeprüftes** (echte Anfrage, Windows, Mikrofon) – macht Klaus später.
5. **Weitere KI-Anbieter: Ja** – jetzt bauen (siehe unten, Aufgabe 5). Reihenfolge der Anbieter hat Klaus nicht genannt: vorschlagen
   und fragen, bevor gebaut wird.
6. **Pro-Tresor, „Meine Angaben“ teilen: Ja** – bauen nach `docs/plans/PLAN_PRO-TRESOR.md`.
7. ✅ **An die Private Akte übergeben** – Prüfauftrag dort auf `main` (PR #145): `docs/BRIEF_PRUEFAUFTRAG_2026-12-02_ZEILEN-VOR-DER-MASKE.md`.
   Der Auszug ist dort schon behoben; offen sind Notiz, Notizenliste und Termine in `src/ki.ts`. Nicht hier bauen.

⚠ Nebenbefund in family-project (nicht von hier): `smoke_knoepfe`, `smoke_start`, `smoke_uebersetzung` sind auf `main` rot, weil
↻, Thema und Sprache seit dem ☰-Kopf-Menü im Menü liegen und die Proben es nicht öffnen (dort in der `CLAUDE.md` benannt).

## Aufgaben, wie sie ursprünglich standen

1. **Familienbüro als Web-App in beide Regale** (wie Private Akte und Familienakte am 26.11., siehe `CLAUDE.md` in PWA-Toolpoint,
   Abschnitt „Meine Familienakte und Private Akte im Regal“): je eine Karte `eigen-familienbuero` am Ende von
   `assets/config/listings.js` (Kategorie „Büro“, `sichttest: "ausstehend"`, **dieselbe Kennung in beiden Repos**), Adresse
   `https://lausiklauskn-png.github.io/Familienbuero-Pro/`, Symbol aus der Web-App, `seit` = erster Commit des Repos;
   `eigenschaften` mit `pruefe()` am Stand von `main` prüfen (installierbar, offline, kein Zähldienst – die Seiten der Vorlage
   sind entfernt, `bin/einfacher-server.mjs`). Dann `npm run listen`, `detailseiten`, `sitemap-bauen`, Cache und `?v=` nachziehen,
   `npm test`. **Zuerst Klaus fragen**, ob die Web-App frei ins Regal soll (bisher gibt es Familienbüro nur im Spezial gegen
   Passkey) – AGPL erlaubt es, die Entscheidung ist seine. Beide Repos per `add_repo` (Schreibrecht) holen; dort gelten deren
   eigene `CLAUDE.md`.
2. **Spezial-Karte auffrischen** (beide Repos gleich): Text mit Co-Pilot „Mit KI arbeiten“ und Spracheingabe, kurz, ohne
   Erklärsätze; Bild nach Klaus' Wort neu pinnen.
3. **Rückmeldungen aus Klaus' Test der APK 0.1.6** abarbeiten (Co-Pilot, Spracheingabe, „Was kann es?“). Fehler in 0.1.7.
4. **Ungeprüftes prüfen, sobald möglich:** eine echte Anfrage an Anthropic (Klaus' Schlüssel nur am Gerät, nie im Chat),
   Windows-Programm am Rechner, Mikrofon im Co-Pilot-Fenster; Update-Fähnchen: erst 0.1.7 meldet sich bei installierter 0.1.6.
5. **Weitere Anbieter** (ChatGPT, Gemini …) als eigene Boten in `lib/copilot/bote.ts` hinter der Anbieter-Stelle
   `lib/kikern/anbieter.ts`; Maske und Prüfliste gelten für jeden Boten unverändert. Erst Klaus fragen, welche zuerst.
6. **Pro-Tresor:** Profil „Meine Angaben“ mit den anderen Apps teilen (Fach `profile`, je App eine Datei), nach
   `docs/plans/PLAN_PRO-TRESOR.md`.
7. **Hinweis an die Private Akte** (nicht hier zu bauen): PR #138 dort, `src/ki.ts` – Notiz und Auszug werden vor der Maske zu
   einer Zeile gemacht; dann greift die Regel für die Empfängerzeile nicht („An Mara Testfeld …“ bliebe lesbar).
8. Länger offen (siehe `CLAUDE.md`, Abschnitt „Offen“): Verlaufsseite der Vorlage, ostasiatische Schriften, Rechtschreibprüfung,
   fehlende Schriften im Katalog, Anschluss an die Familienakte.

## Startauftrag

```
Repo Familienbuero-Pro. Lies CLAUDE.md und docs/BRIEF_SITZUNG_2026-12-03_OFFENE-PUNKTE.md (Abschnitt „Klaus' Antworten“).
Hat Klaus Rückmeldungen aus dem APK-Test? Die gehen vor (Fassung 0.1.7).
Sonst: weitere KI-Anbieter (Aufgabe 5) – erst Reihenfolge vorschlagen und fragen, dann je Anbieter ein Bote in lib/copilot/bote.ts
hinter lib/kikern/anbieter.ts, Maske und Prüfliste unverändert davor, Proben mit gestellter Antwort und erfundenen Daten.
Danach Pro-Tresor „Meine Angaben“ (Aufgabe 6) nach docs/plans/PLAN_PRO-TRESOR.md.
0.1.6 ist ausgegeben – nächste Fassung 0.1.7. Keine Daten und kein Schlüssel in ein Repo.
```
