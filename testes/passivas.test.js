// Lê uma tela de passivas de verdade (sem o resto do jogo) e versões dela com outro zoom, outra posição e sem alguns ícones.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { lerPassivas, lerPontos, acharArvore, lerEstados, conferir, lerLivres } = require('../nucleo/passivas.js');
const campanha = require('../nucleo/campanha.js');
const arvore = require('../dados/arvore.json');
// a foto não vai para o repositório: é a tela do jogo de uma pessoa. Sem ela, os testes que a usam são pulados.
const FOTO = path.join(__dirname, 'passivas-1456x819.gz'), skip = !fs.existsSync(FOTO);
const W = 1456, H = 819, cinza = skip ? null : zlib.gunzipSync(fs.readFileSync(FOTO));
// w x h: tamanho da foto; z: zoom a mais; dx, dy: quanto a árvore anda; apagar: ícones a esconder
function foto({ w = W, h = H, z = 1, dx = 0, dy = 0, apagar = [] } = {}) {
  const px = Buffer.alloc(w * h * 4), e = (h / H) * z;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = Math.round((x - dx - 633 * e) / e + 633), b = Math.round((y - dy - 407 * e) / e + 407);
    let v = a >= 0 && b >= 0 && a < W && b < H ? cinza[b * W + a] : 8;
    for (const [qx, qy] of apagar) if (Math.hypot(a - 633 - qx * 0.1635, b - 407 - qy * 0.1635) < 15) v = 34;
    const p = (y * w + x) * 4; px[p] = px[p + 1] = px[p + 2] = v;
  }
  return { w, h, px };
}
const FEITAS = ['Head of the Winter Wolf', 'Gembloom Skull', "Candlemass' Essence", 'Clan Relics', 'Sisters of Garukhan', 'Venom Draught', 'The Flame Core', 'Gemrot Skull', 'Goddess of Justice', 'Karui Lesson'];
const nomes = (r, tem) => r.icones.filter((i) => i.tem === tem).map((i) => i.nome);

