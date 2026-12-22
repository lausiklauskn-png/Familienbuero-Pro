// Familienbüro Pro: Probe des GEBAUTEN Co-Piloten wie veröffentlicht (Unterordner /Familienbuero-Pro/, echte Maske, echte
// Prüfliste aus Workflow PDF, echter Netzweg über das Anthropic-SDK). Nur die Antwort von Anthropic wird im Browser gestellt
// (die Anfrage verlässt das Gerät nicht). Alle Namen und der Schlüssel sind erfunden.
// Aufruf: `pnpm run build && node bin/einfacher-server.mjs dist`, dist unter …/Familienbuero-Pro/ ausliefern, dann
//   PROBE_BASIS=http://localhost:8792/Familienbuero-Pro node test/probe/copilot-bau-probe.mjs
import { chromium } from '@playwright/test';

const BASIS = process.env.PROBE_BASIS || 'http://localhost:8792/Familienbuero-Pro';
const SCHLUESSEL = `sk-ant-probe-${'x'.repeat(48)}`;
let gruen = 0;
let rot = 0;
const soll = (ok, name, mehr = '') => {
  if (ok) gruen++;
  else rot++;
  console.log(`${ok ? '✓' : '✗ ROT'} ${name}${ok || !mehr ? '' : ` — ${mehr}`}`);
};

