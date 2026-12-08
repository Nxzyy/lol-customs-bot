// Réactions aux commandes slash, boutons et menus.
import { MessageFlags, PermissionFlagsBits } from 'discord.js';
import { DEFAULT_LEVEL, MAX_NAME_LENGTH, RANKS, TEAM_SLOTS, findByName, normalize } from './data.js';
import { getGuild, removeFromRoster, save, storeResult, upsertRoster } from './store.js';
import { addToLobby, removeFromLobby, removeManyFromLobby } from './lobby.js';
import { planMoves } from './voice.js';
import {
  applyMode, balanceTeams, decorateTeams, rerollChampions, rerollOneChampion, validatePlayers
} from './balance.js';
import {
  announcementMessage, errorReply, lobbyPanel, okEmbed, rankPicker, ranksEmbed,
  removePicker, removedEmbed, resultMessage, rosterEmbed, signupReply,
  voicePicker, voiceReport
} from './render.js';
import { rankEmoji } from './emojis.js';
import { scheduleAnnouncementSync } from './announce.js';

const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);
const rankText = level => `${rankEmoji(level)} ${RANKS[level].name} (${level})`;
const strip = p => ({ name: p.name, level: p.level });
const ephemeral = payload => ({ ...payload, flags: MessageFlags.Ephemeral });

// Organisateur de l'annonce en cours, ou admin du serveur.
const isOrganizer = (i, guild) =>
  i.user.id === guild.announcement?.authorId || !!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild);

export async function handleInteraction(interaction) {
  if (!interaction.inGuild()) return;
  const guild = getGuild(interaction.guildId);
  const snapshot = () => JSON.stringify([guild.lobby, guild.waitlist]);
  const before = snapshot();
  try {
    if (interaction.isAutocomplete()) return await autocomplete(interaction, guild);
    if (interaction.isChatInputCommand()) return await command(interaction, guild);
    if (interaction.isButton() || interaction.isStringSelectMenu() || interaction.isChannelSelectMenu()) return await component(interaction, guild);
  } catch (err) {
    console.error(err);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply(errorReply('Une erreur est survenue.')).catch(() => {});
    }
  } finally {
    // Toute modification des participants se reflète sur l'annonce en cours
    if (snapshot() !== before) scheduleAnnouncementSync(interaction.client, guild);
  }
}

// ============ AUTOCOMPLÉTION ============
async function autocomplete(i, guild) {
  const sub = i.options.getSubcommand(false);
  const q = normalize(i.options.getFocused());
  let source = guild.roster;
  if (i.commandName === 'lobby' && sub === 'retirer') source = [...guild.lobby, ...guild.waitlist];
  if (i.commandName === 'lobby' && sub === 'ajouter') source = guild.roster.filter(p => !findByName(guild.lobby, p.name));
  const choices = source
    .filter(p => normalize(p.name).includes(q))
    .slice(0, 25)
    .map(p => ({ name: `${p.name} · ${p.level} ${RANKS[p.level].name}`.slice(0, 100), value: p.name }));
  await i.respond(choices);
}

