overlay.ouvir('etiquetas', (itens, idioma) => {
  usarIdioma(idioma);
  document.body.replaceChildren(...itens.map((i) => {
    const s = document.createElement('span');
    s.textContent = i.casa ? (i.duvida || i.cada ? '~' : '') + i.preco : T(i.preco + (i.duvida ? '?' : '') + (i.cada ? ' ea' : '')); // dentro da casa só cabe o número; o ~ é explicado na lista
    s.className = `${i.casa ? 'casa' : 'linha'}${i.casa ? (i.vale ? ' melhor' : '') : i.melhor ? ' melhor' : ''}`;
    if (i.casa) s.style.maxWidth = `${i.w - 2}px`;
    s.style.left = `${i.casa ? i.x + i.w / 2 : i.x + i.w + 10}px`;
    s.style.top = `${i.casa ? i.y + i.h - 1 : i.y + i.h / 2}px`;
    return s;
  }));
});
// o caminho até o ponto da árvore, por cima da árvore do jogo
overlay.ouvir('marca', (m, idioma) => {
  if (!m) { document.body.replaceChildren(); return; }
  const { nome, alvo, unidade, caminhos, seta } = m;
  usarIdioma(idioma);
  const desenho = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), textos = [];
  const por = (tag, props, onde = desenho) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); onde.append(e); return e; };
  const escrever = (texto, x, y, classe) => { const s = document.createElement('span'); s.textContent = texto; s.className = classe; s.style.left = `${x}px`; s.style.top = `${y}px`; textos.push(s); };
  const raio = (p) => Math.max(11, (p.grande ? 84 : 52) * unidade + 4);
  for (const classe of ['fundo', 'frente']) for (const [n, c] of caminhos.entries()) for (let i = 1; i < c.length; i++) {
    const [a, b] = [c[i - 1], c[i]], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
    if (d > raio(a) + raio(b)) por('line', { x1: a.x + ux * (i > 1 ? raio(a) : 0), y1: a.y + uy * (i > 1 ? raio(a) : 0), x2: b.x - ux * raio(b), y2: b.y - uy * raio(b), class: classe });
    por('circle', { cx: b.x, cy: b.y, r: raio(b), class: `${classe}${i === c.length - 1 ? ` alvo${n === alvo || caminhos.length === 1 ? ' este' : ''}` : ''}` });
  }
  caminhos.forEach((c, i) => { const p = c.at(-1); escrever(caminhos.length === 1 ? nome : i === alvo ? `${i + 1}. ${nome}` : String(i + 1), p.x, p.y - raio(p) - 8, 'marca'); });
  if (seta) {
    const g = por('g', { transform: `translate(${seta.x} ${seta.y}) rotate(${(seta.angulo * 180) / Math.PI})` });
    por('path', { d: 'M-58 -9H12V-28L58 0L12 28V9H-58Z', class: 'seta' }, g);
    escrever(seta.nome, seta.x, seta.y + 85, 'marca');
  }
  document.body.replaceChildren(desenho, ...textos);
});
