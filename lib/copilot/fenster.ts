// Familienbüro Pro: Co-Pilot „Mit KI arbeiten“ · das Fenster (Klaus 01.12.2026: derselbe kleine Co-Pilot wie in der Privaten Akte).
// Bauweise aus der Privaten Akte copilot.js @ 385d391. EIN Fenster für die Editor-Seite: es hängt am <body> der Seite, über dem
// Rahmen des Editors, und liegt damit vorn. Drei Größen: klein (Kopf, eine Zeile Stand, Eingabe mit Mikrofon) · normal ·
// Vollbild. Am Kopf ziehen verschiebt es. Hier steht nur die Oberfläche; Kern, Tor, Maske, Werkzeuge und der einzige Netzweg
// stehen hinter der Brücke (lib/copilot/bruecke.ts). Geändert wird im Dokument nur über G.bestaetigen() – nach dem Tipp an der Karte.
import { MAX_BILDER, type Bild } from '../kikern/lauf';
import { diktatMoeglich, diktatStarten } from '../sprache/diktat';
import { diktatSprache } from '../sprache/erkennung';
import { BILD_ARTEN, bildVorbereiten } from './bild';
import { OHNE_MASKE, type Bruecke, type Gespraech, type ProfilArt, type ProfilZeile } from './bruecke';
import type { Programm } from './dokument';
import { PROFIL_ZU } from './profil-lesen';
import { COPILOT_STIL } from './stil';

const MERK = 'fb-ki-fenster-v1';
type Groesse = 'klein' | 'normal' | 'voll';
type Weg = 'direkt' | 'kopie';
type Tafel = null | 'schluessel' | 'einst' | 'wer' | 'profil' | 'gesehen';
type Nachricht =
  | { art: 'frage'; text: string; bilder: number }
  | { art: 'rueckfrage'; text: string; ja: string; offen: boolean; antwort: boolean; ok: (ja: boolean) => void }
  | {
      art: 'antwort';
      text: string;
      meldung?: string;
      hinweise?: string[];
      gelesen?: string[];
      gesperrt?: Array<{ titel: string; grund: string }>;
      karten?: string[];
      eurText?: string;
    };

const I = {
  min: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  norm: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
  voll: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>',
  zu: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  rad: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>',
  auge: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  mik: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/></svg>',
  halt: '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>',
  neu: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  klammer:
    '<svg viewBox="0 0 24 24"><path d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8.5-8.5a3.5 3.5 0 0 1 5 5L10 17.5a2 2 0 0 1-3-3l7.5-7.5"/></svg>',
};

/** Kurze Wege über der Eingabe, je Programm. Mit „…“ füllen sie nur das Feld. */
const WEGE: Record<Programm, string[]> = {
  text: [
    'Was steht in diesem Dokument?',
    'Mach den markierten Text höflicher',
    'Kürze den markierten Text',
    'Wie oft kommt … vor?',
    'Suche …',
  ],
  tabelle: ['Was steht in dieser Tabelle?', 'Rechne die Summe der markierten Zellen', 'Erklär die markierte Formel'],
  folien: ['Was steht auf den Folien?', 'Schlag einen Titel für Folie 1 vor', 'Suche …'],
};
const VERB: Record<string, string> = {
  frage: 'denkt nach',
  dokument_lesen: 'liest das Dokument',
  markierung_lesen: 'liest die Markierung',
  bereich_lesen: 'liest Zellen',
  zaehlen: 'zählt',
  suchen: 'sucht',
};
const PROFIL_ARTEN: Array<[ProfilArt, string]> = [
  ['ich', 'Ich'],
  ['familie', 'Familie'],
  ['kontakt', 'Kontakte'],
  ['stelle', 'Stellen'],
];

const esc = (t: unknown) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const reg = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TOKEN = /⟦[^⟧]{1,40}⟧/g;

export type FensterLage = { bruecke: Bruecke; doc?: Document; beiZu?: () => void };

