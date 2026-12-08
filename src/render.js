// Tout ce qui s'affiche dans Discord : embeds, boutons, menus.
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelSelectMenuBuilder, ChannelType, EmbedBuilder, MessageFlags,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder
} from 'discord.js';
import { RANKS, TEAM_SLOTS, champDisplay, champSplashUrl, normalize } from './data.js';
import { rankEmoji, roleEmoji } from './emojis.js';
import { teamTotal } from './balance.js';

export const COLORS = { accent: 0x8b7cf6, blue: 0x3b82f6, red: 0xef4444, ok: 0x22c55e };
const ROSTER_SELECT_LIMIT = 25; // limite Discord d'options par menu

const rankLabel = level => `${rankEmoji(level)} ${RANKS[level].name}`;
const escapeMd = s => String(s).replace(/([\\*_`~|>[\]()])/g, '\\$1');
const onOff = v => (v ? '✓' : '✗');

function limitLines(lines, max = 4000) {
  let out = '';
  for (let i = 0; i < lines.length; i++) {
    const next = out ? `${out}\n${lines[i]}` : lines[i];
    if (next.length > max) return `${out}\n… et ${lines.length - i} de plus`;
    out = next;
  }
  return out;
}

// ============ RANGS ============
export function ranksEmbed() {
  return new EmbedBuilder()
    .setColor(COLORS.accent)
    .setTitle('🏆 Rangs — du plus faible au plus fort')
    .setDescription(RANKS.map(r => `\`${String(r.n).padStart(2)}\` ${rankEmoji(r.n)} **${r.name}**`).join('\n'));
}

// ============ ROSTER ============
export function rosterEmbed(guild) {
  const lines = guild.roster.map(p =>
    `${rankEmoji(p.level)} **${escapeMd(p.name)}** — ${RANKS[p.level].name} (${p.level})${p.userId ? ` · <@${p.userId}>` : ''}`
  );
  return new EmbedBuilder()
    .setColor(COLORS.accent)
    .setTitle(`👥 Joueurs permanents (${guild.roster.length})`)
    .setDescription(lines.length
      ? limitLines(lines)
      : "Aucun joueur enregistré. Ajoute-en avec `/roster ajouter`.");
}

// ============ PANNEAU PARTICIPANTS ============
export function lobbyPanel(guild, content) {
  const total = teamTotal(guild.lobby);
  const lines = guild.lobby.map((p, i) =>
    `\`${String(i + 1).padStart(2)}\` ${rankEmoji(p.level)} **${escapeMd(p.name)}** — ${RANKS[p.level].name} (${p.level})`
  );
  const waiting = guild.waitlist?.length
    ? `\n\n🕒 **Remplaçants :** ${guild.waitlist.map(p => escapeMd(p.name)).join(', ')}`
    : '';
  const embed = new EmbedBuilder()
    .setColor(COLORS.accent)
    .setTitle(`🎮 Participants (${guild.lobby.length}/${TEAM_SLOTS})`)
    .setDescription((lines.length
      ? lines.join('\n')
      : '_Aucun participant. Choisis des joueurs dans le menu ci-dessous ou utilise `/lobby ajouter`._') + waiting)
    .setFooter({ text: `Force totale ${total} · Rôles aléatoires ${onOff(guild.randomRoles)} · Champions aléatoires ${onOff(guild.randomRoles && guild.randomChamps)}` });

  const rows = [];
  const options = guild.roster.slice(0, ROSTER_SELECT_LIMIT);
  if (options.length) {
    const optionKeys = new Set(options.map(p => normalize(p.name)));
    const kept = guild.lobby.filter(p => !optionKeys.has(normalize(p.name))).length;
    const room = TEAM_SLOTS - kept;
    const lobbyKeys = new Set(guild.lobby.map(p => normalize(p.name)));
    const menu = new StringSelectMenuBuilder()
      .setCustomId('lobby:select')
      .setPlaceholder(guild.roster.length > ROSTER_SELECT_LIMIT
        ? `Participants depuis le roster (${ROSTER_SELECT_LIMIT} premiers)`
        : `Choisir les participants dans le roster (${guild.roster.length})`)
      .setMinValues(0)
      .setMaxValues(Math.max(1, Math.min(room, options.length)))
      .setDisabled(room <= 0)
      .addOptions(options.map(p => new StringSelectMenuOptionBuilder()
        .setLabel(p.name.slice(0, 100))
        .setValue(p.name.slice(0, 100))
        .setDescription(`${p.level} · ${RANKS[p.level].name}`)
        .setEmoji(rankEmoji(p.level))
        .setDefault(lobbyKeys.has(normalize(p.name)))));
    rows.push(new ActionRowBuilder().addComponents(menu));
  }
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('lobby:generate').setLabel('Générer les équipes').setEmoji('⚡').setStyle(ButtonStyle.Primary),
    ...modeButtons(guild, 'lobby'),
    new ButtonBuilder().setCustomId('lobby:clear').setLabel('Vider').setEmoji('🗑️').setStyle(ButtonStyle.Danger)
      .setDisabled(!guild.lobby.length)
  ));
  return { content: content ?? '', embeds: [embed], components: rows, allowedMentions: { parse: [] } };
}

