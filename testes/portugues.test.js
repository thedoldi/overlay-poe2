'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { traduzir, traduzirMod } = require('../nucleo/portugues.js');
const { ler } = require('../nucleo/item.js');
const { T, usarIdioma, PORTUGUES } = require('../telas/idiomas.js');
const { atos } = require('../dados/campanha.json');

test('português: item raro vira o texto em inglês', () => {
  const r = traduzir(`Classe do Item: Anéis\r\nRaridade: Raro\r\nVolta da Dor\r\nAnel de Rubi\r\n--------\r\nRequer: Nível 58\r\n--------\r\nNível do Item: 80\r\n--------\r\n+27% à resistência a dano de fogo (implicit)\r\n--------\r\n+95 de vida máxima\r\nAdiciona de 12 a 20 de dano físico aos ataques\r\nUma linha nova com 3 coisas\r\n--------\r\nCorrompido`);
  assert.equal(r.nome, 'Volta da Dor');
  assert.deepEqual(r.semTraducao, ['Uma linha nova com 3 coisas']);
  const i = ler(r.texto);
  assert.equal(i.base, 'Ruby Ring'); assert.equal(i.categoria, 'accessory.ring'); assert.equal(i.nivel, 80); assert.equal(i.corrompido, true);
  assert.deepEqual(i.mods.map((m) => m.texto), ['+27% to Fire Resistance', '+95 to maximum Life', 'Adds 12 to 20 Physical Damage to Attacks']);
  assert.equal(traduzir('Item Class: Rings\nRarity: Rare'), null);
});
test('português: sinais, singular e valores sorteados', () => {
  for (const [pt, en] of [['ㅤ+20% de dano de ataque', '20% more Attack Damage'], ['ㅤ-15% de dano de ataque', '15% less Attack Damage'], ['Velocidade de conjuração reduzida em 10%', '10% reduced Cast Speed'],
    ['Ataques com arco disparam 1 flecha adicional', 'Bow Attacks fire an additional Arrow'], ['+3 ao nível de todas as habilidades de armadilha', '+3 to Level of all Trap Skills'], ['Dano físico aumentado em 120(110-130)%', '120% increased Physical Damage'], ['atribui ruína', null]]) assert.equal(traduzirMod(pt), en);
});
test('português: moeda e único', () => {
  assert.equal(ler(traduzir('Classe do Item: Moeda Empilhável\nRaridade: Moeda\nOrbe Divino\n--------\nTamanho da Pilha: 3/10').texto).nome, 'Divine Orb');
  const u = ler(traduzir('Classe do Item: Aljavas\nRaridade: Único\nLethal Draw\nX\n--------\nNível do Item: 70').texto);
  assert.equal(u.raridade, 'Unique');
});
test('idiomas: guia inteiro traduzido, molde e nomes de itens intactos', () => {
  usarIdioma('pt');
  for (const a of atos) for (const x of a.areas) for (const s of [x.fazer, x.premio, x.onde, x.nota, ...(x.passos || [])].filter(Boolean)) assert.notEqual(T(s), s, s);
  assert.equal(T('Not enough: Strength (12)'), 'Falta: Strength (12)');
  assert.equal(T('Reward: +10% lightning resistance'), 'Recompensa: +10% de resistência a raio');
  for (const s of ['+95 to maximum Life', 'Divine Orb', '+30 to Spirit', 'Corpse Turn, Ruby Ring']) assert.equal(T(s), s);
  for (const [en, pt] of Object.entries(PORTUGUES)) assert.equal(en.split('{}').length, pt.split('{}').length, en);
  usarIdioma('en'); assert.equal(T('Prices'), 'Prices');
});

test('número: de um em um, e saltos redondos ao segurar', () => {
  const { proximo } = require('../telas/numero.js');
  assert.deepEqual([proximo(22, 1, 1, 1), proximo(22, 1, 1, 5), proximo(25, 1, 1, 5), proximo(22, -1, 1, 5), proximo(22, -1, 1, 10), proximo(0.3, 1, 0.1, 1), proximo(0.25, 1, 0.1, 1)], [23, 25, 30, 20, 20, 0.4, 0.35]);
});
