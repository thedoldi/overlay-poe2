// Reconhece, na foto da tela, o que há em cada casa do inventário e da janela do Ritual, comparando com os ícones oficiais.
// Imagem = { w, h, px } com 4 bytes por pixel em BGRA. As medidas são de uma tela de 1080 de altura e crescem com ela.
'use strict';
const digitos = require('./digitos.js');
const N = 14; // cada casa e cada ícone viram uma miniatura de N x N
const LADO = 52.68;
// Ajuste fino do reconhecimento (1 = desenho idêntico). Aparece preço errado? Aumente. Falta preço? Diminua.
const MINIMO = 0.75, MINIMO_SEM_NUMERO = 0.86, FOLGA_PARA_O_SEGUNDO = 0.05;

function grades(W, H) {
  const k = H / 1080, s = LADO * k;
  const ritual = (x) => ({ nome: 'ritual', x, y: 266 * k, s, colunas: 12, linhas: 10 });
  return [
    { nome: 'inventario', x: W - 649 * k, y: 590 * k, s, colunas: 12, linhas: 5 },
    // em tela mais larga que 16:9 não se sabe de que lado o Ritual fica preso: vale a posição em que a grade aparecer
    ...[306 * k, W / 2 - 654 * k].filter((x, i, l) => i === 0 || Math.abs(x - l[0]) > 3).map(ritual),
  ];
}
const luz = (img, x, y) => {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return 0;
  const o = (y * img.w + x) * 4;
  return 0.114 * img.px[o] + 0.587 * img.px[o + 1] + 0.299 * img.px[o + 2];
};
// A linha da grade é fina e mais clara que os dois lados. Devolve quanto da borda (0 a 1) mostra essa linha.
function borda(img, vertical, fixo, de, ate) {
  let sim = 0, total = 0;
  for (let t = de + (ate - de) * 0.15; t < ate - (ate - de) * 0.15; t += 3) {
    const ler = (d) => (vertical ? luz(img, Math.round(fixo) + d, Math.round(t)) : luz(img, Math.round(t), Math.round(fixo) + d));
    if (Math.max(ler(-1), ler(0), ler(1)) - (ler(-4) + ler(4)) / 2 > 7) sim++;
    total++;
  }
  return total ? sim / total : 0;
}
// fração das bordas que aparecem: perto de 0 com a janela fechada
function visivel(img, g) {
  let sim = 0, total = 0;
  for (let l = 0; l < g.linhas; l++) for (let c = 0; c < g.colunas; c++) {
    const x = g.x + c * g.s, y = g.y + l * g.s;
    sim += (borda(img, true, x, y, y + g.s) > 0.7) + (borda(img, false, y, x, x + g.s) > 0.7);
    total += 2;
  }
  return sim / total;
}
const aberta = (img, g) => visivel(img, g) >= (g.nome === 'ritual' ? 0.45 : 0.3);

// média de cor de cada pedaço da casa
function miniatura(img, x, y, s) {
  const out = new Float32Array(N * N * 4), p = s / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const xa = Math.max(0, Math.round(x + i * p)), xb = Math.min(img.w, Math.max(xa + 1, Math.round(x + (i + 1) * p)));
    const ya = Math.max(0, Math.round(y + j * p)), yb = Math.min(img.h, Math.max(ya + 1, Math.round(y + (j + 1) * p)));
    let b = 0, g = 0, r = 0, a = 0, n = 0;
    for (let yy = ya; yy < yb; yy++) for (let xx = xa, o = (yy * img.w + xa) * 4; xx < xb; xx++, o += 4) {
      b += img.px[o]; g += img.px[o + 1]; r += img.px[o + 2]; a += img.px[o + 3]; n++;
    }
    const o = (j * N + i) * 4;
    if (n) { out[o] = b / n; out[o + 1] = g / n; out[o + 2] = r / n; out[o + 3] = a / n; }
  }
  return out;
}
const noNumero = (i, j) => i < N * 0.5 && j < N * 0.36; // canto do número da pilha: fora da comparação

// Prepara um ícone para a comparação: guarda só os pedaços opacos, já sem a média e com tamanho 1.
function assinatura(mini) {
  const onde = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 4; if (mini[o + 3] > 215 && !noNumero(i, j)) onde.push(o); }
  if (onde.length < N * N * 0.12) return null;
  const cor = normalizar(mini, onde, false), cinza = normalizar(mini, onde, true);
  return cor && cinza ? { onde, cor, cinza } : null;
}
function normalizar(mini, onde, emCinza) {
  const canais = emCinza ? 1 : 3, v = new Float32Array(onde.length * canais);
  onde.forEach((o, k) => {
    if (emCinza) v[k] = 0.114 * mini[o] + 0.587 * mini[o + 1] + 0.299 * mini[o + 2];
    else for (let c = 0; c < 3; c++) v[k * 3 + c] = mini[o + c];
  });
  let m = 0; for (const x of v) m += x; m /= v.length;
  let t = 0; for (let k = 0; k < v.length; k++) { v[k] -= m; t += v[k] * v[k]; }
  t = Math.sqrt(t);
  if (t < 1e-3) return null;
  for (let k = 0; k < v.length; k++) v[k] /= t;
  return v;
}
// 1 = igual. Brilho e contraste diferentes não atrapalham, porque os dois lados foram normalizados.
function semelhanca(casa, ic, cinza) {
  const v = normalizar(casa, ic.onde, cinza);
  if (!v) return 0;
  const alvo = cinza ? ic.cinza : ic.cor;
  let s = 0; for (let k = 0; k < v.length; k++) s += v[k] * alvo[k];
  return s;
}
function vazia(mini) {
  let s = 0, s2 = 0;
  for (let k = 0; k < N * N; k++) { const v = (mini[k * 4] + mini[k * 4 + 1] + mini[k * 4 + 2]) / 3; s += v; s2 += v * v; }
  const m = s / (N * N);
  return Math.sqrt(Math.max(0, s2 / (N * N) - m * m)) < 8;
}
function ehCinza(mini) { // no Ritual, o que o seu tributo não paga aparece sem cor
  let d = 0, n = 0;
  for (let k = 0; k < N * N; k++) { const o = k * 4, max = Math.max(mini[o], mini[o + 1], mini[o + 2]); if (max > 40) { d += max - Math.min(mini[o], mini[o + 1], mini[o + 2]); n++; } }
  return n > 0 && d / n < 6;
}

