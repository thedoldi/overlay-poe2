// Preços: poe.ninja (moedas, runas, ômens, únicos...) e o site de trade oficial (raros, mágicos e bases).
'use strict';
const fs = require('fs');
const path = require('path');
const { custo, caber, juntar, SEM_LOGIN } = require('./custo.js');
const { Limite } = require('./limite.js');
const { lerMod } = require('./item.js');
const { importancia } = require('./importancia.js');
const totais = require('./totais.js');

const NINJA = 'https://poe.ninja/poe2/api/economy';
const TRADE = 'https://www.pathofexile.com/api/trade2';
const PAGINA = 'https://www.pathofexile.com/trade2/search/poe2'; // em pathofexile2.com o site pede login antes de abrir a busca
const MIN = 60000;

const MOEDAS = {
  Currency: 'Currency', Runes: 'Runes', Ritual: 'Omens', Expedition: 'Expedition', Essences: 'Essences', SoulCores: 'Soul Cores',
  Breach: 'Breach', Delirium: 'Delirium', Fragments: 'Fragments', Abyss: 'Abyss', Idols: 'Idols', UncutGems: 'Uncut Gems',
  LineageSupportGems: 'Lineage Gems', Verisium: 'Verisium', Forgemarks: 'Forgemarks',
};
const UNICOS = ['UniqueWeapons', 'UniqueArmours', 'UniqueAccessories', 'UniqueFlasks', 'UniqueCharms', 'UniqueJewels', 'UniqueTablets'];

