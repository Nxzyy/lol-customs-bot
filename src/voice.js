// Qui envoyer dans quel salon vocal (fonction pure, testable sans Discord).
import { normalize } from './data.js';

// teams     : { blue: [{ name }], red: [{ name }] }
// roster    : [{ name, userId? }]
// connected : membres en vocal [{ id, channelId, names: [pseudos possibles] }]
// channels  : { blue: idSalon, red: idSalon }
//
// Un joueur lié à un compte Discord est retrouvé par ce compte. Sinon on cherche
// un membre en vocal qui porte le même nom, à condition qu'il soit le seul.
// Renvoie { moves, placed, missing } :
//   moves   = à déplacer [{ name, side, userId, channelId }]
//   placed  = déjà dans le bon salon
//   missing = introuvables en vocal [{ name, side, linked }]
export function planMoves(teams, roster, connected, channels) {
  const linkedIds = new Set(roster.map(p => p.userId).filter(Boolean));
  const taken = new Set();
  const moves = [], placed = [], missing = [];

  for (const side of ['blue', 'red']) {
    for (const player of teams[side]) {
      const key = normalize(player.name);
      const userId = roster.find(p => normalize(p.name) === key)?.userId;
      let member;
      if (userId) {
        member = connected.find(m => m.id === userId);
      } else {
        const sameName = connected.filter(m => !linkedIds.has(m.id) && m.names.some(n => normalize(n) === key));
        if (sameName.length === 1) member = sameName[0];
      }
      if (!member || taken.has(member.id)) {
        missing.push({ name: player.name, side, linked: !!userId });
        continue;
      }
      taken.add(member.id);
      const target = { name: player.name, side, userId: member.id, channelId: channels[side] };
      (member.channelId === channels[side] ? placed : moves).push(target);
    }
  }
  return { moves, placed, missing };
}
