// Familienbüro Pro: Co-Pilot · der Einstieg auf der Editor-Seite (✦-Knopf). Klein und ohne Abhängigkeiten: Fenster, Kern,
// Maske und Netzweg werden erst beim ersten Tipp geladen, damit der Editor so schnell startet wie bisher.
// Bei deutscher Oberfläche ist der Co-Pilot der EINZIGE KI-Eingang (Klaus 01.12.2026, Frage 0): der Assistent der Vorlage sendet
// ohne Maske und tritt darum zurück. In jeder anderen Sprache ist er in der veröffentlichten App gesperrt (`assistentGesperrt`).
// Der Knopf steht nur, solange Schreibprogramm, Tabelle oder Folien offen sind – nicht im PDF-Betrachter des Kerns.

const KNOPF_ORT = 'fb-ki-knopf-v1',
  EINST = 'fb-ki-einst-v1';

/** Trägt diese Ausgabe die Marke der veröffentlichten App? Dann gibt es den Assistenten der Vorlage nicht: er sendet ohne Maske. */
export const assistentGesperrt = (doc: Document = document) =>
  Boolean(doc.querySelector('meta[name="fb-assistent"][content="gesperrt"]'));

/** Welches Programm im Rahmen offen ist (ohne den Rest des Co-Piloten zu laden). */
function programmOffen(doc: Document): boolean {
  const f = doc.querySelector<HTMLIFrameElement>('iframe[name="frameEditor"]');
  try {
    const pfad = f?.contentWindow?.location?.pathname || '';
    return /\/(documenteditor|spreadsheeteditor|presentationeditor)\//.test(pfad);
  } catch {
    return false;
  }
}
const knopfAus = (win: Window) => {
  try {
    return (JSON.parse(win.localStorage.getItem(EINST) || 'null') as { knopfAus?: boolean } | null)?.knopfAus === true;
  } catch {
    return false;
  }
};

