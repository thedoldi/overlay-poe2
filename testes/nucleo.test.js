'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const item = require('../nucleo/item.js');
const mercado = require('../nucleo/mercado.js');
const { Limite } = require('../nucleo/limite.js');
const { PADRAO, juntar } = require('../nucleo/config.js');
const calculo = require('../nucleo/calculo.js');

const ANEL = `Item Class: Rings\r\nRarity: Rare\r\nPain Turn\r\nRuby Ring\r\n--------\r\nRequires: Level 60\r\n--------\r\nItem Level: 80\r\n--------\r\n{ Implicit Modifier — Elemental, Fire, Resistance }\r\n+27(20-30)% to Fire Resistance\r\n--------\r\n{ Prefix Modifier "Virile" (Tier: 2) — Life }\r\n+95(85-99) to maximum Life\r\n{ Suffix Modifier "of X" (Tier: 1) }\r\n20% reduced Mana Cost of Skills\r\n(reminder text)\r\n--------\r\nCorrupted`;
const ARCO = `Item Class: Bows\nRarity: Rare\nDoom Song\nWarmonger Bow\n--------\nQuality: +20% (augmented)\nPhysical Damage: 100-200 (augmented)\nLightning Damage: 1-99 (augmented)\nCritical Hit Chance: 5.00%\nAttacks per Second: 1.20\n--------\nItem Level: 80\n--------\n170% increased Physical Damage\n+3 to Level of all Projectile Skills\n+10 to Accuracy Rating`;

test('item copiado: nome, mods, valores sorteados e estado', () => {
  const a = item.ler(ANEL);
  assert.deepEqual([a.nome, a.base, a.nivel, a.corrompido, a.categoria], ['Pain Turn', 'Ruby Ring', 80, true, 'accessory.ring']);
  assert.deepEqual(a.mods.map((m) => [m.tipo, m.texto, m.valores[0]]), [['implicit', '+27% to Fire Resistance', 27], ['explicit', '+95 to maximum Life', 95], ['explicit', '20% reduced Mana Cost of Skills', 20]]);
  const b = item.ler(ARCO);
  assert.equal(b.pdps, 180); assert.equal(b.edps, 60);
  assert.equal(item.ler('hello'), null);
  assert.equal(item.ler('Item Class: Stackable Currency\nRarity: Currency\nDivine Orb\n--------\nStack Size: 1,234/20').pilha, 1234);
  assert.ok(item.ehItemEmOutroIdioma('Classe do Item: Anéis\nRaridade: Raro\nX\n--------\nY'));
});

test('faixa com valores negativos some do texto', () => {
  assert.equal(item.lerMod('-15(-20--10)% to Fire Resistance', 'explicit').texto, '-15% to Fire Resistance');
});

test('estimativa: pula a isca e conta cada vendedor uma vez', () => {
  const l = [0.1, 1, 1.1, 1.2, 1.2, 5].map((div, i) => ({ div, vendedor: `v${i}` }));
  assert.equal(mercado.estimar(l, 50).div, 1.1);
  assert.equal(mercado.estimar([1, 1, 1].map((div) => ({ div, vendedor: 'um' })), 50).incerto, true);
  assert.equal(mercado.estimar([], 0), null);
});

test('limite: espera antes de chegar no teto do site', async () => {
  let t = 0;
  const l = new Limite([[5, 10]], { margem: 0.6, agora: () => t, esperar: async (ms) => { t += ms; } });
  const resposta = (estado) => ({ status: 200, headers: new Map(estado ? [['x-rate-limit-ip', '5:10:60'], ['x-rate-limit-ip-state', estado]] : []) });
  for (let i = 0; i < 3; i++) await l.usar(async () => resposta());
  assert.equal(t, 0);
  await l.usar(async () => resposta('4:10:0'));
  assert.ok(t >= 10000);
  assert.ok(l.falta() > 9000);
  const cheio = new Limite([[1, 100]], { agora: () => 0 });
  await cheio.usar(async () => resposta());
  await assert.rejects(cheio.usar(async () => resposta()), /limit/);
});

