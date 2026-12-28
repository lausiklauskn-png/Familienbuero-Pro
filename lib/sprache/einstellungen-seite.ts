/**
 * Familienbüro Pro: Einstellungen › Spracheingabe (sprache.html, Zahnrad der Startseite). Nachtsitzung 01.12.2026,
 * Vorbild Mein Mixarium neu/spracherkennung.mjs (Gruppe + Testfeld), Bauregel Sage docs/BAUREGEL_WHISPER_ABLAGE.md.
 *
 * Gruppe „Spracherkennung“: Google (ab Werk) oder „Auf dem Gerät“ (wählbar, sobald eine Stufe da ist); Stufen
 * Klein/Mittel/Groß mit Herunterladen, Größe, Mülleimer; „Dieses Gerät“ (Speicher-Urteil, warnt, sperrt nicht);
 * gemeinsame Ablage nur in der Android-App; Testfeld mit zwei Knöpfen Google und Whisper, jeder hört bis „Fertig“,
 * nichts gleichzeitig, nichts von selbst; nur gemessene Werte. Erklärungen hinter ⓘ, anfangs zu.
 */
import {
  STUFEN,
  STUFEN_FOLGE,
  erkenne,
  freigeben,
  freigebenImHintergrund,
  geladeneStufe,
  ladeGroesse,
  mb,
  probesatz,
  rechenStand,
  speicherUrteil,
  stufeLaden,
  stufeLoeschen,
  stufenName,
  trefferquote,
  urteilText,
  wegFuer,
  type Stufe,
} from '../../familienbuero/sprachkern/spracherkennung.mjs';
import {
  BEDEUTUNG_ORDNER,
  WHISPER_ORDNER,
  andereApps,
  eintragen,
  entfernen,
  holen,
  hfUrl,
  mikroErlaubnis,
  paket,
  umziehen,
  weiterNachStart,
} from '../../familienbuero/sprachkern/modellablage.mjs';
import { fuelle } from '../../familienbuero/sprachkern/sprache.mjs';
import { DENKT_CSS, denktPlatz } from './denkt';
import { abschnitt, abschnittOeffnen, listeAnbinden } from '../einstellungen-liste';
import { rechtHtml } from '../recht';
import { karteAufbauen } from '../arbeitsplatz/seite';
import {
  APP_NAME,
  DIKTAT_SPRACHEN,
  L,
  WEITER_SPEICHER,
  diktatSprache,
  diktatSpracheSichern,
  standLesen,
  ui,
  wahl,
  wahlSichern,
  type Stand,
} from './erkennung';
import { aufnehmenSicher } from './aufnahme-sicher';
import { googleHoeren, googleMoeglich, sprachfensterEinrichten } from './google';
import { androidDiktat, androidHoeren, androidMoeglich } from './android-diktat';
import {
  androidMikrofon,
  mikrofone,
  mikrofonSichern,
  mikrofonVorschalten,
  mikrofonWahl,
  type Mikrofon,
} from './mikrofon';

