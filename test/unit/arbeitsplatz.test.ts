// Familienbüro Pro: Ein Arbeitsplatz, zwei Fragen (Klaus 03.12.2026). Abgleich ohne Doppelungen, Tresor-Regel, Umzug erst nach
// Prüfung, Speichern im Arbeitsplatz, Auto-Backup, Android-Einbau mit Freigaben-Prüfung. Gegenproben stehen je daneben.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// @ts-expect-error -- reines Node-Skript ohne Typen
import { einbauen, FREIGABE_ALT } from '../../handy/plugins-einbauen.mjs';
import {
  ARBEIT,
  BACKUP,
  FAMILY,
  ZULETZT_SCHLUESSEL,
  abgleichPlan,
  abgleichen,
  backupErlaubt,
  backupFaellig,
  freierName,
  sha256,
  tresorRegel,
  type Datei,
  type Ort,
} from '../../lib/arbeitsplatz/abgleich';
import { ausBase64, zuBase64 } from '../../lib/arbeitsplatz/android';
import { autoBackup, einlesen, sichern, stand, umziehen } from '../../lib/arbeitsplatz/index';
import { arbeitsplatzWaehlen, backupWaehlen, ordnerOrt, type OrdnerGriff } from '../../lib/arbeitsplatz/web';
import { saveInAndroidShell } from '../../lib/save-target';

const enc = (t: string) => new TextEncoder().encode(t);
const hex = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** Ein Ort im Speicher; falsch = schreibt anders, als er zurückliest (für die Prüfung). */
function speicherOrt(start: Record<string, string> = {}, falsch = false) {
  const d = new Map<string, Uint8Array>(Object.entries(start).map(([k, v]) => [k, enc(v)]));
  const ort: Ort = {
    liste: async () => [...d].map(([name, b]) => ({ name, sha256: hex(b) })),
    lesen: async (n) => {
      const b = d.get(n);
      if (!b) throw new Error('fehlt');
      return b;
    },
    schreiben: async (n, b, ueber) => {
      if (d.has(n) && !ueber) throw new Error('FB_DATEI_DA');
      d.set(n, falsch ? enc('kaputt') : b);
      return { sha256: hex(d.get(n)!) };
    },
  };
  return { ort, d, text: (n: string) => new TextDecoder().decode(d.get(n)) };
}

describe('Abgleich: Kennung ist der Inhalt', () => {
  const D = (name: string, inhalt: string): Datei => ({ name, sha256: hex(enc(inhalt)) });

  it('derselbe Inhalt unter anderem Namen wird nicht doppelt geschrieben', () => {
    const p = abgleichPlan([D('Brief.docx', 'A'), D('Kopie von Brief.docx', 'A')], [D('Alt.docx', 'A')]);
    expect(p.schritte).toEqual([]);
    expect(p.schon).toBe(2);
  });
  it('belegter Name mit anderem Inhalt bekommt „ (2)“, auch bei anderer Schreibung (SD-Karte)', () => {
    const p = abgleichPlan([D('brief.docx', 'neu')], [D('Brief.docx', 'alt'), D('Brief (2).docx', 'älter')]);
    expect(p.schritte.map((s) => s.ziel)).toEqual(['brief (3).docx']);
  });
  it('freierName lässt die Endung stehen', () => {
    expect(freierName('Tabelle.xlsx', new Set(['tabelle.xlsx']))).toBe('Tabelle (2).xlsx');
    expect(freierName('LIESMICH', new Set(['liesmich']))).toBe('LIESMICH (2)');
  });
  it('dreimal dasselbe Backup einlesen ergibt einen Eintrag, nichts wird überschrieben', async () => {
    const ziel = speicherOrt({ 'Brief.docx': 'mein Stand' });
    for (let i = 0; i < 3; i++) {
      const backup = speicherOrt({ 'Brief.docx': 'Stand vom Tablet', 'Plan.xlsx': 'P' });
      await abgleichen(backup.ort, ziel.ort);
    }
    expect([...ziel.d.keys()].sort()).toEqual(['Brief (2).docx', 'Brief.docx', 'Plan.xlsx']);
    expect(ziel.text('Brief.docx')).toBe('mein Stand');
  });
  it('Gegenprobe: ein Ziel, das anders zurückliest, zählt als Fehler, nicht als neu', async () => {
    const e = await abgleichen(speicherOrt({ 'a.docx': 'A' }).ort, speicherOrt({}, true).ort);
    expect(e).toMatchObject({ neu: 0, fehler: ['a.docx'] });
  });
  it('sha256 im Browser = Node', async () => {
    expect(await sha256(enc('Familienbüro'))).toBe(hex(enc('Familienbüro')));
  });
  it('Auto-Backup höchstens einmal am Tag', () => {
    expect(backupFaellig(null)).toBe(true);
    expect(backupFaellig(Date.now() - 3600_000)).toBe(false);
    expect(backupFaellig(Date.now() - 25 * 3600_000)).toBe(true);
  });
});

