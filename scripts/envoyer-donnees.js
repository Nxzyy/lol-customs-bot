// Envoie data/guilds.json (roster, elos…) de ce PC dans la base Upstash.
// À lancer une seule fois pour reprendre les elos existants :
//   npm run envoyer-donnees            (refuse si la base contient déjà des données)
//   npm run envoyer-donnees -- --forcer   (remplace ce qu'il y a dans la base)
import '../src/load-env.js';
import fs from 'node:fs';
import { REMOTE_KEY, redis, remoteEnabled } from '../src/remote.js';

const file = new URL('../data/guilds.json', import.meta.url);
const force = process.argv.includes('--forcer');

if (!remoteEnabled) {
  console.error('Ajoute UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN dans .env (ou dans le terminal) d\'abord.');
  process.exit(1);
}

const summary = db => Object.entries(db)
  .map(([id, g]) => `  serveur ${id} : ${g.roster?.length ?? 0} joueur(s) dans le roster`)
  .join('\n') || '  (vide)';

const local = JSON.parse(fs.readFileSync(file, 'utf8'));
const existing = await redis(['GET', REMOTE_KEY]);
if (existing && !force) {
  console.error(`La base contient déjà des données :\n${summary(JSON.parse(existing))}`);
  console.error('Rien n\'a été envoyé. Relance avec --forcer pour les remplacer par celles du PC.');
  process.exit(1);
}

await redis(['SET', REMOTE_KEY, JSON.stringify(local)]);
console.log(`✅ Données envoyées dans Upstash :\n${summary(local)}`);
