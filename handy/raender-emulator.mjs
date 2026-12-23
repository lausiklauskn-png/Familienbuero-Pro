// Familienbüro Pro: Handy-Ränder im Android-Emulator messen (22.12.2026). Läuft nur im Ablauf android.yml mit emulator = ja.
// Hochkant, quer und (Android 12) im freien Fenster, je Startseite und PDF-Teil. Gemessen wird am echten Fenster:
//   - die Seite liegt unter keiner Leiste (Statusleiste, drei Tasten, Fensterleiste) und lässt keine Lücke (nichts doppelt),
//   - env(safe-area-inset-*) ist in der Seite 0.
// Gegenprobe: dieselbe App ohne die Zeile „FensterRaender.anInhalt“ muss unter den Tasten liegen.
//   node raender-emulator.mjs <apk> <apk ohne Baustein> <Ordner für Bilder>
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [apk, gegen, bilder] = process.argv.slice(2);
const APP = 'de.familyprojekt.familienbuero';
const warte = (ms) => new Promise((g) => setTimeout(g, ms));
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28 });
const sh = (...a) => adb('shell', ...a);
const versuch = (f) => {
  try {
    return f();
  } catch (e) {
    return String(e.stdout || e.message);
  }
};
mkdirSync(bilder, { recursive: true });
let rot = 0;
let gruen = 0;
const soll = (gut, was) => {
  console.log(`${gut ? '✓' : '✗ ROT'} ${was}`);
  if (gut) gruen++;
  else rot++;
};
const api = Number(sh('getprop', 'ro.build.version.sdk'));