function modeButtons(guild, prefix) {
  return [
    new ButtonBuilder().setCustomId(`${prefix}:toggleRoles`)
      .setLabel(`Rôles aléatoires ${onOff(guild.randomRoles)}`)
      .setStyle(guild.randomRoles ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`${prefix}:toggleChamps`)
      .setLabel(`Champions aléatoires ${onOff(guild.randomRoles && guild.randomChamps)}`)
      .setStyle(guild.randomRoles && guild.randomChamps ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setDisabled(!guild.randomRoles)
  ];
}

// ============ RÉSULTAT ============
function playerLine(p, i) {
  const champ = p.champ ? ` · 🏆 [${champDisplay(p.champ)}](${champSplashUrl(p.champ)})` : '';
  const left = p.role ? `${roleEmoji(p.role)} \`${p.role.padEnd(7)}\`` : `\`${i + 1}\``;
  return `${left} **${escapeMd(p.name)}** · ${rankLabel(p.level)}${champ}`;
}

function teamEmbed(team, side) {
  const blue = side === 'blue';
  return new EmbedBuilder()
    .setColor(blue ? COLORS.blue : COLORS.red)
    .setTitle(`${blue ? '🔵 Équipe Bleue' : '🔴 Équipe Rouge'} · Force ${teamTotal(team)}`)
    .setDescription(team.map(playerLine).join('\n'));
}

export function resultMessage(teams, guild) {
  const roles = guild.randomRoles;
  const champs = roles && guild.randomChamps;
  const diff = Math.abs(teamTotal(teams.blue) - teamTotal(teams.red));
  const red = teamEmbed(teams.red, 'red').setFooter({ text: `Écart de force : ${diff}` });

  const actions = [
    new ButtonBuilder().setCustomId('res:new').setLabel('Nouvelles équipes').setEmoji('🔀').setStyle(ButtonStyle.Primary)
  ];
  if (roles) actions.push(new ButtonBuilder().setCustomId('res:roles').setLabel('Re-roll les rôles').setEmoji('🎲').setStyle(ButtonStyle.Secondary));
  if (champs) actions.push(new ButtonBuilder().setCustomId('res:champs').setLabel('Re-roll les champions').setEmoji('🏆').setStyle(ButtonStyle.Secondary));

  actions.push(new ButtonBuilder().setCustomId('res:voice').setLabel('Envoyer en vocal').setEmoji('🔊').setStyle(ButtonStyle.Success));

  const rows = [
    new ActionRowBuilder().addComponents(actions),
    new ActionRowBuilder().addComponents(
      ...modeButtons(guild, 'res'),
      new ButtonBuilder().setCustomId('vocal:open').setLabel('Choisir les salons').setEmoji('⚙️').setStyle(ButtonStyle.Secondary)
    )
  ];
  if (champs) {
    const opts = [];
    for (const side of ['blue', 'red']) {
      teams[side].forEach((p, i) => opts.push(new StringSelectMenuOptionBuilder()
        .setLabel(p.name.slice(0, 100))
        .setValue(`${side}:${i}`)
        .setDescription(`${side === 'blue' ? 'Bleue' : 'Rouge'} · ${p.role} · ${champDisplay(p.champ ?? '?')}`)
        .setEmoji(roleEmoji(p.role))));
    }
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId('res:one')
      .setPlaceholder('🎲 Re-roll le champion de…')
      .addOptions(opts)));
  }

  return {
    content: '',
    embeds: [teamEmbed(teams.blue, 'blue'), red],
    components: rows,
    allowedMentions: { parse: [] }
  };
}

