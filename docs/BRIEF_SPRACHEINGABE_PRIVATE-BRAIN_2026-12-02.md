# Bauplan für Private Brain Pro (und Private Brain in der Privaten Akte): Co-Pilot und Mikrofon beim Schreiben

Klaus 02.12.2026 (Sitzung Familienbüro): _„beim Briefschreiben oder beim E-Mail-Schreiben genau derselbe Button … wie du ihn oben verwendet
hast. Die Einstellungen laufen über das KI-Tool, über den Co-Piloten … der soll dann auch das Sprachmodell für alle wählen. Aber beim
E-Mail-Schreiben in Private Brain Pro soll der Button sichtbar in der Navi-Leiste sein, in dem Bereich, wo die E-Mails geschrieben oder
abgesendet werden. Da brauche ich nur einen Button, weil es dort nur ein Eingabefeld gibt. Und dieser eine Button aktiviert das Mikrofon und
dann kann eingesprochen werden.“_

Bauanleitung mit Pins: `Familienbuero-Pro/docs/BAUANLEITUNG_SPRACHEINGABE.md`. Allgemeiner Brief: `…/BRIEF_SPRACHEINGABE_ALLE-APPS_2026-12-02.md`.

## Stand (02.12.2026, gleiche Sitzung)

**Private Brain Pro ist gebaut** (Klaus: „mach bitte gleich die Änderungen selber“): PR #186 dort (eine andere Sitzung, nach dieser Bauanleitung) – Wahl „Android“, ein Mikrofon oben im
Mail-Schreiben, „Spracherkennung und Mikrofon“ im Co-Piloten, Plugin mit Pin, Probe `test-android-diktat` 28. Offen dort: Windows nutzt
weiter SAPI (Klaus' Entscheidung), Version nicht erhöht und nicht veröffentlicht. **Offen bleibt:** die Private Akte (Klon nachziehen, Abfrage
`android.speech.RecognitionService` im Manifest der Akte ergänzen) und der Co-Pilot-Umbau nach dem Bild des Familienbüros.

## Was gebaut werden soll

1. **Ein** Mikrofon-Knopf im Schreibbereich der Mail, **oben in dessen Leiste, wo man ihn sofort sieht** (neben „Senden“, nicht in einem
   Menü) – derselbe Knopf wie im Familienbüro: Tipp hört (rot), zweiter Tipp beendet, der Text kommt an die Cursorstelle des einen Eingabefeldes. Dasselbe beim
   Briefschreiben (überall, wo es genau ein Schreibfeld gibt). Kein zweiter Knopf, kein Fenster.
2. Die Weiche dahinter wie in der Bauanleitung: Google · **Android (ohne Fenster, ab Werk in der App)** · Auf dem Gerät (Whisper), Mikrofon
   wählbar (Bluetooth über den Hub).
3. **Die Einstellung läuft über den Co-Piloten** („KI-Tool“): in dessen Einstellungen die Gruppe „Spracherkennung und Mikrofon“ (oder der
   Weg zur vorhandenen Gruppe „Spracherkennung“). Die Wahl gilt für **alle** Mikrofone der App (Mail, Brief, Suche, Co-Pilot).
4. **Eine Wahl für beide:** Private Akte und Private Brain Pro teilen den Schlüssel `pb_sprache_v1` (gleiche Adresse in der App). Den Wert
   `android` und die Mikrofon-Wahl dort ergänzen; eine Fassung, die `android` nicht kennt, nimmt Google.

## Der Co-Pilot – so wie im Familienbüro

Klaus 02.12.: _„Für die Co-Piloten … die sollen genauso sein wie bei dir.“_ Private Brain Pro hat heute „KI beim Schreiben“ mit der Maske
der Familienakte und einen eigenen ✦-Knopf (in der Privaten Akte ausgeschaltet, `pb_claude_knopf_aus`). Ziel ist dasselbe Bild und dieselbe
Bedienung wie im Familienbüro (`Familienbuero-Pro/lib/copilot/`, Abschnitt „Co-Pilot“ in dessen `CLAUDE.md`):

