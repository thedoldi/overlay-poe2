// Painel do overlay. Tudo que vem de fora (nome de item, texto lido da tela) entra como texto, nunca como HTML.
'use strict';
const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== undefined) e.setAttribute(k, k === 'title' ? T(v) : v); }
  e.append(...filhos.flat(Infinity).filter((f) => f != null && f !== false).map(T)); // textos do programa saem no idioma escolhido (idiomas.js)
  return e;
}
const est = { config: { teclas: {} }, aba: 'inicio', item: null, preco: null, conta: null, tela: null, missoes: [], campanha: null, calculo: {}, tipo: 'Currency', tabela: null, filtros: null, buscando: false };
// as abas de cima de cada área; a primeira é a que abre. As telas de TELAS não têm aba: abrem por um botão e têm um "voltar"
const ABAS = { build: { checkup: 'Check-up', arvore: 'Tree', guia: 'Follow' }, melhorias: { rapida: 'Quick', inteira: 'Whole build', lugar: 'Advanced' } };
const TELAS = { mapas: 'Ready for maps?', atualizar: 'Update build', tabela: 'Price list' };
est.sub = {};
const abaDe = (area) => est.sub[area] || Object.keys(ABAS[area] || {})[0];
// de quando é a build com que tudo é comparado
const HORA = 3600e3;
const haQuanto = (em) => { const h = (Date.now() - em) / HORA; return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`; };
function idadeDaBuild() { const m = est.calculo; return [`Build: ${m.nome}`, m.resumo && `level ${m.resumo.nivel}`, m.em && `saved ${haQuanto(m.em)} ago`, m.trocas?.length > 0 && (m.trocas.length === 1 ? '1 item updated here' : `${m.trocas.length} items updated here`)].filter(Boolean).map(T).join(', '); }
const buildVelha = () => { const m = est.calculo; return !!m.em && (Date.now() - m.em > 3 * HORA || m.resumo?.nivel > m.nivelSalvo); };
const telaSolta = () => { const t = est.aba === 'tabela' ? 'tabela' : abaDe(est.aba); return TELAS[t] && t; };
function irPara(area, aba) {
  const de = telaSolta() ? est.volta : [est.aba, est.sub[est.aba]];
  est.aba = area; est.sub[area] = aba || (telaSolta() ? undefined : est.sub[area]);
  if (telaSolta()) est.volta = de;
  digitando.chave = null; $('corpo').scrollTop = 0; abrirAba(); desenhar();
}
const verIdade = () => est.calculo.nome && el('div', { class: `idade${buildVelha() ? ' velha' : ''}` }, el('span', {}, buildVelha() ? 'Changed gear since you saved this build? Update it, or the gains will be wrong.' : 'Compared with the item in your saved build.'), el('button', { onclick: () => irPara('build', 'atualizar') }, 'Update build'));
const tecla = (a) => (est.config.teclas[a] || '').replace('Control', 'Ctrl');
const n = (v, casas = 0) => v.toLocaleString('en-US', { maximumFractionDigits: casas });
const sinal = (v, casas) => (v > 0 ? '+' : v < 0 ? '−' : '') + n(Math.abs(v), casas);
const cor = (v) => (v > 0 ? 'bom' : v < 0 ? 'ruim' : 'fraco');

// ---------- aba Item ----------
const comQuantos = (p) => p.iguais && `with ${p.iguais.de - p.iguais.faltando} of the ${p.iguais.de} mods`; // quantos mods os anúncios achados têm
function verPreco() {
  const p = est.preco;
  if (!p) return el('p', { class: 'fraco' }, 'Looking for the price…');
  if (p.esperando) return el('p', { class: 'fraco' }, `Waiting for the trade site limit (${p.esperando}s)…`);
  if (p.erro) return el('p', { class: 'ruim' }, p.erro);
  const out = [];
  if (p.possiveis) out.push(el('p', { class: 'fraco' }, p.possiveis.length ? 'Could be:' : 'No unique found for this base.'), el('table', {}, p.possiveis.map((u) => el('tr', {}, el('td', {}, u.nome), el('td', {}, u.preco)))));
  else if (p.fraca) out.push(el('p', { class: 'preco duvida' }, 'Price unknown'), el('p', {}, p.total === 1 ? `Only 1 similar item for sale, asking ${p.pedido}. One ad alone does not tell the value.` : `Only ${p.total} similar items for sale, asking ${p.faixa || p.pedido}. Too few to tell the value.`), comQuantos(p) && el('p', { class: 'fraco' }, comQuantos(p)), p.vendaPessoal && el('p', { class: 'fraco' }, 'None with instant buyout: this counts people who sell in person, where a very low price can be bait.'));
  else out.push(el('p', { class: 'preco' }, p.preco ? (p.aoMenos ? `${p.preco} or more` : (p.incerto ? '~ ' : '') + p.preco) : 'No similar item for sale'));
  if (p.cada) out.push(el('p', { class: 'fraco' }, `${p.cada} each`));
  if (p.fraca) return out;
  if (p.fonte === 'trade') {
    const detalhes = [p.total === 1 ? '1 similar on trade' : `${n(p.total)} similar on trade`, p.filtros?.some((f) => f.base && !f.ligado) && 'any base of the same type', p.faixa && p.incerto && `asking ${p.faixa}`, comQuantos(p) || (p.folgada && 'loose search'), p.vendaPessoal && 'includes in-person sellers'].filter(Boolean);
    out.push(el('p', { class: 'fraco' }, detalhes.map(T).join(' · ')));
    if (p.comTudo) out.push(el('p', { class: 'fraco' }, p.comTudo.total === 1 ? `Only 1 has every mod yours has, asking ${p.comTudo.pede}.` : `Only ${p.comTudo.total} have every mod yours has, asking ${p.comTudo.pede}.`));
    else if (p.aoMenos) out.push(el('p', { class: 'fraco' }, 'Nobody is selling one with every mod yours has, so it may be worth more.'));
  } else if (p.fonte) out.push(el('p', { class: 'fraco' }, ['poe.ninja', p.variacao != null && `${sinal(p.variacao, 0)}% in 7 days`, p.nota].filter(Boolean).map(T).join(' · ')));
  return out;
}
function verConta() {
  const c = est.conta;
  if (!est.item.equipamento || !est.config.pob) return null;
  if (faltaPreparo()) return el('p', { class: 'fraco' }, 'To see what this item does for your build: ', el('button', { class: 'ligacao', onclick: () => irPara('build', 'checkup') }, 'first steps'));
  if (!c) return el('p', { class: 'fraco' }, 'Path of Building is calculating…');
  if (c.erro) return [el('h3', {}, 'Your build'), el('p', { class: 'ruim' }, c.erro)];
  if (!c.build) return [el('h3', {}, 'Your build'), el('p', { class: 'fraco' }, 'No saved build found. Save your build in Path of Building.')];
  const out = [el('h3', {}, `If you equip it in “${c.build}”`)];
  if (!c.lugares.length) out.push(el('p', { class: 'fraco' }, 'This item does not fit any slot of the build.'));
  const ordem = [...c.lugares].sort((a, b) => (b.destaque?.dps?.pct || 0) - (a.destaque?.dps?.pct || 0));
  for (const l of ordem.slice(0, 3)) {
    if (l.mesmo) { out.push(el('div', { class: 'lugar' }, el('b', {}, l.lugar), el('div', { class: 'fraco' }, 'You are wearing this one, so there is nothing to compare.'))); continue; }
    if (l.erro) { out.push(el('p', { class: 'ruim' }, `${l.lugar}: ${l.erro}`)); continue; }
    const { dps, ehp } = l.destaque, num = (m, nome) => el('div', { class: `grande ${cor(m?.dif || 0)}` }, m?.pct != null ? `${sinal(m.pct, 1)}% ${nome}` : m ? `${sinal(m.dif, 0)} ${nome}` : `same ${nome}`);
    const resto = l.mudancas.filter((m) => m !== dps && m !== ehp && !['CombinedDPS', 'AverageDamage'].includes(m.chave));
    const porDiv = dps?.pct > 0 && est.preco?.div > 0 && est.preco.div / dps.pct;
    out.push(el('div', { class: 'lugar' },
      el('div', {}, num(dps, 'DPS'), num(ehp, 'EHP')),
      el('div', { class: 'fraco' }, `${l.lugar}${l.soma ? '' : `: replaces ${l.atual || 'an empty slot'}`}`),
      porDiv && porDiv >= 0.01 && el('div', { class: 'fraco' }, `${n(porDiv, 2)} div per 1% DPS`),
      l.faltam.length > 0 && el('div', { class: 'ruim' }, `Not enough: ${l.faltam.map((f) => `${T(f.nome)} (${f.falta})`).join(', ')}`),
      !l.soma && (est.calculo.trocas?.some((t) => t.lugar === l.lugar && est.item.vestido === l.lugar) ? el('div', { class: 'bom' }, 'In your build now ✓') : el('button', { class: 'usar', onclick: () => vestir(l.lugar) }, 'I am using this item')),
      resto.length > 0 && el('table', {}, resto.map((m) => el('tr', {}, el('td', { class: 'fraco' }, m.nome), el('td', { class: cor(m.dif) }, sinal(m.chave === 'EffectiveMovementSpeedMod' ? m.dif * 100 : m.dif, m.chave === 'Speed' || m.chave === 'CritChance' ? 2 : 0) + (m.chave === 'EffectiveMovementSpeedMod' ? '%' : '')))))));
  }
  return out;
}
async function vestir(lugar) {
  const i = est.item, r = await overlay.vestir(lugar, i.vez);
  if (r.erro) { avisar(r.erro); return; }
  i.vestido = lugar;
  avisar('Your build was updated here. The Path of Building file was not changed.'); desenhar();
}
function verFiltros() {
  const p = est.preco;
  if (!p?.filtros?.length) return null;
  est.filtros ||= p.filtros.map((f) => ({ ...f }));
  return [el('h3', {}, 'Search filters'), p.filtros.some((f) => f.cortado) && el('p', { class: 'fraco' }, 'The trade site now accepts fewer filters per search, so the least important ones were left out.'), est.filtros.map((f, i) => el('div', { class: `filtro${f.ligado ? '' : ' nao'}` },
    el('button', { onclick: () => { f.ligado = !f.ligado; desenhar(); }, title: 'Use this filter' }, f.ligado ? '☑' : '☐'), el('span', {}, f.base ? [T('Same base: '), f.texto].join('') : f.texto),
    f.min != null && numero(`filtro${i}`, { ler: () => f.min, mudar: (v) => { f.min = v; }, passo: () => (Number.isInteger(f.valor) || Math.abs(f.valor) >= 10 ? 1 : 0.1), min: -99999, negativo: f.valor < 0 }))),
  el('div', { class: 'linha-botoes' }, el('button', { onclick: refazer }, est.buscando ? 'Searching…' : 'Search again'), p.link && el('button', { onclick: () => overlay.acao('abrir', p.link) }, 'Open on trade site'))];
}
async function refazer() {
  if (est.buscando) return;
  est.buscando = true; desenhar();
  const vez = est.item.vez, r = await overlay.refazer(est.preco.ref, est.filtros.map(({ ligado, min }) => ({ ligado, min })));
  est.buscando = false;
  if (est.item.vez !== vez) return;
  if (r.erro) avisar(r.erro); else { est.preco = r; est.filtros = null; }
  desenhar();
}
function verItem() {
  const out = [];
  if (est.item) out.push(el('h2', { class: est.item.raridade }, est.item.nome + (est.item.pilha > 1 ? ` ×${n(est.item.pilha)}` : ''), est.item.base !== est.item.nome && el('small', {}, est.item.base)), est.item.semTraducao?.length > 0 && el('p', { class: 'ruim' }, `Not translated, left out: ${est.item.semTraducao.join('; ')}`), verVeredito(), verPreco(), verConta(), verMods(), verFiltros(), est.item.raridade !== 'Currency' && verVenderDe());
  else out.push(el('p', {}, 'Hover an item in the game and press Ctrl+C.'), el('p', { class: 'fraco' }, `${tecla('tela')}: prices of the open inventory, Ritual or Expedition list`), verVenderDe());
  if (est.tela?.itens.length) {
    const { itens, total, inventario } = est.tela, falta = itens.filter((i) => i.cada).length;
    out.push(el('h3', {}, falta ? `On screen: at least ${total}` : `On screen: ${total}`), el('table', {}, itens.slice(0, 12).map((i) => el('tr', {}, el('td', {}, `${i.qtd > 1 ? `${i.qtd}× ` : ''}${i.nome}`), el('td', {}, (i.duvida ? '~' : '') + i.preco + (i.cada ? ' ea' : ''))))),
      falta > 0 && el('p', { class: 'fraco' }, 'ea: I could not read how many there are, so only one was counted.'),
      itens.some((i) => i.duvida) && el('p', { class: 'fraco' }, '~: the picture is the same as a dearer version (Greater, Perfect or a higher level). This is the price of the cheapest one.'),
      inventario && el('p', { class: 'fraco' }, 'On the cells the price is in exalted; d means divine. For gear, hover it and press Ctrl+C.'));
  }
  return out;
}

// ---------- vale a pena pegar? ----------
const PALAVRAS = { usar: ['Use it', 'bom'], vender: ['Sell it', 'ouro'], guardar: ['Keep it for later', 'gema'], ignorar: ['Leave it', 'fraco'], conferir: ['Check the price', 'gema'], usando: ['In use', 'bom'] };
const venderDe = () => est.config.venderDe ?? 5;
function verVeredito() {
  const i = est.item, c = est.conta, lugares = c?.lugares?.filter((l) => !l.erro && l.destaque).map((l) => ({ lugar: l.lugar, dps: l.destaque.dps?.pct || 0, ehp: l.destaque.ehp?.pct || 0, faltam: l.faltam, mesmo: l.mesmo }));
  const objetivo = mel.regras?.objetivo || est.config.melhorias?.objetivo || 'dano';
  const v = julgar({ equipamento: i.equipamento && est.config.pob !== false, lugares, calculando: !c, preco: est.preco, procurando: !est.preco || !!est.preco.esperando, objetivo, venderDe: venderDe(), nivelDoItem: i.nivel, nivel: est.calculo.resumo?.nivel || 100 });
  if (i.vestido || i.raridade === 'Currency') return null; // moeda não se julga: mostra só o preço
  if (!v.palavra) return el('div', { class: 'veredito fraco' }, el('b', {}, '…'), el('span', {}, 'Checking if it is worth it'));
  const ganho = v.nota != null && [v.dps && `${sinal(v.dps, 1)}% DPS`, v.ehp && `${sinal(v.ehp, 1)}% EHP`].filter(Boolean).join(', ');
  const porque = {
    ganho: () => [`${ganho}: `, T(v.lugar)].map(T).join(''), nivel: () => `Better than yours (${ganho}), but it asks for level ${v.nivelDoItem}.`, atributos: () => `Better than yours (${ganho}), but you are short of ${v.faltam.map((f) => `${f.falta} ${T(f.nome)}`).join(', ')}.`,
    preco: () => (est.preco.incerto ? 'Similar items ask for this. Start a little below and lower it if nobody buys.' : 'It sells for this.'), duvida: () => 'Too few similar items to know the price. Open it on the trade site and compare before selling or throwing it away.', barato: () => 'It is worth very little.', mesmo: () => 'This is the item you are wearing.', igual: () => 'It changes nothing in your build, and it sells for little.', pior: () => 'Yours is better, and it sells for little.', semLugar: () => 'It does not fit your build, and it sells for little.',
  }[v.motivo]();
  const [palavra, classe] = PALAVRAS[v.palavra];
  return el('div', { class: `veredito ${classe}` }, el('b', {}, palavra), el('span', {}, porque));
}
function verVenderDe() {
  return el('div', { class: 'regra baixo' }, el('span', { class: 'larga' }, 'Tell me to sell from'), numero('venderDe', { ler: venderDe, mudar: (v) => { est.config.venderDe = v; }, guardar: () => overlay.salvar({ venderDe: est.config.venderDe }), min: 1, texto: (v) => `${n(v, 2)} ex` }));
}
// ---------- o que cada mod faz ----------
async function pedirValores() { // depois da conta: quanto cada mod do item rende no lugar em que ele cabe
  const c = est.conta, l = c?.lugares?.filter((x) => !x.erro && x.destaque && !x.soma).sort((a, b) => (b.destaque.dps?.pct || 0) - (a.destaque.dps?.pct || 0))[0];
  if (!l) return;
  const { vez } = c, r = await overlay.valores(l.lugar, vez);
  if (est.item?.vez === vez && Array.isArray(r)) { est.valores = r; desenhar(); }
}
const DO_MAPA = { map_iir: 'Better items drop.', map_packsize: 'More monsters in each group: more loot and experience.', map_rare_monsters: 'More rare monsters: more loot, but harder fights.', map_magic_monsters: 'Stronger monsters that drop more.', map_bonus: 'Better chance to find other Waystones, to keep running maps.' };
function verMods() {
  const mods = est.item.mods || [];
  if (!mods.length) return null;
  const { mapa, doMapa } = est.item;
  return [mapa?.length > 0 && [el('h3', {}, 'What you gain in this map'), mapa.map((b) => el('div', { class: 'mod-explicado' }, el('div', { class: 'melhor-mod' }, el('span', {}, b.nome), el('b', { class: 'bom' }, `+${b.valor}%`)), el('p', { class: 'fraco' }, DO_MAPA[b.chave])))],
    el('h3', {}, mapa?.length ? 'What makes this map harder' : 'What each mod does'), mods.map((m) => {
    const v = est.valores?.find((x) => semNumero(x.texto) === semNumero(m)), rende = v && [v.dps > 0.05 && `+${n(v.dps, 0) === '0' ? n(v.dps, 1) : n(v.dps, 0)}% DPS`, v.ehp > 0.05 && `+${n(v.ehp, 0) === '0' ? n(v.ehp, 1) : n(v.ehp, 0)}% EHP`].filter(Boolean).join(' ');
    const semResistencia = v && !rende && !doMapa && /penetrates .* resistance/i.test(m); // a conta do Path of Building já zerou a resistência do inimigo
    const texto = semResistencia ? T('In your build the enemy resistance is already at zero in this calculation (curse, exposure), or your main skill does not deal this damage. So this adds nothing.') : explicar(m, document.documentElement.lang.startsWith('pt') ? 'pt' : 'en', doMapa);
    return el('div', { class: 'mod-explicado' }, el('div', { class: 'melhor-mod' }, el('span', {}, document.createTextNode(m)), v && (rende ? el('b', { class: 'bom' }, rende) : el('i', {}, 'nothing for you'))), texto && el('p', { class: 'fraco' }, document.createTextNode(texto)));
  })];
}

// ---------- aba Prices ----------
async function pedirTabela(tipo) { est.tipo = tipo; est.tabela = null; desenhar(); const r = await overlay.tabela(tipo); if (est.tipo === tipo) { est.tabela = r; desenhar(); } }
function verTabela() {
  const chips = el('div', { class: 'chips' }, Object.entries(est.config.categorias || {}).map(([k, nome]) => el('button', { class: k === est.tipo ? 'sim' : '', onclick: () => pedirTabela(k) }, nome)));
  if (!est.tabela) return [chips, el('p', { class: 'fraco' }, 'Loading…')];
  if (est.tabela.erro) return [chips, el('p', { class: 'ruim' }, est.tabela.erro)];
  if (!est.tabela.length) return [chips, el('p', { class: 'fraco' }, 'No prices in this category.')];
  return [chips, el('table', {}, est.tabela.slice(0, 18).map((i) => el('tr', {}, el('td', {}, i.nome), el('td', { class: `n ${cor(i.variacao || 0)}` }, i.variacao != null ? `${sinal(i.variacao, 0)}%` : ''), el('td', {}, i.preco))))];
}

// ---------- aba Upgrades ----------
const COMECO = { chaos: 10, exalted: 30, divine: 3 }; // o valor que aparece enquanto você não escolhe outro
const CURTO = { chaos: 'chaos', exalted: 'ex', divine: 'div' };
const dinheiro = (chave, moeda, ler, mudar, limite = true) => numero(chave, { ler, mudar, passo: (v) => (moeda === 'divine' && v < 5 ? 0.1 : 1), min: moeda === 'divine' ? 0.1 : 1, texto: (v) => `${n(v, 2)} ${CURTO[moeda]}`, semLimite: limite && COMECO[moeda] });
const nivelMaximo = (g, nivel) => el('div', { class: 'regra' }, el('span', {}, 'Max level'), numero('nivel', { ler: () => g.nivel || nivel, mudar: (v) => { g.nivel = Math.round(v); }, min: 1, max: 100 }));
const mel = { mods: {}, equipados: null, lugar: null, regras: null, r: null, erro: null, ocupado: false, aberto: null };
async function pedirEquipados() {
  mel.regras ||= { ...est.config.melhorias, precos: { ...est.config.melhorias.precos } };
  mel.prioridades ||= structuredClone(est.config.melhorias.prioridades || {});
  mel.equipados = null; mel.erro = null; mel.mods = {}; mel.escolhendo = false; desenhar();
  const r = await overlay.equipados();
  if (r.erro) mel.erro = r.erro; else { mel.equipados = r; if (!r.lugares.some((l) => l.lugar === mel.lugar)) mel.lugar = r.lugares[0]?.lugar; pedirMods(mel.lugar); }
  desenhar();
}
async function rodarMelhorias(f) {
  if (mel.ocupado) return;
  mel.ocupado = true; mel.erro = null; desenhar();
  const r = await f();
  mel.ocupado = false;
  if (r.erro) mel.erro = r.erro; else { mel.r = r; mel.aberto = null; mel.verRegrasLugar = false; }
  desenhar();
}
async function abrirItem(i) {
  if (mel.abrindo) return;
  mel.abrindo = i.id; avisar('Opening the item in your browser…'); desenhar();
  const r = await overlay.abrirItem(i.id);
  mel.abrindo = null;
  if (r.erro) avisar(r.erro);
  desenhar();
}
// Prioridades: mods que o item precisa ter. O painel não recebe o teclado (ele é do jogo), por isso a lista tem grupos em vez de campo de texto.
const GRUPOS = [['Levels', /Level of all|Quality of all/i], ['Damage', /^(?!.*(damage (is )?taken|as (life|mana)\b)).*(damage|critical|(cast|attack|skill) speed|penetrat|exposure|curse|magnitude|projectile)/i], ['Defence', /life|energy shield|resist|armour|evasion|block|ward|deflection|damage (is )?taken/i], ['Other', /./]];
const grupoDe = (m) => GRUPOS.find(([, r]) => r.test(m.texto))[0];
// o texto do mod fica como no site: como nó, não passa pela tradução
const nomeDoMod = (m) => document.createTextNode(comValor(m, '#'));
const comValor = (m, v) => m.texto.replace(/ \((Local|Jewel)\)$/, '').replace('# to #', v).replace('#', v);
const prioridade = () => (mel.prioridades[mel.lugar] ||= { exigir: 0, mods: [] });
function guardarPrioridade() { const p = prioridade(); if (p.exigir >= p.mods.length) p.exigir = 0; overlay.prioridade(mel.lugar, p); desenhar(); }
async function pedirMods(lugar) { // quanto cada mod vale naquele lugar: pedido uma vez e guardado até reler a build
  if (!lugar || mel.mods[lugar]) return mel.mods[lugar]?.espera; // já pedido: quem chamou espera a mesma resposta
  const espera = overlay.modsDoLugar(lugar);
  mel.mods[lugar] = { espera };
  const r = await espera;
  if (r.erro) { mel.mods[lugar] = { erro: r.erro }; } else mel.mods[lugar] = { lista: r.mods.filter((m) => m.min >= 0), usados: r.usados, unico: r.unico, totais: r.totais || [] };
  desenhar();
}
// totais do item inteiro (escudo, vida, resistências...): um mínimo que todo item achado tem de cumprir, e por qual deles ordenar
const TOTAL = { es: 'Total Energy Shield', ar: 'Total Armour', ev: 'Total Evasion', dps: 'Total DPS', pdps: 'Physical DPS', edps: 'Elemental DPS', vida: 'Total life', resistencias: 'Total elemental resistance', atributos: 'Total attributes', mana: 'Total mana', fogo: 'Fire resistance', frio: 'Cold resistance', raio: 'Lightning resistance', caos: 'Chaos resistance', forca: 'Strength', destreza: 'Dexterity', inteligencia: 'Intelligence' };
const PRIMEIROS = { es: 100, ar: 100, ev: 100, dps: 100, vida: 60, resistencias: 40, atributos: 20 }; // os que aparecem logo, e o mínimo para começar quando o seu item não tem nada
const minimoDe = (t) => ({ chave: t.chave, min: t.meu > 0 ? t.meu : PRIMEIROS[t.chave] || 20 });
function verTotais() {
  const totais = mel.mods[mel.lugar]?.totais || [], p = prioridade();
  if (!totais.length) return null;
  p.minimos ||= [];
  const marcados = p.minimos.filter((m) => totais.some((t) => t.chave === m.chave)), livres = totais.filter((t) => !marcados.some((m) => m.chave === t.chave)), defesa = ['es', 'ar', 'ev'], temDefesa = totais.some((t) => defesa.includes(t.chave) && t.meu > 0);
  const logo = (t) => t.chave in PRIMEIROS && !(temDefesa && defesa.includes(t.chave) && !t.meu), vistos = livres.filter((t) => mel.maisTotais || logo(t)); // a defesa que o seu item não tem fica em "mais"
  const tirar = (m) => { p.minimos = p.minimos.filter((x) => x !== m); if (p.ordenar === m.chave) p.ordenar = ''; guardarPrioridade(); };
  const ordenar = (chave) => () => { p.ordenar = chave; guardarPrioridade(); };
  return el('div', { class: 'totais' }, el('div', { class: 'titulo' }, el('b', {}, 'Totals I want on the item')),
    marcados.map((m) => el('div', { class: 'filtro' }, el('button', { onclick: () => tirar(m), title: 'Remove' }, '×'), el('span', { class: 'ouro' }, TOTAL[m.chave], el('small', { class: 'fraco' }, `yours: ${n(totais.find((t) => t.chave === m.chave).meu)}`)),
      numero(`total${m.chave}`, { ler: () => m.min, mudar: (v) => { m.min = v; }, guardar: guardarPrioridade, min: 1, texto: (v) => `≥ ${n(v)}` }))),
    el('div', { class: 'chips' }, vistos.map((t) => el('button', { onclick: () => { p.minimos.push(minimoDe(t)); guardarPrioridade(); } }, '+ ', TOTAL[t.chave])), livres.some((t) => !logo(t)) && el('button', { class: 'ligacao', onclick: () => { mel.maisTotais = !mel.maisTotais; desenhar(); } }, mel.maisTotais ? 'Fewer' : 'More totals…')),
    marcados.length > 0 && el('div', { class: 'regra' }, el('span', {}, 'Show first'), el('div', { class: 'chips' }, el('button', { class: marcados.some((m) => m.chave === p.ordenar) ? '' : 'sim', onclick: ordenar('') }, 'Best for my build'), marcados.map((m) => el('button', { class: p.ordenar === m.chave ? 'sim' : '', onclick: ordenar(m.chave) }, [T('Highest: '), T(TOTAL[m.chave])].join(''))))),
    marcados.some((m) => ['es', 'ar', 'ev', 'dps', 'pdps'].includes(m.chave)) && el('p', { class: 'fraco' }, 'Counted like the trade site does: as if the item had 20% quality.'));
}
const verTotaisDoItem = (i) => i.totais?.length > 0 && el('div', { class: 'ouro' }, i.totais.map((t) => el('div', {}, [T(TOTAL[t.chave]), ': ', n(t.tem), ...(t.site !== t.tem ? [' (', T(`${n(t.site)} with 20% quality`), ')'] : [])].join(''))));
const escolherLugar = (lugar) => { mel.lugar = lugar; mel.escolhendo = false; pedirMods(lugar); desenhar(); };
const valeDe = (m) => (mel.regras.objetivo === 'ambos' ? m.dps + m.ehp : mel.regras.objetivo === 'vida' ? m.ehp : m.dps);
const marcarMod = (m) => { const p = prioridade(); if (p.mods.length >= 8 || p.mods.some((x) => x.id === m.id)) return; p.mods.push({ id: m.id, texto: m.texto, min: m.min, de: m.min, ate: m.max }); };
const semNumero = (t) => t.replace(/ \((Local|Jewel)\)$/, '').replace(/[+-]?(#|\d+(\.\d+)?)/g, '#').toLowerCase();
const ALVO = { dano: 'damage', vida: 'survival', ambos: 'damage or survival' };
// o que é melhor neste lugar: os mods que mais valem, os que o seu item já tem e os que nele não servem para nada
function verMelhorAqui() {
  const d = mel.mods[mel.lugar];
  if (d?.erro) return el('p', { class: 'ruim' }, d.erro);
  if (!d?.lista) return el('p', { class: 'fraco' }, 'Path of Building is calculating…');
  const tem = (m) => d.usados.some((u) => semNumero(u.texto) === semNumero(m.texto)), top = d.lista.filter((m) => valeDe(m) > 0.5).sort((x, y) => valeDe(y) - valeDe(x)).slice(0, 5);
  if (!top.length) return el('p', { class: 'fraco' }, `No mod here gives your build ${ALVO[mel.regras.objetivo]}.`);
  const marcado = (m) => prioridade().mods.some((x) => x.id === m.id), parados = d.usados.filter((u) => valeDe(u) < 0.1), faltam = top.filter((m) => !marcado(m));
  return [
    el('h3', {}, 'Best for your build here'),
    top.map((m) => el('button', { class: `melhor-mod${marcado(m) ? ' sim' : ''}`, title: 'Click to mark', onclick: () => { marcarMod(m); guardarPrioridade(); } }, el('span', {}, nomeDoMod(m)), tem(m) && el('i', {}, 'you have it'), el('b', { class: 'bom' }, `+${n(valeDe(m), 0)}%`))),
    faltam.length > 0 && el('div', { class: 'linha-botoes' }, el('button', { onclick: () => { faltam.slice(0, 3).forEach(marcarMod); const p = prioridade(); if (p.mods.length > 2) p.exigir = 2; guardarPrioridade(); } }, 'Mark the best ones')),
    parados.length > 0 && el('p', { class: 'fraco' }, `On your item, no ${ALVO[mel.regras.objetivo]} from: `, parados.slice(0, 4).map((u) => u.texto).join(', ')),
    d.unico && el('p', { class: 'fraco' }, 'Your item is unique, so its own mods are not weighed one by one.'),
  ];
}
// um problema do check-up vira uma busca só com o mod que conserta, da mais barata para a mais cara, sem mexer nas prioridades guardadas
async function consertar({ lugar, mod, falta }) {
  Object.assign(est, { aba: 'melhorias' }); est.sub.melhorias = 'lugar';
  if (!mel.equipados) await pedirEquipados();
  if (!mel.equipados) return;
  escolherLugar(lugar);
  if (!mel.mods[lugar]?.lista) { mel.mods[lugar] = null; await pedirMods(lugar); }
  const m = mel.mods[lugar]?.lista?.find((x) => x.texto === mod);
  if (!m) { avisar('This slot cannot have that mod.'); return; }
  mel.conserto = { lugar, exigir: 0, mods: [{ id: m.id, texto: m.texto, min: Math.min(m.max, Math.max(m.min, Math.min(falta, Math.round(m.max * 0.6)))), de: m.min, ate: m.max }] };
  buscarNoLugar();
}
const consertando = () => (mel.conserto?.lugar === mel.lugar ? mel.conserto : null);
function buscarNoLugar() { mel.escolhendo = false; mel.combinando = null; const c = consertando(); rodarMelhorias(() => overlay.melhorias(mel.lugar, c ? { ...mel.regras, objetivo: 'vida', ordem: 'barato', conserto: { exigir: 0, mods: c.mods } } : mel.regras)); }
function verPrioridades() {
  if (consertando()) return [el('div', { class: 'titulo' }, el('b', {}, 'Fixing a problem'), el('button', { onclick: () => { mel.conserto = null; mel.r = null; desenhar(); } }, 'Back to my mods')), consertando().mods.map((m) => el('div', {}, comValor(m, `≥ ${n(m.min, 0)}`))), el('div', { class: 'fraco' }, 'Cheapest first, ranked by survival.')];
  const p = prioridade(), inteiro = (m) => Number.isInteger(m.de) && Number.isInteger(m.ate);
  const out = [verTotais(), el('div', { class: 'titulo' }, el('b', {}, 'Mods I want on the item'), el('button', { onclick: () => { mel.escolhendo = !mel.escolhendo; mel.grupo ||= 'All'; desenhar(); } }, mel.escolhendo ? 'Close the list' : p.mods.length ? '+ Choose more' : '+ Choose mods')),
    !p.mods.length && !mel.escolhendo && el('div', { class: 'fraco' }, 'None marked: the search uses what helps your build most.')];
  for (const m of p.mods) {
    out.push(el('div', { class: 'filtro' }, el('button', { onclick: () => { p.mods = p.mods.filter((x) => x !== m); guardarPrioridade(); }, title: 'Remove' }, '×'), el('span', { class: 'ouro' }, nomeDoMod(m)), numero(`mod${m.id}`, { ler: () => m.min, mudar: (v) => { m.min = v; }, guardar: guardarPrioridade, passo: () => (inteiro(m) ? 1 : 0.1), texto: (v) => `≥ ${n(v, 2)}`, nota: `On this slot this mod goes from ${n(m.de, 1)} to ${n(m.ate, 1)}.` })),
      m.min > m.ate && el('p', { class: 'aviso' }, `Above what this mod usually reaches here (${n(m.ate, 1)}). The search may find nothing.`));
  }
  if (p.mods.length > 1) out.push(el('div', { class: 'regra' }, el('span', {}, 'Item needs'), el('div', { class: 'chips' }, [0, ...p.mods.slice(1).map((_, i) => i + 1)].map((q) => el('button', { class: p.exigir === q ? 'sim' : '', onclick: () => { p.exigir = q; guardarPrioridade(); } }, q ? `At least ${q}` : 'All of them')))));
  if (!mel.escolhendo) return [...out, verMelhorAqui()];
  const todos = mel.mods[mel.lugar]?.lista;
  if (!todos) return [...out, el('p', { class: 'fraco' }, 'Path of Building is calculating…')];
  const soma = valeDe;
  const lista = todos.filter((m) => (mel.grupo === 'All' || grupoDe(m) === mel.grupo) && !p.mods.some((x) => x.id === m.id)).sort((a, b) => soma(b) - soma(a) || a.texto.localeCompare(b.texto));
  out.push(el('div', { class: 'escolha' },
    el('div', { class: 'chips' }, ['All', ...GRUPOS.map(([g]) => g)].map((g) => el('button', { class: mel.grupo === g ? 'sim' : '', onclick: () => { mel.grupo = g; const l = document.querySelector('.lista'); if (l) l.scrollTop = 0; desenhar(); } }, g))),
    el('div', { class: 'lista' }, lista.map((m) => el('button', { disabled: p.mods.length >= 8 ? '' : undefined, onclick: () => { marcarMod(m); guardarPrioridade(); } }, el('span', {}, nomeDoMod(m)), el('b', { class: cor(soma(m)) }, soma(m) ? `${sinal(soma(m), 1)}%` : ''))))));
  return out;
}
const verLugares = () => el('div', { class: 'chips' }, mel.equipados.lugares.map((l) => el('button', { class: l.lugar === mel.lugar ? 'sim' : '', onclick: () => escolherLugar(l.lugar) }, l.lugar)));

// ---------- a build inteira ----------
async function rodarBuild(lugares, g) {
  if (mel.ocupado) return;
  mel.ocupado = true; mel.erro = null; mel.conjunto = null; mel.passo = {}; desenhar();
  const r = await overlay.melhoriasBuild(lugares, g);
  mel.ocupado = false; mel.passo = null;
  if (r.erro) mel.erro = r.erro; else { mel.conjunto = r; mel.verRegras = false; }
  desenhar();
}
overlay.ouvir('construindo', (p) => { if (mel.passo) { mel.passo = p.espera ? { ...mel.passo, espera: p.espera } : { ...p, rapida: mel.passo.rapida }; desenhar(); } });
async function abrirTodos(itens) {
  if (mel.abrindo) return;
  const falhas = [];
  for (const i of itens) {
    mel.abrindo = i.id; desenhar();
    const r = await overlay.abrirItem(i.id);
    if (r.erro) { falhas.push(i.nome); i.falhou = r.erro; }
  }
  mel.abrindo = null;
  avisar(falhas.length ? `Could not open: ${falhas.join(', ')}` : 'All links are open in your browser.');
  desenhar();
}
function verBuild(g, nivel, opcao) {
  const b = (g.build = { modo: 'total', ...g.build, total: { ...g.build?.total }, cada: { ...g.build?.cada }, fora: { ...g.build?.fora } }), m = g.moeda;
  const total = b.total[m] ?? COMECO[m], cada = (l) => b.cada[l]?.[m] ?? g.precos[m];
  const dentro = mel.equipados.lugares.filter((l) => !b.fora[l.lugar]), modo = (v, nome) => el('button', { class: b.modo === v ? 'sim' : '', onclick: () => { b.modo = v; desenhar(); } }, nome);
  const { restam, segundos } = mel.conjunto?.restam || mel.equipados.restam || { restam: 0, segundos: 300 }, p = mel.passo;
  if (mel.conjunto && !mel.verRegras && !p) return [el('div', { class: 'linha-botoes' }, el('button', { onclick: () => { mel.verRegras = true; desenhar(); } }, 'Change the rules')), verConjunto(mel.conjunto)];
  const out = [
    el('p', {}, 'Finds one item per slot and picks the set that helps your build most, all calculated together.'),
    el('div', { class: 'regra' }, el('span', {}, 'Improve'), el('div', { class: 'chips' }, opcao('objetivo', 'dano', 'Damage'), opcao('objetivo', 'vida', 'Survival'), opcao('objetivo', 'ambos', 'Both'))),
    nivelMaximo(g, nivel),
    el('div', { class: 'regra' }, el('span', {}, 'Currency'), el('div', { class: 'chips' }, opcao('moeda', 'chaos', 'Chaos'), opcao('moeda', 'exalted', 'Exalted'), opcao('moeda', 'divine', 'Divine'))),
    el('div', { class: 'regra' }, el('span', {}, 'Budget'), el('div', { class: 'chips' }, modo('total', 'One total'), modo('cada', 'Per item'))),
    b.modo === 'total' && el('div', { class: 'regra' }, el('span', {}, 'Total'), dinheiro('total', m, () => b.total[m] ?? COMECO[m], (v) => { b.total[m] = v; })),
    el('div', { class: 'lugar' }, mel.equipados.lugares.map((l) => {
      const fora = !!b.fora[l.lugar], marcados = (mel.prioridades[l.lugar]?.mods.length || 0) + (mel.prioridades[l.lugar]?.minimos?.length || 0);
      return el('div', { class: `filtro${fora ? ' nao' : ''}` }, el('button', { onclick: () => { b.fora[l.lugar] = !fora; desenhar(); }, title: 'Search this slot or leave it as it is' }, fora ? '☐' : '☑'), el('span', {}, el('b', {}, l.lugar), marcados ? el('small', { class: 'ouro' }, marcados === 1 ? '1 mod marked' : `${marcados} mods marked`) : null),
        b.modo === 'cada' && !fora && dinheiro(`cada${l.lugar}`, m, () => cada(l.lugar), (v) => { b.cada[l.lugar] = { ...b.cada[l.lugar], [m]: v }; }));
    })),
    el('button', { class: 'caixa', onclick: () => { g.semPerderVida = !g.semPerderVida; desenhar(); } }, `${g.semPerderVida ? '☑' : '☐'} Do not lower my Effective HP`),
    el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', disabled: dentro.length && !mel.ocupado ? undefined : '', onclick: () => rodarBuild(dentro.map((l) => l.lugar), { ...g, build: { ...b, total: { ...b.total, [m]: total } } }) }, mel.ocupado ? 'Searching…' : 'Search the whole build'), p ? el('button', { onclick: () => overlay.pararBuild() }, 'Stop') : el('button', { onclick: pedirEquipados, title: 'Read the saved build again' }, 'Reload build')),
  ];
  if (p) out.push(verPasso());
  else out.push(el('p', { class: 'fraco' }, `Uses up to ${dentro.length * (b.modo === 'total' ? 3 : 2)} searches. You have about ${restam} left in this ${segundos >= 3600 ? `${n(segundos / 3600)}h` : `${n(segundos / 60)} min`} window; if they run out, it waits.`));
  if (mel.erro) out.push(el('p', { class: 'ruim' }, mel.erro));
  if (mel.conjunto) out.push(el('button', { onclick: () => { mel.verRegras = false; desenhar(); } }, 'Back to the last set'));
  return out;
}
// ---------- todos os lugares: qual compra ajuda mais ----------
async function rodarTodos(g) {
  if (mel.ocupado) return;
  mel.ocupado = true; mel.erro = null; mel.todos = null; mel.aberto = null; mel.passo = {}; desenhar();
  const r = await overlay.todosOsLugares({ objetivo: g.objetivo, precos: g.precos, moeda: g.moeda });
  mel.ocupado = false; mel.passo = null;
  if (r.erro) mel.erro = r.erro; else mel.todos = r;
  if (!bld.saude) pedirSaude(); // de lá saem as runas que faltam
  desenhar();
}
const pesoDoGanho = (v) => (mel.regras.objetivo === 'ambos' ? (v.dps || 0) + (v.ehp || 0) : mel.regras.objetivo === 'vida' ? v.ehp || 0 : v.dps || 0);
const SEM_ITEM = { nada: 'No mod here helps your goal.', pior: 'Nothing found beats yours at this price.', vazio: 'Nothing for sale at this price for your level.', parou: 'Not searched: you stopped.', pausa: 'Not searched: the trade site asked for a long pause. Try again in a few minutes.' };
function verTodos(g) {
  const r = mel.todos || (mel.passo?.linhas && { linhas: mel.passo.linhas, objetivo: g.objetivo }); // durante a busca, o que já saiu
  if (!r) return mel.passo ? null : el('p', { class: 'fraco' }, 'It searches every slot, one by one, and shows the best item for each. It takes 1 to 5 minutes, because the trade site limits searches.');
  const valor = mel.ordemTodos === 'valor', de = (l) => (valor && l.valor) || l.maior, por = (i) => (valor ? i.ganho / Math.max(i.div, 1e-6) : i.ganho);
  const com = r.linhas.filter((l) => l.maior).sort((a, b) => por(de(b)) - por(de(a))), sem = r.linhas.filter((l) => l.motivo || l.erro), out = [];
  const ordem = (v, nome) => el('button', { class: (mel.ordemTodos || 'ganho') === v ? 'sim' : '', onclick: () => { mel.ordemTodos = v; desenhar(); } }, nome);
  if (com.length) out.push(el('h3', {}, 'The best item for each slot'), el('div', { class: 'regra' }, el('span', {}, 'First'), el('div', { class: 'chips' }, ordem('ganho', 'Biggest gain'), ordem('valor', 'Best value for the price'))),
    com.map((l) => verAchado(de(l), r.objetivo, { lugar: l.lugar })), com.length > 1 && el('p', { class: 'fraco' }, 'Each gain is for that purchase alone. To buy several together, use the Whole build tab.'));
  else if (mel.todos) out.push(el('p', {}, 'No item found beats what you wear at this price. Raise the price or try another goal.'));
  if (sem.length) out.push(el('h3', {}, 'Keep what you have'), el('table', { class: 'motivos' }, sem.map((l) => el('tr', {}, el('td', {}, l.lugar), el('td', { class: l.erro || l.motivo === 'pausa' ? 'aviso' : 'fraco' }, l.erro || SEM_ITEM[l.motivo], !!l.lidos && ` ${l.lidos} tested.`), el('td', {}, l.link && el('button', { class: 'ligacao', onclick: () => overlay.acao('abrir', l.link) }, 'See them'))))));
  if (mel.todos) out.push(verRunasParaComprar());
  return out;
}
// runas, orbes e gemas brutas são compradas dentro do jogo, sem falar com vendedor nenhum
const ondeComprar = () => el('p', { class: 'ouro' }, 'Buy it in the game, not on the trade site: talk to Ange (Kingsmarch, Act 4) or Alva (Ziggurat Encampment, Act 3) and choose Currency Exchange. It also costs a little gold.');
function copiarNome(nome) { overlay.copiarNome(nome); avisar(`Name copied: ${nome}. Search for it in the Currency Exchange.`); }
// a mesma runa no mesmo item é uma linha só, com a quantidade
function verRunasParaComprar() {
  const juntas = new Map();
  for (const x of (bld.saude?.problemas || []).flatMap((p) => p.runas || [])) { if (!(pesoDoGanho(x.da) > 0.5)) continue; const k = `${x.lugar} ${x.runa}`, j = juntas.get(k); if (j) { j.vezes++; j.orbes += +!!x.abrir; } else juntas.set(k, { ...x, vezes: 1, orbes: +!!x.abrir }); }
  if (!juntas.size) return null;
  const [lado, nome] = mel.regras.objetivo === 'vida' ? ['ehp', 'EHP'] : ['dps', 'DPS'];
  const lista = [...juntas.values()].sort((a, b) => pesoDoGanho(b.da) - pesoDoGanho(a.da)), orbe = lista.some((x) => x.orbes);
  return [el('h3', {}, 'Runes for your empty sockets'),
    lista.map((x) => el('div', { class: 'resultado' }, el('div', { class: 'lugar achado' },
      el('div', {}, el('span', { class: 'grande bom' }, x.da[lado] ? `${sinal(x.da[lado], 1)}% ${nome}` : `${sinal(x.da.ehp, 1)}% EHP`), el('b', { class: 'ouro' }, curto(x.preco))),
      el('div', {}, el('b', {}, x.lugar), ' ', el('span', { class: 'fraco' }, x.runa)), x.vezes > 1 && el('div', { class: 'fraco' }, `Fits ${x.vezes} sockets. The gain and the price are for each one.`),
      x.texto && el('div', {}, x.texto), x.orbes > 0 && el('div', { class: 'fraco' }, "Needs an Artificer's Orb to open the socket (already in the price).")),
    el('button', { class: 'abrir', title: 'Copy the name to search for it in the game', onclick: () => copiarNome(x.runa) }, 'Copy name'))),
    orbe && el('button', { class: 'ligacao', onclick: () => copiarNome("Artificer's Orb") }, "Copy Artificer's Orb"),
    ondeComprar()];
}
// ---------- busca rápida: lugar, objetivo e preço ----------
const QUERO = { dano: 'Most damage', vida: 'Most survival', ambos: 'Both', es: 'Most Energy Shield', ar: 'Most Armour', ev: 'Most Evasion', vidaMax: 'Most life', resistencias: 'Most resistances' };
const NUMERO = { es: 'Energy shield', ar: 'Armour', ev: 'Evasion', vidaMax: 'Life', resistencias: 'elemental resistance' };
const QUALQUER = 'Any slot';
async function rodarRapida(f) {
  if (mel.ocupado) return;
  mel.ocupado = true; mel.erro = null; mel.passo = { rapida: true }; desenhar();
  const r = await f();
  mel.ocupado = false; mel.passo = null; mel.aberto = null;
  if (r.erro) mel.erro = r.erro; else mel.rapida = r;
  desenhar();
}
// a Rápida trata um objetivo só; quem quer juntar vários continua na Avançada, com o lugar, o objetivo e o preço já escolhidos
const TOTAL_DO_OBJETIVO = { es: 'es', ar: 'ar', ev: 'ev', vidaMax: 'vida', resistencias: 'resistencias' };
async function combinar(lugar, objetivo) {
  const chave = TOTAL_DO_OBJETIVO[objetivo];
  Object.assign(mel, { conserto: null, verRegrasLugar: true, combinando: lugar, erro: null });
  mel.regras.objetivo = chave ? 'vida' : objetivo;
  irPara('melhorias', 'lugar'); escolherLugar(lugar);
  if (!chave) return;
  await pedirMods(lugar);
  const t = mel.mods[lugar]?.totais?.find((x) => x.chave === chave), p = (mel.prioridades[lugar] ||= { exigir: 0, mods: [] });
  if (!t || mel.lugar !== lugar) return;
  p.minimos ||= [];
  if (!p.minimos.some((m) => m.chave === chave)) p.minimos.push(minimoDe(t));
  p.ordenar ||= chave;
  guardarPrioridade();
}
const verCombinar = (l, quero) => el('p', { class: 'fraco' }, l.objetivos.lista.includes('resistencias') ? 'Want to combine things, such as Energy Shield and resistances?' : 'Want to combine things, such as damage and cast speed?', ' ',
  el('button', { class: 'ligacao', disabled: mel.ocupado ? '' : undefined, onclick: () => combinar(l.lugar, quero) }, 'Use the Advanced search'));
function verRapida(g, opcao) {
  const l = mel.equipados.lugares.find((x) => x.lugar === mel.qual), r = g.rapida ||= { lugar: '', objetivos: {} };
  if (!l && mel.qual !== QUALQUER) { mel.qual = mel.equipados.lugares.some((x) => x.lugar === r.lugar) ? r.lugar : (mel.equipados.lugares.find((x) => /^Weapon/.test(x.lugar)) || mel.equipados.lugares[0])?.lugar || QUALQUER; return verRapida(g, opcao); }
  const trocar = (f) => () => { if (mel.ocupado) return; f(); mel.erro = null; desenhar(); }, chip = (sim, nome, f) => el('button', { class: sim ? 'sim' : '', onclick: trocar(f) }, nome);
  const lista = l ? l.objetivos.lista : ['dano', 'vida', 'ambos'], quero = l ? (lista.includes(r.objetivos[l.lugar]) ? r.objetivos[l.lugar] : l.objetivos.padrao) : g.objetivo;
  const buscar = () => { if (l) { r.lugar = l.lugar; rodarRapida(() => overlay.rapida(l.lugar, { objetivo: quero, precos: g.precos, moeda: g.moeda })); } else { g.precos[g.moeda] ||= COMECO[g.moeda]; rodarTodos(g); } };
  const p = mel.passo, res = l && mel.rapida?.lugar === l.lugar && mel.rapida.objetivo === quero ? mel.rapida : null;
  return [
    el('div', { class: 'lugar rapida' },
      el('div', { class: 'chips' }, mel.equipados.lugares.map((x) => chip(x === l, x.lugar, () => { mel.qual = x.lugar; })), chip(!l, QUALQUER, () => { mel.qual = QUALQUER; })),
      el('p', { class: 'fraco' }, l ? [T('You wear: '), l.nome].join('') : 'Finds the best item for each slot. The price limit is for each item.'),
      el('div', { class: 'regra' }, el('span', {}, 'I want'), el('div', { class: 'chips' }, lista.map((o) => chip(o === quero, QUERO[o], () => { if (l) r.objetivos[l.lugar] = o; else g.objetivo = o; })))),
      el('div', { class: 'regra' }, el('span', {}, 'Pay up to'), dinheiro('rapido', g.moeda, () => g.precos[g.moeda], (v) => { g.precos[g.moeda] = v; }, !!l), el('div', { class: 'chips' }, opcao('moeda', 'exalted', 'Ex'), opcao('moeda', 'chaos', 'Chaos'), opcao('moeda', 'divine', 'Div'))),
      el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', disabled: mel.ocupado ? '' : undefined, onclick: buscar }, mel.ocupado ? 'Searching…' : l ? 'Find the best' : 'Find the best buys'), !l && p && el('button', { onclick: () => overlay.pararBuild() }, 'Stop'), el('span', { class: 'fraco' }, `Up to level ${mel.equipados.nivel}, yours.`)),
      l && verCombinar(l, quero)),
    p?.rapida ? el('p', { class: 'ouro' }, p.espera ? `Waiting for the trade site limit (${p.espera}s)…` : p.lidos ? `Testing on your build: ${p.lidos} items read…` : 'Searching the trade site…') : verPasso(),
    mel.erro && el('p', { class: 'ruim' }, mel.erro),
    l ? res && !p && verAchados(res) : verTodos(g),
  ];
}
const verPerdas = (i) => [
  i.faltam.length > 0 && el('div', { class: 'ruim' }, `Not enough: ${i.faltam.map((f) => `${T(f.nome)} (${f.falta})`).join(', ')}`),
  i.perdas.length > 0 && el('div', { class: 'aviso' }, [T('You lose: '), i.perdas.map((x) => `${T(x.nome)} ${n(x.antes)} → ${n(x.depois)}${x.chave === 'Spirit' ? '' : '%'}`).join(', ')].join('')),
];
function verAchado(i, objetivo, { lugar = null, melhor = false } = {}) {
  const lado = (v, nome) => el('span', { class: cor(v) }, `${sinal(v, 1)}% ${nome}`);
  const grande = i.muda ? [`${sinal(i.muda.dif)} ${T(NUMERO[objetivo])}`, i.muda.dif] : objetivo === 'vida' ? [`${sinal(i.ehp, 1)}% EHP`, i.ehp] : [`${sinal(i.dps, 1)}% DPS`, i.dps];
  return el('div', { class: `resultado${melhor ? ' melhor' : ''}` }, el('button', { class: 'lugar achado', title: 'Show the mods', onclick: () => { mel.aberto = mel.aberto === i ? null : i; desenhar(); } },
    el('div', {}, lugar && el('b', {}, lugar), el('span', { class: `grande ${cor(grande[1])}` }, grande[0]), el('b', { class: 'ouro' }, curto(i.preco))),
    el('div', { class: 'junto' }, el('span', { class: 'fraco' }, document.createTextNode(i.nome)), (i.muda || objetivo === 'vida') && Math.abs(i.dps) >= 0.05 && lado(i.dps, 'DPS'), (i.muda || objetivo !== 'vida') && Math.abs(i.ehp) >= 0.05 && lado(i.ehp, 'EHP')),
    verTotaisDoItem(i), verPerdas(i), i.corrompido && el('div', { class: 'fraco' }, 'Corrupted: it cannot be changed anymore.'),
    i.comRunas && el('div', { class: 'fraco' }, `With your runes and anoint: ${sinal(i.comRunas[objetivo === 'vida' ? 'ehp' : 'dps'], 1)}% ${objetivo === 'vida' ? 'EHP' : 'DPS'}`),
    (mel.aberto === i || melhor) && el('div', { class: 'mods' }, i.mods.map((m) => el('div', {}, document.createTextNode(m))))),
  el('button', { class: 'abrir', onclick: () => abrirItem(i), title: 'Open this item on the trade site' }, mel.abrindo === i.id ? '…' : 'Buy'));
}
function verAchados(r) {
  const out = [];
  if (!r.itens.length) return [el('p', { class: 'fraco' }, r.lidos ? `None of the ${r.lidos} best candidates beats your item at this price.` : 'Nothing for sale with these rules. Raise the price or the level.'), r.link && el('button', { onclick: () => overlay.acao('abrir', r.link) }, 'Open on trade site')];
  r.itens.forEach((i, k) => { if (k < 2) out.push(el('h3', {}, k ? 'Other good ones' : 'Best found')); out.push(verAchado(i, r.objetivo, { melhor: !k })); });
  out.push(el('div', { class: 'linha-botoes' }, r.faltaLer && el('button', { onclick: () => rodarRapida(overlay.maisRapida) }, 'Look further'), r.link && el('button', { onclick: () => overlay.acao('abrir', r.link) }, 'Open on trade site')),
    el('p', { class: 'fraco' }, `${r.lidos} items tested on your build, ${r.melhores} better than yours.`), r.calma && el('p', { class: 'aviso' }, 'The trade site asked for a pause, so fewer items were read. Look further in a few minutes.'));
  return out;
}
const curto = (p) => String(p || '').replace(' divine', ' div').replace(' exalted', ' ex');
const verPasso = () => { const p = mel.passo; return p && [el('p', { class: 'ouro' }, p.fase === 'calculando' ? 'Path of Building is testing the sets…' : p.lugar ? `${(p.feitos || 0) + 1} of ${p.de}: ` : 'Starting…', p.lugar && T(p.lugar), !!p.lidos && T(`, ${p.lidos} items read`)), p.espera && el('p', { class: 'fraco' }, `Waiting for the trade site limit (${p.espera}s)…`)]; };
const PORQUE = { nada: 'No mod here helps your goal.', pior: 'Nothing better within the budget.', vazio: 'Nothing for sale with these rules.', conjunto: 'Better to spend on the other slots.' };
function verConjunto(r) {
  const novos = r.linhas.map((l) => l.item).filter(Boolean), g1 = r.objetivo === 'vida' ? ['ehp', 'EHP', 'dps', 'DPS'] : ['dps', 'DPS', 'ehp', 'EHP'], par = (v) => [el('span', { class: `grande ${cor(v[g1[0]])}` }, `${sinal(v[g1[0]], 1)}% ${g1[1]}`), el('span', { class: cor(v[g1[2]]) }, `${sinal(v[g1[2]], 1)}% ${g1[3]}`)];
  const out = [el('h3', {}, 'Best set found')];
  if (!novos.length) out.push(el('p', { class: 'fraco' }, 'No item found beats what you wear within this budget.'));
  else {
    out.push(el('div', { class: 'lugar soma' }, el('div', {}, par(r.ganho), el('b', { class: 'ouro' }, r.preco)),
      r.comRunas && el('div', { class: 'fraco' }, `With your runes and anoint: ${sinal(r.comRunas[g1[0]], 1)}% ${g1[1]}`),
      r.faltam.length > 0 && el('div', { class: 'ruim' }, `Not enough: ${r.faltam.map((f) => `${T(f.nome)} (${f.falta})`).join(', ')}`),
      r.mudancas.length > 0 && el('table', {}, r.mudancas.map((m) => el('tr', {}, el('td', { class: 'fraco' }, m.nome), el('td', { class: cor(m.depois - m.antes) }, `${n(m.antes)} → ${n(m.depois)}${/Resist/.test(m.chave) ? '%' : ''}`))))));
    out.push(el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', disabled: mel.abrindo ? '' : undefined, onclick: () => abrirTodos(novos) }, mel.abrindo ? 'Opening…' : novos.length === 1 ? 'Open the link' : `Open all ${novos.length} links`)));
  }
  for (const l of r.linhas) {
    const i = l.item;
    out.push(i ? el('div', { class: 'resultado' }, el('button', { class: 'lugar achado', title: 'Show the mods', onclick: () => { mel.aberto = mel.aberto === i ? null : i; desenhar(); } },
      el('div', {}, el('b', {}, l.lugar), el('b', { class: 'ouro' }, curto(i.preco))), el('div', { class: 'fraco' }, i.nome),
      i.prioridades.length > 0 && mel.aberto !== i && el('div', { class: 'ouro' }, i.prioridades.map((x) => el('div', {}, x))),
      i.falhou && el('div', { class: 'ruim' }, i.falhou),
      mel.aberto === i && el('div', {}, i.mods.map((x) => el('div', {}, x)), el('div', { class: 'fraco' }, `Alone: ${sinal(i.sozinho.dps, 1)}% DPS, ${sinal(i.sozinho.ehp, 1)}% EHP`), l.atual && el('div', { class: 'fraco' }, `Replaces ${l.atual}`), el('div', { class: 'fraco' }, `Seller: ${i.vendedor}`))),
    el('button', { class: 'abrir', title: 'Open this item on the trade site', onclick: () => abrirItem(i) }, mel.abrindo === i.id ? '…' : 'Buy'))
      : el('div', { class: 'lugar fica' }, el('div', {}, el('b', {}, l.lugar), el('span', { class: 'fraco' }, 'Keep yours')), el('div', { class: l.erro ? 'ruim' : 'fraco' }, l.erro || PORQUE[l.motivo] || ''), l.link && el('button', { class: 'ligacao', onclick: () => overlay.acao('abrir', l.link) }, 'Open this search')));
  }
  if (r.faltou) out.push(el('p', { class: 'fraco' }, `Stopped early: ${r.faltou} slots were not searched.`));
  return out;
}
function verMelhorias() {
  if (est.config.pob === false) return el('p', {}, 'Turn on Path of Building in Settings to use this tab.');
  if (!mel.equipados) return [el('p', { class: mel.erro ? 'ruim' : 'fraco' }, mel.erro || 'Reading your build…'), mel.erro && el('div', { class: 'linha-botoes' }, el('button', { onclick: pedirEquipados }, 'Try again'))];
  const g = mel.regras, nivel = g.nivel || mel.equipados.nivel, opcao = (campo, valor, nome) => el('button', { class: g[campo] === valor ? 'sim' : '', onclick: () => { g[campo] = valor; desenhar(); } }, nome);
  if (abaDe('melhorias') === 'rapida') return [verIdade(), verRapida(g, opcao)];
  if (abaDe('melhorias') === 'inteira') return [verIdade(), verBuild(g, nivel, opcao)];
  const usado = mel.equipados.lugares.find((l) => l.lugar === mel.lugar), prontos = mel.r?.lugar === mel.lugar && !mel.verRegrasLugar;
  const out = prontos ? [verIdade(), verLugares(), el('div', { class: 'linha-botoes' }, el('button', { onclick: () => { mel.verRegrasLugar = true; desenhar(); } }, 'Change the rules')), consertando() && el('p', { class: 'ouro' }, consertando().mods.map((m) => comValor(m, `≥ ${n(m.min, 0)}`)).join(', '))] : [
    verIdade(), verLugares(),
    usado ? el('p', {}, 'Better than ', el('b', {}, usado.nome)) : el('p', { class: 'fraco' }, 'No equipped item found in this build.'),
    usado && mel.combinando === mel.lugar && el('p', { class: 'ouro' }, 'Click everything the item must have, set the lowest value of each one, then click Find better items.'),
    usado && el('div', { class: 'lugar prioridade' }, verPrioridades()),
    el('div', { class: 'regra' }, el('span', {}, 'Improve'), el('div', { class: 'chips' }, opcao('objetivo', 'dano', 'Damage'), opcao('objetivo', 'vida', 'Survival'), opcao('objetivo', 'ambos', 'Both'))),
    nivelMaximo(g, nivel),
    el('div', { class: 'regra' }, el('span', {}, 'Max price'), dinheiro('preco', g.moeda, () => g.precos[g.moeda], (v) => { g.precos[g.moeda] = v; })),
    el('div', { class: 'regra' }, el('span', {}, 'Currency'), el('div', { class: 'chips', title: 'The limit counts items listed in any currency, at the exchange rate' }, opcao('moeda', 'chaos', 'Chaos'), opcao('moeda', 'exalted', 'Exalted'), opcao('moeda', 'divine', 'Divine'))),
    el('div', { class: 'regra' }, el('span', {}, 'Check first'), el('div', { class: 'chips' }, opcao('ordem', 'caro', 'Near max price'), opcao('ordem', 'barato', 'Cheapest'))),
    el('button', { class: 'caixa', onclick: () => { g.semPerderVida = !g.semPerderVida; desenhar(); } }, `${g.semPerderVida ? '☑' : '☐'} Hide items that lower my Effective HP`),
    usado && el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', onclick: buscarNoLugar }, mel.ocupado ? 'Searching…' : 'Find better items'), el('button', { onclick: pedirEquipados, title: 'Read the saved build again' }, 'Reload build')),
  ];
  if (mel.erro) out.push(el('p', { class: 'ruim' }, mel.erro));
  const r = mel.r;
  if (!prontos) return r?.lugar === mel.lugar ? [...out, el('button', { onclick: () => { mel.verRegrasLugar = false; desenhar(); } }, 'Back to the results')] : out;
  out.push(r.primeiro ? el('h3', {}, [T(r.lugar), ': ', T('Highest: '), T(TOTAL[r.primeiro]), ' ', T(`(${n(r.total)} found)`)].join('')) : el('h3', {}, `${r.lugar}: ${r.melhores} better out of ${r.lidos} checked (${n(r.total)} found)`));
  if (!r.itens.length) out.push(el('p', { class: 'fraco' }, r.total ? 'None of these beats your item. Check more, or change the rules.' : r.marcou ? 'Nothing for sale with these priorities. Ask for fewer mods or lower values, or raise the price or the level.' : 'Nothing for sale with these rules. Raise the price or the level.'));
  if (r.ignoradas.length) out.push(el('p', { class: 'ruim' }, `Left out, this slot cannot have it: ${r.ignoradas.join(', ')}`));
  const g1 = r.objetivo === 'vida' ? ['ehp', 'EHP', 'dps', 'DPS'] : ['dps', 'DPS', 'ehp', 'EHP'];
  for (const i of r.itens) out.push(el('div', { class: 'resultado' }, el('button', { class: 'lugar achado', onclick: () => { mel.aberto = mel.aberto === i ? null : i; desenhar(); }, title: 'Show the mods' },
    el('div', {}, el('span', { class: `grande ${cor(i[g1[0]])}` }, `${sinal(i[g1[0]], 1)}% ${g1[1]}`), el('span', { class: cor(i[g1[2]]) }, `${sinal(i[g1[2]], 1)}% ${g1[3]}`), el('b', { class: 'ouro' }, curto(i.preco))),
    el('div', { class: 'fraco' }, i.nome),
    verTotaisDoItem(i),
    i.prioridades.length > 0 && el('div', { class: 'ouro' }, i.prioridades.map((m) => el('div', {}, m))),
    i.comRunas && el('div', { class: 'fraco' }, `With your runes and anoint: ${sinal(i.comRunas[g1[0]], 1)}% ${g1[1]}${i.comRunas.encaixes > 0 ? `, sockets to add: ${i.comRunas.encaixes}` : ''}`),
    i.faltam.length > 0 && el('div', { class: 'ruim' }, `Not enough: ${i.faltam.map((f) => `${T(f.nome)} (${f.falta})`).join(', ')}`),
    mel.aberto === i && el('div', {}, i.mods.map((m) => el('div', {}, m)), el('div', { class: 'fraco' }, `Seller: ${i.vendedor}`))),
    el('button', { class: 'abrir', onclick: () => abrirItem(i), title: 'Open this item on the trade site' }, mel.abrindo === i.id ? '…' : 'Buy')));
  if (r.soComRunas) out.push(el('p', { class: 'fraco' }, `${r.soComRunas} more would only win with your runes and anoint.`));
  out.push(el('div', { class: 'linha-botoes' }, r.faltaLer > 0 && el('button', { onclick: () => rodarMelhorias(overlay.mais) }, mel.ocupado ? 'Checking…' : `Check ${Math.min(20, r.faltaLer)} more`), el('button', { onclick: () => overlay.acao('abrir', r.link) }, 'Open on trade site')));
  if (r.linkPesos) out.push(el('h3', {}, 'Sharper search, needs your login on the trade site'), el('div', { class: 'linha-botoes' }, el('button', { onclick: () => overlay.acao('abrir', r.linkPesos) }, 'Open weighted search'), el('button', { onclick: () => overlay.acao('copiado'), title: 'Copy an item on the trade site, then click here' }, 'Check copied item')));
  const h = r.restam.segundos, j = h >= 3600 ? `${n(h / 3600)}h` : `${n(h / 60)} min`;
  out.push(el('p', { class: 'fraco' }, `The big number is the item as sold, without your runes. About ${r.restam.restam} searches left in this ${j} window.${r.sairam ? ` ${r.sairam} items could not be calculated.` : ''}`));
  return out;
}

// ---------- aba Campaign ----------
// quantos pontos de passiva você tem, contando os livres, e quantos deveria ter até aqui
function contaDePontos(p) {
  const conta = p.doNivel ? `${p.doNivel} from levels and ${p.tem} from quests` : `${p.tem} from quests`;
  if (!p.faltam) return el('p', { class: 'bom' }, `Passive points: you have all ${p.doNivel + p.tem} up to here (${conta}).`);
  if (p.velha) return el('p', { class: 'aviso' }, 'You marked quests that give points after the last tree reading. Read the tree again to check them.');
  return el('div', { class: 'faltou quadro' }, el('b', {}, `${p.faltam} passive points missing`), el('p', {}, `You should have ${p.doNivel + p.deve} and you have ${p.doNivel + p.tem} (${conta}).`),
    el('p', {}, p.onde.length * 2 <= p.faltam ? 'They come from:' : 'They come from some of these:', ` ${p.onde.map((o) => `${o.nome} (${T(`Act ${o.ato}`)})`).join(', ')}.`));
}
let verFeitas = false, atoAberto = null; // ato escolhido nas barras; null = o ato em que você está
// O registro do jogo também mostra quem está no seu grupo: diz de quem são estas marcas e deixa corrigir
let trocandoPersonagem = false;
function quemJoga(c) {
  const dizer = (p, sim) => () => { trocandoPersonagem = false; overlay.acao('personagem', { chave: p.chave, sim }); }, outros = c.personagens.filter((p) => !p.aqui), novo = c.personagens.find((p) => p.perguntar);
  const nome = (p) => `${p.nome}, level ${p.nivel}`;
  if (novo) return el('div', { class: 'quem' }, el('p', {}, 'Is this character yours? ', el('b', {}, nome(novo))), el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', onclick: dizer(novo, true) }, 'Yes, it is mine'), el('button', { onclick: dizer(novo, false) }, 'No, it is someone else')));
  if (!c.personagem && !outros.length) return null;
  return [el('p', { class: 'fraco' }, c.personagem ? `Character: ${c.personagem}` : 'Character not identified yet.', outros.length > 0 && [' ', el('button', { class: 'ligacao', onclick: () => { trocandoPersonagem = !trocandoPersonagem; desenhar(); } }, 'Change')]),
    trocandoPersonagem && el('div', { class: 'linha-botoes' }, outros.slice(0, 8).map((p) => el('button', { onclick: dizer(p, true) }, nome(p))))];
}
function verCampanha() {
  const c = est.campanha;
  if (!c) return el('p', { class: 'fraco' }, 'Waiting for the game…');
  const a = c.area, passos = (x) => (x.passos ? el('ol', {}, x.passos.map((p) => el('li', {}, p))) : x.fazer && el('p', {}, x.fazer));
  const nome = (x) => `${x.nome}${x.opcional ? ' (optional)' : ''}`;
  const area = (x) => el('button', { class: `area${x.feita ? ' feita' : ''}${x.aqui ? ' aqui' : ''}`, onclick: () => overlay.acao('marcar', x.id), title: x.feita ? 'Click to unmark' : 'Mark as done' }, el('i', {}, x.feita ? '✓' : ''), el('span', {}, nome(x), x.premio && el('em', {}, x.premio)));
  const jaFeita = (p) => p && el('p', { class: ['contra', 'negada', 'longe'].includes(p.tipo) ? 'faltou' : 'jafeita' }, p.tipo === 'longe' ? (p.ato ? `Not done yet: you have not reached Act ${p.ato}.` : `Not done yet: the game has no record of you in ${p.nome}.`) : p.tipo === 'negada' ? 'Not finished: the tree shows that you did not get this reward.' : p.tipo === 'contra' ? 'The last tree reading did not show this reward. If you just got it, read the tree again.' : p.tipo === 'arvore' ? 'Quest already finished: its reward is in your passive tree.' : p.tipo === 'area' ? `Quest probably finished: you already reached ${p.nome}.` : 'You unmarked this quest. Click to mark it again.');
  // o que falta: o que fazer, onde fica e o que você ganha
  const tarefa = (x, ato) => el('button', { class: `tarefa${x.aqui ? ' aqui' : ''}`, onclick: () => overlay.acao('marcar', x.id), title: x.feita ? 'Click to unmark' : 'Mark as done' }, el('i', {}, x.feita ? '✓' : ''),
    el('div', {}, el('b', {}, nome(x), ato && el('small', {}, `Act ${x.ato}`)), jaFeita(x.prova), x.onde && el('p', { class: 'fraco' }, x.onde), passos(x), x.nota && el('p', { class: 'fraco' }, x.nota), x.premio && el('em', {}, x.premio)));
  const out = [el('h2', {}, a ? a.nome : 'Campaign', el('small', {}, a ? `Act ${c.ato} · area level ${a.nivel}${c.nivel ? ` · you are ${c.nivel}` : ''}` : 'Enter an area to follow the guide.'))];
  out.push(quemJoga(c), botaoLerArvore());
  out.push(el('div', { class: 'atos' }, c.atos.map((x) => el('button', { class: `ato${x.ato === (atoAberto || c.ato) ? ' sim' : ''}`, onclick: () => { atoAberto = x.ato === c.ato ? null : x.ato; desenhar(); }, title: x.faltam ? `${x.faltam} permanent rewards missing` : 'No permanent reward missing' },
    el('span', {}, `Act ${x.ato}`), el('b', { class: x.pct === 100 ? 'bom' : '' }, `${x.pct}%`), el('progress', { max: 100, value: x.pct })))));
  if (a) out.push(el('div', { class: 'guia' }, passos(a)));
  if (a?.chefe && !a.passos) out.push(el('p', { class: 'fraco' }, `Boss: ${a.chefe}`));
  if (a?.premio) out.push(el('p', { class: 'bom' }, `Reward: ${a.premio}`));
  if (c.proxima && a) out.push(el('p', { class: 'fraco' }, `Next: ${c.proxima.nome}`));
  if (est.missoes.length) out.push(el('h3', {}, 'Quests on screen'), est.missoes.map((m) => el('p', {}, m.texto, el('span', { class: 'fraco' }, ` · ${m.nome}`))));
  if (est.passivas) {
    const p = est.passivas;
    if (p.arrastar) out.push(el('p', { class: 'aviso' }, 'The tree is open, but the circle in the middle, with the campaign icons, is off the screen.', ' ', p.arrastar));
    else out.push(el('h3', {}, `Passive tree: ${p.feitas} permanent bonuses done`));
    if (p.livres > 0) out.push(el('p', { class: 'aviso' }, `${p.livres} points not spent yet. See “Where to put my points” on Home.`));
    if (p.semVer.length && !p.arrastar) out.push(el('p', { class: 'fraco' }, `I could not tell if you have: ${p.semVer.join(', ')}. Move the tree a little and click again, or look at the icons and mark them here.`));
  }
  const aberto = c.atos.find((x) => x.ato === atoAberto) || c.atos.find((x) => x.ato === c.ato), conta = (x) => !x.opcional || x.premio;
  if (c.pontos) out.push(contaDePontos(c.pontos));
  const duvida = c.atos.flatMap((x) => x.lista).filter((x) => x.feita && x.prova);
  if (duvida.length) out.push(el('h3', {}, 'Marked, but not done yet'), duvida.map((x) => tarefa(x, true)));
  const falta = aberto.lista.filter((x) => !x.feita && conta(x)), extras = aberto.lista.filter((x) => !x.feita && !conta(x)), feitas = aberto.lista.filter((x) => x.feita && !x.prova);
  if (c.faltando.length && !atoAberto) out.push(el('h3', {}, 'Still missing in earlier acts (click to mark as done)'), c.faltando.map((x) => tarefa(x, true)));
  out.push(falta.length ? el('h3', {}, `Missing in Act ${aberto.ato}: ${falta.length} (click to mark as done)`) : el('p', { class: 'bom' }, `Nothing missing in Act ${aberto.ato}.`), falta.map((x) => tarefa(x)));
  if (extras.length) out.push(el('h3', {}, 'Optional, no permanent reward'), extras.map((x) => tarefa(x)));
  if (feitas.length) out.push(el('h3', { class: 'feitas' }, el('span', {}, `Done in Act ${aberto.ato}: ${feitas.length}`), el('button', { onclick: () => { verFeitas = !verFeitas; desenhar(); } }, verFeitas ? 'Hide' : 'Show')), verFeitas && feitas.map(area));
  return out;
}

// ---------- desenho ----------
function desenhar() {
  desenharIcone(); vestirTamanho();
  $('painel').classList.toggle('movendo', !!est.config.movendo);
  document.querySelectorAll('nav [data-aba]').forEach((b) => b.classList.toggle('sim', b.dataset.aba === (est.aba === 'tabela' ? 'inicio' : est.aba)));
  const solta = telaSolta(), abas = !solta && !faltaPreparo() && ABAS[est.aba]; $('abas').hidden = !abas && !solta;
  if (solta) $('abas').replaceChildren(el('button', { class: 'voltar', onclick: () => irPara(...(est.volta || ['inicio'])) }, '‹ Back'), el('b', {}, TELAS[solta]));
  else $('abas').replaceChildren(...Object.entries(abas || {}).map(([k, nome]) => el('button', { class: abaDe(est.aba) === k ? 'sim' : '', onclick: () => irPara(est.aba, k) }, nome)));
  const m = est.calculo, rot = { abrindo: 'Path of Building: starting…', 'lendo-build': `Loading ${m.nome || 'build'}…`, pronto: m.nome ? idadeDaBuild() : 'Path of Building ready', 'sem-build': 'No build saved in PoB', erro: m.erro, parado: '' };
  $('motor').textContent = est.config.pob === false ? T('Prices only') : faltaPreparo() ? T('Prices are working') : T(rot[m.fase] || '');
  $('motor').title = T(m.erro || '');
  $('motor').className = faltaPreparo() ? '' : m.fase === 'erro' ? 'ruim' : m.fase === 'pronto' && buildVelha() ? 'ouro' : '';
  const rolagem = $('corpo').scrollTop, naLista = document.querySelector('.lista')?.scrollTop;
  $('corpo').replaceChildren(...[est.versaoNova && el('button', { class: 'forte versao', onclick: () => overlay.acao('reiniciar') }, `Version ${est.versaoNova} is installed. Restart now`), avisoNovidade(), est.marca && el('button', { class: 'forte tirar-marca', onclick: () => overlay.acao('tirarMarca') }, 'Remove the mark from the game tree'), ({ preparo: telaPreparo, inicio: verInicio, item: verItem, build: () => verBuildInteira(), melhorias: verMelhorias, tabela: verTabela, campanha: verCampanha }[faltaPreparo() && ['build', 'melhorias'].includes(est.aba) ? 'preparo' : est.aba] || verItem)()].flat(9).filter((x) => x != null && x !== false));
  $('corpo').scrollTop = rolagem; if (naLista) { const l = document.querySelector('.lista'); if (l) l.scrollTop = naLista; }
  medir();
}
let sumir;
function mostraAviso(v) { $('aviso').hidden = !v; $('motor').hidden = v; document.querySelector('footer').classList.toggle('avisando', v); }
function avisar(t) {
  if (est.icone) { cartao('aviso', t, '', 6); return; }
  $('aviso').textContent = T(t); mostraAviso(true); clearTimeout(sumir); sumir = setTimeout(() => mostraAviso(false), 6000);
}

// Versão nova do overlay: um botão no alto de todas as telas. "Later" esconde até abrir de novo.
function avisoNovidade() {
  const e = est.novidade || {}, andando = ['baixando', 'trocando', 'instalada'].includes(e.fase);
  if (andando) return el('p', { class: 'fraco' }, e.texto);
  if (est.depois || !['disponivel', 'completa'].includes(e.fase)) return null;
  return el('div', { class: 'novidade' }, el('button', { class: 'forte', title: e.texto, onclick: () => overlay.acao('instalarVersao') }, e.fase === 'completa' ? `Version ${e.nova} is out. Open the download page` : `Update to version ${e.nova} and restart`),
    el('button', { onclick: () => { est.depois = true; desenhar(); } }, 'Later'));
}

// ---------- bolinha ----------
// est.icone: true = só a bolinha. est.sozinho: segundos até o painel que abriu sozinho voltar a ser bolinha (0 = você abriu, fica).
const ESPERA = 25, cartoes = new Map(); // nome -> { titulo, texto, resta, clicar }
function cartao(nome, titulo, texto, resta, clicar = () => {}) { cartoes.delete(nome); cartoes.set(nome, { titulo, texto, resta, clicar }); desenharIcone(); }
function desenharIcone() {
  $('icone').hidden = !est.icone; $('painel').hidden = !!est.icone;
  $('icone').className = est.config.lado || '';
  const c = est.campanha, pct = c?.atos.find((a) => a.ato === c.ato)?.pct ?? 0, erro = est.calculo.fase === 'erro' && !faltaPreparo();
  $('quanto').textContent = c ? `${pct}%` : ''; $('qualAto').textContent = c ? T(`Act ${c.ato}`) : '';
  document.querySelector('#bola .volta').style.strokeDasharray = `${pct} 100`;
  $('bola').className = erro ? 'erro' : '';
  $('bola').title = T(erro ? est.calculo.erro : `Act ${c?.ato || 1}: ${pct}% done. Click to open, hold and drag to move.`);
  $('cartoes').replaceChildren(...[...cartoes].map(([nome, x]) => el('button', { class: 'cartao', onclick: () => { cartoes.delete(nome); x.clicar(); desenharIcone(); } }, el('b', {}, x.titulo), x.texto)));
}
function mostrarIcone(v, sozinho = 0) {
  est.sozinho = v ? 0 : sozinho;
  if (!!est.icone === v) return;
  est.icone = v;
  if (v) { sobre = false; overlay.mouse(false); $('aviso').hidden = true; $('motor').hidden = false; } else { cartoes.clear(); abrirAba(); }
  desenhar();
}
// chegou algo para ver (preço, missões): abre o painel, e ele volta a ser bolinha depois
const abrirSozinho = () => { if (est.icone || est.sozinho) mostrarIcone(false, ESPERA); };
let atoVisto = null;
function faltas(c) { // no começo e a cada ato novo, lembra das recompensas permanentes que ficaram para trás
  if (!c || c.ato === atoVisto) return;
  atoVisto = c.ato;
  if (!c.faltando.length) { cartoes.delete('faltas'); return; }
  const atos = [...new Set(c.faltando.map((f) => f.ato))], q = c.faltando.length;
  cartao('faltas', q === 1 ? `1 reward missing in Act ${atos[0]}` : atos.length === 1 ? `${q} rewards missing in Act ${atos[0]}` : `${q} rewards missing in earlier acts`, 'Click to see where.', 12, () => { est.aba = 'campanha'; atoAberto = atos[atos.length - 1]; mostrarIcone(false); });
}
setInterval(() => { // o tempo dos avisos só corre com o jogo na frente, para você não perder nenhum
  if (!est.jogo) return;
  let mudou = false;
  for (const [nome, x] of cartoes) if (--x.resta <= 0) { cartoes.delete(nome); mudou = true; }
  if (mudou) desenharIcone();
  if (est.sozinho && !sobre && --est.sozinho === 0) mostrarIcone(true);
}, 1000);
// O mouse só é do painel em cima dele mesmo quando há algo para clicar; no resto, passa para o jogo.
let sobre = false;
document.addEventListener('mousemove', (e) => { const s = !!e.target.closest?.('button, #painel'); if (s && est.sozinho) est.sozinho = ESPERA; if (s !== sobre) { sobre = s; overlay.mouse(s); } });
document.addEventListener('mouseleave', () => { sobre = false; overlay.mouse(false); });
const olheiro = new ResizeObserver(() => medir()); olheiro.observe($('painel')); olheiro.observe($('icone'));
window.addEventListener('resize', () => medir()); // com a barra de rolagem o texto quebra em mais linhas: mede de novo quando ela some
function vestirTamanho() { const p = $('painel').style; p.width = `${est.config.largura}px`; p.height = est.config.altura ? '100vh' : ''; $('canto').className = est.config.lado || ''; }
overlay.ouvir('medida', (m) => { Object.assign(est.config, m); vestirTamanho(); medir(); });
const LETRAS = [0.85, 1, 1.2, 1.45, 1.7];
const mudarLetra = (d) => () => { const z = est.config.zoom, i = LETRAS.findIndex((x) => x >= z - 0.01); overlay.salvar({ painel: { zoom: LETRAS[Math.min(LETRAS.length - 1, Math.max(0, (i < 0 ? LETRAS.length - 1 : i) + d))] } }); };
$('menor').addEventListener('click', mudarLetra(-1)); $('maior').addEventListener('click', mudarLetra(1));
function medir() { // o tamanho que o painel quer ter, mesmo quando a janela ainda está menor
  if (est.icone === undefined) return;
  // o texto e o trilho encolhem com a janela: conta o que cada lado quer, sem somar os dois
  const meio = $('meio'), quer = Math.max(338, meio.querySelector('nav').scrollHeight, $('abas').offsetHeight + $('corpo').scrollHeight + 1);
  if (est.icone) overlay.tamanho($('icone').offsetWidth, $('icone').offsetHeight, 76);
  else overlay.tamanho(est.config.largura, est.config.altura || $('painel').offsetHeight - meio.clientHeight + quer, 76);
}
const depois = (f) => (d) => { f(d); desenhar(); };

function abrirAba() { if (faltaPreparo()) verPreparo(); if (est.aba === 'tabela' && !est.tabela) pedirTabela(est.tipo); if (est.aba === 'melhorias' && !mel.equipados) pedirEquipados(); if (est.aba === 'build') abrirBuild(); }
document.querySelectorAll('nav [data-aba]').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.aba)));
// segurar e arrastar move; na bolinha, soltar no mesmo lugar é o clique que abre o painel
function arrastavel(quem, clique, acao = 'arrastar') {
  quem.addEventListener('pointerdown', (e) => {
    if (e.button || (quem === $('topo') && (e.target.closest('button') || est.config.movendo))) return;
    const { screenX: x, screenY: y } = e; let moveu = false;
    const olhar = (m) => {
      moveu ||= Math.hypot(m.screenX - x, m.screenY - y) >= 4;
      if (m.type === 'pointermove' && !(m.buttons & 1) && quem.hasPointerCapture(m.pointerId)) quem.releasePointerCapture(m.pointerId); // o aviso de que o botão soltou se perdeu
    };
    quem.setPointerCapture(e.pointerId); overlay.acao(acao, true);
    quem.addEventListener('pointermove', olhar);
    quem.addEventListener('lostpointercapture', (f) => { quem.removeEventListener('pointermove', olhar); olhar(f); overlay.acao(acao, false); if (!moveu) clique?.(); }, { once: true });
  });
}
arrastavel($('canto'), null, 'esticar'); $('canto').addEventListener('dblclick', () => overlay.acao('tamanhoAutomatico')); arrastavel($('topo')); arrastavel($('bola'), () => mostrarIcone(false));
$('bola').addEventListener('click', (e) => { if (!e.detail) mostrarIcone(false); }); // pelo teclado
$('painel').addEventListener('pointerdown', () => { est.sozinho = 0; }); // mexeu no painel: ele fica aberto
document.querySelectorAll('[data-acao]').forEach((b) => b.addEventListener('click', () => (b.dataset.acao === 'recolher' ? mostrarIcone(true) : overlay.acao(b.dataset.acao))));
overlay.ouvir('config', depois((c) => { const primeira = !est.config.categorias; est.config = c; usarIdioma(c.idioma); traduzirPagina(document.querySelector('header')); traduzirPagina(document.querySelector('nav')); if (!primeira) return;
  est.jogo = c.jogo; est.icone = !!c.icone;
  if (est.icone) cartao('dica', 'The overlay is on', 'Click the icon to open it. Hold and drag to move.', 8); else abrirAba();
}));
overlay.ouvir('icone', () => mostrarIcone(!est.icone));
overlay.ouvir('novidade', depois((e) => {
  const antes = est.novidade?.fase; est.novidade = e;
  if (e.fase === antes) return;
  if (e.fase === 'verificando') return; // o cartão aparece uma vez por versão, não a cada verificação
  if (['disponivel', 'completa'].includes(e.fase)) { if (est.avisada === e.nova) return; est.avisada = e.nova; cartao('novidade', e.texto, e.fase === 'completa' ? 'Click to open the download page.' : 'Click to update and restart.', 60, () => overlay.acao('instalarVersao')); }
  else { cartoes.delete('novidade'); desenharIcone(); }
}));
overlay.ouvir('versaoNova', depois((v) => { est.versaoNova = v; cartao('versao', `Version ${v} is installed`, 'Click to restart the overlay.', Infinity, () => overlay.acao('reiniciar')); }));
overlay.ouvir('marcaLigada', depois((v) => { est.marca = v; if (v) cartao('marca', 'Tree mark on', 'Click to remove it.', Infinity, () => overlay.acao('tirarMarca')); else { cartoes.delete('marca'); desenharIcone(); } }));
overlay.ouvir('jogo', (v) => { est.jogo = v; });
overlay.ouvir('calculo', depois((c) => {
  const chave = c.nome && [c.nome, c.em, c.rev, c.resumo?.nivel].join(), outra = c.fase === 'pronto' && c.nome && chave !== mel.build;
  est.calculo = c;
  if (outra) { const tinha = mel.build; mel.build = chave; if (tinha) { mel.equipados = null; mel.r = null; mel.rapida = null; mel.conjunto = null; mel.todos = null; } outraBuild(); if (est.aba === 'melhorias') pedirEquipados(); else if (est.aba === 'build') abrirBuild(); }
}));
overlay.ouvir('campanha', depois((c) => { est.campanha = c; faltas(c); }));
overlay.ouvir('passivas', depois((p) => { est.passivas = p; est.aba = 'campanha'; abrirSozinho(); }));
overlay.ouvir('missoes', depois((m) => { est.missoes = m; est.aba = 'campanha'; abrirSozinho(); }));
overlay.ouvir('item', depois((i) => { Object.assign(est, { item: i, preco: null, conta: null, filtros: null, tela: null, valores: null, aba: 'item' }); abrirSozinho(); }));
overlay.ouvir('preco', depois((p) => { if (p.vez === est.item?.vez) { est.preco = p; est.filtros = null; } }));
overlay.ouvir('conta', depois((c) => { if (c.vez === est.item?.vez) { est.conta = c; pedirValores(); } }));
overlay.ouvir('tela', depois((t) => { mostraAviso(false); est.tela = t; if (t.itens.length) { est.aba = 'item'; est.item = null; abrirSozinho(); } }));
overlay.ouvir('aviso', depois(avisar));
