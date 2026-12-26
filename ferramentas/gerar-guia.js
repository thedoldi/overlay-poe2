// Faz guia/index.html a partir de guia/README.md, com as imagens dentro: um arquivo só, para mandar ou abrir sem internet.
// Uso: node ferramentas/gerar-guia.js. Entende só o que o guia usa: títulos, listas, tabelas, avisos (>), imagem com legenda, negrito, código e links.
'use strict';
const fs = require('fs');
const path = require('path');
const PASTA = path.join(__dirname, '..', 'guia');
const limpo = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ancora = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const linha = (t) => limpo(t).split(/(`[^`]+`)/).map((p) => (/^`.+`$/.test(p) ? `<code>${p.slice(1, -1)}</code>`
  : p.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, '<a href="$2">$1</a>'))).join('');
const celulas = (l) => l.replace(/^\||\|$/g, '').split('|').map((c) => linha(c.trim()));

function bloco(b) {
  const ls = b.split('\n'), img = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(ls[0]), titulo = /^(#{1,3}) (.+)$/.exec(ls[0]);
  if (img) return `<figure><img src="data:image/png;base64,${fs.readFileSync(path.join(PASTA, img[2])).toString('base64')}" alt="${limpo(img[1])}">${ls[1] ? `<figcaption>${linha(ls[1].replace(/^\*|\*$/g, ''))}</figcaption>` : ''}</figure>`;
  if (titulo) return `<h${titulo[1].length} id="${ancora(titulo[2])}">${linha(titulo[2])}</h${titulo[1].length}>`;
  if (/^\d+\. /.test(ls[0])) return `<ol>${ls.map((l) => `<li>${linha(l.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`;
  if (/^- /.test(ls[0])) return `<ul>${ls.map((l) => `<li>${linha(l.slice(2))}</li>`).join('')}</ul>`;
  if (/^> /.test(ls[0])) return `<aside>${linha(ls.map((l) => l.replace(/^> ?/, '')).join(' '))}</aside>`;
  if (/^\|/.test(ls[0])) return `<div class="tabela"><table><thead><tr>${celulas(ls[0]).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${ls.slice(2).map((l) => `<tr>${celulas(l).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  return `<p>${linha(ls.join(' '))}</p>`;
}
const texto = fs.readFileSync(path.join(PASTA, 'README.md'), 'utf8').trim(), blocos = texto.split(/\n{2,}/);
const partes = blocos.filter((b) => b.startsWith('## ')).map((b) => b.slice(3));
const nome = blocos[0].slice(2), indice = `<nav aria-label="Partes do guia">${partes.map((p) => `<a href="#${ancora(p)}">${linha(p)}</a>`).join('')}</nav>`;
const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${limpo(nome)}</title>
<style>
:root { color-scheme: dark; --fundo: #161c22; --trilho: #10151a; --alto: #222b34; --linha: #303b45; --texto: #e9e5da; --fraco: #a5b1ba; --ouro: #e3b04f; --gema: #6cc5db; }
* { box-sizing: border-box; }
html { scroll-behavior: smooth; scroll-padding-top: 16px; }
body { margin: 0; background: var(--fundo); color: var(--texto); font: 17px/1.6 "Segoe UI", system-ui, sans-serif; }
.folha { max-width: 1080px; margin: 0 auto; padding: 40px 24px 80px; display: grid; grid-template-columns: 230px minmax(0, 1fr); gap: 48px; }
nav { position: sticky; top: 24px; align-self: start; display: grid; gap: 2px; font-size: 15px; line-height: 1.35; }
nav a { color: var(--fraco); text-decoration: none; padding: 7px 10px; border-radius: 6px; }
nav a:hover, nav a:focus-visible { background: var(--alto); color: var(--texto); }
h1 { margin: 0 0 16px; color: var(--ouro); font-size: 34px; line-height: 1.2; text-wrap: balance; }
h2 { margin: 56px 0 12px; padding-top: 20px; border-top: 1px solid var(--linha); color: var(--ouro); font-size: 25px; line-height: 1.25; }
h3 { margin: 32px 0 8px; font-size: 19px; }
p, ol, ul { margin: 0 0 14px; max-width: 68ch; } ol, ul { padding-left: 26px; } li { margin-bottom: 8px; } li::marker { color: var(--gema); font-weight: 600; }
a { color: var(--gema); }
code { background: var(--alto); padding: 1px 6px; border-radius: 4px; font-size: .9em; overflow-wrap: anywhere; }
aside { max-width: 68ch; margin: 18px 0; padding: 12px 16px; background: #e3b04f1a; border: 1px solid #e3b04f66; border-radius: 8px; }
figure { margin: 20px 0 26px; } img { display: block; width: 100%; max-width: 440px; height: auto; border-radius: 8px; border: 1px solid var(--linha); } figcaption { margin-top: 8px; color: var(--fraco); font-size: 14.5px; }
.tabela { overflow-x: auto; margin: 0 0 18px; } table { border-collapse: collapse; width: 100%; font-size: 16px; } th, td { text-align: left; vertical-align: top; padding: 9px 14px 9px 0; border-bottom: 1px solid var(--linha); } th { color: var(--fraco); font-weight: 600; } td:first-child { min-width: 170px; font-weight: 600; }
footer { margin-top: 48px; color: var(--fraco); font-size: 14.5px; }
@media (max-width: 800px) { .folha { display: block; padding: 24px 18px 56px; } nav { position: static; margin-bottom: 28px; padding: 8px; background: var(--trilho); border-radius: 8px; } h1 { font-size: 28px; } }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
@media print { :root { color-scheme: light; --fundo: #fff; --alto: #eee; --linha: #ccc; --texto: #111; --fraco: #444; --ouro: #7a5200; --gema: #0b5f75; } nav { display: none; } .folha { display: block; padding: 0; } figure, tr { break-inside: avoid; } h2, h3 { break-after: avoid; } }
</style></head>
<body><div class="folha">${indice}<main>
${blocos.map(bloco).join('\n')}
<footer>Feito pelo Thedoldi Master of the Universe. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</footer>
</main></div></body></html>
`;
fs.writeFileSync(path.join(PASTA, 'index.html'), html);
console.log(`guia/index.html: ${partes.length} partes, ${(html.length / 1e6).toFixed(1)} MB`);