// ============ COMMANDES ============
async function command(i, guild) {
  const sub = i.options.getSubcommand(false);
  switch (`${i.commandName} ${sub ?? ''}`.trim()) {
    case 'rangs':
      return i.reply({ embeds: [ranksEmbed()] });

    case 'roster ajouter': {
      const name = cleanName(i.options.getString('nom'));
      if (!name) return i.reply(errorReply('Nom invalide.'));
      const level = i.options.getInteger('rang');
      const member = i.options.getUser('membre');
      const isNew = upsertRoster(guild, name, level);
      if (member) {
        for (const p of guild.roster) if (p.userId === member.id) delete p.userId;
        findByName(guild.roster, name).userId = member.id;
        save();
      }
      return i.reply({
        embeds: [okEmbed(`${isNew ? '✅' : '🔁'} **${name}** ${isNew ? 'ajouté au roster' : 'mis à jour'} — ${rankText(level)}${member ? ` · lié à <@${member.id}>` : ''}`)],
        allowedMentions: { parse: [] }
      });
    }

    case 'roster retirer': {
      const removed = removeFromRoster(guild, i.options.getString('nom'));
      if (!removed) return i.reply(errorReply("Ce joueur n'est pas dans le roster."));
      return i.reply({ embeds: [okEmbed(`🗑️ **${removed.name}** retiré du roster.`)] });
    }

    case 'roster liste':
      return i.reply({ embeds: [rosterEmbed(guild)], allowedMentions: { parse: [] } });

    case 'lobby voir':
      return i.reply(lobbyPanel(guild));

    case 'lobby ajouter': {
      const typed = cleanName(i.options.getString('joueur'));
      if (!typed) return i.reply(errorReply('Nom invalide.'));
      const known = findByName(guild.roster, typed);
      const rang = i.options.getInteger('rang');
      const level = rang ?? known?.level ?? DEFAULT_LEVEL;
      const already = findByName(guild.lobby, typed);
      if (already) {
        if (rang === null) return i.reply(errorReply(`"${already.name}" est déjà dans un slot.`));
        already.level = level;
        save();
        return i.reply(lobbyPanel(guild, `🔁 Rang de **${already.name}** → ${rankText(level)}`));
      }
      if (guild.lobby.length >= TEAM_SLOTS) {
        return i.reply(errorReply(`Tous les slots sont remplis. Retire quelqu'un avant d'ajouter "${typed}".`));
      }
      const name = known?.name ?? typed;
      guild.waitlist = guild.waitlist.filter(p => normalize(p.name) !== normalize(name));
      guild.lobby.push({ name, level });
      save();
      return i.reply(lobbyPanel(guild, `✅ **${name}** ajouté (${guild.lobby.length}/${TEAM_SLOTS})`));
    }

    case 'lobby retirer': {
      const out = removeFromLobby(guild, i.options.getString('joueur'));
      if (!out) return i.reply(errorReply("Ce joueur n'est pas dans les participants."));
      save();
      const promoted = out.promoted ? ` · **${out.promoted.name}** passe des remplaçants aux participants` : '';
      return i.reply(lobbyPanel(guild, `➖ **${out.removed.name}** retiré (${guild.lobby.length}/${TEAM_SLOTS})${promoted}`));
    }

    case 'lobby charger': {
      if (!guild.roster.length) return i.reply(errorReply('Le roster est vide. Ajoute des joueurs avec `/roster ajouter`.'));
      guild.lobby = guild.roster.slice(0, TEAM_SLOTS).map(strip);
      save();
      return i.reply(lobbyPanel(guild, `📥 ${guild.lobby.length} premiers joueurs du roster chargés.`));
    }

    case 'lobby vocal':
      return fromVoice(i, guild);

    case 'lobby vider':
      guild.lobby = [];
      guild.waitlist = [];
      save();
      return i.reply(lobbyPanel(guild, '🗑️ Slots vidés (le roster est conservé).'));

    case 'annonce':
      return announce(i, guild);

    case 'vocaux':
      return openVoicePicker(i, guild);

    case 'inscrire':
      return manualSignup(i, guild);

    case 'move':
      return moveWholeChannel(i);

    case 'equipes': {
      const roles = i.options.getBoolean('roles');
      const champs = i.options.getBoolean('champions');
      if (roles !== null) guild.randomRoles = roles;
      if (champs !== null) guild.randomChamps = champs;
      if (champs === true && roles === null) guild.randomRoles = true; // les champions dépendent des rôles
      save();
      return generate(i, guild);
    }
  }
}