// ============ ANNONCE DE CUSTOM ============
export function announcementMessage(guild) {
  const ann = guild.announcement;
  const closed = !!ann.closed;
  const players = guild.lobby.map((p, i) =>
    `\`${String(i + 1).padStart(2)}\` ${rankEmoji(p.level)} **${escapeMd(p.name)}** — ${RANKS[p.level].name}`
  );
  const parts = [];
  if (ann.when) parts.push(`🕒 **${escapeMd(ann.when)}**`);
  if (ann.message) parts.push(ann.message);
  parts.push(`**Participants (${guild.lobby.length}/${TEAM_SLOTS})**\n${players.join('\n') || "_Personne pour l'instant…_"}`);
  if (guild.waitlist.length) {
    parts.push(`**🕒 Remplaçants (${guild.waitlist.length})**\n${limitLines(
      guild.waitlist.map((p, i) => `\`${i + 1}\` ${rankEmoji(p.level)} ${escapeMd(p.name)}`), 1200)}`);
  }

  const embed = new EmbedBuilder()
    .setColor(closed ? 0x6b7280 : COLORS.accent)
    .setAuthor({ name: `Organisée par ${ann.authorName}`, iconURL: ann.authorAvatar || undefined })
    .setTitle(closed ? '🔒 Custom LoL — inscriptions closes' : '📢 Custom LoL — inscriptions ouvertes')
    .setDescription(parts.join('\n\n'))
    .setFooter({ text: closed
      ? 'Les inscriptions sont closes.'
      : "Clique sur ✅ Présent pour t'inscrire · ton elo n'est demandé qu'une seule fois" });

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ann:join').setLabel('Présent').setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(closed),
      new ButtonBuilder().setCustomId('ann:leave').setLabel('Absent').setEmoji('❌').setStyle(ButtonStyle.Secondary).setDisabled(closed),
      new ButtonBuilder().setCustomId('ann:generate').setLabel('Générer les équipes').setEmoji('⚡').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('ann:remove').setLabel('Retirer un joueur').setEmoji('➖').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('ann:close').setLabel('Clôturer').setEmoji('🔒').setStyle(ButtonStyle.Danger).setDisabled(closed)
    )]
  };
}

// Menu (visible seulement par la personne) pour choisir son elo.
export function rankPicker(mode, messageId = '') {
  return {
    content: mode === 'join'
      ? "🎯 **Quel est ton elo ?** Choisis ton rang pour t'inscrire. Il sera retenu pour les prochaines customs."
      : '🎯 Choisis ton nouveau rang :',
    embeds: [],
    components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId(`ann:rank:${mode}:${messageId}`)
      .setPlaceholder('Ton rang')
      .addOptions(RANKS.map(r => new StringSelectMenuOptionBuilder()
        .setLabel(`${r.n} · ${r.name}`)
        .setValue(String(r.n))
        .setEmoji(rankEmoji(r.n)))))]
  };
}

// Menu (visible seulement par l'organisateur) pour retirer un ou plusieurs inscrits.
export function removePicker(guild, messageId) {
  const seen = new Set();
  const options = [];
  for (const [list, label] of [[guild.lobby, 'Participant'], [guild.waitlist, 'Remplaçant']]) {
    for (const p of list) {
      const key = normalize(p.name);
      if (seen.has(key) || options.length >= ROSTER_SELECT_LIMIT) continue;
      seen.add(key);
      options.push(new StringSelectMenuOptionBuilder()
        .setLabel(p.name.slice(0, 100))
        .setValue(p.name.slice(0, 100))
        .setDescription(`${label} · ${RANKS[p.level].name}`)
        .setEmoji(rankEmoji(p.level)));
    }
  }
  return {
    content: '➖ **Qui veux-tu retirer ?** Tu peux choisir plusieurs joueurs.',
    embeds: [],
    components: [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId(`ann:kick:${messageId}`)
      .setPlaceholder('Joueurs à retirer')
      .setMinValues(1)
      .setMaxValues(options.length)
      .addOptions(options))]
  };
}

export function removedEmbed({ removed, promoted }) {
  const names = list => list.map(p => `**${escapeMd(p.name)}**`).join(', ');
  if (!removed.length) return okEmbed("Ces joueurs n'étaient déjà plus inscrits.");
  const lines = [`➖ Retiré : ${names(removed)}`];
  if (promoted.length) lines.push(`⬆️ Passe de remplaçant à participant : ${names(promoted)}`);
  return okEmbed(lines.join('\n'));
}

// Menus (visibles seulement par la personne) pour choisir les deux salons vocaux.
export function voicePicker(voice, note = '') {
  const ready = voice.blue && voice.red;
  const lines = [
    '🔊 **Dans quels salons vocaux envoyer les équipes ?**',
    ready ? '✅ Salons enregistrés. Clique maintenant sur **🔊 Envoyer en vocal** sous les équipes.' : 'Choisis un salon dans chaque menu.'
  ];
  if (note) lines.push(`⚠️ ${note}`);
  const menu = (side, placeholder) => {
    const select = new ChannelSelectMenuBuilder()
      .setCustomId(`vocal:${side}`)
      .setPlaceholder(placeholder)
      .setChannelTypes(ChannelType.GuildVoice);
    if (voice[side]) select.setDefaultChannels(voice[side]);
    return new ActionRowBuilder().addComponents(select);
  };
  return {
    content: lines.join('\n'),
    embeds: [],
    components: [menu('blue', "🔵 Salon de l'équipe bleue"), menu('red', "🔴 Salon de l'équipe rouge")]
  };
}

// Bilan du déplacement des équipes en vocal.
export function voiceReport({ moved, placed, missing, failed }, channels) {
  const names = list => list.map(p => escapeMd(p.name)).join(', ');
  const lines = [];
  for (const [side, emoji] of [['blue', '🔵'], ['red', '🔴']]) {
    const there = [...placed, ...moved].filter(p => p.side === side);
    lines.push(`${emoji} <#${channels[side]}> : ${names(there) || '_personne_'}`);
  }
  if (missing.length) {
    lines.push('', `🔇 Pas trouvés en vocal : ${names(missing)}`);
    const unlinked = missing.filter(p => !p.linked);
    if (unlinked.length) {
      lines.push(`❔ Sans compte Discord lié : ${names(unlinked)}. Lie-les avec \`/roster ajouter\` et l'option \`membre\`.`);
    }
    lines.push('Une fois tout le monde en vocal, reclique sur 🔊.');
  }
  if (failed.length) lines.push('', `⚠️ Déplacement refusé par Discord : ${names(failed)}`);
  return new EmbedBuilder()
    .setColor(failed.length || missing.length ? COLORS.accent : COLORS.ok)
    .setTitle('🔊 Équipes envoyées en vocal')
    .setDescription(lines.join('\n'));
}

