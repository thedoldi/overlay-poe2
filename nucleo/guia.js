// "Seguir uma build": lê um guia (Mobalytics, poe.ninja ou Path of Building), separa as etapas dele e diz o que falta no seu personagem.
// Um guia fica assim, venha de onde vier:
//   { nome, link, classe, ascendencia, etapas: [{ titulo, nos: [ids], armas: [[ids], [ids]], prioridade: [ids], gemas: [{ nome, suportes: [nomes] }], itens: { 'Ring 1': { nome, base, unico, mods: [textos] } } }] }
// A sua build é lida do arquivo do Path of Building no mesmo formato de uma etapa. O guia nunca vira a sua build.
'use strict';
const { atributosDe, semCodigo } = (() => {
  const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const semCodigo = (s) => String(s).replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (t, d, h, n) => (n ? ENTIDADES[n] ?? t : String.fromCodePoint(Math.min(0x10ffff, d ? +d : parseInt(h, 16)))));
  const atributosDe = (s) => Object.fromEntries([...String(s).matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1], semCodigo(m[2])]));
  return { atributosDe, semCodigo };
})();
const linha = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const listaDeIds = (l) => [...new Set((l || []).map((v) => parseInt(String(v).replace(/^node-/, ''), 10)).filter((v) => v > 0))].slice(0, 1000);
const LUGARES = ['Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Weapon 2 Swap', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Ring 3', 'Belt', 'Flask 1', 'Flask 2', 'Charm 1', 'Charm 2', 'Charm 3'];

// ---------- Path of Building ----------
function blocos(xml, nome) { // <Nome a="b">...</Nome> ou <Nome a="b"/>
  return [...xml.matchAll(new RegExp(`<${nome}\\b((?:[^>"]|"[^"]*")*?)(?:/>|>([\\s\\S]*?)</${nome}>)`, 'g'))].map((m) => ({ ...atributosDe(m[1]), dentro: m[2] || '' }));
}
// "{range:0.5}(10-20)% increased X" -> "15% increased X"
function comValor(l) {
  const sorte = /\{range:([\d.]+)\}/.exec(l), t = l.replace(/^(\{[^}]*\})+/, '');
  return sorte ? t.replace(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g, (_, a, b) => { const v = +a + (b - a) * sorte[1]; return String(/\./.test(a + b) ? +v.toFixed(2) : Math.round(v)); }) : t;
}
function lerItem(texto) {
  const linhas = semCodigo(texto.replace(/<ModRange[^>]*>/g, '')).split('\n').map((l) => l.trim()).filter(Boolean);
  const raridade = /^Rarity: (\w+)/.exec(linhas[0] || '')?.[1].toUpperCase();
  if (!raridade) return null;
  const unico = raridade === 'UNIQUE' || raridade === 'RELIC', dois = unico || raridade === 'RARE', corte = linhas.findIndex((l) => /^Implicits: \d+/.test(l));
  const mods = corte < 0 ? [] : linhas.slice(corte + 1 + +linhas[corte].slice(11)).map(comValor).filter((l) => l && !/^(Corrupted|Twice Corrupted|Mirrored|Sanctified|Split|Unidentified)$/.test(l));
  return { nome: linha(linhas[1], 80), base: linha(dois ? linhas[2] : linhas[1], 80), unico, mods: mods.slice(0, 20).map((l) => linha(l)) };
}
const semCor = (t) => linha(String(t || '').replace(/\^(?:x[\da-f]{6}|\d)/gi, ''), 60);
const chaveDoTitulo = (t) => semCor(t).replace(/\{[^}]*\}/g, '').trim().toLowerCase();
const marcasDoTitulo = (t) => (/\{([^}]*)\}/.exec(t || '')?.[1] || '').split(',').map((x) => x.trim()).filter(Boolean);
// O Path of Building guarda árvores, itens e habilidades em listas separadas, e liga umas às outras pelo título ou por uma marca {1}
function par(de, i, lista, ativo) {
  const t = chaveDoTitulo(de[i].title), marcas = marcasDoTitulo(de[i].title);
  return (t && lista.find((x) => chaveDoTitulo(x.title) === t)) || (marcas.length && lista.find((x) => marcasDoTitulo(x.title).some((m) => marcas.includes(m)))) || (lista.length === de.length && lista[i]) || lista.find((x) => x.id === ativo) || lista[0] || null;
}
function doPob(xml) {
  const build = blocos(xml, 'Build')[0] || {}, arvore = atributosDe(/<Tree\b([^>]*)>/.exec(xml)?.[1] || ''), dasGemas = atributosDe(/<Skills\b([^>]*)>/.exec(xml)?.[1] || ''), dosItens = atributosDe(/<Items\b([^>]*)>/.exec(xml)?.[1] || '');
  const specs = blocos(xml, 'Spec').map((x, i) => ({ ...x, id: String(i + 1) })), gemas = blocos(xml, 'SkillSet'), conjuntos = blocos(xml, 'ItemSet');
  if (!gemas.length) gemas.push({ id: '1', dentro: /<Skills\b[^>]*>([\s\S]*?)<\/Skills>/.exec(xml)?.[1] || '' });
  const itens = new Map(blocos(xml, 'Item').map((x) => [x.id, lerItem(x.dentro)]));
  const montar = (titulo, spec, dasG, dosI) => {
    const lugares = {};
    for (const s of blocos(dosI?.dentro || '', 'Slot')) if (LUGARES.includes(s.name) && itens.get(s.itemId)) lugares[s.name] = itens.get(s.itemId);
    const armas = [1, 2].map((n) => listaDeIds(blocos(spec?.dentro || '', `WeaponSet${n}`)[0]?.nodes?.split(','))), daArma = new Set(armas.flat());
    return {
      titulo, nos: listaDeIds(spec?.nodes?.split(',')).filter((id) => !daArma.has(id)), armas, prioridade: [], itens: lugares,
      gemas: blocos(dasG?.dentro || '', 'Skill').filter((s) => s.enabled !== 'false').map((s) => {
        const g = blocos(s.dentro, 'Gem').filter((x) => x.enabled !== 'false' && x.nameSpec && !/PlayerDefault|MeleeUnarmed/.test(x.gemId || '')).map((x) => ({ nome: linha(x.nameSpec, 80), suporte: /SupportGem/.test(x.gemId || '') || /^Support/.test(x.skillId || '') }));
        const principal = g.find((x) => !x.suporte);
        return principal && { nome: principal.nome, suportes: g.filter((x) => x !== principal).map((x) => x.nome) };
      }).filter(Boolean),
    };
  };
  const ativo = { spec: specs.find((x) => x.id === arvore.activeSpec) || specs[0], gemas: gemas.find((x) => x.id === dasGemas.activeSkillSet) || gemas[0], itens: conjuntos.find((x) => x.id === dosItens.activeItemSet) || conjuntos[0] };
  const base = [specs, gemas, conjuntos].reduce((a, b) => (b.length > a.length ? b : a));
  const etapas = base.map((x, i) => montar(semCor(x.title).replace(/\{[^}]*\}/g, '').trim(), base === specs ? x : par(base, i, specs, arvore.activeSpec), base === gemas ? x : par(base, i, gemas, dasGemas.activeSkillSet), base === conjuntos ? x : par(base, i, conjuntos, dosItens.activeItemSet)));
  return { classe: build.className || '', ascendencia: build.ascendClassName && build.ascendClassName !== 'None' ? build.ascendClassName : '', nivel: +build.level || 0, etapas: etapas.slice(0, 30), atual: montar('', ativo.spec, ativo.gemas, ativo.itens) };
}

