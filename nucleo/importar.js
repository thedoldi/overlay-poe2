// Traz uma build para o overlay sem abrir o Path of Building: do código que ele gera, ou de um link de build.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const MAXIMO = 30 * 1024 * 1024; // um código estragado ou maldoso não enche a memória
// link -> endereço do código puro. Os mesmos sites que o Path of Building aceita.
const SITES = [
  [/^https:\/\/pobb\.in\/(?:pob\/)?([\w-]+)/, (id) => `https://pobb.in/pob/${id}`],
  [/^https:\/\/maxroll\.gg\/poe2\/pob\/([\w-]+)/, (id) => `https://maxroll.gg/poe2/api/pob/${id}`],
  [/^https:\/\/poe\.ninja\/(?:poe2\/)?pob\/(?:raw\/)?([\w-]+)/, (id) => `https://poe.ninja/poe2/pob/raw/${id}`],
  [/^https:\/\/poe2db\.tw\/(?:\w+\/)?pob\/([\w-]+)/, (id) => `https://poe2db.tw/pob/${id}/raw`],
  [/^https:\/\/pob\.codes\/b\/([\w-]+)/, (id) => `https://api.pob.codes/${id}/raw`],
  [/^https:\/\/pastebin\.com\/(?:raw\/)?(\w+)/, (id) => `https://pastebin.com/raw/${id}`],
];
function enderecoDoCodigo(link) {
  for (const [r, f] of SITES) { const m = r.exec(link); if (m) return f(m[1]); }
  return null;
}
function abrirCodigo(codigo) { // base64 (com - e _) de um XML comprimido
  const limpo = String(codigo).replace(/\s+/g, '');
  if (limpo.length < 100 || !/^[\w+/=-]+$/.test(limpo)) throw new Error('This is not a Path of Building code. Copy the whole code or a build link.');
  let xml;
  try { xml = zlib.inflateSync(Buffer.from(limpo.replace(/-/g, '+').replace(/_/g, '/'), 'base64'), { maxOutputLength: MAXIMO }).toString('utf8'); } catch { throw new Error('The code is incomplete or damaged. Copy it again.'); }
  if (/<PathOfBuilding>/.test(xml.slice(0, 500))) throw new Error('This build is from Path of Exile 1.');
  if (!/<PathOfBuilding2\b/.test(xml.slice(0, 500))) throw new Error('This is not a Path of Building (PoE2) build.');
  return xml;
}
const atributo = (xml, nome) => (new RegExp(`<Build\\b[^>]*\\b${nome}="([^"]*)"`).exec(xml) || [])[1] || '';
function nomeDaBuild(xml, nome) {
  const asc = atributo(xml, 'ascendClassName');
  const sugerido = String(nome || '').trim() || `${asc && asc !== 'None' ? asc : atributo(xml, 'className') || 'Build'} lvl ${atributo(xml, 'level') || '?'}`;
  return sugerido.replace(/[^\p{L}\p{N} ()'_-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Build';
}
// código colado ou link -> o XML da build
async function buscarXml(entrada, { fetch }) {
  let codigo = String(entrada || '').trim();
  if (!codigo) throw new Error('Paste a Path of Building code or a build link first.');
  if (/^https?:\/\//i.test(codigo)) {
    const url = enderecoDoCodigo(codigo.replace(/^http:/i, 'https:').replace('://www.', '://'));
    if (!url) throw new Error('This link is not supported. Use pobb.in, maxroll.gg/poe2/pob, poe.ninja/poe2/pob, poe2db.tw/pob, pob.codes or pastebin, or paste the code.');
    let r; try { r = await fetch(url); } catch { throw new Error(`Could not open ${new URL(url).hostname}. Paste the code instead.`); }
    if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}. Paste the code instead.`);
    codigo = await r.text();
    if (codigo.length > MAXIMO) throw new Error('This build is too large.');
  }
  return abrirCodigo(codigo);
}
async function importar(entrada, { fetch, pasta, nome }) {
  const xml = await buscarXml(entrada, { fetch }), final = nomeDaBuild(xml, nome), arquivo = path.join(pasta, `${final}.xml`);
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(arquivo, xml);
  return { arquivo, nome: final };
}
module.exports = { importar, buscarXml, abrirCodigo, enderecoDoCodigo, nomeDaBuild };