function siteFalso(pedidos) {
  const ok = (j) => ({ ok: true, status: 200, headers: new Map(), json: async () => j });
  return async (url, o) => {
    pedidos.push([url, o && o.body && JSON.parse(o.body)]);
    if (url.includes('/data/leagues')) return ok({ result: [{ id: 'Standard', realm: 'poe2' }, { id: 'HC Nova', realm: 'poe2' }, { id: 'Nova', realm: 'poe2' }] });
    if (url.includes('/data/stats')) return ok({ result: [{ id: 'explicit', entries: [{ id: 'e.vida', text: '# to maximum Life' }, { id: 'e.nivel', text: '# to Level of all Projectile Skills' }, { id: 'e.custo', text: '#% increased Mana Cost of Skills' }] }] });
    if (url.includes('/data/items')) return ok({ result: [{ entries: [{ type: 'Ruby Ring' }, { type: 'Warmonger Bow' }] }] });
    if (url.includes('exchange/current')) return ok(url.endsWith('type=Currency') ? { core: { rates: { exalted: 300, chaos: 25 } }, items: [{ id: 'exalted', name: 'Exalted Orb' }, { id: 'chaos', name: 'Chaos Orb' }], lines: [{ id: 'exalted', primaryValue: 1 / 300 }, { id: 'chaos', primaryValue: 0.04 }] } : { items: [], lines: [] });
    if (url.includes('/search/')) return ok({ id: 'abc', total: 9, result: ['1', '2', '3'] });
    if (url.includes('/fetch/')) return ok({ result: [30, 33, 36].map((n) => ({ listing: { price: { amount: n, currency: 'exalted' }, account: { name: `v${n}` } } })) });
    return ok({ lines: [{ name: 'Quill Rain', baseType: 'Shortbow', primaryValue: 2, listingCount: 5 }] });
  };
}
const novoMercado = (pedidos) => mercado.criar({ fetch: siteFalso(pedidos), pasta: fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), versao: 't', config: () => PADRAO });

test('mercado: moeda, único e raro', async () => {
  const pedidos = [], m = novoMercado(pedidos);
  assert.equal((await m.precificar(item.ler('Item Class: Stackable Currency\nRarity: Currency\nChaos Orb\n--------\nStack Size: 10/20'))).preco, '120 ex');
  assert.equal((await m.precificar(item.ler('Item Class: Bows\nRarity: Unique\nQuill Rain\nShortbow\n--------\nItem Level: 5'))).preco, '2 div');
  const r = await m.precificar(item.ler(ARCO), { ficha: { pdps: 210, edps: 60 } });
  assert.equal(r.preco, '33 ex');
  const q = pedidos.find(([u]) => u.includes('/search/'));
  assert.ok(q[0].endsWith('/Nova'));
  assert.equal(q[1].query.type, 'Warmonger Bow');
  assert.deepEqual(q[1].query.filters.equipment_filters.filters, { pdps: { min: 189 }, edps: { min: 54 } });
  assert.deepEqual(q[1].query.stats[0].filters, [{ id: 'e.nivel', disabled: false, value: { min: 3 } }]);
});

test('mercado: "reduced" vira "increased" negativo e o ajuste do painel vale na nova busca', async () => {
  const pedidos = [], m = novoMercado(pedidos);
  const r = await m.precificar(item.ler(ANEL));
  const q = pedidos.find(([u]) => u.includes('/search/'))[1].query;
  assert.deepEqual(q.stats[0].filters.map((f) => [f.id, f.value.min]), [['e.vida', 85], ['e.custo', -23]]);
  assert.equal(q.filters.misc_filters, undefined);
  await m.refazer(r.ref, [{ ligado: true, min: 50 }, { ligado: false }]);
  assert.deepEqual(pedidos.filter(([u]) => u.includes('/search/')).pop()[1].query.stats[0].filters, [{ id: 'e.vida', disabled: false, value: { min: 50 } }]);
});

test('WSL: caminhos, distribuição certa e saída em UTF-16', () => {
  assert.equal(calculo.paraWsl('C:\\Users\\Eu Mesmo\\x.xml'), '/mnt/c/Users/Eu Mesmo/x.xml');
  assert.equal(calculo.escolherDistro(['docker-desktop'], ''), null);
  assert.equal(calculo.escolherDistro(['docker-desktop', 'Ubuntu'], ''), 'Ubuntu');
  assert.equal(calculo.lerSaida(Buffer.from('Ubuntu\r\n', 'utf16le')), 'Ubuntu\r\n');
});

