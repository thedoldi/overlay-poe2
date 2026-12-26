// A marca em cima da árvore do jogo, enquanto está ligada. O caro é fotografar a janela inteira e procurar a árvore nela, então isso
// só acontece quando algo mudou. No resto do tempo ele olha três pedacinhos da tela, duas vezes por segundo:
//   título "Passive Skills" -> sumiu: a árvore fechou, a marca apaga
//   número de Skill Points  -> mudou: você pôs um ponto; olha quais do caminho já estão pegos e apaga a marca se não sobrou ponto
//   uma faixa no meio       -> mudou: a árvore andou; aí sim procura a árvore de novo e redesenha
// Quando a marca apaga, o laço acaba e nada mais olha a tela.
'use strict';
const { lerEstados } = require('./passivas.js');
const CALMO = 500, MEXENDO = 200, PINTAR = 200; // ms entre olhadas; tempo para o desenho novo chegar à tela
const NO_MAXIMO = 300000; // sem nada acontecer
const FALHAS = 5;

// pedaços da tela, em pixels da janela do jogo. O título tem duas metades: o painel do overlay costuma cobrir a da esquerda
function pedacos(w, h) {
  const c = (x, y, l, a) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(l), h: Math.round(a) });
  return { titulo: [c(w / 2 + 0.01 * h, 0.011 * h, 0.09 * h, 0.018 * h), c(w / 2 - 0.1 * h, 0.011 * h, 0.09 * h, 0.018 * h)], pontos: c(w - 0.075 * h, 0.009 * h, 0.055 * h, 0.023 * h), faixa: c(0, 0.5 * h, w, 4) };
}
function recortar(foto, c) {
  const px = Buffer.alloc(c.w * c.h * 4);
  for (let y = 0; y < c.h; y++) foto.px.copy(px, y * c.w * 4, ((c.y + y) * foto.w + c.x) * 4, ((c.y + y) * foto.w + c.x + c.w) * 4);
  return px;
}
const cinzas = (px) => { const r = new Float32Array(px.length / 4); for (let i = 0; i < r.length; i++) r[i] = px[i * 4] * 0.11 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.3; return r; };
// 0 = igual; perto de 1 = outra coisa. O contraste do próprio desenho é a medida, então um fundo escuro não vira "igual"
function mudanca(a, b) {
  const x = cinzas(a), y = cinzas(b); let d = 0, v = 0, mx = 0, my = 0;
  for (let i = 0; i < x.length; i++) { mx += x[i]; my += y[i]; }
  mx /= x.length; my /= x.length;
  for (let i = 0; i < x.length; i++) { d += Math.abs(x[i] - y[i]); v += Math.max(Math.abs(x[i] - mx), Math.abs(y[i] - my)); }
  return d / Math.max(v, x.length * 2);
}
// "Skill Points: 0". O leitor do Windows costuma pular um 0 sozinho, então ele é reconhecido pela forma: um desenho só, com um buraco alto no meio
function ehZero(px, w, h) {
  const g = cinzas(px), claro = (x, y) => g[y * w + x] > 125, alto = new Uint8Array(w * h);
  let desenhos = 0, caixa = null;
  const encher = (x0, y0, pode) => {
    const fila = [[x0, y0]], r = { x0, y0, x1: x0, y1: y0, n: 0 }; alto[y0 * w + x0] = 1;
    while (fila.length) {
      const [x, y] = fila.pop(); r.n++; r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y);
      for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (a >= 0 && b >= 0 && a < w && b < h && !alto[b * w + a] && pode(a, b)) { alto[b * w + a] = 1; fila.push([a, b]); }
    }
    return r;
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (claro(x, y) && !alto[y * w + x]) { const r = encher(x, y, claro); if (r.y1 - r.y0 + 1 >= h * 0.3) { desenhos++; caixa = r; } }
  if (desenhos !== 1) return false;
  const L = caixa.x1 - caixa.x0 + 1, A = caixa.y1 - caixa.y0 + 1; if (L > A || L < A * 0.4) return false;
  const dentro = (x, y) => x >= caixa.x0 && x <= caixa.x1 && y >= caixa.y0 && y <= caixa.y1 && !claro(x, y), buracos = [];
  for (let y = caixa.y0; y <= caixa.y1; y++) for (let x = caixa.x0; x <= caixa.x1; x++) if (dentro(x, y) && !alto[y * w + x]) { const r = encher(x, y, dentro); if (r.x0 > caixa.x0 && r.x1 < caixa.x1 && r.y0 > caixa.y0 && r.y1 < caixa.y1) buracos.push(r); }
  return buracos.length === 1 && buracos[0].y1 - buracos[0].y0 + 1 >= A * 0.5;
}
// tira do caminho o que já está pego. passos: [{ n, pontos: [{ x, y, grande }] }]; o primeiro ponto de cada um é de onde ele sai
function tirarPegos(passos, foto, e, tapado = () => false) {
  const nos = new Map(); for (const p of passos) for (const c of p.pontos.slice(1)) nos.set(`${c.x} ${c.y}`, { id: `${c.x} ${c.y}`, x: c.x, y: c.y, t: c.grande ? 'Notable' : 'Normal' });
  const { pegos } = lerEstados(foto, e, [...nos.values()].filter((n) => !tapado(e.cx + n.x * e.s, e.cy + n.y * e.s)));
  // um ponto só pode ser pego depois dos de trás: vale o último pego de cada caminho
  return passos.map((p) => { const i = p.pontos.findLastIndex((c, k) => k > 0 && pegos.has(`${c.x} ${c.y}`)); return i > 0 ? { ...p, pontos: p.pontos.slice(i) } : p; }).filter((p) => p.pontos.length > 1);
}

