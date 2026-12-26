// Build > Follow: a build de outra pessoa, por etapas, e o que falta no seu personagem para chegar nela (nucleo/guia.js).
'use strict';
/* global est, el, T, desenhar, avisar, irPara, overlay, acao, bld, mel, escolherLugar, ondeComprar */
const gui = { dados: null, erro: null, lendo: false, parte: 'arvore', aberto: null, todos: false, precos: {} };
let vezDoGuia = 0;
async function pedirGuia() {
  const vez = ++vezDoGuia; gui.lendo = true; desenhar();
  const r = await overlay.guia();
  if (vez !== vezDoGuia) return;
  gui.lendo = false; gui.erro = r.erro || null; if (!r.erro) gui.dados = r;
  desenhar();
}
function abrirSeguir() { if (!gui.dados && !gui.lendo) pedirGuia(); }
function guiaMudou() { gui.dados = null; gui.precos = {}; if (est.aba === 'build' && est.sub.build === 'guia') pedirGuia(); } // build salva de novo ou árvore lida
async function seguirCopiado() {
  if (gui.abrindo) return;
  gui.abrindo = true; gui.erro = null; desenhar();
  const r = await overlay.seguir();
  gui.abrindo = false;
  if (r.erro) { gui.erro = r.erro; desenhar(); return; }
  Object.assign(gui, { dados: null, parte: 'arvore', aberto: null, todos: false, precos: {} }); pedirGuia();
}
async function escolherEtapa(i) { Object.assign(gui, { aberto: null, todos: false, precos: {} }); await overlay.etapaDoGuia(i); pedirGuia(); }
const botaoSeguir = (outro) => el('button', { class: outro ? '' : 'forte', disabled: gui.abrindo ? '' : undefined, onclick: seguirCopiado }, gui.abrindo ? 'Reading the build…' : outro ? 'Follow another link I copied' : 'Follow the link I copied');