test('config: o que você mudou se junta aos valores de fábrica', () => {
  assert.equal(juntar(PADRAO, { teclas: { tela: 'F5' } }).teclas.missoes, PADRAO.teclas.missoes);
});

test('calculador direto no Windows: caminho relativo, sem o nome do usuário, nas duas arrumações do Path of Building', () => {
  const raiz = fs.mkdtempSync(path.join(require('os').tmpdir(), 'joão-')), motor = path.join(raiz, 'Downloads', 'overlay', 'motor-pob');
  for (const src of ['', 'src']) {
    const pob = path.join(raiz, `pob${src}`); fs.mkdirSync(path.join(pob, src), { recursive: true }); fs.writeFileSync(path.join(pob, src, 'Launch.lua'), '');
    const [exe, args, o] = calculo.noWindows(pob, motor);
    assert.equal(exe, path.join(motor, 'bin', 'luajit.exe'));
    assert.equal(o.cwd, path.join(pob, src));
    assert.ok(![...args, o.env.OVERLAY_MOTOR].some((x) => x.includes('joão')));
    assert.equal(path.resolve(o.cwd, args[0]), path.join(motor, 'motor.lua'));
  }
  fs.rmSync(raiz, { recursive: true });
});
test('a história de um único não é mod, nem vai para o Path of Building', () => {
  const texto = `Item Class: Belts
Rarity: Unique
Keelhaul
Linen Belt
--------
Requires: Level 20
--------
Item Level: 45
--------
Grants Skill: Level 8 Geyser
--------
37% increased Mana Recovery from Flasks (implicit)
Has 1 Charm Slot (implicit)
--------
50% reduced Flask Life Recovery rate
50% reduced Flask Mana Recovery rate
Life Flasks gain 1.35 charges per Second
Mana Flasks gain 1.77 charges per Second
Trigger Geyser Skill when you use a Flask
--------
As the storm raged, Kishara's crew flung possessions
overboard in a desperate attempt to appease
the Brine King. Kishara alone accepted her fate,
and willingly gave her body and soul to the depths.
`, simples = require('../nucleo/item.js').ler(texto);
  assert.deepEqual([simples.mods.length, simples.mods.at(-1).texto, /Kishara/.test(simples.texto)], [7, 'Trigger Geyser Skill when you use a Flask', false]);
  const detalhada = require('../nucleo/item.js').ler(texto.replace('50% reduced Flask Life', '{ Unique Modifier }\n50% reduced Flask Life').replaceAll(' (implicit)', '').replace('37%', '{ Implicit Modifier }\n37%'));
  assert.deepEqual([detalhada.mods.length, detalhada.mods[0].tipo], [7, 'implicit']);
  const soHistoria = require('../nucleo/item.js').ler('Item Class: Rings\nRarity: Unique\nX\nGold Ring\n--------\nItem Level: 5\n--------\nA tale of gold.\nAnd nothing more.');
  assert.equal(soHistoria.mods.length, 0);
});

