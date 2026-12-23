# Bauanleitung: Spracheingabe mit drei Erkennungen und Mikrofon-Wahl

Gebaut im Familienbüro Pro, Fassung 0.1.7 (02.12.2026). Klaus nach dem Test am Tablet: _„es ging wirklich sehr gut … kein Fenster …
es lässt längere Pausen zu“_. Diese Anleitung ist für jede andere App, die das nachrüstet: Familienakte, Private Akte, Private Brain Pro,
Datei-Organizer, Workflow PDF, Rezeptbuch, Mixarium und weitere.

## Was der Nutzer bekommt

| Erkennung (eine Wahl je Gerät) | Android-App                                                                             | Windows-App                        | Web-App (Browser)      |
| ------------------------------ | --------------------------------------------------------------------------------------- | ---------------------------------- | ---------------------- |
| **Google**                     | Androids Sprachfenster, einmal je Tipp                                                  | Erkennung der WebView (Google)     | Erkennung des Browsers |
| **Android** (neu)              | **Androids Erkennung ohne Fenster**, hört bis „Fertig“, Pausen erlaubt; ab Werk gewählt | – (gibt es nicht)                  | –                      |
| **Auf dem Gerät** (Whisper)    | Sprachkern, Modelle in der gemeinsamen Ablage                                           | Sprachkern im Speicher der WebView | Sprachkern             |

| Mikrofon (eigene Wahl, unabhängig von der Erkennung) | Android-App                                                  | Windows-App / Browser                            |
| ---------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------ |
| Liste                                                | Bluetooth, USB, Kabel (Android 12+)                          | alle Eingänge, die der Browser kennt             |
| wirkt für                                            | **Android** und **Whisper** (die App leitet den Ton dorthin) | **Whisper**                                      |
| wirkt nicht für                                      | Googles Sprachfenster (nimmt das Mikrofon des Geräts)        | Google (nimmt das Standard-Mikrofon von Windows) |

Windows bekommt bewusst **keine** Windows-Spracheingabe (Klaus: „sehr schlechte Spracheingabe, die soll weggelassen werden“).

**Bedienung überall gleich:** an jedem Eingabefeld, in das man sinnvoll spricht, **ein** Mikrofon-Knopf. Ein Tipp hört zu (Knopf rot),
ein zweiter Tipp beendet. Der Text kommt an die Cursorstelle des Feldes. Gewählt wird an **einer** Stelle der App (Einstellungen der
Spracheingabe bzw. Einstellungen des Co-Piloten), nicht am Knopf.

## Die Bausteine (Pins)

**Wer die Quelle ist (Klaus 02.12.2026):** _„Die Quelle soll normalerweise Familienakte sein, aber wenn Familienakte wegfällt, soll die
Quelle jemand anders übernehmen. Das wird noch geklärt.“_ Darum: die **Familienakte rüstet zuerst nach** und übernimmt die Bausteine
byte-gleich vom Familienbüro; danach ist sie die Quelle, und alle anderen Apps (auch das Familienbüro) ziehen mit Pin von dort nach. Bis
dahin gilt der Stand unten. Wer einspringt, wenn die Familienakte wegfällt, ist offen.

Quelle ist **Familienbüro Pro, `main` nach PR „Spracheingabe: Android ohne Fenster, Mikrofon wählen“ (Fassung 0.1.7)**. Byte-gleich
übernehmen, nie von Hand ändern; nach dem Kopieren die SHA-256 vergleichen. Verbesserungen entstehen im Familienbüro und werden neu kopiert.

| Datei                                             | SHA-256                                                            | was                                                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `handy/vorlagen/AndroidDiktatPlugin.java.vorlage` | `c6c348e59c09a7e95bd6dab248e84f5f9bae7bb85eb99161640954c072cc6848` | Capacitor-Plugin „AndroidDiktat“, `{appId}` wird beim Einbauen durch das Paket ersetzt                        |
| `lib/sprache/android-diktat.ts`                   | `0b03cbfa3be719d0034c6e22c1bc7e61d033ecae56f89864831d278f9be7c8a2` | Brücke im Web-Teil: `androidMoeglich()`, `androidHoeren(sprache, {beiText, beiTeil, beiEnde}, win, mikrofon)` |
| `lib/sprache/mikrofon.ts`                         | `f137a585c0b82b8c25e9542ea2840ba7b46290f740b74950e7fe2f7ec3aa8349` | Mikrofon-Liste, Wahl (`fb-mikrofon`), `mikrofonVorschalten()` vor `getUserMedia`                              |

