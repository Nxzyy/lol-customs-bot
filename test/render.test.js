// Vérifie que les messages Discord générés sont valides (les builders de
// discord.js valident longueurs, nombres d'options, emojis… lors du toJSON).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  announcementMessage, lobbyPanel, rankPicker, ranksEmbed, resultMessage, rosterEmbed, signupReply
} from '../src/render.js';
import { balanceTeams, decorateTeams } from '../src/balance.js';
import { commands } from '../src/commands.js';
import { RANKS } from '../src/data.js';

const toJSON = msg => ({
  ...msg,
  embeds: msg.embeds.map(e => e.toJSON()),
  components: (msg.components ?? []).map(r => r.toJSON())
});

const roster = Array.from({ length: 30 }, (_, i) => ({ name: `Joueur${i}`, level: i % 11 }));
const guild = (over = {}) => ({
  roster, lobby: roster.slice(0, 10), waitlist: [], randomRoles: true, randomChamps: true,
  results: {}, announcement: null, ...over
});

test('commandes slash valides', () => {
  assert.deepEqual(commands.map(c => c.name), ['rangs', 'roster', 'lobby', 'annonce', 'equipes', 'vocaux', 'inscrire', 'move']);
});

test('annonce : ouverte, avec remplaçants, puis close', () => {
  const ann = { messageId: '1', channelId: '2', authorId: '3', authorName: 'Ruben', authorAvatar: null, when: 'ce soir 21h', message: 'Ramenez-vous', closed: false };
  const g = guild({ announcement: ann, waitlist: roster.slice(10, 13) });
  const open = toJSON(announcementMessage(g));
  assert.match(open.embeds[0].description, /ce soir 21h/);
  assert.match(open.embeds[0].description, /Participants \(10\/10\)/);
  assert.match(open.embeds[0].description, /Remplaçants \(3\)/);
  assert.deepEqual(open.components[0].components.map(b => b.disabled ?? false), [false, false, false, false, false]);

  const closed = toJSON(announcementMessage(guild({ announcement: { ...ann, closed: true }, lobby: [] })));
  assert.match(closed.embeds[0].title, /closes/);
  assert.match(closed.embeds[0].description, /Personne/);
  assert.deepEqual(closed.components[0].components.map(b => b.disabled ?? false), [true, true, false, false, true]);
});

test("menu de choix de l'elo et confirmations", () => {
  const picker = toJSON(rankPicker('join', '123'));
  assert.equal(picker.components[0].components[0].custom_id, 'ann:rank:join:123');
  assert.equal(picker.components[0].components[0].options.length, RANKS.length);

  const g = guild({ lobby: roster.slice(0, 10), waitlist: [roster[12]] });
  assert.match(toJSON(signupReply(g, roster[3], { where: 'lobby', isNew: true })).embeds[0].description, /inscrit/);
  assert.match(toJSON(signupReply(g, roster[12], { where: 'waitlist', isNew: true })).embeds[0].description, /remplaçant n°1/);
  assert.match(toJSON(signupReply(g, roster[3], null)).embeds[0].description, /Ton rang est maintenant/);
});

test('panneau participants (roster > 25, lobby plein / vide)', () => {
  const full = toJSON(lobbyPanel(guild()));
  const menu = full.components[0].components[0];
  assert.equal(menu.options.length, 25);
  assert.equal(menu.options.filter(o => o.default).length, 10);
  assert.equal(menu.max_values, 10);

  const empty = toJSON(lobbyPanel(guild({ lobby: [] })));
  assert.match(empty.embeds[0].title, /0\/10/);

  // 10 invités hors roster => menu désactivé
  const guests = Array.from({ length: 10 }, (_, i) => ({ name: `Invité${i}`, level: 5 }));
  const blocked = toJSON(lobbyPanel(guild({ lobby: guests })));
  assert.equal(blocked.components[0].components[0].disabled, true);

  // sans roster => seulement les boutons
  const noRoster = toJSON(lobbyPanel(guild({ roster: [], lobby: [] })));
  assert.equal(noRoster.components.length, 1);
});

test('message de résultat avec et sans options', () => {
  for (const mode of [
    { randomRoles: true, randomChamps: true },
    { randomRoles: true, randomChamps: false },
    { randomRoles: false, randomChamps: false }
  ]) {
    const g = guild(mode);
    const teams = decorateTeams(balanceTeams(g.lobby), g);
    const msg = toJSON(resultMessage(teams, g));
    assert.equal(msg.embeds.length, 2);
    assert.equal(msg.components.length, mode.randomChamps ? 3 : 2);
    if (mode.randomChamps) assert.equal(msg.components[2].components[0].options.length, 10);
  }
});

test('pas de message spécial au-dessus des équipes', () => {
  const g = guild({ randomRoles: false });
  const teams = { blue: [{ name: 'Ahmed', level: 5 }, { name: 'Laid', level: 5 }], red: [{ name: 'a', level: 5 }, { name: 'b', level: 5 }] };
  assert.equal(resultMessage(teams, g).content, '');
});

test('rangs et roster', () => {
  assert.equal(ranksEmbed().toJSON().description.split('\n').length, RANKS.length);
  assert.match(rosterEmbed(guild()).toJSON().title, /30/);
});
