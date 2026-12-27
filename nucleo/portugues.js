// Item copiado com o jogo em português -> o mesmo texto em inglês, que é o que o Path of Building e o resto do overlay leem.
// O dicionário (dados/itens-pt.json) é feito por ferramentas/gerar-pt.js. Linha que não estiver nele sai da conta e é avisada.
'use strict';
const fs = require('fs');
const path = require('path');

const chaveMod = (s) => s.replace(/\u3164/g, '').replace(/[+-](?=#)/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const ehItemPt = (t) => /^Classe do Item: .+\r?\nRaridade: /.test(String(t || '').trimStart());

const RARIDADES = { Normal: 'Normal', 'Mágico': 'Magic', Raro: 'Rare', 'Único': 'Unique', Gema: 'Gem', Moeda: 'Currency', 'Missão': 'Quest' };
const PROPRIEDADES = {
  'Nível do Item': 'Item Level', 'Nível': 'Level', 'Tamanho da Pilha': 'Stack Size', Encaixes: 'Sockets', Qualidade: 'Quality', 'Dano Físico': 'Physical Damage',
  'Dano Elemental': 'Elemental Damage', 'Dano Elétrico': 'Lightning Damage', 'Dano de Frio': 'Cold Damage', 'Dano de Fogo': 'Fire Damage', 'Dano de Caos': 'Chaos Damage',
  'Chance de Golpe Crítico': 'Critical Hit Chance', 'Ataques por Segundo': 'Attacks per Second', 'Tempo de Recarga': 'Reload Time', Armadura: 'Armour', 'Evasão': 'Evasion Rating',
  'Escudo de Energia': 'Energy Shield', 'Salvaguarda Rúnica': 'Runic Ward', 'Chance de Bloqueio': 'Block chance', 'Espaços de Patuás': 'Charm Slots', 'Espírito': 'Spirit',
  'Nível da Pedra-guia': 'Waystone Tier', Raio: 'Radius', Nota: 'Note', 'Nível da Área': 'Area Level',
  'Tamanho de Grupos de Monstros': 'Pack Size', 'Chance de obtenção de Pedra-guia': 'Waystone Drop Chance', 'Raridade de Itens': 'Item Rarity', 'Raridade de Monstros': 'Monster Rarity', 'Efetividade dos Monstros': 'Monster Effectiveness',
};
const ESTADOS = { Corrompido: 'Corrupted', 'Corrompido Duas Vezes': 'Twice Corrupted', Espelhado: 'Mirrored', Santificado: 'Sanctified', 'Não Modificável': 'Unmodifiable', 'Item Rompido': 'Fractured Item' };
// título de cada mod na cópia detalhada (Ctrl+Alt+C); a ordem importa: "de Prefixo" pode vir junto com "Rompido"
const TITULOS = [[/rompido/i, 'Fractured Modifier'], [/profanado/i, 'Desecrated Modifier'], [/criou|criado/i, 'Crafted Modifier'], [/implícito/i, 'Implicit Modifier'], [/melhoria/i, 'Enhancement'], [/prefixo/i, 'Prefix Modifier'], [/sufixo/i, 'Suffix Modifier'], [/único/i, 'Unique Modifier']];
const CLASSES = { // classe no dicionário -> como o jogo em inglês escreve
  Dagger: 'Daggers', 'One Hand Sword': 'One Hand Swords', 'One Hand Axe': 'One Hand Axes', 'One Hand Mace': 'One Hand Maces', Spear: 'Spears', Flail: 'Flails', 'Two Hand Sword': 'Two Hand Swords',
  'Two Hand Axe': 'Two Hand Axes', 'Two Hand Mace': 'Two Hand Maces', Warstaff: 'Quarterstaves', Talisman: 'Talismans', Bow: 'Bows', Crossbow: 'Crossbows', Wand: 'Wands', Sceptre: 'Sceptres', Staff: 'Staves',
  TrapTool: 'Traps', Helmet: 'Helmets', 'Body Armour': 'Body Armours', Gloves: 'Gloves', Boots: 'Boots', Quiver: 'Quivers', Shield: 'Shields', Targe: 'Shields', CrestShield: 'Shields', Focus: 'Foci',
  Buckler: 'Bucklers', Amulet: 'Amulets', Ring: 'Rings', Belt: 'Belts', Jewel: 'Jewels', Charm: 'Charms', Map: 'Waystones', TowerAugment: 'Tablet', Relic: 'Relics', Currency: 'Stackable Currency', GEM: 'Skill Gems',
};
const NUMERO = /[+-]?\d+(?:\.\d+)?/g;

let dic = null;
function dicionario() {
  if (!dic) {
    dic = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'dados', 'itens-pt.json'), 'utf8'));
    // só as bases (não os únicos), da mais comprida para a mais curta: "Anel de Rubi Prismático" antes de "Anel de Rubi"
    dic.bases = Object.entries(dic.itens).filter(([, v]) => v.some(([, c]) => c && c !== 'UNIQUE' && c !== 'GEM')).map(([n]) => n).sort((a, b) => b.length - a.length);
  }
  return dic;
}