/** Verbindet sich mit der WebView (nur im Emulator-Bau ist das erlaubt) und führt einen Ausdruck in der Seite aus. */
async function verbinden() {
  for (let i = 0; i < 60; i++) {
    const pid = versuch(() => sh('pidof', APP)).trim();
    if (/^\d+$/.test(pid)) {
      versuch(() => adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`));
      const ziel = await fetch('http://127.0.0.1:9333/json')
        .then((r) => r.json())
        .catch(() => []);
      const s = ziel.find((z) => z.type === 'page' && z.url.startsWith('https://localhost'));
      if (s) {
        const ws = new WebSocket(s.webSocketDebuggerUrl);
        await new Promise((g, n) => ((ws.onopen = g), (ws.onerror = n)));
        let nr = 0;
        const offen = new Map();
        ws.onmessage = (m) => {
          const d = JSON.parse(m.data);
          offen.get(d.id)?.(d);
          offen.delete(d.id);
        };
        const sende = (method, params) =>
          new Promise((g, n) => {
            offen.set(++nr, g);
            ws.send(JSON.stringify({ id: nr, method, params }));
            setTimeout(() => n(new Error(`keine Antwort: ${method}`)), 30000);
          });
        return {
          rechne: async (ausdruck) =>
            (
              await sende('Runtime.evaluate', {
                expression: `(async () => (${ausdruck}))()`,
                awaitPromise: true,
                returnByValue: true,
              })
            ).result?.result?.value,
          zu: () => ws.close(),
        };
      }
    }
    await warte(1000);
  }
  throw new Error('WebView nicht erreichbar');
}

const rechteck = (t) => {
  const [l, o, r, u] = t.match(/-?\d+/g).map(Number);
  return { l, o, r, u };
};
/** Sichtbare Leisten des Bildschirms und die Lage der WebView, alles in Bildpunkten des Geräts. */
function lage(frei) {
  const fenster = sh('dumpsys', 'window');
  const leisten = {};
  for (const m of fenster.matchAll(
    /type=(?:ITYPE_)?(STATUS_BAR|NAVIGATION_BAR|statusBars|navigationBars)\s+frame=(\[-?\d+,-?\d+\]\[-?\d+,-?\d+\])[^\n]*?visible=true/g,
  )) {
    const f = rechteck(m[2]);
    if (f.r > f.l && f.u > f.o) leisten[/STATUS|status/.test(m[1]) ? 'oben' : 'tasten'] = f;
  }
  let xml = '';
  for (let i = 0; i < 6 && !xml.includes('android.webkit.WebView'); i++) {
    versuch(() => sh('uiautomator', 'dump', '/sdcard/lage.xml'));
    xml = versuch(() => sh('cat', '/sdcard/lage.xml'));
  }
  const knoten = [...xml.matchAll(/<node\b[^>]*>/g)].map((m) => m[0]);
  const ort = (k) => rechteck(k.match(/bounds="([^"]*)"/)[1]);
  const web = knoten.find((k) => k.includes('class="android.webkit.WebView"') && k.includes(APP));
  if (frei) {
    const kopf = knoten.filter((k) => /android:id\/(maximize_window|close_window|caption)/.test(k)).map(ort);
    if (kopf.length)
      leisten.fensterleiste = {
        ...kopf[0],
        u: Math.max(...kopf.map((k) => k.u)),
        o: Math.min(...kopf.map((k) => k.o)),
      };
  }
  return { leisten, web: web && ort(web), xml };
}
const SEITE = `(() => { const p = document.createElement('div'); p.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'; document.body.append(p); const s = getComputedStyle(p); const env = [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].join(' '); p.remove(); return { env, b: innerWidth, h: innerHeight, dpr: devicePixelRatio, kachel: Math.min(...[...document.querySelectorAll('.kachel')].map((k) => Math.round(k.getBoundingClientRect().width))), cover: /cover/.test(document.querySelector('meta[name=viewport]')?.content || ''), pfad: location.pathname }; })()`;
const drueber = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.u, b.u) - Math.max(a.o, b.o) > 1;

async function messen(name, { frei = false, quer = false, ohne = false } = {}) {
  sh('am', 'force-stop', APP);
  sh('settings', 'put', 'system', 'accelerometer_rotation', '0');
  sh('settings', 'put', 'system', 'user_rotation', quer ? '1' : '0');
  const drehen = () => {
    versuch(() => sh('cmd', 'window', 'user-rotation', 'lock', quer ? '1' : '0'));
    versuch(() => sh('cmd', 'window', 'set-user-rotation', 'lock', quer ? '1' : '0'));
  };
  drehen();
  await warte(2500);
  console.log(
    sh('am', 'start', '-W', ...(frei ? ['--windowingMode', '5'] : []), '-n', `${APP}/.MainActivity`).replace(
      /\n/g,
      ' · ',
    ),
  );
  await warte(1500);
  drehen(); // die Startansicht des Handys steht fest hochkant; erst mit offener App dreht der Bildschirm sicher
  if (frei) {
    // Ein echtes freies Fenster: kleiner als der Bildschirm und von allen Rändern weg.
    const nr = sh('dumpsys', 'activity', 'activities').match(new RegExp(`Task\\{[^\\n]*?#(\\d+)[^\\n]*${APP}`))?.[1];
    console.log(`  Aufgabe ${nr}`, versuch(() => sh('am', 'task', 'resize', nr, '80', '300', '920', '1700')).trim());
  }
  await warte(2500);
  for (const [seite, pfad] of [
    ['Startseite', '/index.html'],
    ['PDF', '/workflow-pdf/index.html'],
  ]) {
    let v = await verbinden();
    if (seite === 'PDF') {
      await v.rechne(`void setTimeout(() => location.assign('${pfad}'), 50)`);
      v.zu();
      await warte(6000);
      v = await verbinden();
    } else await warte(3000);
    const s = await v.rechne(SEITE);
    v.zu();
    const { leisten, web, xml } = lage(frei);
    const datei = `api${api}-${name}-${seite}`.replace(/[^\w-]+/g, '_');
    writeFileSync(
      join(bilder, `${datei}.png`),
      execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }),
    );
    writeFileSync(join(bilder, `${datei}.xml`), xml);
    console.log(`  ${JSON.stringify({ seite: s, web, leisten })}`);
    const wo = `Android-API ${api} · ${name} · ${seite}`;
    if (!web || !s) {
      soll(false, `${wo}: Lage der Seite nicht messbar`);
      continue;
    }
    const unter = Object.entries(leisten)
      .filter(([, l]) => drueber(web, l))
      .map(([n]) => n);
    if (ohne) {
      soll(unter.length > 0, `${wo}: Gegenprobe ohne Baustein liegt unter ${unter.join(', ') || 'nichts'}`);
      continue;
    }
    soll(
      frei ? leisten.fensterleiste : leisten.oben && leisten.tasten,
      `${wo}: Leisten gefunden (${Object.keys(leisten)})`,
    );
    soll(!unter.length, `${wo}: unter keiner Leiste ${unter.join(', ')}`);
    soll(s.env === '0px 0px 0px 0px' && !s.cover, `${wo}: Seite rückt nicht selbst ein (env ${s.env})`);
    // Ragte die Seite über den Bildschirm hinaus, wäre sie höher als ihr sichtbarer Teil.
    const ganz = Math.abs(s.h * s.dpr - (web.u - web.o)) + Math.abs(s.b * s.dpr - (web.r - web.l));
    soll(ganz <= 8, `${wo}: ganz sichtbar (${ganz.toFixed(1)} px Abweichung)`);
    // Eine übergangene Bildschirmregel quetschte unter Android 12 fünf Kacheln in eine Reihe.
    if (seite === 'Startseite') soll(s.kachel >= 110, `${wo}: Kacheln breit genug (${s.kachel} px)`);
    if (!frei)
      soll(quer === web.r - web.l > web.u - web.o, `${wo}: Bildschirm steht wirklich ${quer ? 'quer' : 'hochkant'}`);
    if (!frei && leisten.oben && leisten.tasten) {
      const luecke = quer
        ? Math.min(Math.abs(leisten.tasten.l - web.r), Math.abs(web.l - leisten.tasten.r))
        : Math.abs(leisten.tasten.o - web.u);
      soll(luecke <= 2 && Math.abs(web.o - leisten.oben.u) <= 2, `${wo}: keine Lücke, nichts doppelt (${luecke} px)`);
    }
    if (frei && leisten.fensterleiste)
      soll(
        web.o - leisten.fensterleiste.u <= 24,
        `${wo}: Seite schließt an die Fensterleiste an (${web.o - leisten.fensterleiste.u} px)`,
      );
  }
}

console.log(
  versuch(() =>
    sh('cmd', 'overlay', 'enable-exclusive', '--category', 'com.android.internal.systemui.navbar.threebutton'),
  ),
);
if (api < 33) {
  // Freie Fenster schaltet Android erst nach einem Neustart frei.
  sh('settings', 'put', 'global', 'enable_freeform_support', '1');
  sh('settings', 'put', 'global', 'force_resizable_activities', '1');
  adb('reboot');
  await warte(15000);
  adb('wait-for-device');
  while (versuch(() => sh('getprop', 'sys.boot_completed')).trim() !== '1') await warte(2000);
  await warte(15000);
  versuch(() => sh('input', 'keyevent', '82'));
}
// Fehlermeldungen anderer Apps („Pixel Launcher isn't responding“, 23.12.2026) lagen über der App, dann ist ihre Lage nicht messbar.
// Sie bleiben aus; ob die eigene App abstürzt oder hängt, steht im Ereignis-Protokoll und wird am Ende geprüft.
sh('settings', 'put', 'global', 'hide_error_dialogs', '1');
versuch(() => sh('am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS'));
versuch(() => adb('logcat', '-G', '8M'));
for (const [datei, ohne] of [
  [apk, false],
  [gegen, true],
]) {
  versuch(() => adb('uninstall', APP));
  console.log(adb('install', '-r', '-g', datei).trim());
  const vor = ohne ? 'ohne Baustein ' : '';
  const laeufe = [
    ['hochkant', {}],
    ['quer', { quer: true }],
    ...(api < 33 && !ohne ? [['freies Fenster', { frei: true }]] : []),
  ];
  // Ohne Baustein und mit Capacitors Abstand aus liegt die Seite nur dort randlos, wo Android es erzwingt (ab 15).
  if (ohne && api < 35) continue;
  for (const [name, o] of laeufe)
    await messen(vor + name, { ...o, ohne }).catch((e) => soll(false, `${vor}${name}: ${e.message}`));
}
const protokoll = adb('logcat', '-d', '-b', 'events').split('\n');
const eigene = protokoll.filter((z) => /\bam_(?:crash|anr)\b/.test(z) && z.includes(APP));
soll(
  protokoll.some((z) => /\b(?:am|wm)_\w+/.test(z) && z.includes(APP)) && !eigene.length,
  `Android-API ${api}: die App ist weder abgestürzt noch hängen geblieben ${eigene.join(' · ')}`,
);
console.log(`\n${gruen} grün, ${rot} rot`);
process.exit(rot ? 1 : 0);
