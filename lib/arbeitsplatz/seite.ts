/**
 * Familienbüro Pro: Karte „Arbeitsplatz und Backup“ auf der Einstellungsseite (sprache.html, Zahnrad der Startseite).
 * Ein Arbeitsplatz, zwei Fragen (Klaus 03.12.2026): nur zwei Fragen, je ein Knopf „Speicher wählen“, nie ein Ordner.
 * Erklärungen hinter ⓘ (anfangs zu), keine Kästen im Kasten: eine Zeile der Einstellungsliste mit Zustand, Hinweise als ruhige Marke.
 */
import { abschnitt, type Zustand } from '../einstellungen-liste';
import { L } from '../sprache/erkennung';
import type { Ergebnis } from './abgleich';
import { arbeitsplatzEinrichten, backupEinrichten, einlesen, sichern, stand, umziehen, type Stand } from './index';

const esc = (t: unknown): string =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/** Kennungen aus Plugin und Web-Teil als Satz. */
export function fehlerSatz(e: unknown): string {
  const k = String((e as { code?: string; message?: string })?.code || (e as Error)?.message || e);
  if (/ABGEBROCHEN|AbortError|aborted/i.test(k)) return '';
  if (k.includes('FB_SPEICHER_WAEHLEN'))
    return L(
      'Bitte den Speicher wählen, nicht einen Ordner darin.',
      'Please choose the storage, not a folder inside it.',
    );
  if (k.includes('FB_TRESOR_MEHRERE'))
    return L(
      'Dort liegen mehrere Tresore. Bitte den Tresor-Ordner selbst wählen.',
      'There are several vaults. Please choose the vault folder itself.',
    );
  if (k.includes('FB_BACKUP_IM_TRESOR'))
    return L(
      'Das Backup gehört nicht in den Tresor. Bitte einen anderen Speicher wählen.',
      'The backup does not belong in the vault. Please choose another storage.',
    );
  if (k.includes('FB_NAME_BELEGT'))
    return L('Dort liegt eine Datei mit dem Namen des Ordners.', 'A file there has the folder’s name.');
  return L('Der Speicher ist nicht erreichbar.', 'The storage cannot be reached.');
}

export function ergebnisSatz(e: Ergebnis): string {
  const teile = [L(`${e.neu} neu`, `${e.neu} new`), L(`${e.schon} schon da`, `${e.schon} already there`)];
  if (e.umbenannt) teile.push(L(`${e.umbenannt} mit neuem Namen`, `${e.umbenannt} renamed`));
  if (e.fehler.length)
    teile.push(L(`${e.fehler.length} nicht geprüft angekommen`, `${e.fehler.length} failed the check`));
  return teile.join(' · ');
}

/** Kurzer Zustand der Zeile: rot nur, wo ein Schritt fehlt; ohne Android ist die Wahl freiwillig (dann grau). */
export function zustandVon(s: Stand): Zustand {
  const a = s.arbeit;
  const b = s.backup;
  const offen = (text: string): Zustand => ({ text, art: 'offen' });
  if (!a)
    return s.art === 'android'
      ? offen(L('Speicher?', 'Storage?'))
      : { text: L('nicht gewählt', 'not chosen'), art: 'neutral' };
  if (!a.erreichbar) return offen(L('Speicher fehlt?', 'Storage missing?'));
  if (s.art === 'android' && (s.altDateien > 0 || !a.aktiv)) return offen(L('Umzug?', 'Move?'));
  if (!b) return offen('Backup?');
  if (s.gleicherDatentraeger) return offen(L('Datenträger?', 'Same drive?'));
  if (!b.erreichbar) return { text: L('Backup fern', 'Backup away'), art: 'neutral' };
  return { text: L('eingerichtet ✓', 'set up ✓'), art: 'gut' };
}

export interface Karte {
  zeichne(): Promise<void>;
  stand(): Stand | null;
}

