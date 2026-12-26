// Refaz dados/itens-pt.json (texto do jogo em português -> inglês, que é o que o Path of Building lê).
//   git clone --depth 1 https://github.com/Kvan7/Exiled-Exchange-2
//   node ferramentas/gerar-pt.js Exiled-Exchange-2/renderer/public/data
// Os textos vêm dos arquivos do jogo, organizados pelo Exiled Exchange 2 (licença MIT, em dados/LICENCA-exiled-exchange-2.txt).
'use strict';
const fs = require('fs');
const path = require('path');
const { chaveMod } = require('../nucleo/portugues.js');
const raiz = process.argv[2];
const ler = (l, f) => fs.readFileSync(path.join(raiz, l, f), 'utf8').split('\n').filter(Boolean).map((x) => JSON.parse(x));
const cerquilhas = (s) => (s.match(/#/g) || []).length;

const mods = {}, dif = [];
const ingles = new Map(ler('en', 'stats.ndjson').map((s) => [`${s.ref}|${s.id || ''}`, s]));
for (const s of ler('pt', 'stats.ndjson')) {
  const e = ingles.get(`${s.ref}|${s.id || ''}`);
  if (!e?.matchers || !s.matchers || Object.keys(s.trade?.ids || {}).every((k) => k === 'pseudo')) continue;
  s.matchers.forEach((m, i) => {
    const iguais = e.matchers.filter((x) => x.value === m.value && !!x.negate === !!m.negate);
    const par = iguais.length === 1 ? iguais[0] : e.matchers.length === s.matchers.length && iguais.includes(e.matchers[i]) ? e.matchers[i] : null;
    if (!par || cerquilhas(par.string) !== cerquilhas(m.string)) { dif.push([m.string, par?.string]); return; }
    const k = chaveMod(m.string), lista = (mods[k] ||= []);
    if (!lista.includes(par.string)) lista.push(par.string);
  });
}
const itens = {}; // nome em português -> [[nome em inglês, classe]]
for (const i of ler('pt', 'items.ndjson')) {
  const lista = (itens[i.name] ||= []), classe = i.namespace === 'ITEM' ? i.craftable?.category || '' : i.namespace;
  if (!lista.some(([n]) => n === i.refName)) lista.push(i.unique ? [i.refName, classe, i.unique.base] : [i.refName, classe]);
}
for (const [k, v] of Object.entries(mods)) if (v.length === 1) mods[k] = v[0];
fs.writeFileSync(path.join(__dirname, '..', 'dados', 'itens-pt.json'), JSON.stringify({ mods, itens }).replace(/(\],|",)"(?=[^"]{3,}":)/g, '$1\n"'));
console.log(`${Object.keys(mods).length} mods (${Object.values(mods).filter(Array.isArray).length} com mais de um sentido), ${dif.length} sem par, ${Object.keys(itens).length} itens`);
if (process.argv[3]) console.log(dif.slice(0, 40).map((x) => x.join('  ==>  ')).join('\n'), '\n', Object.entries(mods).filter(([, v]) => Array.isArray(v)).map((x) => `${x[0]} => ${x[1].join(' | ')}`).join('\n'));
