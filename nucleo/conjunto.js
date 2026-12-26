// Escolhe um item para cada lugar, dentro do dinheiro, para o maior ganho da build inteira.
// Os ganhos separados não se somam (e trocar várias peças pode tirar a força que uma gema pede), então quem decide
// é o Path of Building calculando os conjuntos: a estimativa só diz por onde começar.
'use strict';

const RODADAS = 8, POR_LUGAR = 8;

// candidatos: { lugar: [{ i, id, div, ganho }] }; total: em divine, 0 = sem limite
// avaliar(listas de posições) -> [{ nota, faltam }] na mesma ordem; faltam = quantos requisitos a troca quebrou; nota null = não serve
async function escolher({ candidatos, total = 0, avaliar }) {
  const lugares = Object.keys(candidatos), porI = new Map(lugares.flatMap((l) => candidatos[l].map((c) => [c.i, c])));
  const teto = total > 0 ? total * 1.0001 : Infinity;
  const preco = (c) => c.reduce((s, i) => s + porI.get(i).div, 0);
  const cabe = (c) => preco(c) <= teto && new Set(c.map((i) => porI.get(i).id)).size === c.length;
  const vistos = new Map(), chave = (c) => [...c].sort((a, b) => a - b).join();
  async function notas(listas) {
    const novas = [...new Map(listas.filter((c) => !vistos.has(chave(c))).map((c) => [chave(c), c])).values()];
    if (novas.length) (await avaliar(novas)).forEach((r, k) => vistos.set(chave(novas[k]), r.nota == null ? -1e9 : r.nota - 1000 * r.faltam));
    return listas.map((c) => vistos.get(chave(c)));
  }
  // os melhores de cada lugar e também os que rendem mais pelo preço, senão um orçamento curto não acha nada
  const bons = Object.fromEntries(lugares.map((l) => {
    const c = candidatos[l].filter((x) => x.ganho > 0 && x.div <= teto), porGanho = [...c].sort((a, b) => b.ganho - a.ganho), porPreco = [...c].sort((a, b) => b.ganho / (b.div + 0.01) - a.ganho / (a.div + 0.01));
    return [l, [...new Set([...porGanho.slice(0, POR_LUGAR), ...porPreco.slice(0, POR_LUGAR / 2)])]];
  }));

  // ponto de partida: enche o orçamento pela estimativa, lugar por lugar (mochila com um item por lugar)
  function estimar() {
    const CASAS = 200, passo = teto === Infinity ? 0 : total / CASAS;
    let linha = new Map([[0, { v: 0, c: [] }]]);
    for (const l of lugares) {
      const nova = new Map(linha);
      for (const [gasto, e] of linha) for (const x of bons[l]) {
        const g = gasto + (passo ? Math.ceil(x.div / passo - 1e-9) : 0), v = e.v + Math.log1p(x.ganho / 100);
        if (g > CASAS || e.c.some((i) => porI.get(i).id === x.id)) continue;
        if (!nova.has(g) || nova.get(g).v < v) nova.set(g, { v, c: [...e.c, x.i] });
      }
      linha = nova;
    }
    return [...linha.values()].reduce((a, b) => (b.v > a.v ? b : a)).c;
  }

  async function melhorar(atual) {
    let [nota] = await notas([atual]);
    for (let r = 0; r < RODADAS; r++) {
      const vizinhos = lugares.flatMap((l) => {
        const resto = atual.filter((i) => !candidatos[l].some((x) => x.i === i));
        return [resto, ...bons[l].map((x) => [...resto, x.i])];
      }).filter(cabe);
      // trocar dois de uma vez: tirar um item caro para caber outro melhor
      for (const fora of atual) for (const l of lugares) {
        const resto = atual.filter((i) => i !== fora && !candidatos[l].some((x) => x.i === i));
        for (const x of bons[l].slice(0, 3)) { const c = [...resto, x.i]; if (!cabe([...atual.filter((i) => !candidatos[l].some((y) => y.i === i)), x.i]) && cabe(c)) vizinhos.push(c); }
      }
      const ns = await notas(vizinhos);
      let k = -1;
      ns.forEach((n, j) => { if (n > (k < 0 ? nota + 0.01 : ns[k])) k = j; });
      if (k < 0) break;
      atual = vizinhos[k]; nota = ns[k];
    }
    return { c: atual, nota };
  }
  const tentativas = [await melhorar([]), await melhorar(estimar())];
  let melhor = tentativas[1].nota > tentativas[0].nota + 0.01 ? tentativas[1] : tentativas[0];
  // tira o que quase não ajuda: não vale gastar por menos de meio por cento
  for (const i of [...melhor.c].sort((a, b) => porI.get(b).div - porI.get(a).div)) {
    const sem = melhor.c.filter((x) => x !== i), [n] = await notas([sem]);
    if (n > melhor.nota - 0.5) melhor = { c: sem, nota: n };
  }
  return { escolhidos: melhor.nota > 0 ? melhor.c : [], nota: melhor.nota, div: melhor.nota > 0 ? preco(melhor.c) : 0, contas: vistos.size };
}
module.exports = { escolher };
