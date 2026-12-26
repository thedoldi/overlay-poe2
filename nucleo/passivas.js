// Lê a tela de passivas (tecla P): em volta do círculo do meio, cada quest com bônus permanente que você fez tem um ícone
// num lugar fixo. As posições da árvore são conhecidas (dados/arvore.json), então primeiro o desenho da árvore é encaixado
// na foto, em qualquer zoom e posição, e depois se olha se há um ícone em cada lugar.
'use strict';
const ALTO = 540;          // a foto é reduzida para esta altura
const ZOOM_NORMAL = 0.2;   // pixels por unidade da árvore em 1080p, no zoom com que o jogo abre
const ZOOMS = [0.075, 0.5];
const ENCAIXE_MINIMO = 0.5; // fração dos pontos conhecidos que precisam aparecer, já descontada a sorte

function preparar(foto) { // foto BGRA -> cinza reduzido e um mapa do que é "ponto claro em fundo escuro"
  const k = Math.max(1, foto.h / ALTO), w = Math.floor(foto.w / k), h = Math.floor(foto.h / k), cinza = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let b = Math.floor(y * k); b < Math.floor((y + 1) * k) && b < foto.h; b++) for (let a = Math.floor(x * k); a < Math.floor((x + 1) * k) && a < foto.w; a++) {
      const p = (b * foto.w + a) * 4; s += foto.px[p] * 0.11 + foto.px[p + 1] * 0.59 + foto.px[p + 2] * 0.3; n++;
    }
    cinza[y * w + x] = s / n;
  }
  const W = w + 1, soma = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) { let l = 0; for (let x = 0; x < w; x++) { l += cinza[y * w + x]; soma[(y + 1) * W + x + 1] = soma[y * W + x + 1] + l; } }
  const media = (x, y, r) => {
    const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(w, x + r + 1), y1 = Math.min(h, y + r + 1);
    return x1 <= x0 || y1 <= y0 ? 0 : (soma[y1 * W + x1] - soma[y0 * W + x1] - soma[y1 * W + x0] + soma[y0 * W + x0]) / ((x1 - x0) * (y1 - y0));
  };
  return { w, h, k, media };
}

// os painéis do jogo cobrem a árvore nestes cantos (frações da foto)
const coberto = (x, y) => y < 0.05 || (y > 0.8 && (x < 0.28 || x > 0.72)) || y > 0.97 || (x > 0.86 && y < 0.26);

