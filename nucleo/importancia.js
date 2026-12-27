// Quanto cada mod costuma pesar no preço, para qualquer build: 3 = o que as pessoas mais procuram, 0 = quase não muda.
// Serve só para decidir o que tirar primeiro da busca quando há poucos anúncios com tudo. Vale a primeira linha que servir.
'use strict';
const PESOS = [
  [0, /per enemy killed|on kill\b|stun (buildup|duration|recovery)|daze|thorns|life regeneration per second|(poison|bleeding|ignite|chill|freeze|shock) duration on you|light radius|attribute requirements|threshold|hazards|pin buildup/],
  [1, /^minions?|damage with (daggers|swords|axes|maces|flails|spears|bows|crossbows|quarterstaves|claws)|leech|flask|charm|accuracy|mana regeneration|area of effect|duration|knockback|parr(y|ied)|companion|totem|warcry|banner|offering|\bmark|presence/],
  [3, /level of all|# to spirit|% increased spirit|movement speed|additional (projectile|arrow)|fire # additional|damage as extra|% more |maximum (fire|cold|lightning|chaos|all).* resistance|rarity of items|all attributes|critical damage bonus|^#% increased maximum (life|energy shield)/],
  [2, /maximum life|maximum energy shield|resistance|(attack|cast|skill) speed|critical hit chance|damage|penetrat|evasion|armour|energy shield|magnitude|cooldown|recharge|deflect|block/],
  [1, /./],
];
// molde: o texto do mod em minúsculas, com # no lugar dos números
const importancia = (molde) => PESOS.find(([, r]) => r.test(molde))[0];
module.exports = { importancia };
