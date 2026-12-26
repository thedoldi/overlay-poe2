// A marca na árvore com um jogo de mentira: uma árvore desenhada, que anda, fecha e ganha pontos.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { acompanhar, pedacos, ehZero, recortar } = require('../nucleo/marca.js');
const { acharArvore } = require('../nucleo/passivas.js');
const arvore = require('../dados/arvore.json');
const w = 1920, h = 1080, s = 0.17, P = pedacos(w, h);
const CAMINHO = [[-614, -7996], [-1546, -7996], [-2365, -7996], [-1910, -6964]].map(([x, y]) => ({ x, y }));
const ZERO = ['.###.', '##.##', '#...#', '#...#', '#...#', '#...#', '#...#', '##.##', '.###.'], UM = ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'];
function tela({ cx = 1180, cy = 1775, aberta = true, livres = 1, pegos = 0 } = {}) {
  const px = Buffer.alloc(w * h * 4, 14), por = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) { const p = (y * w + x) * 4; [px[p + 2], px[p + 1], px[p]] = c; } };
  if (!aberta) { let a = 7; for (let i = 0; i < px.length; i++) { a = (a * 1103515245 + 12345) & 0x7fffffff; px[i] = (a >> 16) & 127; } return { w, h, px }; }
  const no = (X, Y, c) => { const x = cx + X * s, y = cy + Y * s; for (let b = -8; b <= 8; b++) for (let a = -8; a <= 8; a++) if (Math.hypot(a, b) <= 7.5) por(x + a, y + b, c.map((v) => v * (1 - Math.hypot(a, b) / 25))); };
  for (let i = 0; i < arvore.nos.length; i += 2) no(arvore.nos[i], arvore.nos[i + 1], [75, 78, 75]);
  CAMINHO.slice(0, pegos + 1).forEach((c) => no(c.x, c.y, [200, 178, 143]));
  for (const t of P.titulo) for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) por(t.x + x, t.y + y, (x >> 2) % 3 ? [220, 190, 110] : [30, 22, 10]);
  for (let y = 0; y < P.pontos.h; y++) for (let x = 0; x < P.pontos.w; x++) por(P.pontos.x + x, P.pontos.y + y, [30, 26, 20]);
  (livres ? UM : ZERO).forEach((l, y) => [...l].forEach((c, x) => { if (c === '#') for (const d of [0, 1]) for (const e of [0, 1]) por(P.pontos.x + 20 + x * 2 + d, P.pontos.y + 3 + y * 2 + e, [230, 230, 230]); }));
  return { w, h, px };
}
// roteiro: a cada espera, o relógio anda e a tela pode mudar. A foto "pequena" aqui é a inteira.
async function rodar(roteiro, opcoes = {}) {
  let relogio = 0, atual = tela(opcoes.comeco), ligada = true; const visto = { desenhos: 0, escondeu: 0 };
  const m = { passos: opcoes.passos || [{ n: 1, pontos: CAMINHO }], e: { cx: 1180, cy: 1775, s }, tela: { w, h }, foto: atual, tapados: [] }, falta = [...roteiro];
  const fim = await acompanhar(m, {
    ligada: () => ligada, agora: () => relogio, dormir: async (ms) => { relogio += ms; while (falta[0] && falta[0][0] <= relogio) { const x = falta.shift()[1]; if (x === 'tirar') ligada = false; else atual = tela(x); } },
    olhar: async (caixas) => caixas.map((c) => recortar(atual, c)), pequena: async () => ({ ...atual, largo: w, alto: h }), inteira: async () => atual,
    achar: (f, o) => acharArvore(f, arvore, undefined, o), desenhar: () => { visto.desenhos++; }, esconder: () => { visto.escondeu++; }, ...opcoes.fora,
  });
  return { fim, m, relogio, ...visto };
}
test('marca: parada, só olha pedacinhos, e apaga menos de 1,5 s depois de a árvore fechar', async () => {
  const r = await rodar([[30000, { aberta: false }]]);
  assert.equal(r.fim, 'fechou'); assert.ok(r.relogio - 30000 < 1500, `${r.relogio}`);
  assert.equal(r.m.conta.fotos, 1); // só a do começo, em 30 segundos
});
test('marca: acompanha a árvore que andou', async () => {
  const r = await rodar([[3000, { cx: 1300, cy: 1700 }], [8000, 'tirar']]);
  assert.equal(r.fim, 'desligada'); assert.ok(Math.hypot(r.m.e.cx - 1300, r.m.e.cy - 1700) < 5, JSON.stringify(r.m.e)); assert.ok(r.desenhos >= 1 && r.m.conta.fotos <= 5);
});
test('marca: tira os pontos pegos e apaga quando acabam', async () => {
  let r = await rodar([[3000, { livres: 0, pegos: 2 }]]);
  assert.equal(r.fim, 'semPontos'); assert.deepEqual(r.m.passos, [{ n: 1, pontos: CAMINHO.slice(2) }]);
  r = await rodar([[3000, { livres: 0, pegos: 3 }]]); assert.equal(r.fim, 'pegos');
  r = await rodar([[5000, 'tirar']], { comeco: { livres: 0 } }); assert.equal(r.fim, 'desligada'); // já estava sem pontos ao marcar: fica
});
test('marca: com o título atrás do painel, percebe que a árvore fechou pela procura', async () => {
  const r = await rodar([[3000, { aberta: false }]], { fora: { coberta: (c) => c.y < 60 } });
  assert.equal(r.fim, 'perdeu'); assert.ok(r.escondeu > 0 && r.relogio < 7000, `${r.relogio}`);
});
test('marca: o 0 é reconhecido pela forma', () => {
  assert.deepEqual([0, 1].map((livres) => { const f = tela({ livres }); return ehZero(recortar(f, P.pontos), P.pontos.w, P.pontos.h); }), [true, false]);
});