// Acha a árvore mesmo com o círculo do meio fora da tela: cada ponto claro da foto "vota" em todos os lugares onde o meio
// estaria se ele fosse cada um dos pontos da árvore. No zoom certo, os votos se juntam num lugar só.
const CERTEZA = 0.2; // fração dos pontos claros que precisa cair na árvore
const PICOS = 220, CASA = 4; // pontos claros usados; tamanho da casa de votos
// tapados: [{ x, y, w, h }] em pixels reduzidos, onde o próprio overlay está por cima do jogo; folga: quanto o zoom pode ter mudado
async function localizar(m, nos, pausa = async () => {}, { zoom = 0, folga = 0.02, tapados = [] } = {}) {
  const { w, h, media } = m, claro = new Float32Array(w * h), picos = [], tapado = new Uint8Array(w * h);
  for (const t of tapados) for (let y = Math.max(0, Math.floor(t.y - 4)); y < Math.min(h, t.y + t.h + 4); y++) tapado.fill(1, y * w + Math.min(w, Math.max(0, Math.floor(t.x - 4))), y * w + Math.min(w, Math.max(0, Math.ceil(t.x + t.w + 4))));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!coberto(x / w, y / h) && !tapado[y * w + x]) claro[y * w + x] = media(x, y, 1) - media(x, y, 7);
  for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) {
    const v = claro[y * w + x]; if (v < 8) continue;
    let maior = true;
    for (let b = -3; b <= 3 && maior; b++) for (let a = -3; a <= 3; a++) if ((a || b) && claro[(y + b) * w + x + a] >= v) { maior = false; break; }
    if (maior) picos.push([v, x, y]);
  }
  if (picos.length < 40) return null;
  picos.sort((a, b) => b[0] - a[0]); picos.length = Math.min(PICOS, picos.length);
  let raio = 0; for (const v of nos) raio = Math.max(raio, Math.abs(v));
  const votar = (s) => {
    const r = raio * s, W = Math.ceil((w + 2 * r) / CASA) + 2, H = Math.ceil((h + 2 * r) / CASA) + 2, votos = new Uint16Array(W * H);
    for (const [, x, y] of picos) for (let i = 0; i < nos.length; i += 2) votos[Math.floor((y - nos[i + 1] * s + r) / CASA) * W + Math.floor((x - nos[i] * s + r) / CASA)]++;
    const maior = (evita) => { // soma de 2 x 2 casas, porque o lugar certo pode cair na divisa
      let v = 0, onde = 0;
      for (let i = 0; i < votos.length - W - 1; i++) {
        const t = votos[i] + votos[i + 1] + votos[i + W] + votos[i + W + 1];
        if (t > v && !(evita != null && Math.abs((i % W) - (evita % W)) < 5 && Math.abs(Math.floor(i / W) - Math.floor(evita / W)) < 5)) { v = t; onde = i; }
      }
      return { v, onde };
    };
    const { v, onde } = maior(null), outro = maior(onde).v;
    return { nota: v / Math.max(outro, 1), v, s, cx: ((onde % W) + 1) * CASA - r, cy: (Math.floor(onde / W) + 1) * CASA - r };
  };
  const p = (ZOOMS[0] * h) / 1080, zooms = []; for (let s = p; s < (ZOOMS[1] * h) / 1080; s *= 1.008) zooms.push(s);
  if (zoom) for (let i = zooms.length; i--;) if (Math.abs(zooms[i] / zoom - 1) > folga) zooms.splice(i, 1); // quem só arrastou a árvore não mudou o zoom
  let melhor = { nota: 0 };
  for (const s of zooms) { const r = votar(s); if (r.nota > melhor.nota) melhor = r; await pausa(); }
  if (melhor.nota < 1.35) return null;
  // ajuste fino: quantos pontos claros caem em cima de um ponto da árvore, descontada a sorte
  const contar = ({ cx, cy, s }) => {
    const mapa = new Uint8Array(w * h);
    let cheio = 0, ha = 0;
    for (let i = 0; i < nos.length; i += 2) { const x = Math.round(cx + nos[i] * s), y = Math.round(cy + nos[i + 1] * s); if (x > 0 && y > 0 && x < w - 1 && y < h - 1) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const o = (y + b) * w + x + a; cheio += 1 - mapa[o]; mapa[o] = 1; } }
    for (const [, x, y] of picos) ha += mapa[y * w + x];
    return ha / picos.length - cheio / mapa.length;
  };
  let e = { ...melhor, certeza: contar(melhor) };
  const vaoLonge = Math.max(w, h);
  for (const [d, z] of [[2, 2], [1, 1], [0.5, 0.5]]) for (let volta = 0; volta < 6; volta++) {
    const c = e;
    for (const dz of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) { // o zoom muda em volta do meio da foto, não do meio da árvore, que pode estar longe
      const f = 1 + (dz * z) / vaoLonge, t = { cx: w / 2 + (c.cx - w / 2) * f + dx * d, cy: h / 2 + (c.cy - h / 2) * f + dy * d, s: c.s * f }, n = contar(t);
      if (n > e.certeza) e = { ...e, ...t, certeza: n };
    }
    if (e === c) break;
  }
  return e.certeza >= CERTEZA ? e : null;
}

