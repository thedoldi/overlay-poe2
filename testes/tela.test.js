'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../nucleo/grade.js');
const { lerLista } = require('../nucleo/lista.js');

// ícones de mentira, cada um com o seu desenho
function icone(semente, T = 64) {
  const px = Buffer.alloc(T * T * 4);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    if (Math.hypot(x - T / 2, y - T / 2) > T * 0.45) continue;
    const o = (y * T + x) * 4, f = (k) => Math.round(110 + 100 * Math.sin(x / (6 + ((semente * 3) % 7)) + semente * k) * Math.cos(y / (5 + ((semente * 5) % 8)) + semente * (k + 1)));
    px[o] = f(1); px[o + 1] = f(2); px[o + 2] = f(3); px[o + 3] = 255;
  }
  return { w: T, h: T, px };
}
const desenhos = Array.from({ length: 40 }, (_, i) => icone(i * 0.7 + 1));
const icones = desenhos.map((d, i) => ({ nomes: [`Item ${i}`], categoria: 'Currency', ...G.assinatura(G.miniatura(d, 0, 0, 64)) }));

function tela(W, H, g, itens, brilho = 1) {
  const px = Buffer.alloc(W * H * 4, 12), img = { w: W, h: H, px };
  const por = (x, y, b, gr, r) => { const o = (Math.round(y) * W + Math.round(x)) * 4; if (o >= 0 && o < px.length) { px[o] = b; px[o + 1] = gr; px[o + 2] = r; } };
  for (const { col, lin, i, numero } of itens) {
    const d = desenhos[i], x0 = g.x + col * g.s, y0 = g.y + lin * g.s;
    for (let y = 1; y < g.s - 1; y++) for (let x = 1; x < g.s - 1; x++) {
      const o = (Math.floor(((y - 1) / (g.s - 2)) * 64) * 64 + Math.floor(((x - 1) / (g.s - 2)) * 64)) * 4;
      if (d.px[o + 3]) por(x0 + x, y0 + y, d.px[o] * brilho, d.px[o + 1] * brilho, d.px[o + 2] * brilho);
    }
    if (numero) for (let y = 4; y < 14; y++) for (let x = 5; x < 9; x++) por(x0 + x, y0 + y, 240, 240, 240);
  }
  for (let c = 0; c <= g.colunas; c++) for (let y = 0; y < g.s * g.linhas; y++) por(g.x + c * g.s, g.y + y, 45, 55, 60);
  for (let l = 0; l <= g.linhas; l++) for (let x = 0; x < g.s * g.colunas; x++) por(g.x + x, g.y + l * g.s, 45, 55, 60);
  return img;
}

for (const [W, H] of [[1920, 1080], [2560, 1440]]) {
  test(`inventário em ${W}x${H}: acha as casas certas`, async () => {
    const [g, ritual] = G.grades(W, H);
    const itens = [{ col: 0, lin: 0, i: 3, numero: true }, { col: 5, lin: 2, i: 17, numero: true }, { col: 11, lin: 4, i: 30, numero: true }];
    const img = tela(W, H, g, itens, 0.8);
    assert.ok(G.aberta(img, g)); assert.ok(!G.aberta(img, ritual));
    const r = await G.reconhecer(img, g, icones);
    assert.deepEqual(r.map((c) => [c.col, c.lin, c.nomes[0], c.numero]), itens.map((x) => [x.col, x.lin, `Item ${x.i}`, true]));
  });
}
test('inventário fechado não é reconhecido', () => {
  const img = { w: 1920, h: 1080, px: Buffer.alloc(1920 * 1080 * 4, 30) };
  assert.ok(G.grades(1920, 1080).every((g) => !G.aberta(img, g)));
});
test('números das pilhas: cada linha volta para a sua casa', () => {
  const p = (t, y) => ({ t, palavras: [{ t, x: 20, y, w: 10, h: 12 }] });
  assert.deepEqual(G.numerosDaFolha([p('20', 10), p('l5', 74)], 32, 3), [20, null, 15]);
});
test('lista da Expedição: quantidade, erro de leitura e lixo', () => {
  const l = (t) => { let x = 0; return { t, palavras: t.split(' ').map((w) => ({ t: w, x: (x += 50), y: 10, w: 40, h: 14 })) }; };
  const r = lerLista([l('b 3x Exalted Orb'), l('l x Exaltod Orb'), l('Divine Orb'), l('random words here')], ['Exalted Orb', 'Divine Orb']);
  assert.deepEqual(r.map((i) => [i.nome, i.qtd, i.temQtd]), [['Exalted Orb', 3, true], ['Exalted Orb', 1, true], ['Divine Orb', 1, false]]);
  assert.equal(r[0].x, 100);
});
test('números do jogo: pilha no canto de cima, nível da gema em romano no de baixo', () => {
  // o branco dos números numa tela de 1080, de 0 a f; o resto é escuro
  const G3 = '..9ee9 .cffffe .cf..ff .....ff ....ff ...cffe .....ff9 .....ffc .....ff9 ....aff .affff .9ca'.split(' '), G1 = ['..aa', 'cfff', 'caff', ...Array(8).fill('..ff')];
  const IV = 'ffc.ffd....ffa dfc.9ff....cf. cfc..ff....ff. cfc..efd...f9. cfc...ff..ef.. cfc...ff..fc.. cfc...dfe9f... cfc....fffe... cfc....fff.... cfc....9ff....'.split(' ');
  const XII = 'dff...ff.ffc..ffc .ff9.9f9.dfc..dfc .9ff.ff..cfc..cfc ..ffff...cfc..cfc ...ff9...cfc..cfc ...ffc...cfc..cfc ..ffff...cfc..cfc .9f.efe..cfc..cfc .fd..ff..cfc..cfc ff...cff.cfc..cfc'.split(' ');
  const casa = (desenhos) => { const px = Buffer.alloc(53 * 53 * 4, 20); for (const [x0, y0, d] of desenhos) d.forEach((l, y) => [...l].forEach((c, x) => { if (c !== '.') px.fill(Math.min(255, parseInt(c, 16) * 17), ((y0 + y) * 53 + x0 + x) * 4, ((y0 + y) * 53 + x0 + x) * 4 + 3); })); return { w: 53, h: 53, px }; };
  const D = require('../nucleo/digitos.js'), c = { x: 0, y: 0, s: 52.68 };
  assert.equal(D.pilha(casa([[5, 3, G3]]), c), 3);
  assert.equal(D.pilha(casa([[5, 3, G1], [12, 3, G3]]), c), 13);
  assert.equal(D.pilha(casa([[30, 3, G3]]), c), null); // longe do canto é desenho, não número
  assert.deepEqual([D.nivel(casa([[34, 33, IV]]), c), D.nivel(casa([[29, 33, XII]]), c), D.nivel(casa([]), c)], [4, 12, null]);
});

test('telas do painel: nenhuma função ou constante com o mesmo nome em dois arquivos', () => {
  const fs = require('fs'), path = require('path'), pasta = path.join(__dirname, '..', 'telas'), donos = new Map();
  for (const [, arq] of fs.readFileSync(path.join(pasta, 'painel.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)) {
    for (const [, nome] of fs.readFileSync(path.join(pasta, arq), 'utf8').matchAll(/^(?:async )?(?:function|const|let|var) ([\w$]+)/gm)) { assert.ok(!donos.has(nome), `${nome}: ${donos.get(nome)} e ${arq}`); donos.set(nome, arq); }
  }
});
