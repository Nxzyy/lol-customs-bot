// Logique d'équilibrage et de tirage, portée depuis le site.
// Fonctions pures (pas de Discord ici) => testables avec `npm test`.
import { ROLES, ROLE_ORDER, CHAMPIONS_BY_ROLE, TEAM_SLOTS, normalize, shuffle } from './data.js';

function* combinations(n, k, start = 0, prefix = []) {
  if (prefix.length === k) { yield prefix; return; }
  for (let i = start; i <= n - (k - prefix.length); i++) {
    yield* combinations(n, k, i + 1, [...prefix, i]);
  }
}

// Répartitions les plus équilibrées (moitié/moitié).
export function bestSplitsFor(list, total) {
  let bestDiff = Infinity;
  let bestSplits = [];
  for (const idx of combinations(list.length, list.length / 2)) {
    const sum = idx.reduce((s, i) => s + list[i].level, 0);
    const diff = Math.abs(2 * sum - total);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplits = [idx];
    } else if (diff === bestDiff) {
      bestSplits.push(idx);
    }
  }
  return bestSplits;
}

export function balanceTeams(list) {
  const total = list.reduce((s, p) => s + p.level, 0);
  const splits = bestSplitsFor(list, total);
  const chosen = new Set(splits[Math.floor(Math.random() * splits.length)]);
  const sideA = [], sideB = [];
  list.forEach((p, i) => (chosen.has(i) ? sideA : sideB).push({ name: p.name, level: p.level }));
  return Math.random() < 0.5 ? { blue: sideA, red: sideB } : { blue: sideB, red: sideA };
}

// Renvoie un message d'erreur, ou null si la liste est jouable.
export function validatePlayers(list) {
  if (list.length < 2) return `Il faut au moins 2 joueurs (actuellement ${list.length}).`;
  if (list.length > TEAM_SLOTS) return `Maximum ${TEAM_SLOTS} joueurs.`;
  if (list.length % 2 !== 0) return `Il faut un nombre pair de joueurs (actuellement ${list.length}).`;
  const missing = list.findIndex(p => !String(p.name).trim());
  if (missing !== -1) return `Le joueur ${missing + 1} n'a pas de nom.`;
  const lowered = list.map(p => normalize(p.name));
  const dupe = list.find((p, i) => lowered.indexOf(lowered[i]) !== i);
  if (dupe) return `Le nom "${dupe.name}" apparaît plusieurs fois.`;
  return null;
}

// ============ RÔLES & CHAMPIONS ============
export function assignRoles(team) {
  const roles = shuffle(ROLES.map(r => r.name));
  return team.map((p, i) => ({ name: p.name, level: p.level, role: roles[i] }));
}

export function pickChampion(role, exclude = new Set()) {
  const pool = CHAMPIONS_BY_ROLE[role] || [];
  const free = pool.filter(c => !exclude.has(c));
  const from = free.length ? free : pool;
  return from.length ? from[Math.floor(Math.random() * from.length)] : null;
}

// `used` est partagé entre les deux équipes : pas de doublon dans la partie.
export function assignChampions(team, used = new Set()) {
  return team.map(p => {
    if (!p.role) return { ...p, champ: null };
    const champ = pickChampion(p.role, used);
    if (champ) used.add(champ);
    return { ...p, champ };
  });
}

export function sortTeamByRole(team) {
  if (!team.every(p => p.role)) return team.slice();
  return team.slice().sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
}

const strip = p => ({ name: p.name, level: p.level });

// Tirage complet des rôles (et champions si activés) pour deux équipes.
export function decorateTeams(teams, { randomRoles, randomChamps }) {
  let blue = teams.blue.map(strip);
  let red = teams.red.map(strip);
  if (randomRoles) {
    blue = assignRoles(blue);
    red = assignRoles(red);
    if (randomChamps) {
      const used = new Set();
      blue = assignChampions(blue, used);
      red = assignChampions(red, used);
    }
  }
  return { blue: sortTeamByRole(blue), red: sortTeamByRole(red) };
}

// Applique un changement d'options en gardant ce qui existe déjà (équivalent de reconcileTeam du site).
export function applyMode(teams, { randomRoles, randomChamps }) {
  const used = new Set();
  const reconcile = team => {
    let out = team.map(p => {
      const base = strip(p);
      if (randomRoles && p.role) base.role = p.role;
      if (randomRoles && randomChamps && p.champ) { base.champ = p.champ; used.add(p.champ); }
      return base;
    });
    if (randomRoles && out.some(p => !p.role)) out = assignRoles(out.map(strip));
    return out;
  };
  let blue = reconcile(teams.blue);
  let red = reconcile(teams.red);
  if (randomRoles && randomChamps) {
    const fill = team => team.map(p => {
      if (p.champ) return p;
      const champ = pickChampion(p.role, used);
      if (champ) used.add(champ);
      return { ...p, champ };
    });
    blue = fill(blue);
    red = fill(red);
  }
  return { blue: sortTeamByRole(blue), red: sortTeamByRole(red) };
}

export function rerollRoles(teams, mode) {
  return decorateTeams(teams, mode);
}

export function rerollChampions(teams) {
  const used = new Set();
  const apply = team => sortTeamByRole(
    assignChampions(team.map(p => ({ name: p.name, level: p.level, role: p.role })), used)
  );
  return { blue: apply(teams.blue), red: apply(teams.red) };
}

export function rerollOneChampion(teams, side, idx) {
  const player = teams[side]?.[idx];
  if (!player || !player.role) return teams;
  const exclude = new Set([...teams.blue, ...teams.red].map(p => p.champ).filter(Boolean));
  const champ = pickChampion(player.role, exclude);
  const team = teams[side].map((p, i) => (i === idx ? { ...p, champ } : p));
  return { ...teams, [side]: team };
}

export const teamTotal = team => team.reduce((s, p) => s + p.level, 0);