export async function karteAufbauen(
  wurzel: HTMLElement,
  melde: (satz: string) => void,
  scope: object = globalThis,
): Promise<Karte> {
  let s: Stand | null = null;
  let laeuft = '';
  const offen = new Set<string>();
  const info = (id: string): string =>
    `<button class="info-knopf" data-ap="info" data-id="${id}" aria-expanded="${offen.has(id)}" aria-label="${esc(L('Erklärung', 'Explanation'))}" title="${esc(L('Erklärung', 'Explanation'))}">i</button>`;
  const infoText = (id: string, text: string): string => (offen.has(id) ? `<p class="info-text">${esc(text)}</p>` : '');
  const knopf = (a: string, text: string, hell = true, aus = false): string =>
    `<button class="knopf${hell ? ' hell' : ''}" data-ap="${a}" ${aus || laeuft ? 'disabled' : ''}>${esc(laeuft === a ? '…' : text)}</button>`;
  const datum = (ms: number): string =>
    new Date(ms).toLocaleString(L('de-DE', 'en-GB'), { dateStyle: 'medium', timeStyle: 'short' });

  async function zeichne(): Promise<void> {
    s = await stand(scope).catch(() => null);
    if (!s || s.art === 'keins') {
      wurzel.hidden = true;
      wurzel.innerHTML = '';
      return;
    }
    wurzel.hidden = false;
    const a = s.arbeit;
    const b = s.backup;
    const android = s.art === 'android';
    const arbeitUnter = !a
      ? L('nicht gewählt', 'not chosen')
      : `${a.anzeige}${!a.erreichbar ? ` · ${L('nicht erreichbar', 'not reachable')}` : ''}`;
    const umzug =
      android && (s.altDateien > 0 || (a && !a.aktiv))
        ? `<div class="zeile" id="ap-umzug"><span><em class="marke warn">${esc(
            s.altDateien > 0
              ? L(
                  `${s.altDateien} Dokumente liegen noch unter Dokumente/Familienbuero`,
                  `${s.altDateien} documents are still in Documents/Familienbuero`,
                )
              : L('Noch nicht umgezogen', 'Not moved yet'),
          )}</em></span><span class="knoepfe">${knopf('umziehen', L('In den Tresor umziehen', 'Move into the vault'), false)}</span></div>`
        : '';
    const backupUnter = !b
      ? L('nicht gewählt', 'not chosen')
      : `${b.anzeige}${!b.erreichbar ? ` · ${L('nicht erreichbar', 'not reachable')}` : ''}${
          s.zuletzt ? ` · ${L('zuletzt', 'last')} ${datum(s.zuletzt)}` : ''
        }`;
    const gleich = s.gleicherDatentraeger
      ? `<div class="zeile" id="ap-gleich"><span><em class="marke warn">${esc(
          L('Gleicher Datenträger wie der Arbeitsplatz', 'Same drive as the workplace'),
        )}</em></span></div>`
      : '';
    const bereit = !!a && !!b && (!android || !!a.aktiv);
    const inhalt = `${infoText(
      'regel',
      L(
        'Ein Gerät, ein Arbeitsplatz. Jede Kopie auf einem anderen Datenträger. Von Gerät zu Gerät über das Backup. Du wählst nur den Speicher, die Ordner legt die App selbst an.',
        'One device, one workplace. Every copy on another drive. From device to device via the backup. You only choose the storage; the app creates the folders itself.',
      ),
    )}
<div class="zeile" id="ap-arbeit"><span>${esc(L('Wo arbeitest du?', 'Where do you work?'))} ${info('arbeit')}<small>${esc(arbeitUnter)}</small></span><span class="knoepfe">${knopf('arbeit', L('Speicher wählen', 'Choose storage'), !!a)}</span></div>
${infoText(
  'arbeit',
  L(
    'SD-Karte oder Gerätespeicher. Die App findet den gemeinsamen Pro-Tresor oder legt Family_Projekt_de an und speichert ihre Dokumente darin im Ordner Familienbuero. Ein früherer Ort wird kopiert und geprüft; erst dann wird umgestellt, der frühere Ordner bleibt.',
    'SD card or device storage. The app finds the shared Pro vault or creates Family_Projekt_de and saves its documents there in the folder Familienbuero. An earlier location is copied and checked before switching; the earlier folder stays.',
  ),
)}
${umzug}
<div class="zeile" id="ap-backup"><span>${esc(L('Wohin sicherst du?', 'Where do you back up?'))} ${info('backup')}<small>${esc(backupUnter)}</small></span><span class="knoepfe">${knopf('backup', L('Speicher wählen', 'Choose storage'), !!b, !a)}</span></div>
${infoText(
  'backup',
  L(
    'Ein anderer Datenträger: SSD, Festplatte, USB-Stick oder eine andere Karte. Die App legt dort Familienbuero-Backup an. Sichern und Einlesen ergänzen nur: dieselbe Datei kommt nie doppelt, nichts wird überschrieben.' +
      (android
        ? ' Steckt der Datenträger, sichert die App nach dem Speichern höchstens einmal am Tag von selbst.'
        : ''),
    'Another drive: SSD, hard disk, USB stick or another card. The app creates Familienbuero-Backup there. Backing up and reading back only add: the same file never appears twice, nothing is overwritten.' +
      (android ? ' When the drive is attached, the app backs up by itself after saving, at most once a day.' : ''),
  ),
)}
${gleich}
<div class="zeile" id="ap-los"><span></span><span class="knoepfe">${knopf('sichern', L('Jetzt sichern', 'Back up now'), false, !bereit)}${knopf('einlesen', L('Backup einlesen', 'Read backup'), true, !bereit)}</span></div>`;
    wurzel.innerHTML = abschnitt(
      'arbeitsplatz',
      L('Arbeitsplatz und Backup', 'Workplace and backup'),
      zustandVon(s),
      info('regel'),
      inhalt,
    );
  }

  const tun: Record<string, (b: HTMLElement) => Promise<void>> = {
    info: async (b) => {
      const id = b.dataset.id!;
      if (offen.has(id)) offen.delete(id);
      else offen.add(id);
      await zeichne();
    },
    arbeit: async () => {
      const r = await arbeitsplatzEinrichten(scope);
      if (r.umzug && !r.umzug.aktiv) melde(ergebnisSatz(r.umzug));
      else melde(`${L('Arbeitsplatz', 'Workplace')}: ${r.anzeige}${r.umzug ? ` · ${ergebnisSatz(r.umzug)}` : ''}`);
    },
    umziehen: async () => {
      const z = s?.arbeit ? await umziehen(scope) : (await arbeitsplatzEinrichten(scope)).umzug;
      if (z) melde(ergebnisSatz(z));
    },
    backup: async () => {
      const r = await backupEinrichten(scope);
      melde(`${L('Backup', 'Backup')}: ${r.anzeige}`);
    },
    sichern: async () => melde(ergebnisSatz(await sichern(scope))),
    einlesen: async () => melde(ergebnisSatz(await einlesen(scope))),
  };
  wurzel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ap]');
    if (!b || (b as HTMLButtonElement).disabled) return;
    const a = b.dataset.ap!;
    if (a !== 'info') {
      laeuft = a;
      void zeichne();
    }
    void (async () => {
      try {
        await tun[a]?.(b);
      } catch (err) {
        const satz = fehlerSatz(err);
        if (satz) melde(satz);
      } finally {
        if (a !== 'info') {
          laeuft = '';
          await zeichne();
        }
      }
    })();
  });
  await zeichne();
  return { zeichne, stand: () => s };
}
