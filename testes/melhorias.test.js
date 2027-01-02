'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const mel = require('../nucleo/melhorias.js');
const { criar, destaque } = require('../nucleo/calculo.js');
const { Limite } = require('../nucleo/limite.js');
const { POB, BUILD } = process.env;
const mod = (id, texto, dps, ehp = 0) => ({ id, texto, valor: 10, min: 5, max: 15, dps, ehp });

test('busca: usa os mods que valem mais e as regras de nível e preço', () => {
  const pesos = { categoria: 'accessory.ring', mods: [mod('a', 'A #', 1), mod('b', 'B #', 9), mod('v', 'Life #', 0, 5)] };
  const b = mel.montarBusca(pesos, { objetivo: 'dano', nivel: 69, exaltados: 280.4, ordem: 'caro' });
  assert.deepEqual(b.query.stats[0].filters.map((f) => f.id), ['b', 'a']);
  assert.equal(b.query.stats[0].filters[0].value.min, 7);
  assert.deepEqual([b.query.filters.req_filters.filters.lvl.max, b.query.filters.trade_filters.filters.price.max, b.sort.price], [69, 280, 'desc']);
  assert.equal(mel.montarBusca(pesos, { objetivo: 'vida' }).query.stats[0].filters[0].id, 'v');
  assert.equal(mel.montarBusca({ ...pesos, mods: [] }, { objetivo: 'dano' }), null);
});
test('prioridades: entram à parte, com todos ou alguns, e só as que cabem no lugar', () => {
  const pesos = { categoria: 'weapon.staff', mods: [mod('a', '# to Level of all Spell Skills', 9), mod('b', 'B #', 5), mod('c', 'C #', 3), mod('z', 'Z #', 0)] };
  const busca = (prioridade, e) => mel.montarBusca(pesos, { objetivo: 'dano', prioridade }, e).query.stats;
  const mods = [{ id: 'a', min: 3 }, { id: 'z', min: 5 }, { id: 'de-outro-lugar', min: 1 }];
  assert.deepEqual(busca({ exigir: 0, mods }, [1, 0.2]).map((g) => [g.type, g.value?.min, g.filters.map((f) => [f.id, f.value.min])]), [['and', undefined, [['a', 3], ['z', 5]]], ['count', 1, [['b', 7], ['c', 7]]]]);
  assert.deepEqual(busca({ exigir: 1, mods }, [0, 0.2]).map((g) => [g.type, g.value.min, g.filters.length]), [['count', 1, 2]]);
  assert.ok(mel.mesmoMod('# to Level of all Spell Skills', '+3 to Level of all Spell Skills'));
  assert.ok(!mel.mesmoMod('# to Level of all Spell Skills', '+3 to Level of all Cold Spell Skills'));
});
test('busca de arma: pede pelo menos o DPS da arma que você usa', () => {
  const q = mel.montarBusca({ categoria: 'weapon.crossbow', ficha: { pdps: 200.5, edps: 50 }, mods: [mod('f', '#% increased Physical Damage', 40), mod('n', '# to Level of all Projectile Skills', 12)] }, { objetivo: 'dano' }).query;
  assert.equal(q.filters.equipment_filters.filters.dps.min, 250);
  assert.deepEqual(q.stats[0].filters.map((f) => f.id), ['n']);
});
test('limite: na janela de 6 horas só guarda uma busca, e conta as que sobram', async () => {
  const l = new Limite([[5, 10]], { agora: () => 0, esperaMaxima: 1000 });
  await l.usar(async () => ({ status: 200, headers: new Map([['x-rate-limit-ip', '4:60:60,15:21600:3600'], ['x-rate-limit-ip-state', '1:60:0,12:21600:0']]) }));
  assert.equal(l.falta(), 0);
  assert.deepEqual(l.sobra(), { restam: 2, segundos: 21600 });
});

