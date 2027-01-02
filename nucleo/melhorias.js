// Procura no trade itens melhores do que um que você já usa.
//   1. o Path of Building diz quanto cada mod vale para a sua build naquele lugar (motor.lua, "pesos");
//   2. isso vira até três buscas no trade, para achar a mais exigente que ainda traz itens, com as suas regras de nível e preço;
//   3. o Path of Building veste cada item achado e a lista sai na ordem do ganho de verdade.
// O site limita as buscas, não o cálculo: por isso uma busca traz dezenas de itens, e "Check more" só lê os próximos.
'use strict';
const { escolher } = require('./conjunto.js');
const totais = require('./totais.js');
const rapida = require('./rapida.js');
const { custo, COM_LOGIN } = require('./custo.js');

const LOTE = 10;            // itens por leitura (máximo do site)
const LOTES_POR_VEZ = 2;    // leituras a cada clique
const MODS_NA_BUSCA = 8;    // mods que entram na busca comum
// da busca mais solta à mais exigente: [quantos desses mods o item precisa ter, valor mínimo de cada um]
// (0.2 = 20% do caminho entre o menor e o maior sorteio)
const EXIGENCIAS = [[1, 0.2], [2, 0.2], [3, 0.2], [3, 0.4], [4, 0.4], [4, 0.6], [5, 0.6]];
// com prioridades marcadas são elas que apertam a busca; os outros mods úteis entram a mais, se ainda sobrar item
const EXIGENCIAS_COM_PRIORIDADE = [[0, 0.2], [1, 0.2], [2, 0.2], [2, 0.4], [3, 0.4], [4, 0.4]];
const LER_DE_CADA = 30;     // na busca rápida: itens lidos de cada busca; o resto fica para "Look further"
const EM_TODOS = { lideres: 2, ler: 20 }; // procurando em todos os lugares de uma vez, menos de cada um, para caber no limite do site
const POUCOS = 20, BASTANTE = 100; // entre os dois, a busca já está boa
const GUARDAR = 10 * 60000; // repetir a mesma busca em 10 minutos não gasta o limite do site

