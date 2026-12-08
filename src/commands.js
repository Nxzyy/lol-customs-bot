// Définition des commandes slash (enregistrées automatiquement au démarrage du bot).
import { ChannelType, InteractionContextType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { RANKS, MAX_NAME_LENGTH } from './data.js';

const RANK_CHOICES = RANKS.map(r => ({ name: `${r.n} · ${r.name}`, value: r.n }));

const nameOption = (o, name, description) => o
  .setName(name).setDescription(description)
  .setRequired(true).setMaxLength(MAX_NAME_LENGTH).setAutocomplete(true);

export const commands = [
  new SlashCommandBuilder()
    .setName('rangs')
    .setDescription("Affiche l'échelle des rangs (0 à 10) utilisée pour l'équilibrage")
    .setContexts(InteractionContextType.Guild),

  new SlashCommandBuilder()
    .setName('roster')
    .setDescription('Gérer les joueurs permanents')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand(s => s
      .setName('ajouter')
      .setDescription('Enregistrer un joueur (ou changer son rang)')
      .addStringOption(o => nameOption(o, 'nom', 'Nom du joueur'))
      .addIntegerOption(o => o.setName('rang').setDescription('Rang du joueur').setRequired(true).addChoices(...RANK_CHOICES))
      .addUserOption(o => o.setName('membre').setDescription('Compte Discord lié (pour /lobby vocal)')))
    .addSubcommand(s => s
      .setName('retirer')
      .setDescription('Supprimer un joueur du roster')
      .addStringOption(o => nameOption(o, 'nom', 'Nom du joueur')))
    .addSubcommand(s => s
      .setName('liste')
      .setDescription('Voir tous les joueurs permanents')),

  new SlashCommandBuilder()
    .setName('lobby')
    .setDescription('Gérer les participants du prochain tirage')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand(s => s
      .setName('voir')
      .setDescription('Afficher le panneau des participants'))
    .addSubcommand(s => s
      .setName('ajouter')
      .setDescription('Ajouter un participant (rang repris du roster si connu)')
      .addStringOption(o => nameOption(o, 'joueur', 'Nom du joueur'))
      .addIntegerOption(o => o.setName('rang').setDescription('Rang (par défaut : celui du roster, sinon Platine)').addChoices(...RANK_CHOICES)))
    .addSubcommand(s => s
      .setName('retirer')
      .setDescription('Retirer un participant')
      .addStringOption(o => nameOption(o, 'joueur', 'Nom du joueur')))
    .addSubcommand(s => s
      .setName('charger')
      .setDescription('Remplir les slots avec les 10 premiers joueurs du roster'))
    .addSubcommand(s => s
      .setName('vocal')
      .setDescription('Ajouter les membres de ton salon vocal'))
    .addSubcommand(s => s
      .setName('vider')
      .setDescription('Vider tous les slots (le roster est conservé)')),

  new SlashCommandBuilder()
    .setName('annonce')
    .setDescription('Annoncer une custom : chacun clique pour indiquer sa présence')
    .setContexts(InteractionContextType.Guild)
    .addStringOption(o => o.setName('quand').setDescription('Ex : ce soir 21h').setMaxLength(100))
    .addStringOption(o => o.setName('message').setDescription("Texte de l'annonce").setMaxLength(500))
    .addRoleOption(o => o.setName('mention').setDescription('Rôle à mentionner (ou @everyone)'))
    .addBooleanOption(o => o.setName('garder_participants').setDescription('Garder les participants actuels (par défaut la liste repart de zéro)')),

  new SlashCommandBuilder()
    .setName('equipes')
    .setDescription('Générer deux équipes équilibrées avec les participants')
    .setContexts(InteractionContextType.Guild)
    .addBooleanOption(o => o.setName('roles').setDescription('Rôles aléatoires (mémorisé pour la suite)'))
    .addBooleanOption(o => o.setName('champions').setDescription('Champions aléatoires (mémorisé pour la suite)')),

  new SlashCommandBuilder()
    .setName('vocaux')
    .setDescription('Choisir les deux salons vocaux où envoyer les équipes')
    .setContexts(InteractionContextType.Guild),

  new SlashCommandBuilder()
    .setName('inscrire')
    .setDescription("Inscrire un joueur à la main à la custom, avec son elo (gardé dans le roster)")
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption(o => o.setName('rang').setDescription('Elo du joueur').setRequired(true).addChoices(...RANK_CHOICES))
    .addStringOption(o => o.setName('nom').setDescription('Nom du joueur (par défaut : le pseudo du membre)').setMaxLength(MAX_NAME_LENGTH).setAutocomplete(true))
    .addUserOption(o => o.setName('membre').setDescription('Compte Discord du joueur (pour le retrouver en vocal)')),

  new SlashCommandBuilder()
    .setName('move')
    .setDescription("Déplacer tout le monde d'un salon vocal vers un autre")
    .setContexts(InteractionContextType.Guild)
    .setDefaultMemberPermissions(PermissionFlagsBits.MoveMembers)
    .addChannelOption(o => o.setName('vers').setDescription('Salon vocal de destination').setRequired(true)
      .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice))
    .addChannelOption(o => o.setName('depuis').setDescription('Salon à vider (par défaut : celui où tu es)')
      .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice))
].map(c => c.toJSON());
