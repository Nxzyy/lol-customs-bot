# LoL Customs — bot Discord

Version Discord de [rababoy.vercel.app](https://rababoy.vercel.app/) : on choisit le rang de chaque joueur,
le bot fait deux équipes équilibrées, avec en option des rôles et des champions aléatoires.

Même algorithme que le site (meilleure répartition possible, tirée au hasard parmi les ex æquo),
mêmes rangs 0–10, même liste de champions par rôle.

<!-- Ajoute ici une capture ou un GIF du bot en action, par exemple : ![Démo](docs/demo.gif) -->

## En bref

- **Équipes équilibrées selon l'elo**, de 2v2 à 5v5, avec rôles et champions aléatoires en option
- **Annonces de custom avec inscriptions en un clic** : liste d'attente, remplaçants promus automatiquement, clôture réservée à l'organisateur
- **Intégration vocale** : ajoute les membres de ton salon vocal au tirage et envoie chaque équipe dans son salon
- **Données séparées par serveur**, sauvegardées dans Redis (Upstash) pour survivre aux redéploiements
- **Interface Discord moderne** : commandes slash avec autocomplétion, boutons, menus, réponses visibles par la seule personne concernée
- **Testé** : `npm test` (runner de tests intégré à Node)

**Stack :** Node.js, discord.js v14, Upstash Redis, hébergement Render avec déploiement automatique depuis GitHub.

> Besoin d'un bot sur mesure pour ton serveur ? Contacte-moi sur Discord : **rrbn1**

## Installation

1. **Créer le bot** sur <https://discord.com/developers/applications> → *New Application* →
   onglet **Bot** → *Reset Token* → copie le token. Aucun « Privileged Gateway Intent » n'est nécessaire.
2. **Configurer** (Node.js 20.6 ou plus récent) :
   ```powershell
   npm install
   Copy-Item .env.example .env
   ```
   Colle le token dans `.env` (`DISCORD_TOKEN=...`). Pour tester sur un seul serveur avec des commandes
   visibles tout de suite, mets aussi son ID dans `GUILD_ID` (clic droit sur le serveur → *Copier l'identifiant*,
   mode développeur activé).
3. **Lancer** :
   ```powershell
   npm start
   ```
   La console affiche un **lien d'invitation** : ouvre-le pour ajouter le bot à ton serveur.

Au premier démarrage, le bot crée ses emojis (emblèmes de rang et icônes de rôle du site) dans
l'onglet *Emojis* de l'application. Si tu préfères des emojis classiques : `CUSTOM_EMOJIS=false` dans `.env`.

## Commandes

| Commande | Équivalent sur le site |
|---|---|
| `/rangs` | Le bloc « Rangs » |
| `/roster ajouter nom rang [membre]` | « Joueurs permanents » → + Ajouter (ou changer le rang). `membre` lie un compte Discord pour `/lobby vocal` |
| `/roster retirer nom` · `/roster liste` | Le × sur un joueur · la liste |
| `/lobby voir` | Le bloc « Participants » : menu pour cocher les joueurs du roster + boutons Générer / Rôles / Champions / Vider |
| `/lobby ajouter joueur [rang]` | Remplir un slot (rang du roster repris automatiquement, sinon Platine) |
| `/lobby retirer joueur` · `/lobby vider` | Vider un slot · 🗑 Vider |
| `/lobby charger` | « Charger les 10 premiers dans les slots » |
| `/lobby vocal` | *Nouveau* : ajoute les membres de ton salon vocal |
| `/equipes [roles] [champions]` | ⚡ Générer les équipes |
| `/annonce [quand] [message] [mention] [garder_participants]` | *Nouveau* : annonce de custom avec inscriptions (voir ci-dessous) |
| `/inscrire rang [nom] [membre]` | *Nouveau* : inscrire quelqu'un à la main à la custom avec son elo (remplaçant si c'est plein). L'elo est gardé dans le roster |
| `/move vers [depuis]` | *Nouveau* : déplacer tout un salon vocal dans un autre (par défaut celui où tu es). Réservé à ceux qui peuvent « Déplacer des membres » |

### Annonce de custom

`/annonce quand:ce soir 21h mention:@LoL` publie une annonce avec 4 boutons :

