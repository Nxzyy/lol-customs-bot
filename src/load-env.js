// Charge le fichier .env du projet s'il existe (sur l'hébergeur, les variables
// définies dans le panneau gardent la priorité). Fonctionne avec toutes les versions de Node.
import fs from 'node:fs';

let text = '';
try {
  text = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8');
} catch {
  // pas de .env : les variables viennent de l'environnement
}
for (const line of text.split(/\r?\n/)) {
  if (/^\s*#/.test(line)) continue;
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
  if (!m || process.env[m[1]]) continue;
  process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
}