test('escolhe a busca mais exigente que ainda traz itens', async () => {
  const totais = { 1: 9000, 2: 4000, 3: 900, 4: 45, 5: 3 }, pedidas = [];
  const mercado = { moedas: async () => {}, exaltados: () => 1, linkDaBusca: async (b) => `https://x?q=${encodeURIComponent(JSON.stringify(b))}`, buscasRestantes: () => ({}), lerItens: async () => [],
    procurar: async (b) => { const n = b.query.stats[0].value.min; pedidas.push(n); return { id: `q${n}`, total: totais[n], ids: [] }; } };
  const m = mel.criar({ mercado, destaque, calculo: { pesos: async () => ({ categoria: 'weapon.staff', nivel: 50, mods: Array.from({ length: 40 }, (_, i) => mod(`explicit.stat_${i}123456789`, `M${i} #`, 40 - i)) }) } });
  const r = await m.procurar('Weapon 1', { objetivo: 'dano', preco: 1 });
  assert.equal(r.total, 45); assert.ok(pedidas.length <= 3);
  assert.ok(r.linkPesos.length < 2000);
  await assert.rejects(m.linkDoItem('nada'), /Search first/);
});
test('abrir um item: busca o preço exato, a base e o nível, sem o vendedor, que o site recusa sem login', () => {
  const { query } = mel.buscaDoAnuncio({ vendedor: 'x#1', preco: '2 exalted', base: 'Chiming Staff', ilvl: 51 });
  assert.equal(query.type, 'Chiming Staff'); assert.equal(query.status.option, 'securable');
  assert.deepEqual(query.filters.misc_filters.filters.ilvl, { min: 51, max: 51 }); assert.deepEqual(query.filters.trade_filters.filters, { price: { min: 2, max: 2, option: 'exalted' } });
});

const anel = (nome, linhas) => ({ rarity: 'Rare', name: nome, typeLine: 'Ruby Ring', ilvl: 70, implicitMods: ['+25% to [Resistances|Fire Resistance]'], explicitMods: linhas, requirements: [{ name: 'Level', values: [['8', 0]] }] });
test('o ganho principal é o do item como está à venda; as runas ficam à parte', async () => {
  const ganho = { vazio: [20, 49], soComRunas: [-5, 10], igual: [8, 8] };
  const calculo = {
    pesos: async () => ({ categoria: 'weapon.staff', nivel: 50, mods: [{ id: 'explicit.stat_1', texto: 'M #', valor: 10, dps: 5, ehp: 0 }] }),
    comparar: async (texto, o) => ({ lugares: [{ encaixesNovos: o.levarRunas ? 2 : 0, mudancas: [{ chave: 'CombinedDPS', pct: ganho[/igual|vazio|soComRunas/.exec(texto)[0]][o.levarRunas ? 1 : 0] }] }] }),
  };
  const mercado = { moedas: async () => {}, exaltados: () => 0, linkDaBusca: async () => 'x', buscasRestantes: () => ({}), procurar: async () => ({ id: 'q', total: 3, ids: Object.keys(ganho), link: 'l' }), lerItens: async (ids) => ids.map((n) => ({ item: { id: n, name: n, typeLine: 'Staff', ilvl: 80 }, preco: '', vendedor: n })) };
  const r = await mel.criar({ mercado, calculo, destaque }).procurar('Weapon 1', { objetivo: 'dano', preco: 0 });
  assert.deepEqual(r.itens.map((i) => [i.vendedor, i.dps, i.comRunas]), [['vazio', 20, { dps: 49, ehp: 0, encaixes: 2 }], ['igual', 8, null]]);
  assert.equal(r.soComRunas, 1);
});
test('procura completa, com o Path of Building de verdade e um trade de mentira', { skip: !POB || !BUILD }, async () => {
  const pasta = path.join(__dirname, '..', 'motor-pob');
  const calculo = criar({ config: () => ({ pob: { build: BUILD } }), pastaMotor: pasta, pastaBuilds: '/nada', abrir: () => ['/bin/sh', [path.join(pasta, 'iniciar.sh'), POB]] });
  const itens = { fraco: anel('Weak', ['+5 to maximum Life']), bom: anel('Good', [{ description: 'Adds 10 to 20 [Physical] Damage to [Attack|Attacks]' }]), otimo: anel('Best', ['Adds 25 to 39 Physical Damage to Attacks', '+40 to maximum Life']), ruim: { ...anel('X', []), typeLine: 'Nothing' } };
  let buscas = 0, leituras = 0;
  const mercado = {
    moedas: async () => {}, exaltados: (d, m) => { assert.equal(m, 'divine'); return d * 280; }, linkDaBusca: async () => 'https://x', buscasRestantes: () => ({ restam: 1, segundos: 60 }),
    procurar: async (b) => { buscas++; assert.equal(b.query.filters.type_filters.filters.category.option, 'accessory.ring'); return { id: 'q', total: 4, ids: Object.keys(itens), link: 'l' }; },
    lerItens: async (ids) => { leituras++; return ids.map((i) => ({ item: itens[i], preco: '1 divine', div: 1, vendedor: i })); },
  };
  const m = mel.criar({ mercado, calculo, destaque });
  assert.deepEqual((await calculo.equipados()).lugares.map((l) => l.lugar), ['Belt', 'Ring 1', 'Weapon 1']);
  const regras = { objetivo: 'dano', nivel: 0, moeda: 'divine', preco: 1, ordem: 'caro' };
  const r = await m.procurar('Ring 1', regras);
  assert.deepEqual(r.itens.map((i) => i.vendedor), ['otimo', 'bom']);
  assert.ok(r.itens[0].dps > r.itens[1].dps);
  assert.equal(r.sairam, 1);
  await m.procurar('Ring 1', regras); // igual: nada de busca nova
  assert.deepEqual([buscas, leituras], [3, 1]); // poucos itens: vai soltando
  assert.deepEqual((await m.procurar('Ring 1', { ...regras, semPerderVida: true })).itens.map((i) => i.vendedor).includes('otimo'), true);
  calculo.desligar();
});

