// Emojis du bot : les emblèmes de rang et icônes de rôle du site sont
// uploadés une fois comme "emojis d'application" (visibles sur tous les serveurs).
// Si ça échoue ou si CUSTOM_EMOJIS=false, on retombe sur des emojis unicode.
import path from 'node:path';
import { RANKS, ROLES } from './data.js';

const ASSETS_BASE = (process.env.ASSETS_BASE_URL || 'https://rababoy.vercel.app').replace(/\/$/, '');
const cache = { rank: {}, role: {} };

export async function setupEmojis(client) {
  if (process.env.CUSTOM_EMOJIS === 'false') return;
  const wanted = [
    ...RANKS.filter(r => r.asset).map(r => ({ kind: 'rank', key: r.n, asset: r.asset })),
    ...ROLES.map(r => ({ kind: 'role', key: r.name, asset: r.asset }))
  ].map(w => ({ ...w, name: `lol_${w.kind}_${path.basename(w.asset, '.png')}` }));

  let existing;
  try {
    existing = await client.application.emojis.fetch();
  } catch (err) {
    console.warn('Emojis personnalisés indisponibles, emojis unicode utilisés :', err.message);
    return;
  }
  let created = 0;
  for (const w of wanted) {
    try {
      let emoji = existing.find(e => e.name === w.name);
      if (!emoji) {
        emoji = await client.application.emojis.create({ attachment: `${ASSETS_BASE}/${w.asset}`, name: w.name });
        created++;
      }
      cache[w.kind][w.key] = emoji.toString();
    } catch (err) {
      console.warn(`Emoji ${w.name} non créé (${err.message}), emoji unicode utilisé.`);
    }
  }
  if (created) console.log(`${created} emoji(s) de rang/rôle créé(s).`);
}

export const rankEmoji = level => cache.rank[level] || RANKS[level].emoji;
export const roleEmoji = role => cache.role[role] || ROLES.find(r => r.name === role)?.emoji || '';