async function fromVoice(i, guild) {
  const channel = i.member?.voice?.channel;
  if (!channel) return i.reply(errorReply("Rejoins un salon vocal d'abord."));
  const added = [], unknown = [], skipped = [];
  for (const m of channel.members.values()) {
    if (m.user.bot) continue;
    const entry = guild.roster.find(p => p.userId === m.id)
      || [m.displayName, m.user.globalName, m.user.username].map(n => n && findByName(guild.roster, n)).find(Boolean);
    const name = entry?.name ?? cleanName(m.displayName);
    if (!name || findByName(guild.lobby, name)) continue;
    if (guild.lobby.length >= TEAM_SLOTS) { skipped.push(name); continue; }
    guild.lobby.push({ name, level: entry?.level ?? DEFAULT_LEVEL });
    (entry ? added : unknown).push(name);
  }
  save();
  const lines = [];
  if (added.length) lines.push(`🎙️ Ajoutés depuis **${channel.name}** : ${added.join(', ')}`);
  if (unknown.length) lines.push(`❔ Pas dans le roster (rang Platine par défaut) : ${unknown.join(', ')} — \`/roster ajouter\` avec \`membre\` pour les lier.`);
  if (skipped.length) lines.push(`⛔ Plus de place pour : ${skipped.join(', ')}`);
  if (!lines.length) lines.push(`Personne de nouveau à ajouter depuis **${channel.name}**.`);
  return i.reply(lobbyPanel(guild, lines.join('\n')));
}

async function generate(i, guild) {
  const err = validatePlayers(guild.lobby);
  if (err) return i.reply(errorReply(`${err}\nAjoute des participants avec \`/lobby ajouter\` ou \`/lobby voir\`.`));
  return postTeams(i, guild, decorateTeams(balanceTeams(guild.lobby.map(strip)), guild));
}

// Publie un tirage dans un nouveau message (en bas du salon) et le garde pour les boutons.
async function postTeams(i, guild, teams) {
  const res = await i.reply({ ...resultMessage(teams, guild), withResponse: true });
  const messageId = res.resource?.message?.id;
  if (messageId) storeResult(guild, messageId, teams);
}

// ============ INSCRIPTION MANUELLE ============
// /inscrire rang [nom] [membre] : enregistre l'elo dans le roster et inscrit le joueur
// à la custom (remplaçant si les 10 places sont prises).
async function manualSignup(i, guild) {
  const level = i.options.getInteger('rang');
  const user = i.options.getUser('membre');
  if (user?.bot) return i.reply(errorReply('On ne peut pas inscrire un bot.'));
  if (guild.announcement?.closed && !isOrganizer(i, guild)) {
    return i.reply(errorReply("Les inscriptions sont closes : seul l'organisateur ou un admin peut encore ajouter quelqu'un."));
  }

  const typed = cleanName(i.options.getString('nom'));
  const linked = user ? guild.roster.find(p => p.userId === user.id) : null;
  let name;
  if (typed) name = findByName(guild.roster, typed)?.name ?? typed;
  else if (linked) name = linked.name;
  else if (user) name = cleanName(i.options.getMember('membre')?.displayName || user.globalName || user.username);
  if (!name) return i.reply(errorReply('Indique le `nom` du joueur ou choisis un `membre`.'));

  const newInRoster = upsertRoster(guild, name, level);
  if (user) {
    for (const p of guild.roster) if (p.userId === user.id) delete p.userId;
    findByName(guild.roster, name).userId = user.id;
  }
  const res = addToLobby(guild, { name, level });
  save();

  const who = `**${name}** — ${rankText(level)}${user ? ` · <@${user.id}>` : ''}`;
  let text;
  if (res.where === 'lobby') {
    text = res.isNew
      ? `✅ ${who} inscrit (${guild.lobby.length}/${TEAM_SLOTS})`
      : `🔁 ${who} était déjà inscrit, rang mis à jour`;
  } else {
    const pos = guild.waitlist.findIndex(p => normalize(p.name) === normalize(name)) + 1;
    text = `🕒 La partie est pleine : ${who} est **remplaçant n°${pos}**`;
  }
  if (newInRoster) text += '\n📒 Ajouté au roster, son elo est gardé pour les prochaines customs.';
  return i.reply({ embeds: [okEmbed(text)], allowedMentions: { parse: [] } });
}