// -> null se não é a tela de passivas; senão { icones, arrastar }. Uma linha por ícone: { nome, area, tem: true | false | null }, null = não
// deu para ver. arrastar: para onde puxar a árvore quando nenhum ícone está na tela: ['up', 'left']...
async function lerPassivas(foto, dados, pausa) {
  const m = preparar(foto), e = await localizar(m, dados.nos, pausa);
  if (!e) return null;
  const icones = dados.quests.map((q) => {
    const x = Math.round(e.cx + q.x * e.s), y = Math.round(e.cy + q.y * e.s);
    let tem = null;
    if (x > 5 && y > 5 && x < m.w - 5 && y < m.h - 5 && !coberto(x / m.w, y / m.h)) {
      const destaque = m.media(x, y, Math.max(2, Math.round(e.s * 46))) - m.media(x, y, Math.max(5, Math.round(e.s * 102)));
      tem = destaque > 25 ? true : destaque < 12 ? false : null;
    }
    return { nome: q.nome, area: q.area, tem };
  });
  if (icones.some((i) => i.tem !== null)) return { icones, arrastar: null };
  const dy = m.h * 0.42 - e.cy, dx = m.w / 2 - e.cx; // quanto falta para o círculo chegar ao meio
  const lados = [Math.abs(dy) > m.h * 0.2 && (dy < 0 ? 'up' : 'down'), Math.abs(dx) > m.w * 0.2 && (dx < 0 ? 'left' : 'right')].filter(Boolean);
  return { icones, arrastar: lados.length ? lados : ['closer'] };
}
// "Weapon Set: 2 (12)": o número entre parênteses é quantos pontos você já ganhou
function lerPontos(linhas) { // os dois conjuntos de armas mostram o mesmo total; se os números lidos não batem, um deles foi lido errado
  const lidos = new Set(linhas.map((l) => +(/[(\[{]\s*(\d{1,2})\s*[)\]}]/.exec(l.t)?.[1] ?? NaN)).filter((n) => n <= 30));
  return lidos.size === 1 ? [...lidos][0] : null;
}

