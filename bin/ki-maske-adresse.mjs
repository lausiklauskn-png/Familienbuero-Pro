// Familienbüro Pro: Der PDF-Teil ist nicht von Vite gebaut und kennt die Prüfsummen im Namen nicht. Hier entsteht dafür die feste Adresse
// dist/fb-ki-maske.js, die auf den gebauten Einstieg (lib/copilot/ki-maske-klon.ts) zeigt.  node bin/ki-maske-adresse.mjs dist
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] || 'dist';
const eintrag = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'))['lib/copilot/ki-maske-klon.ts'];
if (!eintrag?.isEntry || !/export\s*\{[^}]*\bverdecken\b/.test(readFileSync(join(dist, eintrag.file), 'utf8')))
  throw new Error('Maske für „Mit KI übersetzen“ fehlt im Bau oder gibt „verdecken“ nicht heraus.');
writeFileSync(join(dist, 'fb-ki-maske.js'), `export { verdecken } from './${eintrag.file}';\n`);
