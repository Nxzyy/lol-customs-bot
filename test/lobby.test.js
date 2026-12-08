import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addToLobby, removeFromLobby } from '../src/lobby.js';

const g = () => ({ lobby: [], waitlist: [] });
const p = (name, level = 5) => ({ name, level });

test('les 10 premiers sont participants, les suivants remplaçants', () => {
  const guild = g();
  for (let k = 0; k < 12; k++) addToLobby(guild, p(`J${k}`));
  assert.equal(guild.lobby.length, 10);
  assert.deepEqual(guild.waitlist.map(x => x.name), ['J10', 'J11']);
});

test("s'inscrire deux fois ne crée pas de doublon (et met à jour le rang)", () => {
  const guild = g();
  assert.deepEqual(addToLobby(guild, p('Ruben', 5)), { where: 'lobby', isNew: true });
  assert.deepEqual(addToLobby(guild, p('ruben', 7)), { where: 'lobby', isNew: false });
  assert.equal(guild.lobby.length, 1);
  assert.equal(guild.lobby[0].level, 7);
});

test('un départ fait monter le premier remplaçant', () => {
  const guild = g();
  for (let k = 0; k < 12; k++) addToLobby(guild, p(`J${k}`));
  const out = removeFromLobby(guild, 'J3');
  assert.equal(out.removed.name, 'J3');
  assert.equal(out.promoted.name, 'J10');
  assert.equal(guild.lobby.length, 10);
  assert.deepEqual(guild.waitlist.map(x => x.name), ['J11']);
});

test("un remplaçant peut se retirer, et retirer quelqu'un d'absent renvoie null", () => {
  const guild = g();
  for (let k = 0; k < 11; k++) addToLobby(guild, p(`J${k}`));
  assert.equal(removeFromLobby(guild, 'J10').promoted, null);
  assert.equal(guild.waitlist.length, 0);
  assert.equal(removeFromLobby(guild, 'Personne'), null);
});
