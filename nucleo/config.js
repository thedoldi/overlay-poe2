// Configuração do overlay. Os valores de fábrica ficam aqui; o que você muda na janela Settings vai para config.json.
'use strict';
const fs = require('fs');
const path = require('path');

const PADRAO = {
  idioma: '',           // 'pt', 'en' ou vazio = o mesmo do Windows. As traduções ficam em telas/idiomas.js
  jogoPt: false,        // vira true sozinho quando você copia um item com o jogo em português
  // teclas, no formato do Electron. O preço de um item usa o Ctrl+C do próprio jogo.
  teclas: {
    tela: 'Control+Shift+E',      // preços do inventário, da Expedição e do Ritual
    missoes: 'Control+Shift+Q',   // lê o painel de missões
    mostrar: 'Control+Shift+O',   // mostra ou esconde o painel
    mover: 'Control+Shift+M',     // solta ou prende o painel
    recolher: 'Control+Shift+K',  // bolinha ou painel
  },
  liga: '',             // vazio = a liga nova da vez
  painel: { x: 18, y: 90, zoom: 1, icone: true, largura: 540, altura: 0 }, // icone: true = abre como uma bolinha; clicar nela abre o painel. altura 0 = a do conteúdo
  busca: {
    fator: 0.9,         // 1ª busca: cada mod vale pelo menos 90% do valor do item
    fatorFolgado: 0.8,  // 2ª busca, só quando a 1ª não acha nada
    margemLimite: 0.7,  // para de buscar em 70% do limite do site de trade
  },
  venderDe: 5,          // em exalted: item que vale isto ou mais ganha a palavra Vender
  melhorias: {          // aba Upgrades
    objetivo: 'dano',   // 'dano', 'vida' ou 'ambos'
    nivel: 0,           // nível máximo exigido pelo item; 0 = o nível da sua build
    moeda: 'divine',    // moeda do preço máximo: 'chaos', 'exalted' ou 'divine'
    precos: { chaos: 10, exalted: 50, divine: 1 }, // o preço máximo de cada moeda; 0 = sem limite
    rapida: { lugar: '', objetivos: {} }, // busca rápida: o último lugar, e o objetivo escolhido em cada um
    semPerderVida: false,
    build: {            // busca para a build inteira
      modo: 'total',    // 'total' = um valor para tudo, 'cada' = um valor por item
      total: { chaos: 50, exalted: 300, divine: 5 }, cada: {}, // cada: { 'Weapon 1': { divine: 2 } }; sem valor = o preço máximo de cima
      fora: {},         // lugares que você não quer mexer: { Belt: true }
    },
    prioridades: {},    // por lugar: { 'Weapon 1': { exigir: 0 = todos ou quantos no mínimo, mods: [{ id, texto, min = o que você pede, de/ate = a faixa do mod }] } }
    ordem: 'caro',      // por onde começar a ler: 'caro' = perto do preço máximo, 'barato' = os mais baratos
  },
  pob: {
    ligado: true,
    atualizar: true,    // mantém o Path of Building instalado em dia
    pasta: '',          // vazio = procura sozinho
    build: '',          // vazio = a build salva por último
    distro: '',         // vazio = no WSL, se houver uma distribuição que não seja do Docker, senão direto no Windows; 'windows' = sempre no Windows
  },
  avisarVersao: true,   // olha no GitHub se há uma versão nova do overlay e avisa; instalar é sempre com um clique
  log: '',              // Client.txt; vazio = procura sozinho
};

function juntar(base, extra) {
  const r = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    const ehObj = v && typeof v === 'object' && !Array.isArray(v);
    r[k] = ehObj && base[k] && typeof base[k] === 'object' ? juntar(base[k], v) : v;
  }
  return r;
}

function abrir(pasta) {
  const arquivo = path.join(pasta, 'config.json');
  let dados = PADRAO;
  try { dados = juntar(PADRAO, JSON.parse(fs.readFileSync(arquivo, 'utf8'))); } catch {}
  return {
    get dados() { return dados; },
    mudar(parte) {
      dados = juntar(dados, parte);
      fs.mkdirSync(pasta, { recursive: true });
      fs.writeFileSync(arquivo, JSON.stringify(dados, null, 2));
      return dados;
    },
  };
}
module.exports = { PADRAO, abrir, juntar };
