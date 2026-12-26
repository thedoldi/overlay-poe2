// Área Build do painel: o que está errado na build e como consertar (nucleo/saude.js).
'use strict';
/* global mel, pesoDoGanho, escolherLugar, cartao, mostrarIcone, est, el, T, n, sinal, cor, desenhar, abaDe, numero, botaoPontos, verGuia, abrirSeguir, guiaMudou, gui, consertar, irPara, avisar, haQuanto, overlay */
const bld = { saude: null, erro: null, lendo: false, aberto: null };
function outraBuild() { Object.assign(bld, { saude: null, erro: null, arvore: null, plano: null, no: null }); guiaMudou(); if (est.config.pob !== false) pedirSaude(); }
function abrirBuild() {
  if (abaDe('build') === 'guia') { abrirSeguir(); return; }
  if (est.config.pob === false) return;
  if (abaDe('build') === 'atualizar') return;
  if (abaDe('build') === 'arvore') { if (!bld.plano && !bld.lendoArvore) pedirArvore(); } else if (!bld.saude) pedirSaude();
}
// peça que ficou para trás: avisa uma vez por peça, ao lado da bolinha
function avisarAtrasados(lista) {
  let vistos = []; try { vistos = JSON.parse(localStorage.getItem('atrasados')) || []; } catch {}
  const novos = lista.filter((i) => !vistos.includes(i.nome));
  if (!novos.length || !est.icone) return;
  localStorage.setItem('atrasados', JSON.stringify([...vistos, ...novos.map((i) => i.nome)].slice(-60)));
  cartao('atrasados', novos.length === 1 ? 'An item was left behind' : `${novos.length} items were left behind`, novos.map((i) => T(i.lugar)).join(', '), 12, () => { bld.aberto = 'atrasados'; irPara('build', 'checkup'); mostrarIcone(false); });
}
async function pedirSaude() {
  if (bld.lendo) return bld.lendo;
  bld.lendo = lerSaude(); await bld.lendo;
}
async function lerSaude() {
  await null; bld.erro = null; desenhar();
  const r = await overlay.saude();
  bld.lendo = false;
  if (r.erro) bld.erro = r.erro; else { bld.saude = r; if (!r.problemas.some((p) => p.id === bld.aberto)) bld.aberto = r.problemas[0]?.id || null; avisarAtrasados(r.atrasados); }
  desenhar();
}
const GANHOS = [['dps', '% DPS'], ['vida', ' life'], ['es', ' energy shield'], ['Fire', '% fire'], ['Cold', '% cold'], ['Lightning', '% lightning'], ['Chaos', '% chaos'], ['ehp', '% EHP']];
const oQueDa = (da) => GANHOS.filter(([k]) => da[k] && !(k === 'ehp' && (da.vida || da.es || da.Fire || da.Cold || da.Lightning || da.Chaos))).slice(0, 2).map(([k, nome]) => sinal(da[k], k === 'dps' || k === 'ehp' ? 1 : 0) + T(nome)).join(', ');
function verRunas(runas) {
  return [el('table', {}, runas.map((x) => el('tr', {}, el('td', { class: 'fraco' }, x.lugar), el('td', {}, x.runa, x.texto && el('small', { class: 'efeito' }, x.texto)), el('td', { class: 'bom' }, oQueDa(x.da)), el('td', { class: 'ouro' }, x.preco || '')))),
    el('p', { class: 'fraco' }, 'The line below the name is what the rune does on this item. The same rune does something else on another kind of item.'),
    runas.some((x) => x.abrir) && el('p', { class: 'fraco' }, "These pieces have no socket yet: use an Artificer's Orb first (already in the price).")];
}
function verDetalhe(p) {
  const a = p.acao, out = [el('p', { class: 'fraco' }, p.texto)];
  if (p.valores) out.push(el('table', {}, p.valores.map((v) => el('tr', {}, el('td', {}, v.nome), el('td', { class: 'ruim' }, v.falta ? `${n(v.falta)} short` : `${n(v.tem)}% of ${v.alvo}%`)))));
  if (p.runas?.length) out.push(verRunas(p.runas), ondeComprar());
  if (p.lugares) out.push(el('p', {}, p.lugares.map(T).join(', ')));
  if (p.itens) out.push(el('table', {}, p.itens.map((i) => el('tr', {}, el('td', { class: 'fraco' }, i.lugar), el('td', {}, i.nome, el('small', { class: 'fraco' }, i.nivel ? ` level ${i.nivel}` : '')), el('td', {}, el('button', { class: 'ligacao', onclick: () => { irPara('melhorias', 'lugar'); if (mel.equipados) escolherLugar(i.lugar); else mel.lugar = i.lugar; } }, 'Search'))))));
  if (p.quests) out.push(el('table', {}, p.quests.map((x) => el('tr', {}, el('td', { class: 'fraco' }, `Act ${x.ato}`), el('td', {}, x.nome), el('td', { class: 'bom' }, x.premio)))));
  if (p.qualidade) {
    out.push(el('table', {}, p.qualidade.map((x) => el('tr', {}, el('td', { class: 'fraco' }, x.lugar), el('td', {}, `${x.tem}% → 20%`), el('td', { class: 'bom' }, oQueDa(x.da))))),
      p.qualidade.length > 1 && el('p', {}, 'All together: ', el('b', { class: 'bom' }, oQueDa(p.total))),
      p.preco && el('p', { class: 'fraco' }, `Costs ${curto(p.preco)} at most, and nothing if you pick these up while playing. Do this before buying gear.`));
  }
  if (['gema', 'suportes', 'qualidade'].includes(p.id)) out.push(ondeComprar());
  if (a) out.push(el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', onclick: () => ({ atualizar: () => irPara('build', 'atualizar'), campanha: () => irPara('campanha'), procurar: () => consertar(a) }[a.tipo]()) }, a.tipo === 'atualizar' ? 'Update build' : a.tipo === 'campanha' ? 'Open the campaign guide' : ['Find the cheapest: ', T(a.lugar), ', ', T(a.mod)].map(T).join(''))));
  return el('div', { class: 'detalhe' }, out);
}
function verCheckup() {
  const s = bld.saude;
  if (bld.erro) return [el('p', { class: 'ruim' }, bld.erro), el('div', { class: 'linha-botoes' }, el('button', { onclick: pedirSaude }, 'Try again'))];
  if (!s) return el('p', { class: 'fraco' }, 'Checking your build…');
  const q = s.problemas.length;
  return [
    verIdade(),
    el('div', { class: 'resumo' }, el('b', { class: q ? '' : 'bom' }, String(q)), el('span', {}, q === 1 ? 'thing to fix, worst first' : 'things to fix, worst first'), el('button', { onclick: () => { bld.saude = null; pedirSaude(); } }, 'Check again')),
    s.problemas.map((p) => [el('button', { class: `problema p${p.peso}`, onclick: () => { bld.aberto = bld.aberto === p.id ? null : p.id; desenhar(); } }, el('b', {}, p.titulo), el('span', {}, p.preco ? [p.ateDiv ? 'up to ' : '', p.preco].map(T).join('') : '')), bld.aberto === p.id && verDetalhe(p)]),
    s.certo.length > 0 && el('p', { class: 'fraco' }, 'All good: ', s.certo.map(T).join(', ').toLowerCase()),
    el('div', { class: 'acoes' }, acao('Ready for maps?', 'Compares your build with each tier.', () => irPara('build', 'mapas'))),
    el('p', { class: 'fraco' }, `Uses the build saved in Path of Building (level ${s.nivel}). The limits are a guide, not a rule.`),
  ];
}
// ---------- onde pôr os pontos da árvore ----------
const objetivoDaArvore = () => { mel.regras ||= { ...est.config.melhorias, precos: { ...est.config.melhorias.precos } }; return mel.regras.objetivo; };
async function pedirArvore() {
  const vez = bld.vezDaArvore = (bld.vezDaArvore || 0) + 1, atual = () => bld.vezDaArvore === vez;
  Object.assign(bld, { erroArvore: null, plano: null, no: null, lendoArvore: true }); desenhar();
  const plano = await overlay.planoDaArvore(bld.pontos, objetivoDaArvore());
  if (!atual()) return;
  bld.lendoArvore = false;
  if (plano.erro) { bld.erroArvore = plano.erro; desenhar(); return; }
  bld.plano = plano; desenhar();
  if (bld.arvore) return; // os pontos soltos só mudam com outra build ou outra leitura
  const r = await overlay.arvore();
  if (atual()) { bld.arvore = r.erro ? { lista: [] } : r; desenhar(); }
}
overlay.ouvir('arvoreLida', () => { Object.assign(bld, { arvore: null, pontos: null }); if (est.aba === 'build' && abaDe('build') === 'guia') { bld.plano = null; guiaMudou(); return; } gui.dados = null; irPara('build', 'arvore'); pedirArvore(); });
const caminhoDoPonto = (x) => x.caminho.map((p, i) => ({ x: p.x, y: p.y, grande: x.notavel && i === x.caminho.length - 1 }));
// um ponto do plano aparece junto com os outros do plano, com os números
const marcarNoJogo = (x) => { const p = bld.plano.passos, i = p.indexOf(x); return i < 0 ? overlay.mostrarNaArvore(x.nome, [caminhoDoPonto(x)], 0) : overlay.mostrarNaArvore(x.nome, p.map(caminhoDoPonto), i); };
async function abrirNo(x) {
  if (bld.no?.id === x.id) { bld.no = null; desenhar(); return; }
  bld.no = { id: x.id }; desenhar(); marcarNoJogo(x);
  const r = await overlay.pedacoDaArvore(x.id, x.caminho.filter((p) => p.id).map((p) => p.id));
  if (bld.no?.id === x.id) { bld.no = { id: x.id, mapa: r.erro ? null : r, erro: r.erro }; desenhar(); }
}
function svg(tag, props, ...filhos) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...filhos.flat()); return e; }
function desenhoDaArvore(m) {
  const R = { Normal: 34, Notable: 62, Keystone: 80, Socket: 50 };
  return svg('svg', { class: 'arvore', viewBox: `${m.x - m.meio} ${m.y - m.meio * 0.7} ${m.meio * 2} ${m.meio * 1.4}`, role: 'img' },
    m.linhas.map(([x1, y1, x2, y2, q]) => svg('line', { x1, y1, x2, y2, class: ['', 'tem', 'vai'][q] })),
    m.nos.map((n) => svg('circle', { cx: n.x, cy: n.y, r: R[n.tipo] || 34, class: n.vai ? 'vai' : n.tem ? 'tem' : '' })),
    m.nos.filter((n) => n.alvo).map((n) => svg('circle', { cx: n.x, cy: n.y, r: (R[n.tipo] || 34) + 34, class: 'alvo' })),
    m.nos.filter((n) => n.nome && Math.abs(n.x - m.x) < m.meio * 0.75).map((n) => { const t = svg('text', { x: n.x, y: n.y + 130, 'font-size': m.meio / 13 }); t.textContent = n.nome; return t; }));
}
function verPonto(x, passo) {
  const guia = bld.plano?.tela?.guia.includes(x.id), objetivo = objetivoDaArvore();
  return [
    el('button', { class: `problema ponto${x.notavel ? ' notavel' : ''}`, title: 'Show on the game tree', onclick: () => abrirNo(x) }, el('b', {}, passo ? `${passo}. ` : '', x.nome, el('small', { class: 'fraco' }, x.pontos === 1 ? '1 point' : `${x.pontos} points`), guia && el('small', { class: 'guia' }, 'in your guide')), el('span', { class: 'bom' }, oQueDa(objetivo === 'vida' ? { ...x.da, dps: 0 } : x.da))),
    bld.no?.id === x.id && el('div', { class: 'detalhe' }, x.textos.map((t) => el('div', {}, t)),
      el('p', { class: 'fraco' }, 'The name is copied: you can also paste it in the search box of the game tree (Ctrl+V).'),
      el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', onclick: () => marcarNoJogo(x) }, 'Show it again in the game')),
      bld.no.mapa ? [desenhoDaArvore(bld.no.mapa), el('p', { class: 'fraco' }, 'Gold: what you have. Blue: the way to it.')] : el('p', { class: 'fraco' }, bld.no.erro || 'Drawing…')),
  ];
}
function verArvore() { return [botaoPontos(), verPontos()]; }
function verPontos() {
  if (bld.erroArvore) return [el('p', { class: 'ruim' }, bld.erroArvore), el('button', { onclick: pedirArvore }, 'Try again')];
  const p = bld.plano, t = p?.tela, objetivo = objetivoDaArvore();
  const opcao = (v, nome) => el('button', { class: objetivo === v ? 'sim' : '', onclick: () => { if (v === objetivo) return; mel.regras.objetivo = v; pedirArvore(); } }, nome);
  const out = [];
  if (t?.outra) out.push(el('p', { class: 'aviso' }, 'The tree in the game is not the one in your saved build, so this plan may be wrong. Import the character again in Path of Building.'));
  else if (t) out.push(el('p', { class: 'bom' }, t.livres != null ? `Read from the game. Free points: ${t.livres}.` : 'Points read from the game.', t.armas?.some((n) => n > 0) && el('span', { class: 'fraco' }, ' ', 'Weapon set points are separate and not in this plan.')));
  else if (p) out.push(el('p', { class: 'fraco' }, `Using the tree saved ${T(haQuanto(est.calculo.em))} ago. Click above to read it from the game.`));
  out.push(el('div', { class: 'regra' }, el('span', {}, 'I want'), el('div', { class: 'chips' }, opcao('dano', 'Damage'), opcao('vida', 'Survival'), opcao('ambos', 'Both'))),
    p && el('div', { class: 'regra' }, el('span', {}, 'Points'), numero('pontosDaArvore', { ler: () => bld.pontos ?? p.pontos, mudar: (v) => { bld.pontos = Math.round(v); }, guardar: pedirArvore, min: 1, max: 40, texto: (v) => String(v) })));
  if (!p) return [...out, el('p', { class: 'fraco' }, 'Path of Building is trying each point near yours…')];
  if (t?.livres === 0) out.push(el('p', { class: 'fraco' }, 'No free points now. This is for the next ones.'));
  if (!p.passos.length) out.push(el('p', {}, 'No point near yours helps with this. Try another goal.'));
  else out.push(el('p', { class: 'fraco' }, 'In this order. Click one to see it on the game tree.'), p.passos.map((x, i) => verPonto(x, i + 1)),
    p.passos.length > 1 && el('p', {}, 'All together: ', el('b', { class: 'bom' }, oQueDa(p.total))),
    p.passos.length > 1 && el('div', { class: 'linha-botoes' }, el('button', { onclick: () => overlay.mostrarNaArvore(p.passos[0].nome, p.passos.map(caminhoDoPonto)) }, 'Show the whole plan in the game')));
  const nota = (x) => pesoDoGanho(x.da) / x.pontos, vistos = new Set(p.passos.map((x) => x.id)), iguais = new Set();
  const outros = (bld.arvore?.lista || []).filter((x) => nota(x) > 0.05 && !vistos.has(x.id)).sort((a, b) => nota(b) - nota(a)).filter((x) => { const k = [x.nome, x.pontos, nota(x).toFixed(2)].join(); return !iguais.has(k) && iguais.add(k); }).slice(0, 5);
  if (outros.length) out.push(el('h3', {}, 'Other good points'), outros.map((x) => verPonto(x)));
  return out;
}

