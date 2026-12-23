// Familienbüro Pro: Probe der Co-Pilot-Brücke (lib/copilot/bruecke.ts). Maske, Prüfliste, Bote, Speicher und Dokument sind
// gestellt, alle Namen erfunden. Je Zusicherung eine Gegenprobe.
import { describe, expect, it, vi } from 'vitest';
import {
  OHNE_MASKE,
  bruecke,
  karteVon,
  type MaskeTeile,
  type ProfilZeile,
  type Umgebung,
} from '../../lib/copilot/bruecke';
import { PROFIL_ZU } from '../../lib/copilot/profil-lesen';
import type { Antwort, Bitte, Bote, Tor, Vorschlag } from '../../lib/kikern/lauf';

const NAME = 'Mara Testfeld';
const SCHLUESSEL = `sk-ant-${'k'.repeat(60)}`;

function lager() {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    alles: () => [...m.values()].join('\n'),
  };
}

/** Gestellte Maske: verdeckt die Namen des Profils (und „Testfeld“), lässt Freigegebenes stehen. */
function maske(merk: { frei: string[][]; profile: string[][] }): MaskeTeile {
  type P = { zeilen: ProfilZeile[] };
  return {
    tor(profil, frei): Tor {
      merk.frei.push(frei);
      merk.profile.push(profil.personen);
      const namen = [...new Set([NAME, ...profil.personen])].filter((n) => !frei.includes(n));
      return {
        verdecken(text, map) {
          const neu = { ...map };
          let aus = text;
          namen.forEach((n, i) => {
            if (!aus.includes(n)) return;
            const t = Object.entries(neu).find(([, w]) => w === n)?.[0] ?? `⟦NAME-${Object.keys(neu).length + i + 1}⟧`;
            neu[t] = n;
            aus = aus.split(n).join(t);
          });
          return { text: aus, map: neu, leck: null };
        },
        zurueck(text, map) {
          let aus = text;
          for (const [t, w] of Object.entries(map)) aus = aus.split(t).join(w);
          return { text: aus, offen: (aus.match(/⟦[A-Z]+-\d+⟧/g) || []) as string[] };
        },
        pruefen: () => [],
      };
    },
    anweisung: (liste) => () => (liste ? [] : ['UNGEPRUEFT']),
    gesundheit: (...t) => t.some((x) => /befund|diagnose/i.test(x)),
    profil: {
      neu: async () => ({ zeilen: [] }) as P,
      ausText: (t) => JSON.parse(t) as P,
      alsText: (p) => JSON.stringify(p),
      zeilen: (p) => (p as P).zeilen,
      anlegen: (p, art, anzeige, schreibweisen) => ({
        zeilen: [
          ...(p as P).zeilen,
          { id: `e${(p as P).zeilen.length + 1}`, art, anzeige, schreibweisen, token: '⟦ICH-1⟧' },
        ],
      }),
      entfernen: (p, id) => ({ zeilen: (p as P).zeilen.filter((z) => z.id !== id) }),
      maske: (p) => ({
        personen: p ? (p as P).zeilen.flatMap((z) => [z.anzeige, ...z.schreibweisen]) : [],
        stellen: [],
      }),
    },
  };
}

const antwort = (content: unknown[], stop = 'end_turn') =>
  ({
    id: 'm',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content,
    stop_reason: stop,
    usage: { input_tokens: 1000, output_tokens: 100 },
  }) as unknown as Antwort;
const sagt = (text: string) => antwort([{ type: 'text', text }]);
const ruft = (name: string, input: unknown) => antwort([{ type: 'tool_use', id: 'r1', name, input }], 'tool_use');