// ============ MOVE DE TOUT UN VOCAL ============
// /move vers [depuis] : déplace tous les membres d'un salon vocal vers un autre.
async function moveWholeChannel(i) {
  if (!i.memberPermissions?.has(PermissionFlagsBits.MoveMembers)) {
    return i.reply(errorReply('Il faut la permission « Déplacer des membres » pour faire ça.'));
  }
  const target = i.options.getChannel('vers');
  const source = i.options.getChannel('depuis') ?? i.member?.voice?.channel;
  if (!source) return i.reply(errorReply('Rejoins un salon vocal ou indique le salon à vider avec `depuis`.'));
  if (source.id === target.id) return i.reply(errorReply('Choisis deux salons différents.'));

  const from = i.guild.channels.cache.get(source.id);
  const to = i.guild.channels.cache.get(target.id);
  if (!from || !to) return i.reply(errorReply('Je ne vois pas un des deux salons. Donne-moi la permission « Voir le salon ».'));
  if (!to.permissionsFor(i.member)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect])) {
    return i.reply(errorReply(`Tu n'as pas accès au salon <#${to.id}>.`));
  }
  for (const channel of [from, to]) {
    const problem = voiceProblem(channel);
    if (problem) return i.reply(errorReply(problem));
  }

  const members = [...from.members.values()];
  if (!members.length) return i.reply(errorReply(`Personne n'est dans <#${from.id}>.`));

  await i.deferReply(); // beaucoup de déplacements : ça peut dépasser les 3 s accordées par Discord
  const failed = [];
  let moved = 0;
  await Promise.all(members.map(async m => {
    try {
      await i.guild.members.edit(m.id, { channel: to.id, reason: `/move par ${i.user.username}` });
      moved++;
    } catch (err) {
      if (err.code !== 40032) { // 40032 = la personne a quitté le vocal entre-temps
        console.warn(`Déplacement de ${m.displayName} impossible :`, err.message);
        failed.push(m.id);
      }
    }
  }));

  let text = `🔀 ${moved} membre${moved > 1 ? 's' : ''} déplacé${moved > 1 ? 's' : ''} de <#${from.id}> vers <#${to.id}>.`;
  if (failed.length) text += `\n⚠️ Impossible de déplacer : ${failed.map(id => `<@${id}>`).join(', ')}`;
  return i.editReply({ embeds: [okEmbed(text)], allowedMentions: { parse: [] } });
}

// ============ ÉQUIPES EN VOCAL ============
// Renvoie un message d'erreur si le bot ne peut pas déplacer de joueurs vers ce salon, sinon null.
function voiceProblem(channel) {
  const perms = channel.permissionsFor(channel.guild.members.me);
  const missing = [
    [PermissionFlagsBits.ViewChannel, 'Voir le salon'],
    [PermissionFlagsBits.Connect, 'Se connecter'],
    [PermissionFlagsBits.MoveMembers, 'Déplacer des membres']
  ].filter(([flag]) => !perms?.has(flag)).map(([, label]) => `« ${label} »`);
  return missing.length ? `Il me manque ${missing.join(', ')} dans <#${channel.id}>.` : null;
}

const canMove = (i, guild) =>
  isOrganizer(i, guild) || !!i.memberPermissions?.has(PermissionFlagsBits.MoveMembers);
const cannotMove = i =>
  i.reply(errorReply("Seul l'organisateur, un admin ou quelqu'un qui peut déplacer des membres peut faire ça."));

// Salons choisis qui existent encore.
function currentVoice(i, guild) {
  const exists = id => (id && i.guild?.channels.cache.has(id) ? id : null);
  return { blue: exists(guild.voice?.blue), red: exists(guild.voice?.red) };
}

async function openVoicePicker(i, guild) {
  if (!canMove(i, guild)) return cannotMove(i);
  return i.reply(ephemeral(voicePicker(currentVoice(i, guild))));
}

