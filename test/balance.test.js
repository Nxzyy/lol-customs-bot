import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  balanceTeams, validatePlayers, decorateTeams, applyMode,
  rerollChampions, rerollOneChampion, teamTotal
} from '../src/balance.js';
import { CHAMPIONS_BY_ROLE, ROLE_ORDER } from '../src/data.js';

// Les 10 participants de la capture d'écran
const LOBBY = [
  ['Shomage', 2], ['Zyad', 3], ['Rayan', 6], ['exta', 8], ['Ruben', 5],
  ['Olek', 8], ['adem', 4], ['Awked', 3], ['9L', 5], ['Slay', 6]
].map(([name, level]) => ({ name, level }));

const names = teams => [...teams.blue, ...teams.red].map(p => p.name).sort();

test('équilibre parfait quand c\'est possible (total 50 -> 25/25)', () => {
  for (let k = 0; k < 50; k++) {
    const t = balanceTeams(LOBBY);
    assert.equal(t.blue.length, 5);
    assert.equal(t.red.length, 5);
    assert.deepEqual(names(t), LOBBY.map(p => p.name).sort());
    assert.equal(teamTotal(t.blue), 25);
    assert.equal(teamTotal(t.red), 25);
  }
});

test('écart minimal quand le total est impair', () => {
  const lobby = LOBBY.map((p, i) => (i === 0 ? { ...p, level: 3 } : p)); // total 51
  const t = balanceTeams(lobby);
  assert.equal(Math.abs(teamTotal(t.blue) - teamTotal(t.red)), 1);
});

test('fonctionne aussi en 2v2 / 3v3 / 4v4', () => {
  for (const n of [4, 6, 8]) {
    const t = balanceTeams(LOBBY.slice(0, n));
    assert.equal(t.blue.length, n / 2);
    assert.equal(t.red.length, n / 2);
  }
});

test('aucun joueur favorisé : chaque joueur finit dans les deux équipes au fil des tirages', () => {
  const lobby = LOBBY.map((p, i) => (i === 0 ? { name: 'Kaiiden', level: 2 } : p));
  lobby[1] = { ...lobby[1], level: 4 }; // total 51 => une équipe a forcément +1
  let kaiStronger = 0, kaiWeaker = 0;
  for (let k = 0; k < 200; k++) {
    const t = balanceTeams(lobby);
    const kaiBlue = t.blue.some(p => p.name === 'Kaiiden');
    const [mine, other] = kaiBlue ? [t.blue, t.red] : [t.red, t.blue];
    if (teamTotal(mine) > teamTotal(other)) kaiStronger++; else kaiWeaker++;
  }
  assert.ok(kaiStronger > 0 && kaiWeaker > 0, `plus forte ${kaiStronger}, plus faible ${kaiWeaker}`);
});

test('validation des participants', () => {
  assert.equal(validatePlayers(LOBBY), null);
  assert.match(validatePlayers(LOBBY.slice(0, 9)), /pair/);
  assert.match(validatePlayers(LOBBY.slice(0, 1)), /au moins 2/);
  assert.match(validatePlayers([...LOBBY.slice(0, 9), { name: 'RUBÉN', level: 5 }]), /plusieurs fois/);
});

test('rôles uniques par équipe, triés, et champions uniques sur toute la partie', () => {
  for (let k = 0; k < 50; k++) {
    const t = decorateTeams(balanceTeams(LOBBY), { randomRoles: true, randomChamps: true });
    for (const team of [t.blue, t.red]) {
      assert.deepEqual(team.map(p => p.role), ['Top', 'Jungle', 'Mid', 'ADC', 'Support']);
      for (const p of team) assert.ok(CHAMPIONS_BY_ROLE[p.role].includes(p.champ), `${p.champ} n'est pas ${p.role}`);
    }
    const champs = [...t.blue, ...t.red].map(p => p.champ);
    assert.equal(new Set(champs).size, 10);
  }
});

test('sans rôles : pas de rôle ni de champion', () => {
  const t = decorateTeams(balanceTeams(LOBBY), { randomRoles: false, randomChamps: true });
  for (const p of [...t.blue, ...t.red]) {
    assert.equal(p.role, undefined);
    assert.equal(p.champ, undefined);
  }
});

test('changer les options garde ce qui existe déjà', () => {
  const t = decorateTeams(balanceTeams(LOBBY), { randomRoles: true, randomChamps: false });
  const withChamps = applyMode(t, { randomRoles: true, randomChamps: true });
  assert.deepEqual(withChamps.blue.map(p => p.name), t.blue.map(p => p.name)); // mêmes rôles => même ordre
  assert.ok(withChamps.blue.every(p => p.champ));
  const noChamps = applyMode(withChamps, { randomRoles: true, randomChamps: false });
  assert.ok(noChamps.blue.every(p => p.role && !p.champ));
  const noRoles = applyMode(withChamps, { randomRoles: false, randomChamps: true });
  assert.ok(noRoles.blue.every(p => !p.role && !p.champ));
});

test('re-roll des champions et d\'un seul champion', () => {
  const t = decorateTeams(balanceTeams(LOBBY), { randomRoles: true, randomChamps: true });
  const all = rerollChampions(t);
  assert.deepEqual(all.blue.map(p => p.role), t.blue.map(p => p.role));
  for (let k = 0; k < 30; k++) {
    const one = rerollOneChampion(t, 'red', 2);
    assert.notEqual(one.red[2].champ, t.red[2].champ);
    assert.equal(one.red[2].role, t.red[2].role);
    assert.equal(new Set([...one.blue, ...one.red].map(p => p.champ)).size, 10);
    assert.deepEqual(one.blue, t.blue);
  }
  assert.ok(Object.values(ROLE_ORDER).length === 5);
});