// ---------- o que está pego na árvore ----------
// No jogo, a moldura do ponto diz tudo: dourada = pego; cinza = não pego; laranja = dá para pegar, ou pego só num conjunto de armas (não dá
// para separar os dois pela cor, então esses ficam como estão na build salva). O contorno azul é o guia que a pessoa carregou no jogo.
const MOLDURA = { Normal: [28, 41, 44, 60], Notable: [54, 72, 68, 88] }; // raios em unidades da árvore: moldura, contorno
const PIXEL_MINIMO = 0.09; // com a árvore menor que isto (pixels por unidade), a moldura não tem pixels que cheguem
function corDoAnel(foto, x, y, r0, r1, contas) { // média de cada conta em volta do ponto, por anel
  const aneis = [];
  for (let k = 0; k <= 6; k++) {
    const r = r0 + ((r1 - r0) * k) / 6, c = new Array(contas.length).fill(0);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2, p = (Math.round(y + r * Math.sin(a)) * foto.w + Math.round(x + r * Math.cos(a))) * 4;
      contas.forEach((f, j) => { c[j] += +f(foto.px[p + 2], foto.px[p + 1], foto.px[p]); });
    }
    aneis.push(c.map((v) => v / 40));
  }
  return aneis;
}
const DOURADO = (r, g, b) => r > 105 && r < g * 1.32 && r - b > 15 && g >= b * 0.95;
const LARANJA = (r, g) => r > 95 && r >= g * 1.32;
const BRILHO = (r, g, b) => (r + g + b) / 3;
const AZUL = (r, g, b) => b > 85 && g > 75 && r < b * 0.6;
// e: o encaixe que saiu de localizar, já em pixels da foto. nos: [{ id, x, y, t }] -> { pegos, vazios, guia }: conjuntos de ids
function lerEstados(foto, e, nos) {
  const r = { pegos: new Set(), vazios: new Set(), guia: new Set() };
  if (e.s < PIXEL_MINIMO) return r;
  for (const n of nos) {
    const m = MOLDURA[n.t], x = e.cx + n.x * e.s, y = e.cy + n.y * e.s, folga = 90 * e.s;
    if (!m || x < folga || y < folga || x > foto.w - folga || y > foto.h - folga || coberto(x / foto.w, y / foto.h)) continue;
    const media = (aneis, j) => aneis.reduce((s, a) => s + a[j], 0) / aneis.length;
    const moldura = corDoAnel(foto, x, y, m[0] * e.s, m[1] * e.s, [DOURADO, LARANJA, BRILHO]), ouro = media(moldura, 0), laranja = media(moldura, 1), brilho = media(moldura, 2);
    if (ouro >= 0.45) r.pegos.add(n.id);
    else if (ouro < 0.3 && laranja < 0.25 && brilho > 45 && brilho < 100) r.vazios.add(n.id); // mais escuro que isso é uma janela do jogo por cima
    if (Math.max(...corDoAnel(foto, x, y, m[2] * e.s, m[3] * e.s, [AZUL]).map((a) => a[0])) >= 0.2) r.guia.add(n.id);
  }
  // sem guia carregado no jogo, o brilho azul em volta de alguns pontos parece contorno; com guia, quase tudo o que está pego tem o contorno
  if ([...r.pegos].filter((id) => r.guia.has(id)).length < r.pegos.size * 0.3) r.guia.clear();
  return r;
}
// Junta a tela com a build salva. nos: [{ id, x, y, t, a: pego na build, m: conjunto de armas, l: vizinhos }]
// -> { por, tirar, guia, vistos } ou { outra: true } quando a árvore da tela não é a da build
function conferir(estados, nos) {
  const porId = new Map(nos.map((n) => [n.id, n])), salvos = nos.filter((n) => n.a && !n.m && MOLDURA[n.t]);
  const tirar = salvos.filter((n) => estados.vazios.has(n.id)).map((n) => n.id), certos = salvos.filter((n) => estados.pegos.has(n.id)).length;
  const fora = new Set(tirar), novos = new Set([...estados.pegos].filter((id) => !porId.get(id).a)), por = [];
  if (tirar.length > 3 && tirar.length > certos / 2) return { outra: true };
  // ponto pego fica sempre ligado aos outros; um dourado solto é erro de leitura
  const fila = nos.filter((n) => n.a && !fora.has(n.id));
  while (fila.length) for (const v of fila.pop().l) if (novos.delete(v)) { por.push(v); fila.push(porId.get(v)); }
  if (novos.size > 3 && novos.size > certos / 2) return { outra: true };
  return { por, tirar, guia: [...estados.guia], vistos: certos + por.length };
}
// a árvore na foto, em pixels dela: a posição de um ponto é cx + x * s, cy + y * s
// antes: { zoom, soPerto, tapados }: com o zoom de antes ele procura primeiro ali perto; soPerto desiste em vez de tentar todos; folgas: quanto ele pode ter mudado
async function acharArvore(foto, dados, pausa, { zoom = 0, soPerto = false, tapados = [], folgas = [0.02, 0.3] } = {}) {
  const m = preparar(foto), t = tapados.map((r) => ({ x: r.x / m.k, y: r.y / m.k, w: r.w / m.k, h: r.h / m.k }));
  let e = null;
  for (const folga of zoom ? folgas : []) if (!e) e = await localizar(m, dados.nos, pausa, { zoom: zoom / m.k, folga, tapados: t });
  if (!e && !soPerto) e = await localizar(m, dados.nos, pausa, { tapados: t });
  return e && { cx: e.cx * m.k, cy: e.cy * m.k, s: e.s * m.k, certeza: e.certeza, nota: e.nota };
}
// "Skill Points: 10" -> 10; "Weapon Set: 6 (16)" -> 6. O número pode vir separado do nome, na mesma altura.
function lerLivres(linhas) {
  const numero = (t) => +(/(\d{1,3})(?:\s*[(\[{].*)?\s*$/.exec(t)?.[1] ?? NaN), r = { livres: null, armas: [] };
  const daLinha = (l) => { const n = numero(l.t); if (n >= 0) return n; const o = linhas.find((x) => x !== l && Math.abs(x.y + x.h / 2 - l.y - l.h / 2) < l.h * 0.6 && x.x > l.x && numero(x.t) >= 0); return o ? numero(o.t) : null; };
  for (const l of linhas) {
    if (/ascend/i.test(l.t)) continue;
    if (/weapon|armas/i.test(l.t)) { const n = daLinha(l); if (n != null && n <= 30) r.armas.push(n); }
    else if (/skill|points|pontos/i.test(l.t)) { const n = daLinha(l); if (n != null && n <= 130) r.livres ??= n; }
  }
  return r;
}
module.exports = { localizar, lerPassivas, lerPontos, preparar, acharArvore, lerEstados, conferir, lerLivres, coberto };