// "Velocidade de ataque aumentada em 12%" -> "12% increased Attack Speed"; null quando não conhece
function traduzirMod(linha) {
  const texto = linha.replace(/(\d+(?:\.\d+)?)\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, '$1');
  const { mods } = dicionario(), nums = texto.match(NUMERO) || [];
  if (nums.length > 6) return null;
  // um número pode ser valor sorteado ("#") ou fazer parte do texto ("a cada 5 segundos"): primeiro todos como valor
  const combinacoes = Array.from({ length: 2 ** nums.length }, (_, i) => i).sort((a, b) => uns(a) - uns(b));
  for (const fixos of combinacoes) {
    let i = 0; const valores = [];
    const molde = texto.replace(NUMERO, (n) => { if (fixos & (1 << i++)) return n; valores.push(n); return '#'; });
    let achou = mods[chaveMod(molde)];
    if (!achou) continue;
    const negativo = (s) => /^-#|\b(less|reduced)\b/.test(s);
    if (Array.isArray(achou)) { // o português escreve "+20% de dano" ou "-20% de dano"; o inglês troca a palavra: more, less
      const menos = String(valores[0]).startsWith('-'), certos = achou.filter((s) => negativo(s) === menos);
      if (certos.length !== 1) return null;
      achou = certos[0];
    }
    let v = 0;
    return achou.replace(/([+-]?)#(%? (?:more|less|increased|reduced)\b)?/g, (_, sinal, palavra) => { const n = valores[v++]; return (sinal || palavra ? sinal.replace('+', '') + n.replace(/^[+-]/, '') : n) + (palavra || ''); }).replace(/\n/g, ' ');
  }
  return null;
}
const uns = (n) => { let c = 0; for (; n; n >>= 1) c += n & 1; return c; };

function traduzir(original) {
  if (!ehItemPt(original)) return null;
  const { itens, bases } = dicionario();
  const blocos = String(original).replace(/\r/g, '').trim().split(/\n-{8}\n?/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  const nomes = blocos[0].slice(2), rar = RARIDADES[blocos[0][1].replace('Raridade: ', '')] || 'Normal';
  const semEnfeite = (s) => s.replace(/ (Superior|Excepciona(l|is))$/, ''), superior = nomes.some((s) => / Superior$/.test(s));
  const linhaBase = semEnfeite(nomes[1] || nomes[0] || ''), nomeBase = itens[linhaBase] ? linhaBase : bases.find((b) => linhaBase.includes(b));
  const opcoes = (itens[nomeBase] || []).filter(([, c]) => c !== 'UNIQUE'), base = opcoes[0]?.[0] || linhaBase, classe = opcoes[0]?.[1];
  const unico = nomes[1] && rar === 'Unique' ? (itens[nomes[0]] || []).find(([, c, b]) => c === 'UNIQUE' && (!b || opcoes.some(([n]) => n === b)))?.[0] : null;
  const escrito = superior && rar === 'Normal' ? `Superior ${base}` : base;
  const saida = [[`Item Class: ${CLASSES[classe] || classe || blocos[0][0].slice(16)}`, `Rarity: ${rar}`, ...(nomes[1] ? [unico || nomes[0], escrito] : [escrito])]];
  const semTraducao = opcoes.length > 1 ? [`${nomeBase}: ${opcoes.map(([n]) => n).join(' / ')}?`] : [];
  if (!opcoes.length) semTraducao.push(linhaBase);
  if (rar === 'Unique' && nomes[1] && !unico) semTraducao.push(nomes[0]);

  let passouNivel = false;
  for (const bloco of blocos.slice(1)) {
    const novo = [], temNivel = bloco.some((l) => l.startsWith('Nível do Item: '));
    for (let i = 0; i < bloco.length; i++) {
      const l = bloco[i], p = /^([^:]+): ?(.*)$/.exec(l);
      if (ESTADOS[l]) { novo.push(ESTADOS[l]); continue; }
      if (/^Sem Identificação/.test(l)) { novo.push('Unidentified'); continue; }
      if (p && PROPRIEDADES[p[1]]) { novo.push(`${PROPRIEDADES[p[1]]}: ${p[2].replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')}`); continue; }
      if (/^Requer: /.test(l)) { novo.push(l.replace('Requer: ', 'Requires: ').replace(/Nível/, 'Level').replace(/\bFor(ça)?\b/, 'Str').replace(/\bDes(treza)?\b/, 'Dex').replace(/\bInt(eligência)?\b/, 'Int')); continue; }
      if (/^Concede Habilidade: /.test(l)) { const m = /^Concede Habilidade: (?:Nível (\d+) )?(.+)$/.exec(l), g = itens[m[2]]?.find(([, c]) => c === 'GEM'); novo.push(`Grants Skill: ${m[1] ? `Level ${m[1]} ` : ''}${g ? g[0] : m[2]}`); continue; }
      if (l.startsWith('{')) { const t = TITULOS.find(([re]) => re.test(l)); novo.push(`{ ${t ? t[1] : 'Modifier'} }`); continue; }
      if (!passouNivel && !/\((implicit|enchant|rune)\)$/.test(l)) continue; // requisitos e outras linhas antes do nível
      if (/^\(.*\)$/.test(l)) continue;                                         // explicação entre parênteses
      // um mod pode ocupar mais de uma linha
      let feito = false;
      for (let j = Math.min(bloco.length, i + 4); j > i && !feito; j--) {
        const junto = bloco.slice(i, j).join(' '), fim = /\s+\((implicit|enchant|rune|fractured|desecrated|crafted)\)$/.exec(junto);
        const t = traduzirMod((fim ? junto.slice(0, fim.index) : junto).replace(/ — Valor não escalável$/, ''));
        if (t) { novo.push(t + (fim ? ` (${fim[1]})` : '')); i = j - 1; feito = true; }
      }
      if (!feito && CLASSES[classe] && !/^(GEM|Currency)$/.test(classe) && (/\d/.test(l) || rar !== 'Unique')) semTraducao.push(l); // sem número num único é a história do item
    }
    if (temNivel) passouNivel = true;
    if (novo.length) saida.push(novo);
  }
  return { texto: saida.map((b) => b.join('\n')).join('\n--------\n'), nome: nomes[0], base: nomes[1] || nomes[0], semTraducao };
}
// nomes em português -> inglês, para as listas lidas da tela
const nomesPt = () => Object.entries(dicionario().itens).map(([pt, v]) => [pt, v[0][0]]);
module.exports = { traduzir, traduzirMod, ehItemPt, chaveMod, nomesPt };
