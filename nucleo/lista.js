// Lista da Expedição: transforma as linhas lidas da tela ("3x Exalted Orb") em itens com a posição na tela.
'use strict';
const simples = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

function distancia(a, b, max) { // letras diferentes entre dois textos; desiste ao passar de max
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const at = [i];
    for (let j = 1; j <= b.length; j++) at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] !== b[j - 1]));
    if (Math.min(...at) > max) return max + 1;
    ant = at;
  }
  return ant[b.length];
}
function acharNome(lido, nomes) { // nomes: Map(simples -> nome do item)
  if (nomes.has(lido)) return nomes.get(lido);
  if (lido.length < 7) return null;
  const max = Math.max(1, Math.floor(lido.length * 0.12));
  let melhor = null, d = max + 1;
  for (const [k, nome] of nomes) { const x = distancia(lido, k, max); if (x < d) { d = x; melhor = nome; } }
  return melhor;
}
// conhecidos: nomes em inglês, ou pares [nome na tela, nome em inglês]
function lerLista(linhas, conhecidos) {
  const nomes = new Map(conhecidos.map((n) => (Array.isArray(n) ? [simples(n[0]), n[1]] : [simples(n), n])));
  const itens = [];
  for (const l of linhas) {
    const ps = l.palavras || [];
    if (!ps.length) continue;
    // o leitor troca 1 por l, I ou |, e às vezes separa o "x"
    let q = ps.findIndex((p) => /^[\dIl|]{1,3}[xX×]$/.test(p.t)), depois = q + 1;
    if (q < 0) { q = ps.findIndex((p, i) => /^[\dIl|]{1,3}$/.test(p.t) && /^[xX×]$/.test(ps[i + 1]?.t || '')); depois = q + 2; }
    const temQtd = q >= 0, usadas = temQtd ? ps.slice(depois) : ps;
    const nome = usadas.length ? acharNome(simples(usadas.map((p) => p.t).join(' ')), nomes) : null;
    if (!nome) continue;
    const todas = temQtd ? ps.slice(q) : ps;
    const x = Math.min(...todas.map((p) => p.x)), y = Math.min(...todas.map((p) => p.y));
    itens.push({ nome, qtd: temQtd ? parseInt(ps[q].t.replace(/[Il|]/g, '1'), 10) || 1 : 1, temQtd, x, y, w: Math.max(...todas.map((p) => p.x + p.w)) - x, h: Math.max(...todas.map((p) => p.y + p.h)) - y });
  }
  return itens;
}
module.exports = { lerLista, simples, distancia };