// ---------- páginas de guia ----------
// Roda dentro da página que a própria janela do overlay abriu: devolve os dados que o site já entregou ao navegador, ou null se ela ainda não terminou.
const NA_PAGINA = {
  mobalytics: `(() => {
    const q = window.__PRELOADED_STATE__?.poe2State?.apollo?.graphqlV2?.queries || [];
    for (const x of q) for (const d of [].concat(x?.state?.data || [])) {
      const doc = d?.game?.documents?.userGeneratedDocumentBySlug?.data; if (!doc?.data?.buildVariants) continue;
      const titulos = {}; for (const c of doc.content || []) for (const v of c?.data?.childrenVariants || []) titulos[v.id] = v.title;
      const tags = [].concat(doc.tags?.data || doc.tags || []).map((t) => [t?.groupSlug, t?.name]);
      return JSON.stringify({ nome: doc.data.name, tags, titulos, variantes: (doc.data.buildVariants.values || []).map((v) => ({ id: v.id, arvore: v.passiveTree, gemas: v.skillGems, itens: v.equipment })) });
    }
    return null;
  })()`,
  ninja: "[...document.querySelectorAll('input')].map((i) => i.value).find((v) => v.length > 1000 && /^eN[\\w+/=-]+$/.test(v)) || null",
};
// O que a página pode baixar. No Mobalytics os dados já vêm no próprio documento; o poe.ninja precisa dos programas dele. O resto (imagens, vídeo, anúncios) não entra.
const SITE = { mobalytics: 'mobalytics.gg', ninja: 'poe.ninja' };
function podeCarregar(tipo, { resourceType, url }, verificando) {
  let casa; try { casa = new URL(url).hostname; } catch { return false; }
  const doSite = casa === SITE[tipo] || casa.endsWith(`.${SITE[tipo]}`);
  if (verificando && (doSite || casa === 'challenges.cloudflare.com')) return true; // a verificação do site tem de funcionar inteira
  return doSite && (resourceType === 'mainFrame' || (tipo === 'ninja' && ['script', 'xhr', 'stylesheet'].includes(resourceType)));
}
function tipoDoLink(texto) {
  let u; try { u = new URL(String(texto).trim().replace(/^http:/i, 'https:')); } catch { return null; }
  const casa = u.hostname.replace(/^www\./, '');
  if (u.protocol !== 'https:') return null;
  if (casa === 'mobalytics.gg') return /^\/poe-2\/.*\bbuilds\/[\w-]+/.test(u.pathname) ? { tipo: 'mobalytics', url: `https://mobalytics.gg${u.pathname}` } : { erro: 'Open one build guide on Mobalytics and copy its link.' };
  if (casa === 'poe.ninja' && !/\/pob\//.test(u.pathname)) return /^\/poe2\/.*\bcharacter\/[^/]+\/[^/]+/.test(u.pathname) ? { tipo: 'ninja', url: `https://poe.ninja${u.pathname}${u.search}` } : { erro: 'Open one character on poe.ninja and copy its link.' };
  return null;
}
const MENORES = new Set(['of', 'the', 'to', 'and', 'on', 'in', 'a', 'for']);
const nomeDoSlug = (s) => linha(s, 80).split('-').filter(Boolean).map((p, i) => (/^(i{1,3}|iv|v)$/.test(p) ? p.toUpperCase() : i && MENORES.has(p) ? p : p[0].toUpperCase() + p.slice(1))).join(' ');
const semMarcacao = (t) => String(t || '').replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, '$1');
const DO_SITE = { helmet: 'Helmet', body: 'Body Armour', gloves: 'Gloves', boots: 'Boots', amulet: 'Amulet', belt: 'Belt', leftRing: 'Ring 1', rightRing: 'Ring 2', flask1: 'Flask 1', flask2: 'Flask 2', charm1: 'Charm 1', charm2: 'Charm 2', charm3: 'Charm 3' };
function doMobalytics(p, link) {
  const tag = (g) => linha((p.tags || []).find(([k]) => k === g)?.[1], 40);
  const item = (x) => { const c = x?.commonItem; return c?.name && { nome: linha(c.name, 80), base: c.isUnique ? '' : linha(c.name, 80), unico: !!c.isUnique, mods: (c.explicitDescriptions || []).flatMap((d) => semMarcacao(d?.description).split('\n')).map((l) => linha(l)).filter(Boolean).slice(0, 20) }; };
  const etapas = (p.variantes || []).slice(0, 30).map((v, i) => {
    const a = v.arvore || {}, e = v.itens || {}, nomes = new Map((v.gemas?.priorityGems || []).map((g) => [g?.gemSlug, g?.name]));
    const lugares = Object.fromEntries([...Object.entries(DO_SITE).map(([k, l]) => [l, item(e[k])]), ['Weapon 1', item(e.mainHand?.set1)], ['Weapon 2', item(e.offHand?.set1)], ['Weapon 1 Swap', item(e.mainHand?.set2)], ['Weapon 2 Swap', item(e.offHand?.set2)]].filter(([, x]) => x));
    return {
      id: /^[\w-]{8,60}$/.test(v.id) ? v.id : '', titulo: linha(p.titulos?.[v.id], 60) || `${i + 1}`, itens: lugares,
      nos: listaDeIds([...(a.mainTree?.selectedSlugs || []), ...(a.ascendancyTree?.selectedSlugs || [])]), armas: [listaDeIds(a.set1Tree?.selectedSlugs), listaDeIds(a.set2Tree?.selectedSlugs)],
      prioridade: listaDeIds([...(a.mainTree?.priorityList || []), ...(a.ascendancyTree?.priorityList || [])].map((x) => x?.slug)),
      gemas: (v.gemas?.gems || []).filter((g) => g?.activeSkill).slice(0, 40).map((g) => ({ nome: linha(g.activeSkill.name || nomeDoSlug(g.activeSkill.gemSlug), 80), suportes: (g.subSkills || []).filter((s) => s?.gemSlug).slice(0, 10).map((s) => linha(s.name || nomes.get(s.gemSlug) || nomeDoSlug(s.gemSlug), 80)) })),
    };
  }).filter((x) => x.nos.length || x.gemas.length || Object.keys(x.itens).length);
  if (!etapas.length) throw new Error('This guide has no build in it that I can read. Copy its Path of Building code instead.');
  return { nome: linha(p.nome, 120) || 'Guide', link, classe: tag('class'), ascendencia: tag('ascendancy'), etapas };
}

