// Lê os números que o jogo escreve em cima dos ícones: a pilha, no canto de cima, e o nível da gema bruta, em romano, no canto de baixo.
// O leitor de texto do Windows erra muito com um algarismo sozinho. Aqui cada sinal branco é separado e comparado com um molde de 8 x 12.
'use strict';
const L = 8, A = 12;
// sinal: [largura / altura, molde (0 a f, linha por linha)]
const MOLDES = {
  '0': [0.68, '007cdb3009d6afe22f600bf66f2005fbbd0000eddd0000dedd0000cece0000dcaf4000f96f8005f41de65d9002adb700'],
  '1': [0.48, '000159d938dffffe8fda5dfd13000bfd00000bfd00000bfe00000bfe00000bfe00000bfe00000bfe00000bfe00000bff'],
  '2': [0.62, '28cdd930df74aff5cd000ef800000df900000ef600008fc10003fe200009f700007e500019d200008fa9999aeffffffd'],
  '3': [0.54, '28cdc930df849ff467000df700003ee40006eb20003dfd9200004efb00000afe000009fd00003ef80028ee81cdeb6200'],
  '4': [0.71, '0000ac000005fd00000bdd000059dd0000d3dd0007c0dd001e50dd007f77ee77adddffd60000dd000000dd000000dd00'],
  '5': [0.54, '2aaaaaa85fcbbba36f5000006f5000007fedc7000017efe200003ef900000cfc00000dfa00006ff50019fe509dec6200'],
  '6': [0.6, '0028cc9202de86970be200013f9000007f625510af989de5bf3002fdbf4000ed8f6000ed4fa001f80bf759d1018dc920'],
  '7': [0.62, '9aaaaaaa4dfffefd000004f700000ae100003e900001df300006fb00000cf400004fb00000ae100002f7000009d10000'],
  '8': [0.56, '049cc7105fa56ee3cd0008f6df5009f37ff95d4007fff7103e75efe4d8002efdf50006fff70006fdbe957ee417cdb600'],
  '9': [0.6, '019ddb201ca46ed16f3007f6bf0004fbcf0001fdaf7001fd2dfddbfc004405f8000008f530004ec08b7afe2016ba6200'],
  I: [0.21, 'aacddd9999ffffbb55ffffbb55ffff9955ffff9955ffff8855ffff7755ffff7755ffff7755ffff8855ffff9955ffffbb'],
  V: [0.88, 'aa0000ab8e00009c3f5000b80e9001f40be004e107f4097002f80d1000dc3a00008f8600003fe200000dd00000068000'],
  X: [0.75, 'bc1005d55f7006f30de10a9007f72d1002feb800009fe100005ff10000ddf70005e2ec000c507f404c001ec0d60009f7'],
};
const PRONTOS = Object.entries(MOLDES).map(([sinal, [prop, m]]) => ({ sinal, prop, v: normal([...m].map((c) => parseInt(c, 16))) }));
function normal(v) { const m = v.reduce((a, b) => a + b, 0) / v.length, d = v.map((x) => x - m), t = Math.sqrt(d.reduce((a, b) => a + b * b, 0)) || 1; return d.map((x) => x / t); }

