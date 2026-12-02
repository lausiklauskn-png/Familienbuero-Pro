// Familienbüro Pro: Probe für Zählen, Suchen und die lesenden Werkzeuge des Co-Piloten (lib/copilot/textsuche.ts,
// lib/copilot/ausfuehrer.ts). Ohne Editor: das Dokument ist gestellt, alle Namen sind erfunden.
import { describe, expect, it } from 'vitest';
import {
  fundstellen,
  kuerzen,
  muster,
  teileText,
  treffer,
  zaehlen,
  zaehlungText,
  type Teil,
} from '../../lib/copilot/textsuche';
import { GESUNDHEIT_GRUND, LESE_ZEICHEN, baueAusfuehrer, type Quelle } from '../../lib/copilot/ausfuehrer';

const TEILE: Teil[] = [
  { ort: 'Absatz 1', text: 'Die Miete und der Mai. Der Maier zahlt mit Mühe die Miete im März.' },
  { ort: 'Absatz 2', text: 'An Mara Testfeld, Lindenweg 12\nmuss die Abrechnung gehen.' },
];
const lage = { modus: 'maske' as const };

describe('Zählen und Suchen auf dem Gerät', () => {
  it('unterscheidet ganzes Wort, Wortanfang und Textstelle', () => {
    const t = TEILE[0].text;
    expect(treffer(t, 'Mai', 'wort').map((x) => x.wort)).toEqual(['Mai']);
    expect(treffer(t, 'Mai', 'wortanfang').map((x) => x.wort)).toEqual(['Mai', 'Maier']);
    expect(treffer(t, 'ai', 'text')).toHaveLength(2);
    // Gegenprobe: mitten im Wort ist kein Wortanfang.
    expect(treffer('Das Thema', 'ma', 'wortanfang')).toEqual([]);
  });

  it('nimmt für „alle Wörter mit M“ große und kleine Anfänge und kennt Umlaute als Buchstaben', () => {
    const woerter = treffer(TEILE[0].text, 'M', 'wortanfang').map((x) => x.wort);
    expect(woerter).toEqual(['Miete', 'Mai', 'Maier', 'mit', 'Mühe', 'Miete', 'März']);
    // „Mühe“ ist ein Wort – das ü beendet es nicht.
    expect(treffer('Mühe', 'Müh', 'wort')).toEqual([]);
  });

  it('nennt für jede Fundstelle Anfang und Länge im Text', () => {
    const [erste] = treffer('Ab Mai gilt es.', 'Mai', 'wort');
    expect(erste).toEqual({ start: 3, laenge: 3, wort: 'Mai' });
  });

  it('nimmt Zeichen des Suchworts wörtlich', () => {
    expect(treffer('Kosten (netto) 3.50 €', '(netto)', 'text')).toHaveLength(1);
    expect(treffer('3x50', '3.50', 'text')).toEqual([]);
    expect(() => muster('   ', 'wort')).toThrow();
  });

  it('zählt über alle Teile und nennt die Schreibweisen', () => {
    const z = zaehlen(TEILE, 'M', 'wortanfang');
    expect(z.gesamt).toBe(9);
    expect(z.teile).toBe(2);
    expect(z.woerter[0]).toEqual({ wort: 'Miete', zahl: 2 });
    const text = zaehlungText(z, 'M', 'wortanfang');
    expect(text).toContain('„M“ als Wortanfang: 9 Stellen an 2 Orten.');
    expect(text).toContain('Miete (2)');
    // Gegenprobe: nichts gefunden heißt null, nicht „nicht gezählt“.
    expect(zaehlungText(zaehlen(TEILE, 'Zebra', 'wort'), 'Zebra', 'wort')).toBe('„Zebra“ als ganzes Wort: 0 Stellen.');
  });

  it('gibt Fundstellen mit Ort und Umgebung, höchstens so viele wie verlangt', () => {
    const f = fundstellen(TEILE, 'Miete', 'wort', 1);
    expect(f.gesamt).toBe(2);
    expect(f.stellen).toHaveLength(1);
    expect(f.stellen[0].ort).toBe('Absatz 1');
    expect(f.stellen[0].ausschnitt).toContain('Die Miete und der Mai');
  });

  it('kürzt nur an einer Teil-Grenze und sagt, was fehlt', () => {
    const viele = Array.from({ length: 10 }, (_, i) => ({ ort: `Absatz ${i + 1}`, text: 'x'.repeat(90) }));
    const k = kuerzen(viele, 350);
    expect(k.teile).toHaveLength(3);
    expect(k.fehlen).toBe(7);
    expect(teileText(k.teile).split('\n')).toHaveLength(6);
    // Ein einzelner sehr langer Teil bleibt ganz – nichts wird mitten im Text still abgeschnitten.
    expect(kuerzen([{ ort: 'Absatz 1', text: 'y'.repeat(1000) }], 100)).toEqual({
      teile: [{ ort: 'Absatz 1', text: 'y'.repeat(1000) }],
      fehlen: 0,
    });
  });
});

function quelle(mehr: Partial<Quelle> = {}): Quelle {
  return {
    dokumentName: () => 'Brief.docx',
    dokumentTeile: () => ({ programm: 'text', teile: TEILE }),
    markierung: () => ({ programm: 'text', teile: [{ ort: 'Markierung', text: 'Zeile eins\nZeile zwei' }] }),
    bereich: () => ({ teile: [{ ort: 'B7', text: '850,55 (Formel =SUMME(B2:B6))' }] }),
    ...mehr,
  };
}

