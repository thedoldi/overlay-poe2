// "Vale a pena pegar?": uma palavra sobre o item copiado, com o motivo. Só conta, sem tela, para poder testar.
'use strict';
const GANHO_MINIMO = 2; // em %, para valer a troca
const notaDoGanho = (v, objetivo) => (objetivo === 'vida' ? v.ehp + v.dps * 0.25 : objetivo === 'ambos' ? v.dps + v.ehp : v.dps + v.ehp * 0.25); // o outro lado também pesa um pouco: perder muita vida por pouco dano não vale
// lugares: [{ lugar, dps, ehp, faltam }], preco: { ex, incerto } ou null se ainda não chegou; venderDe em exalted
function julgar({ equipamento, lugares, calculando, preco, procurando, objetivo = 'dano', venderDe = 5, nivelDoItem = 0, nivel = 100 }) {
  const melhor = (lugares || []).map((l) => ({ ...l, nota: notaDoGanho(l, objetivo) })).sort((a, b) => b.nota - a.nota)[0];
  const usado = (lugares || []).find((l) => l.mesmo);
  if (usado) return { palavra: 'usando', motivo: 'mesmo', lugar: usado.lugar };
  const vende = preco?.ex >= venderDe;
  if (melhor && melhor.nota >= GANHO_MINIMO) {
    if (nivelDoItem > nivel) return { palavra: 'guardar', motivo: 'nivel', nivelDoItem, ...melhor };
    if (melhor.faltam?.length) return { palavra: 'guardar', motivo: 'atributos', ...melhor };
    return { palavra: 'usar', motivo: 'ganho', ...melhor };
  }
  if (vende) return { palavra: 'vender', motivo: 'preco' };
  // poucos anúncios com tudo o que ele tem, ou o preço é de itens sem um mod bom que ele tem: pode valer mais do que parece
  if ((preco?.fraca && preco.exPedido >= venderDe) || (preco?.aoMenos && !(preco.exPedido < venderDe))) return { palavra: 'conferir', motivo: 'duvida' };
  if ((equipamento && calculando) || procurando) return { palavra: null };
  return { palavra: 'ignorar', motivo: !equipamento ? 'barato' : melhor ? (!melhor.dps && !melhor.ehp ? 'igual' : 'pior') : 'semLugar' };
}
if (typeof module !== 'undefined') module.exports = { julgar };
