// Familienbüro Pro: Probe des Co-Piloten im echten Editor (Fenster, Schlüssel, Sperre ohne Maske, Karten, „Was hat Claude
// gesehen?“, Handy-Breite). Maske, Prüfliste und Anbieter sind gestellt (die Module werden im Browser ersetzt); kein Netz.
// Alle Namen und Schlüssel sind erfunden.
// Aufruf: App ausliefern (z. B. `npx vite --port 5180`), dann
//   PROBE_BASIS=http://localhost:5180 [BILDER=ordner] node test/probe/copilot-fenster-probe.mjs
import { chromium } from '@playwright/test';

const BASIS = process.env.PROBE_BASIS || 'http://localhost:5180';
const BILDER = process.env.BILDER || '';
const SCHLUESSEL = `sk-ant-probe-${'x'.repeat(48)}`;
let gruen = 0;
let rot = 0;
const soll = (ok, name, mehr = '') => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}${ok || !mehr ? '' : ` — ${mehr}`}`);
};

// Gestellte Maske: verdeckt „Mara Testfeld“ (und „Testfeld“), gesund = „Befund“.
const MASKE = `export async function maskeLaden() {
  const namen = ['Mara Testfeld', 'Testfeld'];
  return {
    tor(profil, frei) {
      return {
        verdecken(text, map) {
          const neu = { ...map }; let aus = text;
          for (const n of namen) if (aus.includes(n) && !frei.includes(n)) {
            const t = Object.keys(neu).find((k) => neu[k] === 'Mara Testfeld') || '⟦NAME-1⟧';
            neu[t] = 'Mara Testfeld'; aus = aus.split(n).join(t);
          }
          return { text: aus, map: neu, leck: null };
        },
        zurueck(text, map) { let aus = text; for (const [t, w] of Object.entries(map)) aus = aus.split(t).join(w); return { text: aus, offen: [] }; },
        pruefen: () => [],
      };
    },
    anweisung: (liste) => () => (liste ? [] : ['UNGEPRUEFT']),
    gesundheit: (...t) => t.some((x) => /befund/i.test(x || '')),
    profil: { neu: async () => ({ z: [] }), ausText: (t) => JSON.parse(t), alsText: (p) => JSON.stringify(p), zeilen: (p) => p.z,
      anlegen: (p, art, anzeige, schreibweisen) => ({ z: [...p.z, { id: 'e' + (p.z.length + 1), art, anzeige, schreibweisen, token: '⟦ICH-1⟧' }] }),
      entfernen: (p, id) => ({ z: p.z.filter((x) => x.id !== id) }), maske: (p) => ({ personen: p ? p.z.map((x) => x.anzeige) : [], stellen: [] }) },
  };
}`;
// Gestellter Anbieter: nimmt die Anfragen entgegen und antwortet der Reihe nach aus window.__antworten.
const BOTE = `export function boteFuer(anbieter, schluessel) {
  window.__schluessel = schluessel;
  return { async sende(bitte) { (window.__bitten ||= []).push(JSON.parse(JSON.stringify(bitte)));
    const a = (window.__antworten || []).shift(); if (!a) throw new Error('keine Antwort gestellt'); return a; } };
}`;
const PRUEFLISTE = 'window.PrueferMail = { pruefeMail: () => ({ stellen: [] }) };';

async function oeffnen(ctx, art = 'docx', locale = 'de') {
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('   Seitenfehler:', String(e).slice(0, 200)));
  await p.goto(`${BASIS}/editor.html?locale=${locale}&new=${art}`);
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const f = p.frames().find((x) => x.name() === 'frameEditor');
    if (f && (await f.$('#box-right-btn-group .hedset').catch(() => null))) break;
    await p.waitForTimeout(1000);
  }
  await p.waitForTimeout(3500);
  return p;
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});
const netz = [];
try {
  // ── 1. Ohne Maske: Knopf, Schlüssel, Sperre ──
  let ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  await ctx.route(/\/lib\/copilot\/maske-anschluss\.ts/, (r) =>
    r.fulfill({ contentType: 'text/javascript', body: 'export async function maskeLaden() { return null; }' }),
  );
  ctx.on('request', (r) => {
    if (/anthropic\.com/.test(r.url())) netz.push(r.url());
  });
  let p = await oeffnen(ctx);
  soll(await p.isVisible('#cp-stern'), 'Deutsch: ✦-Knopf über dem Editor');
  soll(!(await p.$('.agent-onboarding')), 'Deutsch: kein Assistent der Vorlage (sendet ohne Maske)');
  await p.click('#cp-stern');
  await p.waitForSelector('#cp:not([hidden])');
  soll(await p.isVisible('[data-tafel="schluessel"]'), 'ohne Schlüssel: Feld für den Schlüssel');
  soll(await p.isVisible('#cp-ohne-maske'), 'ohne Maske: Hinweis im Fenster');
  soll(!(await p.isVisible('#cp-stern')), '✦-Knopf weicht, solange das Fenster offen ist');
  await p.fill('[data-cform="schluessel"] input[name="schluessel"]', 'falsch');
  await p.click('[data-cform="schluessel"] button[type="submit"]');
  soll(/Haken/.test(await p.textContent('#cp-meld')), 'ohne Haken „kein EU-Anbieter“: nicht gespeichert');
  await p.check('[data-cform="schluessel"] input[name="eu"]');
  await p.click('[data-cform="schluessel"] button[type="submit"]');
  const meld = await p.textContent('#cp-meld');
  soll(/sk-ant-/.test(meld) && !meld.includes('falsch'), 'falsche Form: Meldung nennt den Schlüssel nicht', meld);
  await p.fill('[data-cform="schluessel"] input[name="schluessel"]', SCHLUESSEL);
  await p.click('[data-cform="schluessel"] button[type="submit"]');
  await p.waitForSelector('[data-tafel="schluessel"]', { state: 'detached' });
  const speicher = await p.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }));
  soll(!speicher.includes('x'.repeat(20)), 'Schlüssel liegt nirgends im Klartext');
  soll(
    await p.evaluate(
      () => !localStorage.getItem('fb-ki-schluessel-v1') && !!sessionStorage.getItem('fb-ki-schluessel-v1'),
    ),
    'im Browser: Schlüssel nur bis zum Schließen (Sitzungsspeicher)',
  );
  await p.fill('#cp-feld', 'Was steht im Brief?');
  await p.click('#cp-senden');
  await p.waitForSelector('[data-meldung]');
  soll(
    /Maske ist in dieser Fassung noch nicht eingebaut/.test(await p.textContent('[data-meldung]')),
    'ohne Maske: Frage geht nicht hinaus',
  );
  await p.click('[data-c="m-offen"]');
  await p.fill('#cp-feld', 'Und offen?');
  await p.click('#cp-senden');
  await p.waitForTimeout(500);
  soll((await p.$$('[data-meldung]')).length === 2, 'ohne Maske: auch „offen“ geht nichts hinaus');
  soll(netz.length === 0, 'kein Aufruf an Anthropic', netz.join(' '));
  await p.click('[data-c="g-klein"]');
  soll(
    (await p.getAttribute('#cp', 'data-groesse')) === 'klein' && (await p.isVisible('#cp-feld')),
    'klein: nur Eingabe mit Sprache',
  );
  await p.click('[data-c="zu"]');
  await p.waitForTimeout(1200);
  soll(await p.isVisible('#cp-stern'), 'nach dem Schließen ist der ✦-Knopf wieder da');
  await p.close();
  const en = await oeffnen(ctx, 'docx', 'en');
  await en.waitForTimeout(1200);
  soll(!(await en.$('#cp-stern')), 'Englisch: kein Co-Pilot, Verhalten der Vorlage bleibt');
  await en.close();
  await ctx.close();

  // ── 2. Mit gestellter Maske und gestelltem Anbieter ──
  ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  await ctx.route(/\/lib\/copilot\/maske-anschluss\.ts/, (r) =>
    r.fulfill({ contentType: 'text/javascript', body: MASKE }),
  );
  await ctx.route(/\/lib\/copilot\/bote\.ts/, (r) => r.fulfill({ contentType: 'text/javascript', body: BOTE }));
  await ctx.route(/\/workflow-pdf\/assets\/pruefer-mail\.js/, (r) =>
    r.fulfill({ contentType: 'text/javascript', body: PRUEFLISTE }),
  );
  await ctx.addInitScript(
    ([s]) => {
      if (sessionStorage.getItem('probe-start')) return;
      sessionStorage.setItem('probe-start', '1');
      localStorage.setItem(
        'fb-ki-einst-v1',
        JSON.stringify({ euOk: true, werkzeuge: { hervorheben_vorschlagen: true } }),
      );
      window.__probeSchluessel = s;
    },
    [SCHLUESSEL],
  );
  p = await oeffnen(ctx);
  await p.evaluate(async () => {
    const D = await import('/lib/copilot/dokument.ts');
    await D.anwenden({ nr: 'X', art: 'text', stelle: 'ans_ende', text: 'An Mara Testfeld, Lindenweg 12' });
    await D.anwenden({
      nr: 'X',
      art: 'text',
      stelle: 'ans_ende',
      text: 'Die Miete steigt im Mai. Bitte melden Sie sich.',
    });
  });
  await p.click('#cp-stern');
  await p.waitForSelector('[data-tafel="schluessel"]');
  await p.fill('[data-cform="schluessel"] input[name="schluessel"]', SCHLUESSEL);
  await p.click('[data-cform="schluessel"] button[type="submit"]');
  await p.waitForSelector('[data-tafel="schluessel"]', { state: 'detached' });
  soll(!(await p.$('#cp-ohne-maske')), 'mit Maske: kein Hinweis');
  soll(/Offen: .*Dokument/.test(await p.textContent('#cp-offen')), 'Zeile „Offen: …“ nennt das Dokument');

  // Lesen durch die Maske
  await p.evaluate(() => {
    window.__antworten = [
      {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'tool_use', id: 'r1', name: 'dokument_lesen', input: {} }],
        stop_reason: 'tool_use',
        usage: { input_tokens: 1200, output_tokens: 40 },
      },
      {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'text', text: 'Der Brief an ⟦NAME-1⟧ sagt: die Miete steigt im Mai.' }],
        stop_reason: 'end_turn',
        usage: { input_tokens: 1500, output_tokens: 30 },
      },
    ];
  });
  await p.fill('#cp-feld', 'Was steht im Brief?');
  await p.click('#cp-senden');
  await p.waitForSelector('.cp-antw:not(.fehler)');
  const bitten = await p.evaluate(() => JSON.stringify(window.__bitten));
  soll(bitten.includes('⟦NAME-1⟧') && !bitten.includes('Testfeld'), 'hinaus nur verdeckt (⟦NAME-1⟧ statt Name)');
  soll(bitten.includes('Lindenweg 12') && bitten.includes('Miete steigt'), 'der übrige Text des Dokuments geht mit');
  soll(bitten.includes('geöffnet: Schreibprogramm'), 'Lage nennt das Programm');
  soll(
    (await p.textContent('.cp-antw:not(.fehler)')).includes('Brief an Mara Testfeld'),
    'auf dem Gerät steht der echte Name wieder da',
  );
  soll(await p.evaluate((s) => window.__schluessel === s, SCHLUESSEL), 'nur der Bote bekommt den Schlüssel');
  soll(/Gelesen: /.test(await p.textContent('#cp-gespraech')), 'Zeile „Gelesen: …“');
  soll(/€/.test(await p.textContent('#cp-fuss')), 'Kosten im Fuß');

  // Was hat Claude gesehen? – gelb, Tipp und Maus zeigen, was dahinter steht
  await p.click('[data-c="t-gesehen"]');
  const mark = await p.waitForSelector('[data-tafel="gesehen"] mark[data-token]');
  await mark.hover();
  soll((await mark.getAttribute('title')) === 'Mara Testfeld', 'Maus über Gelb zeigt, was dahinter steht');
  await mark.click();
  soll((await mark.textContent()) === '⟦NAME-1⟧ = Mara Testfeld', 'Tipp auf Gelb zeigt es im Text');
  await p.click('[data-c="t-wer"]');
  soll((await p.textContent('[data-tafel="wer"]')).includes('Mara Testfeld'), '„Wer ist wer?“ nennt die Zuordnung');
  await p.click('[data-tafel="wer"] [data-c="tafel-zu"]');

  // Markieren: Karte zuerst, geändert erst nach dem Tipp
  await p.evaluate(() => {
    window.__antworten = [
      {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [
          {
            type: 'tool_use',
            id: 'r2',
            name: 'hervorheben_vorschlagen',
            input: { suche: 'M', art: 'wortanfang', wie: 'markieren' },
          },
        ],
        stop_reason: 'tool_use',
        usage: { input_tokens: 1500, output_tokens: 40 },
      },
      {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'text', text: 'Ich schlage vor, die Wörter mit M gelb zu markieren.' }],
        stop_reason: 'end_turn',
        usage: { input_tokens: 1600, output_tokens: 30 },
      },
    ];
  });
  const gelb = () =>
    p.evaluate(() => {
      const w = document.querySelector('iframe[name=frameEditor]').contentWindow;
      let n = 0;
      for (const a of w.AscBuilder.Word.Api.GetDocument().GetAllParagraphs())
        for (let k = 0; k < a.GetElementsCount(); k++)
          try {
            if (a.GetElement(k).GetTextPr().GetHighlight() === 'yellow') n++;
          } catch {}
      return n;
    });
  await p.fill('#cp-feld', 'Markiere alle Wörter mit M');
  await p.click('#cp-senden');
  const karte = await p.waitForSelector('[data-karte]');
  soll(
    (await karte.textContent()).includes('Stellen4'),
    'Karte nennt 4 Stellen (Mara, Miete, Mai, melden)',
    await karte.textContent(),
  );
  soll((await gelb()) === 0, 'vor dem Tipp ist nichts markiert');
  await p.click('[data-karte] [data-c="ja"]');
  await p.waitForSelector('[data-karte][data-stand="erledigt"]');
  await p.waitForTimeout(500);
  const nachher = await gelb();
  soll(
    nachher === 4 && /4 Stellen markiert/.test(await p.textContent('[data-karte]')),
    'nach dem Tipp: 4 Stellen gelb',
    `${nachher} · ${await p.textContent('[data-karte]')}`,
  );

  // Gesundheit: Ja je Auftrag
  await p.evaluate(async () => {
    const D = await import('/lib/copilot/dokument.ts');
    await D.anwenden({ nr: 'X', art: 'text', stelle: 'ans_ende', text: 'Befund: unauffällig.' });
    window.__bitten = [];
    window.__antworten = [
      {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'tool_use', id: 'r3', name: 'dokument_lesen', input: {} }],
        stop_reason: 'tool_use',
        usage: { input_tokens: 100, output_tokens: 10 },
      },
      {
        id: 'm',
        type: 'message',
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [{ type: 'text', text: 'Gesperrt.' }],
        stop_reason: 'end_turn',
        usage: { input_tokens: 100, output_tokens: 10 },
      },
    ];
  });
  await p.fill('#cp-feld', 'Fass zusammen');
  await p.click('#cp-senden');
  await p.waitForSelector('[data-rueckfrage] [data-c="rf-nein"]');
  soll(/Gesundheit/.test(await p.textContent('[data-rueckfrage]')), 'Gesundheit: Rückfrage je Auftrag');
  await p.click('[data-rueckfrage] [data-c="rf-nein"]');
  await p.waitForFunction(() => document.querySelectorAll('.cp-antw:not(.fehler)').length >= 3);
  soll(
    !(await p.evaluate(() => JSON.stringify(window.__bitten))).includes('unauffällig'),
    'mit „Nein“ geht das Dokument nicht hinaus',
  );

  // Profil „Meine Angaben“
  await p.click('[data-c="t-profil"]');
  await p.fill('[data-cform="profil"] input[name="anzeige"]', 'Erik Beispielmann');
  await p.fill('[data-cform="profil"] textarea[name="weitere"]', 'Musterweg 12\n0123 456789');
  await p.click('[data-cform="profil"] button[type="submit"]');
  await p.waitForSelector('[data-profil]');
  soll((await p.textContent('[data-profil]')).includes('Musterweg 12'), 'Profil: Eintrag mit weiteren Angaben');
  soll(
    !(await p.evaluate(() => JSON.stringify({ ...localStorage }))).includes('Beispielmann'),
    'Profil liegt verschlossen',
  );

  // Nicht lesbar: erst erneut versuchen, beiseitelegen nur nach Rückfrage, und nichts geht verloren.
  const echt = await p.evaluate(() => localStorage.getItem('fb-ki-geraet-v1'));
  const geheimnis = (w) => p.evaluate((x) => localStorage.setItem('fb-ki-geraet-v1', x), w);
  const tafelNeu = async () => {
    await p.click('[data-c="t-profil"]');
    await p.click('[data-c="t-profil"]');
    await p.waitForSelector('[data-tafel="profil"]');
  };
  await geheimnis(JSON.stringify('b'.repeat(64)));
  await tafelNeu();
  soll(
    /lassen sich nicht lesen/.test(await p.textContent('[data-tafel="profil"]')),
    'Angaben nicht lesbar: es steht da',
  );
  soll(!/Tresor/.test(await p.textContent('[data-tafel="profil"]')), 'Angaben: die App verspricht keinen Tresor');
  if (BILDER) await p.screenshot({ path: `${BILDER}/angaben-nicht-lesbar-1280x800.png` });
  await p.click('[data-c="profil-nochmal"]');
  await p.waitForFunction(() => /Noch nicht lesbar/.test(document.querySelector('[data-tafel="profil"]').textContent));
  await geheimnis(echt);
  await p.click('[data-c="profil-nochmal"]');
  await p.waitForSelector('[data-profil]');
  soll(true, 'Erneut versuchen: die Angaben sind wieder da');
  await geheimnis(JSON.stringify('b'.repeat(64)));
  await tafelNeu();
  let gefragt = '';
  p.once('dialog', (d) => ((gefragt = d.message()), d.dismiss()));
  await p.click('[data-c="profil-neu"]');
  await p.waitForTimeout(300);
  soll(/bleiben auf diesem Gerät/.test(gefragt), 'Beiseitelegen: Rückfrage');
  soll(!!(await p.$('[data-c="profil-neu"]')), 'mit „Abbrechen“ ändert sich nichts');
  p.once('dialog', (d) => d.accept());
  await p.click('[data-c="profil-neu"]');
  await p.waitForSelector('[data-cform="profil"]');
  soll(
    !(await p.$('[data-profil]')) && !(await p.$('[data-c="profil-zurueck"]')),
    'danach leer, noch nichts zum Zurückholen',
  );
  soll(!!(await p.$('[data-c="profil-kopie-weg"]')), 'die alte Kopie lässt sich löschen');
  gefragt = '';
  p.once('dialog', (d) => ((gefragt = d.message()), d.dismiss()));
  await p.click('[data-c="profil-kopie-weg"]');
  await p.waitForTimeout(200);
  soll(/endgültig löschen/.test(gefragt), 'Löschen: Rückfrage, mit „Abbrechen“ bleibt sie liegen');
  await geheimnis(echt);
  await tafelNeu();
  await p.click('[data-c="profil-zurueck"]');
  await p.waitForSelector('[data-profil]');
  soll(
    /Erik Beispielmann/.test(await p.textContent('[data-profil]')) && !(await p.$('[data-c="profil-zurueck"]')),
    'Zurückholen: die alten Angaben sind wieder da',
  );
  // Endgültig löschen: danach ist die Kopie weg. Der Stand davor kommt für die folgenden Prüfungen zurück.
  const stand = await p.evaluate(() => JSON.stringify({ ...localStorage }));
  await geheimnis(JSON.stringify('b'.repeat(64)));
  await tafelNeu();
  p.once('dialog', (d) => d.accept());
  await p.click('[data-c="profil-neu"]');
  await p.waitForSelector('[data-c="profil-kopie-weg"]');
  if (BILDER) {
    await p.locator('[data-c="profil-kopie-weg"]').scrollIntoViewIfNeeded();
    for (const [width, height] of [
      [360, 740],
      [1280, 800],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(300);
      await p.screenshot({ path: `${BILDER}/alte-kopie-loeschen-${width}x${height}.png` });
    }
  }
  p.once('dialog', (d) => d.accept());
  await p.click('[data-c="profil-kopie-weg"]');
  await p.waitForFunction(() => !document.querySelector('[data-c="profil-kopie-weg"]'));
  soll(
    (await p.evaluate(() => localStorage.getItem('fb-ki-profil-kopie-v1'))) === null,
    'Alte Kopie löschen: sie ist weg',
  );
  await p.evaluate((x) => {
    localStorage.clear();
    for (const [k, v] of Object.entries(JSON.parse(x))) localStorage.setItem(k, v);
  }, stand);
  await tafelNeu();
  if (BILDER) await p.screenshot({ path: `${BILDER}/copilot-tablet.png` });
  await p.close();
  await ctx.close();

  // ── 3. Handy (360 breit) ──
  ctx = await browser.newContext({
    viewport: { width: 360, height: 780 },
    locale: 'de-DE',
    hasTouch: true,
    isMobile: true,
  });
  await ctx.route(/\/lib\/copilot\/maske-anschluss\.ts/, (r) =>
    r.fulfill({ contentType: 'text/javascript', body: MASKE }),
  );
  p = await oeffnen(ctx);
  await p.evaluate((s) => {
    localStorage.setItem('fb-ki-einst-v1', JSON.stringify({ euOk: true }));
    return s;
  }, SCHLUESSEL);
  await p.tap('#cp-stern');
  await p.waitForSelector('#cp:not([hidden])');
  await p.fill('[data-cform="schluessel"] input[name="schluessel"]', SCHLUESSEL);
  await p.tap('[data-cform="schluessel"] button[type="submit"]');
  await p.waitForSelector('[data-tafel="schluessel"]', { state: 'detached' });
  const mass = await p.evaluate(() => {
    const r = document.getElementById('cp').getBoundingClientRect();
    return {
      links: r.left,
      rechts: r.right,
      breit: document.documentElement.scrollWidth,
      reihen: [...document.querySelectorAll('.cp-reihe')].map((x) => x.getBoundingClientRect().height),
    };
  });
  soll(
    mass.links >= 0 && mass.rechts <= 360 && mass.breit <= 360,
    'Handy: Fenster passt in die Breite',
    JSON.stringify(mass),
  );
  soll(
    mass.reihen.every((h) => h < 50),
    'Handy: Schalter je in einer Reihe',
    JSON.stringify(mass.reihen),
  );
  if (BILDER) await p.screenshot({ path: `${BILDER}/copilot-handy.png` });
  await ctx.close();

  // ── Spracheingabe: die EINE Wahl der Einstellungen gilt auch im Co-Piloten (Klaus 09.12.2026) ──
  // Android-App gestellt (Plugin AndroidDiktat). Wahl „Android“ → Mikrofon nimmt das Plugin; Gegenprobe Wahl „Google“ → nicht.
  for (const weg of ['android', 'google']) {
    ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
    await ctx.route(/\/lib\/copilot\/maske-anschluss\.ts/, (r) =>
      r.fulfill({ contentType: 'text/javascript', body: 'export async function maskeLaden() { return null; }' }),
    );
    await ctx.addInitScript(`
      localStorage.setItem('fb-spracherkennung', JSON.stringify({ weg: '${weg}' }));
      window.__start = []; window.__lauf = null;
      class Falsch { start(){ window.__lauf = this; } stop(){ this.onend?.(); } abort(){ this.onend?.(); } }
      window.SpeechRecognition = Falsch; window.webkitSpeechRecognition = Falsch;
      const h = {};
      window.Capacitor = { isNativePlatform: () => true, Plugins: { AndroidDiktat: {
        verfuegbar: async () => ({ da: true }),
        start: async (o) => { window.__start.push(o); return {}; },
        stop: async () => { (h.ende||[]).forEach(f => f({})); return {}; },
        addListener: (e, f) => { (h[e] ||= []).push(f); return { remove() {} }; },
      } } };`);
    p = await oeffnen(ctx);
    await p.click('#cp-stern');
    await p.waitForSelector('#cp:not([hidden])');
    await p.fill('[data-cform="schluessel"] input[name="schluessel"]', SCHLUESSEL);
    await p.check('[data-cform="schluessel"] input[name="eu"]');
    await p.click('[data-cform="schluessel"] button[type="submit"]');
    await p.waitForSelector('[data-tafel="schluessel"]', { state: 'detached' });
    await p.click('#cp-mikro');
    await p.waitForTimeout(1500);
    const z = await p.evaluate(() => ({ starts: window.__start.length, lauf: !!window.__lauf }));
    if (weg === 'android')
      soll(
        z.starts === 1 && !z.lauf,
        'Co-Pilot: Wahl „Android“ → Mikrofon nimmt das Android-Plugin',
        JSON.stringify(z),
      );
    else
      soll(
        z.starts === 0 && z.lauf,
        'Gegenprobe Co-Pilot: Wahl „Google“ → nicht das Android-Plugin',
        JSON.stringify(z),
      );
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