function welt(mehr: Partial<Umgebung> = {}, folge: Antwort[] = [sagt('Fertig.')]) {
  const speicher = lager(),
    sitzung = lager(),
    merk = { frei: [] as string[][], profile: [] as string[][] },
    bitten: Bitte[] = [],
    schluesselGesehen: string[] = [],
    angewendet: Vorschlag[] = [];
  const bote: Bote = {
    async sende(b) {
      bitten.push(JSON.parse(JSON.stringify(b)) as Bitte);
      const a = folge.shift();
      if (!a) throw new Error('keine Antwort gestellt');
      return a;
    },
  };
  const u: Umgebung = {
    speicher,
    sitzung,
    dauerhaft: true,
    maske: async () => maske(merk),
    pruefliste: async () => ({ pruefeMail: () => ({ stellen: [] }) }),
    bote: (_a, s) => {
      schluesselGesehen.push(s);
      return bote;
    },
    dokument: {
      programm: () => 'text',
      dokumentName: () => `Brief an ${NAME}.docx`,
      istMarkiert: () => true,
      dokumentTeile: () => ({
        programm: 'text',
        teile: [{ ort: 'Absatz 1', text: `An ${NAME}\ndie Heizkosten steigen.` }],
      }),
      markierung: () => ({ programm: 'text', teile: [{ ort: 'Markierung', text: `Liebe ${NAME}` }] }),
      bereich: () => ({ teile: [] }),
      vorschlagPruefen: () => ({ ok: true }),
      anwenden: async (v) => {
        angewendet.push(v);
        return 'Markierung ersetzt.';
      },
    },
    jetzt: () => new Date(2026, 11, 1, 10, 0, 0),
    ...mehr,
  };
  const b = bruecke(u);
  const hinaus = () => JSON.stringify(bitten.map((x) => x.messages));
  return { b, speicher, sitzung, merk, bitten, schluesselGesehen, angewendet, hinaus };
}
async function bereit(w: ReturnType<typeof welt>) {
  expect(await w.b.schluessel.speichern(SCHLUESSEL)).toEqual({ ok: true });
  w.b.einst.schreiben({ euOk: true });
  return w.b.gespraech();
}

describe('Ohne Maske, ohne Prüfliste, ohne Schlüssel geht nichts hinaus', () => {
  it('schickt ohne Maske keine Frage ab – in keinem Schalter', async () => {
    for (const modus of ['maske', 'offen'] as const) {
      const w = welt({ maske: async () => null });
      const g = await bereit(w);
      w.b.modus.schreiben(modus);
      const r = await g.fragen('Was steht im Brief?');
      expect(r.ende).toBe('fehler');
      expect(r.meldung).toBe(OHNE_MASKE);
      expect(w.bitten).toHaveLength(0);
      expect(await w.b.maskeDa()).toBe(false);
    }
  });

  it('gibt ohne Prüfliste nichts aus dem Dokument heraus', async () => {
    const w = welt({ pruefliste: async () => null }, [ruft('dokument_lesen', {}), sagt('Gesperrt.')]);
    const g = await bereit(w);
    w.b.modus.schreiben('offen');
    const r = await g.fragen('Was steht im Brief?');
    expect(w.hinaus()).not.toContain('Heizkosten');
    expect(r.gesperrt[0].grund).toBe('konnte nicht auf Anweisungen an eine KI geprüft werden');
  });

  it('Gegenprobe: mit Maske und Prüfliste geht das Dokument verdeckt hinaus', async () => {
    const w = welt({}, [ruft('dokument_lesen', {}), sagt('Es geht um Heizkosten.')]);
    const g = await bereit(w);
    const r = await g.fragen('Was steht im Brief?');
    expect(r.ende).toBe('fertig');
    expect(w.hinaus()).toContain('Heizkosten');
    expect(w.hinaus()).not.toContain('Testfeld');
    expect(r.gelesen).toEqual([`Brief an ${NAME}.docx`]);
  });

  it('fragt nicht ohne Schlüssel und nicht ohne das Ja zum Anbieter', async () => {
    const w = welt();
    const g = w.b.gespraech();
    expect((await g.fragen('Hallo')).meldung).toBe('Es ist noch kein Schlüssel eingetragen.');
    await w.b.schluessel.speichern(SCHLUESSEL);
    expect((await g.fragen('Hallo')).meldung).toMatch(/noch nicht bestätigt/);
    expect(w.bitten).toHaveLength(0);
  });
});

