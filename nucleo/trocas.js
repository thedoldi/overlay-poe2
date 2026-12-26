// Itens que você diz estar usando ("Estou usando este item"), por cima da build salva no Path of Building.
// O arquivo da build nunca é mudado: as trocas ficam em trocas.json e somem quando você salva a build de novo no Path of Building.
'use strict';
const fs = require('fs');
function criar(arquivo) {
  let dados = {}, versao = 0;
  try { dados = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch {}
  const salvar = () => { versao++; fs.writeFileSync(arquivo, JSON.stringify(dados, null, 1)); };
  const de = (b) => (dados[b.arquivo]?.em === b.em ? dados[b.arquivo].itens : {});
  return {
    versao: () => versao,
    lista: (b) => Object.entries(de(b)).map(([lugar, x]) => ({ lugar, ...x })),
    vestir(b, lugar, texto, nome) { dados[b.arquivo] = { em: b.em, itens: { ...de(b), [lugar]: { texto, nome } } }; salvar(); },
    tirar(b, lugar) { const itens = { ...de(b) }; delete itens[lugar]; dados[b.arquivo] = { em: b.em, itens }; salvar(); },
  };
}
module.exports = { criar };