test('valor mínimo do item: vira filtro do site, vale sem mod marcado e só no lugar que tem esse número', () => {
  const pesos = { categoria: 'armour.chest', mods: [mod('a', 'A #', 9)] }, prioridade = { exigir: 0, mods: [], minimos: [{ chave: 'es', min: 250 }, { chave: 'pdps', min: 9 }] };
  assert.deepEqual(mel.montarBusca(pesos, { objetivo: 'dano', prioridade }).query.filters.equipment_filters, { filters: { es: { min: 250 } } });
  assert.deepEqual(mel.montarBuscaComPesos(pesos, { objetivo: 'dano', prioridade }).query.filters.equipment_filters, { filters: { es: { min: 250 } } });
  assert.equal(mel.montarBusca({ ...pesos, categoria: 'accessory.ring' }, { objetivo: 'dano', prioridade }).query.filters.equipment_filters, undefined);
  assert.ok(mel.montarBusca({ ...pesos, mods: [] }, { objetivo: 'dano', prioridade }));
  const totais = require('../nucleo/totais.js');
  assert.deepEqual(['weapon.staff', 'weapon.warstaff', 'weapon.bow', 'armour.quiver', 'armour.chest'].map((c) => totais.doLugar(c)[0]), ['vida', 'dps', 'dps', 'vida', 'es']);
  const item = { properties: [{ name: '[EnergyShield|Energy Shield]', values: [['130', 1]] }], explicitMods: ['+97 to maximum Life', '+12% to all Elemental Resistances', { description: '+13% to Fire and Chaos Resistances' }, '+5 to all Attributes', '+2% to maximum Fire Resistance'], runeMods: ['[ShamanOnlyMods|Bonded]: +40 to maximum Life', '+10 to maximum Life'] };
  assert.deepEqual(totais.doItem(item, ['es', 'vida', 'resistencias', 'fogo', 'caos', 'atributos'].map((chave) => ({ chave })), { es: 130, qualidade: 0 }).map((t) => [t.tem, t.site]), [[130, 156], [107, 107], [49, 49], [25, 25], [13, 13], [15, 15]]);
});
test('ordenar por um total: uma busca só, do maior para o menor, e mostra também o que não ajuda a build', async () => {
  const pedidas = [], prioridade = { exigir: 0, mods: [], minimos: [{ chave: 'es', min: 250 }, { chave: 'vida', min: 50 }], ordenar: 'vida' }, vida = { a: 60, b: 90 };
  const calculo = { pesos: async () => ({ categoria: 'armour.chest', nivel: 52, mods: [mod('m', 'M #', 9)] }), comparar: async () => ({ ficha: { es: 300 }, lugares: [{ mudancas: [{ chave: 'CombinedDPS', pct: -3 }] }] }) };
  const mercado = { moedas: async () => {}, exaltados: () => 0, linkDaBusca: async () => 'x', buscasRestantes: () => ({}), procurar: async (b) => { pedidas.push(b); return { id: 'q', total: 2, ids: ['a', 'b'], link: 'l' }; }, lerItens: async (ids) => ids.map((id) => ({ item: { id, name: id, typeLine: 'Robe', explicitMods: [`+${vida[id]} to maximum Life`] }, preco: '', vendedor: id })) };
  const r = await mel.criar({ mercado, calculo, destaque }).procurar('Body Armour', { objetivo: 'dano', preco: 0, prioridade });
  assert.deepEqual(pedidas.map((b) => [b.sort, b.query.stats]), [[{ 'stat.pseudo.pseudo_total_life': 'desc' }, [{ type: 'and', filters: [{ id: 'pseudo.pseudo_total_life', disabled: false, value: { min: 50 } }] }]]]);
  assert.deepEqual([r.primeiro, r.itens.map((i) => i.vendedor)], ['vida', ['b', 'a']]);
});
test('busca rápida: um líder por busca, lê os melhores, avisa o que se perde e mede o total na build', async () => {
  const pedidas = [], calculo = {
    equipados: async () => ({ nivel: 52, lugares: [{ lugar: 'Amulet', categoria: 'accessory.amulet', ficha: {} }, { lugar: 'Body Armour', categoria: 'armour.chest', ficha: { es: 140, ar: 0, ev: 0 } }] }),
    pesos: async () => ({ categoria: 'accessory.amulet', mods: [mod('n', '# to Level of all Spell Skills', 30), mod('c', '#% increased Cast Speed', 12), mod('d', '#% increased Spell Damage', 5), mod('z', 'Z #', 0)] }),
    comparar: async (texto) => { const k = +/Amuleto (\d+)/.exec(texto)[1]; return { ficha: { es: k * 10 }, lugares: [{ faltam: [], mudancas: [{ chave: 'CombinedDPS', pct: k, dif: k }, { chave: 'EnergyShield', antes: 100, depois: 100 + k * 5, dif: k * 5 }, { chave: 'FireResist', nome: 'Fire resistance', antes: 40, depois: 10, dif: -30 }] }] }; },
  };
  const mercado = { moedas: async () => {}, exaltados: (v) => v, buscasRestantes: () => ({}), procurar: async (b) => { pedidas.push(b); return { id: `q${pedidas.length}`, total: 40, ids: Array.from({ length: 40 }, (_, i) => `i${i}`), link: 'l' }; }, lerItens: async (ids) => ids.map((id) => ({ item: { id, name: `Amuleto ${id.slice(1)}`, typeLine: 'Robe', properties: [] }, preco: '', div: 1, vendedor: id })) };
  const m = mel.criar({ mercado, calculo, destaque }), r = await m.rapida('Amulet', { objetivo: 'dano', preco: 5, moeda: 'exalted' });
  assert.deepEqual(pedidas.map((b) => [Object.keys(b.sort)[0], b.query.stats[1].value.min, b.query.filters.trade_filters.filters.price.max, b.query.filters.req_filters.filters.lvl.max]), [['stat.n', 2, 5, 52], ['stat.c', 2, 5, 52]]); // o de 5% rende pouco demais para puxar uma busca
  assert.deepEqual([r.lidos, r.itens.length, r.itens[0].dps, r.faltaLer], [30, 6, 29, true]); // as duas buscas trouxeram os mesmos: lidos uma vez
  assert.deepEqual(r.itens[0].perdas, [{ chave: 'FireResist', nome: 'Fire resistance', antes: 40, depois: 10 }]);
  assert.deepEqual([(await m.maisRapida()).itens[0].dps, (await m.maisRapida()).faltaLer], [39, false]);
  const es = await m.rapida('Body Armour', { objetivo: 'es', preco: 0, moeda: 'exalted' });
  assert.deepEqual([pedidas.at(-1).sort, es.itens[0].muda, es.itens[0].totais[0].tem], [{ es: 'desc' }, { dif: 145, de: 100, para: 245 }, 290]);
  await assert.rejects(m.mais(), /Search first/);
});
test('todos os lugares: uma linha para cada um, com o melhor item ou o motivo, sem os filtros da busca avançada', async () => {
  const pedidas = [], esperas = [], ganho = { r1: 20, r2: 12, r3: 6, a1: 40, a2: 14, b1: -3 }, preco = { r1: 0.05, r2: 0.05, r3: 0.05, a1: 0.07, a2: 0.004, b1: 0.01 };
  const lugares = [['Amulet', 'accessory.amulet'], ['Belt', 'accessory.belt'], ['Body Armour', 'armour.chest'], ['Boots', 'armour.boots'], ['Ring 1', 'accessory.ring'], ['Ring 2', 'accessory.ring'], ['Gloves', 'armour.gloves']].map(([lugar, categoria]) => ({ lugar, categoria, ficha: {}, nome: `meu ${lugar}` }));
  const calculo = { equipados: async () => ({ nivel: 53, lugares }), pesos: async (l) => ({ categoria: lugares.find((x) => x.lugar === l).categoria, mods: l === 'Body Armour' ? [] : [mod('n', 'N #', 30), mod('c', 'C #', 1)] }),
    comparar: async (texto) => { const k = ganho[/Item (\w+)/.exec(texto)[1]]; return { ficha: {}, lugares: [{ faltam: [], mudancas: [{ chave: 'CombinedDPS', pct: k, dif: k }] }] }; } };
  const tem = { 'accessory.amulet': ['a1', 'a2'], 'accessory.belt': ['b1'], 'armour.boots': [], 'accessory.ring': ['r1', 'r2', 'r3'] };
  let recusas = 1;
  const mercado = { moedas: async () => {}, exaltados: (v) => v, buscasRestantes: () => ({}),
    procurar: async (b) => { const c = b.query.filters.type_filters.filters.category.option; if (c === 'armour.boots' && recusas-- > 0) throw Object.assign(new Error('pausa'), { calma: true }); if (c === 'armour.gloves') throw Object.assign(new Error('longa'), { calma: true, ms: 3600000 }); pedidas.push([c, b.query.filters.req_filters.filters.lvl.max, b.query.filters.trade_filters.filters.price.max]); return { id: c, total: 40, ids: tem[c], link: 'l' }; },
    lerItens: async (ids) => ids.map((id) => ({ item: { id, name: `Item ${id}`, typeLine: 'X', properties: [] }, preco: '', div: preco[id], vendedor: id })) };
  const r = await mel.criar({ mercado, calculo, destaque }).procurarTodos({ objetivo: 'dano', preco: 20, moeda: 'exalted' }, { andou: (p) => esperas.push(p.lugar) });
  assert.deepEqual(r.linhas.map((l) => [l.lugar, l.maior?.dps || null, l.valor?.dps || null, l.motivo || null]), [['Amulet', 40, 14, null], ['Belt', null, null, 'pior'], ['Body Armour', null, null, 'nada'], ['Boots', null, null, 'vazio'], ['Ring 1', 20, null, null], ['Ring 2', 12, null, null], ['Gloves', null, null, 'pausa']]);
  assert.deepEqual(pedidas.map((p) => p.join()), ['accessory.amulet,53,20', 'accessory.belt,53,20', 'armour.boots,53,20', 'accessory.ring,53,20']); // os dois anéis: uma busca só
});

