// Küchen-Kern · Gemeinsame Ablage der Sprachmodelle für alle Pro-Apps (Bauregel Sage docs/BAUREGEL_WHISPER_ABLAGE.md, Klaus 30.11.2026).
// Ein Ordner, den der Mensch einmal je App wählt (Android: Ordnerwahl des Systems, z. B. SD-Karte). Darin, in allen Apps WORTGLEICH:
//   Whisper-Sprachmodelle/  LIESMICH.txt, Klein (whisper-base)/, Mittel (whisper-small)/, Groß (whisper-large-v3-turbo)/
//   Bedeutungsmodelle/      LIESMICH.txt, Xenova/multilingual-e5-small/   (Sinn-Suche, Modul 03)
// Inhalt je Unterordner = die Dateien genau so, wie sie unter …/resolve/<revision>/ bei Hugging Face liegen.
//
// Regeln (Brief 2026-12-01):
//  · Jede App sieht VOR dem Laden nach: liegt das Paket mit passender Prüfsumme da, übernimmt sie es ohne Download.
//  · Geladen wird in `.laedt-<App>` daneben, erst nach der Prüfsumme umbenannt. Liegt das Paket beim Umbenennen schon da (eine andere
//    App war schneller), gewinnt das vorhandene, der eigene Download wird verworfen.
//  · Eine Stufe, die schon im Speicher der App liegt, ZIEHT UM (kopieren, Prüfsumme, erst dann im App-Speicher löschen), statt neu zu laden.
//  · Eine fremd abgelegte Datei wird nur nach Prüfsumme benutzt; stimmt sie nicht, wird das Paket gelöscht und das gesagt.
//
// Die Dateiarbeit macht `nativ` (Android: Plugin „ModellAblage“, siehe paket/android/nachbessern.mjs). Hier steht nur, WAS geschieht;
// in Node prüfbar mit einem gestellten `nativ` (tests/getraenke/modellablage.test.mjs).
//   nativ = { basis, info(pfad)→{da,groesse}, pruefsumme(pfad)→hex, liesText(pfad)→string|null, schreibeText(pfad,text),
//             loeschen(pfad), umbenennen(pfad,name)→{ok,vorhanden}, schreiber(pfad)→{schreibe(Uint8Array), zu()} }
import { STUFEN, STUFEN_FOLGE } from './spracherkennung.mjs';

export const WHISPER_ORDNER = 'Whisper-Sprachmodelle';
export const BEDEUTUNG_ORDNER = 'Bedeutungsmodelle';
export const STUFEN_ORDNER = { klein: 'Klein (whisper-base)', mittel: 'Mittel (whisper-small)', gross: 'Groß (whisper-large-v3-turbo)' };
/** Die kleinen Dateien, die transformers.js 4.3.2 für eine Whisper-Stufe WIRKLICH holt (gemessen 30.11.2026 im Zwischenspeicher nach dem
 *  Laden). ⚠ Vorher standen hier alle 10 kleinen Dateien der Stufe; im Speicher der App liegen aber nur diese 5 – der Umzug fand die Stufe
 *  „unvollständig“ und zog am Tab S6 still nichts um (Klaus 30.11., 23:04). */
export const WHISPER_KLEIN = ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json'];
/** Das Bedeutungsmodell der Sinn-Suche (Modul 03 lädt `Xenova/multilingual-e5-small`, quantisiert). Fester Stand und SHA-256 aus der
 *  Dateiliste von Hugging Face (01.12.2026). Modul 03 lädt ohne Ablage von „main“; aus der Ablage nur diesen Stand. */
export const BEDEUTUNG = { modell: 'Xenova/multilingual-e5-small', revision: '761b726dd34fb83930e26aab4e9ac3899aa1fa78',
  dateien: { 'onnx/model_quantized.onnx': ['f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193', 118308185] },
  klein: ['config.json', 'tokenizer.json', 'tokenizer_config.json'] };