// Choix d'un salon dans un des deux menus.
async function pickVoiceChannel(i, guild, side) {
  if (!canMove(i, guild)) return cannotMove(i);
  const voice = currentVoice(i, guild);
  const id = i.values[0];
  const channel = i.guild?.channels.cache.get(id);
  const refuse = note => i.update(voicePicker(voice, note));
  if (!channel) return refuse(`Je ne vois pas le salon <#${id}>. Donne-moi la permission « Voir le salon ».`);
  // On ne peut pas envoyer des joueurs dans un salon où l'on n'a pas le droit d'aller soi-même
  if (!channel.permissionsFor(i.member)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect])) {
    return refuse(`Tu n'as pas accès au salon <#${id}>.`);
  }
  if (voice[side === 'blue' ? 'red' : 'blue'] === id) return refuse('Choisis deux salons différents.');
  voice[side] = id;
  guild.voice = voice;
  save();
  return i.update(voicePicker(voice, voiceProblem(channel) ?? ''));
}

async function moveTeams(i, guild, teams) {
  if (!canMove(i, guild)) return cannotMove(i);
  const channels = currentVoice(i, guild);
  if (!channels.blue || !channels.red) return openVoicePicker(i, guild);
  for (const side of ['blue', 'red']) {
    const channel = i.guild.channels.cache.get(channels[side]);
    const problem = voiceProblem(channel);
    if (problem) return i.reply(errorReply(problem));
  }

  await i.deferReply(); // jusqu'à 10 déplacements : ça peut dépasser les 3 s accordées par Discord
  const connected = [...i.guild.voiceStates.cache.values()]
    .filter(v => v.channelId && !v.member?.user.bot)
    .map(v => ({
      id: v.id,
      channelId: v.channelId,
      names: [v.member?.displayName, v.member?.user.globalName, v.member?.user.username].filter(Boolean)
    }));
  const { moves, placed, missing } = planMoves(teams, guild.roster, connected, channels);
  const moved = [], failed = [];
  await Promise.all(moves.map(async m => {
    try {
      await i.guild.members.edit(m.userId, { channel: m.channelId, reason: 'Équipes de la custom' });
      moved.push(m);
    } catch (err) {
      // 40032 = la personne a quitté le vocal entre-temps
      if (err.code === 40032) missing.push({ name: m.name, side: m.side, linked: true });
      else {
        console.warn(`Déplacement de ${m.name} impossible :`, err.message);
        failed.push(m);
      }
    }
  }));
  return i.editReply({
    embeds: [voiceReport({ moved, placed, missing, failed }, channels)],
    allowedMentions: { parse: [] }
  });
}

// ============ ANNONCE DE CUSTOM ============
async function announce(i, guild) {
  const channel = i.channel ?? await i.client.channels.fetch(i.channelId);
  const role = i.options.getRole('mention');
  const keep = i.options.getBoolean('garder_participants') ?? false;
  const old = guild.announcement;
  const previous = { lobby: guild.lobby, waitlist: guild.waitlist };
  if (!keep) {
    guild.lobby = [];
    guild.waitlist = [];
  }
  guild.announcement = {
    messageId: null,
    channelId: channel.id,
    authorId: i.user.id,
    authorName: i.member?.displayName ?? i.user.username,
    authorAvatar: i.member?.displayAvatarURL?.() ?? i.user.displayAvatarURL(),
    when: i.options.getString('quand'),
    message: i.options.getString('message'),
    closed: false
  };
  const everyone = role?.id === i.guildId;
  let msg;
  try {
    msg = await channel.send({
      content: role ? (everyone ? '@everyone' : `<@&${role.id}>`) : undefined,
      ...announcementMessage(guild),
      allowedMentions: everyone ? { parse: ['everyone'] } : { roles: role ? [role.id] : [] }
    });
  } catch (err) {
    console.warn("Annonce non publiée :", err.message);
    guild.announcement = old;
    Object.assign(guild, previous);
    return i.reply(errorReply("Je n'arrive pas à écrire dans ce salon. Vérifie que j'ai les permissions « Voir le salon » et « Envoyer des messages »."));
  }
  guild.announcement.messageId = msg.id;
  save();
  // L'ancienne annonce n'est plus active : on retire ses boutons
  if (old?.messageId) {
    i.client.channels.fetch(old.channelId)
      .then(c => c.messages.edit(old.messageId, { components: [] }))
      .catch(() => {});
  }
  return i.reply(ephemeral({
    embeds: [okEmbed(`📢 Annonce publiée${keep ? '' : ', la liste des participants repart de zéro'}.`)]
  }));
}