Apps ohne Bauschritt (reines JS, z. B. Private Akte, Private Brain Pro): die beiden `.ts` sind typfreies JS bis auf Typangaben; dort
einmal mit `esbuild --format=esm` übersetzen und das Ergebnis samt Quell-SHA eintragen. **Den Speicherschlüssel anpassen** (siehe Brief).

## 1. Android: das Plugin

`AndroidDiktatPlugin` (rund 290 Zeilen) – das Wesentliche, damit man es versteht und prüfen kann:

- `SpeechRecognizer.createSpeechRecognizer(context)` auf dem Haupt-Thread, **kein** `startActivityForResult` – darum kein Fenster. Es
  hört der Erkennungsdienst, den das Gerät eingestellt hat (Samsung oder Google), wie bei der Spracheingabe der Tastatur.
- Absicht: `LANGUAGE_MODEL_FREE_FORM`, Sprache, `EXTRA_PARTIAL_RESULTS`, Stille-Grenzen 4 s
  (`EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS`, `…POSSIBLY_COMPLETE…`), ab Android 13 `EXTRA_SEGMENTED_SESSION`.
- **Pausen:** endet ein Abschnitt (`onResults`, `onEndOfSegmentedSession`, `ERROR_NO_MATCH`, `ERROR_SPEECH_TIMEOUT`), wird sofort neu
  gestartet. Erst `stop()` (der zweite Tipp) beendet. Andere Fehler: bis zu 5 neue Versuche mit 400 ms Abstand, dann `ende`.
- **Stummer Dienst:** kommt 4 s nach dem Start gar kein Rückruf, endet es mit `keine-antwort`; verstummt er später 20 s lang, wird neu
  verbunden, beim dritten Mal in Folge endet es ebenso. Der Web-Teil öffnet dann das
  Sprachfenster, wenn noch kein Wort kam und „Android“ nur die Vorgabe ist, mit dem Hinweis, dass jetzt Google zuhört.
- Ereignisse an den Web-Teil: `teil {text, fertig}` (nur `fertig: true` wird eingefügt), `zustand {hoert}`, `ende {fehler}`.
  Fehler-Namen wie im Browser: `not-allowed`, `audio-capture`, `network`, `language-not-supported`, dazu `keine-antwort`.
- Erlaubnis `RECORD_AUDIO` über Capacitor (`@Permission alias "mikro"`), beim ersten `start`.
- **Mikrofon (Bluetooth, USB):** `mikrofone()` liest `AudioManager.getAvailableCommunicationDevices()` (Android 12+, sonst leere
  Liste); `start({mikrofon: id})` bzw. `mikrofonSetzen({id})` setzt `MODE_IN_COMMUNICATION` + `setCommunicationDevice`,
  `mikrofonLoesen()` gibt es am Ende wieder frei (`clearCommunicationDevice`, Modus zurück). Klaus' Fall: Bluetooth-Funkgerät über einen
  Hub am Tablet.

### Einbauen (`handy/plugins-einbauen.mjs` als Vorbild)

Das Android-Projekt entsteht bei jedem Lauf frisch (`cap add android`), darum wird nach `cap add` eingesetzt:

1. Vorlage lesen, `{appId}` ersetzen, als `AndroidDiktatPlugin.java` neben die `MainActivity` legen.
2. In `MainActivity.onCreate` **vor** `super.onCreate`: `registerPlugin(AndroidDiktatPlugin.class);`
3. Manifest: `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS` (für das Umleiten), in `<queries>`:
   `<intent><action android:name="android.speech.RecognitionService" /></intent>` – ohne diese Abfrage sieht die App ab Android 11
   keinen Erkennungsdienst, und `isRecognitionAvailable` sagt „nein“.
4. Sieht die `MainActivity` anders aus als erwartet: **abbrechen, nicht raten** (Probe dafür).

Apps, deren `MainActivity` von einer anderen erbt (Private Akte erbt von Private Brain Pro): das Plugin dort anmelden, wo die übrigen
eigenen Plugins angemeldet werden, und prüfen, dass der Name „AndroidDiktat“ noch frei ist.

## 2. Der Web-Teil

### Eine Weiche für alle Knöpfe