/** Ein Paket = was zusammen in einem Unterordner liegt. */
export function paket(art) {
  if (art === 'bedeutung') return { art, ordner: BEDEUTUNG_ORDNER, unter: BEDEUTUNG.modell, name: 'multilingual-e5-small', modell: BEDEUTUNG.modell, revision: BEDEUTUNG.revision, gross: BEDEUTUNG.dateien, klein: BEDEUTUNG.klein };
  const S = STUFEN[art]; if (!S) throw new Error('Unbekanntes Modell: ' + art);
  return { art, ordner: WHISPER_ORDNER, unter: STUFEN_ORDNER[art], name: STUFEN_ORDNER[art], modell: S.modell, revision: S.revision, gross: S.dateien, klein: WHISPER_KLEIN };
}
export const alleDateien = (p) => [...p.klein, ...Object.keys(p.gross)];
export const paketGroesse = (p) => Object.values(p.gross).reduce((s, [, n]) => s + n, 0);
/** Adresse bei Hugging Face (fester Stand in der Adresse, wie im Kern-Lader). */
export const hfUrl = (p, datei, host = 'https://huggingface.co/') => `${host}${p.modell}/resolve/${p.revision}/${datei}`;
const pfad = (...t) => t.filter(Boolean).join('/');
const ziel = (p) => pfad(p.ordner, p.unter);
const eltern = (unter) => unter.includes('/') ? unter.slice(0, unter.lastIndexOf('/')) : '';
const blatt = (unter) => unter.slice(unter.lastIndexOf('/') + 1);
const kurz = (app) => String(app).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'App';

/* ---------- LIESMICH.txt ---------- */
const MB = (n) => Math.round(n / 1e6);
/** Der Text der Notiz – in allen Apps wortgleich. stand: { apps: [Name], geladen: { Unterordner: App } } */
export function liesmichText(ordner, stand = {}) {
  const apps = [...new Set(stand.apps || [])], geladen = stand.geladen || {};
  const pakete = ordner === BEDEUTUNG_ORDNER ? [paket('bedeutung')] : STUFEN_FOLGE.map(paket);
  const was = ordner === BEDEUTUNG_ORDNER
    ? 'Hier liegt das Bedeutungsmodell für die Sinn-Suche auf dem Gerät (Suche nach Bedeutung statt nach Wörtern).'
    : 'Hier liegen Sprachmodelle (Whisper) für die Spracherkennung auf dem Gerät: Sie schreiben, was du ins Mikrofon sprichst, ohne Netz.';
  return [
    `${ordner}`,
    '',
    was,
    'Der Ordner gehört keiner einzelnen App. Jede App, die ihn benutzt, trägt sich unten ein und lädt ein Modell nur, wenn es hier noch fehlt.',
    '',
    'Benutzt von:',
    ...(apps.length ? apps.map((a) => `  - ${a}`) : ['  (noch keine App)']),
    '',
    'Inhalt:',
    ...pakete.map((p) => `  ${p.name} · ${MB(paketGroesse(p))} MB · ${geladen[p.name] ? 'geladen von ' + geladen[p.name] : 'nicht geladen'}`),
    '',
    'Löschen: Der Ordner bleibt beim Deinstallieren einer App erhalten, damit die anderen Apps das Modell behalten.',
    'Ist keine dieser Apps mehr installiert, kannst du ihn gefahrlos löschen. Die Apps erkennen dann wieder mit Google oder laden neu.',
    '',
  ].join('\n');
}
/** Liest Apps und „geladen von“ aus der Notiz (auch aus einer, die eine andere App geschrieben hat). */
export function liesmichLesen(t) {
  const apps = [], geladen = {}; let teil = '';
  for (const z of String(t || '').split(/\r?\n/)) {
    if (/^Benutzt von:/.test(z)) { teil = 'apps'; continue; }
    if (/^Inhalt:/.test(z)) { teil = 'inhalt'; continue; }
    if (!z.trim()) { teil = ''; continue; }
    const a = teil === 'apps' && z.match(/^\s+-\s+(.+?)\s*$/); if (a) apps.push(a[1]);
    const g = teil === 'inhalt' && z.match(/^\s+(.+?) · \d+ MB · geladen von (.+?)\s*$/); if (g) geladen[g[1]] = g[2];
  }
  return { apps, geladen };
}
async function notiz(nativ, ordner) { return liesmichLesen(await nativ.liesText(pfad(ordner, 'LIESMICH.txt'))); }
/** Trägt die App ein (und optional „geladen von“ für einen Unterordner; null nimmt den Vermerk heraus). */
export async function eintragen(nativ, ordner, app, { unter, von } = {}) {
  const s = await notiz(nativ, ordner);
  if (app && !s.apps.includes(app)) s.apps.push(app);
  if (unter) { if (von) s.geladen[unter] = von; else delete s.geladen[unter]; }
  await nativ.schreibeText(pfad(ordner, 'LIESMICH.txt'), liesmichText(ordner, s));
  return s;
}
/** Welche ANDEREN Apps stehen in der Notiz? (Für die Frage vor dem Löschen.) */
export async function andereApps(nativ, ordner, app) { return (await notiz(nativ, ordner)).apps.filter((a) => a !== app); }
export async function geladenVon(nativ, p) { return (await notiz(nativ, p.ordner)).geladen[p.name] || ''; }