describe('Schlüssel', () => {
  it('liegt nie im Klartext im Speicher und zeigt nur seine letzten vier Zeichen', async () => {
    const w = welt();
    await w.b.schluessel.speichern(SCHLUESSEL);
    expect(w.speicher.alles()).not.toContain(SCHLUESSEL);
    expect(w.speicher.alles()).not.toContain('k'.repeat(20));
    expect(await w.b.schluessel.stand()).toEqual({ da: true, ende: '… kkkk', dauerhaft: true });
  });

  it('bleibt im Browser nur, bis die App geschlossen wird; in der App bleibt er', async () => {
    const browser = welt({ dauerhaft: false });
    await browser.b.schluessel.speichern(SCHLUESSEL);
    expect(browser.speicher.m.has('fb-ki-schluessel-v1')).toBe(false);
    expect(browser.sitzung.m.has('fb-ki-schluessel-v1')).toBe(true);
    // Die App wird geschlossen: der Sitzungsspeicher ist leer.
    browser.sitzung.m.clear();
    expect((await browser.b.schluessel.stand()).da).toBe(false);
    const app = welt({ dauerhaft: true });
    await app.b.schluessel.speichern(SCHLUESSEL);
    expect(app.speicher.m.has('fb-ki-schluessel-v1')).toBe(true);
  });

  it('weist einen Schlüssel der falschen Form ab und nennt ihn dabei nicht', async () => {
    const w = welt();
    const r = await w.b.schluessel.speichern('falscher-schluessel-wert');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.grund).not.toContain('falscher-schluessel-wert');
    expect((await w.b.schluessel.stand()).da).toBe(false);
  });

  it('gibt den Schlüssel nur an den Boten und nennt ihn in keiner Antwort', async () => {
    const w = welt();
    const g = await bereit(w);
    const r = await g.fragen('Hallo');
    expect(w.schluesselGesehen).toEqual([SCHLUESSEL]);
    expect(JSON.stringify([r, g.gesehen(), w.hinaus()])).not.toContain(SCHLUESSEL);
    w.b.schluessel.loeschen();
    expect((await w.b.schluessel.stand()).da).toBe(false);
  });
});

describe('Lage, Werkzeuge, Grenzen', () => {
  it('nennt den Namen des Dokuments nur verdeckt und die ausgeschalteten Werkzeuge', async () => {
    const w = welt();
    const g = await bereit(w);
    await g.fragen('Hallo');
    const frage = String(w.bitten[0].messages[0].content);
    expect(frage).toContain('Datum heute: 2026-12-01 (Di.) · geöffnet: Schreibprogramm · Dokument: Brief an ⟦NAME-');
    expect(frage).not.toContain('Testfeld');
    expect(frage).toContain('markiert: ja');
    expect(frage).toContain(
      'ausgeschaltete Werkzeuge: hervorheben_vorschlagen, kommentar_vorschlagen, folientext_vorschlagen',
    );
  });

  it('lässt den Namen weg, wenn er nach Gesundheit aussieht', async () => {
    const y = welt({
      dokument: {
        programm: () => 'text',
        dokumentName: () => 'Befund 2026.docx',
        istMarkiert: () => false,
        dokumentTeile: () => ({ programm: 'text', teile: [] }),
        markierung: () => ({ programm: 'text', teile: [] }),
        bereich: () => ({ teile: [] }),
        vorschlagPruefen: () => ({ ok: true }),
        anwenden: async () => '',
      },
    });
    const g = await bereit(y);
    await g.fragen('Hallo');
    const frage = String(y.bitten[0].messages[0].content);
    expect(frage).toContain('Dokument: ohne Namen');
    expect(frage).not.toContain('Befund');
  });

  it('bietet nur angehakte Werkzeuge an (F12)', async () => {
    const w = welt();
    const g = await bereit(w);
    w.b.werkzeuge.setzen('hervorheben_vorschlagen', true);
    w.b.werkzeuge.setzen('dokument_lesen', false);
    w.b.werkzeuge.setzen('gibt_es_nicht', true);
    await g.fragen('Hallo');
    const namen = (w.bitten[0].tools || []).map((t) => (t as { name: string }).name);
    expect(namen).toContain('hervorheben_vorschlagen');
    expect(namen).not.toContain('dokument_lesen');
    expect(namen).not.toContain('gibt_es_nicht');
    expect(w.b.werkzeuge.liste().find((x) => x.name === 'dokument_lesen')?.an).toBe(false);
  });

  it('zählt die Tagessumme mit und merkt die Wahl „offen“', async () => {
    const w = welt();
    const g = await bereit(w);
    expect(w.b.tag().auftraege).toBe(0);
    await g.fragen('Hallo');
    expect(w.b.tag()).toMatchObject({ tag: '2026-12-01', auftraege: 1 });
    expect(w.b.tag().eur).toBeGreaterThan(0);
    expect(w.b.modus.lesen()).toBe('maske');
    w.b.modus.schreiben('offen');
    expect(w.b.modus.lesen()).toBe('offen');
  });
});

