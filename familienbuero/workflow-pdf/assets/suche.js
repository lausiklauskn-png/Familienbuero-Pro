/* Workfloh PDF — Suche, Stufe 1 (Klaus 2026-09-26).
   „wenn ich einen Suchbegriff eingebe … eine Auftragsnummer oder eine Kundennummer oder einen
   Kundennamen … oder ein Datum mit Kundenname … soll die PDF gefunden werden, und der Text,
   worauf man schlussfolgert, dass das die richtige PDF ist, soll markiert werden."

   Stufe 1 ist eine WORT-Suche, ohne Modell und ohne Netz. Die Bedeutungssuche (Modul 03/04
   aus Sage) kommt als Stufe 2 dazu. Diese Datei trägt nur die Rechnung — keine Oberfläche,
   kein Speicher —, damit sie in Node geprüft und später in die WorkFlohs kopiert werden kann.

   Vergleichen wird in einer angeglichenen Form auf beiden Seiten:
   · klein, Umlaute gefaltet (ä, ae → a · ö, oe → o · ü, ue → u · ß → ss), Akzente weg
   · ohne Leerzeichen und Satzzeichen („KD-4711" = „kd 4711" = „KD4711")
   · Daten zusätzlich als JJJJMMTT („26.9.2026" = „2026-09-26"); ein Datum ohne Jahr
     („26.09.") passt auf jedes Jahr.
   Jedes Suchwort muss irgendwo im Dokument stehen (Name, Feld oder Seitentext).

   Seit 1.2.18 versteht sie Alltagswörter („ich suche meine Krankschreibungen“ = Arbeitsunfähigkeitsbescheinigung) und lässt Füllwörter weg. Die Liste steht in
   assets/alltagswoerter.js (aus der Familienakte, nie hier ergänzen). Fehlt sie, sucht diese Datei wie vorher Wort für Wort. */