describe('Tresor-Regel (wie Hauptordner.suchen, am Inhalt)', () => {
  it('ganzer Speicher ohne Tresor → Family_Projekt_de anlegen', () => {
    expect(tresorRegel('', [{ name: 'DCIM', ordner: true }])).toEqual({ art: 'family', pfad: FAMILY });
  });
  it('Tresor mit anderem Namen wird am Kopf gefunden', () => {
    expect(tresorRegel('', [{ name: 'Mein Tresor', ordner: true, tresor: true }])).toEqual({
      art: 'tresor',
      pfad: 'Mein Tresor',
    });
    expect(tresorRegel('Mein Tresor', [{ name: 'tresorordner.json', ordner: false }])).toEqual({
      art: 'tresor',
      pfad: '',
    });
  });
  it('Family_Projekt_de ohne Kopf gilt selbst (keine Verschachtelung)', () => {
    expect(tresorRegel(FAMILY, [{ name: 'Datei-Organizer-Arbeit', ordner: true }])).toEqual({
      art: 'family',
      pfad: '',
    });
  });
  it('ein Fach, der eigene Ordner oder mehrere Tresore werden abgewiesen', () => {
    expect(tresorRegel('Eingang-Familienakte', []).art).toBe('unterordner');
    expect(tresorRegel(ARBEIT, []).art).toBe('unterordner');
    expect(tresorRegel('x', [{ name: 'kennwort-1.json', ordner: false }]).art).toBe('unterordner');
    expect(
      tresorRegel('', [
        { name: 'A', ordner: true, tresor: true },
        { name: 'B', ordner: true, tresor: true },
      ]).art,
    ).toBe('mehrere');
  });
  it('Backup nie im Tresor oder im Arbeitsplatz', () => {
    expect(backupErlaubt('SSD', [])).toBe(true);
    expect(backupErlaubt(FAMILY, [])).toBe(false);
    expect(backupErlaubt('T', [{ name: 'tresorordner.json', ordner: false }])).toBe(false);
    expect(backupErlaubt(ARBEIT, [])).toBe(false);
  });
});

/** Gestellte Android-App: Plugin FbArbeitsplatz und Capacitor-Dateisystem, alles im Speicher. */
function hülle(o: { alt?: Record<string, string>; aktiv?: boolean; backup?: boolean; arbeitFalsch?: boolean } = {}) {
  const orte = {
    arbeit: speicherOrt({}, o.arbeitFalsch),
    backup: speicherOrt(),
    vorher: speicherOrt(),
  };
  const zustand = {
    arbeit: {
      anzeige: 'SD/Family_Projekt_de/Familienbuero',
      ort: 'family',
      datentraeger: 'sd',
      erreichbar: true,
      aktiv: !!o.aktiv,
    },
    backup: o.backup
      ? { anzeige: 'SSD/Familienbuero-Backup', ort: 'backup', datentraeger: 'ssd', erreichbar: true }
      : null,
    vorher: false,
  };
  const alt = new Map(Object.entries(o.alt ?? {}).map(([k, v]) => [k, enc(v)]));
  const FbArbeitsplatz = {
    zustand: vi.fn(async () => structuredClone(zustand)),
    waehlen: vi.fn(),
    aktivieren: vi.fn(async () => {
      zustand.arbeit.aktiv = true;
      return { aktiv: true };
    }),
    liste: vi.fn(async ({ ort }: { ort: keyof typeof orte }) => ({ dateien: await orte[ort].ort.liste() })),
    lesen: vi.fn(async ({ ort, name }: { ort: keyof typeof orte; name: string }) => ({
      daten: zuBase64(await orte[ort].ort.lesen(name)),
    })),
    schreiben: vi.fn(async (a: { ort: keyof typeof orte; name: string; daten: string; ueberschreiben: boolean }) => ({
      name: a.name,
      ...(await orte[a.ort].ort.schreiben(a.name, ausBase64(a.daten), a.ueberschreiben)),
    })),
  };
  const Filesystem = {
    readdir: vi.fn(async () => ({ files: [...alt.keys()].map((name) => ({ name, type: 'file' })) })),
    readFile: vi.fn(async ({ path }: { path: string }) => ({ data: zuBase64(alt.get(path.split('/').pop()!)!) })),
    writeFile: vi.fn(async () => ({ uri: 'file:///x' })),
  };
  const scope = { Capacitor: { isNativePlatform: () => true, Plugins: { FbArbeitsplatz, Filesystem } } };
  return { scope, orte, zustand, FbArbeitsplatz, Filesystem };
}

