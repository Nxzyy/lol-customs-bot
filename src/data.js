// Constantes reprises telles quelles du site rababoy.vercel.app

export const TEAM_SLOTS = 10;
export const DEFAULT_LEVEL = 5;
export const MAX_NAME_LENGTH = 40;

// `asset` = fichier sur le site (utilisé pour créer les emojis du bot),
// `emoji` = repli unicode si les emojis personnalisés ne sont pas dispo.
export const ROLES = [
  { name: 'Top',     asset: 'assets/roles/top.png',     emoji: '🛡️' },
  { name: 'Jungle',  asset: 'assets/roles/jungle.png',  emoji: '🌲' },
  { name: 'Mid',     asset: 'assets/roles/middle.png',  emoji: '✨' },
  { name: 'ADC',     asset: 'assets/roles/bottom.png',  emoji: '🏹' },
  { name: 'Support', asset: 'assets/roles/utility.png', emoji: '💚' }
];
export const ROLE_ORDER = { Top: 0, Jungle: 1, Mid: 2, ADC: 3, Support: 4 };

// index === niveau interne (0-10) utilisé pour l'équilibrage.
export const RANKS = [
  { n: 0,  name: 'Débutant',     asset: null,                           emoji: '🐣' },
  { n: 1,  name: 'Iron',         asset: 'assets/ranks/iron.png',        emoji: '⚫' },
  { n: 2,  name: 'Bronze',       asset: 'assets/ranks/bronze.png',      emoji: '🟤' },
  { n: 3,  name: 'Silver',       asset: 'assets/ranks/silver.png',      emoji: '⚪' },
  { n: 4,  name: 'Gold',         asset: 'assets/ranks/gold.png',        emoji: '🟡' },
  { n: 5,  name: 'Platine',      asset: 'assets/ranks/platinum.png',    emoji: '💠' },
  { n: 6,  name: 'Émeraude',     asset: 'assets/ranks/emerald.png',     emoji: '🟢' },
  { n: 7,  name: 'Diamond',      asset: 'assets/ranks/diamond.png',     emoji: '💎' },
  { n: 8,  name: 'Master',       asset: 'assets/ranks/master.png',      emoji: '🟣' },
  { n: 9,  name: 'Grand Master', asset: 'assets/ranks/grandmaster.png', emoji: '🔴' },
  { n: 10, name: 'Challenger',   asset: 'assets/ranks/challenger.png',  emoji: '👑' }
];

export const CHAMPIONS_BY_ROLE = {
  Top: ['Aatrox','Akali','Ambessa','Aurora','Camille','Chogath','Darius','DrMundo','Fiora','Gangplank','Garen','Gnar','Gragas','Gwen','Heimerdinger','Illaoi','Irelia','Jax','Jayce','KSante','Kayle','Kennen','Kled','Malphite','Maokai','Mordekaiser','Nasus','Olaf','Ornn','Pantheon','Poppy','Quinn','Renekton','Riven','Rumble','Sett','Shen','Singed','Sion','Smolder','Sylas','TahmKench','Teemo','Tryndamere','Urgot','Vayne','Vladimir','Volibear','Warwick','MonkeyKing','Yasuo','Yone','Yorick'],
  Jungle: ['Amumu','Belveth','Brand','Briar','Diana','Ekko','Elise','Evelynn','Fiddlesticks','Gragas','Graves','Hecarim','Ivern','JarvanIV','Kayn','Khazix','Kindred','LeeSin','Lillia','MasterYi','Naafiri','Nidalee','Nocturne','Nunu','Olaf','Pantheon','Poppy','Rammus','RekSai','Rengar','Sejuani','Shaco','Shyvana','Skarner','Talon','Trundle','Udyr','Vi','Viego','Volibear','Warwick','MonkeyKing','XinZhao','Zac'],
  Mid: ['Ahri','Akali','Akshan','Anivia','Annie','AurelionSol','Aurora','Azir','Cassiopeia','Diana','Ekko','Fizz','Galio','Hwei','Irelia','Kassadin','Katarina','Leblanc','Lissandra','Lux','Malzahar','Naafiri','Neeko','Orianna','Qiyana','Ryze','Sylas','Syndra','Talon','Taliyah','Tristana','TwistedFate','Veigar','Vex','Viktor','Vladimir','Xerath','Yasuo','Yone','Zed','Ziggs','Zoe'],
  ADC: ['Aphelios','Ashe','Caitlyn','Corki','Draven','Ezreal','Jhin','Jinx','Kaisa','Kalista','Karthus','KogMaw','Lucian','MissFortune','Nilah','Samira','Senna','Sivir','Smolder','Tristana','Twitch','Varus','Vayne','Xayah','Zeri','Ziggs'],
  Support: ['Alistar','Bard','Blitzcrank','Brand','Braum','Janna','Karma','Leona','Lulu','Lux','Maokai','Milio','Morgana','Nami','Nautilus','Pantheon','Pyke','Rakan','Rell','Renata','Senna','Seraphine','Shaco','Sona','Soraka','Swain','TahmKench','Taric','Thresh','Velkoz','Xerath','Yuumi','Zilean','Zyra']
};

const CHAMP_DISPLAY = {
  Chogath: "Cho'Gath", DrMundo: 'Dr. Mundo', KSante: "K'Sante", Khazix: "Kha'Zix",
  Belveth: "Bel'Veth", RekSai: "Rek'Sai", KogMaw: "Kog'Maw", Nunu: 'Nunu & Willump',
  MonkeyKing: 'Wukong', TahmKench: 'Tahm Kench', Leblanc: 'LeBlanc',
  TwistedFate: 'Twisted Fate', XinZhao: 'Xin Zhao', AurelionSol: 'Aurelion Sol',
  MissFortune: 'Miss Fortune', LeeSin: 'Lee Sin', MasterYi: 'Master Yi',
  Kaisa: "Kai'Sa", JarvanIV: 'Jarvan IV', Velkoz: "Vel'Koz", Renata: 'Renata Glasc'
};
export const champDisplay = id => CHAMP_DISPLAY[id] || id;
export const champSplashUrl = id => `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${id}_0.jpg`;

export function normalize(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
}

export const findByName = (list, name) => {
  const n = normalize(name);
  return n ? list.find(p => normalize(p.name) === n) || null : null;
};

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