export function fenster(o: FensterLage) {
  const doc = o.doc ?? document,
    win = doc.defaultView!,
    K = o.bruecke;
  const lies = (k: string): Record<string, unknown> => {
    try {
      return (JSON.parse(win.localStorage.getItem(k) || 'null') as Record<string, unknown>) || {};
    } catch {
      return {};
    }
  };
  const gem = lies(MERK);
  const Z = {
    auf: false,
    groesse: (['klein', 'normal', 'voll'].includes(String(gem.groesse)) ? gem.groesse : 'normal') as Groesse,
    weg: (gem.weg === 'kopie' ? 'kopie' : 'direkt') as Weg,
    x: Number(gem.x) || 0,
    y: Number(gem.y) || 0,
    w: Number(gem.w) || 0,
    h: Number(gem.h) || 0,
    tafel: null as Tafel,
    ohneOffen: false,
    n: [] as Nachricht[],
    rechnet: null as null | { seit: number; schritt: string },
    halt: null as AbortController | null,
    schluessel: null as null | { da: boolean; ende: string; dauerhaft: boolean; fehler?: string },
    meld: '',
    kopie: null as null | { text?: string; meld?: string; gut?: boolean; klar?: string; hinweise?: string[] },
    profil: null as null | {
      da: boolean;
      zu?: boolean;
      kopie?: boolean;
      alteKopien?: number;
      zeilen: Array<ProfilZeile & { frei: boolean }>;
      frei: string[];
    },
    mikro: false,
    wzAuf: false,
    maskeDa: true,
    bilder: [] as Array<Bild & { vorschau: string }>,
    hinweis: '',
  };
  let G: Gespraech | null = null,
    uhr = 0,
    hinweisUhr = 0,
    diktat: { stopp(): void } | null = null;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T | null;
  const merken = () => {
    try {
      win.localStorage.setItem(
        MERK,
        JSON.stringify({ groesse: Z.groesse, weg: Z.weg, x: Z.x, y: Z.y, w: Z.w, h: Z.h }),
      );
    } catch {
      /* nur Komfort */
    }
  };
  const anbieter = () => {
    const e = K.einst.lesen();
    return K.anbieter.find((a) => a.id === e.anbieter) || K.anbieter[0];
  };
  const bereit = () => {
    const e = K.einst.lesen(),
      a = anbieter();
    return Boolean(Z.schluessel?.da && (a.eu || e.euOk));
  };
  const melden = (text: string) => {
    Z.hinweis = text;
    win.clearTimeout(hinweisUhr);
    hinweisUhr = win.setTimeout(() => {
      Z.hinweis = '';
      const h = $('cp-hinweis');
      if (h) h.hidden = true;
    }, 6000);
    const h = $('cp-hinweis');
    if (h) {
      h.textContent = text;
      h.hidden = !text;
    }
  };

  // ── Zeichnen ──
  const ph = (t: string) => esc(t).replace(TOKEN, (m) => `<mark>${m}</mark>`);
  /** „Was hat … gesehen?“ (F5): Verdecktes kräftig gelb – ein Tipp, am Rechner auch das Darüberfahren, zeigt nur auf dem Gerät,
   *  was dahinter steht; selbst Freigegebenes grün. */
  const gesehenHtml = (t: string) => {
    let h = esc(t).replace(TOKEN, (m) => {
      const wert = G?.hinter(m) || '';
      return `<mark data-c="hinter" data-token="${m}" role="button" tabindex="0"${wert ? ` title="${esc(wert)}"` : ''}>${m}</mark>`;
    });
    const frei = K.frei
      .lesen()
      .map(esc)
      .filter((x) => x.length >= 2)
      .sort((a, b) => b.length - a.length);
    for (const f of frei)
      h = h.replace(
        new RegExp(`(?<![\\p{L}\\p{N}])${reg(f)}(?![\\p{L}\\p{N}])(?![^<]*>)`, 'giu'),
        (m) => `<span class="cp-frei">${m}</span>`,
      );
    return h;
  };
  function karteHtml(nr: string) {
    const k = G?.karte(nr);
    if (!k) return '';
    let kn: string;
    if (k.stand === 'erledigt') kn = `<span class="cp-erl">${esc(k.erledigt || 'Erledigt')}</span>`;
    else if (k.stand === 'verworfen') kn = '<span class="cp-spur">Verworfen</span>';
    else
      kn = `<button class="cp-k" data-c="ja" data-nr="${esc(nr)}">${esc(k.knopf)}</button><button class="cp-k hell" data-c="nein" data-nr="${esc(nr)}">Verwerfen</button>`;
    return `<div class="cp-karte" data-karte="${esc(nr)}" data-stand="${k.stand}"><h4>${esc(k.kopf)}</h4><dl>${k.zeilen
      .map((z) => `<dt>${esc(z[0])}</dt><dd>${esc(z[1])}</dd>`)
      .join('')}</dl><div class="cp-kn">${kn}</div></div>`;
  }
  const rechnetText = () =>
    Z.rechnet
      ? `${anbieter().name} ${VERB[Z.rechnet.schritt] || 'arbeitet'} … ${Math.max(0, Math.round((Date.now() - Z.rechnet.seit) / 1000))} s`
      : '';
  const letzteAntwort = () => {
    for (let i = Z.n.length - 1; i >= 0; i--) {
      const m = Z.n[i];
      if (m.art === 'antwort' && (m.text || m.meldung)) return m.text || m.meldung || '';
    }
    return '';
  };
  function gespraechHtml() {
    if (!Z.n.length && !Z.rechnet)
      return '<p class="cp-leer">Frag etwas zu diesem Dokument – oder sag, was zu tun ist.</p>';
    let h = '';
    for (const m of Z.n) {
      if (m.art === 'frage')
        h += `<div class="cp-frage">${esc(m.text)}${m.bilder ? `<div class="cp-spur" style="color:inherit;opacity:.8">${m.bilder} ${m.bilder === 1 ? 'Bild' : 'Bilder'}</div>` : ''}</div>`;
      else if (m.art === 'rueckfrage')
        h += `<div class="cp-rueckfrage" data-rueckfrage><span>${esc(m.text)}</span>${
          m.offen
            ? `<div class="cp-kn"><button class="cp-k" data-c="rf-ja">${esc(m.ja)}</button><button class="cp-k hell" data-c="rf-nein">Nein</button></div>`
            : `<span class="cp-spur">${m.antwort ? 'Ja' : 'Nein'}</span>`
        }</div>`;
      else {
        if (m.gesperrt?.length)
          h += m.gesperrt
            .map((g) => `<div class="cp-spur rot">Nicht gelesen: „${esc(g.titel)}“ – ${esc(g.grund)}</div>`)
            .join('');
        if (m.gelesen?.length)
          h += `<div class="cp-spur">Gelesen: ${esc(m.gelesen.slice(0, 4).join(' · '))}${m.gelesen.length > 4 ? ` und ${m.gelesen.length - 4} weitere` : ''}</div>`;
        if (m.text) h += `<div class="cp-antw">${esc(m.text)}</div>`;
        if (m.meldung) h += `<div class="cp-antw fehler" data-meldung>${esc(m.meldung)}</div>`;
        if (m.hinweise?.length) h += m.hinweise.map((x) => `<div class="cp-spur rot">${esc(x)}</div>`).join('');
        if (m.karten?.length) h += m.karten.map(karteHtml).join('');
      }
    }
    if (Z.rechnet)
      h += `<div class="cp-rechnet" data-rechnet><span class="cp-dreh"><i></i><i></i><i></i></span><span id="cp-rechnet-text">${esc(rechnetText())}</span></div>`;
    return h;
  }
  const modellWahl = (klasse = '') => {
    const e = K.einst.lesen(),
      a = anbieter();
    return `<select class="cp-modell ${klasse}" data-cwahl="modell" aria-label="Modell">${a.modelle
      .map(
        (m) =>
          `<option value="${esc(m.id)}" ${m.id === e.modell ? 'selected' : ''}>${esc(m.name)} · ${esc(m.hinweis)}</option>`,
      )
      .join('')}</select>`;
  };
  function tafelHtml() {
    const e = K.einst.lesen(),
      a = anbieter();
    const fertig = '<div class="cp-kn"><button class="cp-k" data-c="tafel-zu">Fertig</button></div>';
    if (Z.tafel === 'schluessel')
      return `<div class="cp-tafel" data-tafel="schluessel"><h5>Schlüssel für ${esc(a.name)} eintragen</h5>
      <form class="cp-form" data-cform="schluessel"><input type="password" name="schluessel" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="API-Schlüssel" placeholder="Schlüssel einfügen">
      <a href="${esc(a.schluesselSeite)}" target="_blank" rel="noopener">Schlüssel bei ${esc(a.firma)} holen</a>
      ${a.eu ? '' : `<label class="cp-haken"><input type="checkbox" name="eu" ${e.euOk ? 'checked' : ''}><span>${esc(a.firma)} ist kein EU-Anbieter. Meine Fragen und die Stellen, die ${esc(a.name)} liest, gehen dorthin.</span></label>`}
      <div class="cp-kn"><button class="cp-k" type="submit">Speichern</button><button class="cp-k hell" type="button" data-c="tafel-zu">Abbrechen</button></div>
      <span class="cp-meld" id="cp-meld" role="status">${esc(Z.meld)}</span></form></div>`;
    if (Z.tafel === 'einst') {
      const st = Z.schluessel || { da: false, ende: '', dauerhaft: false },
        wz = K.werkzeuge.liste();
      return `<div class="cp-tafel" data-tafel="einst"><h5>Mit KI arbeiten · Einstellungen</h5>
      <div class="cp-ez"><span>Anbieter<small>${esc(a.firma)}${a.eu ? '' : ' · kein EU-Anbieter'}</small></span><select class="cp-modell" data-cwahl="anbieter" aria-label="Anbieter">${K.anbieter
        .map((x) => `<option value="${esc(x.id)}" ${x.id === a.id ? 'selected' : ''}>${esc(x.name)}</option>`)
        .join('')}</select></div>
      <div class="cp-ez"><span>Modell</span>${modellWahl()}</div>
      <div class="cp-ez"><span>Schlüssel<small>${
        st.da
          ? `eingetragen (${esc(st.ende)}) · ${st.dauerhaft ? 'bleibt auf diesem Gerät' : 'gilt, bis die App geschlossen wird'}`
          : 'noch keiner'
      }</small><a href="${esc(a.schluesselSeite)}" target="_blank" rel="noopener">Schlüssel bei ${esc(a.firma)} holen</a></span><span class="cp-kn"><button class="cp-k hell" data-c="schluessel-neu">${st.da ? 'Ändern' : 'Eintragen'}</button>${st.da ? '<button class="cp-k hell" data-c="schluessel-weg">Entfernen</button>' : ''}</span></div>
      <div class="cp-ez"><span>Grenze je Auftrag</span><span><input type="number" min="0.05" max="100" step="0.05" value="${e.grenzen.jeAuftragEur}" data-cgrenze="jeAuftragEur" aria-label="Grenze je Auftrag in Euro"> €</span></div>
      <div class="cp-ez"><span>Grenze je Tag</span><span><input type="number" min="0.05" max="100" step="0.5" value="${e.grenzen.jeTagEur}" data-cgrenze="jeTagEur" aria-label="Grenze je Tag in Euro"> €</span></div>
      <details class="cp-wz" ${Z.wzAuf ? 'open' : ''}><summary>Werkzeuge <small>${wz.filter((x) => x.an).length} von ${wz.length} an</small></summary>
        ${wz.map((x) => `<label class="cp-wzz"><input type="checkbox" data-cwahl="werkzeug" value="${esc(x.name)}" ${x.an ? 'checked' : ''}><span>${esc(x.titel)}</span></label>`).join('')}</details>
      <div class="cp-ez"><label for="cp-knopf-an">✦-Knopf zeigen</label><input type="checkbox" id="cp-knopf-an" data-cwahl="knopf" ${e.knopfAus ? '' : 'checked'}></div>
      <div class="cp-ez"><span>Spracherkennung und Mikrofon<small>Google, Android oder auf dem Gerät</small></span><a class="cp-k hell" href="./sprache.html" target="_blank" rel="noopener">Wählen</a></div>
      ${fertig}</div>`;
    }
    if (Z.tafel === 'wer') {
      const zeilen = G ? G.werIstWer() : [];
      return `<div class="cp-tafel" data-tafel="wer"><h5>Wer ist wer? · dieses Gespräch</h5>
        ${
          zeilen.length
            ? zeilen
                .map(
                  (z) =>
                    `<div class="cp-wz"><code class="cp-ph">${esc(z.token)}</code><span>${esc(z.wert)}</span><label><input type="checkbox" data-cfrei="${esc(z.wert)}" ${z.frei ? 'checked' : ''}>darf ${esc(a.name)} sehen</label></div>`,
                )
                .join('')
            : '<p class="cp-spur">In diesem Gespräch wurde noch nichts verdeckt.</p>'
        }
        <span class="cp-spur">Bleibt auf dem Gerät.</span>${fertig}</div>`;
    }
    if (Z.tafel === 'profil') {
      const p = Z.profil;
      if (!p?.da)
        return `<div class="cp-tafel" data-tafel="profil"><h5>Profil · meine Angaben</h5><p class="cp-warn" style="margin:0">${esc(OHNE_MASKE)}</p>${fertig}</div>`;
      if (p.zu)
        return `<div class="cp-tafel" data-tafel="profil"><h5>Profil · meine Angaben</h5><p class="cp-warn" style="margin:0">${esc(PROFIL_ZU)}</p><div class="cp-kn"><button class="cp-k" data-c="profil-nochmal">Erneut versuchen</button><button class="cp-pille" data-c="profil-neu">Beiseitelegen und neu eintragen</button>${p.alteKopien ? '<button class="cp-pille" data-c="profil-kopie-weg">Alte Kopie löschen</button>' : ''}</div><span class="cp-meld" role="status">${esc(Z.meld)}</span>${fertig}</div>`;
      const frei = p.frei.filter(
        (f) => !p.zeilen.some((z) => z.anzeige.trim().toLowerCase() === f.trim().toLowerCase()),
      );
      return `<div class="cp-tafel" data-tafel="profil"><h5>Profil · was die Maske immer verdeckt</h5>
        ${p.alteKopien ? `<p style="margin:0">${p.kopie ? 'Deine früheren Angaben lassen sich wieder lesen.' : 'Frühere Angaben liegen beiseite, sie lassen sich nicht lesen.'}</p><div class="cp-kn">${p.kopie ? '<button class="cp-k" data-c="profil-zurueck">Zurückholen</button>' : ''}<button class="cp-pille" data-c="profil-kopie-weg">Alte Kopie löschen</button></div>` : ''}
        ${
          p.zeilen.length
            ? p.zeilen
                .map(
                  (z) =>
                    `<div class="cp-pz" data-profil="${esc(z.id)}"><code class="cp-ph">${esc(z.token)}</code><span>${esc(z.anzeige)}${z.schreibweisen.length ? `<small>${esc(z.schreibweisen.join(' · '))}</small>` : ''}</span><span class="cp-kn"><label><input type="checkbox" data-cfrei="${esc(z.anzeige)}" ${z.frei ? 'checked' : ''}>darf ${esc(a.name)} sehen</label><button class="cp-info" data-c="profil-weg" data-id="${esc(z.id)}" aria-label="Eintrag entfernen">✕</button></span></div>`,
                )
                .join('')
            : '<p class="cp-spur">Noch nichts eingetragen.</p>'
        }
        ${frei.map((f) => `<div class="cp-wz"><code class="cp-ph">frei</code><span>${esc(f)}</span><label><input type="checkbox" data-cfrei="${esc(f)}" checked>darf ${esc(a.name)} sehen</label></div>`).join('')}
        <form class="cp-form" data-cform="profil"><h5>Eintrag dazu</h5>
          <label class="cp-feldname">Wer<select name="art" aria-label="Art des Eintrags">${PROFIL_ARTEN.map(([w, n]) => `<option value="${w}">${n}</option>`).join('')}</select></label>
          <label class="cp-feldname">Name<input type="text" name="anzeige" autocomplete="off" aria-label="Name"></label>
          <label class="cp-feldname">Weitere Angaben, je Zeile eine<textarea name="weitere" aria-label="Weitere Angaben, je Zeile eine" placeholder="Anschrift&#10;Telefon&#10;E-Mail&#10;Geburtsdatum"></textarea></label>
          <div class="cp-kn"><button class="cp-k" type="submit">Eintragen</button></div>
          <span class="cp-meld" id="cp-meld" role="status">${esc(Z.meld)}</span></form>
        <span class="cp-spur">Bleibt auf dem Gerät.</span>${fertig}</div>`;
    }
    if (Z.tafel === 'gesehen') {
      const p = G ? G.gesehen() : [];
      return `<div class="cp-tafel" data-tafel="gesehen"><h5>Was hat ${esc(a.name)} gesehen?</h5>${
        p.length
          ? p
              .slice(0, 5)
              .map(
                (
                  x,
                ) => `<div class="cp-ez"><span>${esc(x.frage.slice(0, 80))}<small>${x.modus === 'maske' ? 'durch die Maske' : 'offen'} · ${esc(K.euro(x.eur))}${x.bilder ? ` · ${x.bilder} ${x.bilder === 1 ? 'Bild' : 'Bilder'} unverdeckt` : ''}${x.geaendert.length ? ` · ${esc(x.geaendert.join(', '))}` : ''}</small></span></div>
        <div class="cp-gesehen">${x.schritte
          .filter((sn) => sn.hinaus)
          .map((sn) => gesehenHtml(sn.hinaus))
          .join('\n\n')}</div>`,
              )
              .join('')
          : '<p class="cp-spur">Seit dem Öffnen des Dokuments ist noch nichts hinausgegangen.</p>'
      }${fertig}</div>`;
    }
    return '';
  }
  function kopieHtml() {
    const kp = Z.kopie || {};
    return `<div class="cp-tafel cp-kopie" data-tafel="kopie">
      ${
        kp.text
          ? `<h5>Das geht in die Zwischenablage</h5><div class="cp-gesehen" id="cp-kopie-text">${ph(kp.text)}</div>
        <div class="cp-kn"><button class="cp-k" data-c="kopie-oeffnen" data-url="https://claude.ai/new">Claude</button><button class="cp-k hell" data-c="kopie-oeffnen" data-url="https://chatgpt.com/">ChatGPT</button><button class="cp-k hell" data-c="kopie-oeffnen" data-url="https://gemini.google.com/app">Gemini</button><button class="cp-k hell" data-c="kopie-nur">Nur kopieren</button></div>
        <h5>Antwort der KI einfügen</h5><textarea id="cp-kopie-antwort" aria-label="Antwort der KI"></textarea>
        <div class="cp-kn"><button class="cp-k" data-c="kopie-zurueck">Echte Angaben einsetzen</button><button class="cp-k hell" data-c="kopie-neu">Neuer Auftrag</button></div>
        ${kp.klar ? `<div class="cp-antw" id="cp-kopie-klar">${esc(kp.klar)}</div>${(kp.hinweise || []).map((x) => `<div class="cp-spur rot">${esc(x)}</div>`).join('')}<div class="cp-kn"><button class="cp-k hell" data-c="kopie-klar">Kopieren</button></div>` : ''}`
          : '<p class="cp-leer">Auftrag unten schreiben oder sprechen und abschicken. Er wird vorbereitet und kopiert – für jede KI, auch ohne Schlüssel. Was markiert ist, geht mit.</p>'
      }
      <span class="cp-meld${kp.gut ? ' gut' : ''}" role="status">${esc(kp.meld || '')}</span></div>`;
  }
  function bilderHtml() {
    if (!Z.bilder.length) return '';
    return `<div class="cp-bilder" id="cp-bilder">${Z.bilder
      .map(
        (b, i) =>
          `<span class="cp-bild"><img src="${b.vorschau}" alt="Bild ${i + 1}"><button data-c="bild-weg" data-i="${i}" aria-label="Bild ${i + 1} entfernen">✕</button></span>`,
      )
      .join('')}<span class="cp-bildhinweis">Bilder gehen unverdeckt hinaus.</span></div>`;
  }
  function zeichnen() {
    const fo = $('cp');
    if (!fo) return;
    const kl = Z.groesse === 'klein',
      modus = K.modus.lesen(),
      e = K.einst.lesen(),
      a = anbieter(),
      programm = K.programm(),
      name = K.dokumentName() || 'Dokument ohne Namen';
    fo.className = `cp ${Z.groesse}`;
    fo.dataset.groesse = Z.groesse;
    $('cp-kopf')!.innerHTML =
      `<b>✦ Mit KI arbeiten</b><span class="cp-ort" id="cp-ort">${esc(name)}</span><span class="cp-r">
      <button class="cp-kb" data-c="g-klein" aria-label="Klein" aria-pressed="${kl}">${I.min}</button><button class="cp-kb" data-c="g-normal" aria-label="Normal" aria-pressed="${Z.groesse === 'normal'}">${I.norm}</button>
      <button class="cp-kb" data-c="g-voll" aria-label="Vollbild" aria-pressed="${Z.groesse === 'voll'}">${I.voll}</button><button class="cp-kb" data-c="zu" aria-label="Schließen">${I.zu}</button></span>`;
    let h = '';
    if (kl)
      h = `<button class="cp-stand" data-c="g-normal" id="cp-stand">${Z.rechnet ? '<span class="cp-dreh kl"><i></i><i></i><i></i></span>' : ''}<span id="cp-stand-text">${esc(Z.rechnet ? rechnetText() : letzteAntwort() || 'Bereit.')}</span>›</button>`;
    else {
      const rad = (klasse: string) =>
        `<button class="cp-kb ${klasse}" data-c="t-einst" aria-label="Einstellungen" aria-pressed="${Z.tafel === 'einst'}">${I.rad}</button>`;
      h = `<div class="cp-reihe"><div class="cp-zwei"><button data-c="w-kopie" aria-pressed="${Z.weg === 'kopie'}">Kopieren<span class="nur-breit"> und einfügen</span></button><button data-c="w-direkt" aria-pressed="${Z.weg === 'direkt'}">✦ Direkt mit ${esc(a.name)}</button></div>
        ${rad('')}${Z.weg === 'direkt' && Z.n.length ? `<button class="cp-kb" data-c="neu" aria-label="Neues Gespräch">${I.neu}</button>` : ''}</div>
        <div class="cp-reihe"><div class="cp-zwei maske" id="cp-modus"><button data-c="m-maske" data-m="maske" aria-pressed="${modus === 'maske'}"><span class="nur-breit">durch die </span>Maske</button><button data-c="m-offen" data-m="offen" aria-pressed="${modus === 'offen'}">offen</button></div>
        <button class="cp-pille" data-c="t-profil" aria-pressed="${Z.tafel === 'profil'}">Profil</button><button class="cp-pille" data-c="t-wer" aria-pressed="${Z.tafel === 'wer'}">Wer ist wer?</button>
        ${
          Z.weg === 'direkt'
            ? `<button class="cp-kb" data-c="t-gesehen" aria-label="Was hat ${esc(a.name)} gesehen?" aria-pressed="${Z.tafel === 'gesehen'}">${I.auge}</button>${modellWahl('nur-breit')}`
            : ''
        }</div>`;
      if (!Z.maskeDa) h += `<div class="cp-warn" id="cp-ohne-maske" role="status">${esc(OHNE_MASKE)}</div>`;
      if (Z.tafel) h += tafelHtml();
      else if (Z.weg === 'kopie') h += kopieHtml();
      else {
        h += `<div class="cp-gespraech" id="cp-gespraech" aria-live="polite">${gespraechHtml()}</div>`;
        h += `<div class="cp-wege">${(programm ? WEGE[programm] : []).map((w) => `<button data-c="weg" data-text="${esc(w)}">${esc(w)}</button>`).join('')}</div>`;
        if (!Z.ohneOffen)
          h += `<div class="cp-offen" id="cp-offen"><span>Offen: <b>${esc(name)}</b></span><button class="cp-info" data-c="offen-x" aria-label="Dieses Dokument nicht mitgeben">✕</button></div>`;
        h += bilderHtml();
      }
    }
    void e;
    $('cp-mitte')!.innerHTML = h;
    const hin = $('cp-hinweis');
    if (hin) {
      hin.textContent = Z.hinweis;
      hin.hidden = !Z.hinweis;
    }
    const sk = $('cp-senden');
    if (sk) {
      sk.className = `cp-s${Z.rechnet ? ' halt' : ''}`;
      sk.innerHTML = Z.rechnet ? I.halt : I.send;
      sk.setAttribute('aria-label', Z.rechnet ? 'Anhalten' : 'Senden');
    }
    const bk = $('cp-bild-knopf');
    if (bk) bk.hidden = kl || Z.weg !== 'direkt' || Boolean(Z.tafel);
    const fuss = $('cp-fuss')!;
    fuss.hidden = kl || Z.weg !== 'direkt';
    if (!kl) {
      const t = K.tag();
      const lz = [...Z.n].reverse().find((m) => m.art === 'antwort' && m.eurText) as
        Extract<Nachricht, { art: 'antwort' }> | undefined;
      fuss.innerHTML = `<span>Dieser Auftrag: ${esc(lz?.eurText || K.euro(0))}</span><span>heute: ${esc(K.euro(t.eur))}</span><span>Grenze: ${esc(K.euroGrenze(K.einst.lesen().grenzen.jeAuftragEur))}</span>`;
    }
    const g = $('cp-gespraech');
    if (g) g.scrollTop = g.scrollHeight;
    lage();
  }
  /** Platz: klein und normal lassen sich verschieben; mindestens 72 px bleiben im Bild. Breit (ab 900 px) gilt auch das gezogene Maß. */
  function lage() {
    const fo = $('cp');
    if (!fo) return;
    if (Z.groesse === 'voll') {
      fo.style.transform = '';
      fo.style.width = '';
      fo.style.height = '';
      return;
    }
    const breit = win.matchMedia('(min-width:900px)').matches;
    fo.style.width = breit && Z.w ? `${Z.w}px` : '';
    fo.style.height = breit && Z.h && Z.groesse === 'normal' ? `${Z.h}px` : '';
    fo.style.transform = 'translate(0,0)';
    const r = fo.getBoundingClientRect();
    const x = Math.min(Math.max(Z.x, 72 - r.right), win.innerWidth - 72 - r.left),
      y = Math.min(Math.max(Z.y, -r.top), win.innerHeight - 56 - r.top);
    fo.style.transform = `translate(${x}px,${y}px)`;
  }
  function bauen() {
    if ($('cp')) return;
    if (!doc.getElementById('cp-stil')) {
      const st = doc.createElement('style');
      st.id = 'cp-stil';
      st.textContent = COPILOT_STIL;
      doc.head.appendChild(st);
    }
    const fo = doc.createElement('section');
    fo.id = 'cp';
    fo.className = 'cp';
    fo.setAttribute('role', 'dialog');
    fo.setAttribute('aria-label', 'Mit KI arbeiten');
    fo.innerHTML = `<div class="cp-kopf" id="cp-kopf"></div><div id="cp-mitte" style="display:contents"></div>
      <div class="cp-hinweis" id="cp-hinweis" role="status" hidden></div>
      <div class="cp-eing"><button class="cp-b" id="cp-bild-knopf" data-c="bild" aria-label="Bild dazu">${I.klammer}</button><input type="file" id="cp-bild-datei" accept="${BILD_ARTEN.join(',')}" multiple hidden>
        <textarea id="cp-feld" rows="1" aria-label="Frage oder Auftrag" placeholder="Frag oder sag, was zu tun ist …"></textarea><button class="cp-m" id="cp-mikro" data-c="mikro" aria-label="Sprechen">${I.mik}</button><button class="cp-s" id="cp-senden" data-c="senden" aria-label="Senden">${I.send}</button></div>
      <div class="cp-fuss" id="cp-fuss"></div>`;
    doc.body.appendChild(fo);
    fo.addEventListener('click', (ev) => void klick(ev));
    fo.addEventListener('change', (ev) => void wechsel(ev));
    fo.addEventListener('submit', (ev) => void absenden(ev));
    fo.addEventListener('mouseover', (ev) => {
      // Am Rechner zeigt schon das Darüberfahren, was hinter einem Platzhalter steht (nur auf dem Gerät).
      const m = (ev.target as HTMLElement).closest<HTMLElement>('mark[data-token]');
      if (m && !m.title) {
        const w = G?.hinter(m.dataset.token || '') || K.kopie.hinter(m.dataset.token || '');
        if (w) m.title = w;
      }
    });
    $<HTMLTextAreaElement>('cp-feld')!.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && win.matchMedia('(pointer:fine)').matches) {
        ev.preventDefault();
        void senden();
      }
    });
    // Bilder: Büroklammer, Einfügen und Hineinziehen (F6).
    $<HTMLInputElement>('cp-bild-datei')!.addEventListener('change', (ev) => {
      const el = ev.target as HTMLInputElement;
      void bilderDazu([...(el.files || [])]);
      el.value = '';
    });
    fo.addEventListener('paste', (ev) => {
      const dateien = [...(ev.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
      if (dateien.length) {
        ev.preventDefault();
        void bilderDazu(dateien);
      }
    });
    fo.addEventListener('dragover', (ev) => {
      if ([...(ev.dataTransfer?.types || [])].includes('Files')) {
        ev.preventDefault();
        fo.classList.add('zieh');
      }
    });
    fo.addEventListener('dragleave', () => fo.classList.remove('zieh'));
    fo.addEventListener('drop', (ev) => {
      fo.classList.remove('zieh');
      const dateien = [...(ev.dataTransfer?.files || [])];
      if (dateien.length) {
        ev.preventDefault();
        void bilderDazu(dateien);
      }
    });
    // Verschieben am Kopf; Doppeltipp setzt den Platz zurück.
    const kopf = $('cp-kopf')!;
    let zug: null | { sx: number; sy: number; x: number; y: number } = null,
      zuletzt = 0;
    kopf.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement).closest('button') || Z.groesse === 'voll') return;
      zug = { sx: ev.clientX, sy: ev.clientY, x: Z.x, y: Z.y };
      try {
        kopf.setPointerCapture(ev.pointerId);
      } catch {
        /* ohne Fang */
      }
    });
    kopf.addEventListener('pointermove', (ev) => {
      if (!zug) return;
      Z.x = zug.x + ev.clientX - zug.sx;
      Z.y = zug.y + ev.clientY - zug.sy;
      lage();
    });
    const los = (ev: PointerEvent) => {
      if (!zug) return;
      const weit = Math.hypot(ev.clientX - zug.sx, ev.clientY - zug.sy) > 6;
      zug = null;
      if (!weit) {
        if (Date.now() - zuletzt < 350) {
          Z.x = 0;
          Z.y = 0;
          lage();
        }
        zuletzt = Date.now();
      }
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(fo.style.transform);
      if (m) {
        Z.x = Number(m[1]);
        Z.y = Number(m[2]);
      }
      merken();
    };
    kopf.addEventListener('pointerup', los);
    kopf.addEventListener('pointercancel', los);
    // Gezogenes Maß (breite Fenster): gemerkt; kleiner als 230 px hoch = „klein“.
    if (win.ResizeObserver)
      new win.ResizeObserver(() => {
        const r = fo.getBoundingClientRect();
        if (!Z.auf || Z.groesse !== 'normal' || !win.matchMedia('(min-width:900px)').matches || r.height <= 0) return;
        if (r.height < 230) {
          Z.h = 0;
          groesse('klein');
          return;
        }
        if (Math.abs(r.width - (Z.w || 440)) > 2 || Math.abs(r.height - (Z.h || 610)) > 2) {
          Z.w = Math.round(r.width);
          Z.h = Math.round(r.height);
          merken();
        }
      }).observe(fo);
    win.addEventListener('resize', lage);
  }
  function groesse(g: Groesse) {
    Z.groesse = g;
    merken();
    zeichnen();
  }

  // ── Öffnen, Schließen ──
  async function auf() {
    bauen();
    Z.auf = true;
    $('cp')!.hidden = false;
    if (!G) G = K.gespraech();
    zeichnen();
    [Z.schluessel, Z.maskeDa] = await Promise.all([K.schluessel.stand(), K.maskeDa()]);
    if (Z.weg === 'direkt' && !bereit() && !Z.tafel) Z.tafel = 'schluessel';
    zeichnen();
  }
  function zu() {
    Z.auf = false;
    const fo = $('cp');
    if (fo) fo.hidden = true;
    mikroAus();
    o.beiZu?.();
  }

  // ── Bilder ──
  async function bilderDazu(dateien: Blob[]) {
    for (const d of dateien) {
      if (Z.bilder.length >= MAX_BILDER) {
        melden(`Höchstens ${MAX_BILDER} Bilder je Frage.`);
        break;
      }
      try {
        Z.bilder.push(await bildVorbereiten(d));
      } catch (err) {
        melden(err instanceof Error ? err.message : 'Das Bild ließ sich nicht vorbereiten.');
      }
    }
    if (Z.groesse === 'klein') Z.groesse = 'normal';
    zeichnen();
  }

  // ── Senden ──
  const fragePerson = (text: string, ja: string) =>
    new Promise<boolean>((ok) => {
      const m: Nachricht = { art: 'rueckfrage', text, ja, offen: true, antwort: false, ok };
      Z.n.push(m);
      // Braucht es eine Antwort der Person, klappt ein kleines Fenster von selbst auf.
      if (Z.groesse === 'klein') Z.groesse = 'normal';
      Z.tafel = null;
      zeichnen();
      Z.halt?.signal.addEventListener('abort', () => {
        if (m.offen) {
          m.offen = false;
          ok(false);
        }
      });
    });
  async function senden() {
    if (Z.rechnet) {
      Z.halt?.abort();
      return;
    }
    const feld = $<HTMLTextAreaElement>('cp-feld')!,
      text = feld.value.trim();
    if (!text) {
      feld.focus();
      return;
    }
    if (!G) G = K.gespraech();
    mikroAus();
    if (Z.weg === 'kopie') {
      const r = await K.kopie.auftrag(text, K.modus.lesen() === 'maske', !Z.ohneOffen, (frage) => win.confirm(frage));
      Z.tafel = null;
      if (!r.ok) Z.kopie = { meld: r.grund };
      else {
        Z.kopie = { text: r.text, meld: '' };
        feld.value = '';
      }
      if (Z.groesse === 'klein') Z.groesse = 'normal';
      zeichnen();
      return;
    }
    Z.schluessel = await K.schluessel.stand();
    if (!bereit()) {
      Z.tafel = 'schluessel';
      Z.meld = '';
      if (Z.groesse === 'klein') Z.groesse = 'normal';
      zeichnen();
      return;
    }
    const bilder = Z.bilder.map(({ typ, daten }) => ({ typ, daten }));
    feld.value = '';
    Z.bilder = [];
    Z.tafel = null;
    Z.n.push({ art: 'frage', text, bilder: bilder.length });
    Z.halt = new AbortController();
    Z.rechnet = { seit: Date.now(), schritt: 'frage' };
    zeichnen();
    win.clearInterval(uhr);
    uhr = win.setInterval(() => {
      const t = rechnetText(),
        a = $('cp-rechnet-text'),
        b = $('cp-stand-text');
      if (a) a.textContent = t;
      if (b && Z.rechnet) b.textContent = t;
    }, 1000);
    const a = anbieter();
    const r = await G.fragen(text, {
      signal: Z.halt.signal,
      ohneDokument: Z.ohneOffen,
      ...(bilder.length ? { bilder } : {}),
      freigabe: (titel) =>
        fragePerson(
          `„${titel}“ sieht nach Gesundheit aus. Darf ${a.name} dieses Dokument für diesen Auftrag lesen?`,
          'Ja, lesen',
        ),
      sprache: (frage) => fragePerson(frage, 'Trotzdem senden'),
      weiter: (grund, eur) =>
        fragePerson(
          `Die Grenze je ${grund === 'tag' ? 'Tag' : 'Auftrag'} ist erreicht (bisher ${K.euro(eur)}). Weitermachen?`,
          'Weitermachen',
        ),
      aufSchritt: (x) => {
        if (Z.rechnet) Z.rechnet.schritt = x.werkzeug;
      },
    });
    win.clearInterval(uhr);
    Z.rechnet = null;
    Z.halt = null;
    Z.n.push({
      art: 'antwort',
      text: r.antwort,
      meldung: r.ende === 'fertig' ? r.meldung || '' : r.meldung || 'Der Auftrag wurde nicht fertig.',
      hinweise: r.hinweise,
      gelesen: r.gelesen,
      gesperrt: r.gesperrt,
      karten: r.karten.map((k) => k.nr),
      eurText: r.eurText,
    });
    // Braucht es einen Tipp (Karten), klappt ein kleines Fenster auf.
    if (Z.groesse === 'klein' && r.karten.length) Z.groesse = 'normal';
    zeichnen();
  }
  async function bestaetigen(nr: string) {
    const r = await G!.bestaetigen(nr);
    if (!r.ok) Z.n.push({ art: 'antwort', text: '', meldung: `Das ging nicht: ${r.grund}` });
    zeichnen();
  }

  // ── Mikrofon: dasselbe Diktat wie in der Kopfleiste des Editors (Google oder auf dem Gerät) ──
  function mikroAus() {
    diktat?.stopp();
    diktat = null;
    Z.mikro = false;
    $('cp-mikro')?.classList.remove('an');
  }
  function mikro() {
    if (Z.mikro) return mikroAus();
    if (!diktatMoeglich(win))
      return melden(
        'Auf diesem Gerät gibt es hier kein Mikrofon. Unter „Spracherkennung“ lässt sich „Auf dem Gerät“ wählen.',
      );
    const feld = $<HTMLTextAreaElement>('cp-feld')!;
    let stand = feld.value ? feld.value.replace(/\s*$/, ' ') : '';
    Z.mikro = true;
    $('cp-mikro')?.classList.add('an');
    try {
      diktat = diktatStarten(
        diktatSprache(),
        {
          beiText: (t) => {
            stand = `${stand}${t} `.replace(/\s+$/, ' ');
            feld.value = stand;
          },
          beiPhase: () => {},
          beiWechsel: () => melden('Android antwortet nicht. Jetzt hört Google zu.'),
          beiEnde: (fehler) => {
            diktat = null;
            Z.mikro = false;
            $('cp-mikro')?.classList.remove('an');
            if (fehler)
              melden(
                fehler === 'no-speech'
                  ? 'Nichts gehört.'
                  : 'Die Spracheingabe ging nicht. Bitte noch einmal versuchen oder tippen.',
              );
          },
        },
        win,
      );
    } catch {
      mikroAus();
      melden('Die Spracheingabe ging nicht.');
    }
  }

  // ── Klicks, Wahlen, Formulare ──
  const kopieren = async (t: string) => {
    try {
      await win.navigator.clipboard.writeText(t);
      return true;
    } catch {
      const a = doc.createElement('textarea');
      a.value = t;
      a.style.cssText = 'position:fixed;opacity:0';
      doc.body.appendChild(a);
      a.select();
      let ok = false;
      try {
        ok = doc.execCommand('copy');
      } catch {
        ok = false;
      }
      a.remove();
      return ok;
    }
  };
  async function klick(ev: Event) {
    const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-c]');
    if (!b) return;
    const c = b.dataset.c!,
      nr = b.dataset.nr || '';
    if (c === 'zu') return zu();
    if (c.startsWith('g-')) return groesse(c.slice(2) as Groesse);
    if (c === 'senden') return senden();
    if (c === 'mikro') return mikro();
    if (c === 'bild') return $<HTMLInputElement>('cp-bild-datei')!.click();
    if (c === 'bild-weg') {
      Z.bilder.splice(Number(b.dataset.i), 1);
      return zeichnen();
    }
    if (c === 'weg') {
      const f = $<HTMLTextAreaElement>('cp-feld')!,
        t = b.dataset.text || '';
      if (/…/.test(t)) {
        f.value = t.replace(/\s*…\s*\??$/, ' ').replace(/…/g, '');
        f.focus();
      } else {
        f.value = t;
        void senden();
      }
      return;
    }
    if (c === 'w-kopie' || c === 'w-direkt') {
      Z.weg = c.slice(2) as Weg;
      Z.tafel = Z.weg === 'direkt' && !bereit() ? 'schluessel' : null;
      merken();
      return zeichnen();
    }
    if (c === 'm-maske' || c === 'm-offen') {
      K.modus.schreiben(c.slice(2) as 'maske' | 'offen');
      return zeichnen();
    }
    if (c === 'neu') {
      G = K.gespraech();
      Z.n = [];
      return zeichnen();
    }
    if (c.startsWith('t-')) {
      const t = c.slice(2) as Exclude<Tafel, null>;
      Z.tafel = Z.tafel === t ? null : t;
      Z.meld = '';
      if (Z.tafel === 'einst') Z.schluessel = await K.schluessel.stand();
      if (Z.tafel === 'profil') Z.profil = await K.profil.lesen();
      return zeichnen();
    }
    if (c === 'tafel-zu') {
      Z.tafel = null;
      return zeichnen();
    }
    if (c === 'schluessel-neu') {
      Z.tafel = 'schluessel';
      Z.meld = '';
      return zeichnen();
    }
    if (c === 'schluessel-weg') {
      K.schluessel.loeschen();
      Z.schluessel = await K.schluessel.stand();
      return zeichnen();
    }
    if (c === 'profil-nochmal') {
      Z.profil = await K.profil.lesen();
      Z.meld = Z.profil.zu ? 'Noch nicht lesbar.' : '';
      return zeichnen();
    }
    if (c === 'profil-kopie-weg') {
      if (
        !win.confirm('Die beiseitegelegten Angaben endgültig löschen? Sie lassen sich danach nicht mehr zurückholen.')
      )
        return;
      Z.meld = K.profil.kopienLoeschen() ? '' : 'Das ging nicht. Es wurde nichts gelöscht.';
      Z.profil = await K.profil.lesen();
      return zeichnen();
    }
    if (c === 'profil-zurueck') {
      const r = await K.profil.zurueckholen();
      Z.meld = r.ok ? '' : r.grund;
      Z.profil = await K.profil.lesen();
      return zeichnen();
    }
    if (c === 'profil-neu') {
      if (
        !win.confirm(
          'Mit leeren Angaben neu anfangen? Die alten bleiben auf diesem Gerät liegen. Lassen sie sich später wieder lesen, kannst du sie hier zurückholen.',
        )
      )
        return;
      Z.meld = K.profil.neuAnfangen() ? '' : 'Das ging nicht. Es wurde nichts geändert.';
      Z.profil = await K.profil.lesen();
      return zeichnen();
    }
    if (c === 'profil-weg') {
      await K.profil.entfernen(b.dataset.id || '');
      Z.profil = await K.profil.lesen();
      return zeichnen();
    }
    if (c === 'rf-ja' || c === 'rf-nein') {
      const m = [...Z.n].reverse().find((x) => x.art === 'rueckfrage' && x.offen) as
        Extract<Nachricht, { art: 'rueckfrage' }> | undefined;
      if (m) {
        m.offen = false;
        m.antwort = c === 'rf-ja';
        m.ok(m.antwort);
      }
      return zeichnen();
    }
    if (c === 'ja') {
      (b as HTMLButtonElement).disabled = true;
      return bestaetigen(nr);
    }
    if (c === 'nein') {
      G?.verwerfen(nr);
      return zeichnen();
    }
    if (c === 'hinter') {
      const w = G?.hinter(b.dataset.token || '') || K.kopie.hinter(b.dataset.token || '');
      if (w) {
        const an = b.dataset.auf === '1';
        b.dataset.auf = an ? '' : '1';
        b.textContent = an ? b.dataset.token! : `${b.dataset.token} = ${w}`;
      }
      return;
    }
    if (c === 'offen-x') {
      Z.ohneOffen = true;
      return zeichnen();
    }
    if (c === 'kopie-oeffnen' || c === 'kopie-nur') {
      const ok = await kopieren(Z.kopie?.text || '');
      Z.kopie = {
        ...Z.kopie,
        meld: ok ? 'Kopiert.' : 'Kopieren ging nicht – den Text oben markieren und kopieren.',
        gut: ok,
      };
      zeichnen();
      if (ok && c === 'kopie-oeffnen') win.open(b.dataset.url, '_blank', 'noopener');
      return;
    }
    if (c === 'kopie-zurueck') {
      const t = $<HTMLTextAreaElement>('cp-kopie-antwort')!.value.trim();
      if (!t) return;
      const r = await K.kopie.zurueck(t);
      Z.kopie = { ...Z.kopie, klar: r.text, hinweise: r.hinweise, meld: '' };
      return zeichnen();
    }
    if (c === 'kopie-klar') {
      const ok = await kopieren(Z.kopie?.klar || '');
      Z.kopie = { ...Z.kopie, meld: ok ? 'Kopiert.' : 'Kopieren ging nicht.', gut: ok };
      return zeichnen();
    }
    if (c === 'kopie-neu') {
      Z.kopie = null;
      return zeichnen();
    }
  }
  async function wechsel(ev: Event) {
    const e = ev.target as HTMLInputElement;
    if (e.dataset.cwahl === 'modell') {
      const vorher = K.einst.lesen().modell;
      K.einst.schreiben({ modell: e.value });
      // Ein anderes Modell liest die bisherigen Überlegungen nicht weiter: das Gespräch beginnt neu.
      if (vorher !== e.value && Z.n.length) {
        G = K.gespraech();
        Z.n = [];
      }
      return zeichnen();
    }
    if (e.dataset.cwahl === 'anbieter') {
      K.einst.schreiben({ anbieter: e.value, modell: '' });
      G = K.gespraech();
      Z.n = [];
      Z.schluessel = await K.schluessel.stand();
      return zeichnen();
    }
    if (e.dataset.cwahl === 'werkzeug') {
      K.werkzeuge.setzen(e.value, e.checked);
      Z.wzAuf = true;
      return zeichnen();
    }
    if (e.dataset.cwahl === 'knopf') {
      K.einst.schreiben({ knopfAus: !e.checked });
      return;
    }
    if (e.dataset.cgrenze) {
      const g = { ...K.einst.lesen().grenzen, [e.dataset.cgrenze]: Number(e.value) };
      K.einst.schreiben({ grenzen: g });
      return;
    }
    if (e.dataset.cfrei !== undefined) {
      K.frei.setzen(e.dataset.cfrei, e.checked);
      if (Z.profil) Z.profil.frei = K.frei.lesen();
    }
  }
  async function absenden(ev: Event) {
    const f = (ev.target as HTMLElement).closest<HTMLFormElement>('[data-cform]');
    if (!f) return;
    ev.preventDefault();
    const meld = (t: string) => {
      Z.meld = t;
      const m = $('cp-meld');
      if (m) m.textContent = t;
    };
    if (f.dataset.cform === 'profil') {
      const feld = (n: string) => (f.elements.namedItem(n) as HTMLInputElement).value;
      const r = await K.profil.anlegen(feld('art') as ProfilArt, feld('anzeige'), feld('weitere').split(/\n/));
      if (!r.ok) return meld(r.grund);
      Z.meld = '';
      Z.profil = await K.profil.lesen();
      return zeichnen();
    }
    const a = anbieter();
    const eu = f.elements.namedItem('eu') as HTMLInputElement | null,
      eingabe = f.elements.namedItem('schluessel') as HTMLInputElement;
    if (!a.eu && !eu?.checked) return meld('Bitte erst den Haken setzen.');
    const roh = eingabe.value;
    if (!roh.trim() && Z.schluessel?.da) {
      K.einst.schreiben({ euOk: true });
      Z.tafel = null;
      return zeichnen();
    }
    const r = await K.schluessel.speichern(roh);
    if (!r.ok) return meld(r.grund);
    eingabe.value = '';
    K.einst.schreiben({ euOk: true });
    Z.schluessel = await K.schluessel.stand();
    Z.tafel = null;
    Z.meld = '';
    zeichnen();
  }

  return {
    auf,
    zu,
    get zustand() {
      return { auf: Z.auf, groesse: Z.groesse, weg: Z.weg, tafel: Z.tafel, rechnet: Boolean(Z.rechnet) };
    },
  };
}
export type Fenster = ReturnType<typeof fenster>;