// Retrouve le joueur du roster lié à ce compte Discord. Un joueur du roster pas
// encore lié et qui porte le même nom est lié automatiquement.
function linkedEntry(guild, i) {
  const byId = guild.roster.find(p => p.userId === i.user.id);
  if (byId) return byId;
  for (const n of [i.member?.displayName, i.user.globalName, i.user.username]) {
    const e = n && findByName(guild.roster, n);
    if (e && !e.userId) {
      e.userId = i.user.id;
      save();
      return e;
    }
  }
  return null;
}

// Nom libre dans le roster pour un nouveau joueur.
function freeName(guild, i) {
  const base = cleanName(i.member?.displayName) || cleanName(i.user.username) || 'Joueur';
  if (!findByName(guild.roster, base)) return base;
  const alt = cleanName(`${base} (${i.user.username})`);
  if (!findByName(guild.roster, alt)) return alt;
  let k = 2;
  while (findByName(guild.roster, `${base} ${k}`)) k++;
  return `${base} ${k}`;
}

async function announcementComponent(i, guild, action, mode, messageId) {
  const ann = guild.announcement;
  if (['join', 'leave', 'generate', 'remove', 'close'].includes(action) && ann?.messageId !== i.message.id) {
    return i.reply(errorReply('Cette annonce est terminée.'));
  }

  switch (action) {
    case 'join': {
      if (ann.closed) return i.reply(errorReply('Les inscriptions sont closes.'));
      const entry = linkedEntry(guild, i);
      // Première fois : on demande l'elo (une seule fois, il est ensuite gardé dans le roster)
      if (!entry) return i.reply(ephemeral(rankPicker('join', ann.messageId)));
      const res = addToLobby(guild, strip(entry));
      save();
      return i.reply(ephemeral(signupReply(guild, entry, res)));
    }

    case 'leave': {
      const entry = guild.roster.find(p => p.userId === i.user.id);
      const out = removeFromLobby(guild, entry?.name ?? i.member?.displayName ?? '');
      if (!out) return i.reply(errorReply("Tu n'étais pas inscrit."));
      save();
      const promoted = out.promoted ? ` **${out.promoted.name}** passe des remplaçants aux participants.` : '';
      return i.reply(ephemeral({ embeds: [okEmbed(`👋 Tu es désinscrit.${promoted}`)] }));
    }

    case 'generate':
      return generate(i, guild);

    case 'remove': // ouvre le menu des joueurs à retirer
      if (!isOrganizer(i, guild)) {
        return i.reply(errorReply("Seul l'organisateur ou un admin du serveur peut retirer un joueur."));
      }
      if (!guild.lobby.length && !guild.waitlist.length) return i.reply(errorReply("Personne n'est inscrit."));
      return i.reply(ephemeral(removePicker(guild, ann.messageId)));

    case 'kick': { // choix dans ce menu (`mode` contient l'ID de l'annonce)
      if (ann?.messageId !== mode) {
        return i.update({ content: '', embeds: [okEmbed('Cette annonce est terminée.')], components: [] });
      }
      if (!isOrganizer(i, guild)) {
        return i.reply(errorReply("Seul l'organisateur ou un admin du serveur peut retirer un joueur."));
      }
      const out = removeManyFromLobby(guild, i.values);
      save();
      return i.update({ content: '', embeds: [removedEmbed(out)], components: [] });
    }

    case 'close': {
      if (!isOrganizer(i, guild)) {
        return i.reply(errorReply("Seul l'organisateur ou un admin du serveur peut clôturer les inscriptions."));
      }
      ann.closed = true;
      save();
      return i.update(announcementMessage(guild));
    }

    case 'change': // bouton « Changer mon rang » sous la confirmation
      return i.update(rankPicker('change'));

    case 'rank': { // choix dans le menu des rangs
      const level = Number(i.values[0]);
      let entry = guild.roster.find(p => p.userId === i.user.id);
      if (entry) {
        upsertRoster(guild, entry.name, level);
      } else {
        const name = freeName(guild, i);
        upsertRoster(guild, name, level);
        entry = findByName(guild.roster, name);
        entry.userId = i.user.id;
        save();
      }
      let res = null;
      if (mode === 'join') {
        const current = guild.announcement;
        if (!current || current.messageId !== messageId || current.closed) {
          return i.update({
            content: '',
            embeds: [okEmbed(`✅ Rang enregistré (${rankText(level)}), mais les inscriptions à cette custom sont fermées.`)],
            components: []
          });
        }
        res = addToLobby(guild, strip(entry));
        save();
      }
      return i.update(signupReply(guild, entry, res));
    }
  }
}

