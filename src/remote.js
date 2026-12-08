// Accès à la base Upstash Redis (gratuite) par son API REST, sans dépendance.
// Sur Render, le disque est effacé à chaque redéploiement : les données vivent donc ici.
// Si UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN ne sont pas définis, le bot
// garde l'ancien fonctionnement (fichier data/guilds.json).

const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

export const remoteEnabled = !!(url && token);
export const REMOTE_KEY = process.env.REDIS_KEY?.trim() || 'lol-customs:guilds';

// Envoie une commande Redis, ex. ['GET', 'cle'] ou ['SET', 'cle', 'valeur'].
export async function redis(command) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(10_000)
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(body.error || `HTTP ${res.status}`);
  return body.result;
}