// ---------- a etapa certa para agora ----------
const VELHA = /archiv|outdated|do not use|obsolete/i;
function niveisDoTitulo(t) { // "Lv 1-30", "Level 45", "65+"; "Acts 3-6" não é nível
  const m = /\b(?:lvl?|level|n[ií]vel)\.?\s*(\d{1,3})(?:\s*(?:-|–|to|a|até)\s*(\d{1,3}))?/i.exec(t) || /^(?!.*\bact)[^\d]*\b(\d{1,2})\s*[-–]\s*(\d{2,3})\b/i.exec(t);
  return m ? { de: +m[1], ate: m[2] ? +m[2] : null } : null;
}
// pontos: quantos você tem na árvore. contar(etapa): quantos a etapa pede. A primeira etapa que ainda pede mais do que você tem é a sua.
function sugerir(etapas, { pontos = 0, nivel = 0, contar }) {
  const boas = etapas.map((e, i) => ({ i, n: contar(e), nivel: niveisDoTitulo(e.titulo) })).filter((x) => !VELHA.test(etapas[x.i].titulo));
  if (!boas.length) return 0;
  const comNivel = boas.filter((x) => x.nivel);
  if (nivel && comNivel.length === boas.length && boas.length > 1) return (comNivel.filter((x) => x.nivel.ate == null || nivel <= x.nivel.ate).find((x, k, l) => x.nivel.ate != null || !l[k + 1] || nivel < l[k + 1].nivel.de) || comNivel.at(-1)).i;
  return (boas.find((x) => x.n > pontos) || boas.at(-1)).i;
}