for (const [nome, o] of Object.entries({ original: {}, '1080p': { w: 1920, h: 1080 }, 'zoom menor': { z: 0.8, dx: 60, dy: -20 }, 'zoom maior': { z: 1.15, dx: 80, dy: -30 } })) {
  test(`passivas: ${nome}`, { skip }, async () => {
    const t = Date.now(), r = await lerPassivas(foto(o), arvore);
    assert.ok(r, 'não encaixou');
    assert.deepEqual(nomes(r, true), FEITAS);
    assert.ok(nomes(r, false).length >= 6 && Date.now() - t < 15000, `${Date.now() - t} ms`);
  });
}
test('passivas: ícone que falta sai como não feito, e outra tela não vira árvore', { skip }, async () => {
  const lobo = arvore.quests.find((q) => q.area === 'G1_2'), r = await lerPassivas(foto({ apagar: [[lobo.x, lobo.y]] }), arvore);
  assert.equal(r.icones.find((i) => i.area === 'G1_2').tem, false);
  const ruido = { w: 1280, h: 720, px: Buffer.alloc(1280 * 720 * 4) };
  let s = 7; for (let i = 0; i < ruido.px.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; ruido.px[i] = s >> 16; }
  assert.equal(await lerPassivas(ruido, arvore), null);
});
test('campanha: ícones e pontos de arma marcam as quests', () => {
  assert.equal(lerPontos([{ t: 'Weapon Set: 2 (12)' }]), 12);
  assert.equal(lerPontos([{ t: 'SKILL POINTS: 11' }, { t: '6 (16)' }, { t: 'Weapon Set: 16 (16)' }]), 16); assert.equal(lerPontos([{ t: '6 (10)' }, { t: '16 (16)' }]), null);
  const c = campanha.criar({ dados: require('../dados/campanha.json'), arquivoProgresso: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json') });
  c.evento({ area: 'G4_1_1' });
  const r = c.passivas(arvore.quests.map((q) => ({ ...q, tem: FEITAS.includes(q.nome) && !q.area.startsWith('G4') && q.area !== 'G3_7' ? true : q.area === 'G5_8_2' ? null : false })), 12);
  assert.deepEqual([r.feitas, r.pontos, r.semVer], [7, { tem: 12, de: 12 }, ['Blighted Crypt']]);
  assert.deepEqual(c.ver().faltando.filter((f) => f.ato === 3).map((f) => f.nome), ['The Trial of Chaos', 'The Azak Bog']);
  assert.ok(!c.ver().faltando.some((f) => /weapon set points/.test(f.premio)));
});

test('passivas: com o círculo do meio fora da tela, acha a árvore e diz para onde arrastar', async () => {
  const w = 1920, h = 1080, px = Buffer.alloc(w * h * 4, 12), s = 0.108, cx = 1071, cy = 1367, d = arvore.nos;
  for (let i = 0; i < d.length; i += 2) if ((i / 2) % 4) for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { // um em cada quatro pontos some
    const x = Math.round(cx + d[i] * s) + a, y = Math.round(cy + d[i + 1] * s) + b; if (Math.hypot(a, b) <= 4 && x >= 0 && y >= 0 && x < w && y < h) px.fill(90, (y * w + x) * 4, (y * w + x) * 4 + 3);
  }
  const r = await lerPassivas({ w, h, px }, arvore);
  assert.deepEqual(r.arrastar, ['up']);
  assert.ok(r.icones.every((i) => i.tem === null));
});
test('campanha: 16 pontos de arma no meio do Ato 4 fecham o ato inteiro, mesmo sem ver nenhum ícone', () => {
  const c = campanha.criar({ dados: require('../dados/campanha.json'), arquivoProgresso: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json') });
  c.evento({ area: 'G4_1_1' });
  const r = c.passivas(arvore.quests.map((q) => ({ ...q, tem: null })), 16);
  assert.deepEqual(r.pontos, { tem: 16, de: 16 });
  assert.ok(!c.ver().faltando.some((f) => /weapon set points/.test(f.premio)));
});

test('pontos: a cor da moldura diz o que está pego, e o contorno azul, o que está no guia', () => {
  const w = 1200, h = 900, s = 0.2, px = Buffer.alloc(w * h * 4, 25), cor = { ouro: [140, 125, 100], laranja: [170, 102, 58], cinza: [70, 73, 70], azul: [35, 140, 160], preto: [12, 14, 16] };
  const nos = [['ouro'], ['ouro', 'azul'], ['cinza', 'azul'], ['cinza'], ['laranja'], ['preto'], ['ouro']].map(([m, c], i) => ({ id: i + 1, x: i * 300 - 900, y: 0, t: i === 1 ? 'Notable' : 'Normal', m, c, l: [i, i + 2].filter((v) => v > 0 && v < 8) }));
  const anel = (n, r0, r1, [r, g, b]) => { for (let y = -20; y <= 20; y++) for (let x = -20; x <= 20; x++) { const d = Math.hypot(x, y) / s; if (d >= r0 && d <= r1) { const p = ((h / 2 + y) * w + w / 2 + n.x * s + x) * 4; px[p] = b; px[p + 1] = g; px[p + 2] = r; } } };
  for (const n of nos) { const [a, b, c, d] = n.t === 'Normal' ? [24, 43, 46, 58] : [50, 75, 78, 95]; anel(n, a, b, cor[n.m]); if (n.c) anel(n, c, d, cor[n.c]); }
  const lido = lerEstados({ w, h, px }, { cx: w / 2, cy: h / 2, s }, nos);
  assert.deepEqual([[...lido.pegos], [...lido.vazios], [...lido.guia]], [[1, 2, 7], [3, 4], [2, 3]]);
  assert.equal(lerEstados({ w, h, px }, { cx: w / 2, cy: h / 2, s: 0.07 }, nos).pegos.size, 0); // zoom longe demais: não adivinha
  // salvos: 1 e 3. A tela tem o 2 a mais, ligado; o 3 saiu; o 7 está solto, então é erro de leitura
  const salvos = nos.map((n) => ({ ...n, a: [1, 3].includes(n.id) ? 1 : undefined, m: 0 }));
  assert.deepEqual(conferir(lido, salvos), { por: [2], tirar: [3], guia: [2, 3], vistos: 2 });
  const outra = { pegos: new Set(), vazios: new Set([1, 2, 3, 4, 5]), guia: new Set() };
  assert.deepEqual(conferir(outra, nos.map((n) => ({ ...n, a: 1, m: 0 }))), { outra: true });
});
test('pontos: quantos estão livres, com o número junto do nome ou separado', () => {
  const l = (t, x, y) => ({ t, x, y, w: 80, h: 16 });
  assert.deepEqual(lerLivres([l('SKILL POINTS:', 10, 10), l('10', 170, 11), l('Weapon Set: 6 (16)', 10, 50), l('Weapon Set:', 10, 90), l('16 (16)', 150, 91), l('ASCENDANCY POINTS: 0', 10, 130)]), { livres: 10, armas: [6, 16] });
  assert.deepEqual(lerLivres([l('SKILL POINTS: 0', 10, 10)]), { livres: 0, armas: [] });
  assert.deepEqual(lerLivres([l('SKILL POINTS:', 10, 10)]), { livres: null, armas: [] });
});
test('pontos: sabendo o zoom de antes, acha a mesma posição bem mais rápido', { skip }, async () => {
  const f = foto({ w: 1920, h: 1080 }), a = await acharArvore(f, arvore), t = Date.now(), b = await acharArvore(f, arvore, undefined, { zoom: a.s });
  assert.ok(Date.now() - t < 1500 && Math.abs(a.cx - b.cx) < 3 && Math.abs(a.cy - b.cy) < 3);
});
