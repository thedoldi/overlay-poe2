// Desfaz uma atualização do próprio overlay. Fica separado e sem depender de mais nada, porque roda antes do resto do
// programa (inicio.js), quando os outros arquivos podem estar trocados pela metade ou com defeito.
'use strict';
const fs = require('fs');
const path = require('path');

const lugares = (dados) => { const p = path.join(dados, 'atualizacao-overlay'); return { pasta: p, ANTES: path.join(p, 'anterior'), DIARIO: path.join(p, 'trocando.json'), TESTE: path.join(p, 'testando.json'), RECUSADA: path.join(p, 'recusada.txt') }; };
const ler = (arq) => { try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return null; } };
// grava ao lado e troca o nome: se o PC desligar no meio, fica o arquivo velho ou o novo, nunca metade
function gravar(arq, conteudo) {
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  fs.writeFileSync(`${arq}.novo`, conteudo);
  try { fs.renameSync(`${arq}.novo`, arq); } catch (e) { fs.rmSync(`${arq}.novo`, { force: true }); throw e; }
}
// d = { raiz, de, para, guardados, novos }: devolve os guardados e tira os que a versão nova criou. O package.json vai por último.
function voltar(dados, d) {
  const { ANTES, DIARIO, TESTE } = lugares(dados);
  for (const n of [...d.guardados].sort((a, b) => (a === 'package.json') - (b === 'package.json'))) gravar(path.join(d.raiz, n), fs.readFileSync(path.join(ANTES, n)));
  for (const n of d.novos) try { fs.rmSync(path.join(d.raiz, n), { force: true }); } catch {} // um arquivo a mais não atrapalha a versão anterior
  for (const a of [DIARIO, TESTE]) fs.rmSync(a, { force: true });
}
// Ao abrir. Devolve 'interrompida' (a troca parou no meio), 'defeito' (a versão nova já falhou ao abrir) ou null (pode seguir).
function aoAbrir(dados, raiz) {
  const { DIARIO, TESTE, RECUSADA } = lugares(dados), troca = ler(DIARIO);
  if (troca && troca.raiz === raiz) { voltar(dados, troca); return 'interrompida'; }
  const t = ler(TESTE);
  if (!t || t.raiz !== raiz) return null;
  if (ler(path.join(raiz, 'package.json'))?.version !== t.para) { fs.rmSync(TESTE, { force: true }); return null; } // a pasta já foi trocada de outro jeito
  if (t.tentativas >= 2) { voltar(dados, t); gravar(RECUSADA, t.para); return 'defeito'; }
  gravar(TESTE, JSON.stringify({ ...t, tentativas: (t.tentativas || 0) + 1 }));
  return null;
}
function desistir(dados, raiz) { // a versão nova deu erro ao abrir: não precisa de outra tentativa
  const { TESTE, RECUSADA } = lugares(dados), t = ler(TESTE);
  if (!t || t.raiz !== raiz) return false;
  voltar(dados, t); gravar(RECUSADA, t.para);
  return true;
}
function funcionou(dados) { // devolve se esta é a primeira vez que a versão nova abre
  const { TESTE } = lugares(dados), era = fs.existsSync(TESTE);
  fs.rmSync(TESTE, { force: true });
  return era;
}
module.exports = { lugares, gravar, voltar, aoAbrir, desistir, funcionou };