// os pedaços brancos de uma região da imagem, da esquerda para a direita
function pedacos(img, x0, y0, w, h, piso) {
  const branco = new Uint8Array(w * h), forca = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x0 + x < 0 || y0 + y < 0 || x0 + x >= img.w || y0 + y >= img.h) continue;
    const o = ((y0 + y) * img.w + x0 + x) * 4, a = Math.min(img.px[o], img.px[o + 1], img.px[o + 2]), b = Math.max(img.px[o], img.px[o + 1], img.px[o + 2]);
    if (b - a < 30) { forca[y * w + x] = a; branco[y * w + x] = a >= piso ? 1 : 0; }
  }
  const saida = [];
  for (let i = 0; i < w * h; i++) {
    if (branco[i] !== 1) continue;
    const fila = [i]; branco[i] = 2;
    let xa = w, xb = 0, ya = h, yb = 0;
    for (const p of fila) {
      const x = p % w, y = (p - x) / w;
      xa = Math.min(xa, x); xb = Math.max(xb, x); ya = Math.min(ya, y); yb = Math.max(yb, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy, q = ny * w + nx; if (nx >= 0 && ny >= 0 && nx < w && ny < h && branco[q] === 1) { branco[q] = 2; fila.push(q); } }
    }
    saida.push({ x: xa, y: ya, w: xb - xa + 1, h: yb - ya + 1, dentro: new Set(fila) });
  }
  saida.forEach((p) => { p.v = molde(p, forca, w, piso); });
  return saida.sort((a, b) => a.x - b.x);
}
// o pedaço encolhido ou esticado para 8 x 12, com média por área
function molde(p, forca, w, piso) {
  const v = [];
  for (let j = 0; j < A; j++) for (let i = 0; i < L; i++) {
    const xa = p.x + (i * p.w) / L, xb = p.x + ((i + 1) * p.w) / L, ya = p.y + (j * p.h) / A, yb = p.y + ((j + 1) * p.h) / A;
    let s = 0, t = 0;
    for (let y = Math.floor(ya); y < yb; y++) for (let x = Math.floor(xa); x < xb; x++) {
      const peso = (Math.min(x + 1, xb) - Math.max(x, xa)) * (Math.min(y + 1, yb) - Math.max(y, ya));
      if (peso > 0) { s += peso * (p.dentro.has(y * w + x) ? Math.min(255, forca[y * w + x]) : 0); t += peso; }
    }
    v.push(t ? s / t : 0);
  }
  return normal(v);
}
function qualSinal(p, quais) {
  const notas = PRONTOS.filter((m) => quais.includes(m.sinal)).map((m) => ({ sinal: m.sinal, nota: m.v.reduce((s, x, k) => s + x * p.v[k], 0) - Math.abs(p.w / p.h - m.prop) * 0.8 })).sort((a, b) => b.nota - a.nota);
  return { ...notas[0], folga: notas[0].nota - (notas[1]?.nota ?? -1) };
}
// c = { x, y, s }: uma casa da grade. As medidas são de uma casa de 52.68 e crescem com ela.
function pilha(img, c) {
  const k = c.s / 52.68, achados = pedacos(img, Math.round(c.x), Math.round(c.y), Math.round(40 * k), Math.round(20 * k), 185);
  let fim = null, texto = '';
  for (const p of achados) {
    if (p.h < 8 * k || p.h > 13.5 * k || p.w > 11 * k || p.y > 8 * k) continue;
    if (fim == null ? p.x > 9 * k : p.x - fim > 5 * k) break; // o primeiro encosta no canto, e os outros vêm logo atrás
    const q = qualSinal(p, '0123456789');
    if (q.nota < 0.3) break;
    if (q.folga < 0.04) return null;
    texto += q.sinal; fim = p.x + p.w;
  }
  return +texto || null;
}
const ROMANO = { I: 1, V: 5, X: 10 };
const paraRomano = (n) => 'X'.repeat(Math.floor(n / 10)) + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n % 10];
function nivel(img, c) {
  const k = c.s / 52.68, achados = pedacos(img, Math.round(c.x + 4 * k), Math.round(c.y + 28 * k), Math.round(46 * k), Math.round(20 * k), 185);
  let comeco = null, texto = '';
  for (const p of achados.reverse()) { // encosta na direita
    if (p.h < 8 * k || p.h > 13.5 * k || p.w > 13 * k) continue;
    if (comeco == null ? p.x + p.w < 36 * k : comeco - p.x - p.w > 5 * k) break;
    const q = qualSinal(p, 'IVX');
    if (q.nota < 0.3) break;
    texto = q.sinal + texto; comeco = p.x;
  }
  const n = [...texto].reduce((s, l, i) => s + (ROMANO[l] < (ROMANO[texto[i + 1]] || 0) ? -1 : 1) * ROMANO[l], 0);
  return n > 0 && paraRomano(n) === texto ? n : null;
}
module.exports = { pilha, nivel };
