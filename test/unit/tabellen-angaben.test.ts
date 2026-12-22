// Familienbüro Pro: persönliche Angaben, die nur die Beschriftung verrät (lib/copilot/tabellen-angaben.ts). Alles erfunden.
import { describe, expect, it } from 'vitest';
import { angabenAusTabelle, angabenAusText } from '../../lib/copilot/tabellen-angaben';

const zellen = (t: string[][]) =>
  t
    .flatMap((z, r) => z.map((text, c) => ({ ort: `${String.fromCharCode(65 + c)}${r + 1}`, text })))
    .filter((x) => x.text);
const absaetze = (t: string[]) => t.map((text, i) => ({ ort: `Absatz ${i + 1}`, text }));

describe('Angaben aus Tabellen', () => {
  it('Kopfzeile über den Spalten', () => {
    const l = angabenAusTabelle(
      zellen([
        ['Mitgliederliste'],
        ['Nachname', 'Vorname', 'geb. am', 'Tel.', 'Beitrag', 'Straße, Nr.'],
        ['Testfeld', 'Mara', '3.5.1980', '0171 2345678', '20,00 €', 'Am Alten Markt 7'],
        ['', '', '', '', '', ''],
        ['Sandmoor', 'Ole', '07.11.1979', '', '20,00 €', ''],
      ]),
    );
    expect(l.sort()).toEqual(
      ['Testfeld', 'Sandmoor', 'Mara', 'Ole', '3.5.1980', '07.11.1979', '0171 2345678', 'Am Alten Markt 7'].sort(),
    );
  });
  it('Beschriftung links, auch mit Lücke und Doppelpunkt; andere Zeilen bleiben lesbar', () => {
    expect(
      angabenAusTabelle(
        zellen([
          ['Name:', '', 'Mara Testfeld'],
          ['Geburtsdatum:', '', '03.05.1980'],
          ['Miete', '', '850,00 €'],
          ['Vermieter', '', 'Hausverwaltung Pustelblume GmbH'],
        ]),
      ),
    ).toEqual(['Mara Testfeld', '03.05.1980']);
  });
  it('Gegenproben: eine Warenliste, eine Haushaltsliste und Beträge sind keine Personen', () => {
    expect(
      angabenAusTabelle(
        zellen([
          ['Name', 'Menge', 'Preis'],
          ['Apfel', '3', '1,20 €'],
        ]),
      ),
    ).toEqual([]);
    expect(
      angabenAusTabelle(
        zellen([
          ['Monat', 'Betrag'],
          ['Januar', '850,00 €'],
        ]),
      ),
    ).toEqual([]);
    expect(angabenAusTabelle(absaetze(['Sehr geehrte Damen und Herren,', 'die Miete steigt.']))).toEqual([]);
  });
  it('Schreibprogramm: Tabellenzellen als Absätze', () => {
    expect(
      angabenAusTabelle(
        absaetze([
          'Teilnehmer:innen',
          'Name',
          'Vorname',
          'Beitrag',
          'Testfeld',
          'Mara',
          '20 €',
          'Sandmoor',
          'Ole',
          '20 €',
        ]),
      ),
    ).toEqual(['Testfeld', 'Mara', 'Sandmoor', 'Ole']);
    expect(angabenAusTabelle(absaetze(['Name', 'Mara Testfeld', 'Wir danken Ihnen.']))).toEqual(['Mara Testfeld']);
  });
  it('als Text: Beschriftung links, Anführungszeichen, und Sätze bleiben Sätze', () => {
    expect(angabenAusText('Miete;850\nName;"Mara Testfeld"\nTelefon;0171 2345678')).toEqual([
      'Mara Testfeld',
      '0171 2345678',
    ]);
    for (const satz of [
      'Bitte Name, Betrag und Datum angeben.\nDanke, Ihre Verwaltung, Abteilung Miete',
      'Die Miete steigt; der Beitrag bleibt.\nWir danken; bis bald',
      'Artikel;Name;Preis\n1;Apfel;1,20',
    ])
      expect(angabenAusText(satz), satz).toEqual([]);
  });
  it('als Text: fehlende Zelle, Leerzeile mittendrin, englische und weitere Köpfe', () => {
    const l = angabenAusText(
      'Name     Vorname   Geburtsdatum   Beitrag\nTestfeld            03.05.1980     20,00 €\n\nSandmoor   Ole   07.11.1979   20,00 €',
    );
    expect(l.sort()).toEqual(['Testfeld', '03.05.1980', 'Sandmoor', 'Ole', '07.11.1979'].sort());
    expect(angabenAusText('First name;Last name;Date of birth\nMara;Testfeld;1980-05-03')).toEqual([
      'Mara',
      'Testfeld',
      '1980-05-03',
    ]);
    for (const k of ['Notfallkontakt', 'Lehrkraft', 'Beschäftigte', 'Verantwortlich', 'Bearbeiter'])
      expect(
        angabenAusTabelle(
          zellen([
            [k, 'Datum'],
            ['Mara Testfeld', '3.11.'],
          ]),
        ),
        k,
      ).toEqual(['Mara Testfeld']);
  });
  it('sehr langer Name in einer Zelle', () => {
    const lang = 'Maria Anna Sofia Elisabeth von und zu Testfeld';
    expect(angabenAusTabelle(zellen([['Name'], [lang]]))).toEqual([lang]);
  });
  it('verdeckt nicht zu viel: Sätze unter „Kunde“ oder „Kinder“, ein Ort neben „Kontakt“, Geräte', () => {
    expect(angabenAusTabelle(zellen([['Kunde'], ['Der Kunde wünscht einen Rückruf am Nachmittag.']]))).toEqual([]);
    expect(angabenAusTabelle(zellen([['Kinder'], ['spielen gern im großen Garten']]))).toEqual([]);
    expect(
      angabenAusTabelle(
        zellen([
          ['Kontakt', 'Ort'],
          ['Hausverwaltung Pustelblume GmbH', 'Kiel'],
        ]),
      ),
    ).toEqual([]);
    expect(
      angabenAusTabelle(
        zellen([
          ['Name', 'Gerät'],
          ['Waschmaschine', 'A1'],
        ]),
      ),
    ).toEqual([]);
  });
});