describe('Android: Umzug erst nach Prüfung, dann speichern im Arbeitsplatz', () => {
  beforeEach(() => localStorage.clear());

  it('kopiert Dokumente/Familienbuero, prüft und stellt erst dann um; der alte Ordner bleibt', async () => {
    const h = hülle({ alt: { 'Brief.docx': 'B', 'Liste.xlsx': 'L' } });
    expect((await stand(h.scope)).altDateien).toBe(2);
    const z = await umziehen(h.scope);
    expect(z).toMatchObject({ neu: 2, aktiv: true, fehler: [] });
    expect(h.FbArbeitsplatz.aktivieren).toHaveBeenCalledTimes(1);
    expect(h.orte.arbeit.text('Brief.docx')).toBe('B');
    expect(h.Filesystem.writeFile).not.toHaveBeenCalled();
    expect((await stand(h.scope)).altDateien).toBe(0);
  });
  it('Gegenprobe: eine Datei kommt nicht geprüft an → nicht umgestellt, Hinweis bleibt', async () => {
    const h = hülle({ alt: { 'Brief.docx': 'B' }, arbeitFalsch: true });
    const z = await umziehen(h.scope);
    expect(z.aktiv).toBe(false);
    expect(h.FbArbeitsplatz.aktivieren).not.toHaveBeenCalled();
    expect((await stand(h.scope)).altDateien).toBe(1);
  });
  it('aktiver Arbeitsplatz: Speichern geht in den Tresor, nicht nach Dokumente', async () => {
    const h = hülle({ aktiv: true });
    const ort = await saveInAndroidShell(new File([enc('X')], 'Brief.docx'), h.scope);
    expect(ort).toBe('SD/Family_Projekt_de/Familienbuero/Brief.docx');
    expect(h.orte.arbeit.text('Brief.docx')).toBe('X');
    expect(h.Filesystem.writeFile).not.toHaveBeenCalled();
  });
  it('Gegenprobe: ohne Umzug speichert die App wie bisher nach Dokumente/Familienbuero', async () => {
    const h = hülle({ aktiv: false });
    expect(await saveInAndroidShell(new File([enc('X')], 'Brief.docx'), h.scope)).toBe(
      'Dokumente/Familienbuero/Brief.docx',
    );
    expect(h.orte.arbeit.d.size).toBe(0);
  });
  it('Sichern, Einlesen ohne Doppelungen und Auto-Backup einmal am Tag', async () => {
    const h = hülle({ aktiv: true, backup: true });
    h.orte.arbeit.d.set('A.docx', enc('A'));
    expect(await sichern(h.scope)).toMatchObject({ neu: 1 });
    expect(Number(localStorage.getItem(ZULETZT_SCHLUESSEL))).toBeGreaterThan(0);
    h.orte.backup.d.set('Vom Laptop.docx', enc('L'));
    expect(await einlesen(h.scope)).toMatchObject({ neu: 1, schon: 1 });
    expect(await einlesen(h.scope)).toMatchObject({ neu: 0, schon: 2 });
    h.orte.arbeit.d.set('B.docx', enc('B'));
    expect(await autoBackup(h.scope)).toBe(false); // heute schon gesichert
    localStorage.setItem(ZULETZT_SCHLUESSEL, String(Date.now() - 25 * 3600_000));
    expect(await autoBackup(h.scope)).toBe(true);
    expect(h.orte.backup.d.has('B.docx')).toBe(true);
  });
  it('Gegenprobe: Backup-Datenträger steckt nicht → kein Auto-Backup, kein Fehler', async () => {
    const h = hülle({ aktiv: true, backup: true });
    h.zustand.backup!.erreichbar = false;
    expect(await autoBackup(h.scope)).toBe(false);
  });
});

