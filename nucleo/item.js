// Lê o texto que o jogo copia com Ctrl+C (jogo em inglês).
'use strict';

const CATEGORIAS = { // classe do item no jogo -> categoria no site de trade
  Daggers: 'weapon.dagger', Claws: 'weapon.claw', 'One Hand Swords': 'weapon.onesword', 'One Hand Axes': 'weapon.oneaxe',
  'One Hand Maces': 'weapon.onemace', Spears: 'weapon.spear', Flails: 'weapon.flail', 'Two Hand Swords': 'weapon.twosword',
  'Two Hand Axes': 'weapon.twoaxe', 'Two Hand Maces': 'weapon.twomace', Quarterstaves: 'weapon.warstaff', Talismans: 'weapon.talisman',
  Bows: 'weapon.bow', Crossbows: 'weapon.crossbow', Wands: 'weapon.wand', Sceptres: 'weapon.sceptre', Staves: 'weapon.staff', Traps: 'weapon.trap',
  Helmets: 'armour.helmet', 'Body Armours': 'armour.chest', Gloves: 'armour.gloves', Boots: 'armour.boots', Quivers: 'armour.quiver',
  Shields: 'armour.shield', Foci: 'armour.focus', Bucklers: 'armour.buckler',
  Amulets: 'accessory.amulet', Rings: 'accessory.ring', Belts: 'accessory.belt', Jewels: 'jewel',
  'Life Flasks': 'flask.life', 'Mana Flasks': 'flask.mana', Charms: 'flask.charm', Waystones: 'map.waystone', Tablet: 'map.tablet', Relics: 'sanctum.relic',
};
// os bônus no alto da Waystone: é por eles que se compra uma
const BONUS_DO_MAPA = { 'Item Rarity': 'map_iir', 'Pack Size': 'map_packsize', 'Monster Rarity': 'map_rare_monsters', 'Monster Effectiveness': 'map_magic_monsters', 'Waystone Drop Chance': 'map_bonus' };
const TIPOS = ['implicit', 'enchant', 'rune', 'fractured', 'desecrated', 'crafted'];
const ESTADOS = new Set(['Corrupted', 'Twice Corrupted', 'Mirrored', 'Sanctified', 'Split', 'Unmodifiable', 'Unidentified']);

const ehItem = (t) => /^Item Class: .+\r?\n(?:Rarity: )/.test(String(t || '').trimStart());
// parece um item do jogo, só que em outro idioma ("Classe do Item: ..." e traços separando os blocos)
const ehItemEmOutroIdioma = (t) => !ehItem(t) && /^[^\n:]{3,30}: [^\n]+\r?\n[^\n:]{3,30}: /.test(String(t || '')) && /\n-{8}\r?\n/.test(String(t || ''));

const media = (s) => [...s.matchAll(/(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)/g)].reduce((a, m) => a + (+m[1] + +m[2]) / 2, 0);

// "+45(40-49) to maximum Life" -> { texto: "+45 to maximum Life", molde: "+# to maximum life", valores: [45] }
function lerMod(linha, tipo) {
  const texto = linha.replace(/(\d+(?:\.\d+)?)\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, '$1').replace(/ — Unscalable Value$/, '');
  const valores = [];
  const molde = texto.replace(/[+-]?\d+(?:\.\d+)?/g, (n) => { valores.push(parseFloat(n)); return '#'; }).toLowerCase();
  return { texto, molde, valores, tipo };
}

