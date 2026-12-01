// Familienbüro Pro: Probe des Co-Pilot-Anschlusses an den echten Editor (lib/copilot/dokument.ts): lesen aus Absatz, Tabelle
// und Textrahmen, und jede Stelle, an der ein bestätigter Vorschlag das Dokument ändert. Alle Texte sind erfunden.
// Aufruf: App ausliefern (z. B. `npx vite --port 5180`), dann
//   PROBE_BASIS=http://localhost:5180 node test/probe/copilot-dokument-probe.mjs
// Gegenproben im Lauf: ohne Markierung kein Ersetzen und kein Kommentar, falsches Programm, Folie die es nicht gibt,
// Suchwort ohne Stelle; ein „Rückgängig“ nimmt alle Hervorhebungen zurück.
import { chromium } from '@playwright/test';

const BASIS = process.env.PROBE_BASIS || 'http://localhost:5180';
let gruen = 0;
let rot = 0;
const soll = (ok, name, mehr = '') => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}${ok || !mehr ? '' : ` — ${mehr}`}`);
};

async function oeffnen(ctx, art) {
  const p = await ctx.newPage();
  await p.goto(`${BASIS}/editor.html?locale=de&new=${art}`);
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const f = p.frames().find((x) => x.name() === 'frameEditor');
    if (f && (await f.$('#box-right-btn-group .hedset').catch(() => null))) break;
    await p.waitForTimeout(1000);
  }
  await p.waitForTimeout(4000);
  return p;
}
/** Führt Code auf der Editor-Seite aus; `D` ist lib/copilot/dokument.ts, `w` das Fenster des Editors im Rahmen. */
const auf = (p, code) =>
  p.evaluate(
    `(async () => { const D = await import('/lib/copilot/dokument.ts');
      const w = document.querySelector('iframe[name=frameEditor]').contentWindow; const e = w.editor ?? w.Asc?.editor;
      const pruef = (v) => D.vorschlagPruefen({ nr: 'V1', ...v });
      const tu = async (v) => { try { return await D.anwenden({ nr: 'V1', ...v }); } catch (x) { return 'FEHLER: ' + x.message; } };
      ${code} })()`,
  );

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });

  // ── Schreibprogramm ──
  let p = await oeffnen(ctx, 'docx');
  let r = await auf(
    p,
    `const out = { programm: D.programm(), leer: D.dokumentTeile().teile.length };
     out.ohneMark = pruef({ art: 'text', stelle: 'markierung_ersetzen', text: 'x' });
     out.ohneMarkKommentar = pruef({ art: 'kommentar', text: 'x' });
     out.ende1 = await tu({ art: 'text', stelle: 'ans_ende', text: 'Die Miete und der Mai. Der Maier zahlt mit Mühe die Miete im März.' });
     out.ende2 = await tu({ art: 'text', stelle: 'ans_ende', text: 'Zweiter Absatz ohne das Wort.' });
     const ld = e.WordControl.m_oLogicDocument, A = w.AscBuilder.Word.Api;
     e.pluginMethod_MoveCursorToEnd(true); ld.AddNewParagraph(); e.put_Table(2, 2); e.pluginMethod_InputText('Zelle mit Miete');
     ld.StartAction(0); const sh = A.CreateShape('rect', 60 * 36000, 20 * 36000, A.CreateNoFill(), A.CreateStroke(0, A.CreateNoFill()));
     sh.GetDocContent().GetElement(0).AddText('Rahmen: die Miete steigt im Mai.'); A.GetDocument().GetElement(0).AddDrawing(sh); ld.Recalculate(); ld.FinalizeAction();
     out.teile = D.dokumentTeile().teile;
     out.falsch = pruef({ art: 'zellen', zellen: [{ zelle: 'A1', eintrag: '1' }] });
     out.folie = pruef({ art: 'folientext', folie: 1, text: 'x' });
     return out;`,
  );
  soll(r.programm === 'text', 'Text: Programm erkannt');
  soll(r.leer === 0, 'Text: leeres Dokument hat keine Teile');
  soll(
    r.ohneMark.ok === false && /nichts markiert/.test(r.ohneMark.grund),
    'Text: Gegenprobe – ohne Markierung kein Ersetzen',
  );
  soll(r.ohneMarkKommentar.ok === false, 'Text: Gegenprobe – ohne Markierung kein Kommentar');
  soll(
    r.ende1 === 'Ans Ende gesetzt.' && r.ende2 === 'Ans Ende gesetzt.',
    'Text: „ans Ende“ fügt ein',
    `${r.ende1} / ${r.ende2}`,
  );
  const texte = r.teile.map((t) => t.text);
  soll(
    texte.some((t) => t.startsWith('Die Miete und der Mai.')) && texte.includes('Zweiter Absatz ohne das Wort.'),
    'Text: Absätze gelesen',
    JSON.stringify(texte),
  );
  soll(
    texte.some((t) => t.includes('Zelle mit Miete')),
    'Text: Text aus der Tabelle gelesen',
  );
  soll(
    texte.some((t) => t.includes('Rahmen: die Miete steigt im Mai.')),
    'Text: Text aus dem Textrahmen gelesen (wie importierte PDF)',
  );
  soll(
    r.teile.every((t, i) => t.ort === `Absatz ${i + 1}`),
    'Text: Orte heißen Absatz 1, 2, …',
  );
  soll(
    r.falsch.ok === false && /nur in der Tabelle/.test(r.falsch.grund),
    'Text: Gegenprobe – Zellen gehen hier nicht',
  );
  soll(r.folie.ok === false, 'Text: Gegenprobe – Folientext geht hier nicht');

  r = await auf(
    p,
    `const A = w.AscBuilder.Word.Api, out = {};
     const gelb = () => { let n = 0, u = 0; const ps = new Set(A.GetDocument().GetAllParagraphs());
       for (const a of ps) for (let k = 0; k < a.GetElementsCount(); k++) { try { const pr = a.GetElement(k).GetTextPr();
         if (pr.GetHighlight() === 'yellow') n++; if (pr.GetUnderline() === true) u++; } catch (x) {} } return [n, u]; };
     out.keine = pruef({ art: 'hervorheben', suche: 'Zebra', wie: 'wort', hervorhebung: 'markieren' });
     out.pruef = pruef({ art: 'hervorheben', suche: 'Miete', wie: 'wort', hervorhebung: 'markieren' });
     out.vor = gelb();
     out.tat = await tu({ art: 'hervorheben', suche: 'Miete', wie: 'wort', hervorhebung: 'markieren' });
     out.nach = gelb();
     e.Undo(); out.zurueck = gelb();
     out.anfang = pruef({ art: 'hervorheben', suche: 'M', wie: 'wortanfang', hervorhebung: 'unterstreichen' });
     out.tat2 = await tu({ art: 'hervorheben', suche: 'M', wie: 'wortanfang', hervorhebung: 'unterstreichen' });
     out.nach2 = gelb();
     out.texte = D.dokumentTeile().teile.map((t) => t.text);
     return out;`,
  );
  soll(r.keine.ok === false, 'Hervorheben: Gegenprobe – Wort ohne Stelle wird nicht vorgeschlagen');
  soll(
    r.pruef.ok === true && r.pruef.vorschlag.stellen === 4,
    'Hervorheben: 4 Stellen „Miete“ gezählt (Absatz, Tabelle, Rahmen)',
    JSON.stringify(r.pruef),
  );
  soll(
    r.vor[0] === 0 && r.tat === '4 Stellen markiert.' && r.nach[0] === 4,
    'Hervorheben: alle 4 Stellen gelb',
    `${r.tat} ${r.nach}`,
  );
  soll(r.zurueck[0] === 0, 'Hervorheben: ein „Rückgängig“ nimmt alle zurück', String(r.zurueck));
  soll(
    r.anfang.ok && r.anfang.vorschlag.stellen === 11,
    'Hervorheben: 11 Wörter mit M gezählt',
    JSON.stringify(r.anfang),
  );
  soll(
    r.tat2 === '11 Stellen unterstrichen.' && r.nach2[1] === 11,
    'Hervorheben: Wörter mit M unterstrichen',
    `${r.tat2} ${r.nach2}`,
  );
  soll(
    r.texte.some((t) => t.startsWith('Die Miete und der Mai. Der Maier zahlt')),
    'Hervorheben: der Text selbst ist unverändert',
  );

  r = await auf(
    p,
    `const A = w.AscBuilder.Word.Api, out = {};
     const ziel = A.GetDocument().GetAllParagraphs().find((a) => a.GetText().startsWith('Zweiter Absatz'));
     ziel.GetRange(0, 7).Select();
     out.mark = D.markierung().teile;
     out.schreibmarke = pruef({ art: 'text', stelle: 'an_schreibmarke', text: 'x' });
     out.kommentar = await tu({ art: 'kommentar', text: 'Bitte prüfen' });
     ziel.GetRange(0, 7).Select();
     out.ersetzt = await tu({ art: 'text', stelle: 'markierung_ersetzen', text: 'Dritter' });
     out.texte = D.dokumentTeile().teile.map((t) => t.text);
     out.danach = D.istMarkiert();
     return out;`,
  );
  soll(r.mark.length === 1 && r.mark[0].text.length >= 6, 'Text: Markierung gelesen', JSON.stringify(r.mark));
  soll(r.schreibmarke.ok === false, 'Text: Gegenprobe – mit Markierung kein Einfügen an der Schreibmarke');
  soll(r.kommentar === 'Kommentar angelegt.', 'Text: Kommentar an der Markierung', r.kommentar);
  soll(
    r.ersetzt === 'Markierung ersetzt.' && r.texte.some((t) => t.startsWith('Dritter')),
    'Text: Markierung ersetzt',
    `${r.ersetzt} ${JSON.stringify(r.texte)}`,
  );
  await p.close();

  // ── Tabelle ──
  p = await oeffnen(ctx, 'xlsx');
  r = await auf(
    p,
    `const out = { programm: D.programm(), leer: D.dokumentTeile().teile.length };
     out.tat = await tu({ art: 'zellen', zellen: [{ zelle: 'A1', eintrag: 'Posten' }, { zelle: 'B1', eintrag: 'Betrag' }, { zelle: 'A2', eintrag: 'Heizung' },
       { zelle: 'B2', eintrag: '612,40' }, { zelle: 'A3', eintrag: 'Wasser' }, { zelle: 'B3', eintrag: '238,15' }, { zelle: 'B4', eintrag: '=SUMME(B2:B3)' }] });
     out.teile = D.dokumentTeile().teile;
     out.bereich = D.bereich('B2:B4').teile;
     out.mark = D.markierung().teile;
     out.text = pruef({ art: 'text', stelle: 'ans_ende', text: 'x' });
     return out;`,
  );
  soll(r.programm === 'tabelle' && r.leer === 0, 'Tabelle: Programm erkannt, leeres Blatt ohne Teile');
  soll(r.tat === '7 Zellen eingetragen.', 'Tabelle: Zellen eingetragen', r.tat);
  const b4 = r.teile.find((t) => t.ort === 'B4');
  soll(
    b4 && b4.text === '850,55 (Formel =SUMME(B2:B3))',
    'Tabelle: Formel gerechnet und mit Formel gelesen',
    JSON.stringify(b4),
  );
  soll(r.teile.length === 7 && r.teile[0].ort === 'A1', 'Tabelle: nur gefüllte Zellen, mit Adresse');
  soll(r.bereich.map((t) => t.ort).join() === 'B2,B3,B4', 'Tabelle: Bereich B2:B4 gelesen', JSON.stringify(r.bereich));
  soll(
    r.mark.length === 1 && r.mark[0].ort === 'B4',
    'Tabelle: Markierung ist die zuletzt gewählte Zelle',
    JSON.stringify(r.mark),
  );
  soll(r.text.ok === false, 'Tabelle: Gegenprobe – Textvorschlag geht hier nicht');
  await p.close();

  // ── Folien ──
  p = await oeffnen(ctx, 'pptx');
  r = await auf(
    p,
    `const out = { programm: D.programm() };
     out.zuweit = pruef({ art: 'folientext', folie: 5, text: 'x' });
     out.tat = await tu({ art: 'folientext', folie: 1, text: 'Nebenkosten im Überblick' });
     out.teile = D.dokumentTeile().teile;
     out.zellen = pruef({ art: 'zellen', zellen: [{ zelle: 'A1', eintrag: '1' }] });
     return out;`,
  );
  soll(r.programm === 'folien', 'Folien: Programm erkannt');
  soll(
    r.zuweit.ok === false && /Diese Folie gibt es nicht/.test(r.zuweit.grund),
    'Folien: Gegenprobe – Folie 5 gibt es nicht',
  );
  soll(r.tat === 'Textfeld auf Folie 1 eingefügt.', 'Folien: Textfeld eingefügt', r.tat);
  soll(
    r.teile.some((t) => t.ort === 'Folie 1' && t.text.includes('Nebenkosten im Überblick')),
    'Folien: Text der Folie gelesen',
    JSON.stringify(r.teile),
  );
  soll(r.zellen.ok === false, 'Folien: Gegenprobe – Zellen gehen hier nicht');
  await p.close();
} finally {
  await browser.close();
}
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