// o caso real: cajado com um mod fraco, um anúncio só na mesma base e muitos iguais ou melhores em outra base
const CAJADO = 'Item Class: Quarterstaves\nRarity: Rare\nMorbid Song\nHefty Quarterstaff\n--------\nItem Level: 60\n--------\n{ Implicit Modifier }\n41% chance to Daze on Hit\n--------\n{ Suffix Modifier "a" }\nGain 11 Life per enemy killed\n{ Suffix Modifier "b" }\nLeeches 7.68% of Physical Damage as Mana\n{ Suffix Modifier "c" }\n+4 to Level of all Melee Skills';
const PEDRA = 'Item Class: Waystones\nRarity: Rare\nAnguish Stone\nWaystone (Tier 4)\n--------\nMonster Level: 68\nRevives Available: 0 (augmented)\nItem Rarity: +44% (augmented)\nPack Size: +16% (augmented)\nMonster Rarity: +18% (augmented)\nWaystone Drop Chance: +80% (augmented)\n--------\nItem Level: 68\n--------\nGain 11 Life per enemy killed\n+4 to Level of all Melee Skills\n--------\nCan be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.';
test('Waystone: busca pelo nível e pelos bônus do mapa, não pelos mods dos monstros', async () => {
  const { m, buscas } = mercadoCom((b) => (b.filters.map_filters.filters.map_bonus ? [7, 10] : [7, 8, 10, 10, 60])), i = item.ler(PEDRA), r = await m.precificar(i);
  assert.deepEqual([i.tier, i.mods.length, i.mapa.map((b) => b.valor)], [4, 2, [44, 16, 18, 80]]);
  assert.deepEqual(buscas[0].filters.map_filters.filters, { map_iir: { min: 39 }, map_packsize: { min: 14 }, map_rare_monsters: { min: 16 }, map_bonus: { min: 72 }, map_tier: { min: 4, max: 4 } });
  assert.deepEqual(buscas[1].filters.map_filters.filters, { map_iir: { min: 35 }, map_packsize: { min: 12 }, map_rare_monsters: { min: 14 }, map_tier: { min: 4, max: 4 } });
  assert.deepEqual(buscas[0].stats, [{ type: 'and', filters: [] }]); assert.equal(buscas.length, 2);
  assert.equal(r.total, 5); assert.ok(!r.fraca); assert.equal(r.preco, '7 ex');
  assert.deepEqual(r.filtros.map((f) => f.ligado), [true, true, true, false, false, false]);
});
function mercadoCom(responder, mais = [], limite = Infinity) { // responder(busca) -> os preços em exalted
  const buscas = [], ok = (j) => ({ ok: true, status: 200, headers: new Map(), json: async () => j }), base = siteFalso([]);
  let precos = [];
  const fetch = async (url, o) => {
    if (url.includes('/data/stats')) return ok({ result: [{ id: 'explicit', entries: [{ id: 'explicit.vida', text: 'Gain # Life per enemy killed' }, { id: 'explicit.mana', text: 'Leeches #% of Physical Damage as Mana' }, { id: 'explicit.nivel', text: '# to Level of all Melee Skills' }, ...mais.map(([id, text]) => ({ id, text }))] }, { id: 'implicit', entries: [{ id: 'implicit.daze', text: 'Dazes on Hit' }] }] });
    if (url.includes('/data/items')) return ok({ result: [{ entries: [{ type: 'Hefty Quarterstaff' }] }] });
    if (url.includes('/search/')) { const b = JSON.parse(o.body).query; if (require('../nucleo/custo.js').custo({ query: b }) > limite) return { ok: false, status: 400, headers: new Map(), json: async () => ({ error: { code: 2, message: 'Query is too complex. Please reduce the amount of filters used.' } }) }; buscas.push(b); precos = responder(b); return ok({ id: 'x', total: precos.length, result: precos.map(String) }); }
    if (url.includes('/fetch/')) return ok({ result: precos.map((amount, i) => ({ listing: { price: { amount, currency: 'exalted' }, account: { name: `v${i}` } } })) });
    return base(url, o);
  };
  return { buscas, m: mercado.criar({ fetch, pasta: fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), versao: 't', config: () => ({ ...PADRAO, busca: { ...PADRAO.busca, margemLimite: 1 } }) }) };
}
test('preço: um anúncio caro na mesma base não vale mais que iguais ou melhores baratos de outra base', async () => {
  const { m, buscas } = mercadoCom((b) => (b.type ? [71] : [1, 1, 1, 2, 2, 3])), r = await m.precificar(item.ler(CAJADO), { ficha: { pdps: 78 } });
  assert.equal(r.preco, '1 ex'); assert.ok(!r.fraca); assert.equal(buscas.length, 2);
  assert.deepEqual(r.filtros.map((f) => f.min), [70, 9, 6.91, 4, null]); // +4 de nível pede 4, não 3.6
  const ids = (b) => b.stats.flatMap((s) => s.filters.map((f) => f.id));
  assert.deepEqual(ids(buscas[0]), ['explicit.mana', 'explicit.nivel']); // o mod fraco não entra
  assert.deepEqual(ids(buscas[1]), ['explicit.mana', 'explicit.nivel', 'implicit.daze']);
  assert.deepEqual(buscas[1].filters.type_filters.filters, { category: { option: 'weapon.warstaff' }, rarity: { option: 'nonunique' } });
  assert.deepEqual(r.filtros.map((f) => [f.texto, f.ligado]), [['Physical DPS', true], ['Gain 11 Life per enemy killed', false], ['Leeches 7.68% of Physical Damage as Mana', true], ['+4 to Level of all Melee Skills', true], ['Hefty Quarterstaff', false]]);
  await m.refazer(r.ref, r.filtros.map((f) => ({ ligado: true, min: f.min }))); assert.equal(buscas.at(-1).type, 'Hefty Quarterstaff'); // ligar "mesma base" volta para ela
});
test('preço: com um anúncio só com tudo, tira o mod mais fraco e diz que pode valer mais; muitos na mesma base, não procura mais', async () => {
  const mods = (b) => b.stats[0].filters.filter((f) => !f.id.startsWith('implicit')).length;
  const so = mercadoCom((b) => (mods(b) < 2 ? [2, 2, 2, 2, 2] : [71])), r = await so.m.precificar(item.ler(CAJADO), { ficha: { pdps: 78 } });
  assert.deepEqual([r.fraca, r.preco, r.comTudo, r.iguais, r.aoMenos], [undefined, '2 ex', { total: 1, pede: '71 ex' }, { de: 2, faltando: 1 }, false]);
  assert.deepEqual(so.buscas.at(-1).stats[0].filters.map((f) => f.id), ['explicit.nivel', 'implicit.daze']); // saiu o roubo de mana, não o nível
  const tres = mercadoCom((b) => (mods(b) < 2 ? [1, 1, 1, 1, 1] : [3, 6, 20])), t = await tres.m.precificar(item.ler(CAJADO), { ficha: { pdps: 78 } });
  assert.deepEqual([t.total, tres.buscas.length, !!t.folgada], [3, 2, false]);
  const nada = mercadoCom((b) => (mods(b) < 2 ? [] : [71])), s = await nada.m.precificar(item.ler(CAJADO), { ficha: { pdps: 78 } });
  assert.deepEqual([s.fraca, s.div, s.pedido], [true, null, '71 ex']);
  const forte = mercadoCom((b) => (b.filters.equipment_filters && mods(b) ? [] : [3, 3, 3, 3, 3])), f = await forte.m.precificar(item.ler(CAJADO), { ficha: { pdps: 78 } });
  assert.deepEqual([f.preco, f.aoMenos, f.comTudo], ['3 ex', true, null]);
  const { m, buscas } = mercadoCom(() => [5, 5, 6, 6, 7]); assert.equal((await m.precificar(item.ler(CAJADO), {})).preco, '5 ex'); assert.equal(buscas.length, 1);
});
test('preço: resistências viram uma soma só, com o implícito, e porcentagem pequena não ganha casa decimal', async () => {
  const { m, buscas } = mercadoCom(() => [5, 5, 6, 6, 7], [['explicit.fogo', '#% to Fire Resistance'], ['explicit.frio', '#% to Cold Resistance'], ['explicit.pen', 'Damage Penetrates #% Cold Resistance']]);
  await m.precificar(item.ler('Item Class: Rings\nRarity: Rare\nA\nHefty Ring\n--------\nItem Level: 80\n--------\n+10% to Fire Resistance (implicit)\n--------\n+30% to Fire Resistance\n+20% to Cold Resistance'), {});
  assert.deepEqual(buscas[0].stats[0].filters, [{ id: 'pseudo.pseudo_total_elemental_resistance', disabled: false, value: { min: 54 } }]);
  await m.precificar(item.ler('Item Class: Jewels\nRarity: Rare\nB\nSapphire\n--------\nItem Level: 80\n--------\nDamage Penetrates 9% Cold Resistance'), {});
  assert.deepEqual(buscas[1].stats[0].filters, [{ id: 'explicit.pen', disabled: false, value: { min: 8 } }]);
});

test('preço: se o site recusar a busca por complexidade, tira os mods menos importantes e tenta de novo', async () => {
  const { custo } = require('../nucleo/custo.js'), { m, buscas } = mercadoCom(() => [5, 5, 6, 6, 7], [], 55), r = await m.precificar(item.ler(CAJADO), { ficha: { pdps: 78 } });
  assert.equal(r.preco, '5 ex'); assert.ok(custo({ query: buscas.at(-1) }) <= 55);
  assert.ok(r.filtros.some((f) => f.cortado && !f.ligado)); assert.ok(r.filtros.find((f) => /Level/.test(f.texto)).ligado);
});