// ---------- passivas ----------
const caminhoDoPasso = (p) => p.caminho.map((c, i) => ({ x: c.x, y: c.y, grande: p.notavel && i === p.caminho.length - 1 }));
const NA_MARCA = 8; // mais do que isto vira um emaranhado em cima da árvore
function marcarPasso(passos, p) { const i = passos.indexOf(p); if (i < NA_MARCA) overlay.mostrarNaArvore(p.nome, passos.slice(0, NA_MARCA).map(caminhoDoPasso), i); else overlay.mostrarNaArvore(p.nome, [caminhoDoPasso(p)], 0); }
function verPassoDoGuia(p, i, passos, chave) {
  const id = `${chave}${p.id}`;
  return [el('button', { class: `problema ponto${p.notavel ? ' notavel' : ''}`, title: 'Show on the game tree', onclick: () => { const abrir = gui.aberto !== id; gui.aberto = abrir ? id : null; desenhar(); if (abrir) marcarPasso(passos, p); } },
    el('b', {}, `${i + 1}. `, p.nome, el('small', { class: 'fraco' }, p.pontos === 1 ? '1 point' : `${p.pontos} points`)), el('span', {}, p.solto ? 'far' : '')),
  gui.aberto === id && el('div', { class: 'detalhe' }, p.textos.map((t) => el('div', {}, t)),
    p.solto && el('p', { class: 'aviso' }, 'This one does not touch your tree: the guide reaches it with a jewel, or by a path you do not have yet.'),
    el('p', { class: 'fraco' }, 'The name is copied: you can also paste it in the search box of the game tree (Ctrl+V).'),
    el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', onclick: () => marcarPasso(passos, p) }, 'Show it again in the game')))];
}
function verPassos(passos, chave) {
  const mostrar = gui.todos ? passos : passos.slice(0, NA_MARCA);
  return [mostrar.map((p, i) => verPassoDoGuia(p, i, passos, chave)), passos.length > mostrar.length && el('button', { class: 'ligacao', onclick: () => { gui.todos = true; desenhar(); } }, `Show the other ${passos.length - mostrar.length}`)];
}
function verPassivasDoGuia(d) {
  const a = d.arvore;
  if (!a) return el('p', { class: 'aviso' }, d.falha || 'This stage has no passive tree.');
  const out = [];
  if (!a.total) out.push(el('p', { class: 'fraco' }, 'This stage has no passive tree.'));
  else if (!a.passos.length) out.push(el('p', { class: 'bom' }, 'You have every point of this stage.'));
  else {
    out.push(el('p', { class: 'fraco' }, 'In this order. Click one to see it on the game tree.'), verPassos(a.passos, 'a'));
    if (a.passos.length > 1) out.push(el('div', { class: 'linha-botoes' }, el('button', { onclick: () => overlay.mostrarNaArvore(a.passos[0].nome, a.passos.slice(0, NA_MARCA).map(caminhoDoPasso)) }, 'Show the next ones in the game')));
  }
  if (d.ascendencia?.passos.length) out.push(el('h3', {}, 'Ascendancy'), d.ascendencia.passos.map((p, i) => el('p', {}, `${i + 1}. `, el('b', {}, p.nome), p.textos.length > 0 && p.textos.join('; ').length < 200 && el('small', { class: 'efeito' }, p.textos.join('; ')))));
  (d.armas || []).forEach((w, i) => { if (w.passos.length) out.push(el('h3', {}, `Weapon set ${i + 1}: ${w.total - w.tem} points missing`), w.passos.slice(0, 8).map((p) => el('p', {}, p.nome, el('small', { class: 'fraco' }, ' ', p.pontos === 1 ? '1 point' : `${p.pontos} points`)))); });
  if (a.sobram.length) {
    const nomes = [...new Set(a.sobram.filter((x) => x.notavel).map((x) => x.nome))];
    out.push(el('h3', {}, a.sobram.length === 1 ? '1 point the guide does not use' : `${a.sobram.length} points the guide does not use`), nomes.length > 0 && el('p', {}, nomes.join(', ')), el('p', { class: 'fraco' }, 'You can refund them later, or keep them until you reach the rest.'));
  }
  if (d.comparado) out.push(el('p', { class: 'fraco' }, d.daTela ? 'Points read from the game.' : 'Uses the tree of your saved build. Open the tree in the game (P) and read it to be sure.'), el('div', { class: 'linha-botoes' }, el('button', { onclick: () => overlay.acao('lerPontos') }, 'Read my points from the game')));
  return out;
}
// ---------- gemas ----------
function verGemasDoGuia(d) {
  if (!d.gemas.length) return el('p', { class: 'fraco' }, 'This stage has no gems.');
  const pronta = (g) => g.tem && !g.suportes.some((s) => s.falta), falta = d.gemas.filter((g) => !pronta(g)), ok = d.gemas.filter(pronta);
  return [
    falta.map((g) => el('div', { class: 'lugar' }, el('div', { class: 'titulo' }, el('b', { class: g.tem ? '' : 'ouro' }, g.nome), el('span', { class: g.tem ? 'fraco' : 'ouro' }, !d.comparado ? '' : g.tem ? 'you have it' : 'missing')),
      g.suportes.length > 0 && el('p', {}, g.suportes.map((s, i) => [i > 0 && ', ', el('span', { class: !d.comparado ? '' : s.falta ? 'ouro' : 'bom' }, s.nome, s.melhorar && [' ', '(yours is a lower tier)'].map(T).join(''), !s.falta && d.comparado ? ' ✓' : '')])),
      g.sobram.length > 0 && el('p', { class: 'fraco' }, 'Not in the guide: ', g.sobram.join(', ')))),
    ok.length > 0 && el('p', { class: 'bom' }, 'Ready: ', ok.map((g) => g.nome).join(', ')),
    falta.length > 0 && d.comparado && el('p', { class: 'fraco' }, 'Gems you lack: cut them from an uncut gem, or see the Currency Exchange in the game.'),
  ];
}
// ---------- itens ----------
async function verPrecoDoGuia(x) {
  const chave = x.lugar; gui.precos[chave] = { lendo: true }; desenhar();
  const r = await overlay.precoDoGuia(gui.dados.qual, x.lugar);
  if (gui.precos[chave]) { gui.precos[chave] = r; desenhar(); }
}
function verItensDoGuia(d) {
  if (!d.itens.length) return el('p', { class: 'fraco' }, 'This stage has no items.');
  const falta = d.itens.filter((x) => !x.tem && !x.pequeno), ok = d.itens.filter((x) => x.tem && !x.pequeno), frascos = d.itens.filter((x) => x.pequeno); // frasco e patuá comuns não são o que segura a build
  return [
    falta.map((x) => {
      const p = gui.precos[x.lugar];
      return el('div', { class: 'lugar' }, el('div', { class: 'titulo' }, el('b', { class: x.unico ? 'ouro' : '' }, x.nome), el('span', { class: 'fraco' }, x.lugar)),
        x.meu && d.comparado && el('p', { class: 'fraco' }, 'You wear: ', x.meu),
        x.linhas ? x.linhas.map((l) => el('div', { class: !d.comparado ? '' : l.ok ? 'bom' : 'ouro' }, l.texto, !l.ok && l.meu && el('small', { class: 'fraco' }, ' ', `yours: ${l.meu}`), l.ok && ' ✓')) : x.mods.map((m) => el('div', { class: 'fraco' }, m)),
        p?.erro && el('p', { class: 'ruim' }, p.erro),
        p && !p.lendo && !p.erro && el('p', {}, x.unico ? 'Typical price: ' : p.folgada ? 'Cheapest close to this one: ' : 'Cheapest like this one: ', el('b', { class: 'ouro' }, p.preco || (x.unico ? 'unknown' : 'none for sale'))),
        el('div', { class: 'linha-botoes' },
          (p?.link ? el('button', { class: 'forte', onclick: () => overlay.acao('abrir', p.link) }, 'Open on the trade site') : el('button', { disabled: p?.lendo ? '' : undefined, onclick: () => verPrecoDoGuia(x) }, p?.lendo ? 'Searching the trade site…' : 'See the price')),
          !x.unico && d.comparado && !/^(Flask|Charm|.*Swap)/.test(x.lugar) && el('button', { onclick: () => { irPara('melhorias', 'lugar'); if (mel.equipados) escolherLugar(x.lugar); else mel.lugar = x.lugar; } }, 'Find a cheaper upgrade')));
    }),
    ok.length > 0 && el('p', { class: 'bom' }, 'Ready: ', ok.map((x) => x.nome).join(', ')),
    frascos.length > 0 && el('p', {}, el('span', { class: 'fraco' }, 'Flasks and charms: '), frascos.map((x, i) => [i > 0 && ', ', el('span', { class: x.tem ? 'bom' : '' }, x.nome, x.tem && ' ✓')])),
    falta.some((x) => x.linhas) && el('p', { class: 'fraco' }, 'A rare item does not need to be the same. Look for the same kinds of mods, with numbers near these.'),
  ];
}

const PARTES_DO_GUIA = { arvore: ['Passives', verPassivasDoGuia], gemas: ['Gems', verGemasDoGuia], itens: ['Items', verItensDoGuia] };
function verGuia() {
  const d = gui.dados, erro = gui.erro && el('p', { class: 'ruim' }, gui.erro);
  if (!d) return [erro || el('p', { class: 'fraco' }, 'Comparing with your character…'), erro && el('button', { onclick: pedirGuia }, 'Try again')];
  if (d.nada) return [
    el('h2', {}, 'Follow a build'),
    el('p', {}, 'Copy the link of a build and click the button. You see what is missing on your character: passives, gems and items. Your own build does not change.'),
    el('div', { class: 'linha-botoes' }, botaoSeguir()), erro,
    el('h3', {}, 'Links that work'),
    el('p', {}, 'A build guide on Mobalytics.'), el('p', {}, 'A character on poe.ninja.'), el('p', {}, 'pobb.in, maxroll.gg/poe2/pob, poe2db.tw/pob, pob.codes and pastebin, or a Path of Building code.'),
    el('p', { class: 'fraco' }, 'Mobalytics and poe.ninja are read without images, video or ads, to stay light while you play. A window opens only if the site asks for a check.'),
  ];
  const faltam = { arvore: d.arvore ? d.arvore.total - d.arvore.tem + d.ascendencia.total - d.ascendencia.tem : null, gemas: d.gemas.reduce((s, g) => s + !g.tem + g.suportes.filter((x) => x.falta).length, 0), itens: d.itens.filter((x) => !x.tem && !x.pequeno).length };
  return [
    el('h2', {}, d.nome, el('small', {}, [d.classe, d.deAscendencia].filter(Boolean).join(', '))),
    d.outraClasse && el('p', { class: 'aviso' }, `This build is for ${d.classe}, and your saved character is ${d.minhaClasse}. A character cannot change class, so this shows the whole guide, from zero.`),
    d.falha && el('p', { class: 'aviso' }, d.falha),
    d.etapas.length > 1 && [el('h3', {}, 'Stage'), el('div', { class: 'chips' }, d.etapas.map((e, i) => el('button', { class: i === d.qual ? 'sim' : '', onclick: () => escolherEtapa(i) }, e.titulo || String(i + 1), i === d.sugerida && el('small', { class: 'ouro' }, ' ', 'for you now')))),
      d.qual !== d.sugerida && el('button', { class: 'ligacao', onclick: () => escolherEtapa(null) }, 'Go back to the stage for you now')],
    el('div', { class: 'atos partes' }, Object.entries(PARTES_DO_GUIA).map(([k, [nome]]) => el('button', { class: `ato${gui.parte === k ? ' sim' : ''}`, onclick: () => { gui.parte = k; gui.aberto = null; gui.todos = false; desenhar(); } }, el('span', {}, nome), el('b', { class: faltam[k] === 0 ? 'bom' : '' }, faltam[k] == null ? '?' : faltam[k] === 0 ? 'Ready' : d.comparado ? `${faltam[k]} missing` : String(faltam[k]))))),
    PARTES_DO_GUIA[gui.parte][1](d),
    el('h3', {}, 'This guide'), erro,
    el('div', { class: 'linha-botoes' }, d.link && el('button', { onclick: () => overlay.abrirGuia() }, 'Open the page'), botaoSeguir(true), el('button', { onclick: async () => { await overlay.pararGuia(); Object.assign(gui, { dados: null, erro: null, precos: {} }); pedirGuia(); } }, 'Stop following')),
  ];
}