- **Ein Eingang:** der ✦-Knopf, gut sichtbar; kein zweiter KI-Weg daneben.
- **Fenster** (`fenster.ts`, Stil `stil.ts`): klein · normal · Vollbild, verschiebbar; Gelb = verdeckt (Tipp zeigt den Wert), „Wer ist wer?“,
  „Was hat Claude gesehen?“, Zeile „Offen: …“ mit ✕, Bilder über Büroklammer/Einfügen/Hineinziehen (bis vier), Mikrofon im Eingabefeld des
  Fensters (derselbe Knopf, dieselbe Weiche). Handy: „Kopieren“ statt „Kopieren und einfügen“, Modellwahl hinter dem Zahnrad.
- **Wege:** „Direkt“ (Schlüssel) und „Kopieren und einfügen“ (eigene KI, ohne Schlüssel); Wahl Maske/offen bleibt gemerkt.
- **Sicherheit unverändert:** Maske und Prüfliste vor allem, was hinausgeht – ohne Maske oder ohne Prüfliste geht nichts hinaus. Text mit
  seinen Zeilen an die Maske, **nie „Ort: Text“ in einer Zeile** (Fund vom 02.12., `teileText`).
- **Nur Vorschläge:** jede Änderung erst nach Tipp an der Karte (eine Stelle, `bestaetigen`), Rückgängig je Karte; kein Werkzeug löscht,
  speichert oder sendet ohne diesen Tipp. Werkzeugliste zum Abhaken (F12), die Mail-Werkzeuge wie in der Privaten Akte (Entwurf, Markieren,
  Senden nur mit Haken und Tipp).
- **Schlüssel:** AES-GCM mit Geheimnis des Geräts, in der App dauerhaft, im Browser bis zum Schließen; nie in einer Meldung.
- **Einstellungen des Co-Piloten** tragen die Zeile **„Spracherkennung und Mikrofon“** – das ist die eine Stelle, an der für alle Mikrofone
  der App gewählt wird (Klaus: _„der soll dann auch das Sprachmodell für alle wählen“_).
- **Quelle:** die gemeinsamen Teile sollen künftig aus der Familienakte kommen (Klaus 02.12., siehe Bauanleitung). Bis das steht, nach dem
  Vorbild des Familienbüros bauen und die Abweichungen in der `CLAUDE.md` benennen.

## Reihenfolge (Klone!)

- **Zuerst Private Brain Pro** im eigenen Repo (Plugin AndroidDiktat in dessen Android-Bau; dessen `MainActivity` ist die, von der die
  Private Akte erbt – dort anmelden, wo die übrigen 17 Plugins angemeldet werden).
- **Dann die Private Akte:** Klon `privat-brain-pro` nachziehen (nie von Hand ändern), `klon-quellen.mjs` muss die neue Java-Datei
  mitnehmen; die Hülle der Akte (Suche, Kalender-Notizen, Co-Pilot über `sprache.js`) bekommt dieselbe Weiche.

## Startauftrag

```
Repo Privat-Brain-Pro. Lies CLAUDE.md, dann Familienbuero-Pro/docs/BAUANLEITUNG_SPRACHEINGABE.md und
Familienbuero-Pro/docs/BRIEF_SPRACHEINGABE_PRIVATE-BRAIN_2026-12-02.md.
Co-Pilot wie im Familienbüro (✦, Fenster, Maske + Prüfliste, nur Vorschläge). Ein Mikrofon-Knopf oben in der Leiste des
Mail-Schreibbereichs (und beim Briefschreiben), Weiche Google · Android · Auf dem Gerät,
Mikrofon wählbar, Einstellung über den Co-Piloten, eine Wahl für alle Mikrofone (pb_sprache_v1 + Wert android).
Danach in der Privaten Akte den Klon nachziehen. Proben mit Gegenprobe. Keine Daten und kein Schlüssel in ein Repo.
```