// Estes mods já contam no DPS da arma ou na defesa da peça; buscar por eles também só esconderia itens iguais.
const DA_ARMA = /^(#% increased physical damage|adds # to # (physical|fire|cold|lightning) damage|#% increased attack speed)$/;
const DA_ARMADURA = /^(#% increased (armour|evasion|energy shield).*|# to (armour|evasion rating|maximum energy shield))$/;
const SEM_VALOR = /(light radius|stun threshold|reduced attribute requirements|^# to accuracy rating$)/;

// Nestes a base muda o que o item faz além dos números (habilidade própria), então a busca fica sempre na mesma base.
const PRESO_NA_BASE = /^(weapon\.(staff|wand|sceptre|trap|talisman)|armour\.quiver|jewel|flask|map|sanctum)/;
const POUCOS = 5, QUASE_NENHUM = 3; // menos de 5 anúncios: procura mais solto; menos de 3: não dá para dizer o preço

const chaveNome = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
const chaveMod = (s) => String(s).toLowerCase().replace(/ \(local\)$/, '').replace(/[+-]#/g, '#').replace(/\s+/g, ' ').trim();
const paraBaixo = (v) => (Math.abs(v) >= 10 ? Math.floor(v) : Math.floor(v * 100) / 100);
// "+3 to Level" só existe em número inteiro: o mínimo é 3, nunca 2.7. Porcentagem pequena também é inteira (9% vira 8%, 1% fica 1%); roubo de vida, crítico da arma e valor por segundo têm casa decimal
const inteiro = (f) => f.tipo === 'mod' && Number.isInteger(f.valor) && !/per second|leech|\+\d+% to critical/i.test(f.texto);
const soInteiro = (f) => (!inteiro(f) ? paraBaixo : Math.abs(f.valor) >= 10 ? Math.floor : /%/.test(f.texto) ? Math.round : Math.ceil);

// Preço provável a partir dos anúncios mais baratos. Um vendedor conta uma vez só. Um anúncio sozinho muito abaixo dos
// outros costuma ser isca: ele é pulado quando o seguinte custa mais de 40% a mais.
function estimar(anuncios, total) {
  const porVendedor = new Map();
  for (const a of anuncios) if (a.div > 0) porVendedor.set(a.vendedor, Math.min(a.div, porVendedor.get(a.vendedor) ?? Infinity));
  const v = [...porVendedor.values()].sort((a, b) => a - b);
  if (!v.length) return null;
  let i = 0;
  while (i < Math.min(2, v.length - 2) && v[i + 1] > v[i] * 1.4) i++;
  const perto = v.slice(i).filter((x) => x <= v[i] * 1.4);
  return { div: perto[Math.floor((perto.length - 1) / 2)], min: v[0], max: v[Math.min(v.length - 1, Math.max(i + 2, Math.floor(v.length / 2)))], incerto: total < 5 || perto.length < 2 };
}

function criar({ fetch, pasta, versao, config, log = () => {} }) {
  const UA = `MyPoE2Overlay/${versao}`;
  const limites = {
    busca: new Limite([[5, 10], [15, 60], [30, 300]], { margem: config().busca.margemLimite }),
    anuncios: new Limite([[12, 4], [16, 12], [50, 300]], { margem: config().busca.margemLimite }),
  };
  const memoria = new Map(); // chave -> { em, valor (promessa) }
  let taxas = { exalted: 0, chaos: 0 }, divDaMoeda = { divine: 1 }, seq = 0;
  let teto = SEM_LOGIN; // a maior complexidade que o site aceita; baixa se ele recusar
  const buscas = new Map(); // ref -> busca preparada, para refazer com outros filtros

  function lembrar(chave, ms, fn) {
    const m = memoria.get(chave);
    if (m && Date.now() - m.em < ms) return m.valor;
    const valor = fn();
    memoria.set(chave, { em: Date.now(), valor });
    valor.catch(() => memoria.delete(chave));
    return valor;
  }
  async function json(url, opcoes = {}) {
    const r = await fetch(url, { ...opcoes, headers: { 'User-Agent': UA, Accept: 'application/json', ...opcoes.headers } });
    if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}`);
    return r.json();
  }
  // listas do trade que quase não mudam: ficam no disco por 2 dias
  const doDisco = (nome) => lembrar(`disco:${nome}`, 48 * 60 * MIN, async () => {
    const arq = path.join(pasta, `trade-${nome}.json`);
    try { if (Date.now() - fs.statSync(arq).mtimeMs < 48 * 60 * MIN) return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch {}
    const j = await json(`${TRADE}/data/${nome}`);
    fs.mkdirSync(pasta, { recursive: true });
    fs.writeFileSync(arq, JSON.stringify(j));
    return j;
  });

  // ---------- liga ----------
  const ligas = () => lembrar('ligas', 60 * MIN, async () => (await json(`${TRADE}/data/leagues`)).result.filter((l) => l.realm === 'poe2').map((l) => l.id));
  async function liga() {
    if (config().liga) return config().liga;
    const l = await ligas();
    return l.find((x) => !/standard|hardcore|^hc |ssf|ruthless/i.test(x)) || l[0];
  }

  // ---------- poe.ninja ----------
  async function moedas() {
    const l = await liga();
    return lembrar(`moedas:${l}`, 15 * MIN, async () => {
      const tabela = new Map(), categorias = {}, ids = { divine: 1 };
      const respostas = await Promise.allSettled(Object.keys(MOEDAS).map((t) => json(`${NINJA}/exchange/current/overview?league=${encodeURIComponent(l)}&type=${t}`)));
      Object.keys(MOEDAS).forEach((tipo, i) => {
        const r = respostas[i];
        if (r.status !== 'fulfilled') { log(`poe.ninja ${tipo}: ${r.reason.message}`); return; }
        if (tipo === 'Currency' && r.value.core?.rates) taxas = { ...taxas, ...r.value.core.rates };
        const nomes = new Map((r.value.items || []).map((x) => [x.id, x.name]));
        categorias[tipo] = [];
        for (const x of r.value.lines || []) {
          if (!nomes.has(x.id) || typeof x.primaryValue !== 'number') continue;
          const e = { nome: nomes.get(x.id), div: x.primaryValue, variacao: x.sparkline?.totalChange ?? null, tipo };
          tabela.set(chaveNome(e.nome), e);
          ids[x.id] = e.div;
          categorias[tipo].push(e);
        }
        categorias[tipo].sort((a, b) => b.div - a.div);
      });
      if (!tabela.size) throw new Error('poe.ninja did not answer');
      divDaMoeda = ids;
      return { tabela, categorias };
    });
  }
  async function unicos() {
    const l = await liga();
    return lembrar(`unicos:${l}`, 30 * MIN, async () => {
      const r = await Promise.allSettled(UNICOS.map((t) => json(`${NINJA}/stash/current/item/overview?league=${encodeURIComponent(l)}&type=${t}`)));
      const lista = r.flatMap((x) => (x.status === 'fulfilled' ? x.value.lines || [] : [])).filter((x) => typeof x.primaryValue === 'number')
        .map((x) => ({ nome: x.name, base: x.baseType || '', div: x.primaryValue, corrompido: !!x.corrupted, anuncios: x.listingCount || 0, variante: x.variant || '', variacao: x.sparkLine?.totalChange ?? null }));
      if (!lista.length) throw new Error('poe.ninja did not answer');
      return lista;
    });
  }
  // divine -> "1.2 div" ou "37 ex"
  function texto(div) {
    if (div == null || !Number.isFinite(div)) return '?';
    const n = (v, c) => v.toLocaleString('en-US', { maximumFractionDigits: c });
    if (div >= 1 || !taxas.exalted) return `${n(div, div >= 10 ? 0 : div >= 1 ? 1 : 3)} div`;
    const ex = div * taxas.exalted;
    return `${n(ex, ex >= 10 ? 0 : ex >= 1 ? 1 : 2)} ex`;
  }

  // ---------- trade ----------
  const indiceDeMods = () => lembrar('mods', 48 * 60 * MIN, async () => {
    const indice = new Map();
    for (const grupo of (await doDisco('stats')).result) for (const e of grupo.entries) {
      if (e.option) continue;
      const k = `${grupo.id}|${chaveMod(e.text)}`;
      if (!indice.has(k)) indice.set(k, []);
      indice.get(k).push({ id: e.id, local: /\(Local\)$/.test(e.text) });
    }
    return indice;
  });
  const listaDeBases = () => lembrar('bases', 48 * 60 * MIN, async () => {
    const s = new Set((await doDisco('items')).result.flatMap((g) => g.entries.filter((e) => e.type && !e.name).map((e) => e.type)));
    return [...s].sort((a, b) => b.length - a.length); // a mais comprida primeiro: "Ornate Knife" antes de "Knife"
  });

  function acharMod(indice, mod, localPrimeiro) {
    const tentar = (molde, sinal) => {
      const achou = indice.get(`${mod.tipo}|${chaveMod(molde)}`) || (mod.tipo !== 'explicit' && indice.get(`explicit|${chaveMod(molde)}`));
      return achou ? { achou, sinal } : null;
    };
    // o site só guarda uma das formas: "20% reduced X" é "-20% increased X"
    const r = tentar(mod.molde, 1) || (/\breduced\b/.test(mod.molde) && tentar(mod.molde.replace(/\breduced\b/, 'increased'), -1)) || (/\bless\b/.test(mod.molde) && tentar(mod.molde.replace(/\bless\b/, 'more'), -1));
    if (!r) return null;
    const certos = r.achou.filter((x) => x.local === localPrimeiro);
    const media = mod.valores.length ? (mod.valores.reduce((a, b) => a + b, 0) / mod.valores.length) * r.sinal : null;
    return { ids: (certos.length ? certos : r.achou).map((x) => x.id), valor: media };
  }

  // Quem compra soma as resistências: 40 de fogo vale o mesmo que 20 de fogo e 20 de frio. Uma linha só, contando também o implícito e as runas.
  const ELEMENTAL = /^#% to ((fire|cold|lightning)( and (fire|cold|lightning))?|all elemental) resistances?$/;
  function somarResistencias(filtros, item) {
    const linhas = filtros.filter((f) => f.tipo === 'mod' && ELEMENTAL.test(chaveMod(lerMod(f.texto).molde)));
    if (!linhas.length) return;
    const valor = totais.somar(item.mods.map((m) => m.texto), 'resistencias');
    filtros.splice(filtros.indexOf(linhas[0]), 1, { tipo: 'mod', soma: true, ids: ['pseudo.pseudo_total_elemental_resistance'], texto: 'Total elemental resistance', valor, peso: valor >= 50 ? 2 : 1 });
    for (const l of linhas.slice(1)) filtros.splice(filtros.indexOf(l), 1);
  }
  // ficha = DPS e defesa calculados pelo Path of Building; sem ela, valem os números escritos no item
  async function preparar(item, ficha, { somar = true } = {}) {
    const [indice, bases] = [await indiceDeMods(), await listaDeBases()];
    const nomeInteiro = `${item.nome} ${item.base}`;
    const base = bases.find((b) => b === item.base) || bases.find((b) => nomeInteiro.includes(b)) || null;
    const cat = item.categoria || '', arma = cat.startsWith('weapon'), armadura = cat.startsWith('armour');
    const filtros = [];
    const f = { ...item, ...ficha };
    if (arma) for (const [k, t] of [['pdps', 'Physical DPS'], ['edps', 'Elemental DPS']]) if (f[k] >= 20) filtros.push({ tipo: 'equip', chave: k, texto: t, valor: f[k] });
    if (armadura) for (const [k, t] of [['ar', 'Armour'], ['ev', 'Evasion'], ['es', 'Energy Shield']]) if (f[k] >= 20) filtros.push({ tipo: 'equip', chave: k, texto: t, valor: f[k] });
    // Waystone: quem compra olha o nível e os bônus do alto; os mods dos monstros ficam na lista, desligados
    for (const b of item.mapa || []) filtros.push({ tipo: 'mapa', chave: b.chave, texto: b.nome, valor: b.valor, solto: b.chave === 'map_bonus' });
    for (const mod of item.mods) {
      if (['implicit', 'enchant', 'rune'].includes(mod.tipo)) continue;
      const k = chaveMod(mod.molde);
      if (SEM_VALOR.test(k) || (arma && filtros.length && DA_ARMA.test(k)) || (armadura && DA_ARMADURA.test(k))) continue;
      const m = acharMod(indice, mod, arma || armadura);
      if (m) filtros.push({ tipo: 'mod', ids: m.ids, texto: mod.texto, valor: m.valor, peso: cat === 'map.waystone' ? 0 : importancia(k) });
    }
    if (somar && /^(armour|accessory)\./.test(cat)) somarResistencias(filtros, item);
    if (filtros.some((x) => x.peso !== 0)) for (const x of filtros) x.desligado = x.peso === 0; // só os fracos no item: aí valem eles
    // o implícito é da base; procurando em qualquer base do mesmo tipo, ele vira filtro. Se o site não o conhece, a busca não sai da base
    const implicitos = item.mods.filter((m) => m.tipo === 'implicit' && !(filtros.some((x) => x.soma) && ELEMENTAL.test(chaveMod(m.molde)))).map((m) => acharMod(indice, { ...m, molde: m.molde.replace(/^#% chance to daze on hit$/, 'dazes on hit') }, false)?.ids.filter((id) => id.startsWith('implicit.')));
    const podeAmpliar = !!base && ['Rare', 'Magic'].includes(item.raridade) && /^(weapon|armour|accessory)\./.test(cat) && !PRESO_NA_BASE.test(cat) && filtros.length > 0 && implicitos.every((i) => i?.length);
    if (podeAmpliar) filtros.push({ tipo: 'base', texto: base, solto: true });
    const soBase = item.raridade === 'Normal' && item.equipamento;
    if ((soBase || /Wombgift/.test(base || '')) && item.nivel) filtros.push({ tipo: 'nivel', texto: 'Item level', valor: item.nivel });
    const p = { ref: ++seq, item, base, soBase, filtros, implicitos };
    buscas.set(p.ref, p);
    if (buscas.size > 30) buscas.delete(buscas.keys().next().value);
    return p;
  }

  // ajustes: [{ ligado, min }], um por filtro
  function montarBusca(p, ajustes, { comVendaPessoal = false } = {}) {
    const { item, base } = p;
    const usados = p.filtros.map((f, i) => ({ ...f, ...ajustes[i] })).filter((f) => f.ligado);
    const mods = usados.filter((f) => f.tipo === 'mod');
    const daBase = p.filtros.findIndex((f) => f.tipo === 'base'), ampla = !!base && daBase >= 0 && !ajustes[daBase]?.ligado; // ampla: qualquer base do mesmo tipo
    const filtro = (id, min) => ({ id, disabled: false, ...(min != null && { value: { min } }) });
    const stats = [];
    stats.push({ type: 'and', filters: mods.filter((m) => m.ids.length === 1).map((m) => filtro(m.ids[0], m.min)) });
    for (const m of mods.filter((x) => x.ids.length > 1)) stats.push({ type: 'count', value: { min: 1 }, filters: m.ids.map((id) => filtro(id, m.min)) });
    if (ampla && p.implicitos.length) stats.push(...p.implicitos.map((ids) => ({ type: 'count', value: { min: 1 }, filters: ids.map((id) => filtro(id)) })));
    const query = { status: { option: comVendaPessoal ? 'available' : 'securable' }, stats, filters: {} };
    if (item.raridade === 'Unique' && item.nome !== item.base) query.name = item.nome;
    if (base && !ampla) query.type = base;
    const tipo = {};
    if ((!base || ampla) && item.categoria) tipo.category = { option: item.categoria };
    if (ampla) tipo.rarity = { option: 'nonunique' };
    if (p.soBase) tipo.rarity = { option: 'normal' };
    const equip = Object.fromEntries(usados.filter((f) => f.tipo === 'equip' && f.min != null).map((f) => [f.chave, { min: f.min }]));
    const outros = {};
    const nivel = usados.find((f) => f.tipo === 'nivel');
    if (nivel) outros.ilvl = { min: nivel.min };
    if (!item.corrompido && item.raridade !== 'Unique') outros.corrupted = { option: 'false' };
    if (Object.keys(tipo).length) query.filters.type_filters = { filters: tipo };
    if (Object.keys(equip).length) query.filters.equipment_filters = { filters: equip };
    const mapa = Object.fromEntries(usados.filter((f) => f.tipo === 'mapa' && f.min != null).map((f) => [f.chave, { min: f.min }]));
    if (item.tier) mapa.map_tier = { min: item.tier, max: item.tier };
    if (Object.keys(mapa).length) query.filters.map_filters = { filters: mapa };
    if (Object.keys(outros).length) query.filters.misc_filters = { filters: outros };
    return { query, sort: { price: 'asc' } };
  }

  // a busca de um item sugerido, com tudo o que ele tem já preenchido no site: categoria, defesa ou DPS, cada mod, nível e preço máximo
  async function buscaCheia({ base, nome, filtros: f }) {
    const p = await preparar({ nome, base, categoria: f.categoria, raridade: f.raridade, corrompido: f.corrompido, mods: f.mods.map((m) => lerMod(m.texto, m.tipo)) }, f.ficha, { somar: false });
    p.filtros = p.filtros.filter((x) => x.tipo !== 'base');
    if (!p.filtros.length) return null;
    for (const x of p.filtros) x.desligado = false;
    for (const x of p.filtros) { const id = x.tipo === 'mod' && f.mods.find((m) => m.texto === x.texto)?.id; if (id) x.ids = [id]; } // o anúncio diz o código certo de cada mod
    if (f.categoria) p.base = null; // qualquer base do mesmo tipo: tirando um filtro, aparecem outros itens
    const b = montarBusca(p, ajustesCom(p, 1)), g = b.query.filters;
    g.type_filters = { filters: { ...g.type_filters?.filters, rarity: { option: 'nonunique' } } };
    if (f.nivel > 0) g.req_filters = { filters: { lvl: { max: f.nivel } } };
    if (f.exaltados > 0) g.trade_filters = { filters: { price: { max: Math.max(1, Math.round(f.exaltados)) } } };
    return b;
  }
  async function chamarTrade(qual, url, opcoes, aviso) {
    const r = await limites[qual].usar(() => fetch(url, { ...opcoes, headers: { 'User-Agent': UA, Accept: 'application/json', 'Content-Type': 'application/json' } }), aviso);
    const corpo = await r.json().catch(() => ({}));
    if (r.status === 429) throw Object.assign(new Error('the trade site asked for a pause, try again in a minute'), { calma: true });
    if (r.status === 400 && /too complex/i.test(corpo.error?.message || '')) throw Object.assign(new Error('the trade site refused this search because it has too many filters. Turn some off and try again.'), { complexa: true });
    if (!r.ok) throw new Error(`trade site: ${corpo.error?.message || r.status}`);
    return corpo;
  }
  // montar() devolve a busca já dentro do teto de agora. Se o site recusar assim mesmo, o limite dele mudou: baixa o teto e tenta de novo.
  async function perguntar(montar, aviso) {
    const l = await liga();
    for (let vez = 1; ; vez++) {
      const busca = montar();
      try { return await chamarTrade('busca', `${TRADE}/search/poe2/${encodeURIComponent(l)}`, { method: 'POST', body: JSON.stringify(busca) }, aviso); } catch (e) {
        const novo = Math.min(teto, custo(busca)) - [5, 10, 20, 20][vez - 1];
        if (!e.complexa || !(novo >= 35)) throw e;
        teto = novo;
      }
    }
  }
  // desliga os mods que menos pesam no preço até a busca caber no limite do site
  function cortar(p, ajustes, opcoes) {
    const aj = ajustes.map((a) => ({ ...a }));
    while (custo(juntar(montarBusca(p, aj, opcoes))) > teto) {
      const sai = p.filtros.map((f, i) => ({ f, i })).filter(({ f, i }) => f.tipo === 'mod' && aj[i].ligado).sort((x, y) => x.f.peso - y.f.peso || y.i - x.i)[0];
      if (!sai) break;
      aj[sai.i].ligado = false; aj[sai.i].cortado = true;
    }
    return aj;
  }
  async function executar(p, pedidos, opcoes, aviso) {
    const l = await liga();
    let ajustes = pedidos;
    const achado = await perguntar(() => { ajustes = cortar(p, pedidos, opcoes); return caber(montarBusca(p, ajustes, opcoes), teto); }, aviso);
    const ids = (achado.result || []).slice(0, 10);
    let anuncios = [];
    if (ids.length) {
      const j = await chamarTrade('anuncios', `${TRADE}/fetch/${ids.join(',')}?query=${encodeURIComponent(achado.id)}&realm=poe2`, {}, aviso);
      anuncios = (j.result || []).filter((x) => x?.listing?.price).map((x, i) => {
        const { amount, currency } = x.listing.price, um = divDaMoeda[currency];
        return { div: typeof um === 'number' ? amount * um : null, texto: `${amount} ${currency}`, vendedor: x.listing.account?.name || `?${i}` };
      });
    }
    const e = estimar(anuncios, achado.total || 0);
    return {
      fonte: 'trade', ref: p.ref, total: achado.total || 0, div: e?.div ?? null, preco: e ? texto(e.div) : null, incerto: !!e?.incerto,
      faixa: e && texto(e.min) !== texto(e.max) ? `${texto(e.min)} to ${texto(e.max)}` : null,
      anuncios: anuncios.map((a) => a.texto), vendaPessoal: !!opcoes?.comVendaPessoal,
      filtros: p.filtros.map((f, i) => ({ texto: f.texto, base: f.tipo === 'base', valor: f.valor, ...ajustes[i], ...(f.cortado && { cortado: true }) })),
      link: `${PAGINA}/${encodeURIComponent(l)}/${encodeURIComponent(achado.id)}`,
    };
  }
  // ---------- partes usadas por melhorias.js ----------
  const linkDe = (l, id) => `${PAGINA}/${encodeURIComponent(l)}/${encodeURIComponent(id)}`;
  async function procurar(busca, aviso) {
    const l = await liga(), j = await perguntar(() => caber(busca, teto), aviso);
    return { id: j.id, total: j.total || 0, ids: j.result || [], link: linkDe(l, j.id) };
  }
  async function lerItens(ids, id, aviso) {
    const j = await chamarTrade('anuncios', `${TRADE}/fetch/${ids.join(',')}?query=${encodeURIComponent(id)}&realm=poe2`, {}, aviso);
    return (j.result || []).filter((x) => x?.item && x.listing?.price).map((x) => {
      const { amount, currency } = x.listing.price, um = divDaMoeda[currency];
      return { item: x.item, div: typeof um === 'number' ? amount * um : null, preco: `${amount} ${currency}`, vendedor: x.listing.account?.name || '' };
    });
  }
  const linkDaBusca = async (busca) => `${PAGINA}/${encodeURIComponent(await liga())}?q=${encodeURIComponent(JSON.stringify(busca))}`;

  const ajustesCom = (p, fator, ampla = false) => p.filtros.map((f) => ({ ligado: !f.desligado && !(f.solto && ampla), min: f.valor == null ? null : f.tipo === 'nivel' ? f.valor : soInteiro(f)(f.valor < 0 ? f.valor / fator : f.valor * fator) }));

  async function buscarNoTrade(item, ficha, aviso) {
    await moedas().catch(() => {}); // para converter os preços dos anúncios
    const p = await preparar(item, ficha), b = config().busca, tem = (r) => (r.div == null ? 0 : r.total);
    // o que não cabe no limite do site fica fora de todas as buscas deste item, para elas se compararem
    for (const [i, a] of cortar(p, ajustesCom(p, b.fator, p.filtros.some((f) => f.solto)), {}).entries()) if (a.cortado) Object.assign(p.filtros[i], { desligado: true, cortado: true });
    const mesma = await executar(p, ajustesCom(p, b.fator), {}, aviso);
    if (tem(mesma) >= POUCOS) return mesma;
    // poucos na mesma base: itens iguais ou melhores de outra base do mesmo tipo também dizem quanto este vale
    const mapa = p.filtros.some((f) => f.tipo === 'mapa'); // Waystone não tem outra base: afrouxa os números
    const ampla = p.filtros.some((f) => f.solto) ? await executar(p, ajustesCom(p, mapa ? b.fatorFolgado : b.fator, true), {}, aviso) : null;
    const melhor = ampla && tem(ampla) >= tem(mesma) ? ampla : mesma;
    if (tem(melhor) >= QUASE_NENHUM) return melhor; // três com tudo dizem mais do que cem sem um dos mods
    // um, dois ou nenhum: tira um mod por vez, do que menos pesa no preço para o que mais pesa, como quem procura à mão
    const fila = p.filtros.filter((f) => f.tipo === 'mod' && !f.desligado).sort((x, y) => x.peso - y.peso), fica = p.filtros.some((f) => f.tipo === 'equip' || f.tipo === 'mapa') ? 0 : 1;
    let solta = null;
    for (let sem = fila.length > 4 && !tem(melhor) ? 2 : 1, n = 0; n < 3 && fila.length - sem >= fica; sem++, n++) {
      const fora = fila.slice(0, sem), aj = ajustesCom(p, b.fatorFolgado, true).map((a, i) => (fora.includes(p.filtros[i]) ? { ...a, ligado: false } : a));
      const r = { ...(await executar(p, aj, {}, aviso)), folgada: true, iguais: { de: fila.length, faltando: sem }, tirouForte: fora.some((f) => f.peso >= 2) };
      if (tem(r) > tem(solta || { div: null })) solta = r;
      if (tem(r) >= POUCOS) break;
    }
    if (!solta && !tem(melhor)) return semCerteza({ ...(await executar(p, ajustesCom(p, mapa ? b.fatorFolgado * 0.8 : b.fatorFolgado, true), { comVendaPessoal: true }, aviso)), folgada: true });
    if (!solta || tem(solta) <= tem(melhor)) return semCerteza(melhor);
    if (tem(solta) < QUASE_NENHUM) return semCerteza(solta);
    // os com tudo o que o seu tem: poucos demais para dar o preço, mas mostram até onde pedem
    const comTudo = tem(melhor) ? { total: melhor.total, pede: melhor.faixa || melhor.preco } : null;
    return { ...solta, comTudo, divPedido: tem(melhor) ? melhor.div : null, aoMenos: solta.tirouForte };
  }
  // Um ou dois anúncios não dizem quanto o item vale: o que eles pedem é só um pedido.
  function semCerteza(r) {
    if (r.div == null || r.total >= QUASE_NENHUM) return r;
    return { ...r, fraca: true, pedido: r.preco, divPedido: r.div, div: null, preco: null };
  }
  async function refazer(ref, ajustes, aviso) {
    const p = buscas.get(ref);
    if (!p) throw new Error('this search expired, press Ctrl+C on the item again');
    const limpos = p.filtros.map((_, i) => ({ ligado: !!ajustes[i]?.ligado, min: Number.isFinite(ajustes[i]?.min) ? ajustes[i].min : null }));
    const r = await executar(p, limpos, {}, aviso);
    return semCerteza(r.total ? r : await executar(p, limpos, { comVendaPessoal: true }, aviso));
  }

  // ---------- o preço de um item copiado ----------
  async function precificar(item, { ficha, aviso } = {}) {
    if (!['Rare', 'Magic', 'Unique'].includes(item.raridade)) {
      const { tabela } = await moedas();
      const e = (item.nivelGema && tabela.get(chaveNome(`${item.nome} (Level ${item.nivelGema})`))) || tabela.get(chaveNome(item.nome));
      if (e) return { fonte: 'poe.ninja', div: e.div * item.pilha, preco: texto(e.div * item.pilha), cada: item.pilha > 1 ? texto(e.div) : null, variacao: e.variacao };
    }
    if (item.raridade === 'Unique') {
      const lista = await unicos();
      if (!item.identificado || item.nome === item.base) {
        const possiveis = lista.filter((u) => chaveNome(u.base) === chaveNome(item.base) && !u.corrompido).sort((a, b) => b.div - a.div).slice(0, 5);
        return { fonte: 'poe.ninja', div: null, preco: null, possiveis: possiveis.map((u) => ({ nome: u.nome, preco: texto(u.div) })) };
      }
      const iguais = lista.filter((u) => chaveNome(u.nome) === chaveNome(item.nome)).sort((a, b) => (b.corrompido === item.corrompido) - (a.corrompido === item.corrompido) || b.anuncios - a.anuncios);
      if (iguais[0]) return { fonte: 'poe.ninja', div: iguais[0].div, preco: texto(iguais[0].div), variacao: iguais[0].variacao, nota: 'typical price, ignores the rolls' };
    }
    return buscarNoTrade(item, ficha, aviso);
  }
  async function precoDoNome(nome) { return (await moedas()).tabela.get(chaveNome(nome)) || null; }
  async function tipicoDoUnico(nome) { const u = (await unicos().catch(() => [])).filter((x) => chaveNome(x.nome) === chaveNome(nome)).sort((a, b) => a.corrompido - b.corrompido || b.anuncios - a.anuncios)[0]; return u ? { preco: texto(u.div), base: u.base } : null; }
  async function nomesConhecidos() { return [...(await moedas()).tabela.values()].map((e) => e.nome); }
  async function tabelaDe(tipo) { return ((await moedas()).categorias[tipo] || []).slice(0, 40).map((e) => ({ nome: e.nome, preco: texto(e.div), variacao: e.variacao })); }

  return {
    precificar, refazer, procurar, lerItens, linkDaBusca, buscaCheia, buscasRestantes: () => limites.busca.sobra(), ligas, liga, texto, moedas, precoDoNome, tipicoDoUnico, nomesConhecidos, tabelaDe, icones: () => doDisco('static'), esquecer: () => memoria.clear(),
    exaltados: (valor, moeda = 'divine') => (moeda === 'exalted' ? valor : (valor / (moeda === 'divine' ? 1 : taxas[moeda] || Infinity)) * (taxas.exalted || 0)), CATEGORIAS: MOEDAS, _testes: { preparar, montarBusca, ajustesCom },
  };
}
module.exports = { criar, estimar, chaveNome, chaveMod, lerMod };