// ---------- pronto para o mapa? ----------
const NOTAS = [['Not yet', 'ruim'], ['Almost', 'aviso'], ['Ready', 'bom']];
function verMapas() {
  const s = bld.saude;
  if (bld.erro) return el('p', { class: 'ruim' }, bld.erro);
  if (!s) return el('p', { class: 'fraco' }, 'Checking your build…');
  const t = s.mapas.find((x) => x.tier === bld.tier) || s.mapas.find((x) => x.nota < 2) || s.mapas.at(-1), falta = t.linhas.filter((l) => l.nota < 2), val = (l, v) => `${n(v)}${l.pct ? '%' : ''}`;
  return [
    el('div', { class: 'atos tiers' }, s.mapas.map((x) => el('button', { class: `ato${x === t ? ' sim' : ''}`, onclick: () => { bld.tier = x.tier; desenhar(); } }, el('span', {}, `Tier ${x.tier}`), el('b', { class: NOTAS[x.nota][1] }, NOTAS[x.nota][0])))),
    el('table', { class: 'metas' }, t.linhas.map((l) => el('tr', {}, el('td', {}, l.nome), el('td', { class: NOTAS[l.nota][1] }, val(l, l.tem)), el('td', { class: 'fraco' }, `goal ${val(l, l.alvo)}`)))),
    falta.length === 0 ? el('p', { class: 'bom' }, 'You can run this tier.') : el('p', {}, 'First: ', T(falta.sort((a, b) => a.nota - b.nota || a.tem / a.alvo - b.tem / b.alvo)[0].nome)),
    s.penalidade > -60 && el('p', { class: 'aviso' }, `In maps the game takes ${60 + s.penalidade}% more from your elemental resistances. The numbers above already count that.`),
    el('p', { class: 'fraco' }, 'A guide, not a rule: 75% resistance is the usual goal, and damage and life come from a tier 15 guide, scaled by how strong monsters are in each tier.'),
  ];
}