describe('Karten: geändert wird nur beim Tipp', () => {
  const vorschlag = ruft('text_vorschlagen', { stelle: 'markierung_ersetzen', text: 'Sehr geehrte ⟦NAME-1⟧,' });

  it('macht aus dem Vorschlag eine Karte und rührt das Dokument nicht an', async () => {
    const w = welt({}, [vorschlag, sagt('Ich schlage eine höflichere Anrede vor.')]);
    const g = await bereit(w);
    const r = await g.fragen(`Mach die Anrede an ${NAME} höflicher.`);
    expect(r.karten).toHaveLength(1);
    expect(r.karten[0]).toMatchObject({
      nr: 'V1',
      kopf: 'Textvorschlag',
      knopf: 'Markierung ersetzen',
      stand: 'offen',
    });
    // Auf der Karte steht der echte Name, hinaus ging nur der Platzhalter.
    expect(r.karten[0].zeilen[1]).toEqual(['Neu', `Sehr geehrte ${NAME},`]);
    expect(w.angewendet).toEqual([]);
  });

  it('wendet genau einmal an – nach dem Tipp – und trägt es im Protokoll nach', async () => {
    const w = welt({}, [vorschlag, sagt('Vorschlag gemacht.')]);
    const g = await bereit(w);
    await g.fragen(`Mach die Anrede an ${NAME} höflicher.`);
    const ok = await g.bestaetigen('V1');
    expect(ok).toMatchObject({ ok: true, karte: { stand: 'erledigt', erledigt: 'Markierung ersetzt.' } });
    expect(w.angewendet).toHaveLength(1);
    expect(await g.bestaetigen('V1')).toEqual({ ok: false, grund: 'Diesen Vorschlag gibt es nicht mehr.' });
    expect(w.angewendet).toHaveLength(1);
    expect(g.gesehen()[0].geaendert).toEqual(['V1 bestätigt']);
  });

  it('Gegenprobe: verworfen heißt nicht angewendet', async () => {
    const w = welt({}, [vorschlag, sagt('Vorschlag gemacht.')]);
    const g = await bereit(w);
    await g.fragen(`Mach die Anrede an ${NAME} höflicher.`);
    expect(g.verwerfen('V1')?.stand).toBe('verworfen');
    expect((await g.bestaetigen('V1')).ok).toBe(false);
    expect(w.angewendet).toEqual([]);
  });

  it('meldet, wenn das Anwenden nicht geht, und lässt die Karte offen', async () => {
    const kaputt = welt(
      {
        dokument: {
          programm: () => 'text',
          dokumentName: () => 'x.docx',
          istMarkiert: () => true,
          dokumentTeile: () => ({ programm: 'text', teile: [] }),
          markierung: () => ({ programm: 'text', teile: [] }),
          bereich: () => ({ teile: [] }),
          vorschlagPruefen: () => ({ ok: true }),
          anwenden: async () => {
            throw new Error('Es ist nichts markiert.');
          },
        },
      },
      [ruft('text_vorschlagen', { stelle: 'ans_ende', text: 'Gruß' }), sagt('ok')],
    );
    const g2 = await bereit(kaputt);
    await g2.fragen('Schreib einen Gruß.');
    expect(await g2.bestaetigen('V1')).toEqual({ ok: false, grund: 'Es ist nichts markiert.' });
    expect(g2.karte('V1')?.stand).toBe('offen');
  });

  it('baut für jede Art von Vorschlag eine Karte mit einem Knopf', () => {
    const arten: Vorschlag[] = [
      { nr: 'V1', art: 'text', stelle: 'ans_ende', text: 'x' },
      { nr: 'V2', art: 'zellen', zellen: Array.from({ length: 14 }, (_, i) => ({ zelle: `A${i + 1}`, eintrag: '1' })) },
      { nr: 'V3', art: 'hervorheben', suche: 'M', wie: 'wortanfang', hervorhebung: 'markieren', stellen: 11 },
      { nr: 'V4', art: 'kommentar', text: 'x' },
      { nr: 'V5', art: 'folientext', folie: 2, text: 'x' },
    ];
    const karten = arten.map(karteVon);
    expect(karten.map((k) => k.knopf)).toEqual([
      'Ans Ende setzen',
      'Eintragen',
      'Gelb markieren',
      'Kommentar anlegen',
      'Einfügen',
    ]);
    expect(karten[1].zeilen).toHaveLength(13);
    expect(karten[1].zeilen[12]).toEqual(['…', 'und 2 weitere Zellen']);
    expect(karten[2].zeilen).toEqual([
      ['Suche', '„M“ (Wortanfang)'],
      ['Stellen', '11'],
    ]);
    expect(karten[4].kopf).toBe('Textfeld · Folie 2');
  });
});

