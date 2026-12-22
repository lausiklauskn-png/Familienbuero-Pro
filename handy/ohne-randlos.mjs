// Familienbüro Pro: keine Seite der Android-App verlangt „viewport-fit=cover“ (22.12.2026). Den Abstand zu Statusleiste, Handy-Tasten,
// Aussparung, Fensterleiste und Tastatur setzt FensterRaender am Inhalt; eine randlose Seite rechnete ihn sonst je nach WebView noch einmal.
// Läuft im Ablauf auf dem gebauten Stand, bevor er in die Hülle kommt. Web-App und Windows behalten die Angabe. Die Handy-Seiten des
// ONLYOFFICE-Kerns (web-apps/) öffnet die App nie; der Kern bleibt unverändert.
//   node ohne-randlos.mjs <dist>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ohneRandlos = (html) =>
  html.replace(/<meta\b[^>]*\bname="viewport"[^>]*>/g, (m) => m.replace(/,?\s*viewport-fit=cover/, ''));

export function randlosEntfernen(dist) {
  const geaendert = [];
  for (const p of readdirSync(dist, { recursive: true })) {
    if (!p.endsWith('.html') || /(^|[\\/])web-apps[\\/]/.test(p)) continue;
    const alt = readFileSync(join(dist, p), 'utf8');
    const neu = ohneRandlos(alt);
    if (/viewport-fit/.test(neu)) throw new Error(`${p}: „viewport-fit“ steht an einer unerwarteten Stelle.`);
    if (neu !== alt) {
      writeFileSync(join(dist, p), neu);
      geaendert.push(p);
    }
  }
  return geaendert;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const geaendert = randlosEntfernen(resolve(process.argv[2] || '../dist'));
  console.log(`Ohne randlose Darstellung: ${geaendert.join(', ') || 'keine Seite betroffen'}`);
}
