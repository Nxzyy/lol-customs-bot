import http from 'node:http';
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { commands } from './commands.js';
import { setupEmojis } from './emojis.js';
import { handleInteraction } from './handlers.js';
import { flush } from './store.js';

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('DISCORD_TOKEN manquant : copie .env.example en .env et colle le token de ton bot.');
  process.exit(1);
}

const client = new Client({
  // Aucun intent privilégié requis. GuildVoiceStates sert à /lobby vocal et à « Envoyer en vocal ».
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]
});

client.once(Events.ClientReady, async c => {
  console.log(`✅ Connecté en tant que ${c.user.tag}`);

  const guildId = process.env.GUILD_ID;
  if (guildId) {
    await c.application.commands.set(commands, guildId); // instantané sur ce serveur
    await c.application.commands.set([]);                // évite les doublons globaux
    console.log(`Commandes enregistrées sur le serveur ${guildId}.`);
  } else {
    await c.application.commands.set(commands);
    console.log('Commandes enregistrées globalement.');
  }

  await setupEmojis(c);

  // Voir salons, Envoyer, Liens intégrés, Emojis externes, Se connecter, Déplacer des membres
  const perms = 1024 + 2048 + 16384 + 262144 + 1048576 + 16777216;
  console.log(`Lien d'invitation : https://discord.com/oauth2/authorize?client_id=${c.user.id}&scope=bot+applications.commands&permissions=${perms}`);
});

client.on(Events.InteractionCreate, handleInteraction);
client.on(Events.Error, err => console.error('Erreur client :', err));

// Render envoie SIGTERM avant chaque redéploiement : on termine la sauvegarde avant de quitter.
let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    if (stopping) return;
    stopping = true;
    await Promise.race([flush(), new Promise(r => setTimeout(r, 10_000))]);
    client.destroy();
    process.exit(0);
  });
}

// Render (Web Service) exige qu'on écoute sur le port qu'il fournit, sinon le déploiement échoue.
// Cette petite page permet aussi à un service de ping (UptimeRobot…) de garder le bot éveillé.
if (process.env.PORT) {
  http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(client.isReady() ? `OK — ${client.user.tag}` : 'Bot en cours de connexion');
  }).listen(process.env.PORT, () => console.log(`Page de santé sur le port ${process.env.PORT}`));
}

client.login(token);