// estes já contam no DPS da arma, que tem filtro próprio
const DPS_DA_ARMA = /^(#% increased Physical Damage|Adds # to # (Physical|Fire|Cold|Lightning) Damage|#% increased Attack Speed)( \(Local\))?$/i;

const nota = (m, objetivo) => (objetivo === 'dano' ? m.dps : objetivo === 'vida' ? m.ehp : m.dps + m.ehp);
const limpar = (s) => String(s || '').replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1');

// regras: { objetivo: 'dano'|'vida'|'ambos', nivel, exaltados (preço máximo), ordem: 'caro'|'barato', prioridade: { exigir, mods: [{ id, min }] } }
function filtrosDasRegras(categoria, regras) {
  const f = { type_filters: { filters: { category: { option: categoria }, rarity: { option: 'nonunique' } } } };
  if (regras.exaltados > 0) f.trade_filters = { filters: { price: { max: Math.max(1, Math.round(regras.exaltados)) } } }; // sem moeda = equivalente em exalted
  if (regras.nivel > 0) f.req_filters = { filters: { lvl: { max: regras.nivel } } };
  return f;
}
// as prioridades que podem mesmo sair neste lugar, com o texto que o site usa
const prioridadesDe = (pesos, regras) => (regras.prioridade?.mods || []).map((p) => ({ ...p, texto: pesos.mods.find((m) => m.id === p.id)?.texto })).filter((p) => p.texto);
function grupoDePrioridade(prioridades, regras) {
  if (!prioridades.length) return [];
  const filters = prioridades.map((p) => ({ id: p.id, disabled: false, value: Number.isFinite(p.min) ? { min: p.min } : {} })), exigir = regras.prioridade.exigir;
  return [exigir > 0 && exigir < filters.length ? { type: 'count', value: { min: exigir }, filters } : { type: 'and', filters }];
}
function montarBusca(pesos, regras, [quantos, parte] = EXIGENCIAS[2]) {
  const filters = filtrosDasRegras(pesos.categoria, regras), minimos = totais.pedidos(pesos, regras), somas = totais.naBusca(filters, minimos), primeiro = totais.ordenarPor(minimos, regras);
  const prioridades = prioridadesDe(pesos, regras), marcadas = new Set(prioridades.map((p) => p.id));
  let mods = pesos.mods.filter((m) => nota(m, regras.objetivo) > 0 && !marcadas.has(m.id));
  const dps = Math.floor((pesos.ficha?.pdps || 0) + (pesos.ficha?.edps || 0));
  const porDps = pesos.categoria.startsWith('weapon.') && dps >= 10 && regras.objetivo !== 'vida' && mods.some((m) => DPS_DA_ARMA.test(m.texto));
  if (porDps) {
    if (!minimos.some((m) => totais.DPS.includes(m.chave))) filters.equipment_filters = { filters: { dps: { min: dps } } }; // o que você pediu vale mais que o DPS da arma de agora
    mods = mods.filter((m) => !DPS_DA_ARMA.test(m.texto));
    quantos -= 1;
  }
  mods = mods.sort((a, b) => nota(b, regras.objetivo) - nota(a, regras.objetivo)).slice(0, Math.max(3, MODS_NA_BUSCA - prioridades.length));
  if (!mods.length && !porDps && !prioridades.length && !minimos.length) return null;
  const min = (m) => rapida.minimoEm(m, parte);
  const outros = mods.length && quantos > 0
    ? { type: 'count', value: { min: Math.min(quantos, mods.length) }, filters: mods.map((m) => ({ id: m.id, disabled: false, value: { min: min(m) } })) }
    : null, stats = [...grupoDePrioridade(prioridades, regras), ...somas, outros].filter(Boolean);
  if (!stats.length) stats.push({ type: 'and', filters: [] });
  return { query: { status: { option: 'securable' }, stats, filters }, sort: primeiro ? totais.ordem(primeiro) : { price: regras.ordem === 'barato' ? 'asc' : 'desc' } };
}
// Busca com soma de pesos: a mais certeira, mas o site só aceita de quem está logado. Por isso ela abre no seu navegador.
function montarBuscaComPesos(pesos, regras, quantos = 25) {
  const mods = pesos.mods.filter((m) => nota(m, regras.objetivo) > 0).sort((a, b) => nota(b, regras.objetivo) - nota(a, regras.objetivo)).slice(0, quantos);
  if (!mods.length) return null;
  const doItem = filtrosDasRegras(pesos.categoria, regras); const somas = totais.naBusca(doItem, totais.pedidos(pesos, regras));
  const filters = mods.map((m) => ({ id: m.id, value: { weight: Math.round((nota(m, regras.objetivo) / Math.abs(m.valor || 1)) * 1000) / 1000 } }));
  return { query: { status: { option: 'securable' }, stats: [{ type: 'weight', filters, value: { min: 1 } }, ...grupoDePrioridade(prioridadesDe(pesos, regras), regras), ...somas], filters: doItem }, sort: { 'statgroup.0': 'desc' } };
}

// O preço exato, na moeda do anúncio. O nome do vendedor acharia melhor, mas o site só aceita esse filtro de quem está logado.
function precoExato(preco) { const [v, moeda] = String(preco || '').split(' '); return +v > 0 && moeda ? { price: { min: +v, max: +v, option: moeda } } : {}; }
// Busca que só acha aquele anúncio e os iguais a ele: mesmo preço, mesma base e mesmo nível de item, à venda com compra imediata.
function buscaDoAnuncio({ preco, base, ilvl }) {
  const filters = { trade_filters: { filters: precoExato(preco) } };
  if (ilvl) filters.misc_filters = { filters: { ilvl: { min: ilvl, max: ilvl } } };
  return { query: { status: { option: 'securable' }, type: base, stats: [{ type: 'and', filters: [] }], filters }, sort: { price: 'asc' } };
}

// O site novo põe todos os mods em explicitMods, com marcas; o antigo separava em listas de texto.
function modsDoItem(i) {
  const e = i.explicitMods || [];
  return e.some((m) => typeof m === 'object') ? e : [...(i.fracturedMods || []), ...e, ...(i.desecratedMods || []), ...(i.craftedMods || [])];
}
// o que o anúncio tem, para preencher os filtros do site. O número é o do site, que conta 20% de qualidade; sem ele, o escrito no item
const TIPOS_DE_MOD = ['fractured', 'desecrated', 'crafted'];
function filtrosDoItem(i) {
  const escrito = (nome) => parseFloat(String((i.properties || []).find((p) => limpar(p.name) === nome)?.values?.[0]?.[0] ?? '').replace(/,/g, '')) || 0, x = i.extended || {};
  const soltos = (i.explicitMods || []).some((m) => typeof m === 'object') ? i.explicitMods.map((m) => ({ texto: limpar(m.description ?? m), tipo: TIPOS_DE_MOD.find((t) => m.flags?.[t]) || 'explicit', id: /^stat\.(\w+\.stat_[\w|]+)$/.exec(m.hash || '')?.[1] }))
    : [['fracturedMods', 'fractured'], ['explicitMods', 'explicit'], ['desecratedMods', 'desecrated'], ['craftedMods', 'crafted']].flatMap(([k, tipo]) => (i[k] || []).map((m) => ({ texto: limpar(m), tipo })));
  return { mods: soltos.flatMap((m) => m.texto.split('\n').map((texto) => ({ ...m, texto }))), corrompido: !!i.corrupted, raridade: i.rarity || 'Rare', ficha: { ar: x.ar || escrito('Armour'), ev: x.ev || escrito('Evasion Rating'), es: x.es || escrito('Energy Shield'), pdps: x.pdps || 0, edps: x.edps || 0 } };
}
// item do site de trade -> texto que o Path of Building entende
function textoDoItem(i) {
  const props = Object.fromEntries((i.properties || []).map((p) => [limpar(p.name), p.values?.[0]?.[0]]));
  const mod = (m) => (typeof m === 'string' ? limpar(m) : `${Object.entries(m.flags || {}).filter(([k, v]) => v && /^\w+$/.test(k)).map(([k]) => `{${k}}`).join('')}${limpar(m.description)}`);
  const l = [`Rarity: ${String(i.rarity || 'Rare').toUpperCase()}`];
  if (i.name) l.push(i.name);
  l.push(i.typeLine || i.baseType);
  for (const [nome, escrito] of [['Charm Slots', 'Charm Slots'], ['Spirit', 'Spirit'], ['Armour', 'Armour'], ['Evasion Rating', 'Evasion'], ['Energy Shield', 'Energy Shield']]) if (props[nome]) l.push(`${escrito}: ${props[nome]}`);
  if (i.ilvl) l.push(`Item Level: ${i.ilvl}`);
  if (props.Quality) l.push(`Quality: ${String(props.Quality).replace(/[+%]/g, '')}`);
  if (i.sockets?.length) l.push(`Sockets: ${i.sockets.map(() => 'S').join(' ')}`);
  const nivel = (i.requirements || []).find((r) => limpar(r.name) === 'Level');
  if (nivel) l.push(`LevelReq: ${nivel.values[0][0]}`);
  for (const nome of ['Radius', 'Limited to']) if (props[nome]) l.push(`${nome}: ${props[nome]}`);
  const topo = [...(i.enchantMods || []).map((m) => `{enchant}${mod(m)}`), ...(i.runeMods || []).map((m) => `{enchant}{rune}${mod(m)}`), ...(i.implicitMods || []).map(mod)];
  l.push(`Implicits: ${topo.length}`, ...topo);
  l.push(...modsDoItem(i).map(mod));
  if (i.mirrored) l.push('Mirrored');
  if (i.corrupted) l.push('Corrupted');
  return l.join('\n').replace(/\n+/g, '\n');
}

// "# to Level of all Skills" é o mesmo mod que "+3 to Level of all Skills"?
const semNumero = (s) => s.replace(/ \((Local|Jewel)\)$/, '').replace(/[+-]?(#|\d+(\.\d+)?)/g, '#').toLowerCase();
const GANHO_QUE_VALE = 2; // em %: compras menores que isso não entram em "melhor gasto"
const mesmoMod = (texto, linha) => linha.split('\n').some((l) => semNumero(l) === semNumero(texto));

function resumoDoItem(a, prioridades = [], onde = null) { // onde: { categoria, nivel, exaltados } da busca que achou o item
  const mods = modsDoItem(a.item).map((m) => limpar(m.description ?? m));
  return { id: a.item.id, base: a.item.baseType || a.item.typeLine, ilvl: a.item.ilvl, nome: limpar([a.item.name, a.item.typeLine].filter(Boolean).join(', ')), preco: a.preco, div: a.div, vendedor: a.vendedor, mods, filtros: { ...filtrosDoItem(a.item), ...onde }, prioridades: mods.filter((m) => prioridades.some((p) => mesmoMod(p.texto, m))) };
}

function criar({ mercado, calculo, destaque, log = () => {} }) {
  const guardadas = new Map(); // regras -> busca feita
  let atual = null, construida = null; // a última busca de um lugar e os itens escolhidos na última busca da build

  // procura a mais exigente que ainda traz itens: começa no meio e aperta ou solta conforme a quantidade
  async function acharBusca(pesos, r, aviso, vezes = 9) {
    const degraus = [...new Map((totais.ordenarPor(totais.pedidos(pesos, r), r) ? [[0, 0.2]] : prioridadesDe(pesos, r).length || totais.pedidos(pesos, r).length ? EXIGENCIAS_COM_PRIORIDADE : EXIGENCIAS).map((e) => { const b = montarBusca(pesos, r, e); return [JSON.stringify(b), b]; })).values()];
    let achado = null;
    for (let baixo = 0, alto = degraus.length - 1; baixo <= alto && vezes > 0; vezes--) {
      const meio = (baixo + alto) >> 1, a = await mercado.procurar(degraus[meio], aviso);
      if (!achado || (a.total >= POUCOS ? achado.total < POUCOS || a.total < achado.total : a.total > achado.total)) achado = a;
      if (a.total >= POUCOS && a.total <= BASTANTE) break;
      if (a.total > BASTANTE) baixo = meio + 1; else alto = meio - 1;
    }
    return achado;
  }

  async function comecar(lugar, regras, aviso) {
    const pesos = await calculo.pesos(lugar);
    await mercado.moedas().catch(() => {});
    const exaltados = regras.preco > 0 ? mercado.exaltados(regras.preco, regras.moeda) : 0;
    if (regras.preco > 0 && !exaltados) throw new Error('could not read the currency prices, so the price limit would not work. Try again soon.');
    const r = { ...regras, nivel: regras.nivel || pesos.nivel, exaltados };
    if (!montarBusca(pesos, r)) throw new Error('Path of Building found no mod that helps in this slot. Check the skill chosen in your build.');
    const chave = JSON.stringify([lugar, r, pesos.mods]);
    const pronta = guardadas.get(chave);
    if (pronta && Date.now() - pronta.em < GUARDAR) { atual = pronta; return pronta; }
    const prioridades = prioridadesDe(pesos, r), achado = await acharBusca(pesos, r, aviso);
    // esta vai inteira no endereço, e o Windows corta endereços com mais de uns 2 mil caracteres
    let linkPesos = null;
    for (let n = 25; n >= 5; n -= 2) { const p = montarBuscaComPesos(pesos, r, n); linkPesos = p && await mercado.linkDaBusca(p); if (!linkPesos || (linkPesos.length < 2000 && custo(p) <= COM_LOGIN)) break; }
    atual = { em: Date.now(), lugar, regras: r, onde: { categoria: pesos.categoria, nivel: r.nivel, exaltados }, ...achado, lidos: 0, itens: [], sairam: 0, prioridades, minimos: totais.pedidos(pesos, r), primeiro: totais.ordenarPor(totais.pedidos(pesos, r), r), ignoradas: (r.prioridade?.mods || []).filter((p) => !prioridades.some((x) => x.id === p.id)).map((p) => p.texto), mods: pesos.mods.filter((m) => nota(m, r.objetivo) > 0).sort((a, b) => nota(b, r.objetivo) - nota(a, r.objetivo)).slice(0, 5).map((m) => ({ texto: m.texto, valor: m.valor, ganho: nota(m, r.objetivo) })), linkPesos };
    guardadas.set(chave, atual);
    if (guardadas.size > 20) guardadas.delete(guardadas.keys().next().value);
    return atual;
  }

  async function lerMais(b, aviso) {
    for (let n = 0; n < LOTES_POR_VEZ && b.lidos < b.ids.length; n++) {
      const ids = b.ids.slice(b.lidos, b.lidos + LOTE), anuncios = await mercado.lerItens(ids, b.id, aviso);
      b.lidos += ids.length;
      for (const a of anuncios) {
        try {
          // o que vale é o item como está à venda; com as suas runas e unção é outra conta, mostrada à parte
          const texto = textoDoItem(a.item), { lugares: [l], ficha } = await calculo.comparar(texto, { lugar: b.lugar });
          if (!l || l.erro) { b.sairam++; continue; }
          const ganhos = (x) => { const { dps, ehp } = destaque(x); return { dps: dps?.pct || 0, ehp: ehp?.pct || 0 }; };
          const { dps: d, ehp: e } = ganhos(l), c = (await calculo.comparar(texto, { lugar: b.lugar, levarRunas: true })).lugares[0];
          let comRunas = c && !c.erro ? { ...ganhos(c), encaixes: c.encaixesNovos } : null;
          if (comRunas && Math.abs(comRunas.dps - d) < 0.5 && Math.abs(comRunas.ehp - e) < 0.5) comRunas = null;
          b.itens.push({ ...resumoDoItem(a, b.prioridades, b.onde), totais: totais.doItem(a.item, b.minimos, ficha), dps: d, ehp: e, ganho: nota({ dps: d, ehp: e }, b.regras.objetivo), comRunas, faltam: l.faltam });
        } catch (erro) { b.sairam++; log(`melhorias: ${erro.message}`); }
      }
    }
    return ver(b);
  }

  // ---------- busca rápida ----------
  const ganhoDe = (l) => { const { dps, ehp } = destaque(l); return { dps: dps?.pct || 0, ehp: ehp?.pct || 0 }; };
  const modsBons = (pesos, objetivo) => pesos.mods.map((m) => ({ ...m, nota: nota(m, objetivo) })).filter((m) => m.nota > 0.3 && m.min > 0).sort((a, b) => b.nota - a.nota);
  // a busca de um líder com itens suficientes: pede 3 mods bons a mais e, se vier demais ou de menos, tenta uma vez de novo
  async function acharDoLider(filtros, mods, lider, aviso) {
    const a = await mercado.procurar(rapida.buscaDoLider(filtros, mods, lider, 3), aviso);
    if (mods.length < 3 || (a.total >= 10 && a.total <= 500)) return a;
    const b = await mercado.procurar(rapida.buscaDoLider(filtros, mods, lider, a.total > 500 ? 4 : a.total ? 2 : 1), aviso);
    return b.total >= 10 || b.total > a.total ? b : a;
  }
  // prontos: anúncios que outro lugar igual (o outro anel) já leu; esperar: o que fazer quando o limite do site acaba
  async function lerFontes(b, andou, aviso, { prontos = null, ler = LER_DE_CADA, esperar = (f) => f() } = {}) {
    const novos = new Map(prontos || []);
    let calma = null;
    if (prontos) b.lidos = novos.size;
    else for (const f of b.fontes) {
      const ate = Math.min(f.ids.length, f.lidos + ler);
      try {
        while (f.lidos < ate) {
          const ids = f.ids.slice(f.lidos, Math.min(ate, f.lidos + LOTE)), faltam = ids.filter((id) => !b.vistos.has(id));
          if (faltam.length) for (const a of await esperar(() => mercado.lerItens(faltam, f.id, aviso))) novos.set(a.item.id, a);
          for (const id of ids) b.vistos.add(id);
          f.lidos += ids.length; b.lidos += faltam.length;
          andou({ lidos: b.lidos });
        }
      } catch (e) { if (e.parou || !e.calma || !(novos.size || b.itens.length)) throw e; calma = e.message; break; } // o site pediu pausa: vale o que já foi lido
    }
    b.anuncios = novos;
    for (const a of novos.values()) {
      try {
        const texto = textoDoItem(a.item), { lugares: [l], ficha } = await calculo.comparar(texto, { lugar: b.lugar });
        if (!l || l.erro) { b.sairam++; continue; }
        const v = ganhoDe(l), t = rapida.TOTAIS[b.objetivo], muda = t && rapida.quantoMuda(b.objetivo, l.mudancas);
        b.itens.push({ ...resumoDoItem(a, [], b.onde), texto, ...v, muda, ganho: muda ? muda.dif : nota(v, b.objetivo), totais: t ? totais.doItem(a.item, [{ chave: t.total }], ficha) : [], perdas: rapida.perdas(l.mudancas), faltam: l.faltam, corrompido: !!a.item.corrupted });
      } catch (e) { b.sairam++; log(`rapida: ${e.message}`); }
    }
    b.itens.sort((x, y) => y.ganho - x.ganho || y.dps + y.ehp - x.dps - x.ehp);
    for (const i of b.itens.filter((x) => x.ganho > 0.05).slice(0, 6)) { // com as suas runas é outra conta: só para os que aparecem
      if (i.comRunas !== undefined) continue;
      const c = (await calculo.comparar(i.texto, { lugar: b.lugar, levarRunas: true })).lugares[0], g = c && !c.erro ? ganhoDe(c) : null;
      i.comRunas = g && (Math.abs(g.dps - i.dps) >= 0.5 || Math.abs(g.ehp - i.ehp) >= 0.5) ? { ...g, encaixes: c.encaixesNovos } : null;
    }
    return verRapida(b, calma);
  }
  function verRapida(b, calma = null) {
    const bons = b.itens.filter((i) => i.ganho > 0.05);
    return { lugar: b.lugar, objetivo: b.objetivo, nivel: b.nivel, total: b.fontes.reduce((s, f) => s + f.total, 0), lidos: b.lidos, sairam: b.sairam, melhores: bons.length, itens: bons.slice(0, 6).map(({ texto, ...i }) => i), faltaLer: b.fontes.some((f) => f.lidos < f.ids.length), link: b.fontes[0]?.link || null, calma, restam: mercado.buscasRestantes() };
  }
  // pedido: { objetivo, preco (0 = sem limite), moeda }; o nível é o do personagem
  // rodada: quando faz parte da procura em todos os lugares: { esperar, porCategoria }
  async function procurarRapida(lugar, { objetivo, preco, moeda }, { andou = () => {}, aviso, rodada = null } = {}) {
    const { lugares, nivel } = await calculo.equipados(), usado = lugares.find((l) => l.lugar === lugar); // também relê a build, se ela mudou
    if (!usado) throw new Error('nothing equipped in this slot');
    await mercado.moedas().catch(() => {});
    const exaltados = preco > 0 ? mercado.exaltados(preco, moeda) : 0;
    if (preco > 0 && !exaltados) throw new Error('could not read the currency prices, so the price limit would not work. Try again soon.');
    const chaveDe = (tipo) => JSON.stringify([tipo, lugar, objetivo, exaltados, nivel]), chave = chaveDe(rodada ? 'todos' : 'rapida');
    const pronta = guardadas.get(chaveDe('rapida')) || (rodada && guardadas.get(chave)); // a busca de um lugar só leu mais: serve para as duas
    if (pronta && Date.now() - pronta.em < GUARDAR) { if (rodada) return pronta; atual = pronta; return verRapida(pronta); }
    const esperar = rodada?.esperar || ((f) => f()), igual = rodada?.porCategoria.get(usado.categoria); // os dois anéis fazem a mesma busca
    const filtros = () => filtrosDasRegras(usado.categoria, { exaltados, nivel }), fontes = [], b = { em: Date.now(), rapida: true, onde: { categoria: usado.categoria, nivel, exaltados }, lugar, objetivo, nivel, fontes, vistos: new Set(), itens: [], lidos: 0, sairam: 0 };
    const achar = async (f) => { try { fontes.push({ ...await esperar(f), lidos: 0 }); } catch (e) { if (e.parou || !e.calma || !fontes.length) throw e; } }; // sem espaço no limite do site, segue com as buscas já feitas
    andou({ lidos: 0 });
    if (igual) fontes.push(...igual.fontes.map((f) => ({ ...f })));
    else if (rapida.TOTAIS[objetivo]) await achar(() => mercado.procurar(rapida.buscaDoTotal(filtros(), rapida.TOTAIS[objetivo].total), aviso));
    else {
      const pesos = await calculo.pesos(lugar), arma = /^weapon\./.test(usado.categoria) && objetivo !== 'vida' && pesos.mods.some((m) => DPS_DA_ARMA.test(m.texto) && m.dps > 0) && (pesos.ficha?.pdps || 0) + (pesos.ficha?.edps || 0) >= 10;
      const mods = modsBons(pesos, objetivo).filter((m) => !arma || !DPS_DA_ARMA.test(m.texto)), defesa = objetivo !== 'dano' && rapida.comDefesa(usado.categoria) && ['es', 'ar', 'ev'].sort((x, y) => (usado.ficha?.[y] || 0) - (usado.ficha?.[x] || 0))[0];
      if (!mods.length && !arma && !defesa) throw Object.assign(new Error('Path of Building found no mod that helps in this slot. Check the skill chosen in your build.'), { nada: true });
      if (arma) await achar(() => mercado.procurar(rapida.buscaDoTotal(filtros(), 'dps'), aviso));
      if (defesa) await achar(() => mercado.procurar(rapida.buscaDoTotal(filtros(), defesa), aviso));
      if (mods.length) for (const lider of rapida.lideres(mods).slice(0, (rodada ? EM_TODOS.lideres : 3) - (arma || defesa ? 1 : 0))) await achar(() => acharDoLider(filtros(), mods, lider, aviso));
    }
    const r = await lerFontes(b, andou, aviso, rodada ? { prontos: igual?.anuncios, ler: EM_TODOS.ler, esperar } : {});
    if (!rodada) atual = b; else rodada.porCategoria.set(usado.categoria, b);
    guardadas.set(chave, b);
    if (guardadas.size > 40) guardadas.delete(guardadas.keys().next().value);
    return rodada ? b : r;
  }

  // espera o limite do site em vez de desistir: as buscas em muitos lugares são compridas mesmo
  const paciente = (aviso, parou) => async (f) => {
    for (let recusado = false; ;) {
      if (parou()) throw Object.assign(new Error('Stopped.'), { parou: true });
      try { return await f(); } catch (e) {
        if (e.calma && !e.ms && !recusado) { recusado = true; continue; } // o site recusou uma vez: o limite já sabe quanto falta, e a volta seguinte espera
        if (!(e.ms > 0) || e.ms > 330000) throw e;
        for (let s = Math.ceil(e.ms / 1000); s > 0 && !parou(); s--) { aviso(s); await new Promise((ok) => setTimeout(ok, 1000)); }
      }
    }
  };
  // ---------- todos os lugares: qual compra, sozinha, ajuda mais ----------
  // Uma linha por lugar: { lugar, atual, maior (o que mais rende), valor (o que rende mais por moeda), motivo ou erro }.
  // Os filtros da busca avançada não entram: aqui só valem o objetivo e o preço que estão na tela.
  async function procurarTodos(pedido, { andou = () => {}, aviso = () => {}, parou = () => false } = {}) {
    const { lugares } = await calculo.equipados(), rodada = { esperar: paciente(aviso, parou), porCategoria: new Map() }, linhas = lugares.map((l) => ({ lugar: l.lugar, atual: l.nome, categoria: l.categoria })), usados = new Set();
    construida = [];
    let fim = null;
    for (const [feitos, linha] of linhas.entries()) {
      if (fim) { linha.motivo = fim; continue; }
      const passo = { feitos, de: linhas.length, lugar: linha.lugar };
      andou({ ...passo, linhas });
      try {
        const b = await procurarRapida(linha.lugar, pedido, { andou: ({ lidos }) => andou({ ...passo, linhas, lidos }), aviso, rodada });
        // o mesmo anel não serve para os dois dedos
        const bons = b.itens.filter((i) => i.ganho >= 0.5 && !usados.has(i.id)), maior = bons[0] || null, valor = bons.filter((i) => i.div > 0 && i.ganho >= Math.min(GANHO_QUE_VALE, maior.ganho)).sort((x, y) => y.ganho / y.div - x.ganho / x.div)[0] || maior;
        const mostrar = (i) => { if (!i) return null; const { texto, ...resto } = i; usados.add(i.id); construida.push(i); return resto; };
        Object.assign(linha, { lidos: b.lidos, link: b.fontes[0]?.link || null, maior: mostrar(maior), valor: valor === maior ? null : mostrar(valor) });
        if (!maior) linha.motivo = b.lidos ? 'pior' : 'vazio';
      } catch (e) {
        if (e.nada) linha.motivo = 'nada';
        else if (e.parou) fim = linha.motivo = 'parou';
        else { log(`todos ${linha.lugar}: ${e.message}`); if (e.calma) fim = linha.motivo = 'pausa'; else linha.erro = e.message; }
      }
    }
    return { objetivo: pedido.objetivo, linhas, restam: mercado.buscasRestantes() };
  }
  // a busca volta com o endereço que o site aceita; custa uma busca, e só na primeira vez que você abre o item
  async function linkDoItem(id, aviso) {
    const i = atual?.itens.find((x) => x.id === id) || construida?.find((x) => x.id === id);
    if (!i) throw new Error('Search first.');
    if (!i.link) {
      // com os filtros preenchidos, para você mudar no site. O item tem de estar entre os primeiros; se não estiver, o preço vira o exato dele
      let a = null; const cheia = await mercado.buscaCheia(i).catch(() => null);
      if (cheia) {
        a = await mercado.procurar(cheia, aviso);
        if (!a.ids.slice(0, LOTE).includes(id)) { cheia.query.filters.trade_filters = { filters: { ...cheia.query.filters.trade_filters?.filters, ...precoExato(i.preco) } }; a = a.total ? await mercado.procurar(cheia, aviso) : null; }
      }
      if (!a?.ids.includes(id)) a = await mercado.procurar(buscaDoAnuncio(i), aviso); // um mod que o site escreve de outro jeito
      if (!a.ids.includes(id)) throw new Error('This item is no longer for sale at that price. Try the next one.');
      i.link = a.link;
    }
    return i.link;
  }

  // ---------- a build inteira ----------
  // pedido: { lugares: [{ lugar, limite (na moeda; 0 = sem), prioridade }], total (na moeda; 0 = sem), moeda, objetivo, nivel, semPerderVida }
  // andou({ feitos, de, lugar, fase }) conta como vai; parou() diz se você mandou parar.
  async function procurarBuild(pedido, { andou = () => {}, aviso = () => {}, parou = () => false } = {}) {
    await mercado.moedas().catch(() => {});
    const { moeda, objetivo, semPerderVida } = pedido, emEx = (v) => (v > 0 ? mercado.exaltados(v, moeda) : 0), umDiv = mercado.exaltados(1, 'divine');
    if (!umDiv) throw new Error('could not read the currency prices, so the price limit would not work. Try again soon.');
    const total = emEx(pedido.total), buscas = new Map(), linhas = [], itens = [], candidatos = {}, de = pedido.lugares.length;
    const comCalma = paciente(aviso, parou);
    for (const [feitos, { lugar, limite, prioridade: marcada }] of pedido.lugares.entries()) {
      const prioridade = marcada && { ...marcada, ordenar: '' }; // aqui quem manda é o ganho do conjunto
      andou({ feitos, de, lugar, fase: 'procurando' });
      const linha = { lugar, atual: null, item: null };
      linhas.push(linha);
      try {
        const pesos = await calculo.pesos(lugar), porItem = emEx(limite), teto = Math.min(...[total, porItem].filter((v) => v > 0), Infinity);
        const r = { objetivo, nivel: pedido.nivel || pesos.nivel, exaltados: Number.isFinite(teto) ? teto : 0, ordem: 'caro', prioridade };
        linha.atual = pesos.ficha?.nome || null;
        if (!montarBusca(pesos, r)) { linha.motivo = 'nada'; continue; }
        // os dois anéis fazem a mesma busca: uma só serve para os dois
        const chave = JSON.stringify([pesos.categoria, prioridade?.mods, prioridade?.minimos, prioridade?.exigir, r.exaltados]);
        if (!buscas.has(chave)) {
          const bons = prioridadesDe(pesos, r).length || totais.pedidos(pesos, r).length ? [] : modsBons(pesos, objetivo), peloLider = bons.length > 0 && !pesos.categoria.startsWith('weapon.') || bons.some((m) => /Spell/.test(m.texto));
          const achadas = [await comCalma(() => (peloLider ? acharDoLider(filtrosDasRegras(pesos.categoria, r), bons, bons[0], aviso) : acharBusca(pesos, r, aviso, 2)))];
          // com um valor para tudo, só itens perto do teto não deixam repartir: procura também os que cabem numa parte igual
          if (total && achadas[0].total > BASTANTE && de > 1) { const parte = { ...r, exaltados: Math.min(teto, (total / de) * 1.5) }; achadas.push(await comCalma(() => (peloLider ? acharDoLider(filtrosDasRegras(pesos.categoria, parte), bons, bons[0], aviso) : mercado.procurar(montarBusca(pesos, parte), aviso)))); }
          const anuncios = [];
          for (const a of achadas) {
            const quer = Math.floor((LOTE * LOTES_POR_VEZ) / achadas.length), n = Math.min(quer, a.ids.length); // espalhados, do mais caro ao mais barato
            const ids = Array.from({ length: n }, (_, k) => a.ids[peloLider ? k : Math.floor((k * a.ids.length) / n)]); // pelo líder, os primeiros já são os melhores
            for (let k = 0; k < ids.length; k += LOTE) anuncios.push(...await comCalma(() => mercado.lerItens(ids.slice(k, k + LOTE), a.id, aviso)));
          }
          buscas.set(chave, { link: achadas[0].link, anuncios: [...new Map(anuncios.map((a) => [a.item.id, a])).values()] });
        }
        const { link, anuncios } = buscas.get(chave), prioridades = prioridadesDe(pesos, r);
        linha.link = link; linha.lidos = anuncios.length;
        const meus = anuncios.filter((a) => a.div != null && a.div * umDiv <= (teto === Infinity ? Infinity : teto * 1.02)).map((a) => ({ lugar, texto: textoDoItem(a.item), a }));
        const contas = meus.length ? await calculo.conjuntos(meus.map(({ texto }) => ({ lugar, texto })), meus.map((_, k) => [k])) : [];
        candidatos[lugar] = [];
        contas.forEach((c, k) => {
          if (c.erro) return;
          const { dps, ehp } = destaque(c), v = { dps: dps?.pct || 0, ehp: ehp?.pct || 0 }, { a, texto } = meus[k];
          candidatos[lugar].push({ i: itens.length, id: a.item.id, div: a.div, ganho: nota(v, objetivo) });
          itens.push({ lugar, texto, ...resumoDoItem(a, prioridades, { categoria: pesos.categoria, nivel: r.nivel, exaltados: r.exaltados }), sozinho: v });
        });
        linha.motivo = candidatos[lugar].some((c) => c.ganho > 0.05) ? 'conjunto' : anuncios.length ? 'pior' : 'vazio';
      } catch (e) {
        if (e.parou) break;
        log(`build ${lugar}: ${e.message}`); linha.erro = e.message;
        if (e.calma) break; // o site pediu uma pausa longa: fica com o que já achou
      }
    }
    andou({ feitos: de, de, fase: 'calculando' });
    const daLista = (opcoes) => (listas) => calculo.conjuntos(itens.map(({ lugar, texto }) => ({ lugar, texto })), listas, opcoes);
    const avaliar = async (listas) => (await daLista()(listas)).map((c) => {
      if (c.erro) return { nota: null, faltam: 0 };
      const { dps, ehp } = destaque(c), v = { dps: dps?.pct || 0, ehp: ehp?.pct || 0 };
      return { nota: semPerderVida && v.ehp < -0.5 ? null : nota(v, objetivo), faltam: c.faltam.length };
    });
    const { escolhidos } = await escolher({ candidatos, total: total / umDiv, avaliar });
    const resumo = (c) => { const { dps, ehp } = destaque(c); return { dps: dps?.pct || 0, ehp: ehp?.pct || 0 }; };
    let conta = null, comRunas = null;
    if (escolhidos.length) {
      [conta] = await daLista()([escolhidos]);
      const [c] = await daLista({ levarRunas: true })([escolhidos]);
      if (!c.erro) { comRunas = resumo(c); const s = resumo(conta); if (Math.abs(comRunas.dps - s.dps) < 0.5 && Math.abs(comRunas.ehp - s.ehp) < 0.5) comRunas = null; }
    }
    for (const i of escolhidos) { const { texto, lugar, ...item } = itens[i]; linhas.find((l) => l.lugar === lugar).item = item; }
    construida = linhas.map((l) => l.item).filter(Boolean);
    const div = construida.reduce((s, i) => s + i.div, 0);
    return {
      objetivo, linhas, faltou: de - linhas.length, preco: mercado.texto(div), comRunas, ganho: conta && resumo(conta), faltam: conta?.faltam || [],
      mudancas: conta ? conta.mudancas.filter((m) => /Resist$|^(Life|EnergyShield|Mana|Spirit)$/.test(m.chave)).map(({ chave, nome, antes, depois }) => ({ chave, nome, antes, depois })) : [], restam: mercado.buscasRestantes(),
    };
  }

  function ver(b) {
    const valor = (i) => i.totais.find((t) => t.chave === b.primeiro)?.site || 0; // pelo maior total, aparece tudo o que foi lido, mesmo o que não ajuda a build
    const bons = b.itens.filter((i) => (b.primeiro || i.ganho > 0.05) && !(b.regras.semPerderVida && i.ehp < -0.5)).sort((x, y) => (b.primeiro ? valor(y) - valor(x) : 0) || y.ganho - x.ganho);
    const soComRunas = b.itens.filter((i) => !bons.includes(i) && i.comRunas && nota(i.comRunas, b.regras.objetivo) > 0.05 && !(b.regras.semPerderVida && i.comRunas.ehp < -0.5)).length;
    return { ignoradas: b.ignoradas, marcou: b.prioridades.length + b.minimos.length, soComRunas, lugar: b.lugar, objetivo: b.regras.objetivo, total: b.total, lidos: b.lidos, faltaLer: b.ids.length - b.lidos, sairam: b.sairam, melhores: bons.length, itens: bons.slice(0, b.primeiro ? 20 : 6), primeiro: b.primeiro, mods: b.mods, link: b.link, linkPesos: b.linkPesos, restam: mercado.buscasRestantes() };
  }
  let ocupado = false;
  const umPorVez = (fn) => async (...a) => {
    if (ocupado) throw new Error('A search is already running.');
    ocupado = true;
    try { return await fn(...a); } finally { ocupado = false; }
  };
  return {
    procurar: umPorVez(async (lugar, regras, aviso) => { const b = await comecar(lugar, regras, aviso); return b.lidos ? ver(b) : lerMais(b, aviso); }),
    mais: umPorVez(async (aviso) => { if (!atual || atual.rapida) throw new Error('Search first.'); return lerMais(atual, aviso); }),
    rapida: umPorVez(procurarRapida),
    maisRapida: umPorVez(async ({ andou = () => {}, aviso } = {}) => { if (!atual?.rapida) throw new Error('Search first.'); return lerFontes(atual, andou, aviso); }),
    procurarBuild: umPorVez(procurarBuild),
    procurarTodos: umPorVez(procurarTodos),
    linkDoItem,
    esquecer() { guardadas.clear(); atual = null; construida = null; }, // a build ou a liga mudou
  };
}
module.exports = { mesmoMod, criar, montarBusca, montarBuscaComPesos, buscaDoAnuncio, textoDoItem, limpar };