// a build que o overlay usa: de quando é, o que você trocou aqui e como reler tudo
function verAtualizar() {
  const m = est.calculo, trocas = m.trocas || [];
  if (!m.nome) return el('p', { class: 'fraco' }, m.erro || 'Reading your build…');
  return [
    el('h2', {}, m.nome, el('small', {}, `Level ${m.resumo.nivel}, saved ${T(haQuanto(m.em))} ago`)),
    m.resumo.nivel > m.nivelSalvo && el('p', { class: 'ouro' }, `Saved at level ${m.nivelSalvo}; the level now comes from the game.`),
    el('h3', {}, 'Changed an item?'),
    el('p', {}, 'Hover the item in the game, press Ctrl+C and click “I am using this item”. It counts at once, here only: your Path of Building file stays as it is.'),
    trocas.length > 0 && el('table', {}, trocas.map((t) => el('tr', {}, el('td', { class: 'fraco' }, t.lugar), el('td', {}, t.nome), el('td', {}, el('button', { class: 'ligacao', onclick: async () => { const r = await overlay.tirar(t.lugar); if (r.erro) avisar(r.erro); } }, 'Undo'))))),
    el('h3', {}, 'Changed the tree, gems or many items?'),
    el('p', {}, 'In Path of Building, open Import/Export, keep “Delete skills” ticked, import your character and save with Ctrl+S. The overlay sees the new file and reads it by itself.'),
    el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', onclick: async () => { const r = await overlay.abrirPob(); avisar(r.erro || 'Opening Path of Building…'); } }, 'Open Path of Building')),
    el('p', { class: 'fraco' }, 'Reading your character straight from the game account needs a permission that GGG is not giving to new programs today. Path of Building has it.'),
  ];
}
function verBuildInteira() {
  if (est.config.pob === false && abaDe('build') !== 'guia') return el('p', {}, 'Turn on Path of Building in Settings to use this tab.');
  return { checkup: verCheckup, arvore: verArvore, guia: verGuia, mapas: verMapas, atualizar: verAtualizar }[abaDe('build')]();
}
