// De quem é a linha "Fulano (Classe) is now level 63"? O registro do jogo mostra também quem está no seu grupo, e guarda personagens
// antigos. Provas de que é seu, da mais forte para a mais fraca:
//   você disse que é, ou que não é
//   o Path of Building guarda na build a marca (sha1) do nome do personagem importado
//   nome que entrou na sua área ou saiu dela é de outra pessoa: o jogo não escreve isso do seu
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const DIA = 86400000;

const soNome = (chave) => chave.replace(/ \([^)]*\)$/, '');
const classeDe = (chave) => /\(([^)]*)\)$/.exec(chave)?.[1] || '';
const marcaDe = (chave) => crypto.createHash('sha1').update(Buffer.from(soNome(chave), 'latin1')).digest('hex'); // o registro é lido em latin1: assim voltam os bytes certos dos acentos
const legivel = (chave) => Buffer.from(chave, 'latin1').toString('utf8');

const lidas = new Map(); // arquivo -> { em, marca }
function marcaDaBuild(arquivo) {
  try {
    const em = fs.statSync(arquivo).mtimeMs;
    if (lidas.get(arquivo)?.em !== em) lidas.set(arquivo, { em, marca: /\blastCharacterHash="([0-9a-f]{40})"/i.exec(fs.readFileSync(arquivo, 'utf8'))?.[1].toLowerCase() || null });
    return lidas.get(arquivo).marca;
  } catch { return null; }
}

// guardado: { meus: [], outros: [] }, o que você respondeu; marcas(): Set com as marcas das builds salvas
function criar({ guardado, marcas = () => new Set() }) {
  const vistos = new Map(), visitas = new Set(); // chave -> { nivel, quando }
  function meu(chave) { // true, false ou null (não dá para saber)
    if (guardado.meus.includes(chave)) return true;
    if (guardado.outros.includes(chave)) return false;
    if (marcas().has(marcaDe(chave))) return true;
    return visitas.has(soNome(chave)) ? false : null;
  }
  const podeSer = () => [...vistos.keys()].filter((c) => meu(c) !== false).length; // quantos podem ser seus
  return {
    meu, vistos, podeSer,
    subiu(chave, nivel, quando) { const v = vistos.get(chave); if (v && quando < v.quando) return; vistos.delete(chave); vistos.set(chave, { nivel, quando }); }, // o último que subiu fica no fim
    visita(nome) { visitas.add(nome); },
    responder(chave, sim) { for (const l of ['meus', 'outros']) guardado[l] = guardado[l].filter((c) => c !== chave); guardado[sim ? 'meus' : 'outros'].push(chave); },
    // o nível, pelo registro, do personagem de uma build. Linha de antes de a build ser salva não conta: é de um personagem antigo ou já está na build
    nivelDe({ marca, classes, salvaEm = 0, atual }) {
      const certo = [...vistos].filter(([c, v]) => (marca ? marcaDe(c) === marca : c === atual && classes.includes(classeDe(c)) && (meu(c) || (meu(c) === null && podeSer() === 1))) && !(v.quando < salvaEm - (marca ? DIA : 0)));
      return certo.at(-1)?.[1].nivel ?? null;
    },
  };
}
module.exports = { criar, marcaDaBuild, marcaDe, classeDe, legivel };
