// O site de trade dá uma nota de complexidade a cada busca e recusa as que passam do limite ("Query is too complex").
// Desde 30/12/2026 o limite de quem não está logado é bem menor, e o overlay nunca usa o seu login.
// Aqui se calcula a nota antes de perguntar, e se tira o que menos importa até a busca caber.
'use strict';
const SEM_LOGIN = 95, COM_LOGIN = 240; // um pouco abaixo dos limites vistos (100 e 250)

// 20 de partida; 5 por grupo e por filtro; 40 pelo grupo com pesos; 150 pelo nome do vendedor; o preço é de graça
function custo({ query }) {
  let c = 20;
  for (const g of query.stats || []) c += (g.type === 'weight' ? 40 : 5) + 5 * g.filters.length;
  for (const s of Object.values(query.filters || {})) {
    c += 5;
    for (const nome of Object.keys(s.filters || {})) c += nome === 'account' ? 150 : nome === 'price' ? 0 : 5;
  }
  return c + (query.name ? 5 : 0) + (query.type ? 5 : 0);
}

// "precisa ter todos destes" é o mesmo que estar no grupo comum, que já foi pago
function juntar(busca) {
  const b = JSON.parse(JSON.stringify(busca)), e = { type: 'and', filters: [] }, outros = [];
  for (const g of b.query.stats || []) {
    if (g.type === 'and' || (g.type === 'count' && g.value?.max == null && g.value?.min >= g.filters.length)) e.filters.push(...g.filters);
    else outros.push(g);
  }
  b.query.stats = e.filters.length || !outros.length ? [e, ...outros] : outros;
  return b;
}
// Os filtros de cada grupo vêm do mais importante para o menos importante, então sai sempre o último.
function caber(busca, teto = SEM_LOGIN) {
  let b = juntar(busca);
  while (custo(b) > teto) {
    const { stats, filters } = b.query, lista = stats.findLast((g) => g.type !== 'and' && g.filters.length > 2), comum = stats.find((g) => g.type === 'and' && g.filters.length > 1);
    if (lista) { lista.filters.pop(); if (lista.type === 'count') lista.value.min = Math.min(lista.value.min, Math.max(1, lista.filters.length - 1)); b = juntar(b); }
    else if (filters?.misc_filters?.filters.corrupted) { delete filters.misc_filters.filters.corrupted; if (!Object.keys(filters.misc_filters.filters).length) delete filters.misc_filters; }
    else if (filters?.type_filters?.filters.rarity && filters.type_filters.filters.category) delete filters.type_filters.filters.rarity;
    else if (comum) comum.filters.pop();
    else break;
  }
  return b;
}
module.exports = { custo, caber, juntar, SEM_LOGIN, COM_LOGIN };