// ---------- o que falta ----------
// nos: Map id -> { id, nome, tipo, x, y, l: ligações, asc, inicio, textos } de todos os pontos do guia. meus: ids que você já tem.
function passosDaArvore(ids, meus, nos, prioridade = []) {
  const falta = new Set(ids.filter((id) => nos.has(id) && !meus.has(id))), tenho = new Set(ids.filter((id) => meus.has(id))), passos = [];
  for (const id of meus) tenho.add(id);
  const ordem = new Map(prioridade.map((id, i) => [id, i])), grande = (n) => n.tipo !== 'Normal';
  const descrever = (alvo, caminho, extra) => ({ id: alvo.id, nome: alvo.nome, tipo: alvo.tipo, notavel: grande(alvo), textos: alvo.textos || [], pontos: caminho.length, caminho: caminho.map(({ id, x, y }) => ({ id, x, y })), ...extra });
  const encostado = (n) => n.inicio || (n.l || []).some((v) => tenho.has(v));
  while (falta.size) {
    const de = new Map(), fila = [...falta].filter((id) => encostado(nos.get(id)));
    if (!fila.length) break;
    for (const id of fila) de.set(id, null);
    for (let i = 0; i < fila.length; i++) for (const v of nos.get(fila[i]).l || []) if (falta.has(v) && !de.has(v)) { de.set(v, fila[i]); fila.push(v); }
    const caminhoAte = (id) => { const c = []; for (let x = id; x != null; x = de.get(x)) c.unshift(nos.get(x)); return c; };
    const alvos = fila.filter((id) => grande(nos.get(id))), naOrdem = alvos.filter((id) => ordem.has(id)).sort((a, b) => ordem.get(a) - ordem.get(b));
    const alvo = naOrdem[0] ?? alvos[0] ?? fila.at(-1); // a fila está na ordem da distância; sem ponto grande, vai até o fim do caminho
    const caminho = caminhoAte(alvo);
    const antes = (caminho[0].l || []).filter((v) => tenho.has(v)).map((v) => nos.get(v)).find((n) => n && !n.inicial && n.x != null);
    const passo = descrever(nos.get(alvo), caminho); if (antes) passo.caminho.unshift({ x: antes.x, y: antes.y }); // o desenho sai do ponto que você já tem
    passos.push(passo);
    for (const n of caminho) { falta.delete(n.id); tenho.add(n.id); }
  }
  // o que não encosta em nada que você tem: chega por uma joia ou por outro caminho
  for (const id of falta) if (grande(nos.get(id))) passos.push(descrever(nos.get(id), [nos.get(id)], { solto: true }));
  return passos;
}
const romano = { i: 1, ii: 2, iii: 3, iv: 4, v: 5 };
function chaveDaGema(nome) { const p = String(nome).toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean), grau = p.length > 1 && romano[p.at(-1)]; return { nome: (grau ? p.slice(0, -1) : p).join(''), grau: grau || 1 }; }
function compararGemas(doGuia, minhas) {
  const livres = [...minhas], tem = (lista, nome) => { const g = chaveDaGema(nome); return lista.map(chaveDaGema).filter((x) => x.nome === g.nome).sort((a, b) => b.grau - a.grau)[0]; };
  return doGuia.map((g) => {
    const faltam = (m) => g.suportes.filter((s) => { const x = tem(m.suportes, s); return !x || x.grau < chaveDaGema(s).grau; });
    const iguais = livres.filter((m) => chaveDaGema(m.nome).nome === chaveDaGema(g.nome).nome).sort((a, b) => faltam(a).length - faltam(b).length), minha = iguais[0];
    if (minha) livres.splice(livres.indexOf(minha), 1);
    const falta = minha ? faltam(minha) : g.suportes;
    return { nome: g.nome, tem: !!minha, suportes: g.suportes.map((s) => ({ nome: s, falta: falta.includes(s), melhorar: !!minha && falta.includes(s) && !!tem(minha.suportes, s) })), sobram: minha ? minha.suportes.filter((s) => !tem(g.suportes, s)) : [] };
  });
}
const chaveDoMod = (t) => t.toLowerCase().replace(/\(?\d+(?:\.\d+)?(?:[-–]\d+(?:\.\d+)?\))?/g, '#').replace(/[+]/g, '').replace(/\s+/g, ' ').trim();
const valorDoMod = (t) => { const v = [...t.matchAll(/\d+(?:\.\d+)?/g)].map((m) => +m[0]); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const mesmoNome = (a, b) => String(a).toLowerCase().replace(/^the /, '') === String(b).toLowerCase().replace(/^the /, '');
function compararItens(doGuia, meus) {
  const irmaos = (l) => LUGARES.filter((x) => x.replace(/ \d.*$/, '') === l.replace(/ \d.*$/, '')), usados = new Set(), r = new Map();
  const pequeno = (l) => /^(Flask|Charm)/.test(l), nomeDe = (m) => (m ? (m.nome === m.base ? m.nome : `${m.nome}, ${m.base}`) : null);
  // item raro: o que importa são os mods. Vale o tipo do mod, com pelo menos 70% do número do guia
  const conferir = (g, meu) => g.mods.map((texto) => { const m = !meu || meu.unico ? null : meu.mods.find((x) => chaveDoMod(x) === chaveDoMod(texto)), v = valorDoMod(texto); return { texto, meu: m || null, ok: !!m && (v == null || valorDoMod(m) >= v * 0.7) }; });
  const quantos = (l) => l.filter((x) => x.ok).length, lugares = LUGARES.filter((l) => doGuia[l]);
  // primeiro os que têm de ser aquele item; depois cada raro fica com o anel (ou a arma) que sobrou e mais se parece
  for (const lugar of [...lugares].sort((a, b) => !!(doGuia[b].unico || pequeno(b)) - !!(doGuia[a].unico || pequeno(a)))) {
    const g = doGuia[lugar], livres = [lugar, ...irmaos(lugar).filter((l) => l !== lugar)].filter((l) => meus[l] && !usados.has(l)), exato = g.unico || pequeno(lugar);
    const la = exato ? livres.find((l) => (g.unico ? meus[l].unico && mesmoNome(meus[l].nome, g.nome) : !meus[l].unico && meus[l].base.includes(g.base))) : livres.sort((a, b) => quantos(conferir(g, meus[b])) - quantos(conferir(g, meus[a])))[0];
    if (la) usados.add(la);
    const meu = meus[la || (exato ? lugar : '')], x = { lugar, nome: g.nome, base: g.base, unico: g.unico, mods: g.mods, meu: nomeDe(meu) };
    if (exato) { r.set(lugar, { ...x, tem: !!la, pequeno: !g.unico }); continue; }
    const linhas = conferir(g, meu);
    r.set(lugar, { ...x, linhas, tem: linhas.length ? quantos(linhas) >= Math.max(1, linhas.length - 1) : !!meu && !!g.base && !meu.unico && meu.base.includes(g.base) });
  }
  return lugares.map((l) => r.get(l));
}
// minha: a sua build no formato de uma etapa, ou null se o guia é de outra classe. pegos: Map id -> 0 (árvore), 1 ou 2 (conjunto de armas)
function comparar(etapa, minha, { nos, pegos = new Map() }) {
  const r = { gemas: compararGemas(etapa.gemas, minha?.gemas || []), itens: compararItens(etapa.itens, minha?.itens || {}) };
  if (!nos) return r;
  const daArvore = (id) => nos.has(id) && !nos.get(id).inicial, principal = etapa.nos.filter((id) => daArvore(id) && !nos.get(id).asc), asc = etapa.nos.filter((id) => daArvore(id) && nos.get(id).asc);
  const meus = new Set([...pegos].filter(([, m]) => m === 0).map(([id]) => id)), quer = new Set([...principal, ...etapa.armas.flat()]);
  const conta = (ids, tenho) => ({ total: ids.length, tem: ids.filter((id) => tenho.has(id)).length });
  r.arvore = { ...conta(principal, meus), passos: passosDaArvore(principal, meus, nos, etapa.prioridade), sobram: [...meus].filter((id) => daArvore(id) && !nos.get(id).asc && !quer.has(id)).map((id) => nos.get(id)).map(({ nome, tipo }) => ({ nome, notavel: tipo !== 'Normal' })) };
  r.ascendencia = { ...conta(asc, meus), passos: passosDaArvore(asc, meus, nos, etapa.prioridade) };
  r.armas = etapa.armas.map((ids, i) => { const l = ids.filter(daArvore), tenho = new Set([...pegos].filter(([, m]) => m === 0 || m === i + 1).map(([id]) => id)); return { ...conta(l, tenho), passos: passosDaArvore(l, new Set([...tenho, ...principal]), nos) }; });
  return r;
}
module.exports = { doPob, doMobalytics, tipoDoLink, podeCarregar, NA_PAGINA, sugerir, niveisDoTitulo, comparar, passosDaArvore, chaveDaGema };