/** Gestellte Ordner des Browsers. */
function ordner(name: string, inhalt: Record<string, string | Record<string, unknown>> = {}): OrdnerGriff {
  const kinder = new Map<string, unknown>();
  for (const [k, v] of Object.entries(inhalt)) kinder.set(k, typeof v === 'string' ? enc(v) : ordner(k, v as never));
  const o: OrdnerGriff = {
    kind: 'directory',
    name,
    async *values() {
      for (const [k, v] of kinder)
        yield ArrayBuffer.isView(v) ? ({ kind: 'file', name: k, ...datei(k) } as never) : (v as OrdnerGriff);
    },
    getDirectoryHandle: async (n, opt) => {
      if (!kinder.has(n)) {
        if (!opt?.create) throw new Error('NotFound');
        kinder.set(n, ordner(n));
      }
      return kinder.get(n) as OrdnerGriff;
    },
    getFileHandle: async (n, opt) => {
      if (!kinder.has(n)) {
        if (!opt?.create) throw new Error('NotFound');
        kinder.set(n, new Uint8Array());
      }
      return { kind: 'file', name: n, ...datei(n) };
    },
  };
  function datei(n: string) {
    return {
      getFile: async () => new File([kinder.get(n) as BlobPart], n),
      createWritable: async () => {
        const teile: Uint8Array[] = [];
        return {
          write: async (d: BufferSource | Blob) => void teile.push(new Uint8Array(d as ArrayBuffer)),
          close: async () => void kinder.set(n, teile[0] ?? new Uint8Array()),
        };
      },
    };
  }
  return o;
}

describe('Web-App: Speicher wählen, die App legt die Ordner an', () => {
  it('ohne Tresor: Family_Projekt_de/Familienbuero; mit Tresor: darin', async () => {
    const sd = ordner('SD');
    const g = await arbeitsplatzWaehlen({ showDirectoryPicker: async () => sd });
    expect(g.anzeige).toBe(`SD/${FAMILY}/${ARBEIT}`);
    const mitTresor = ordner('SD', { Tresor: { 'tresorordner.json': '{}' } });
    expect((await arbeitsplatzWaehlen({ showDirectoryPicker: async () => mitTresor })).anzeige).toBe(
      `SD/Tresor/${ARBEIT}`,
    );
  });
  it('Backup in Familienbuero-Backup; Gegenprobe: im Tresor abgewiesen', async () => {
    expect((await backupWaehlen({ showDirectoryPicker: async () => ordner('SSD') })).anzeige).toBe(`SSD/${BACKUP}`);
    await expect(
      backupWaehlen({ showDirectoryPicker: async () => ordner('T', { 'tresorordner.json': '{}' }) }),
    ).rejects.toThrow('FB_BACKUP_IM_TRESOR');
  });
  it('ein Ordner des Browsers schreibt nie über eine vorhandene Datei', async () => {
    const o = ordnerOrt(ordner('B', { 'a.docx': 'A' }));
    await expect(o.schreiben('a.docx', enc('neu'), false)).rejects.toThrow('FB_DATEI_DA');
    expect((await o.schreiben('b.docx', enc('B'), false)).sha256).toBe(hex(enc('B')));
  });
});