test('comprar: a busca já abre com os filtros do item, e ele continua nela', async () => {
  const luva = { id: 'a', rarity: 'Rare', name: 'Demon Knuckle', typeLine: 'Embroidered Gloves', ilvl: 60, extended: { es: 109 }, properties: [{ name: '[EnergyShield|Energy Shield]', values: [['91', 1]] }], explicitMods: [{ description: '+52 to maximum [EnergyShield|Energy Shield]', hash: 'stat.explicit.stat_1' }, { description: '+15% to [Resistances|Fire Resistance]', hash: 'stat.explicit.stat_2' }, { description: '14% increased [Critical|Critical Hit] Chance', hash: 'stat.explicit.stat_3' }] };
  const stats = { result: [{ id: 'explicit', entries: [{ id: 'explicit.stat_2', text: '#% to Fire Resistance' }, { id: 'explicit.stat_3', text: '#% increased Critical Hit Chance' }, { id: 'explicit.stat_4', text: '#% increased Critical Hit Chance' }] }] };
  const m0 = require('../nucleo/mercado.js').criar({ pasta: require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mpo-')), versao: '0', config: () => ({ busca: {} }), fetch: async (u) => ({ ok: true, status: 200, headers: new Map(), json: async () => (/stats/.test(u) ? stats : { result: [] }) }) });
  const calculo = { pesos: async () => ({ categoria: 'armour.gloves', nivel: 57, mods: [{ id: 'explicit.stat_2', texto: '#% to Fire Resistance', valor: 10, min: 5, max: 30, dps: 0, ehp: 5 }] }), comparar: async () => ({ lugares: [{ mudancas: [{ chave: 'TotalEHP', pct: 20 }] }] }) };
  const abrir = async (responde) => {
    const pedidas = [];
    const mercado = { moedas: async () => {}, exaltados: () => 10, linkDaBusca: async () => 'x', buscasRestantes: () => ({}), buscaCheia: m0.buscaCheia, lerItens: async () => [{ item: luva, preco: '2 exalted', vendedor: 'v#1' }], procurar: async (b) => { pedidas.push(JSON.parse(JSON.stringify(b))); return { id: 'q', link: `l${pedidas.length}`, ...responde(pedidas.length) }; } };
    const m = mel.criar({ mercado, calculo, destaque: (l) => ({ ehp: l.mudancas[0] }) });
    await m.procurar('Gloves', { objetivo: 'vida', preco: 10, moeda: 'exalted' }); const antes = pedidas.length;
    return { link: await m.linkDoItem('a'), novas: pedidas.slice(antes) };
  };
  const uma = await abrir(() => ({ total: 30, ids: ['a'] })), q = uma.novas[0].query;
  assert.equal(uma.novas.length, 1);
  assert.deepEqual(q.stats, [{ type: 'and', filters: [{ id: 'explicit.stat_2', disabled: false, value: { min: 15 } }, { id: 'explicit.stat_3', disabled: false, value: { min: 14 } }] }]);
  assert.deepEqual([q.type, q.filters.type_filters.filters.category.option, q.filters.equipment_filters.filters.es.min, q.filters.req_filters.filters.lvl.max, q.filters.trade_filters.filters.price.max], [undefined, 'armour.gloves', 109, 57, 10]);
  // fora dos dez primeiros, o preço vira o exato; se nem assim, a busca de antes
  let feitas = 0; const longe = Array.from({ length: 10 }, (_, i) => `x${i}`);
  const duas = await abrir((n) => { if (n > 1) feitas++; return { total: 50, ids: n > 1 && feitas === 1 ? [...longe, 'a'] : ['a'] }; });
  assert.ok(duas.novas.at(-1).query.filters.trade_filters.filters.price.min === 2 && duas.novas.at(-1).query.stats[0].filters.length === 2);
  let vazia = 0; const nada = await abrir((n) => (n > 1 && ++vazia === 1 ? { total: 0, ids: [] } : { total: 30, ids: ['a'] }));
  assert.equal(nada.novas.at(-1).query.type, 'Embroidered Gloves');
});

test('toda busca cabe no limite do site sem login, e a prioridade fica', () => {
  const { custo, caber, SEM_LOGIN } = require('../nucleo/custo.js'), f = (i) => ({ id: `explicit.stat_${i}`, value: { min: 1 } }), lista = (n, de = 0) => Array.from({ length: n }, (_, i) => f(i + de));
  const filters = { type_filters: { filters: { category: { option: 'armour.chest' }, rarity: { option: 'nonunique' } } }, req_filters: { filters: { lvl: { max: 60 } } }, trade_filters: { filters: { price: { max: 10 } } }, equipment_filters: { filters: { es: { min: 1 } } } };
  const busca = (stats) => ({ query: { stats, filters }, sort: {} });
  const a = busca([{ type: 'and', filters: lista(3, 50) }, { type: 'count', value: { min: 3 }, filters: lista(8) }]), b = caber(a);
  assert.ok(custo(a) > SEM_LOGIN && custo(b) <= SEM_LOGIN); assert.equal(a.query.stats[1].filters.length, 8); // não mexe na busca pedida
  assert.deepEqual(b.query.stats[0].filters.slice(0, 3).map((x) => x.id), ['explicit.stat_50', 'explicit.stat_51', 'explicit.stat_52']);
  assert.deepEqual(b.query.stats.at(-1).filters[0].id.slice(0, 13), 'explicit.stat');
  assert.ok(custo(caber(busca([{ type: 'and', filters: lista(20) }]))) <= SEM_LOGIN);
  const igual = busca([{ type: 'and', filters: lista(2) }]); assert.deepEqual(caber(igual), igual); // a que cabe não muda
});
