// Primeiros passos: o que falta instalar para o overlay calcular a build. Os preços funcionam sem nada disto.
/* global est, el, desenhar, cartao, irPara, mostrarIcone, avisar, outraBuild, pedirEquipados, mel, overlay */
'use strict';
const pre = { falta: null, conferindo: false, avisou: false };
const faltaPreparo = () => est.config.pob !== false && pre.falta && !(pre.falta.pob && pre.falta.build);
async function verPreparo(deNovo) {
  if (pre.conferindo) return;
  pre.conferindo = true; if (deNovo) desenhar();
  const r = await overlay.preparo(!!deNovo);
  pre.conferindo = false;
  const faltava = faltaPreparo();
  if (r.erro) { if (deNovo) avisar(r.erro); } else pre.falta = r;
  if (!r.erro && (deNovo || faltava)) {
    if (!faltaPreparo()) { avisar('All set. Your build is being read.'); outraBuild(); mel.equipados = null; if (est.aba === 'melhorias') pedirEquipados(); } else if (deNovo) avisar('Something is still missing.');
  } else if (faltaPreparo() && !pre.avisou) {
    pre.avisou = true;
    if (est.icone) cartao('preparo', 'Prices already work', 'To compare items with your build, click here and see what is missing.', 20, () => { irPara('build', 'checkup'); mostrarIcone(false); });
  }
  desenhar();
}
function passo(feito, n, titulo, texto, ...botoes) {
  return el('div', { class: `passo${feito ? ' feito' : ''}` }, el('i', {}, feito ? '✓' : String(n)), el('div', {}, el('b', {}, titulo), !feito && el('p', {}, texto), !feito && botoes.length > 0 && el('div', { class: 'linha-botoes' }, botoes)));
}
function telaPreparo() {
  const f = pre.falta;
  return [
    el('h2', {}, 'First steps'),
    el('p', {}, 'Prices and the campaign guide already work. These steps are only for comparing items with your build, and you do them once.'),
    passo(f.pob, 1, 'Path of Building for PoE2', 'It is a free program that does the build maths. Download the installer (Setup.exe) and install it.', el('button', { onclick: () => overlay.baixarPob() }, 'Open the official download page')),
    passo(f.build, 2, 'Your build saved there', 'Open Path of Building, import your character, or paste a build code, and click Save.'),
    el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', disabled: pre.conferindo ? '' : undefined, onclick: () => verPreparo(true) }, pre.conferindo ? 'Checking…' : 'Check again'),
      el('button', { onclick: () => { est.config.pob = false; overlay.salvar({ pob: { ligado: false } }); desenhar(); } }, 'I only want prices')),
  ];
}
setTimeout(() => { if (est.config.pob !== false) verPreparo(); }, 2500);