/* ---------- Prüfen, holen, umziehen, löschen ---------- */
/** Liegt das Paket vollständig und mit passender Prüfsumme da? 'ja' | 'nein' | 'falsch' (Größe stimmt, Prüfsumme nicht → gelöscht). */
export async function vorhanden(nativ, p, wo = ziel(p)) {
  for (const [d, [, n]] of Object.entries(p.gross)) { const i = await nativ.info(pfad(wo, d)); if (!i || !i.da || Number(i.groesse) !== n) return 'nein'; }
  for (const d of p.klein) { const i = await nativ.info(pfad(wo, d)); if (!i || !i.da) return 'nein'; }
  for (const [d, [sha]] of Object.entries(p.gross)) if ((await nativ.pruefsumme(pfad(wo, d))) !== sha) { await nativ.loeschen(wo); return 'falsch'; }
  return 'ja';
}
export class PinFehler extends Error { constructor(d) { super('Prüfsumme stimmt nicht: ' + d); this.name = 'PinFehler'; } }

/** Schreibt einen Datenstrom (Response) in eine Datei der Ablage. Bündelt kleine Stücke auf ~1 MB. */
async function stromSchreiben(nativ, ziel_, antwort, fortschritt) {
  if (!antwort || (antwort.ok === false)) throw new Error('Nicht erreichbar: ' + ziel_ + (antwort && antwort.status ? ' (' + antwort.status + ')' : ''));
  const w = await nativ.schreiber(ziel_), BUND = 1 << 20; let puffer = [], n = 0;
  const raus = async () => { if (!n) return; const b = new Uint8Array(n); let o = 0; for (const s of puffer) { b.set(s, o); o += s.length; } puffer = []; n = 0; await w.schreibe(b); };
  try {
    if (antwort.body && typeof antwort.body.getReader === 'function') {
      const r = antwort.body.getReader();
      for (;;) { const { done, value } = await r.read(); if (done) break; puffer.push(value); n += value.length; fortschritt(value.length); if (n >= BUND) await raus(); }
    } else { const b = new Uint8Array(await antwort.arrayBuffer()); for (let o = 0; o < b.length; o += BUND) { puffer.push(b.subarray(o, o + BUND)); n += Math.min(BUND, b.length - o); fortschritt(Math.min(BUND, b.length - o)); await raus(); } }
    await raus();
  } finally { await w.zu(); }
}

/** Sorgt dafür, dass das Paket in der Ablage liegt. quelle(datei) → Response (Hugging Face oder, beim Umzug, der App-Speicher).
 *  Zurück: 'vorhanden' (lag schon da / eine andere App war schneller) | 'geladen'. Wirft PinFehler (nichts bleibt liegen). */
