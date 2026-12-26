// Totais do item inteiro: o que se pode exigir na busca, e pelo que se pode ordenar, em vez de um mod por vez.
//   os números do alto (escudo, armadura, evasão, DPS): o site conta todos como se o item tivesse 20% de qualidade;
//   as somas (vida, resistências, atributos, mana): tudo o que o item tem daquilo, somado, os "pseudo" do site.
'use strict';
const limpar = (s) => String(s || '').replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1');

// nome: como o número aparece no alto do item
const DO_ALTO = { es: 'Energy Shield', ar: 'Armour', ev: 'Evasion Rating', dps: null, pdps: null, edps: null };
const DPS = ['dps', 'pdps', 'edps'];
const elementos = (t) => (/All Resistances/.test(t) ? ['Fire', 'Cold', 'Lightning', 'Chaos'] : /all Elemental Resistances/.test(t) ? ['Fire', 'Cold', 'Lightning'] : /Resistance/.test(t) && !/maximum/i.test(t) ? t.match(/Fire|Cold|Lightning|Chaos/g) || [] : []);
const atributos = (t) => (/^all Attributes$/.test(t) ? ['Strength', 'Dexterity', 'Intelligence'] : /^(Strength|Dexterity|Intelligence)( and (Strength|Dexterity|Intelligence))?$/.test(t) ? t.match(/Strength|Dexterity|Intelligence/g) : []);
const res = (e) => (t) => (elementos(t).includes(e) ? 1 : 0), atr = (a) => (t) => (atributos(t).includes(a) ? 1 : 0);
// vezes(texto do mod sem o número): quantas vezes o número conta naquela soma
const SOMAS = {
  vida: { id: 'life', vezes: (t) => (t === 'maximum Life' ? 1 : 0) }, resistencias: { id: 'elemental_resistance', vezes: (t) => elementos(t).filter((e) => e !== 'Chaos').length }, atributos: { id: 'attributes', vezes: (t) => atributos(t).length },
  mana: { id: 'mana', vezes: (t) => (t === 'maximum Mana' ? 1 : 0) },
  fogo: { id: 'fire_resistance', vezes: res('Fire') }, frio: { id: 'cold_resistance', vezes: res('Cold') }, raio: { id: 'lightning_resistance', vezes: res('Lightning') }, caos: { id: 'chaos_resistance', vezes: res('Chaos') },
  forca: { id: 'strength', vezes: atr('Strength') }, destreza: { id: 'dexterity', vezes: atr('Dexterity') }, inteligencia: { id: 'intelligence', vezes: atr('Intelligence') },
};
const idDe = (chave) => `pseudo.pseudo_total_${SOMAS[chave].id}`;

function doLugar(categoria) {
  const alto = /^armour\./.test(categoria) && categoria !== 'armour.quiver' ? ['es', 'ar', 'ev'] : /^weapon\./.test(categoria) && !/^weapon\.(staff|wand|sceptre)$/.test(categoria) ? DPS : [];
  return [...alto, ...Object.keys(SOMAS)];
}
const pedidos = (pesos, regras) => (regras.prioridade?.minimos || []).filter((m) => m.min > 0 && doLugar(pesos.categoria).includes(m.chave));
// põe os mínimos na busca: os do alto em filters, as somas num grupo de stats
function naBusca(filters, minimos) {
  const alto = minimos.filter((m) => m.chave in DO_ALTO), somas = minimos.filter((m) => SOMAS[m.chave]);
  if (alto.length) filters.equipment_filters = { filters: Object.fromEntries(alto.map((m) => [m.chave, { min: m.min }])) };
  return somas.length ? [{ type: 'and', filters: somas.map((m) => ({ id: idDe(m.chave), disabled: false, value: { min: m.min } })) }] : [];
}
const ordenarPor = (minimos, regras) => minimos.find((m) => m.chave === regras.prioridade?.ordenar)?.chave || null;
const ordem = (chave) => ({ [SOMAS[chave] ? `stat.${idDe(chave)}` : chave]: 'desc' });

function comQualidade(ficha, chave) {
  const k = 1.2 / (1 + Math.min(20, ficha?.qualidade || 0) / 100), f = ficha || {};
  return Math.round(chave === 'edps' ? f.edps || 0 : chave === 'dps' ? (f.pdps || 0) * k + (f.edps || 0) : (f[chave] || 0) * k);
}
function somar(linhas, chave) {
  let s = 0;
  for (const l of linhas.flatMap((x) => limpar(x).split('\n'))) { const m = /^([+-]?\d+(?:\.\d+)?)%? to (.+?)(?: \(\w+\))?$/.exec(l.trim()); if (m) s += +m[1] * SOMAS[chave].vezes(m[2]); }
  return Math.round(s);
}
// quanto o seu item tem, contado como o site conta
const meus = (categoria, ficha, linhas = []) => doLugar(categoria).map((chave) => ({ chave, meu: SOMAS[chave] ? somar(linhas, chave) : comQualidade(ficha, chave) }));
// item à venda -> [{ chave, tem: o número de verdade, site: o que o site conta }]
function doItem(item, minimos, ficha) {
  const linhas = ['implicitMods', 'explicitMods', 'runeMods', 'enchantMods', 'fracturedMods', 'desecratedMods', 'craftedMods'].flatMap((k) => item[k] || []).map((m) => m.description ?? m);
  return minimos.map(({ chave }) => {
    if (SOMAS[chave]) { const tem = somar(linhas, chave); return { chave, tem, site: tem }; }
    const p = DO_ALTO[chave] && (item.properties || []).find((x) => limpar(x.name) === DO_ALTO[chave]), escrito = parseFloat(String(p?.values?.[0]?.[0] ?? '').replace(/,/g, ''));
    const tem = Number.isFinite(escrito) ? escrito : chave === 'dps' ? (ficha?.pdps || 0) + (ficha?.edps || 0) : ficha?.[chave] || 0, site = item.extended?.[chave];
    return { chave, tem: Math.round(tem), site: Math.round(typeof site === 'number' ? site : comQualidade({ ...ficha, ...(DO_ALTO[chave] && { [chave]: tem }) }, chave)) };
  });
}
module.exports = { DPS, doLugar, pedidos, naBusca, ordenarPor, ordem, somar, meus, doItem };
