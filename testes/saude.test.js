'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const S = require('../nucleo/saude.js');
const { julgar } = require('../telas/veredito.js');
const { explicar, EXPLICACOES, DE_MAPA } = require('../telas/explicar.js');
const { criar } = require('../nucleo/calculo.js');
const { POB, BUILD } = process.env;

const res = (Fire, Cold, Lightning, Chaos) => Object.entries({ Fire, Cold, Lightning, Chaos }).map(([nome, total]) => ({ nome, tem: Math.min(75, total), total }));
const r = (mais) => ({ penalidade: -60, nivel: 70, resistencias: res(75, 90, 60, 0), itens: [], numeros: { dps: 100000, vida: 2000, es: 1000 }, monstros: Array.from({ length: 16 }, (_, i) => ({ area: 65 + i, vida: 100 * 1.1 ** i, golpe: 100 * 1.05 ** i })), ...mais });

test('mapas: alvo cresce com o tier, pena que falta é descontada e inoculação dispensa caos', () => {
  const m = S.prontoParaMapas(r());
  assert.deepEqual(m.map((x) => x.tier), [1, 6, 11, 15]);
  assert.equal(m[3].linhas[0].alvo, 100000);
  assert.ok(m[0].linhas[0].alvo < m[1].linhas[0].alvo);
  assert.equal(m[0].linhas.length, 5); // tier 1 não pede caos
  assert.equal(m[0].nota, 1); // só o raio está perto do alvo
  const cedo = S.prontoParaMapas(r({ penalidade: -30 }))[0].linhas;
  assert.deepEqual(cedo.slice(2).map((l) => l.tem), [45, 60, 30]); // o que passa de 75% hoje ainda conta
  assert.ok(!S.prontoParaMapas(r({ numeros: { dps: 1, vida: 1, es: 3000, inoculacao: true } }))[3].linhas.some((l) => /Chaos/.test(l.nome)));
});
test('itens atrasados: arma com 15 níveis, o resto com 20, únicos nunca', () => {
  const i = (lugar, nivel, unico) => ({ lugar, nivel, unico, nome: lugar });
  assert.deepEqual(S.atrasados(r({ itens: [i('Weapon 1', 55), i('Gloves', 55), i('Ring 1', 20), i('Belt', 1, true), i('Flask 1', 1)] })).map((x) => x.lugar), ['Ring 1', 'Weapon 1']);
});
test('qualidade: maior ganho primeiro, total e custo máximo', () => {
  const i = (lugar, tipo, qualidade, da) => ({ lugar, tipo, qualidade, comQualidade: da, mods: [], nivel: 70 });
  const base = r({ itens: [i('Boots', 'Boots', 10, { es: 5, ehp: 1 }), i('Weapon 1', 'Staff', 0, { dps: 4 }), i('Helmet', 'Helmet', 0, { es: 9, ehp: 2 })], numeros: { dps: 1, vida: 5000, es: 0, mana: 10, espirito: 0, gastoDeMana: 0, regeneracaoDeMana: 1 }, runas: {}, vazios: [], faltam: [], pontos: { usados: 99, ascendencia: 8 } });
  const q = S.analisar(base, { preco: (n) => ({ "Armourer's Scrap": 0.001, "Arcanist's Etcher": 0.01 })[n] ?? null }).problemas.find((p) => p.id === 'qualidade');
  assert.deepEqual(q.qualidade.map((x) => x.lugar), ['Weapon 1', 'Helmet', 'Boots']);
  assert.deepEqual(q.total, { dps: 4, es: 14, ehp: 3 });
  assert.equal(q.div.toFixed(3), '0.230');
});
test('veredito: pedido alto de um anúncio só manda conferir, não vender', () => {
  const l = [{ lugar: 'Weapon 1', dps: -76, ehp: 0, faltam: [] }], v = (preco) => julgar({ equipamento: true, lugares: l, venderDe: 5, preco }).palavra;
  assert.deepEqual([v({ ex: null, fraca: true, exPedido: 71 }), v({ ex: 1, fraca: true, exPedido: 71 }), v({ ex: 1, fraca: true, exPedido: 2 }), v({ ex: 8, fraca: true, exPedido: 71 })], ['conferir', 'conferir', 'ignorar', 'vender']);
});
test('veredito: usar, guardar, vender e deixar', () => {
  const l = [{ lugar: 'Gloves', dps: 6, ehp: 0, faltam: [] }], j = (x) => julgar({ equipamento: true, lugares: l, preco: { ex: 1 }, ...x });
  assert.equal(j().palavra, 'usar');
  assert.equal(j({ nivelDoItem: 60, nivel: 50 }).motivo, 'nivel');
  assert.equal(j({ lugares: [{ ...l[0], faltam: [{ nome: 'Strength', falta: 9 }] }] }).motivo, 'atributos');
  assert.equal(j({ lugares: [{ ...l[0], dps: -3 }], preco: { ex: 8 } }).palavra, 'vender');
  assert.equal(j({ lugares: [{ ...l[0], dps: -3 }] }).motivo, 'pior');
  assert.equal(j({ lugares: [{ ...l[0], dps: 3, ehp: -20 }] }).palavra, 'ignorar'); // pouco dano por muita vida não vale
  assert.equal(j({ lugares: [{ ...l[0], dps: 0 }] }).motivo, 'igual');
  assert.equal(j({ lugares: [l[0], { lugar: 'Belt', dps: 0, ehp: 0, faltam: [], mesmo: true }] }).palavra, 'usando');
  assert.equal(j({ lugares: null, calculando: true }).palavra, null);
  assert.equal(j({ lugares: null, procurando: true, preco: null }).palavra, null);
});
test('explicações: o mod mais específico vence, nas duas línguas', () => {
  assert.match(explicar('+30 to maximum Life', 'pt'), /vida/);
  assert.match(explicar('+2 to Level of all Cold Spell Skills', 'pt'), /nível/);
  assert.match(explicar('30% increased Cold Damage', 'en'), /increased/);
  assert.match(explicar('+35% to Fire Resistance', 'pt'), /75%/);
  assert.match(explicar('+2% to Maximum Fire Resistance', 'pt'), /passar de 75%/);
  assert.equal(explicar('xyz', 'pt'), null);
  // em mapa, o mod é do monstro, não seu
  assert.match(explicar('Monsters have 95% increased Critical Hit Chance', 'pt', true), /Os monstros acertam críticos/);
  assert.match(explicar('Monsters take 15% reduced Extra Damage from Critical Hits', 'pt', true), /Seus críticos causam menos/);
  assert.match(explicar('Players have 20% less Recovery Rate of Life and Energy Shield', 'pt', true), /recupera mais devagar/);
  assert.match(explicar('+22% Monster Elemental Resistances', 'pt', true), /menos dano elemental/);
  assert.match(explicar('-3% maximum Player Resistances', 'pt', true), /limite/);
  assert.match(explicar('Monsters deal 6% of Damage as Extra Chaos', 'pt', true), /somam um segundo/);
  assert.match(explicar('Monsters have 17% increased Accuracy Rating', 'pt'), /monstros erram menos/);
  assert.ok([...EXPLICACOES, ...DE_MAPA].every((e) => e.length === 3 && e[1] && e[2]));
});
test('motor: habilidades importadas duas vezes contam uma vez só', { skip: !POB || !BUILD, timeout: 120000 }, async () => {
  const fs = require('fs'), os = require('os'), pastaMotor = path.join(__dirname, '..', 'motor-pob'), xml = fs.readFileSync(BUILD, 'utf8');
  const dobro = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'dobro.xml');
  fs.writeFileSync(dobro, xml.replace(/(<SkillSet [^>]*>)([\s\S]*?)(<\/SkillSet>)/, '$1$2$2$3'));
  let build = BUILD;
  const c = criar({ config: () => ({ pob: { build } }), pastaMotor, pastaBuilds: '/nada', abrir: () => ['/bin/sh', [path.join(pastaMotor, 'iniciar.sh'), POB]] });
  try {
    const um = await c.saude(); build = dobro; const dois = await c.saude();
    assert.equal(um.repetidas, 0); assert.ok(dois.repetidas > 0);
    assert.deepEqual([dois.numeros, dois.faltam], [um.numeros, um.faltam]);
  } finally { c.desligar(); }
});
test('motor: check-up, árvore e o desenho dela', { skip: !POB || !BUILD, timeout: 120000 }, async () => {
  const pastaMotor = path.join(__dirname, '..', 'motor-pob');
  const c = criar({ config: () => ({ pob: { build: BUILD } }), pastaMotor, pastaBuilds: '/nada', abrir: () => ['/bin/sh', [path.join(pastaMotor, 'iniciar.sh'), POB]] });
  try {
    const bruto = await c.saude(), a = S.analisar(bruto);
    for (const [lugar, l] of Object.entries(bruto.runas)) assert.ok(l.every((x) => x.texto), lugar); // cada runa diz o que faz naquela peça
    assert.ok(a.problemas.length && a.mapas.length === 4);
    const { lista } = await c.arvore();
    assert.ok(lista.length && lista.every((x) => x.pontos >= 1 && x.nome));
    const m = await c.pedacoDaArvore(lista[0].id);
    assert.ok(m.nos.some((n) => n.alvo) && m.linhas.length);
    const plano = await c.planoDaArvore({ pontos: 8, objetivo: 'ambos' }), ids = plano.passos.flatMap((x) => x.caminho.filter((n) => n.id).map((n) => n.id));
    assert.ok(plano.passos.length > 1 && new Set(ids).size === ids.length && ids.length === 8 - plano.sobra); // cada ponto uma vez só, e sem passar do que há para gastar
    const { nos } = await c.nosDaArvore(), pegos = new Set(nos.filter((n) => n.a).map((n) => n.id));
    for (const x of plano.passos) for (const n of x.caminho.filter((v) => v.id)) { assert.ok(nos.find((v) => v.id === n.id).l.some((v) => pegos.has(v))); pegos.add(n.id); } // sempre ligado ao que já tem
    const depois = await c.planoDaArvore({ pontos: 8, objetivo: 'ambos', por: plano.passos[0].caminho.filter((n) => n.id).map((n) => n.id) });
    assert.ok(!depois.passos.some((x) => x.id === plano.passos[0].id)); // o que a tela mostrou como pego não é sugerido de novo
  } finally { c.desligar(); }
});