(function () {
  'use strict';

  function falte(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/ß/g, 'ss').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');
  }
  // Nur Buchstaben und Ziffern jeder Schrift bleiben (Kyrillisch, Arabisch eingeschlossen).
  const kompakt = s => falte(s).replace(/[^\p{L}\p{N}]+/gu, '');

  const zwei = n => String(n).padStart(2, '0');
  const jahr = j => (String(j).length === 2 ? '20' + j : String(j));
  const gueltig = (t, m) => t >= 1 && t <= 31 && m >= 1 && m <= 12;
  // Alle Daten eines Textes als JJJJMMTT.
  function daten(text) {
    const out = [], s = String(text || '');
    let m;
    const r1 = /(?<!\d)(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?!\d)/g;
    while ((m = r1.exec(s))) if (gueltig(+m[1], +m[2])) out.push(jahr(m[3]) + zwei(m[2]) + zwei(m[1]));
    const r2 = /(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g;
    while ((m = r2.exec(s))) if (gueltig(+m[3], +m[2])) out.push(m[1] + zwei(m[2]) + zwei(m[3]));
    return out;
  }
  // Ein Suchwort, das ein Datum ist: ganz (JJJJMMTT) oder ohne Jahr (MMTT).
  function datumVonWort(w) {
    let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})$/.exec(w);
    if (m && gueltig(+m[1], +m[2])) return { ganz: jahr(m[3]) + zwei(m[2]) + zwei(m[1]) };
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(w);
    if (m && gueltig(+m[3], +m[2])) return { ganz: m[1] + zwei(m[2]) + zwei(m[3]) };
    m = /^(\d{1,2})\.(\d{1,2})\.?$/.exec(w);
    if (m && gueltig(+m[1], +m[2])) return { ohneJahr: zwei(m[2]) + zwei(m[1]) };
    return null;
  }

  const AL = () => globalThis.__WFP_ALLTAG || null;
  /* Suchwörter einer Frage: { roh, k, datum } · mit alltag: eine Sache aus der Liste, egal wie sie im Text heißt · mit wahl: hilft beim Ordnen, muss aber nicht
     dastehen („Unterlagen“, neben einem Alltagswort auch „Bescheinigung“). Füllwörter („ich suche meine …“) fallen weg, solange sonst etwas übrig bleibt. */
  function anfrage(q) {
    const alle = String(q || '').trim().split(/\s+/).filter(Boolean)
      .map(roh => ({ roh, k: kompakt(roh), datum: datumVonWort(roh) }))
      .filter(t => t.k || t.datum), A = AL();
    if (!A || !alle.length) return alle;
    const teile = t => A.norm(t.roh).split(' ').filter(x => x && x !== '.'), { gruppen, rest } = A.alltagsFrage(alle.map(t => teile(t).join(' ')).join(' '));
    // Welche Wörter gehören zu einer Sache aus der Liste? Der Rest steht in seiner Reihenfolge in „rest“.
    const uebrig = rest.split(' ').filter(Boolean), bleibt = [], weg = []; let i = 0;
    for (const t of alle) { const p = teile(t); let n = 0; for (const x of p) if (uebrig[i] === x) { i++; n++; } (n === p.length ? bleibt : weg).push(t); }
    const wort = t => A.norm(t.roh), sachen = gruppen.map(g => { const eig = weg.filter(t => A.alltagsFrage(wort(t)).gruppen.some(x => x.id === g.id)); return { roh: (eig.length ? eig : weg).map(t => t.roh).join(' '), k: '', datum: null, alltag: g.id }; });
    const sinn = bleibt.filter(t => t.datum || !A.FUELL.has(wort(t))); if (!sachen.length && !sinn.length) return alle;
    const aus = sachen.concat(sinn.map(t => (A.DOKUMENT.has(wort(t)) || (sachen.length && A.PAPIER.has(wort(t))) ? Object.assign(t, { wahl: true }) : t)));
    if (aus.every(t => t.wahl)) for (const t of aus) delete t.wahl;
    return aus;
  }
  // Ein Text, einmal für viele Suchen vorbereitet. text: Zeichenkette oder Funktion, die sie liefert (gebraucht erst bei einem Alltagswort).
  const bereite = (text, spaeter) => ({ k: kompakt(text), d: daten(text), t: spaeter || text });
  /* Steht die Sache aus der Liste da? 'art' = das Papier selbst ist genannt, 'erwaehnt' = nur umschrieben. Einmal je Text gerechnet. Auch über Trennstellen
     hinweg („Arbeitsunfähigkeits-“ | „bescheinigung“), dann nur mit langen Wörtern: kurze stünden zusammengeschoben auch in fremden Wörtern. */
  let _lang = null, _sieb = null;
  /* Schnelles Sieb vor der genauen Prüfung: ohne eines der langen Wörter und ohne ein kurzes („AU“) kann die Sache nicht dastehen. Die meisten Seiten sind damit
     fertig; bei 500 Dokumenten hing die erste Suche sonst fast eine Sekunde. */
  function kannSein(b, id) {
    if (!_sieb) _sieb = new Map(AL().GRUPPEN.map(g => { const formen = g.art.concat(g.sonst).map(f => f.split(' ').filter(w => !AL().FUELL.has(w)).sort((x, y) => y.length - x.length)[0]), kurz = formen.filter(w => w.length <= 3).flatMap(w => [w, AL().norm(w), w.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')]);
      return [g.id, { lang: [...new Set(formen.filter(w => w.length > 3).map(kompakt))], kurz: kurz.length ? new RegExp('(?<![\\p{L}\\p{N}])(?:' + kurz.join('|') + ')(?![\\p{L}\\p{N}])', 'iu') : null }]; }));
    const s = _sieb.get(id); return !!s && (s.lang.some(w => b.k.includes(w)) || !!(s.kurz && s.kurz.test(String(typeof b.t === 'function' ? b.t() : b.t).normalize('NFC'))));
  }
  function alltagIn(b, id) {
    const A = AL(); if (!A) return null;
    if (!b.a) b.a = new Map(); if (b.a.has(id)) return b.a.get(id);
    if (b.n === undefined && !kannSein(b, id)) { b.a.set(id, null); return null; }
    if (!_lang) _lang = new Map(A.GRUPPEN.map(g => [g.id, g.art.filter(f => f.split(' ').every(w => w.length > 3)).map(kompakt).filter(f => f.length >= 10)]));
    if (b.n === undefined) b.n = A.norm(typeof b.t === 'function' ? b.t() : b.t);
    let art = A.alltagsImText(b.n, id); if (art !== 'art' && (_lang.get(id) || []).some(f => b.k.includes(f))) art = 'art';
    b.a.set(id, art); return art;
  }
  function trifft(tok, b) {
    if (tok.alltag) return !!alltagIn(b, tok.alltag);
    if (tok.datum) {
      if (tok.datum.ganz && b.d.includes(tok.datum.ganz)) return true;
      if (tok.datum.ohneJahr && b.d.some(x => x.slice(4) === tok.datum.ohneJahr)) return true;
    }
    return !!tok.k && b.k.includes(tok.k);
  }

  /* Seitentext: je Seite eine Liste [text, x, y, w, h] in Prozent der angezeigten Seite, auf schiefen Seiten mit den vier Ecken der Schrift als sechstem Feld.
     vorbereiten() rechnet die Vergleichsformen einmal — nicht bei jedem Tastendruck. */
  function vorbereiten(seiten) {
    return (seiten || []).map(items => {
      const it = (items || []).map(a => ({ s: a[0], x: a[1], y: a[2], w: a[3], h: a[4], e: Array.isArray(a[5]) && a[5].length === 8 ? a[5] : undefined, b: bereite(a[0]) }));
      return { it, b: bereite(it.map(a => a.s).join(' '), () => it.map(a => a.s).join(' ')) };
    });
  }

  const kurz = (s, n) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const huelle = boxen => {
    const x0 = Math.min(...boxen.map(b => b.x)), y0 = Math.min(...boxen.map(b => b.y));
    const aus = { x: x0, y: y0, w: Math.max(...boxen.map(b => b.x + b.w)) - x0, h: Math.max(...boxen.map(b => b.y + b.h)) - y0 }, a = boxen[0].e, z = boxen[boxen.length - 1].e;
    if (a && z) aus.e = [a[0], a[1], z[2], z[3], z[4], z[5], a[6], a[7]];
    return aus;
  };
  /* Schiefe Zeile: Ecken [x0,y0 oben links, x1,y1 oben rechts, x2,y2 unten rechts, x3,y3 unten links] in Prozent der Seite → ein Rechteck,
     das um seine Mitte gedreht genau darauf liegt. hoch = Höhe der Seite ÷ Breite (Prozent sind in x und y verschieden groß). */
  function lageSchief(e, hoch) {
    const p = [0, 2, 4, 6].map(k => [e[k], e[k + 1] * hoch]), mx = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, my = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
    const w = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), h = Math.hypot(p[3][0] - p[0][0], p[3][1] - p[0][1]);
    return { x: mx - w / 2, y: (my - h / 2) / hoch, w, h: h / hoch, winkel: Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) * 180 / Math.PI };
  }

  // Wo steht das Wort auf der Seite? Erst einzelne Textstücke, sonst zwei, drei hintereinander
  // (ein Wort kann über zwei Stücke laufen, „KD-" | „4711").
  function stellen(tok, seite) {
    const out = [], it = seite.it;
    for (let i = 0; i < it.length; i++) if (trifft(tok, it[i].b)) out.push({ von: i, bis: i });
    if (out.length) return out;
    for (let n = 2; n <= (tok.alltag ? 4 : 3) && !out.length; n++) for (let i = 0; i + n <= it.length; i++) {
      const teil = it.slice(i, i + n);
      if (trifft(tok, bereite(teil.map(a => a.s).join(tok.alltag ? ' ' : '')))) out.push({ von: i, bis: i + n - 1 });
    }
    return out;
  }

  const KOPF = 400;   // Zeichen am Anfang der ersten Seite: dort steht, was für ein Papier es ist (wie in der Familienakte)
  function stufe(doc, felder, seiten, toks, papier) {
    const name = bereite(doc.name), sachen = toks.filter(t => t.alltag).map(t => t.alltag);
    if (toks.every(t => trifft(t, name))) return 3;
    if (sachen.length && AL().papierArten(AL().norm(String(doc.name || ''))).some(a => !sachen.includes(a))) return 0;
    const s0 = (seiten || [])[0]; if (s0 && !s0.kopf) s0.kopf = bereite(s0.it.map(a => a.s).join(' ').slice(0, KOPF));
    const vorn = [name, ...felder.map(f => bereite(f.value)), ...(s0 ? [s0.kopf] : [])];
    if (toks.every(t => vorn.some(b => trifft(t, b)))) return 2;
    return !sachen.length || papier ? 1 : 0;
  }

  /* Ein Dokument durchsuchen.
     doc: { name, ordner?, fields: [{ id, label, value, page, x, y, w, h }] }
     seiten: vorbereitet (siehe oben) oder null, wenn der Seitentext noch fehlt.
     Rückgabe: null (passt nicht) oder { punkte, funde: [...], treffer, stufe }.
       stufe: 3 = der Name sagt es · 2 = ein Feld oder der Anfang der ersten Seite · 1 = irgendwo · 0 = nur beiläufig (der Name nennt ein anderes Papier, oder die
       gesuchte Sache ist nur umschrieben). So steht die Krankschreibung vor der Gehaltsabrechnung, in der das Wort nebenbei vorkommt.
       fund: { art: 'name'|'ordner'|'feld'|'seite', wort, page, feldId, label, text, boxen: [{x,y,w,h}] } */
  function sucheDok(doc, seiten, toks) {
    if (!toks.length) return null;
    const funde = []; let punkte = 0, papier = 0;
    const felder = (doc.fields || []).filter(f => typeof f.value === 'string' && f.value && !/^data:/.test(f.value));
    for (const tok of toks) {
      let hier = 0;
      if (trifft(tok, bereite(doc.name))) { hier++; punkte += 3; funde.push({ art: 'name', wort: tok.roh, text: kurz(doc.name, 90) }); }
      // der Ordner, in dem es liegt („Betriebsanleitungen" findet alles darin)
      if (doc.ordner && trifft(tok, bereite(doc.ordner))) { hier++; punkte += 1; funde.push({ art: 'ordner', wort: tok.roh, text: kurz(doc.ordner, 90) }); }
      for (const f of felder) if (trifft(tok, bereite(f.value))) {
        hier++; punkte += 2;
        funde.push({ art: 'feld', wort: tok.roh, feldId: f.id, label: f.label || '', page: f.page, text: kurz(f.value, 90), boxen: [{ x: f.x, y: f.y, w: f.w, h: f.h }] });
      }
      (seiten || []).forEach((seite, p) => {
        if (!trifft(tok, seite.b)) return;
        const st = stellen(tok, seite);
        hier++; punkte += 1; if (tok.alltag && alltagIn(seite.b, tok.alltag) === 'art') papier++;
        const um = st[0] ? seite.it.slice(Math.max(0, st[0].von - 3), st[0].bis + 4).map(a => a.s).join(' ') : '';
        funde.push({ art: 'seite', wort: tok.roh, page: p, text: kurz(um, 110), anzahl: st.length || 1,
          boxen: st.slice(0, 30).map(s => huelle(seite.it.slice(s.von, s.bis + 1))) });
      });
      if (!hier && !tok.wahl) return null;   // jedes Wort muss irgendwo stehen
    }
    // Trefferzahl: jede Fundstelle zählt, auf einer Seite jede Stelle einzeln (Klaus 2026-09-26:
    // „mit kleinen Zahlen, dass man sieht, die Trefferquote bei dem ist viel höher als bei dem")
    const treffer = funde.reduce((n, f) => n + (f.anzahl || 1), 0);
    return { punkte, funde, treffer, stufe: stufe(doc, felder, seiten, toks.filter(t => !t.wahl), papier) };
  }

  const API = { falte, kompakt, daten, datumVonWort, anfrage, bereite, trifft, vorbereiten, sucheDok, lageSchief };
  if (typeof window !== 'undefined') { window.WFP = window.WFP || {}; window.WFP.Suche = API; }
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof globalThis !== 'undefined') globalThis.__WFP_SUCHE = API;
})();