describe('Android-Einbau: keine Freigabe zurückgeben, die ein anderer Teil braucht (Fehler aus Private Brain Pro 1.0.67)', () => {
  const appId = 'de.familyprojekt.familienbuero';
  const java = `/p/app/src/main/java/${appId.replaceAll('.', '/')}`;
  const leer = `package ${appId};\n\nimport com.getcapacitor.BridgeActivity;\n\npublic class MainActivity extends BridgeActivity {}\n`;
  const dateien: Record<string, string> = {
    [`${java}/MainActivity.java`]: leer,
    '/p/app/src/main/AndroidManifest.xml':
      '<manifest>\n    <application></application>\n    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>\n',
    '/p/app/build.gradle': 'android {}\n\ndependencies {\n    implementation fileTree()\n}\n',
    '/p/app/src/main/res/xml/file_paths.xml': '<paths>\n</paths>\n',
  };
  const lies = (p: string) => dateien[p] ?? readFileSync(p, 'utf8');

  /** Jede Rückgabe einer Freigabe muss vorher Freigaben.inGebrauch fragen (in derselben Anweisung oder in freigeben()). */
  const ungeschuetzt = (quelle: string): string[] =>
    quelle
      .split('\n')
      .filter((z) => z.includes('releasePersistableUriPermission('))
      .filter(
        (z) =>
          !z.includes('Freigaben.inGebrauch') &&
          !z.includes('try { cr().releasePersistableUriPermission(Uri.parse(uri), RECHTE)'),
      );

  it('alle Java-Dateien: jede releasePersistableUriPermission ist geprüft', () => {
    const r = einbauen('/p', appId, lies).dateien as Record<string, string>;
    const javas = Object.entries(r).filter(([p]) => p.endsWith('.java'));
    expect(javas.length).toBeGreaterThan(15);
    for (const [p, q] of javas) expect(ungeschuetzt(q), p).toEqual([]);
    // freigeben() im Arbeitsplatz fragt selbst
    expect(r[`${java}/ArbeitsplatzPlugin.java`]).toMatch(
      /if \(uri == null \|\| Freigaben\.inGebrauch\(getContext\(\), uri, wer\)\) return;/,
    );
    expect(r[`${java}/ModellAblagePlugin.java`]).toContain(
      '!Freigaben.inGebrauch(getContext(), alt, Freigaben.MODELLABLAGE)',
    );
    expect(r[`${java}/MainActivity.java`]).toContain('registerPlugin(ArbeitsplatzPlugin.class);');
  });
  it('Gegenprobe: die unveränderte Vorlage der Modellablage gibt ungeprüft zurück', () => {
    const vorlage = readFileSync(join('handy', 'vorlagen', 'ModellAblagePlugin.java.vorlage'), 'utf8');
    expect(vorlage).toContain(FREIGABE_ALT);
    expect(ungeschuetzt(vorlage).length).toBe(1);
  });
  it('Gegenprobe: sieht die Stelle in der Vorlage anders aus, bricht der Einbau ab statt zu raten', () => {
    const p = join(process.cwd(), 'handy', 'vorlagen', 'ModellAblagePlugin.java.vorlage');
    const anders = (x: string) =>
      x === p
        ? readFileSync(p, 'utf8').replace(FREIGABE_ALT, FREIGABE_ALT.replace('alt != null', 'alt!=null'))
        : lies(x);
    expect(() => einbauen('/p', appId, anders)).toThrow(/Freigabe in Gebrauch/);
  });
  it('Tresor-Paket byte-gleich nach Pin (Workflow-PDF-Pro); Gegenprobe ein Byte', () => {
    const h = JSON.parse(readFileSync('handy/vorlagen/tresor/HERKUNFT.json', 'utf8')) as {
      dateien: Record<string, string>;
    };
    expect(Object.keys(h.dateien)).toContain('Hauptordner.java');
    for (const [d, sha] of Object.entries(h.dateien))
      expect(hex(readFileSync(join('handy/vorlagen/tresor', d))), d).toBe(sha);
    const r = einbauen('/p', appId, lies).dateien as Record<string, string>;
    expect(hex(enc(r['/p/app/src/main/java/de/familyprojekt/tresor/Hauptordner.java']!))).toBe(
      h.dateien['Hauptordner.java'],
    );
    const b = readFileSync('handy/vorlagen/tresor/Hauptordner.java');
    b[0] = b[0]! ^ 1;
    expect(hex(b)).not.toBe(h.dateien['Hauptordner.java']);
  });
});

afterEach(() => vi.restoreAllMocks());
