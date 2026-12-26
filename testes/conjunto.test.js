'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { escolher } = require('../nucleo/conjunto.js');
const mel = require('../nucleo/melhorias.js');
const { destaque } = require('../nucleo/calculo.js');

// três lugares; o valor do conjunto é a soma, menos uma penalidade quando dois itens se atrapalham
const itens = [['A', 'a1', 5, 30], ['A', 'a2', 1, 20], ['B', 'b1', 5, 28], ['B', 'b2', 1, 10], ['C', 'c1', 1, 12]].map(([lugar, id, div, ganho], i) => ({ lugar, i, id, div, ganho }));
const porLugar = (l) => Object.fromEntries(['A', 'B', 'C'].map((x) => [x, l.filter((c) => c.lugar === x)]));
const soma = (extra = () => ({})) => async (listas) => listas.map((c) => ({ nota: c.reduce((s, i) => s + itens[i].ganho, 0), faltam: 0, ...extra(c) }));
test('conjunto: sem limite pega o melhor de cada lugar; com limite, reparte o dinheiro', async () => {
  assert.deepEqual((await escolher({ candidatos: porLugar(itens), avaliar: soma() })).escolhidos.sort(), [0, 2, 4]);
  const r = await escolher({ candidatos: porLugar(itens), total: 7, avaliar: soma() });
  assert.deepEqual(r.escolhidos.sort(), [1, 2, 4]); // 20 + 28 + 12 por 7 é melhor que 30 + 10 + 12
  assert.equal(r.div, 7);
});
test('conjunto: foge de quebrar requisito, não repete o mesmo anúncio e não gasta à toa', async () => {
  const quebra = soma((c) => (c.includes(0) && c.includes(2) ? { faltam: 1 } : {}));
  assert.deepEqual((await escolher({ candidatos: porLugar(itens), avaliar: quebra })).escolhidos.sort(), [1, 2, 4]);
  const iguais = itens.map((x) => ({ ...x, id: x.i === 2 ? 'a1' : x.id }));
  const r = await escolher({ candidatos: porLugar(iguais), avaliar: soma() });
  assert.ok(!(r.escolhidos.includes(0) && r.escolhidos.includes(2)));
  assert.deepEqual((await escolher({ candidatos: porLugar(itens.map((x) => ({ ...x, ganho: 0.3 }))), avaliar: async (l) => l.map((c) => ({ nota: c.length * 0.3, faltam: 0 })) })).escolhidos, []);
});
test('build inteira: uma busca serve para os dois anéis, e cada lugar diz por que ficou como está', async () => {
  const mod = (id) => ({ id, texto: 'M #', valor: 10, min: 5, max: 15, dps: 5, ehp: 0 }), buscas = [];
  const calculo = {
    pesos: async (l) => ({ categoria: /Ring/.test(l) ? 'accessory.ring' : `x.${l}`, nivel: 50, ficha: { nome: `meu ${l}` }, mods: l === 'Boots' ? [] : [mod('m')] }),
    conjuntos: async (lista, conjuntos) => conjuntos.map((c) => ({ faltam: [], mudancas: [{ chave: 'CombinedDPS', pct: c.reduce((s, i) => s + (+/Item (-?\d+)/.exec(lista[i].texto)?.[1] || 0), 0) }] })),
  };
  const mercado = { moedas: async () => {}, exaltados: (v, m) => v * (m === 'divine' ? 100 : 1), texto: (d) => `${d} div`, buscasRestantes: () => ({ restam: 9, segundos: 300 }),
    procurar: async (b) => { buscas.push(b.query.filters.type_filters.filters.category.option); return { id: 'q', total: 30, ids: buscas.at(-1) === 'accessory.ring' ? ['r1', 'r2'] : ['l1'], link: 'https://x' }; },
    lerItens: async (ids) => ids.map((id) => ({ item: { id, name: `Item ${{ r1: 20, r2: 15, l1: -3 }[id]}`, typeLine: 'Base', ilvl: 60 }, div: 1, preco: '1 divine', vendedor: 's' })) };
  const m = mel.criar({ mercado, calculo, destaque }), passos = [];
  const r = await m.procurarBuild({ objetivo: 'dano', moeda: 'divine', total: 5, nivel: 50, lugares: ['Ring 1', 'Ring 2', 'Boots', 'Gloves'].map((lugar) => ({ lugar })) }, { andou: (p) => passos.push(p.lugar) });
  assert.deepEqual(buscas, ['accessory.ring', 'x.Gloves']);
  assert.deepEqual(r.linhas.map((l) => l.item?.id || l.motivo).sort(), ['nada', 'pior', 'r1', 'r2']);
  assert.equal(r.ganho.dps, 35); assert.equal(r.preco, '2 div');
  assert.equal(passos.length, 5);
  let vezes = 0;
  const parado = await m.procurarBuild({ objetivo: 'dano', moeda: 'divine', total: 5, lugares: [{ lugar: 'Ring 1' }, { lugar: 'Gloves' }] }, { parou: () => ++vezes > 4 });
  assert.ok(parado.linhas.length <= 2);
});