const MODELL: Record<Stufe, string> = {
  klein: 'Whisper base',
  mittel: 'Whisper small',
  gross: 'Whisper large-v3-turbo',
};
const esc = (t: unknown): string =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const gb = (): number | null => {
  const n = Number((navigator as Navigator & { deviceMemory?: number }).deviceMemory);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const zahl = (n: number): string => (ui() === 'de' ? n.toFixed(1).replace('.', ',') : n.toFixed(1));

interface Zeile {
  weg: string;
  text?: string;
  hinweis?: string;
  ms?: number | null;
  quote?: number;
  kerne?: number;
  hinten?: boolean;
}

export interface Seite {
  zeichne(): void;
  stand: () => Stand;
}

/** Baut die Seite in `wurzel`. Zurück (für Proben): zeichne, stand. */
export async function seiteAufbauen(wurzel: HTMLElement, meldung: HTMLElement): Promise<Seite> {
  sprachfensterEinrichten();
  mikrofonVorschalten();
  let s = await standLesen();
  /** Mikrofone dieses Geräts (Klaus 02.12.2026); neu gelesen, wenn eines dazukommt oder geht. */
  let mikros: Mikrofon[] = await mikrofone(window, ui() === 'de');
  const mikrosNeu = async (): Promise<void> => {
    mikros = await mikrofone(window, ui() === 'de');
    zeichne();
  };
  navigator.mediaDevices?.addEventListener?.('devicechange', () => void mikrosNeu());
  let laedt: { stufe: string; anteil: number } | null = null;
  const T = {
    sprache: diktatSprache(),
    nr: 0,
    eigen: null as string | null,
    laeuft: '',
    zeilen: [] as Zeile[],
  };
  let uhr: number | undefined;
  const melde = (satz: string): void => {
    meldung.textContent = satz;
    meldung.hidden = false;
    clearTimeout(uhr);
    uhr = window.setTimeout(() => (meldung.hidden = true), 5000);
  };
  const irgendeine = (): boolean => STUFEN_FOLGE.some((x) => s.da[x]);
  /** Erklärungen hinter ⓘ, anfangs zu (Regel der App: keine Erklärtexte offen auf der Seite). */
  const infoOffen = new Set<string>();
  const infoKnopf = (id: string): string =>
    `<button class="info-knopf" data-a="info" data-id="${id}" aria-expanded="${infoOffen.has(id)}" aria-label="${esc(L('Erklärung', 'Explanation'))}" title="${esc(L('Erklärung', 'Explanation'))}">i</button>`;
  const infoText = (id: string, text: string): string =>
    infoOffen.has(id) ? `<p class="info-text">${esc(text)}</p>` : '';

  function stufeZeile(x: Stufe): string {
    const w = wahl();
    const u = speicherUrteil(x, gb());
    const jetzt = w.weg === 'geraet' && w.stufe === x;
    const marke =
      x === 'mittel'
        ? ` <em class="marke">· ${esc(L('empfohlen', 'recommended'))}</em>`
        : u === 'knapp' || u === 'zu-wenig'
          ? ` <em class="marke warn">· ${esc(u === 'knapp' ? L('knapp', 'tight') : L('zu wenig Speicher', 'too little memory'))}</em>`
          : '';
    const unter =
      laedt && laedt.stufe === x
        ? fuelle(L('wird geladen: {0} %', 'loading: {0} %'), Math.round(laedt.anteil * 100))
        : s.da[x] && s.von[x]
          ? fuelle(
              L('vorhanden (von {0} geladen) · {1} MB', 'available (loaded by {0}) · {1} MB'),
              s.von[x],
              mb(s.platz[x]),
            )
          : s.da[x]
            ? fuelle(L('geladen · belegt {0} MB', 'loaded · uses {0} MB'), mb(s.platz[x]))
            : fuelle(L('{0} · Download {1} MB', '{0} · download {1} MB'), MODELL[x], mb(ladeGroesse(x)));
    const name = stufenName(x, ui());
    const knoepfe =
      laedt && laedt.stufe === x
        ? ''
        : s.da[x]
          ? (jetzt
              ? `<span class="an">✓ ${esc(L('in Gebrauch', 'in use'))}</span>`
              : `<button class="knopf hell" data-a="nehmen" data-st="${x}">${esc(L('Nehmen', 'Use'))}</button>`) +
            `<button class="rund" data-a="loeschen" data-st="${x}" aria-label="${esc(fuelle(L('{0} löschen', 'Delete {0}'), name))}" title="${esc(fuelle(L('{0} löschen', 'Delete {0}'), name))}">🗑</button>`
          : `<button class="knopf ${x === 'mittel' ? '' : 'hell'}" data-a="laden" data-st="${x}" ${laedt ? 'disabled' : ''}>${esc(L('Herunterladen', 'Download'))}</button>`;
    return `<div class="zeile stufe" data-st="${x}"><span>${esc(name)}${marke}<small>${esc(unter)}</small></span><span class="knoepfe">${knoepfe}</span></div>`;
  }

  function gruppe(): string {
    const w = wahl();
    const sp = diktatSprache();
    const k = sp.split('-')[0];
    const weg = wegFuer(sp, w, s.da[w.stufe]);
    const wahlHtml = `<div class="chips" role="radiogroup" aria-label="${esc(L('Spracherkennung', 'Speech recognition'))}">
      <button class="chip" role="radio" aria-checked="${w.weg === 'google' || (w.weg === 'android' && !androidMoeglich())}" data-a="weg" data-weg="google">Google</button>${
        androidMoeglich()
          ? `<button class="chip" role="radio" aria-checked="${w.weg === 'android'}" data-a="weg" data-weg="android">Android</button>`
          : ''
      }
      <button class="chip" role="radio" aria-checked="${w.weg === 'geraet'}" data-a="weg" data-weg="geraet" ${irgendeine() ? '' : 'disabled'}>${esc(L('Auf dem Gerät', 'On the device'))}</button></div>`;
    const gewaehlt = mikrofonWahl();
    const mikroHtml = mikros.length
      ? `<div class="zeile"><span>${esc(L('Mikrofon', 'Microphone'))}${
          w.weg === 'google' || (w.weg === 'android' && !androidMoeglich())
            ? `<small>${esc(L('Google hört das Mikrofon des Geräts', 'Google uses the device microphone'))}</small>`
            : ''
        }</span><span class="knoepfe"><select id="mikrofon" aria-label="${esc(L('Mikrofon', 'Microphone'))}"><option value="">${esc(
          L('Mikrofon des Geräts', 'Device microphone'),
        )}</option>${mikros
          .map((m) => `<option value="${esc(m.id)}" ${m.id === gewaehlt ? 'selected' : ''}>${esc(m.name)}</option>`)
          .join('')}</select></span></div>`
      : '';
    const ablage = !s.nativ
      ? ''
      : `<div class="zeile ablage"><span>${esc(L('Ablage', 'Storage place'))}<small>${
          s.ablage.gewaehlt
            ? esc(fuelle(L('„{0}“ auf {1}', '“{0}” on {1}'), WHISPER_ORDNER, s.ablage.ort || '?'))
            : esc(L('Speicher dieser App', 'This app’s storage'))
        }</small></span><span class="knoepfe"><button class="knopf hell" data-a="ablage" ${laedt ? 'disabled' : ''}>${esc(
          s.ablage.gewaehlt ? L('Ändern', 'Change') : L('Ablage wählen', 'Choose place'),
        )}</button></span></div><p class="hin">${esc(
          s.ablage.gewaehlt
            ? fuelle(
                L(
                  'Das Modell liegt in „{0}“ auf {1} und bleibt beim Deinstallieren erhalten. Löschen über den Mülleimer oder die Datei-App.',
                  'The model is in “{0}” on {1} and stays when the app is uninstalled. Delete it with the bin or the Files app.',
                ),
                WHISPER_ORDNER,
                s.ablage.ort || '?',
              )
            : L(
                'Lege einen Ordner „KI-Modelle“ an und wähle ihn. Alle Apps wählen denselben.',
                'Create a folder “KI-Modelle” and choose it. All apps choose the same one.',
              ),
        )}</p>`;
    const spracheHtml = `<div class="zeile"><span>${esc(L('Sprache des Diktats', 'Dictation language'))}${
      w.weg === 'geraet'
        ? `<small>${esc(weg === 'geraet' ? L('auf dem Gerät', 'on the device') : 'Google')}</small>`
        : ''
    }</span><span class="knoepfe"><select id="diktat-sprache" aria-label="${esc(L('Sprache des Diktats', 'Dictation language'))}">${DIKTAT_SPRACHEN.map(
      ([c, , n]) => `<option value="${c}" ${c === sp ? 'selected' : ''}>${esc(n)}</option>`,
    ).join('')}</select>${
      w.weg === 'geraet'
        ? `<button class="knopf hell" data-a="je-sprache" data-k="${k}">${esc(weg === 'geraet' ? L('Hier Google', 'Google here') : L('Hier auf dem Gerät', 'Device here'))}</button>`
        : ''
    }</span></div>`;
    const geraet = `<div class="zeile"><span>${esc(L('Dieses Gerät', 'This device'))}<small>${esc(
      urteilText(speicherUrteil(w.stufe, gb()), gb(), ui()),
    )}</small></span></div>`;
    const hilfe = L(
      'Welche Erkennung schreibt, was du ins Mikrofon im Editor sprichst. Google: Der Ton geht zur Erkennung an Google, das braucht Netz. Android: die Spracherkennung des Systems, ohne Fenster wie die Spracheingabe der Tastatur; sie hört weiter, bis du „Fertig“ tippst. Nur in der Android-App. Auf dem Gerät: Ein Whisper-Modell rechnet in diesem Gerät, ohne Netz. Es wird einmal geladen. In den Arbeitsspeicher kommt es nur, wenn du sprichst. Whisper rechnet nach dem Sprechen, das dauert je nach Gerät einige Sekunden. Ruhe geht nicht an das Modell, weil Whisper sonst Sätze erfindet.',
      'Which recognition writes what you say into the microphone in the editor. Google: the audio goes to Google and needs a network. Android: the system’s speech recognition, without a window like the keyboard’s voice input; it keeps listening until you tap “Done”. Only in the Android app. On the device: a Whisper model computes on this device, without a network. It is loaded once and only goes into memory while you speak. Whisper computes after you speak; depending on the device this takes a few seconds. Silence is not sent to the model, because Whisper would otherwise invent sentences.',
    );
    const wegName =
      w.weg === 'geraet' ? stufenName(w.stufe, ui()) : w.weg === 'android' && androidMoeglich() ? 'Android' : 'Google';
    const mikroName = mikros.find((m) => m.id === gewaehlt)?.name;
    const spracheName = DIKTAT_SPRACHEN.find(([c]) => c === sp)?.[2] ?? sp;
    const neutral = (text: string): { text: string; art: 'neutral' } => ({ text, art: 'neutral' });
    return `<div id="spracherkennung">${abschnitt(
      'erkennung',
      L('Spracherkennung', 'Speech recognition'),
      neutral(wegName),
      infoKnopf('gruppe'),
      `${infoText('gruppe', hilfe)}${wahlHtml}${STUFEN_FOLGE.map(stufeZeile).join('')}${ablage}${geraet}`,
    )}${abschnitt(
      'sprache',
      mikros.length ? L('Sprache und Mikrofon', 'Language and microphone') : L('Sprache', 'Language'),
      neutral(mikroName ? `${spracheName} · ${mikroName}` : spracheName),
      '',
      spracheHtml + mikroHtml,
    )}${abschnitt(
      'testfeld',
      L('Testfeld', 'Test field'),
      neutral(T.zeilen.length ? L(`${T.zeilen.length} gemessen`, `${T.zeilen.length} measured`) : ''),
      infoKnopf('test'),
      testfeld(),
    )}</div>`;
  }

  const tSatz = (): string => (T.eigen != null ? T.eigen : probesatz(T.sprache, T.nr, 'kueche'));
  function karte(z: Zeile, name: string): string {
    const zahlen: string[] = [];
    if (z.ms != null) zahlen.push(`${esc(L('Dauer', 'Time'))} ${zahl(z.ms / 1000)} s`);
    if (z.quote != null) zahlen.push(`${esc(L('Trefferquote', 'Match rate'))} ${Math.round(z.quote * 100)} %`);
    if (z.kerne)
      zahlen.push(
        `${esc(L('Kerne', 'Cores'))} ${z.kerne}${z.kerne === 1 ? ' · ' + esc(L('mehr lässt das Gerät nicht zu', 'the device allows no more')) : ''}`,
      );
    if (z.weg !== 'google' && z.weg !== 'android' && s.platz[z.weg as Stufe])
      zahlen.push(`${esc(L('Platz', 'Storage'))} ${mb(s.platz[z.weg as Stufe])} MB`);
    const nehmen = z.text
      ? `<button class="knopf hell" data-a="test-nehmen" data-weg="${z.weg}">${esc(z.weg === 'google' ? L('Google nehmen', 'Use Google') : z.weg === 'android' ? L('Android nehmen', 'Use Android') : L('Diese Stufe nehmen', 'Use this level'))}</button>`
      : '';
    return `<div class="erg" data-weg="${z.weg}"><b>${esc(name)}</b><p dir="auto">${z.text != null ? esc(z.text || '—') : esc(z.hinweis || '')}</p><div class="zahlen">${zahlen.join('<span aria-hidden="true">·</span>')}</div>${nehmen}</div>`;
  }
  function testfeld(): string {
    const geladen = STUFEN_FOLGE.filter((x) => s.da[x]);
    const ergebnisse = T.zeilen
      .map((z) => karte(z, z.weg === 'google' ? 'Google' : z.weg === 'android' ? 'Android' : stufenName(z.weg, ui())))
      .join('');
    const los = T.laeuft
      ? `<button class="knopf" disabled>🎙 ${esc(T.laeuft === 'google' ? L('Google hört zu …', 'Google is listening …') : T.laeuft === 'android' ? L('Android hört zu …', 'Android is listening …') : T.laeuft === 'hoert' ? L('Whisper hört zu …', 'Whisper is listening …') : L('Erkennt …', 'Recognising …'))}</button>${
          T.laeuft === 'google' || T.laeuft === 'android' || T.laeuft === 'hoert'
            ? `<button class="knopf hell" data-a="test-stopp">${esc(L('Fertig', 'Done'))}</button>`
            : ''
        }`
      : `<button class="knopf" data-a="test-los" data-weg="google" ${googleMoeglich() ? '' : 'disabled'}>🎙 Google</button>${
          androidMoeglich() ? '<button class="knopf" data-a="test-los" data-weg="android">🎙 Android</button>' : ''
        }<button class="knopf" data-a="test-los" data-weg="geraet" ${geladen.length ? '' : 'disabled'}>🎙 Whisper</button>`;
    return `${infoText(
      'test',
      (geladen.length
        ? ''
        : L('Noch keine Stufe geladen: verglichen wird nur Google.', 'No level loaded yet: only Google is compared.') +
          ' ') +
        L(
          'Tippe auf „Google“ und sprich den Satz, dann auf „Fertig“. Danach dasselbe mit „Whisper“. Es hört erst auf, wenn du „Fertig“ tippst. Nur gemessene Werte. Dauer: bei Google vom „Fertig“ bis zum Text, bei Whisper die reine Rechenzeit. Trefferquote: Anteil der Wörter des Satzes, die richtig ankamen. Platz: was die Stufe im Speicher belegt.',
          'Tap “Google” and speak the sentence, then “Done”. Then the same with “Whisper”. It only stops when you tap “Done”. Measured values only. Time: for Google from “Done” to the text, for Whisper the pure computing time. Match rate: share of the sentence’s words that arrived correctly. Storage: what the level uses on the device.',
        ),
    )}<div id="test">
      <div class="los"><select id="test-sprache" aria-label="${esc(L('Sprache des Satzes', 'Language of the sentence'))}">${DIKTAT_SPRACHEN.map(
        ([c, , n]) => `<option value="${c}" ${c === T.sprache ? 'selected' : ''}>${esc(n)}</option>`,
      ).join('')}</select>
      <button class="chip" aria-pressed="${T.eigen == null}" data-a="satz" data-w="bsp">${esc(L('Beispiel', 'Example'))}</button><button class="chip" data-a="satz" data-w="anders">${esc(L('Anderer Satz', 'Other sentence'))}</button><button class="chip" aria-pressed="${T.eigen != null}" data-a="satz" data-w="eigen">${esc(L('Eigener Satz', 'Own sentence'))}</button></div>
      ${T.eigen != null ? `<textarea id="eigen" rows="2" dir="auto" aria-label="${esc(L('Eigener Satz', 'Own sentence'))}">${esc(T.eigen)}</textarea>` : `<p class="satz" dir="auto">„${esc(tSatz())}“</p>`}
      <div class="los" id="test-los">${los}</div>
      <div class="ergebnis">${ergebnisse}</div>
    </div>`;
  }

  function zeichne(): void {
    wurzel.innerHTML = gruppe();
  }

  /* ---------- Testfeld ---------- */
  let aufn: { stopp(): void } | null = null;
  let goo: { stopp(): void } | null = null;
  let gooStopp = 0;
  const ergebnis = (
    weg: string,
    satz: string,
    k: string,
    r: { text?: string; ms?: number | null; hinweis?: string },
  ): Zeile =>
    !r.text ? { weg, hinweis: r.hinweis } : { weg, text: r.text, ms: r.ms, quote: trefferquote(satz, r.text, k).quote };
  async function testLos(w: string): Promise<void> {
    if (T.laeuft) return;
    const f = document.getElementById('eigen') as HTMLTextAreaElement | null;
    if (f) T.eigen = f.value;
    const satz = tSatz();
    const k = T.sprache.split('-')[0];
    if (!satz.trim()) {
      melde(L('Bitte zuerst einen Satz eintragen.', 'Please enter a sentence first.'));
      return;
    }
    if (w === 'google' || w === 'android') {
      T.laeuft = w;
      const teile: string[] = [];
      gooStopp = 0;
      const ende = new Promise<string | undefined>((gut) => {
        goo =
          w === 'android'
            ? androidHoeren(T.sprache, { beiText: (t) => teile.push(t), beiEnde: gut }, window, androidMikrofon())
            : googleHoeren(T.sprache, { beiText: (t) => teile.push(t), beiEnde: gut });
      });
      zeichne();
      const fehler = await ende;
      goo = null;
      const text = teile.join(' ').trim();
      const ms = gooStopp ? Date.now() - gooStopp : null;
      T.zeilen = T.zeilen
        .filter((x) => x.weg !== w)
        .concat(
          ergebnis(
            w,
            satz,
            k,
            text
              ? { text, ms }
              : {
                  hinweis: fehler
                    ? `${L('Fehler', 'Error')}: ${fehler}`
                    : w === 'android'
                      ? L('Android hat nichts erkannt', 'Android recognised nothing')
                      : L('Google hat nichts erkannt', 'Google recognised nothing'),
                },
          ),
        );
      T.laeuft = '';
      zeichne();
      return;
    }
    const stufen = STUFEN_FOLGE.filter((y) => s.da[y]);
    if (!stufen.length) return;
    if (!(await mikroErlaubnis({ wo: 'testfeld', schluessel: WEITER_SPEICHER, vorher: freigeben }))) {
      melde(L('Ohne Mikrofon-Erlaubnis geht es nicht.', 'It does not work without microphone permission.'));
      return;
    }
    T.laeuft = 'hoert';
    zeichne();
    // Android-App mit Bluetooth-/USB-Mikrofon: für die Aufnahme dorthin leiten.
    const P = androidDiktat();
    const mik = androidMikrofon();
    const umleiten = P?.mikrofonSetzen && mik > 0 ? P : null;
    const a = aufnehmenSicher({ maxSek: 60, stilleEnde: Infinity }, async () => {
      await Promise.resolve(umleiten?.mikrofonSetzen?.({ id: mik })).catch(() => undefined);
    });
    aufn = a;
    if (umleiten) {
      const loesen = (): void => void Promise.resolve(umleiten.mikrofonLoesen?.()).catch(() => undefined);
      void a.fertig.then(loesen, loesen);
      window.addEventListener('pagehide', loesen, { once: true });
    }
    let ton: { audio: Float32Array };
    try {
      ton = await a.fertig;
    } catch (e) {
      T.laeuft = '';
      aufn = null;
      melde(
        L('Kein Zugriff aufs Mikrofon.', 'No microphone access.') +
          ' ' +
          String((e as Error)?.message ?? e).slice(0, 80),
      );
      zeichne();
      return;
    }
    aufn = null;
    T.laeuft = 'rechnet';
    zeichne();
    for (const x of stufen) {
      const n = stufenName(x, ui());
      const ort = document.getElementById('test-los');
      const denkt = ort ? denktPlatz(ort) : { setzen() {} };
      try {
        if (geladeneStufe() !== x) {
          denkt.setzen(fuelle(L('{0}: Modell lädt …', '{0}: model is loading …'), n));
          await stufeLaden(x);
        }
        denkt.setzen(fuelle(L('{0}: Modell erkennt …', '{0}: model is recognising …'), n));
        const r = await erkenne(ton.audio, { stufe: x, sprache: T.sprache });
        const rs = rechenStand();
        T.zeilen = T.zeilen
          .filter((y) => y.weg !== x)
          .concat(
            r.stille
              ? { weg: x, hinweis: L('Nur Ruhe gehört, nichts erkannt', 'Only silence heard, nothing recognised') }
              : { ...ergebnis(x, satz, k, r), kerne: rs.kerne, hinten: rs.worker },
          );
      } catch (e) {
        T.zeilen = T.zeilen
          .filter((y) => y.weg !== x)
          .concat({
            weg: x,
            hinweis:
              L('Fehler beim Rechnen', 'Error while computing') +
              ': ' +
              String((e as Error)?.message ?? e).slice(0, 80),
          });
      }
      denkt.setzen('');
      zeichne();
    }
    T.laeuft = '';
    zeichne();
  }

  /* ---------- Gemeinsame Ablage (Android-App) ---------- */
  const cache = async (): Promise<Cache | null> => {
    try {
      return await caches.open('transformers-cache');
    } catch {
      return null;
    }
  };
  async function ablageWaehlen(): Promise<void> {
    const n = s.nativ;
    if (!n) return;
    let r: { ort?: string };
    try {
      r = await n.wahl();
    } catch (f) {
      const m = String((f as Error)?.message ?? f);
      if (!/abgebrochen|cancel/i.test(m)) melde(m);
      return;
    }
    try {
      await eintragen(n, WHISPER_ORDNER, APP_NAME);
      await eintragen(n, BEDEUTUNG_ORDNER, APP_NAME);
    } catch {
      melde(L('In den Ordner lässt sich nicht schreiben.', 'Cannot write to the folder.'));
      return;
    }
    const c = await cache();
    let um = 0;
    for (const x of STUFEN_FOLGE) {
      const name = stufenName(x, ui());
      try {
        const e = await umziehen(n, paket(x), {
          app: APP_NAME,
          cache: c,
          fortschritt: (_a, g, t) =>
            melde(fuelle(L('{0} zieht um: {1} von {2} MB', 'Moving {0}: {1} of {2} MB'), name, mb(g), mb(t))),
        });
        if (e === 'umgezogen' || e === 'vorhanden') um++;
      } catch (f) {
        melde(
          (f as Error)?.name === 'PinFehler'
            ? L(
                'Die Datei im App-Speicher stimmt nicht mit der Prüfsumme überein; sie bleibt dort.',
                'The file in the app storage does not match the checksum; it stays there.',
              )
            : L('Umzug hat nicht geklappt.', 'Moving failed.'),
        );
      }
    }
    freigeben();
    s = await standLesen();
    zeichne();
    melde(
      um
        ? fuelle(
            L(
              'Ablage gewählt ({0}). {1} Modell(e) liegen jetzt dort.',
              'Place chosen ({0}). {1} model(s) are there now.',
            ),
            r.ort || '?',
            um,
          )
        : fuelle(
            L(
              'Ablage gewählt ({0}). Was du ab jetzt herunterlädst, kommt in den Ordner.',
              'Place chosen ({0}). What you download from now on goes into the folder.',
            ),
            r.ort || '?',
          ),
    );
  }

  /* ---------- Aktionen ---------- */
  const tun: Record<string, (b: HTMLElement) => void | Promise<void>> = {
    weg: (b) => {
      const w = wahl();
      if (b.dataset.weg === 'geraet' && !irgendeine()) return;
      w.weg =
        b.dataset.weg === 'geraet' ? 'geraet' : b.dataset.weg === 'android' && androidMoeglich() ? 'android' : 'google';
      if (w.weg === 'geraet' && !s.da[w.stufe]) w.stufe = STUFEN_FOLGE.find((x) => s.da[x])!;
      wahlSichern(w);
      zeichne();
    },
    nehmen: (b) => {
      const w = wahl();
      w.stufe = b.dataset.st as Stufe;
      w.weg = 'geraet';
      wahlSichern(w);
      zeichne();
      melde(
        fuelle(
          L('Spracherkennung: {0} auf dem Gerät', 'Speech recognition: {0} on the device'),
          stufenName(w.stufe, ui()),
        ),
      );
    },
    laden: async (b) => {
      const x = b.dataset.st as Stufe;
      if (laedt || !STUFEN[x]) return;
      const u = speicherUrteil(x, gb());
      const frage =
        fuelle(
          s.ablage.gewaehlt
            ? L(
                '{0} laden? {1} MB von Hugging Face ({2}) in den gewählten Ordner, falls die Stufe dort noch fehlt. Einmal; danach geht es ohne Netz.',
                'Load {0}? {1} MB from Hugging Face ({2}) into the chosen folder if it is not there yet. Once; afterwards it works without a network.',
              )
            : L(
                '{0} laden? {1} MB von Hugging Face ({2}) in den Speicher dieser App. Einmal; danach geht es ohne Netz.',
                'Load {0}? {1} MB from Hugging Face ({2}) into this app’s storage. Once; afterwards it works without a network.',
              ),
          stufenName(x, ui()),
          mb(ladeGroesse(x)),
          MODELL[x],
        ) +
        '\n\n' +
        urteilText(u, gb(), ui()) +
        (u === 'zu-wenig'
          ? ' · ' + L('Die Erkennung kann scheitern; dann bleibt Google.', 'Recognition may fail; Google remains.')
          : '');
      if (!window.confirm(frage)) return;
      laedt = { stufe: x, anteil: 0 };
      zeichne();
      const fort = (a: number): void => {
        laedt!.anteil = a;
        const el = wurzel.querySelector(`.stufe[data-st="${x}"] small`);
        if (el) el.textContent = fuelle(L('wird geladen: {0} %', 'loading: {0} %'), Math.round(a * 100));
      };
      try {
        let schon = false;
        if (s.ablage.gewaehlt && s.nativ) {
          // Erst im gemeinsamen Ordner nachsehen (eine andere App hat die Stufe vielleicht schon geladen).
          const p = paket(x);
          schon =
            (await holen(s.nativ, p, { app: APP_NAME, fortschritt: fort, quelle: (d) => fetch(hfUrl(p, d)) })) ===
            'vorhanden';
        } else {
          await stufeLaden(x, { fortschritt: fort });
          try {
            await navigator.storage?.persist?.();
          } catch {
            // Der Browser darf nein sagen.
          }
        }
        laedt = null;
        s = await standLesen();
        const w = wahl();
        if (w.weg !== 'geraet') {
          w.stufe = x;
          wahlSichern(w);
        }
        zeichne();
        melde(
          schon
            ? fuelle(
                L(
                  '{0} lag schon im Ordner und ist übernommen.',
                  '{0} was already in the folder and has been taken over.',
                ),
                stufenName(x, ui()),
              )
            : fuelle(L('{0} ist geladen und geprüft.', '{0} is loaded and verified.'), stufenName(x, ui())),
        );
      } catch (f) {
        laedt = null;
        s = await standLesen();
        zeichne();
        melde(
          (f as Error)?.name === 'PinFehler'
            ? L(
                'Die geladene Datei stimmt nicht mit der Prüfsumme überein und wurde gelöscht.',
                'The downloaded file does not match the checksum and was deleted.',
              )
            : L('Laden hat nicht geklappt. Google bleibt.', 'Loading failed. Google remains.'),
        );
      }
    },
    loeschen: async (b) => {
      const x = b.dataset.st as Stufe;
      const name = stufenName(x, ui());
      const imOrdner = !!(s.nativ && s.ablage.gewaehlt && s.von[x] !== undefined);
      const andere = imOrdner ? await andereApps(s.nativ!, WHISPER_ORDNER, APP_NAME).catch(() => [] as string[]) : [];
      const frage = andere.length
        ? fuelle(
            L(
              '{0} löschen? Wird auch von {1} benutzt. Trotzdem löschen?',
              'Delete {0}? Also used by {1}. Delete anyway?',
            ),
            name,
            andere.join(', '),
          )
        : fuelle(
            L(
              '{0} löschen? Gibt {1} MB frei. Du kannst die Stufe später wieder laden.',
              'Delete {0}? Frees {1} MB. You can load the level again later.',
            ),
            name,
            mb(s.platz[x]),
          );
      if (!window.confirm(frage)) return;
      if (geladeneStufe() === x) freigeben();
      if (imOrdner) await entfernen(s.nativ!, paket(x), APP_NAME);
      else await stufeLoeschen(x);
      s = await standLesen();
      zeichne();
    },
    'je-sprache': (b) => {
      const w = wahl();
      const k = b.dataset.k || 'de';
      w.jeSprache[k] = wegFuer(diktatSprache(), w, s.da[w.stufe]) === 'geraet' ? 'google' : 'geraet';
      wahlSichern(w);
      zeichne();
    },
    ablage: () => {
      if (!laedt) return ablageWaehlen();
    },
    info: (b) => {
      const id = b.dataset.id || '';
      if (infoOffen.has(id)) infoOffen.delete(id);
      else infoOffen.add(id);
      zeichne();
    },
    satz: (b) => {
      const f = document.getElementById('eigen') as HTMLTextAreaElement | null;
      if (f) T.eigen = f.value;
      const w = b.dataset.w;
      if (w === 'bsp') {
        T.eigen = null;
        T.nr = 0;
      } else if (w === 'anders') {
        T.eigen = null;
        T.nr++;
      } else if (T.eigen == null) T.eigen = '';
      T.zeilen = [];
      zeichne();
      if (w === 'eigen') document.getElementById('eigen')?.focus();
    },
    'test-los': (b) => testLos(b.dataset.weg || 'google'),
    'test-stopp': () => {
      if (aufn) aufn.stopp();
      if (goo) {
        gooStopp = Date.now();
        goo.stopp();
      }
    },
    'test-nehmen': (b) => {
      const w = wahl();
      const weg = b.dataset.weg || 'google';
      if (weg === 'google' || weg === 'android') w.weg = weg;
      else {
        w.weg = 'geraet';
        w.stufe = weg as Stufe;
      }
      wahlSichern(w);
      zeichne();
      melde(
        weg === 'google' || weg === 'android'
          ? `${L('Spracherkennung', 'Speech recognition')}: ${weg === 'google' ? 'Google' : 'Android'}`
          : fuelle(
              L('Spracherkennung: {0} auf dem Gerät', 'Speech recognition: {0} on the device'),
              stufenName(weg, ui()),
            ),
      );
    },
  };
  wurzel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
    if (!b || (b as HTMLButtonElement).disabled) return;
    void tun[b.dataset.a!]?.(b);
  });
  wurzel.addEventListener('change', (e) => {
    const t = e.target as HTMLSelectElement;
    if (t.id === 'mikrofon') {
      mikrofonSichern(t.value);
      zeichne();
    } else if (t.id === 'diktat-sprache') {
      diktatSpracheSichern(t.value);
      zeichne();
    } else if (t.id === 'test-sprache') {
      T.sprache = t.value;
      T.nr = 0;
      T.zeilen = [];
      zeichne();
    }
  });

  freigebenImHintergrund(document);
  // Nach einem Neustart während der Mikrofon-Frage: Testfeld wieder öffnen.
  if (weiterNachStart({ schluessel: WEITER_SPEICHER })?.wo === 'testfeld') abschnittOeffnen('testfeld');
  zeichne();
  return { zeichne, stand: () => s };
}

if (
  typeof document !== 'undefined' &&
  document.getElementById('seite') &&
  !(window as { __fbSpracheProbe?: boolean }).__fbSpracheProbe
) {
  const style = document.createElement('style');
  style.textContent = DENKT_CSS;
  document.head.append(style);
  document.documentElement.lang = ui();
  document.getElementById('titel')!.textContent = L('Einstellungen', 'Settings');
  document.getElementById('zurueck')!.setAttribute('aria-label', L('Zurück zur Startseite', 'Back to the start page'));
  listeAnbinden();
  document.getElementById('recht')!.innerHTML = rechtHtml(L);
  void seiteAufbauen(document.getElementById('seite')!, document.getElementById('meldung')!);
  // Ein Arbeitsplatz, zwei Fragen (Klaus 03.12.2026): Zeile „Arbeitsplatz und Backup“ über der Spracheingabe.
  const ap = document.getElementById('arbeitsplatz');
  if (ap) {
    const meldung = document.getElementById('meldung')!;
    let uhr: number | undefined;
    void karteAufbauen(ap, (satz) => {
      meldung.textContent = satz;
      meldung.hidden = false;
      clearTimeout(uhr);
      uhr = window.setTimeout(() => (meldung.hidden = true), 6000);
    });
  }
}
