// Check-up da build: recebe os números do Path of Building (cmds.saude) e devolve os problemas, do mais grave ao mais leve,
// com o conserto mais barato que dá para calcular. Os limites são um guia; mude aqui se quiser outros.
'use strict';
const NOS_MAPAS = 65;                    // nível em que a campanha termina
const ALVO_ELEMENTAL = { campanha: 30, mapas: 75 };
const ALVO_CAOS = [[75, 40], [80, 75]];  // [nível, resistência]: mapas do tier 6 e do tier 11 em diante
const VIDA_FRACA = 1.4, VIDA_POUCA = 1.9; // vida + escudo, comparados com a vida que o nível dá sozinho
const TOLERANCIA = 0.8;                  // uma runa que rende 80% da melhor e custa menos ganha dela
const ATRASO = { Arma: 15, outros: 20 };   // níveis entre você e a peça para ela ser chamada de atrasada
// Mapas: dano e vida de um guia da 0.5.5 para o tier 15 (100 mil de DPS e 3 mil de vida + escudo é o mínimo), levados aos outros
// tiers pela vida e pelo golpe dos monstros de cada nível de área, que o Path of Building sabe. Resistências: 75%, com a pena de -60% dos mapas.
const MAPAS = { tiers: [1, 6, 11, 15], base: 15, dps: 100000, vida: 3000, pena: -60, caos: { 1: 0, 6: 40, 11: 75, 15: 75 } };
const MATERIAL = (i) => (/Staff|Wand|Sceptre/.test(i.tipo) && i.tipo !== 'Quarterstaff' ? "Arcanist's Etcher" : /^Weapon/.test(i.lugar) && !/Shield|Focus|Buckler/.test(i.tipo) ? "Blacksmith's Whetstone" : "Armourer's Scrap");
const ORBE = "Artificer's Orb";
const NOME = { Fire: 'Fire resistance', Cold: 'Cold resistance', Lightning: 'Lightning resistance', Chaos: 'Chaos resistance' };
const ORDEM = ['Ring 1', 'Ring 2', 'Belt', 'Gloves', 'Boots', 'Helmet', 'Body Armour', 'Amulet']; // onde trocar primeiro

const alvos = (nivel) => {
  const e = nivel >= NOS_MAPAS ? ALVO_ELEMENTAL.mapas : ALVO_ELEMENTAL.campanha;
  return { Fire: e, Cold: e, Lightning: e, Chaos: ALVO_CAOS.filter(([n]) => nivel >= n).at(-1)?.[1] ?? null };
};

// Distribui runas pelos encaixes livres: primeiro as resistências que faltam, depois o que mais rende.
function planejarRunas(r, preco) {
  const falta = {}, alvo = alvos(r.nivel), encaixes = [];
  for (const x of r.resistencias) falta[x.nome] = alvo[x.nome] == null || (x.nome === 'Chaos' && r.numeros.inoculacao) ? 0 : Math.max(0, alvo[x.nome] - x.tem);
  for (const f of r.itens) {
    for (let i = 0; i < (f.vazios || 0); i++) encaixes.push({ lugar: f.lugar, abrir: false });
    for (let i = 0; i < (f.abrir || 0); i++) encaixes.push({ lugar: f.lugar, abrir: true });
  }
  const plano = [];
  for (const e of encaixes) {
    const lista = (r.runas[e.lugar] || []).map((x) => ({ ...x, div: preco(x.nome) }));
    const util = (x) => Object.keys(falta).reduce((s, k) => s + Math.min(falta[k], x.da[k] || 0), 0), rende = (x) => (x.da.dps || 0) + (x.da.ehp || 0);
    const paraResistencia = lista.some((x) => util(x) >= 5), nota = paraResistencia ? util : rende;
    const melhor = Math.max(0, ...lista.map(nota));
    if (!melhor) continue;
    const boa = lista.filter((x) => nota(x) >= melhor * TOLERANCIA).sort((a, b) => (a.div ?? 1e9) - (b.div ?? 1e9) || nota(b) - nota(a))[0];
    for (const k of Object.keys(falta)) falta[k] = Math.max(0, falta[k] - (boa.da[k] || 0));
    plano.push({ ...e, runa: boa.nome, texto: boa.texto, da: boa.da, div: (boa.div || 0) + (e.abrir ? preco(ORBE) || 0 : 0), semPreco: boa.div == null, resistencia: paraResistencia });
  }
  return { plano, falta };
}

// item é o lugar em que procurar um mod: o que não é único e ainda não tem esse mod
function ondeProcurar(r, temMod) {
  const vestidos = ORDEM.map((l) => r.itens.find((i) => i.lugar === l)).filter(Boolean);
  return (vestidos.find((i) => !i.unico && !i.mods.some((m) => temMod.test(m))) || vestidos.find((i) => !i.unico) || null)?.lugar || null;
}

