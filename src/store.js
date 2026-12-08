// Stockage JSON simple, une entrée par serveur Discord.
// Remplace le localStorage du site : roster, participants, options et derniers tirages.
// Les données sont gardées en mémoire et enregistrées soit dans la base Upstash Redis
// (si elle est configurée, indispensable sur Render), soit dans data/guilds.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findByName } from './data.js';
import { REMOTE_KEY, redis, remoteEnabled } from './remote.js';

export { findByName };

// Toujours relatif au dossier du bot, quel que soit le dossier d'où il est lancé.
const PROJECT_DIR = fileURLToPath(new URL('..', import.meta.url));
const DATA_FILE = path.resolve(PROJECT_DIR, process.env.DATA_FILE || 'data/guilds.json');
const MAX_RESULTS_PER_GUILD = 15;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let db = remoteEnabled ? await loadRemote() : loadFile();

function loadFile() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error(`Impossible de lire ${DATA_FILE}, on repart de zéro :`, err.message);
    return {};
  }
}

// Si la base ne répond pas, on n'ose surtout pas démarrer à vide : la première
// sauvegarde effacerait tous les elos. On réessaie, puis on arrête le bot
// (Render le relance tout seul).
async function loadRemote() {
  for (let attempt = 1; ; attempt++) {
    try {
      const raw = await redis(['GET', REMOTE_KEY]);
      const data = raw ? JSON.parse(raw) : {};
      console.log(`Données chargées depuis Upstash (${Object.keys(data).length} serveur(s)).`);
      return data;
    } catch (err) {
      if (attempt >= 5) throw new Error(`Base Upstash injoignable, arrêt du bot pour ne rien effacer : ${err.message}`);
      console.warn(`Upstash ne répond pas (essai ${attempt}/5) : ${err.message}`);
      await sleep(3000 * attempt);
    }
  }
}

const defaults = () => ({
  roster: [],         // joueurs permanents [{ name, level, userId? }]
  lobby: [],          // participants du prochain tirage [{ name, level }]
  waitlist: [],       // remplaçants inscrits via l'annonce quand les 10 places sont prises
  randomRoles: true,  // comme le site : rôles ON par défaut
  randomChamps: false,
  voice: null,        // salons vocaux des équipes { blue: idSalon, red: idSalon }
  announcement: null, // annonce de custom en cours { messageId, channelId, authorId, ... }
  results: {}         // messageId -> { blue, red, createdAt }
});

// Renvoie toujours le même objet pour un serveur (important quand plusieurs
// interactions arrivent en même temps).
export function getGuild(guildId) {
  const guild = (db[guildId] ??= defaults());
  for (const [key, value] of Object.entries(defaults())) {
    if (!(key in guild)) guild[key] = value;
  }
  return guild;
}

let timer = null;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
}
// Enregistre tout de suite. Renvoie une promesse résolue une fois les données à l'abri.
export function flush() {
  clearTimeout(timer);
  if (remoteEnabled) return pushRemote(JSON.stringify(db));
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DATA_FILE);
  return Promise.resolve();
}

// Une seule écriture à la fois vers Upstash, toujours avec la version la plus récente :
// si plusieurs sauvegardes arrivent pendant un envoi, seule la dernière part ensuite.
let pending = null;
let inFlight = null;
function pushRemote(json) {
  pending = json;
  inFlight ??= drain().finally(() => {
    inFlight = null;
    if (pending !== null) pushRemote(pending);
  });
  return inFlight;
}
async function drain() {
  while (pending !== null) {
    const json = pending;
    pending = null;
    try {
      await redis(['SET', REMOTE_KEY, json]);
    } catch (err) {
      console.error('Sauvegarde Upstash impossible, nouvel essai dans 5 s :', err.message);
      pending ??= json;
      await sleep(5000);
    }
  }
}

// ---- Roster ----
export function upsertRoster(guild, name, level) {
  const existing = findByName(guild.roster, name);
  if (existing) Object.assign(existing, { name, level });
  else guild.roster.push({ name, level });
  guild.roster.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  // Garde le rang des participants et remplaçants synchronisé
  for (const list of [guild.lobby, guild.waitlist]) {
    const p = findByName(list, name);
    if (p) p.level = level;
  }
  save();
  return !existing;
}

export function removeFromRoster(guild, name) {
  const existing = findByName(guild.roster, name);
  if (!existing) return null;
  guild.roster = guild.roster.filter(p => p !== existing);
  save();
  return existing;
}

// ---- Résultats (pour les boutons de re-roll) ----
export function storeResult(guild, messageId, teams) {
  guild.results[messageId] = { blue: teams.blue, red: teams.red, createdAt: Date.now() };
  const ids = Object.keys(guild.results)
    .sort((a, b) => guild.results[b].createdAt - guild.results[a].createdAt);
  for (const id of ids.slice(MAX_RESULTS_PER_GUILD)) delete guild.results[id];
  save();
}
