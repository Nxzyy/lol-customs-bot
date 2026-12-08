// Participants + remplaçants (fonctions pures, testables).
import { TEAM_SLOTS, findByName } from './data.js';

// Inscrit un joueur : dans les 10 places s'il en reste, sinon en remplaçant.
// Renvoie { where: 'lobby' | 'waitlist', isNew }.
export function addToLobby(guild, player) {
  const inLobby = findByName(guild.lobby, player.name);
  if (inLobby) {
    inLobby.level = player.level;
    return { where: 'lobby', isNew: false };
  }
  const inWaitlist = findByName(guild.waitlist, player.name);
  if (inWaitlist) {
    inWaitlist.level = player.level;
    return { where: 'waitlist', isNew: false };
  }
  const entry = { name: player.name, level: player.level };
  if (guild.lobby.length < TEAM_SLOTS) {
    guild.lobby.push(entry);
    return { where: 'lobby', isNew: true };
  }
  guild.waitlist.push(entry);
  return { where: 'waitlist', isNew: true };
}

// Retire plusieurs joueurs d'un coup. Les remplaçants partent en premier, pour
// qu'aucun ne monte juste avant d'être retiré.
// Renvoie { removed: [...], promoted: [...] }.
export function removeManyFromLobby(guild, names) {
  const removed = [], promoted = [];
  for (const name of names) {
    const w = findByName(guild.waitlist, name);
    if (!w) continue;
    guild.waitlist = guild.waitlist.filter(x => x !== w);
    if (!findByName(guild.lobby, name)) removed.push(w);
  }
  for (const name of names) {
    const p = findByName(guild.lobby, name);
    if (!p) continue;
    const out = removeFromLobby(guild, name);
    removed.push(out.removed);
    if (out.promoted) promoted.push(out.promoted);
  }
  return { removed, promoted };
}

// Retire un joueur (participant ou remplaçant). Si une place se libère,
// le premier remplaçant monte automatiquement.
// Renvoie { removed, promoted } ou null si le joueur n'était pas inscrit.
export function removeFromLobby(guild, name) {
  const p = findByName(guild.lobby, name);
  if (p) {
    guild.lobby = guild.lobby.filter(x => x !== p);
    let promoted = null;
    if (guild.lobby.length < TEAM_SLOTS && guild.waitlist.length) {
      promoted = guild.waitlist.shift();
      guild.lobby.push(promoted);
    }
    return { removed: p, promoted };
  }
  const w = findByName(guild.waitlist, name);
  if (w) {
    guild.waitlist = guild.waitlist.filter(x => x !== w);
    return { removed: w, promoted: null };
  }
  return null;
}