// Confirmation d'inscription (visible seulement par la personne).
export function signupReply(guild, entry, res) {
  const who = `**${escapeMd(entry.name)}** — ${rankEmoji(entry.level)} ${RANKS[entry.level].name}`;
  let text;
  if (!res) text = `🔁 Ton rang est maintenant ${rankEmoji(entry.level)} **${RANKS[entry.level].name}**.`;
  else if (res.where === 'lobby') {
    text = res.isNew
      ? `✅ Tu es inscrit : ${who} (${guild.lobby.length}/${TEAM_SLOTS})`
      : `👍 Tu es déjà inscrit : ${who}`;
  } else {
    const pos = guild.waitlist.findIndex(p => normalize(p.name) === normalize(entry.name)) + 1;
    text = `🕒 La partie est pleine, tu es **remplaçant n°${pos}** : ${who}\nTu monteras automatiquement si quelqu'un se désinscrit.`;
  }
  return {
    content: '',
    embeds: [okEmbed(text)],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ann:change').setLabel('Changer mon rang').setEmoji('🔁').setStyle(ButtonStyle.Secondary)
    )]
  };
}

export const okEmbed = text => new EmbedBuilder().setColor(COLORS.ok).setDescription(text);

export const errorReply = msg => ({
  embeds: [new EmbedBuilder().setColor(COLORS.red).setDescription(`❌ ${msg}`)],
  flags: MessageFlags.Ephemeral
});
