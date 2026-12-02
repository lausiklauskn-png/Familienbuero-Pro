# Brief an Private Brain Pro und Private Brain in der Privaten Akte: ein Mikrofon-Knopf beim Schreiben

Klaus 02.12.2026 (Sitzung Familienbüro): _„beim Briefschreiben oder beim E-Mail-Schreiben genau derselbe Button … wie du ihn oben verwendet
hast. Die Einstellungen laufen über das KI-Tool, über den Co-Piloten … der soll dann auch das Sprachmodell für alle wählen. Aber beim
E-Mail-Schreiben in Private Brain Pro soll der Button sichtbar in der Navi-Leiste sein, in dem Bereich, wo die E-Mails geschrieben oder
abgesendet werden. Da brauche ich nur einen Button, weil es dort nur ein Eingabefeld gibt. Und dieser eine Button aktiviert das Mikrofon und
dann kann eingesprochen werden.“_

Bauanleitung mit Pins: `Familienbuero-Pro/docs/BAUANLEITUNG_SPRACHEINGABE.md`. Allgemeiner Brief: `…/BRIEF_SPRACHEINGABE_ALLE-APPS_2026-12-02.md`.

## Was gebaut werden soll

1. **Ein** Mikrofon-Knopf im Schreibbereich der Mail (dort, wo geschrieben und abgesendet wird), sichtbar in dessen Leiste – derselbe
   Knopf wie im Familienbüro: Tipp hört (rot), zweiter Tipp beendet, der Text kommt an die Cursorstelle des einen Eingabefeldes. Dasselbe beim
   Briefschreiben (überall, wo es genau ein Schreibfeld gibt). Kein zweiter Knopf, kein Fenster.
2. Die Weiche dahinter wie in der Bauanleitung: Google · **Android (ohne Fenster, ab Werk in der App)** · Auf dem Gerät (Whisper), Mikrofon
   wählbar (Bluetooth über den Hub).
3. **Die Einstellung läuft über den Co-Piloten** („KI-Tool“): in dessen Einstellungen die Gruppe „Spracherkennung und Mikrofon“ (oder der
   Weg zur vorhandenen Gruppe „Spracherkennung“). Die Wahl gilt für **alle** Mikrofone der App (Mail, Brief, Suche, Co-Pilot).
4. **Eine Wahl für beide:** Private Akte und Private Brain Pro teilen den Schlüssel `pb_sprache_v1` (gleiche Adresse in der App). Den Wert
   `android` und die Mikrofon-Wahl dort ergänzen; eine Fassung, die `android` nicht kennt, nimmt Google.

## Reihenfolge (Klone!)

- **Zuerst Private Brain Pro** im eigenen Repo (Plugin AndroidDiktat in dessen Android-Bau; dessen `MainActivity` ist die, von der die
  Private Akte erbt – dort anmelden, wo die übrigen 17 Plugins angemeldet werden).
- **Dann die Private Akte:** Klon `privat-brain-pro` nachziehen (nie von Hand ändern), `klon-quellen.mjs` muss die neue Java-Datei
  mitnehmen; die Hülle der Akte (Suche, Kalender-Notizen, Co-Pilot über `sprache.js`) bekommt dieselbe Weiche.

## Startauftrag

```
Repo Privat-Brain-Pro. Lies CLAUDE.md, dann Familienbuero-Pro/docs/BAUANLEITUNG_SPRACHEINGABE.md und
Familienbuero-Pro/docs/BRIEF_SPRACHEINGABE_PRIVATE-BRAIN_2026-12-02.md.
Ein Mikrofon-Knopf in der Leiste des Mail-Schreibbereichs (und beim Briefschreiben), Weiche Google · Android · Auf dem Gerät,
Mikrofon wählbar, Einstellung über den Co-Piloten, eine Wahl für alle Mikrofone (pb_sprache_v1 + Wert android).
Danach in der Privaten Akte den Klon nachziehen. Proben mit Gegenprobe. Keine Daten und kein Schlüssel in ein Repo.
```