export async function holen(nativ, p, { app, quelle, fortschritt = () => {} } = {}) {
  if ((await vorhanden(nativ, p)) === 'ja') { await eintragen(nativ, p.ordner, app); return 'vorhanden'; }
  const tmp = pfad(p.ordner, eltern(p.unter), '.laedt-' + kurz(app));
  await nativ.loeschen(tmp);                                     /* Rest eines abgebrochenen Ladens */
  const gesamt = paketGroesse(p); let stand = 0;
  for (const d of alleDateien(p)) {
    const gross = !!p.gross[d];
    await stromSchreiben(nativ, pfad(tmp, d), await quelle(d), (k) => { if (!gross) return; stand += k; try { fortschritt(Math.min(1, stand / gesamt), stand, gesamt); } catch { /* Anzeige */ } });
  }
  for (const [d, [sha]] of Object.entries(p.gross)) if ((await nativ.pruefsumme(pfad(tmp, d))) !== sha) { await nativ.loeschen(tmp); throw new PinFehler(d); }
  if ((await vorhanden(nativ, p)) === 'ja') { await nativ.loeschen(tmp); await eintragen(nativ, p.ordner, app); return 'vorhanden'; }   /* eine andere App war schneller */
  await nativ.loeschen(ziel(p));                                 /* unvollständiger Rest unter dem endgültigen Namen */
  const u = await nativ.umbenennen(tmp, blatt(p.unter));
  if (!u || !u.ok) { await nativ.loeschen(tmp); if ((await vorhanden(nativ, p)) === 'ja') { await eintragen(nativ, p.ordner, app); return 'vorhanden'; } throw new Error('Umbenennen hat nicht geklappt'); }
  await eintragen(nativ, p.ordner, app, { unter: p.name, von: app });
  return 'geladen';
}
/** Löscht das Paket in der Ablage (die Frage nach anderen Apps stellt die Oberfläche vorher, siehe andereApps). */
export async function entfernen(nativ, p, app) { await nativ.loeschen(ziel(p)); await eintragen(nativ, p.ordner, app, { unter: p.name, von: null }); }

/** Umzug aus dem Speicher der App (Cache Storage „transformers-cache“): liegt das Paket dort vollständig, wird es kopiert, geprüft und
 *  ERST DANN im App-Speicher gelöscht. urls(datei) → die Adressen, unter denen der Lader es abgelegt hat (Whisper: fester Stand;
 *  Modul 03: „main“). Zurück: 'umgezogen' | 'vorhanden' (lag schon in der Ablage, App-Speicher geräumt) | 'nichts'. */
export async function umziehen(nativ, p, { app, cache, urls = (d) => [hfUrl(p, d)], fortschritt, netz = (d) => globalThis.fetch(hfUrl(p, d)) } = {}) {
  if (!cache) return 'nichts';
  const finde = async (d) => { for (const u of urls(d)) { const a = await cache.match(u); if (a) return a; } return null; };
  /* Entscheidend sind die großen Dateien (über 99 % der Größe). Fehlt eine kleine im App-Speicher, kommt sie über das Netz (am festen
     Stand, wenige KB). Geprüft wird ohnehin: die großen per SHA-256. */
  for (const d of Object.keys(p.gross)) if (!(await finde(d))) return 'nichts';
  const r = await holen(nativ, p, { app, fortschritt, quelle: async (d) => (await finde(d)) || netz(d) });
  for (const d of alleDateien(p)) for (const u of urls(d)) await cache.delete(u);
  return r === 'geladen' ? 'umgezogen' : 'vorhanden';
}

/* ---------- Android-Anbindung ---------- */
/** Adresse, unter der die APK den gewählten Ordner der WebView zeigt (Plugin „ModellAblage“, shouldInterceptRequest). */
export const ANDROID_BASIS = 'https://localhost/_modellablage/';
/** Baut `nativ` aus dem Capacitor-Plugin und dem Schreibkanal (WebMessageListener „MxAblageSchreiben“, Binärstücke statt base64 über
 *  die Capacitor-Brücke). null, wenn die App nicht als APK mit diesem Plugin läuft (PWA: keine Ordnerwahl, Bauregel § Grenzen). */
