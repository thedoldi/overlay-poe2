// Um número que se muda de dois jeitos: − e + (segurar anda mais rápido) ou clicar nele e digitar num teclado na tela.
// O painel nunca recebe o teclado de verdade: ele é do jogo.
/* global el, n, desenhar */
'use strict';
const digitando = { chave: null, texto: '' };
let segurando = null; // { relogio, guardar }
function soltar() { if (!segurando) return; const { relogio, guardar } = segurando; segurando = null; clearTimeout(relogio); guardar(); }
if (typeof document !== 'undefined') for (const e of ['pointerup', 'pointercancel', 'mouseleave']) document.addEventListener(e, soltar);
if (typeof document !== 'undefined') document.addEventListener('pointermove', (e) => { if (!(e.buttons & 1)) soltar(); }); // o aviso de que o botão soltou pode se perder
function segurar(andar, guardar) {
  soltar();
  const comeco = Date.now(), dar = () => { const t = Date.now() - comeco; andar(t > 2500 ? 10 : t > 1200 ? 5 : 1); segurando.relogio = setTimeout(dar, t ? 70 : 400); };
  segurando = { relogio: null, guardar }; dar();
}
// o próximo valor; andando rápido, para em múltiplos redondos do salto
function proximo(v, lado, passo, vezes) {
  const p = passo * vezes, q = v / p, folga = 1e-6;
  return Math.round((vezes === 1 ? v + lado * p : (lado > 0 ? Math.floor(q + folga) + 1 : Math.ceil(q - folga) - 1) * p) * 100) / 100;
}
/* chave: nome único na tela; valor: o de agora; ler: devolve o valor vivo enquanto se segura; mudar(v): guarda na memória; guardar(): grava, ao soltar
   passo(v), min, max; texto(v): como aparece; semLimite: valor 0 = sem limite, e este é o número de onde o − parte; nota: linha no teclado */
function numero(chave, { ler, mudar, guardar = () => {}, passo = () => 1, min = 0, max = 99999, texto = (v) => n(v, 2), semLimite, negativo, nota }) {
  const dentro = (v) => Math.min(max, Math.max(min, v)), por = (v) => { mudar(v); desenhar(); }, aberto = digitando.chave === chave;
  const andar = (lado) => (vezes) => { const v = ler(); if (semLimite && !v) { if (lado < 0) por(semLimite); return; } por(dentro(proximo(v, lado, passo(v), vezes))); };
  const botao = (lado, sinal) => el('button', { class: 'passo-num', title: 'Hold to go faster', onpointerdown: (e) => { if (!e.button) { digitando.chave = null; segurar(andar(lado), guardar); } }, onclick: (e) => { if (!e.detail) { andar(lado)(1); guardar(); } } }, sinal);
  const fechar = () => { digitando.chave = null; desenhar(); };
  const valer = (v) => { digitando.chave = null; por(v); guardar(); };
  const pronto = () => { const v = parseFloat(digitando.texto); if (!Number.isFinite(v)) return fechar(); valer(semLimite && !v ? 0 : dentro(negativo ? -v : v)); };
  const digitar = (d) => () => { const t = digitando.texto; digitando.texto = d === '⌫' ? t.slice(0, -1) : (d === '.' && t.includes('.')) || t.length >= 7 ? t : t + d; desenhar(); };
  return [
    botao(-1, '−'),
    el('button', { class: `num${aberto ? ' aberto' : ''}`, title: 'Click to type the number', onclick: () => { Object.assign(digitando, { chave: aberto ? null : chave, texto: '' }); desenhar(); setTimeout(() => document.querySelector('.teclado')?.scrollIntoView({ block: 'nearest' }), 80); } }, aberto ? `${digitando.texto}▏` : semLimite && !ler() ? 'No limit' : texto(ler())),
    botao(1, '+'),
    aberto && el('div', { class: 'teclado' }, nota && el('p', { class: 'fraco' }, nota),
      el('div', { class: 'numeros' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((d) => el('button', { onclick: digitar(d) }, d))),
      el('div', { class: 'linha-botoes' }, el('button', { class: 'forte', onclick: pronto }, 'OK'), semLimite && el('button', { onclick: () => valer(0) }, 'No limit'), el('button', { onclick: fechar }, 'Cancel'))),
  ];
}
if (typeof module !== 'undefined') module.exports = { proximo };
