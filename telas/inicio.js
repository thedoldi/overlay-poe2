// Tela inicial: o que mais se usa, a um clique, dito pelo que faz.
/* global mel, est, bld, el, T, irPara, overlay, tecla, buildVelha */
'use strict';
const acao = (titulo, texto, onclick, classe = '') => el('button', { class: `acao ${classe}`, onclick }, el('b', {}, titulo), el('small', {}, texto));
// dois botões diferentes para a mesma tela do jogo: um marca os bônus da campanha, o outro diz onde pôr os pontos
const botaoLerArvore = () => acao('Check my campaign bonuses', `Open the tree in the game (P), then click here. It marks the quest rewards you already have and counts your points. Hotkey: ${tecla('missoes')}`, () => overlay.acao('lerArvore'), 'principal');
const botaoPontos = () => acao('Where to put my points', 'Open the tree in the game (P), then click here. It reads your points and shows the best ones to take.', () => { irPara('build', 'arvore'); overlay.acao('lerPontos'); }, 'principal');
function verInicio() {
  const c = est.campanha, q = bld.saude?.problemas.length, faltam = c?.faltando.length;
  return [
    el('h3', {}, 'With the game open'),
    el('div', { class: 'acoes' },
      botaoPontos(),
      botaoLerArvore(),
      acao('Price an item', 'Hover it in the game and press Ctrl+C.', () => irPara('item')),
      acao('Prices on screen', `Open the inventory, Ritual or Expedition, then click here. Hotkey: ${tecla('tela')}`, () => overlay.acao('lerTela'))),
    el('h3', {}, 'My build'),
    el('div', { class: 'acoes' },
      acao('What to fix', q > 0 ? (q === 1 ? '1 thing to fix, worst first' : `${q} things to fix, worst first`) : 'Finds what is weak and the cheapest fix.', () => irPara('build', 'checkup')),
      acao('Follow a build', 'Copy the link of a guide and see what is missing on your character.', () => irPara('build', 'guia')),
      acao('Find a better item', 'Slot, goal and price. That is all.', () => irPara('melhorias', 'rapida')),
      acao('Best buy for my money', 'Say how much you have.', () => { mel.qual = 'Any slot'; irPara('melhorias', 'rapida'); }),
      acao('Ready for maps?', 'Compares your build with each tier.', () => irPara('build', 'mapas')),
      acao('Update build', buildVelha() ? 'Your saved build looks old.' : 'After you change gear, gems or the tree.', () => irPara('build', 'atualizar'), buildVelha() ? 'velha' : '')),
    el('h3', {}, 'More'),
    el('div', { class: 'acoes' },
      acao('Campaign', faltam > 0 ? (faltam === 1 ? '1 permanent reward missing' : `${faltam} permanent rewards missing`) : 'What to do in each area, and the rewards.', () => irPara('campanha')),
      acao('Price list', 'Currency, runes, essences and more.', () => irPara('tabela'))),
  ];
}