describe('Lesende Werkzeuge auf dem offenen Dokument', () => {
  it('liest das Dokument als ein Stück mit Orten und behält die Zeilen', async () => {
    const r = await baueAusfuehrer({ quelle: quelle() }).dokument_lesen({}, lage);
    expect(r.gesperrt).toEqual([]);
    expect(r.stuecke).toHaveLength(1);
    expect(r.stuecke[0]).toMatchObject({ kennung: 'DOK', art: 'dokument', titel: 'Brief.docx' });
    expect(r.stuecke[0].text).toContain('[Absatz 2]\nAn Mara Testfeld, Lindenweg 12\nmuss die Abrechnung gehen.');
  });

  it('sagt bei einem langen Dokument, wie viel fehlt', async () => {
    const lang = Array.from({ length: 60 }, (_, i) => ({ ort: `Absatz ${i + 1}`, text: 'z'.repeat(1000) }));
    const a = baueAusfuehrer({ quelle: quelle({ dokumentTeile: () => ({ programm: 'text', teile: lang }) }) });
    const [stueck] = (await a.dokument_lesen({}, lage)).stuecke;
    expect(stueck.text.length).toBeLessThanOrEqual(LESE_ZEICHEN);
    expect(stueck.hinweis).toMatch(/gekürzt: 39 von 60 Absätze gelesen, 21 Absätze fehlen – mit suchen erreichbar/);
  });

  it('meldet Leeres als leer statt als Stück', async () => {
    const a = baueAusfuehrer({
      quelle: quelle({
        dokumentTeile: () => ({ programm: 'tabelle', teile: [] }),
        markierung: () => ({ programm: 'text', teile: [] }),
        bereich: () => ({ teile: [] }),
      }),
    });
    expect((await a.dokument_lesen({}, lage)).leer).toBe('Das Dokument ist leer.');
    expect((await a.markierung_lesen({}, lage)).leer).toBe('Es ist nichts markiert.');
    expect((await a.bereich_lesen({ bereich: 'A1:B2' }, lage)).leer).toBe('Im Bereich A1:B2 steht nichts.');
    expect((await a.suchen({ suche: 'x', art: 'text' }, lage)).leer).toBe('„x“ kommt im Dokument nicht vor.');
  });

  it('gibt Markierung, Bereich, Zählung und Fundstellen je mit eigener Kennung', async () => {
    const a = baueAusfuehrer({ quelle: quelle() });
    expect((await a.markierung_lesen({}, lage)).stuecke[0]).toMatchObject({
      kennung: 'MARK',
      text: 'Zeile eins\nZeile zwei',
    });
    expect((await a.bereich_lesen({ bereich: 'B7' }, lage)).stuecke[0]).toMatchObject({
      kennung: 'B:B7',
      text: '[B7]\n850,55 (Formel =SUMME(B2:B6))',
    });
    expect((await a.zaehlen({ suche: 'Miete', art: 'wort' }, lage)).stuecke[0].text).toBe(
      '„Miete“ als ganzes Wort: 2 Stellen an 1 Ort.',
    );
    const funde = (await a.suchen({ suche: 'Mai', art: 'wortanfang' }, lage)).stuecke;
    expect(funde.map((s) => [s.kennung, s.titel])).toEqual([
      ['F1', 'Absatz 1'],
      ['F2', 'Absatz 1'],
    ]);
  });
});

describe('Gesundheit: Ja je Auftrag', () => {
  const gesund = (...t: string[]) => t.some((x) => /befund|diagnose/i.test(x));
  const befund = quelle({
    dokumentTeile: () => ({ programm: 'text', teile: [{ ort: 'Absatz 1', text: 'Befund: alles unauffällig.' }] }),
  });

  it('sperrt ein Dokument, das nach Gesundheit aussieht, bis die Person es freigibt', async () => {
    const r = await baueAusfuehrer({
      quelle: befund,
      gesundheit: gesund,
      gesundheitFragen: async () => false,
    }).dokument_lesen({}, lage);
    expect(r.stuecke).toEqual([]);
    expect(r.gesperrt).toEqual([{ kennung: 'DOK', titel: 'Brief.docx', grund: GESUNDHEIT_GRUND }]);
  });

  it('sperrt auch, wenn nur der Name des Dokuments danach aussieht', async () => {
    const a = baueAusfuehrer({ quelle: quelle({ dokumentName: () => 'Diagnose 2026.docx' }), gesundheit: gesund });
    expect((await a.zaehlen({ suche: 'Miete', art: 'wort' }, lage)).gesperrt).toHaveLength(1);
  });

  it('Gegenprobe: mit dem Ja für diesen Auftrag geht dasselbe Dokument weiter', async () => {
    const r = await baueAusfuehrer({
      quelle: befund,
      gesundheit: gesund,
      gesundheitFragen: async () => true,
    }).dokument_lesen({}, lage);
    expect(r.gesperrt).toEqual([]);
    expect(r.stuecke[0].text).toContain('Befund');
  });

  it('Gegenprobe: ein gewöhnlicher Brief wird nicht gesperrt und löst keine Frage aus', async () => {
    let gefragt = 0;
    const fragen = async () => {
      gefragt++;
      return false;
    };
    const r = await baueAusfuehrer({ quelle: quelle(), gesundheit: gesund, gesundheitFragen: fragen }).dokument_lesen(
      {},
      lage,
    );
    expect(r.gesperrt).toEqual([]);
    expect(r.stuecke).toHaveLength(1);
    expect(gefragt).toBe(0);
  });

  it('fragt je Auftrag höchstens einmal, auch wenn mehrmals gelesen wird', async () => {
    let gefragt = 0;
    const a = baueAusfuehrer({
      quelle: befund,
      gesundheit: gesund,
      gesundheitFragen: async () => {
        gefragt++;
        return true;
      },
    });
    await a.dokument_lesen({}, lage);
    await a.zaehlen({ suche: 'Befund', art: 'wort' }, lage);
    expect(gefragt).toBe(1);
  });
});