const MARCA = /\s+\((implicit|enchant|rune|fractured|desecrated|crafted)\)$/, IGNORAR = /^\(.*\)$|^(Note|Requires|Sockets|Quality|Grants Skill)\b.*:/;
// Os blocos que não são mods: a história dos únicos e as instruções de uso ("Right click to drink...").
// Na cópia detalhada os mods vêm com título; na simples, sem marca no fim da linha só o primeiro bloco é de mods.
function blocosDeTexto(blocos, unico, outraCoisa) {
  const depois = blocos.slice(blocos.findIndex((b) => b.some((l) => l.startsWith('Item Level: '))) + 1), r = new Set();
  if (depois.length === blocos.length) return r;
  const detalhada = depois.some((b) => b.some((l) => l.startsWith('{')));
  let jaTeve = false;
  for (const b of depois) {
    if (b.some((l) => l.startsWith('{'))) continue;
    const soltas = b.filter((l) => !MARCA.test(l) && !outraCoisa(l));
    if (!soltas.length) continue;
    const historia = unico && !soltas.some((l) => /\d/.test(l)) && /[.!?]["'”’]?$/.test(soltas.at(-1));
    if ((detalhada && !b.some((l) => MARCA.test(l))) || jaTeve || historia) r.add(b); else jaTeve = true;
  }
  return r;
}

function ler(texto) {
  if (!ehItem(texto)) return null;
  const limpo = String(texto).replace(/\r/g, '').trim();
  const blocos = limpo.split(/\n-{8}\n?/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  const item = {
    texto: limpo, classe: '', raridade: '', nome: '', base: '', categoria: null, pilha: 1, nivel: null, nivelGema: null, tier: null,
    corrompido: false, identificado: true, pdps: 0, edps: 0, ar: 0, ev: 0, es: 0, mapa: [], mods: [],
  };
  const nomes = [];
  for (const l of blocos[0]) {
    if (l.startsWith('Item Class: ')) item.classe = l.slice(12);
    else if (l.startsWith('Rarity: ')) item.raridade = l.slice(8);
    else nomes.push(l);
  }
  item.nome = nomes[0] || '';
  item.base = (nomes[1] || nomes[0] || '').replace(/^Superior /, '');
  if (nomes.length < 2) item.nome = item.base;
  item.categoria = CATEGORIAS[item.classe] || (/Shields$/.test(item.classe) ? 'armour.shield' : null);

  item.tier = +(/^Waystone \(Tier (\d+)\)/.exec(item.base)?.[1] || 0) || null;
  let fisico = 0, elemental = 0, aps = 0;
  const PROPRIEDADES = [
    [/^Stack Size: ([\d.,]+)/, (m) => { item.pilha = parseInt(m[1].replace(/[.,]/g, ''), 10) || 1; }],
    [/^Item Level: (\d+)/, (m) => { item.nivel = +m[1]; }],
    [/^Level: (\d+)/, (m) => { item.nivelGema = +m[1]; }],
    [/^Waystone Tier: (\d+)/, (m) => { item.tier = +m[1]; }],
    [new RegExp(`^(${Object.keys(BONUS_DO_MAPA).join('|')}): \\+?(\\d+)%`), (m) => { item.mapa.push({ chave: BONUS_DO_MAPA[m[1]], nome: m[1], valor: +m[2] }); }],
    [/^Physical Damage: (.+)/, (m) => { fisico += media(m[1]); }],
    [/^(?:Elemental|Fire|Cold|Lightning) Damage: (.+)/, (m) => { elemental += media(m[1]); }],
    [/^Attacks per Second: ([\d.]+)/, (m) => { aps = +m[1]; }],
    [/^Armour: (\d+)/, (m) => { item.ar = +m[1]; }],
    [/^Evasion Rating: (\d+)/, (m) => { item.ev = +m[1]; }],
    [/^Energy Shield: (\d+)/, (m) => { item.es = +m[1]; }],
  ];
  const prosa = blocosDeTexto(blocos, item.raridade === 'Unique', (l) => ESTADOS.has(l) || /^Unidentified/.test(l) || IGNORAR.test(l) || PROPRIEDADES.some(([re]) => re.test(l)));
  if (prosa.size) item.texto = blocos.filter((b) => !prosa.has(b)).map((b) => b.join('\n')).join('\n--------\n'); // também não vai para o Path of Building
  let passouNivel = false;
  for (const bloco of blocos.slice(1)) {
    if (prosa.has(bloco)) continue;
    const temNivel = bloco.some((l) => l.startsWith('Item Level: '));
    let tipo = null; // o cabeçalho "{ Implicit Modifier }" da cópia detalhada vale para as linhas de baixo
    for (const l of bloco) {
      if (ESTADOS.has(l) || /^Unidentified/.test(l)) {
        if (/Corrupted$/.test(l)) item.corrompido = true;
        if (/^Unidentified/.test(l)) item.identificado = false;
        continue;
      }
      const p = PROPRIEDADES.find(([re]) => re.test(l));
      if (p) { p[1](p[0].exec(l)); continue; }
      if (!passouNivel || temNivel) continue;
      if (l.startsWith('{')) { const c = l.toLowerCase(); tipo = TIPOS.find((t) => c.includes(t)) || 'explicit'; continue; }
      if (IGNORAR.test(l)) continue;
      const fim = MARCA.exec(l);
      const mod = lerMod(fim ? l.slice(0, fim.index) : l, fim ? fim[1] : tipo || 'explicit');
      item.mods.push(mod);
    }
    if (temNivel) passouNivel = true;
  }
  item.pdps = fisico * aps; item.edps = elemental * aps;
  item.equipamento = !!item.categoria && !/^(map|sanctum)/.test(item.categoria);
  return item;
}
module.exports = { ler, ehItem, ehItemEmOutroIdioma, lerMod, CATEGORIAS };