describe('Wer ist wer?, Freigaben, Kopierweg, Profil', () => {
  it('zeigt die Zuordnung des Gesprächs nur auf dem Gerät', async () => {
    const w = welt();
    const g = await bereit(w);
    await g.fragen(`Schreib an ${NAME}.`);
    const wer = g.werIstWer();
    expect(wer).toHaveLength(1);
    expect(wer[0].wert).toBe(NAME);
    expect(g.hinter(wer[0].token)).toBe(NAME);
    expect(g.gesehen()[0].schritte[0].hinaus).toContain(wer[0].token);
    expect(g.gesehen()[0].schritte[0].hinaus).not.toContain('Testfeld');
  });

  it('gibt „darf die KI sehen“ nur dem direkten Weg, nicht dem Kopierweg', async () => {
    const w = welt();
    const g = await bereit(w);
    w.b.frei.setzen(NAME, true);
    await g.fragen(`Schreib an ${NAME}.`);
    expect(w.merk.frei.at(-1)).toEqual([NAME]);
    expect(w.hinaus()).toContain(NAME);
    const k = await w.b.kopie.auftrag(`Schreib an ${NAME}.`, true, false);
    expect(w.merk.frei.at(-1)).toEqual([]);
    expect(k.ok && k.text).not.toContain('Testfeld');
    // Gegenprobe: zurückgenommen gilt es auch direkt nicht mehr.
    expect(w.b.frei.setzen(NAME, false)).toEqual([]);
  });

  it('bereitet den Kopierweg mit der Markierung vor und setzt die Angaben zurück', async () => {
    const w = welt();
    const k = await w.b.kopie.auftrag('Mach das höflicher.', true);
    expect(k.ok).toBe(true);
    if (!k.ok) return;
    expect(k.text).toContain('Markierter Text:\nLiebe ⟦NAME-');
    expect(k.text).toContain('Hinweis: Namen und Nummern sind durch Platzhalter');
    expect(k.text).not.toContain('Testfeld');
    const token = k.text.match(/⟦NAME-\d+⟧/)![0];
    expect((await w.b.kopie.zurueck(`Sehr geehrte ${token},`)).text).toBe(`Sehr geehrte ${NAME},`);
    // Gegenprobe: offen bleibt der Text, wie er ist.
    const offen = await w.b.kopie.auftrag('Mach das höflicher.', false);
    expect(offen.ok && offen.text).toContain(`Liebe ${NAME}`);
  });

  it('kopiert ohne Maske nichts durch die Maske', async () => {
    const w = welt({ maske: async () => null });
    const k = await w.b.kopie.auftrag('Mach das höflicher.', true);
    expect(k).toEqual({
      ok: false,
      grund: 'Die Maske ist in dieser Fassung noch nicht eingebaut. So wird nichts kopiert.',
    });
  });

  it('legt „Meine Angaben“ verschlossen ab und gibt sie der Maske', async () => {
    const w = welt();
    expect(await w.b.profil.anlegen('ich', '  Erik   Beispielmann ', ['Musterweg 12', 'x'])).toEqual({ ok: true });
    expect(w.speicher.alles()).not.toContain('Beispielmann');
    const p = await w.b.profil.lesen();
    expect(p.da).toBe(true);
    expect(p.zeilen).toMatchObject([
      { art: 'ich', anzeige: 'Erik Beispielmann', schreibweisen: ['Musterweg 12'], frei: false },
    ]);
    const g = await bereit(w);
    await g.fragen('Hallo');
    // Dazu der Name, den erst das offene Dokument verrät (er gilt auch für die Frage).
    expect(w.merk.profile.at(-1)).toEqual(['Erik Beispielmann', 'Musterweg 12', NAME]);
    expect(await w.b.profil.entfernen(p.zeilen[0].id)).toBe(true);
    expect((await w.b.profil.lesen()).zeilen).toEqual([]);
    expect((await w.b.profil.anlegen('ich', 'x', [])).ok).toBe(false);
  });
  it('lassen sie sich nicht öffnen, geht nichts hinaus und nichts wird still überschrieben (Befund HS-WPP, 23.12.2026)', async () => {
    const w = welt();
    await w.b.profil.anlegen('ich', 'Erik Beispielmann', []);
    const g = await bereit(w);
    // Das Geheimnis des Geräts fehlt, der Schlüssel zum Anbieter ist neu eingetragen.
    w.speicher.setItem('fb-ki-geraet-v1', JSON.stringify('b'.repeat(64)));
    await bereit(w);
    const r = await g.fragen('Hallo');
    expect([r.ende, r.meldung]).toEqual(['fehler', PROFIL_ZU]);
    expect(w.bitten).toEqual([]);
    expect(await w.b.kopie.auftrag('Hallo', true)).toEqual({ ok: false, grund: PROFIL_ZU });
    expect(await w.b.profil.lesen()).toMatchObject({ da: true, zu: true, zeilen: [] });
    expect(await w.b.profil.anlegen('ich', 'Ida Osterloh', [])).toEqual({ ok: false, grund: PROFIL_ZU });
    // Gegenprobe: beiseitegelegt, dann geht es weiter.
    expect(w.b.profil.neuAnfangen()).toBe(true);
    expect(await w.b.profil.anlegen('ich', 'Ida Osterloh', [])).toEqual({ ok: true });
    expect((await g.fragen('Hallo')).ende).toBe('fertig');
  });
  it('Beiseitegelegtes geht nie verloren: es kommt zurück, sobald es sich lesen lässt, ohne Doppelte', async () => {
    const w = welt();
    const namen = async () => (await w.b.profil.lesen()).zeilen.map((z) => z.anzeige);
    await w.b.profil.anlegen('ich', 'Erik Beispielmann', ['Musterweg 12']);
    await w.b.profil.anlegen('familie', 'Ida Osterloh', []);
    const echt = w.speicher.getItem('fb-ki-geraet-v1')!;
    // Das Geheimnis fehlt nur vorübergehend: kommt es zurück, ist alles wieder da.
    w.speicher.removeItem('fb-ki-geraet-v1');
    expect((await w.b.profil.lesen()).zu).toBe(true);
    w.speicher.setItem('fb-ki-geraet-v1', echt);
    expect(await namen()).toEqual(['Erik Beispielmann', 'Ida Osterloh']);
    // Beiseitegelegt bleibt die Kopie verschlossen liegen; ein zweites Mal Beiseitelegen löscht nichts.
    w.speicher.setItem('fb-ki-geraet-v1', JSON.stringify('b'.repeat(64)));
    expect(w.b.profil.neuAnfangen()).toBe(true);
    expect(w.b.profil.neuAnfangen()).toBe(true);
    expect(w.speicher.alles()).not.toContain('Beispielmann');
    expect(await w.b.profil.lesen()).toMatchObject({ kopie: false, zeilen: [] });
    expect((await w.b.profil.zurueckholen()).ok).toBe(false);
    // Ab hier passt das Geheimnis wieder.
    w.speicher.setItem('fb-ki-geraet-v1', echt);
    await w.b.profil.anlegen('familie', 'Ida Osterloh', []);
    expect((await w.b.profil.lesen()).kopie).toBe(true);
    expect(await w.b.profil.zurueckholen()).toEqual({ ok: true });
    expect(await namen()).toEqual(['Ida Osterloh', 'Erik Beispielmann']);
    expect((await w.b.profil.lesen()).kopie).toBe(false);
  });
  it('die alte Kopie lässt sich löschen, die jetzigen Angaben bleiben', async () => {
    const w = welt();
    await w.b.profil.anlegen('ich', 'Erik Beispielmann', []);
    w.speicher.setItem('fb-ki-geraet-v1', JSON.stringify('b'.repeat(64)));
    w.b.profil.neuAnfangen();
    await w.b.profil.anlegen('ich', 'Ida Osterloh', []);
    expect(await w.b.profil.lesen()).toMatchObject({ kopie: false, alteKopien: 1 });
    expect(w.b.profil.kopienLoeschen()).toBe(true);
    expect(w.speicher.getItem('fb-ki-profil-kopie-v1')).toBeNull();
    expect(await w.b.profil.lesen()).toMatchObject({ alteKopien: 0, zeilen: [{ anzeige: 'Ida Osterloh' }] });
  });
  it('lässt sich keine Kopie ablegen, bleibt alles, wie es ist', async () => {
    const speicher = lager();
    const setItem = (k: string, v: string) => {
      if (k === 'fb-ki-profil-kopie-v1') throw new Error('voll');
      speicher.setItem(k, v);
    };
    const w = welt({ speicher: { ...speicher, setItem } });
    await w.b.profil.anlegen('ich', 'Erik Beispielmann', []);
    expect(w.b.profil.neuAnfangen()).toBe(false);
    expect((await w.b.profil.lesen()).zeilen).toHaveLength(1);
  });
  it('fragt in einer Sprache ohne Maskenregeln, einmal je Gespräch; ohne Ja geht nichts hinaus', async () => {
    const satz = 'Geachte heer, de rekening van deze maand is nog niet betaald en wij wachten op het geld van uw bank.';
    const w = welt({}, [sagt('Ja.'), sagt('Ja.'), sagt('Ja.')]);
    const g = await bereit(w);
    expect(await g.fragen(satz)).toMatchObject({
      ende: 'fehler',
      meldung: expect.stringContaining('In dieser Sprache'),
    });
    expect((await g.fragen(satz, { sprache: async () => false })).ende).toBe('fehler');
    expect(w.bitten).toEqual([]);
    const ja = vi.fn(async () => true);
    expect((await g.fragen(satz, { sprache: ja })).ende).toBe('fertig');
    expect((await g.fragen(satz, { sprache: ja })).ende).toBe('fertig');
    expect(ja).toHaveBeenCalledTimes(1);
    expect((await w.b.kopie.auftrag(satz, true, false)).ok).toBe(false);
    expect((await w.b.kopie.auftrag(satz, true, false, () => true)).ok).toBe(true);
    // Gegenprobe: ein deutscher Text fragt nie.
    const nie = vi.fn(async () => false);
    expect((await (await bereit(w)).fragen('Wann ist der Termin?', { sprache: nie })).ende).toBe('fertig');
    expect(nie).not.toHaveBeenCalled();
  });
});

describe('Offenes Dokument abwählen', () => {
  it('liest dann nichts und nimmt keinen Vorschlag an', async () => {
    const w = welt({}, [
      antwort(
        [
          { type: 'tool_use', id: 'r1', name: 'dokument_lesen', input: {} },
          { type: 'tool_use', id: 'r2', name: 'text_vorschlagen', input: { stelle: 'ans_ende', text: 'x' } },
        ],
        'tool_use',
      ),
      sagt('Das Dokument ist abgewählt.'),
    ]);
    const g = await bereit(w);
    const r = await g.fragen('Was steht im Brief?', { ohneDokument: true });
    expect(w.hinaus()).not.toContain('Heizkosten');
    expect(w.hinaus()).not.toContain('Brief an');
    expect(w.hinaus()).toContain('die Person hat das offene Dokument für diese Frage abgewählt');
    expect(r.karten).toEqual([]);
  });
});