export function nativAndroid(g = globalThis) {
  const P = g.Capacitor && g.Capacitor.Plugins && g.Capacitor.Plugins.ModellAblage; if (!P) return null;
  const kanal = g.MxAblageSchreiben; let kette = Promise.resolve(), warte = null;
  if (kanal) kanal.onmessage = (ev) => { const w = warte; warte = null; if (w) w(String(ev && ev.data)); };
  const senden = (m) => (kette = kette.then(() => new Promise((gut, schlecht) => { warte = (a) => (a === 'ok' ? gut() : schlecht(new Error(a.replace(/^fehler:/, '')))); kanal.postMessage(m); })));
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return g.btoa(s); };
  let binaer = null;
  const url = (p) => ANDROID_BASIS + p.split('/').map(encodeURIComponent).join('/');
  return {
    basis: ANDROID_BASIS,
    url,
    plugin: P,
    stand: () => P.stand(),
    wahl: () => P.wahl(),
    info: (p) => P.info({ pfad: p }),
    pruefsumme: async (p) => (await P.pruefsumme({ pfad: p })).sha256 || '',
    liesText: async (p) => { try { const a = await g.fetch(url(p), { cache: 'no-store' }); return a.ok ? await a.text() : null; } catch { return null; } },
    schreibeText: (p, text) => P.schreibeText({ pfad: p, text }),
    loeschen: (p) => P.loeschen({ pfad: p }),
    umbenennen: (p, name) => P.umbenennen({ pfad: p, name }),
    async schreiber(p) {
      if (!kanal) throw new Error('Diese Android-WebView kann nicht in den Ordner schreiben (zu alt).');
      if (binaer === null) binaer = !!(await P.stand()).binaer;
      await senden(JSON.stringify({ art: 'auf', pfad: p }));
      return { schreibe: (u8) => senden(binaer ? u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) : 'b64:' + b64(u8)), zu: () => senden(JSON.stringify({ art: 'zu' })) };
    },
  };
}

/* ---------- Mikrofon-Erlaubnis (Brief: „App geht nach der Erlaubnis kurz zu“) ---------- */
/** Fragt die Erlaubnis über das Plugin, BEVOR die WebView das Mikrofon öffnet, und merkt sich vorher, wo der Mensch war: baut Android
 *  die App bei der Erlaubnis neu auf, macht `weiterNachStart` dort weiter. vorher() gibt z. B. das Modell im Arbeitsspeicher frei.
 *  Zurück: true (erlaubt oder kein Plugin – dann fragt die WebView selbst), false (abgelehnt). */
export async function mikroErlaubnis({ wo = '', speicher = globalThis.localStorage, g = globalThis, vorher = () => {}, schluessel } = {}) {
  const P = g.Capacitor && g.Capacitor.Plugins && g.Capacitor.Plugins.ModellAblage; if (!P || typeof P.checkPermissions !== 'function') return true;
  try { if ((await P.checkPermissions()).mikrofon === 'granted') return true; } catch { return true; }
  try { vorher(); } catch { /* Freigabe ist Kür */ }
  try { speicher && schluessel && speicher.setItem(schluessel, JSON.stringify({ wo, zeit: Date.now() })); } catch { /* privat */ }
  let r; try { r = await P.requestPermissions({ permissions: ['mikrofon'] }); } catch { r = {}; }
  try { speicher && schluessel && speicher.removeItem(schluessel); } catch { /* privat */ }
  return r.mikrofon === 'granted';
}
/** Nach einem Neustart: stand ein „Weiter“ da (jünger als 3 Minuten), wird es zurückgegeben und gelöscht. */
export function weiterNachStart({ speicher = globalThis.localStorage, schluessel, jetzt = Date.now() } = {}) {
  try { const w = JSON.parse(speicher.getItem(schluessel) || 'null'); speicher.removeItem(schluessel); return w && jetzt - w.zeit < 180000 ? w : null; } catch { return null; }
}