// ============ BOUTONS & MENUS ============
async function component(i, guild) {
  const [scope, action, ...rest] = i.customId.split(':');

  if (scope === 'ann') return announcementComponent(i, guild, action, ...rest);

  if (scope === 'vocal') {
    if (action === 'open') return openVoicePicker(i, guild);
    if (action === 'blue' || action === 'red') return pickVoiceChannel(i, guild, action);
    return;
  }

  if (scope === 'lobby') {
    switch (action) {
      case 'generate': return generate(i, guild);
      case 'clear': guild.lobby = []; guild.waitlist = []; break;
      case 'toggleRoles': guild.randomRoles = !guild.randomRoles; break;
      case 'toggleChamps': guild.randomChamps = !guild.randomChamps; break;
      case 'select': {
        const offered = new Set(i.component.options.map(o => normalize(o.value)));
        const chosen = new Set(i.values.map(normalize));
        const lobby = guild.lobby.filter(p => !offered.has(normalize(p.name)) || chosen.has(normalize(p.name)));
        for (const v of i.values) {
          const entry = findByName(guild.roster, v);
          if (entry && !findByName(lobby, entry.name)) lobby.push(strip(entry));
        }
        if (lobby.length > TEAM_SLOTS) return i.reply(errorReply(`Maximum ${TEAM_SLOTS} participants.`));
        guild.lobby = lobby;
        guild.waitlist = guild.waitlist.filter(p => !findByName(lobby, p.name));
        break;
      }
      default: return;
    }
    save();
    return i.update(lobbyPanel(guild));
  }

  if (scope === 'res') {
    const result = guild.results[i.message.id];
    if (!result) return i.reply(errorReply('Ce tirage a expiré — relance `/equipes`.'));
    if (action === 'voice') return moveTeams(i, guild, result);
    if (action === 'new') {
      // Nouveau tirage = nouveau message en bas du salon (pas besoin de remonter).
      // L'ancien reste visible mais perd ses boutons, pour qu'on ne se trompe pas de tirage.
      await postTeams(i, guild, decorateTeams(balanceTeams([...result.blue, ...result.red].map(strip)), guild));
      await i.message.edit({ components: [] }).catch(() => {});
      return;
    }
    let teams;
    switch (action) {
      case 'roles':
        teams = decorateTeams(result, guild);
        break;
      case 'champs':
        teams = rerollChampions(applyMode(result, guild));
        break;
      case 'one': {
        const [side, idx] = i.values[0].split(':');
        teams = rerollOneChampion(applyMode(result, guild), side, Number(idx));
        break;
      }
      case 'toggleRoles':
      case 'toggleChamps':
        if (action === 'toggleRoles') guild.randomRoles = !guild.randomRoles;
        else guild.randomChamps = !guild.randomChamps;
        teams = applyMode(result, guild);
        break;
      default: return;
    }
    storeResult(guild, i.message.id, teams);
    return i.update(resultMessage(teams, guild));
  }
}
