// Met à jour le message d'annonce quand la liste des participants change.
// Regroupe les modifications rapprochées (plusieurs clics d'affilée => une seule édition).
import { announcementMessage } from './render.js';
import { save } from './store.js';

const timers = new Map();

export function scheduleAnnouncementSync(client, guild) {
  const ann = guild.announcement;
  if (!ann?.messageId) return;
  clearTimeout(timers.get(ann.messageId));
  timers.set(ann.messageId, setTimeout(async () => {
    timers.delete(ann.messageId);
    if (guild.announcement !== ann) return;
    try {
      const channel = await client.channels.fetch(ann.channelId);
      await channel.messages.edit(ann.messageId, announcementMessage(guild));
    } catch (err) {
      // 10003 = salon supprimé, 10008 = message supprimé : on oublie l'annonce
      if ((err.code === 10003 || err.code === 10008) && guild.announcement === ann) {
        guild.announcement = null;
        save();
      } else {
        console.warn("Impossible de mettre à jour l'annonce :", err.message);
      }
    }
  }, 400));
}
