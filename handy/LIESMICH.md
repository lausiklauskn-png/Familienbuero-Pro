# Android-Fassung von Familienbüro Pro

Dieser Ordner enthält nur die Einstellungen für Capacitor. Das eigentliche
Android-Projekt (`handy/android/`) entsteht bei jedem Bau frisch und liegt nicht
im Repo.

- `capacitor.config.json` – Kennung, Name, Ordner der Web-App (`../dist`)
- `package.json` – Capacitor, Dateisystem-Modul (Speichern nach Dokumente/Familienbuero)
- `assets/icon.png` – Vorlage für das App-Symbol

Bau: Arbeitsablauf `.github/workflows/android.yml`.

- **Veröffentlicht** wird nur mit `veroeffentlichen = ja` von `main`, immer mit der dauerhaften
  Identität signiert (`signing/`, `tools/signing/`). Updates installieren sich darüber.
- **Ohne „ja“** entsteht nur eine Test-APK als Anhang des Laufs. Sie trägt einen Wegwerf-Schlüssel und
  wird nie veröffentlicht. Wer sie installiert hat, deinstalliert sie vor der veröffentlichten Fassung.
- Mit `emulator = ja` werden nur die Handy-Ränder im Emulator gemessen (`raender-emulator.mjs`).