- **✅ Présent** : la première fois, le bot demande son elo à la personne, dans un message que seule elle voit,
  et l'enregistre dans le roster, lié à son compte Discord. Ensuite, c'est **un seul clic** pour toutes les
  customs suivantes, même après un redémarrage du bot. Un joueur déjà dans le roster avec le même nom est
  reconnu automatiquement. Le bouton **🔁 Changer mon rang** permet de corriger son elo.
- **❌ Absent** : se désinscrire. Au-delà de 10 inscrits, les suivants sont **remplaçants** et le premier
  monte automatiquement quand quelqu'un se désinscrit.
- **⚡ Générer les équipes** : fait le tirage avec les inscrits.
- **🔒 Clôturer** : ferme les inscriptions. Réservé à l'organisateur et aux admins du serveur.

L'annonce se met à jour toute seule, y compris quand on utilise `/lobby`. Une nouvelle annonce remet la liste
des participants à zéro, sauf avec `garder_participants:True`, et désactive l'ancienne.

Sous le résultat : 🔀 Nouvelles équipes (publie un nouveau message en bas du salon, l'ancien perd ses boutons), 🎲 Re-roll les rôles, 🏆 Re-roll les champions, les interrupteurs
Rôles/Champions, et un menu pour re-roll le champion d'un seul joueur.

Différences avec le site :
- Les données (roster, participants, options) sont enregistrées **par serveur Discord** dans `data/guilds.json`, partagées par tous les membres.
- Ça marche aussi à 4, 6 ou 8 joueurs (2v2 à 4v4), pas seulement en 5v5.
- Un même champion ne peut pas sortir dans les deux équipes.
- Pas d'easter eggs : aucun joueur n'est avantagé, pas d'alerte « Gog et Magog ».

Pour limiter qui peut utiliser une commande (ex. `/roster`) : *Paramètres du serveur → Intégrations → le bot*.

## Hébergement

Le bot tourne sur [Render](https://render.com/), déployé depuis le dépôt GitHub : chaque `git push` sur `main` le met à jour
tout seul (Auto-Deploy). Render fournit un port : le bot y ouvre une petite page « OK » (sinon le déploiement échoue).

### Sauvegarde des elos (Upstash)

Sur Render, les fichiers sont effacés à chaque redéploiement : `data/guilds.json` ne survit pas. Le roster, les participants
et les options sont donc enregistrés dans une base **Upstash Redis** gratuite (sans carte bancaire).

1. Crée un compte sur <https://console.upstash.com>, puis **Create Database** (type Redis, région Europe, plan Free).
2. Dans la base, section **REST API**, copie `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN`.
3. Sur Render, ton service → **Environment** → ajoute ces deux variables (+ `DISCORD_TOKEN` si ce n'est pas déjà fait),
   puis **Save, rebuild and deploy**. Les logs doivent afficher « Données chargées depuis Upstash ».
4. Pour reprendre les elos enregistrés sur ce PC, mets aussi les deux variables dans `.env`, puis une seule fois :
   ```powershell
   npm.cmd run envoyer-donnees
   ```
   Le script refuse d'écraser une base qui contient déjà des données (ajoute `-- --forcer` pour le faire quand même).
   Redémarre ensuite le bot sur Render (**Manual Deploy** → **Restart service**) pour qu'il relise la base.

Sans ces variables, le bot garde l'ancien fonctionnement (fichier `data/guilds.json`), pratique pour tester sur son PC.
Si la base ne répond pas au démarrage, le bot s'arrête plutôt que de repartir à zéro (Render le relance).

⚠️ Sur le plan gratuit, Render endort le bot après 15 minutes sans visite de sa page. Pour qu'il reste en ligne, fais
pinger l'adresse du service (`https://….onrender.com`) toutes les 5 minutes avec [UptimeRobot](https://uptimerobot.com/).

## Lancer le bot sur un autre PC

1. Installe Node.js (version LTS) depuis <https://nodejs.org>.
2. Dézippe `bot-hosting.zip` (créé avec `npm.cmd run zip`) dans un dossier.
3. Double-clique sur `lancer-bot.bat` et laisse la fenêtre ouverte.

Une seule personne à la fois doit faire tourner le bot (arrête-le sur Render avant). Avec les variables Upstash dans `.env`,
il utilise les mêmes elos que la version en ligne.

## Tests

```powershell
npm test
```