Alle Mikrofon-Knöpfe der App gehen durch **eine** Funktion (im Familienbüro `diktieren()` in `lib/sprache/diktat.ts`):

```
weg = wegJetzt(sprache, stand)       // 'android' nur, wenn androidMoeglich(); sonst Wahl oder Google
android → androidHoeren(sprache, h, win, androidMikrofon())
google  → googleHoeren(...)          // Browser bzw. Androids Sprachfenster
geraet  → mikrofonVorschalten(); APK: mikrofonSetzen vor, mikrofonLoesen nach der Aufnahme; dann Sprachkern
```

- **Ab Werk:** in der Android-App „Android“, sonst „Google“. Eine gespeicherte Wahl „android“ fällt im Browser/Windows still auf Google
  zurück; „geraet“ ohne geladenes Modell ebenso (wie bisher).
- **Scheitert** Whisper, hört Google (wie bisher). Scheitert Android mit `nicht-da` (kein Erkennungsdienst auf dem Gerät), meldet der
  Knopf das; ein stiller Rückfall auf das Fenster wäre eine Überraschung.
- `mikrofonVorschalten()` hängt sich einmal je Fenster vor `navigator.mediaDevices.getUserMedia` und setzt `deviceId: {exact}`.
  **Der gepinnte Sprachkern bleibt unverändert.** Fehlt das Gerät (abgesteckt, Bluetooth aus), nimmt es still das des Geräts.

### Die Einstellung (eine Stelle je App)

Vorbild `lib/sprache/einstellungen-seite.ts` (Gruppe „Spracherkennung“):

- Wahl als Chips **Google · Android · Auf dem Gerät**; „Android“ nur, wenn `androidMoeglich()`.
- Zeile **Mikrofon** mit Auswahl („Mikrofon des Geräts“ + Liste aus `mikrofone()`); bei gewähltem Google der kleine Hinweis „Google hört
  das Mikrofon des Geräts“. Liste neu bei `devicechange`. Namen gibt der Browser erst nach einer Mikrofon-Erlaubnis heraus.
- Testfeld: je Erkennung ein Knopf (🎙 Google, 🎙 Android, Whisper), jeder bis „Fertig“, Ergebniskarte mit Dauer und Trefferquote,
  „nehmen“ setzt die Wahl.
- Mit Co-Pilot: im Co-Pilot-Fenster eine Zeile „Spracherkennung und Mikrofon › Wählen“, die zu derselben Stelle führt. Die Wahl gilt
  für **alle** Knöpfe der App (Editor, Co-Pilot, Suche, Mail).

## 3. Proben (Vorbild, jede mit Gegenprobe)

- `test/unit/android-diktat.test.ts`: nur fertige Abschnitte, Pausen, Ende erst auf Tipp (Gegenprobe: Teilstücke eingefügt → rot) ·
  `not-allowed` / `nicht-da` · ab Werk Android nur in der App · Mikrofon-Kennung geht an `start` · `getUserMedia` mit `exact`, Rückfall,
  ohne Wahl unverändert · Plugin angemeldet, Paket ersetzt, kein `startActivityForResult`, `RecognitionService` im Manifest.
- `test/probe/sprache-probe.mjs` (echter Browser, gestelltes Plugin): Chip „Android“ ab Werk, Bluetooth in der Liste, Wahl gemerkt,
  Testknopf hört über das gewählte Mikrofon, 360 px ohne Querlaufen; im Browser kein Chip „Android“.
- Gradle: der Lauf der Android-App muss das Plugin übersetzen (Android-SDK gibt es nur in der CI).

## 4. Grenzen (benannt)

- Am Gerät gemessen ist nur Klaus' Eindruck vom 02.12. (Spracheingabe der Tastatur auf dem Tab S6). Ob „Android“ in der App sich gleich
  anfühlt, sagt erst der Test der APK 0.1.7.
- Mikrofon-Umleitung erst ab **Android 12**; darunter bleibt die Liste leer (Mikrofon des Geräts).
- Manche Bluetooth-Geräte liefern über den Sprechweg (SCO) nur Telefonqualität; das ist so gewollt vom Gerät, nicht von der App.
- `EXTRA_SEGMENTED_SESSION` erst ab Android 13; darunter trägt der Neustart nach jedem Abschnitt die Pausen (kurze Lücke möglich).
- Windows: ob WebView2 Google-Erkennung zulässt, ist weiter nicht gemessen.