// m: { passos, e, tela: { w, h }, foto, tapados }. O resto vem de fora, para dar para testar sem jogo:
//   ligada() ainda é esta marca · pausada() outra leitura em andamento · olhar(caixas) -> pixels de cada uma · pequena() · inteira()
//   achar(foto, opcoes) · desenhar(m) · esconder() · coberta(caixa) o painel do overlay está por cima
async function acompanhar(m, { ligada, pausada = () => false, olhar, pequena, inteira, achar, desenhar, esconder, coberta = () => false, dormir, agora = Date.now }) {
  const P = pedacos(m.tela.w, m.tela.h), conta = m.conta = { olhadas: 0, fotos: 0, ms: 0 };
  const meia = P.titulo.find((c) => !coberta(c)), aberta = meia && recortar(m.foto, meia); // sem ver o título, quem diz se a árvore fechou é a procura
  let eraZero = ehZero(recortar(m.foto, P.pontos), P.pontos.w, P.pontos.h), antes = null, limite = 0.25, falhas = 0, desde = agora();
  m.foto = null;
  const ver = async () => { conta.olhadas++; const [faixa, pontos, titulo] = await olhar([P.faixa, P.pontos, ...(meia ? [meia] : [])]); return { faixa, pontos, titulo }; };
  const fechou = (v) => meia && !coberta(meia) && mudanca(aberta, v.titulo) > 0.45;
  while (ligada()) {
    await dormir(antes ? CALMO : MEXENDO);
    if (!ligada()) return 'desligada';
    if (pausada()) continue;
    if (agora() - desde > NO_MAXIMO) return 'tempo';
    const v = await ver();
    if (!ligada()) return 'desligada';
    if (fechou(v)) { // o próprio desenho pode ter passado por cima do título: tira e olha mais uma vez
      esconder(); await dormir(PINTAR);
      if (fechou(await ver())) return 'fechou';
      antes = null; falhas ||= 1; continue;
    }
    if (antes && !coberta(P.pontos) && mudanca(antes.pontos, v.pontos) > 0.2) {
      await dormir(PINTAR);
      const f = await inteira(), n = recortar(f, P.pontos), zero = ehZero(n, P.pontos.w, P.pontos.h); conta.fotos++;
      if (!ligada()) return 'desligada';
      m.passos = tirarPegos(m.passos, f, m.e, (x, y) => coberta({ x, y, w: 1, h: 1 }));
      if (!m.passos.length) return 'pegos';
      if (zero && !eraZero) return 'semPontos';
      eraZero = zero; desde = agora(); desenhar(m); await dormir(PINTAR); antes = null; continue;
    }
    if (antes && mudanca(antes.faixa, v.faixa) <= limite) continue;
    // a árvore andou, ou é a primeira olhada depois de um desenho: procura onde ela está agora
    const t = agora(), f = await pequena(), r = f.h / f.alto; conta.fotos++;
    const tapados = m.tapados.map((c) => ({ x: c.x / r, y: c.y / r, w: c.w / r, h: c.h / r }));
    const e = await achar({ w: f.largo, h: f.alto, px: f.px }, { zoom: m.e.s / r, soPerto: true, tapados, folgas: falhas === 3 ? [0.3] : [0.02] }); // o zoom só é procurado longe uma vez
    conta.ms += agora() - t;
    if (!ligada()) return 'desligada';
    if (!e) { if (!falhas++) esconder(); if (falhas > FALHAS) return 'perdeu'; antes = null; continue; } // marca no lugar errado engana: some na hora
    const novo = { cx: e.cx * r, cy: e.cy * r, s: e.s * r }, andou = Math.max(Math.hypot(novo.cx - m.e.cx, novo.cy - m.e.cy), (Math.abs(novo.s / m.e.s - 1) * f.h) / 2) > 4;
    if (andou || falhas) { m.e = novo; desde = agora(); falhas = 0; desenhar(m); await dormir(PINTAR); antes = null; continue; }
    if (antes) limite = Math.min(0.8, limite * 1.5); // alarme falso (um brilho da árvore): fica menos sensível
    antes = v;
  }
  return 'desligada';
}
module.exports = { acompanhar, pedacos, recortar, mudanca, ehZero, tirarPegos };