export function copilotEinstieg(doc: Document = document) {
  const win = doc.defaultView!;
  let fenster: { auf(): Promise<void>; zu(): void; readonly zustand: { auf: boolean } } | null = null,
    laden: Promise<void> | null = null,
    gewuenscht = false,
    knopf: HTMLButtonElement | null = null;

  async function holen() {
    laden ||= (async () => {
      const [{ fenster: bauen }, { bruecke }, dokument, { maskeLaden }, { boteFuer }, { isNativeShell }] =
        await Promise.all([
          import('./fenster'),
          import('./bruecke'),
          import('./dokument'),
          import('./maske-anschluss'),
          import('./bote'),
          import('../offline-worker-control'),
        ]);
      const K = bruecke({
        speicher: win.localStorage,
        sitzung: win.sessionStorage,
        // In der Android- und der Windows-App gehört der Speicher allein dem Familienbüro; im Browser teilt es die Adresse.
        dauerhaft: isNativeShell(win),
        maske: maskeLaden,
        pruefliste: async () => {
          const w = win as Window & { PrueferMail?: unknown };
          if (!w.PrueferMail)
            await new Promise<void>((ok) => {
              const s = doc.createElement('script');
              s.src = new URL('workflow-pdf/assets/pruefer-mail.js', doc.baseURI).href;
              s.onload = () => ok();
              s.onerror = () => ok();
              doc.head.appendChild(s);
            });
          return w.PrueferMail || null;
        },
        bote: boteFuer,
        dokument,
      });
      fenster = bauen({
        bruecke: K,
        doc,
        beiZu: () => {
          gewuenscht = false;
          zeigen();
        },
      });
    })();
    try {
      await laden;
    } catch (e) {
      laden = null;
      throw e;
    }
  }
  async function auf() {
    gewuenscht = true;
    zeigen();
    try {
      await holen();
      await fenster!.auf();
    } catch {
      gewuenscht = false;
      zeigen();
    }
  }
  function zeigen() {
    if (!knopf) bauen();
    const weg = gewuenscht || Boolean(fenster?.zustand.auf) || knopfAus(win) || !programmOffen(doc);
    // Der Knopf trägt `display` im eigenen Stil; `hidden` allein würde ihn nicht verbergen.
    knopf!.hidden = weg;
    knopf!.style.display = weg ? 'none' : 'grid';
  }
  function bauen() {
    const b = doc.createElement('button');
    knopf = b;
    b.id = 'cp-stern';
    b.className = 'cp-stern';
    b.type = 'button';
    b.textContent = '✦';
    b.setAttribute('aria-label', 'Mit KI arbeiten');
    b.title = 'Mit KI arbeiten';
    // Der Stil des Knopfs steht hier selbst: das Fenster (mit dem übrigen Stil) wird erst beim Tipp geladen.
    b.style.cssText =
      'position:fixed;z-index:10040;right:calc(14px + env(safe-area-inset-right,0px));bottom:calc(44px + env(safe-area-inset-bottom,0px));width:52px;height:52px;border-radius:50%;display:grid;place-items:center;color:#fff;font-size:24px;line-height:1;touch-action:none;background:radial-gradient(circle at 32% 28%,#2f8f9a,#0b3154 72%);box-shadow:0 8px 22px rgba(11,49,84,.4),inset 0 1px 0 rgba(255,255,255,.35);border:0;cursor:pointer';
    // Der Knopf lässt sich versetzen; Ziehen öffnet nichts.
    let zug: null | { sx: number; sy: number; x: number; y: number; weit: boolean } = null,
      gezogen = 0;
    try {
      const ort = JSON.parse(win.localStorage.getItem(KNOPF_ORT) || 'null') as { x?: number; y?: number } | null;
      if (ort && Number.isFinite(ort.x) && Number.isFinite(ort.y))
        b.style.transform = `translate(${ort.x}px,${ort.y}px)`;
    } catch {
      /* ohne gemerkten Ort */
    }
    const versatz = () => {
      const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(b.style.transform);
      return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 0, y: 0 };
    };
    b.addEventListener('pointerdown', (ev) => {
      zug = { sx: ev.clientX, sy: ev.clientY, ...versatz(), weit: false };
      try {
        b.setPointerCapture(ev.pointerId);
      } catch {
        /* ohne Fang */
      }
    });
    b.addEventListener('pointermove', (ev) => {
      if (!zug) return;
      const dx = ev.clientX - zug.sx,
        dy = ev.clientY - zug.sy;
      if (!zug.weit && Math.hypot(dx, dy) < 8) return;
      zug.weit = true;
      b.style.transform = 'translate(0,0)';
      const r = b.getBoundingClientRect();
      const x = Math.min(Math.max(zug.x + dx, 4 - r.left), win.innerWidth - 4 - r.right),
        y = Math.min(Math.max(zug.y + dy, 4 - r.top), win.innerHeight - 4 - r.bottom);
      b.style.transform = `translate(${x}px,${y}px)`;
    });
    const los = () => {
      if (!zug) return;
      if (zug.weit) {
        try {
          win.localStorage.setItem(KNOPF_ORT, JSON.stringify(versatz()));
        } catch {
          /* nur Komfort */
        }
        gezogen = Date.now();
      }
      zug = null;
    };
    b.addEventListener('pointerup', los);
    b.addEventListener('pointercancel', los);
    b.addEventListener('click', () => {
      if (Date.now() - gezogen < 400) return;
      void auf();
    });
    doc.body.appendChild(b);
  }

  // Der Knopf folgt dem, was im Rahmen offen ist (neues Dokument, PDF-Betrachter, Startfläche). Eine Abfrage je Sekunde
  // kostet nichts Messbares und braucht keinen Eingriff in den Editor.
  zeigen();
  win.setInterval(zeigen, 1000);

  return {
    /** Für die Wege der Vorlage, die den Assistenten öffnen (Leiste, `agent:toggle`): sie öffnen hier den Co-Piloten. */
    toggle() {
      if (fenster?.zustand.auf) {
        fenster.zu();
      } else void auf();
    },
    auf,
  };
}