// ---------- número da pilha ----------
const ehDigito = (px, o) => { const a = Math.min(px[o], px[o + 1], px[o + 2]), b = Math.max(px[o], px[o + 1], px[o + 2]); return a > 150 && b - a < 45; };
const caixaDoNumero = (c) => ({ x: Math.round(c.x + 2), y: Math.round(c.y + 1), w: Math.round(c.s * 0.48), h: Math.round(c.s * 0.32) });
function temNumero(img, c) {
  const b = caixaDoNumero(c); let n = 0;
  for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (x < img.w && y < img.h && ehDigito(img.px, (y * img.w + x) * 4)) n++;
  return n / (b.w * b.h) > 0.025;
}
// uma imagem só, com o número de cada casa numa linha (preto no branco), para o leitor de texto ler tudo de uma vez
function folhaDeNumeros(img, casas) {
  const caixas = casas.map(caixaDoNumero), alto = Math.max(...caixas.map((c) => c.h)) + 16, w = Math.max(...caixas.map((c) => c.w)) + 40, h = alto * casas.length;
  const px = Buffer.alloc(w * h * 4, 255);
  caixas.forEach((c, k) => {
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
      if (c.x + x >= img.w || c.y + y >= img.h) continue;
      const o = ((c.y + y) * img.w + c.x + x) * 4;
      const claro = Math.min(img.px[o], img.px[o + 1], img.px[o + 2]);
      if (claro < 110 || Math.max(img.px[o], img.px[o + 1], img.px[o + 2]) - claro > 50) continue;
      const d = ((k * alto + 8 + y) * w + 20 + x) * 4, tom = Math.max(0, Math.round((230 - claro) * 1.8));
      px[d] = px[d + 1] = px[d + 2] = Math.min(255, tom);
    }
  });
  return { w, h, px, alto };
}
function numerosDaFolha(linhas, alto, quantas) {
  const r = new Array(quantas).fill(null);
  for (const l of linhas) {
    if (!l.palavras?.length) continue;
    const p = l.palavras[0], k = Math.floor((p.y + p.h / 2) / alto);
    const n = parseInt(l.t.replace(/[Il|]/g, '1').replace(/[oO]/g, '0').replace(/\D/g, ''), 10);
    if (k >= 0 && k < quantas && n > 0) r[k] = n;
  }
  return r;
}

// icones: [{ nomes, categoria, ...assinatura }]. pausa() devolve a vez para o mouse não travar.
const SEM_PILHA = new Set(['Waystones', 'UncutGems', 'LineageSupportGems']);
async function reconhecer(img, g, icones, pausa = async () => {}) {
  const casas = [];
  for (let l = 0; l < g.linhas; l++) {
    for (let c = 0; c < g.colunas; c++) {
      const casa = { col: c, lin: l, x: g.x + c * g.s, y: g.y + l * g.s, s: g.s };
      const mini = miniatura(img, casa.x + 1, casa.y + 1, g.s - 2);
      if (vazia(mini)) continue;
      const cinza = g.nome === 'ritual' && ehCinza(mini);
      let a = null, sa = -1, sb = -1;
      for (const ic of icones) { const s = semelhanca(mini, ic, cinza); if (s > sa) { sb = sa; sa = s; a = ic; } else if (s > sb) sb = s; }
      const empilha = a && !SEM_PILHA.has(a.categoria), qtd = empilha ? digitos.pilha(img, casa) : null, numero = empilha && (!!qtd || temNumero(img, casa));
      // sem o número da pilha pode ser um pedaço de item grande: exige semelhança maior
      const minimo = cinza || (empilha && !numero) ? MINIMO_SEM_NUMERO : MINIMO;
      if (!a || sa < minimo || sa - sb < FOLGA_PARA_O_SEGUNDO) continue;
      // as gemas brutas têm o mesmo desenho em todos os níveis: quem diz o nível é o número romano
      const nivel = a.nomes.length > 1 && a.nomes.every((n) => /\(Level \d+\)/.test(n)) ? digitos.nivel(img, casa) : null, certos = nivel ? a.nomes.filter((n) => n.includes(`(Level ${nivel})`)) : [];
      casas.push({ ...casa, nomes: certos.length ? certos : a.nomes, numero, ...(qtd && { qtd }), semelhanca: sa });
    }
    await pausa();
  }
  return casas;
}
module.exports = { N, grades, aberta, visivel, miniatura, assinatura, reconhecer, folhaDeNumeros, numerosDaFolha };