function atrasados(r) {
  return r.itens.filter((i) => !i.unico && !/^(Flask|Charm|Jewel)/.test(i.lugar) && r.nivel - i.nivel >= (/^Weapon/.test(i.lugar) ? ATRASO.Arma : ATRASO.outros)).map((i) => ({ lugar: i.lugar, nome: i.nome, nivel: i.nivel, vale: i.vale || {} })).sort((a, b) => a.nivel - b.nivel);
}
function prontoParaMapas(r) {
  const n = r.numeros, vida = n.inoculacao ? n.es : n.vida + n.es, monstro = (t) => r.monstros.find((m) => m.area === 64 + t), base = monstro(MAPAS.base);
  const res = r.resistencias.map((x) => ({ nome: NOME[x.nome], tipo: x.nome, tem: Math.min(75, x.nome === 'Chaos' ? x.total : x.total + MAPAS.pena - r.penalidade) }));
  return MAPAS.tiers.map((tier) => {
    const m = monstro(tier), linhas = [
      { nome: 'Damage (DPS)', tem: n.dps, alvo: Math.round(MAPAS.dps * m.vida / base.vida / 1000) * 1000 },
      { nome: 'Life + energy shield', tem: vida, alvo: Math.round(MAPAS.vida * m.golpe / base.golpe / 50) * 50 },
      ...res.filter((x) => !(x.tipo === 'Chaos' && (n.inoculacao || !MAPAS.caos[tier]))).map((x) => ({ nome: x.nome, tem: x.tem, alvo: x.tipo === 'Chaos' ? MAPAS.caos[tier] : 75, pct: true })),
    ];
    for (const l of linhas) l.nota = l.tem >= l.alvo ? 2 : l.tem >= l.alvo * 0.75 ? 1 : 0;
    return { tier, area: 64 + tier, linhas, nota: Math.min(...linhas.map((l) => l.nota)) };
  });
}

