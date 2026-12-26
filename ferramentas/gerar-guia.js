// Faz guia/index.html a partir de guia/README.md, com as imagens dentro: um arquivo só, para mandar ou abrir sem internet.
// Cada título ## vira uma aba. <!-- grupo: Nome --> separa os grupos do menu, e <!-- arquivo: x.html --> troca o texto da aba por outra página da pasta.
// Uso: node ferramentas/gerar-guia.js. Entende só o que o guia usa: títulos, listas, tabelas, avisos (>), imagem com legenda, negrito, código e links.
'use strict';
const fs = require('fs');
const path = require('path');
const PASTA = path.join(__dirname, '..', 'guia');
const limpo = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ancora = (t) => t.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replace(/ /g, '-'); // igual à do GitHub, para o mesmo link servir nos dois
const linha = (t) => limpo(t).split(/(`[^`]+`)/).map((p) => (/^`.+`$/.test(p) ? `<code>${p.slice(1, -1)}</code>`
  : p.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(((?:https:|#)[^)\s]+)\)/g, '<a href="$2">$1</a>'))).join('');
const celulas = (l) => l.replace(/^\||\|$/g, '').split('|').map((c) => linha(c.trim()));

function bloco(b) {
  const ls = b.split('\n'), img = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(ls[0]), titulo = /^(#{1,3}) (.+)$/.exec(ls[0]);
  if (img) return `<figure><img src="data:image/png;base64,${fs.readFileSync(path.join(PASTA, img[2])).toString('base64')}" alt="${limpo(img[1])}">${ls[1] ? `<figcaption>${linha(ls[1].replace(/^\*|\*$/g, ''))}</figcaption>` : ''}</figure>`;
  if (titulo) return `<h${titulo[1].length}>${linha(titulo[2])}</h${titulo[1].length}>`;
  if (/^\d+\. /.test(ls[0])) return `<ol>${ls.map((l) => `<li>${linha(l.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`;
  if (/^- /.test(ls[0])) return `<ul>${ls.map((l) => `<li>${linha(l.slice(2))}</li>`).join('')}</ul>`;
  if (/^> /.test(ls[0])) return `<aside>${linha(ls.map((l) => l.replace(/^> ?/, '')).join(' '))}</aside>`;
  if (/^\|/.test(ls[0])) return `<div class="tabela"><table><thead><tr>${celulas(ls[0]).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${ls.slice(2).map((l) => `<tr>${celulas(l).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  return `<p>${linha(ls.join(' '))}</p>`;
}
// outra página dentro de uma aba: o estilo dela vale só ali, com as cores do guia
function pagina(arquivo) {
  const h = fs.readFileSync(path.join(PASTA, arquivo), 'utf8'), corpo = /<body>([\s\S]*)<\/body>/.exec(h)[1];
  const css = /<style>([\s\S]*?)<\/style>/.exec(h)[1].replace(/^html\{.*$/m, '').replace(/^@media\(prefers-reduced-motion.*$/m, '').replace(/^:root\{/m, '&{').replace(/^body\{/m, '&{');
  return { css: `.pagina { ${css}\n&{--bg:#161c22;--deep:#10151a;--up:#222b34;--ink:#e9e5da;--dim:#a5b1ba;--line:#303b45;--gold:#e3b04f;font:inherit;background:none} h1,h2,h3{font-family:inherit;font-weight:600} h1{font-size:32px;color:var(--gold)} h2{font-size:25px;color:var(--gold)} h3{font-size:20px} .step h3{font-size:21px} .hero{background:none;padding:0 0 28px} section{padding:32px 0} section.d{background:none} .w{padding:0;max-width:none} nav{position:static;background:none} nav .w{flex-wrap:wrap;gap:0 22px} footer{background:none} .out::before{color:#161c22} .nums b,.tip header{font-family:inherit} }`, corpo };
}
const texto = fs.readFileSync(path.join(PASTA, 'README.md'), 'utf8').trim(), [abertura, ...resto] = texto.split(/\n(?=## )/);
const nome = /^# (.+)/.exec(abertura)[1], comeco = abertura.replace(/^# .+\n+/, ''), estilos = [], abas = [];
const GRUPO = /<!-- grupo: (.+?) -->/;
let grupo = GRUPO.exec(comeco)[1];
for (const r of resto) {
  const titulo = /^## (.+)/.exec(r)[1], outra = /<!-- arquivo: (.+?) -->/.exec(r), limpa = r.replace(/<!--.*?-->/g, '').trim();
  let dentro = limpa.split(/\n{2,}/).map(bloco).join('\n');
  if (outra) { const p = pagina(outra[1]); estilos.push(p.css); dentro = `<div class="pagina">${p.corpo}</div>`; }
  if (!abas.length) dentro = `<div class="abertura">${comeco.replace(/<!--.*?-->/g, '').trim().split(/\n{2,}/).map(bloco).join('')}</div>\n${dentro}`;
  abas.push({ titulo, id: ancora(titulo), grupo, dentro, normal: !outra });
  grupo = GRUPO.exec(r)?.[1] || grupo; // o comentário fica no fim da parte anterior
}
const grupos = [...new Set(abas.map((a) => a.grupo))], dos = (g) => abas.filter((a) => a.grupo === g);
const vizinha = (a, lado) => (a ? `<a class="${lado}" href="#${a.id}"><small>${lado === 'antes' ? 'Anterior' : 'Próxima'}</small>${linha(a.titulo)}</a>` : '<span></span>');
const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${limpo(nome)}</title>
<style>
:root { color-scheme: dark; --fundo: #161c22; --trilho: #10151a; --alto: #222b34; --linha: #303b45; --texto: #e9e5da; --fraco: #a5b1ba; --ouro: #e3b04f; --gema: #6cc5db; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--fundo); color: var(--texto); font: 17px/1.6 "Segoe UI", system-ui, sans-serif; }
.menu { position: fixed; inset: 0 auto 0 0; width: 256px; padding: 20px 12px; overflow-y: auto; background: var(--trilho); border-right: 1px solid var(--linha); font-size: 15px; line-height: 1.3; }
.menu strong { display: block; padding: 0 10px 8px; color: var(--ouro); font-size: 17px; }
.menu b { display: block; margin: 16px 0 4px; padding: 0 10px; color: var(--fraco); font-size: 13.5px; font-weight: 600; }
.menu a { display: block; padding: 7px 10px; border-radius: 6px; color: var(--texto); text-decoration: none; }
.menu a:hover { background: var(--fundo); } .menu a[aria-current] { background: var(--alto); color: var(--gema); font-weight: 600; }
.escolher { display: none; }
main { margin-left: 256px; padding: 36px 40px 64px; } .aba, .vizinhas, main > footer { max-width: 900px; margin-inline: auto; }
.aba { scroll-margin-top: 200px; }
.js .aba:not(.aberta) { display: none; }
.normal h2 { margin: 0 0 14px; color: var(--ouro); font-size: 30px; line-height: 1.2; text-wrap: balance; }
.normal h3 { margin: 30px 0 8px; font-size: 20px; }
.normal p, .normal ol, .normal ul { margin: 0 0 14px; max-width: 68ch; } .normal ol, .normal ul { padding-left: 26px; } .normal li { margin-bottom: 8px; } .normal li::marker { color: var(--gema); font-weight: 600; }
.abertura { margin-bottom: 32px; padding-bottom: 14px; border-bottom: 1px solid var(--linha); }
a { color: var(--gema); } :focus-visible { outline: 2px solid var(--gema); outline-offset: 2px; }
code { background: var(--alto); padding: 1px 6px; border-radius: 4px; font-size: .9em; overflow-wrap: anywhere; }
aside { max-width: 68ch; margin: 18px 0; padding: 12px 16px; background: #e3b04f1a; border: 1px solid #e3b04f66; border-radius: 8px; }
figure { margin: 20px 0 26px; } figure img { display: block; width: 100%; max-width: 480px; height: auto; border-radius: 8px; border: 1px solid var(--linha); } figcaption { margin-top: 8px; color: var(--fraco); font-size: 14.5px; }
.tabela { overflow-x: auto; margin: 0 0 18px; } .normal table { border-collapse: collapse; width: 100%; font-size: 16px; } .normal th, .normal td { text-align: left; vertical-align: top; padding: 9px 14px 9px 0; border-bottom: 1px solid var(--linha); } .normal th { color: var(--fraco); font-weight: 600; } .normal td:first-child { min-width: 150px; font-weight: 600; }
.vizinhas { display: flex; justify-content: space-between; gap: 12px; margin-top: 40px; } .vizinhas a { padding: 10px 16px; border: 1px solid var(--linha); border-radius: 8px; color: var(--texto); text-decoration: none; line-height: 1.35; } .vizinhas a:hover { border-color: var(--gema); } .vizinhas small { display: block; color: var(--fraco); } .depois { text-align: right; }
main > footer { margin-top: 40px; color: var(--fraco); font-size: 14px; }
@media (max-width: 860px) { .menu { display: none; } main { margin-left: 0; padding: 20px 18px 48px; } .escolher { display: block; position: sticky; top: 0; z-index: 9; padding: 10px 18px; background: var(--trilho); border-bottom: 1px solid var(--linha); } .escolher select { width: 100%; min-height: 44px; padding: 0 10px; font: inherit; color: var(--texto); background: var(--alto); border: 1px solid var(--linha); border-radius: 6px; } .normal h2 { font-size: 26px; } }
@media print { :root { color-scheme: light; --fundo: #fff; --alto: #eee; --linha: #ccc; --texto: #111; --fraco: #444; --ouro: #7a5200; --gema: #0b5f75; } .menu, .escolher, .vizinhas { display: none; } main { margin: 0; padding: 0; } figure, tr { break-inside: avoid; } h2, h3 { break-after: avoid; } }
${estilos.join('\n')}
</style></head>
<body><script>document.documentElement.classList.add('js')</script>
<nav class="menu" aria-label="Partes do guia"><strong>${limpo(nome)}</strong>${grupos.map((g) => `<b>${limpo(g)}</b>${dos(g).map((a) => `<a href="#${a.id}">${linha(a.titulo)}</a>`).join('')}`).join('')}</nav>
<div class="escolher"><select aria-label="Escolha a parte do guia">${grupos.map((g) => `<optgroup label="${limpo(g)}">${dos(g).map((a) => `<option value="${a.id}">${limpo(a.titulo)}</option>`).join('')}</optgroup>`).join('')}</select></div>
<main>
${abas.map((a, i) => `<div class="aba${a.normal ? ' normal' : ''}" data-aba="${a.id}" id="${a.id}">${a.dentro}<div class="vizinhas">${vizinha(abas[i - 1], 'antes')}${vizinha(abas[i + 1], 'depois')}</div></div>`).join('\n')}
<footer>Feito pelo Thedoldi Master of the Universe. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</footer>
</main>
<script>{
const abas = [...document.querySelectorAll('.aba')], links = [...document.querySelectorAll('.menu a')], lista = document.querySelector('.escolher select');
const abrir = () => { // o endereço pode ser de uma aba ou de um pedaço dentro dela
  const id = decodeURIComponent(location.hash.slice(1)), alvo = document.getElementById(id), aba = alvo?.closest('.aba') || abas[0], nova = !aba.classList.contains('aberta');
  abas.forEach((a) => a.classList.toggle('aberta', a === aba));
  links.forEach((l) => { if (decodeURIComponent(l.hash.slice(1)) === aba.dataset.aba) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current'); });
  lista.value = aba.dataset.aba;
  if (alvo && id !== aba.dataset.aba) alvo.scrollIntoView(); else if (nova) scrollTo(0, 0);
};
lista.addEventListener('change', () => { location.hash = lista.value; });
addEventListener('hashchange', abrir); abrir();
}</script></body></html>
`;
fs.writeFileSync(path.join(PASTA, 'index.html'), html);
console.log(`guia/index.html: ${abas.length} abas, ${(html.length / 1e6).toFixed(1)} MB`);