/** Eine Antwort von Anthropic als Strom (Server-Sent Events), wie das SDK sie liest. */
function strom(inhalt, stop) {
  const ev = (name, data) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
  let s = ev('message_start', {
    type: 'message_start',
    message: {
      id: 'msg_probe',
      type: 'message',
      role: 'assistant',
      model: 'claude-opus-5-5',
      content: [],
      stop_reason: null,
      usage: { input_tokens: 900, output_tokens: 1 },
    },
  });
  inhalt.forEach((b, i) => {
    if (b.type === 'text') {
      s += ev('content_block_start', {
        type: 'content_block_start',
        index: i,
        content_block: { type: 'text', text: '' },
      });
      s += ev('content_block_delta', {
        type: 'content_block_delta',
        index: i,
        delta: { type: 'text_delta', text: b.text },
      });
    } else {
      s += ev('content_block_start', {
        type: 'content_block_start',
        index: i,
        content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} },
      });
      s += ev('content_block_delta', {
        type: 'content_block_delta',
        index: i,
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) },
      });
    }
    s += ev('content_block_stop', { type: 'content_block_stop', index: i });
  });
  s += ev('message_delta', { type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 40 } });
  s += ev('message_stop', { type: 'message_stop' });
  return s;
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
});
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  const anfragen = [],
    fremd = [];
  const antworten = [
    strom([{ type: 'tool_use', id: 'toolu_1', name: 'dokument_lesen', input: {} }], 'tool_use'),
    strom([{ type: 'text', text: 'Der Brief an ⟦ICH-1⟧ nennt eine Nachzahlung von 612,40 €.' }], 'end_turn'),
    strom(
      [{ type: 'tool_use', id: 'toolu_2', name: 'zaehlen', input: { suche: 'Nachzahlung', art: 'wort' } }],
      'tool_use',
    ),
    strom([{ type: 'text', text: 'Zweimal.' }], 'end_turn'),
  ];
  await ctx.route('https://api.anthropic.com/**', async (r) => {
    const q = r.request();
    anfragen.push({ url: q.url(), kopf: q.headers(), inhalt: q.postData() || '' });
    await r.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream', 'access-control-allow-origin': '*' },
      body: antworten.shift() || '',
    });
  });
  ctx.on('request', (r) => {
    const u = r.url();
    if (
      !u.startsWith(BASIS.replace(/\/Familienbuero-Pro$/, '')) &&
      !/^(data|blob):/.test(u) &&
      !u.startsWith('https://api.anthropic.com/')
    )
      fremd.push(u);
  });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('   Seitenfehler:', String(e).slice(0, 200)));
  await p.goto(`${BASIS}/editor.html?locale=de&new=docx`);
  let f = null;
  for (let i = 0; i < 120 && !f; i++) {
    f = p.frames().find((x) => x.name() === 'frameEditor');
    if (f && !(await f.$('#box-right-btn-group .hedset').catch(() => null))) f = null;
    if (!f) await p.waitForTimeout(1000);
  }
  await p.waitForTimeout(3500);
  await f.evaluate(() => {
    const e = window.editor;
    const ld = e.WordControl.m_oLogicDocument;
    const zeilen = [
      'Erik Beispielmann',
      'Musterweg 12',
      'An Mara Testfeld, Lindenweg 12',
      'Stadtwerke Beispielstadt GmbH',
      'die Nachzahlung beträgt 612,40 €. Bitte die Nachzahlung überweisen.',
    ];
    zeilen.forEach((z, i) => {
      if (i) ld.AddNewParagraph();
      e.pluginMethod_InputText(z);
    });
  });
  await p.evaluate(() => localStorage.setItem('fb-ki-einst-v1', JSON.stringify({ euOk: true })));
  await p.click('#cp-stern');
  await p.waitForSelector('[data-tafel="schluessel"]');
  soll(!(await p.$('#cp-ohne-maske')), 'gebaut: Maske geladen (Modul 25 aus dem Bündel)');
  await p.fill('[data-cform="schluessel"] input[name="schluessel"]', SCHLUESSEL);
  await p.click('[data-cform="schluessel"] button[type="submit"]');
  await p.waitForSelector('[data-tafel="schluessel"]', { state: 'detached' });
  await p.click('[data-c="t-profil"]');
  await p.fill('[data-cform="profil"] input[name="anzeige"]', 'Erik Beispielmann');
  await p.fill('[data-cform="profil"] textarea[name="weitere"]', 'Musterweg 12');
  await p.click('[data-cform="profil"] button[type="submit"]');
  await p.waitForSelector('[data-profil]');
  await p.click('[data-tafel="profil"] [data-c="tafel-zu"]');
  // Handy quer (zwischen Statusleiste und Tasten), auch mit offener Tastatur: Eingabe und Senden bleiben im Fenster.
  const eingabeSichtbar = () =>
    p.evaluate(() => {
      const f = document.querySelector('#cp').getBoundingClientRect();
      return ['#cp-feld', '#cp-senden'].every((s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return r.height > 30 && r.top >= f.top && r.bottom <= f.bottom && f.bottom <= innerHeight && f.top >= 0;
      });
    });
  for (const [w, h] of [
    [360, 668],
    [692, 336],
    [692, 312],
    [692, 170],
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(300);
    soll(await eingabeSichtbar(), `${w}×${h}: Eingabe und Senden im Fenster sichtbar`);
  }
  await p.setViewportSize({ width: 692, height: 336 });
  await p.addStyleTag({
    content: '@media(max-height:480px){.cp{height:66svh!important}.cp-wege{display:flex!important}}',
  });
  soll(!(await eingabeSichtbar()), 'Gegenprobe quer ohne die Regel: die Eingabe läge unter dem Rand');
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.fill('#cp-feld', 'Worum geht es?');
  await p.click('#cp-senden');
  await p.waitForSelector('.cp-antw:not(.fehler), [data-meldung]', { timeout: 60000 });
  const meldung = await p.$eval('[data-meldung]', (e) => e.textContent).catch(() => '');
  soll(!meldung, 'Auftrag ohne Fehler beendet', meldung);
  soll(anfragen.length === 2, 'zwei Anfragen an Anthropic (lesen, antworten)', String(anfragen.length));
  const erste = anfragen[0] || { kopf: {}, inhalt: '' };
  soll(
    /^https:\/\/api\.anthropic\.com\/v1\/messages(\?|$)/.test(erste.url),
    'Ziel: die Messages-Schnittstelle',
    erste.url,
  );
  // Das SDK sendet den Schlüssel als „authorization: Bearer …“ (Fassung 1.15) – nur dort, nirgends sonst.
  soll(
    [erste.kopf['x-api-key'], erste.kopf.authorization].some((w) => w === SCHLUESSEL || w === `Bearer ${SCHLUESSEL}`),
    'Schlüssel nur im Kopf der Anfrage',
  );
  soll(erste.kopf['anthropic-beta'] === 'server-side-fallback-2026-07-01', 'Ausweichen bei Ablehnung eingeschaltet');
  soll(erste.kopf['anthropic-dangerous-direct-browser-access'] === 'true', 'direkter Aufruf aus der App erlaubt');
  const koerper = JSON.parse(erste.inhalt || '{}');
  soll(
    koerper.model === 'claude-opus-5-5' && koerper.thinking?.type === 'adaptive' && koerper.stream === true,
    'Modell, Nachdenken nach Bedarf, Strom',
  );
  soll(
    (koerper.tools || []).every((t) => t.strict === true) &&
      !(koerper.tools || []).some((t) => t.name === 'hervorheben_vorschlagen'),
    'nur angehakte Werkzeuge, alle streng',
  );
  const zweite = anfragen[1]?.inhalt || '';
  for (const w of ['Beispielmann', 'Musterweg', 'Testfeld', 'Lindenweg'])
    soll(!zweite.includes(w), `„${w}“ geht nicht hinaus`);
  soll(
    zweite.includes('⟦ICH-1⟧') && zweite.includes('Stadtwerke Beispielstadt GmbH') && zweite.includes('612,40'),
    'Platzhalter, Firma und Betrag gehen mit',
  );
  soll(!JSON.stringify(anfragen.map((a) => a.inhalt)).includes(SCHLUESSEL), 'der Schlüssel steht in keinem Inhalt');
  soll(
    (await p.textContent('.cp-antw:not(.fehler)')).includes('Erik Beispielmann'),
    'auf dem Gerät: echte Angabe wieder eingesetzt',
  );
  // Zweiter Auftrag: zählen auf dem Gerät
  await p.fill('#cp-feld', 'Wie oft steht Nachzahlung drin?');
  await p.click('#cp-senden');
  await p.waitForFunction(() => document.querySelectorAll('.cp-antw:not(.fehler)').length >= 2, null, {
    timeout: 60000,
  });
  const zaehl = anfragen[3]?.inhalt || '';
  soll(zaehl.includes('„Nachzahlung“ als ganzes Wort: 2 Stellen'), 'die App zählt selbst: 2 Stellen');
  // Dicht auf jedem Weg (22.12.2026): fremde Platzhalter im Dokument, Name ohne Anrede in der Frage, Verlauf nach „offen“
  await f.evaluate(() => {
    const e = window.editor;
    const ld = e.WordControl.m_oLogicDocument;
    for (const z of ['⟦PSEUDONYMISIERT v1⟧', 'Vorlage ⟦NAME-7⟧ ⟦NAME-8⟧ ⟦IBAN-4⟧', 'Sehr geehrte Frau Testfeld,']) {
      ld.AddNewParagraph();
      e.pluginMethod_InputText(z);
    }
  });
  const auftrag = async (frage, folge) => {
    const vorher = await p.$$eval('.cp-antw:not(.fehler)', (l) => l.length);
    const von = anfragen.length;
    antworten.push(...folge);
    await p.fill('#cp-feld', frage);
    await p.click('#cp-senden');
    await p.waitForFunction((n) => document.querySelectorAll('.cp-antw:not(.fehler)').length > n, vorher, {
      timeout: 60000,
    });
    return anfragen.slice(von).map((a) => a.inhalt);
  };
  const lesen = () => strom([{ type: 'tool_use', id: 'toolu_3', name: 'dokument_lesen', input: {} }], 'tool_use');
  const gut = () => strom([{ type: 'text', text: 'Gut.' }], 'end_turn');
  const geheim = ['Beispielmann', 'Musterweg', 'Mara', 'Testfeld', 'Lindenweg'];
  const lesbar = (liste) => geheim.filter((w) => liste.join('\n').includes(w)).join(', ');
  const fremde = await auftrag('Was will Mara Testfeld?', [lesen(), gut()]);
  soll(
    fremde.length === 2 && fremde[1].includes('‹NAME-7›') && !lesbar(fremde),
    'fremde Platzhalter und Kopfzeile im Dokument, Name ohne Anrede in der Frage: alles verdeckt',
    lesbar(fremde),
  );
  await p.evaluate(() => localStorage.setItem('fb-ki-modus-v1', '"offen"'));
  const offen = await auftrag('Was steht bei Mara Testfeld?', [lesen(), gut()]);
  soll(lesbar(offen).includes('Testfeld'), 'Gegenstück „offen“: Klartext geht hinaus');
  await p.evaluate(() => localStorage.setItem('fb-ki-modus-v1', '"maske"'));
  const wieder = await auftrag('Und weiter?', [gut()]);
  soll(wieder.length === 1 && !lesbar(wieder), 'zurück auf die Maske: kein Klartext von vorher', lesbar(wieder));
  soll(fremd.length === 0, 'keine Anfrage an andere Adressen', fremd.slice(0, 3).join(' '));
  // Der Assistent der Vorlage sendet ohne Maske: in der veröffentlichten App gibt es ihn in keiner Sprache und nicht eingebettet.
  const assistent = async (frage, ohneMarke = false) => {
    const q = await ctx.newPage();
    // Ein Browser mit eigener KI (WebMCP): was die Seite ihr anbietet, wird hier gezählt.
    await q.addInitScript(() => {
      window.__angeboten = [];
      const merken = (t) => void window.__angeboten.push(t.name);
      Object.defineProperty(document, 'modelContext', {
        value: { registerTool: merken, unregisterTool() {}, provideContext: (c) => c.tools.forEach(merken) },
      });
    });
    if (ohneMarke)
      await q.route('**/editor.html*', async (r) => {
        const a = await r.fetch();
        await r.fulfill({ response: a, body: (await a.text()).replace(/<meta name="fb-assistent"[^>]*>/, '') });
      });
    await q.goto(`${BASIS}/editor.html?new=docx&${frage}`);
    for (let i = 0; i < 90; i++) {
      const r = q.frames().find((x) => x.name() === 'frameEditor');
      if (r && (await r.$('#box-right-btn-group').catch(() => null))) break;
      await q.waitForTimeout(500);
    }
    await q.waitForTimeout(3000);
    await q.evaluate(() => window.__toggleAgentPanel?.());
    let zahl = await q.locator('.agent-panel, .agent-sidebar-entry').count();
    for (const r of q.frames()) if (r !== q.mainFrame()) zahl += await r.locator('.agent-sidebar-entry').count();
    const angeboten = await q.evaluate(() => window.__angeboten);
    await q.close();
    return { zahl, angeboten };
  };
  const [en, eingebettet, gegen] = await Promise.all([
    assistent('locale=en'),
    assistent('locale=de&embed=true'),
    assistent('locale=en', true),
  ]);
  soll(en.zahl === 0, 'Englisch: der Assistent der Vorlage ist gesperrt', String(en.zahl));
  soll(eingebettet.zahl === 0, 'eingebettet: der Assistent der Vorlage ist gesperrt', String(eingebettet.zahl));
  soll(gegen.zahl > 0, 'Gegenprobe ohne die Marke: der Assistent wäre da', String(gegen.zahl));
  const deutsch = await assistent('locale=de');
  soll(
    deutsch.angeboten.length === 0 && en.angeboten.length === 0,
    'eine KI im Browser bekommt keine Werkzeuge zum Lesen des Dokuments',
    [...deutsch.angeboten, ...en.angeboten].join(' '),
  );
  soll(
    gegen.angeboten.includes('get_document_text'),
    'Gegenprobe ohne die Marke: sie bekäme den Text ohne Maske',
    gegen.angeboten.join(' '),
  );
  // Startseite: Wackel-Knöpfchen führt zur Seite
  await p.goto(`${BASIS}/`);
  await p.click('#was-kann');
  await p.waitForURL(/was-kann\.html$/);
  soll((await p.textContent('h1')) === 'Was kann das Familienbüro?', 'Startseite → „Was kann es?“');
  soll(await p.isVisible('#zurueck'), 'in der App: Weg zurück zur Startseite');
} finally {
  await browser.close();
}
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