function analisar(r, { preco = () => null, faltando = [] } = {}) {
  const p = [], certo = [], n = r.numeros, alvo = alvos(r.nivel), mapas = r.nivel >= NOS_MAPAS;
  const { plano, falta } = planejarRunas(r, preco), soma = (l) => l.reduce((s, x) => s + x.div, 0);

  const antiga = r.nivelSalvo && r.nivel > r.nivelSalvo;
  if (antiga && r.nivel >= r.nivelSalvo + 2) p.push({ id: 'antiga', peso: 3, titulo: 'This build is out of date', texto: `Saved at level ${r.nivelSalvo}, and you are level ${r.nivel} in the game. The tree and the gems used here are the old ones.`, acao: { tipo: 'atualizar' } });

  const baixas = r.resistencias.filter((x) => alvo[x.nome] != null && x.tem < alvo[x.nome] && !(x.nome === 'Chaos' && n.inoculacao)).sort((a, b) => a.tem - b.tem);
  if (baixas.length) {
    const pior = baixas[0], runas = plano.filter((x) => x.resistencia), ainda = baixas.map((x) => x.nome).filter((k) => falta[k] > 0).sort((a, b) => falta[b] - falta[a])[0];
    const lugar = ainda && ondeProcurar(r, new RegExp(`to ${ainda} Resistance`));
    p.push({
      id: 'resistencia', peso: pior.tem < (mapas ? 60 : 0) ? 3 : 2, titulo: 'Low resistance', texto: mapas ? 'In maps, the goal is 75% elemental resistance.' : 'In the campaign, stay above 30%. Below that, elemental hits kill quickly.',
      valores: baixas.map((x) => ({ nome: NOME[x.nome], tem: x.tem, alvo: alvo[x.nome] })), runas, div: soma(runas),
      acao: lugar && falta[ainda] >= 8 && { tipo: 'procurar', lugar, mod: `#% to ${ainda} Resistance`, falta: Math.ceil(falta[ainda]) },
    });
  } else certo.push('Resistances');

  const total = n.vida + (n.inoculacao ? 0 : n.es), razao = (n.inoculacao ? n.es : total) / n.vidaDoNivel;
  if (razao < VIDA_POUCA) {
    const lugar = ondeProcurar(r, /to maximum Life/);
    p.push({ id: 'vida', peso: razao < VIDA_FRACA ? 3 : 2, titulo: 'Little life', texto: `Life and energy shield add up to ${Math.round(total)}. Your level alone gives ${Math.round(n.vidaDoNivel)}, so items and tree add little.`, acao: lugar && { tipo: 'procurar', lugar, mod: '# to maximum Life', falta: 60 } });
  } else certo.push('Life');

  if (r.faltam.length) p.push({ id: 'atributos', peso: 3, titulo: 'Not enough attributes', texto: 'Items and gems you cannot use stop working.', valores: r.faltam.map((f) => ({ nome: f.nome, falta: f.falta })) });
  else certo.push('Attributes');

  const livres = plano.filter((x) => !x.resistencia);
  if (livres.length) p.push({ id: 'encaixes', peso: 2, titulo: livres.length === 1 ? '1 free rune socket' : `${livres.length} free rune sockets`, texto: 'Runes are a cheap way to get stronger.', runas: livres, div: soma(livres) });
  else if (!plano.length) certo.push('Rune sockets');

  if (r.vazios.length) p.push({ id: 'vazios', peso: 2, titulo: 'Empty slots', texto: 'Any item here is better than none.', lugares: r.vazios });

  const h = r.habilidade;
  if (h && h.podeTer > h.nivel) p.push({ id: 'gema', peso: h.podeTer - h.nivel >= 3 ? 2 : 1, titulo: 'Main skill below your level', texto: `${h.nome} is level ${h.nivel} and you can use level ${h.podeTer}. Level it with an Uncut Skill Gem.` });
  else if (h) certo.push('Main skill level');
  if (h && h.suportes < 3) p.push({ id: 'suportes', peso: 2, titulo: 'Few support gems', texto: `${h.nome} has ${h.suportes} support gems. Add up to 3 before spending on items.` });

  const velhos = atrasados(r);
  if (velhos.length) p.push({ id: 'atrasados', peso: 2, titulo: velhos.length === 1 ? '1 item left behind' : `${velhos.length} items left behind`, texto: `Made for a much lower level than yours (${r.nivel}). They are the easiest ones to replace.`, itens: velhos });
  if (faltando.length) p.push({ id: 'quests', peso: 2, titulo: 'Campaign rewards left behind', texto: 'These permanent bonuses are not in your build and are not marked as done. If you already have one, mark it in Campaign.', quests: faltando.slice(0, 6).map((f) => ({ nome: f.nome, ato: f.ato, premio: f.premio })), acao: { tipo: 'campanha' } });
  const semQ = r.itens.filter((i) => i.comQualidade);
  if (semQ.length) {
    const valor = (d) => (d.dps || 0) + (d.ehp || 0), total = {};
    const qualidade = semQ.map((i) => ({ lugar: i.lugar, tem: i.qualidade, da: i.comQualidade, material: MATERIAL(i) })).sort((a, b) => valor(b.da) - valor(a.da));
    for (const q of qualidade) for (const [k, v] of Object.entries(q.da)) total[k] = (total[k] || 0) + v; // somado peça por peça: em vida efetiva é aproximado
    const custos = qualidade.map((q) => (20 - q.tem) * preco(q.material)); // cada unidade dá pelo menos 1%: isto é o máximo que pode custar
    p.push({ id: 'qualidade', peso: 1, titulo: 'Items without quality', texto: "Use Armourer's Scrap on armour, Blacksmith's Whetstone on weapons and Arcanist's Etcher on staves and wands, up to 20%.", qualidade, total, div: custos.every((c) => c > 0) ? custos.reduce((a, b) => a + b, 0) : null, ateDiv: true });
  }

  if (n.gastoDeMana > n.regeneracaoDeMana && n.mana > 0) {
    const s = Math.round(n.mana / (n.gastoDeMana - n.regeneracaoDeMana));
    if (s < 25) p.push({ id: 'mana', peso: s < 8 ? 2 : 1, titulo: 'Mana runs out', texto: `Using the main skill without stopping, your mana lasts about ${s} seconds, not counting flasks and Remnants.` });
  } else certo.push('Mana');
  if (r.repetidas > 0) p.push({ id: 'repetidas', peso: 1, titulo: 'Skills saved twice', texto: `${r.repetidas} skills are repeated in Path of Building. Here each one counts once, so nothing is wrong with your numbers. Next time you import, tick “Delete skills” first.` });
  if (n.espirito < 0) p.push({ id: 'espirito', peso: 3, titulo: 'Too much Spirit in use', texto: `You are ${-n.espirito} Spirit over your limit. The game does not allow that, so a skill that is off in the game is probably on in Path of Building.` });
  if (!antiga && r.pontos.usados < r.nivel - 1) p.push({ id: 'pontos', peso: 3, titulo: 'Passive points to spend', texto: `At least ${r.nivel - 1 - r.pontos.usados} points are not used in this build.` });
  if (r.pontos.ascendencia === 0 && r.nivel >= 35) p.push({ id: 'ascendencia', peso: 2, titulo: 'No Ascendancy yet', texto: 'The first trial gives 2 strong points. It can be done from Act 2 on.' });
  return { nivel: r.nivel, problemas: p.sort((a, b) => b.peso - a.peso), certo, atrasados: velhos, mapas: prontoParaMapas(r), penalidade: r.penalidade };
}
module.exports = { atrasados, prontoParaMapas, analisar, planejarRunas, alvos, ondeProcurar };
