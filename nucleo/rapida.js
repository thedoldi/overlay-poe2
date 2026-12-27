// Busca rápida: um lugar, um objetivo e um preço. O objetivo diz por onde procurar no site; quem escolhe o melhor é a conta do Path of Building.
// O site mostra só os 50 primeiros de cada busca, então a ordem pedida importa mais que a quantidade achada:
//   para um total (escudo, vida...), uma busca na ordem desse total já traz os maiores;
//   para dano e sobrevivência, uma busca para cada mod que mais pesa na sua build, do maior valor para o menor, com outros mods bons junto.
'use strict';
const totais = require('./totais.js');

// numeros: as estatísticas do Path of Building que o objetivo quer ver maiores; total: a chave em totais.js que ordena a busca
const TOTAIS = {
  es: { total: 'es', numeros: ['EnergyShield'] }, ar: { total: 'ar', numeros: ['Armour'] }, ev: { total: 'ev', numeros: ['Evasion'] },
  vidaMax: { total: 'vida', numeros: ['Life'] }, resistencias: { total: 'resistencias', numeros: ['FireResist', 'ColdResist', 'LightningResist'] },
};
const DEFESAS = ['es', 'ar', 'ev'];
const comDefesa = (categoria) => /^armour\./.test(categoria) && !/^armour\.(quiver|focus)$/.test(categoria);

// o que dá para querer em cada lugar, e o que já vem escolhido
function objetivosDe({ categoria, ficha }) {
  const tem = DEFESAS.filter((d) => ficha?.[d] > 0).sort((a, b) => ficha[b] - ficha[a]), defesas = comDefesa(categoria) ? (tem.length ? tem : DEFESAS) : categoria === 'armour.focus' ? ['es'] : [];
  const lista = ['dano', 'vida', ...defesas, ...(/^(weapon|jewel)/.test(categoria) ? [] : ['vidaMax', 'resistencias'])];
  return { lista, padrao: comDefesa(categoria) ? tem[0] || 'vida' : categoria === 'accessory.belt' ? 'vida' : 'dano' };
}

const LIDERES = 3, PESO_DE_LIDER = 0.35; // só puxa uma busca o mod que rende pelo menos 35% do que rende o melhor
const lideres = (mods) => mods.slice(0, LIDERES).filter((m) => m.nota >= mods[0].nota * PESO_DE_LIDER);
// um mínimo entre o menor e o maior valor do mod; mod pequeno de número inteiro (+1 a +5 de nível) não ganha casa decimal
function minimoEm(m, parte) {
  const v = m.min + (m.max - m.min) * parte, inteiro = Number.isInteger(m.min) && Number.isInteger(m.max) && m.max < 10 && !/%/.test(m.texto || '%');
  return inteiro ? Math.ceil(v) : Math.round(v * 10) / 10;
}
// mods: os que ajudam, do melhor para o pior, com .nota. O item precisa ter o líder e mais `quantos` dos outros.
function buscaDoLider(filters, mods, lider, quantos) {
  const outros = mods.filter((m) => m !== lider).slice(0, 8), pede = Math.min(quantos, outros.length);
  const stats = [{ type: 'and', filters: [{ id: lider.id, disabled: false, value: { min: lider.min } }] }];
  if (pede > 0) stats.push({ type: 'count', value: { min: pede }, filters: outros.map((m) => ({ id: m.id, disabled: false, value: { min: minimoEm(m, 0.2) } })) });
  return { query: { status: { option: 'securable' }, stats, filters }, sort: { [`stat.${lider.id}`]: 'desc' } };
}
function buscaDoTotal(filters, chave) {
  const doTotal = { ...filters }, somas = totais.naBusca(doTotal, [{ chave, min: 1 }]);
  return { query: { status: { option: 'securable' }, stats: somas.length ? somas : [{ type: 'and', filters: [] }], filters: doTotal }, sort: totais.ordem(chave) };
}

const RESISTENCIAS = ['FireResist', 'ColdResist', 'LightningResist', 'ChaosResist'];
// o que o item tira e que o ganho principal esconde: resistência, velocidade nas botas, espírito das auras
const perdas = (mudancas) => mudancas.filter((m) => (RESISTENCIAS.includes(m.chave) || m.chave === 'Spirit') ? m.dif <= -1 : m.chave === 'EffectiveMovementSpeedMod' && m.dif <= -0.01)
  .map(({ chave, nome, antes, depois }) => { const k = chave === 'EffectiveMovementSpeedMod' ? 100 : 1; return { chave, nome, antes: Math.round(antes * k), depois: Math.round(depois * k) }; });
// quanto o número do objetivo muda na build inteira
function quantoMuda(objetivo, mudancas) {
  const certos = mudancas.filter((m) => TOTAIS[objetivo].numeros.includes(m.chave));
  return { dif: Math.round(certos.reduce((s, m) => s + m.dif, 0)), de: certos.length === 1 ? Math.round(certos[0].antes) : null, para: certos.length === 1 ? Math.round(certos[0].depois) : null };
}
module.exports = { minimoEm, TOTAIS, objetivosDe, lideres, buscaDoLider, buscaDoTotal, perdas, quantoMuda, comDefesa };
