// My PoE2 Overlay: janelas, teclas e a ligação entre as peças da pasta nucleo/.
//   Ctrl+C num item       -> preço (nucleo/mercado.js) e ganho na build (nucleo/calculo.js, Path of Building)
//   tecla "tela"          -> uma foto, e dela os preços do inventário, do Ritual ou da Expedição (nucleo/grade.js, lista.js)
//   tecla "missoes"       -> uma foto, e dela o painel de missões (nucleo/campanha.js)
// Regra da GGG para programas de terceiros: uma leitura da tela ou da área de transferência por tecla apertada. Por isso
// nada aqui fotografa por tempo nem tenta de novo sozinho, fora a marca na árvore, que só olha a tela enquanto você a deixa ligada. Também não há tecla nem clique enviados ao jogo.
'use strict';
const { app, BrowserWindow, Tray, Menu, globalShortcut, ipcMain, screen, nativeImage, clipboard, dialog, shell, net } = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const configMod = require('./nucleo/config.js');
const itemMod = require('./nucleo/item.js');
const mercadoMod = require('./nucleo/mercado.js');
const melhoriasMod = require('./nucleo/melhorias.js');
const { objetivosDe } = require('./nucleo/rapida.js');
const totais = require('./nucleo/totais.js');
const { importar, buscarXml, nomeDaBuild } = require('./nucleo/importar.js');
const guiaMod = require('./nucleo/guia.js');
const calculoMod = require('./nucleo/calculo.js');
const saudeMod = require('./nucleo/saude.js');
const campanhaMod = require('./nucleo/campanha.js');
const { marcaDaBuild } = require('./nucleo/personagens.js');
const trocasMod = require('./nucleo/trocas.js');
const grade = require('./nucleo/grade.js');
const { lerPassivas, lerPontos, acharArvore, lerEstados, conferir, lerLivres, coberto } = require('./nucleo/passivas.js');
const marcaMod = require('./nucleo/marca.js');
const { lerLista } = require('./nucleo/lista.js');
const { Windows } = require('./nucleo/windows.js');
const portugues = require('./nucleo/portugues.js');
const atualizarMod = require('./nucleo/atualizar.js');
const versaoMod = require('./nucleo/versao.js');
const { funcionou, desistir } = require('./nucleo/voltar.js');
const { T, usarIdioma } = require('./telas/idiomas.js');

app.setName('My PoE2 Overlay');
app.setPath('userData', process.env.OVERLAY_DADOS || path.join(app.getPath('appData'), 'my-poe2-overlay'));
const DADOS = app.getPath('userData'), CACHE = path.join(DADOS, 'cache'), IMPORTADAS = path.join(DADOS, 'builds');
const ICONE = path.join(__dirname, 'icone', 'icone.png');
const NOME = 'Qual é o jogo mais doido e porque é POE2?'; // o nome do app; a pasta de dados e o .exe continuam com o antigo
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const config = configMod.abrir(DADOS), cfg = () => config.dados;
function log(m) { // guarda só a sessão atual, para achar defeitos
  try { fs.mkdirSync(DADOS, { recursive: true }); fs.appendFileSync(path.join(DADOS, 'overlay.log'), `${new Date().toISOString()} ${m}\n`); } catch {}
}

const idioma = () => cfg().idioma || (/^pt/i.test(app.getLocale()) ? 'pt' : 'en');
let painel, etiquetas, ajustes = null, tray, atualizador, novidade, mercado, calculo, melhorias, campanha, registro = null, exeDoJogo = null;
let naFrente = false, visivel = true, movendo = false, temLeitor = true;
const win = new Windows(path.join(__dirname, 'nucleo', 'ajudante.ps1'));
const mandar = (canal, dados) => { if (painel && !painel.isDestroyed()) painel.webContents.send(canal, dados); };
const aviso = (texto) => mandar('aviso', texto);

// ---------- item copiado ----------
let vez = 0, copiado = null, ultimo = { texto: '', em: 0 };
async function itemCopiado() {
  await dormir(120); // o jogo grava a cópia em duas partes
  const texto = await clipboard.readText(); // nas versões novas do Electron a resposta é uma promessa
  const repetido = texto === ultimo.texto && Date.now() - ultimo.em < 1000; // tecla segurada: o mesmo aperto
  ultimo = { texto, em: Date.now() };
  if (!texto || repetido) return;
  const pt = portugues.traduzir(texto), item = itemMod.ler(pt ? pt.texto : texto); // jogo em português: daqui para baixo tudo em inglês
  if (pt && !cfg().jogoPt) config.mudar({ jogoPt: true });
  if (!item) { if (itemMod.ehItemEmOutroIdioma(texto)) aviso('Set the game language to English or Portuguese (Options > Language).'); return; }
  const minha = ++vez, atual = () => minha === vez;
  copiado = { vez: minha, texto: item.texto, unico: item.raridade === 'Unique', nome: item.nome === item.base ? item.nome : `${item.nome}, ${item.base}` };
  mandar('item', { vez: minha, nome: pt?.nome || item.nome, base: pt?.base || item.base, semTraducao: pt?.semTraducao || [], raridade: item.raridade, pilha: item.pilha, equipamento: item.equipamento, mods: item.mods.map((m) => m.texto), mapa: item.mapa, doMapa: /^map\./.test(item.categoria || ''), nivel: +(/(?:Requires:.*?Level|^Level:|Requires Level) (\d+)/m.exec(item.texto)?.[1] || 0) });

  const conta = item.equipamento && item.identificado && cfg().pob.ligado
    ? calculo.comparar(item.texto).then((r) => ({ ...r, lugares: r.lugares.map((l) => (l.erro ? l : { ...l, destaque: calculoMod.destaque(l) })) }), (e) => ({ erro: e.message }))
    : Promise.resolve(null);
  conta.then((r) => { if (r && atual()) mandar('conta', { vez: minha, ...r }); });
  try {
    // o DPS e a defesa para a busca vêm do Path of Building; se ele ainda estiver abrindo, vale o que está escrito no item
    const ficha = (await Promise.race([conta, dormir(2500)]))?.ficha;
    const r = await mercado.precificar(item, { ficha: ficha && Object.fromEntries(['pdps', 'edps', 'ar', 'ev', 'es'].filter((k) => ficha[k] > 0).map((k) => [k, ficha[k]])), aviso: (s) => atual() && mandar('preco', { vez: minha, esperando: s }) });
    if (atual()) mandar('preco', { vez: minha, ...emExaltados(r) });
  } catch (e) { log(`preco: ${e.message}`); if (atual()) mandar('preco', { vez: minha, erro: e.message }); }
}

// ---------- foto da tela ----------
let lendo = false;
async function comFoto(fn) {
  if (lendo) return;
  if (!naFrente) { aviso('Click on the game first.'); return; }
  lendo = true;
  const arquivo = path.join(os.tmpdir(), `my-poe2-overlay-${process.pid}.raw`);
  esconderEtiquetas();
  const estava = painel.isVisible();
  painel.setOpacity(0); // o painel não pode sair na foto
  try {
    await dormir(90);
    const f = await win.pedir('foto', { arquivo });
    painel.setOpacity(1); painel.webContents.invalidate();
    await fn({ ...f, px: await fs.promises.readFile(arquivo) });
  } catch (e) { log(`foto: ${e.message}`); aviso(e.message); }
  finally {
    if (estava) painel.setOpacity(1);
    lendo = false;
    win.pedir('soltar').catch(() => {});
    fs.promises.unlink(arquivo).catch(() => {});
  }
}

let iconesProntos = null;
function carregarIcones() { // uma vez por sessão; os desenhos ficam guardados no disco
  iconesProntos ||= (async () => {
    const lista = await mercado.icones(), pasta = path.join(CACHE, 'icones'), porArquivo = new Map(), prontos = [];
    fs.mkdirSync(pasta, { recursive: true });
    for (const c of lista.result) for (const e of c.entries) {
      const nome = String(e.image || '').split('/').pop();
      if (!e.text || !/^\/[\w\-./%]+$/.test(e.image || '') || !/^[\w-]+\.png$/i.test(nome)) continue;
      if (!porArquivo.has(nome)) porArquivo.set(nome, { url: `https://web.poecdn.com${e.image}`, nomes: [], categoria: c.id });
      porArquivo.get(nome).nomes.push(e.text);
    }
    const fila = [...porArquivo];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let x = fila.pop(); x; x = fila.pop()) {
        const [nome, ic] = x, arq = path.join(pasta, nome);
        try {
          let b;
          try { b = await fs.promises.readFile(arq); } catch {
            const r = await net.fetch(ic.url);
            if (!r.ok) throw new Error(`${r.status}`);
            b = Buffer.from(await r.arrayBuffer());
            await fs.promises.writeFile(arq, b);
          }
          const img = nativeImage.createFromBuffer(b), { width: w, height: h } = img.getSize();
          if (!w || Math.abs(w - h) > 2) continue; // só o que ocupa uma casa
          const a = grade.assinatura(grade.miniatura({ w, h, px: img.toBitmap() }, 0, 0, w));
          if (a) prontos.push({ nomes: ic.nomes, categoria: ic.categoria, ...a });
        } catch (e) { log(`icone ${nome}: ${e.message}`); }
      }
    }));
    if (!prontos.length) throw new Error('could not download the item icons');
    return prontos;
  })();
  iconesProntos.catch(() => { iconesProntos = null; });
  return iconesProntos;
}

async function lerQuantidades(foto, casas) {
  const com = casas.filter((c) => c.numero && !c.qtd); // os que o leitor daqui (digitos.js) não entendeu
  if (!com.length || !temLeitor) return;
  const folha = grade.folhaDeNumeros(foto, com), arquivo = path.join(os.tmpdir(), `my-poe2-overlay-n-${process.pid}.raw`);
  await fs.promises.writeFile(arquivo, folha.px);
  try {
    // número lido errado é preço errado: só vale o que sai igual em dois tamanhos
    const lidos = [];
    for (const escala of [2, 3, 4]) {
      const r = await win.pedir('lerArquivo', { arquivo, w: folha.w, h: folha.h, escala });
      lidos.push(grade.numerosDaFolha(r.linhas, folha.alto, com.length));
      com.forEach((c, i) => { const n = lidos.map((l) => l[i]).filter(Boolean); c.qtd ??= n.find((v, k) => n.indexOf(v) !== k); });
      if (com.every((c) => c.qtd)) break;
    }
  } catch (e) { log(`numeros: ${e.message}`); } finally { fs.promises.unlink(arquivo).catch(() => {}); }
}

async function precosDaTela(foto) {
  const achados = [];
  const por = async (nomes, qtd, caixa, extra) => {
    // desenho igual para mais de um item (Greater, Perfect...): mostra o mais barato, com "?"
    const es = (await Promise.all(nomes.map((n) => mercado.precoDoNome(n)))).filter(Boolean).sort((a, b) => a.div - b.div);
    if (es[0]) achados.push({ nome: es[0].nome, qtd: qtd || 1, div: es[0].div * (qtd || 1), preco: mercado.texto(es[0].div * (qtd || 1)), duvida: es.length > 1, ...caixa, ...extra });
  };
  const abertas = grade.grades(foto.w, foto.h).filter((g) => grade.aberta(foto, g));
  if (abertas.length) {
    aviso('Reading the items…');
    const icones = await carregarIcones();
    for (const g of abertas) {
      const casas = await grade.reconhecer(foto, g, icones, () => new Promise(setImmediate));
      await lerQuantidades(foto, casas);
      for (const c of casas) await por(c.nomes, c.qtd, { x: c.x, y: c.y, w: c.s, h: c.s }, { casa: true, cada: c.numero && !c.qtd });
    }
  }
  if (!abertas.some((g) => g.nome === 'ritual')) {
    const r = await win.pedir('ler', { x: 0, y: 0, w: foto.w, h: foto.h, escala: 2 }).catch((e) => { if (!abertas.length) throw e; return { linhas: [] }; });
    const itens = lerLista(r.linhas, [...(cfg().jogoPt ? portugues.nomesPt() : []), ...await mercado.nomesConhecidos()]);
    // é a lista da Expedição só quando há linhas com quantidade; fora dela, um nome solto na tela não vira preço
    if (itens.some((i) => i.temQtd)) for (const i of itens) await por([i.nome], i.qtd, { x: i.x, y: i.y, w: i.w, h: i.h }, { cada: !i.temQtd });
  }
  achados.sort((a, b) => b.div - a.div);
  if (achados[0]) achados[0].melhor = true;
  mandar('tela', { itens: achados.map(({ nome, qtd, preco, duvida, cada }) => ({ nome, qtd, preco, duvida, cada })), inventario: abertas.length > 0, total: mercado.texto(achados.reduce((s, a) => s + a.div, 0)) });
  if (!achados.length) aviso(abertas.length ? 'No item with a known price here.' : 'Open your inventory, the Ritual window or the Expedition list first.');
  else mostrarEtiquetas(foto, achados);
}

const ARRASTE = { up: 'Drag it up and click again.', down: 'Drag it down and click again.', left: 'Drag it to the left and click again.', right: 'Drag it to the right and click again.', 'up left': 'Drag it up and to the left, and click again.', 'up right': 'Drag it up and to the right, and click again.', 'down left': 'Drag it down and to the left, and click again.', 'down right': 'Drag it down and to the right, and click again.', closer: 'Zoom in a little and click again.' };
async function tituloDaArvore(foto) { // o título da tela de passivas fica no alto, no meio
  const titulo = await win.pedir('ler', { x: Math.round(foto.w * 0.38), y: 0, w: Math.round(foto.w * 0.24), h: Math.round(foto.h * 0.06), escala: 3 }).catch(() => ({ linhas: [] }));
  return titulo.linhas.some((l) => /passiv|skills|habilidades/i.test(l.t));
}
let daArvore = null;
const dadosDaArvore = async () => (daArvore ||= JSON.parse(await fs.promises.readFile(path.join(__dirname, 'dados', 'arvore.json'), 'utf8')));
async function lerBonusDaArvore(foto) {
  aviso('Reading the passive tree…');
  const lida = await lerPassivas(foto, await dadosDaArvore(), () => new Promise(setImmediate));
  if (!lida) return false;
  const canto = await win.pedir('ler', { x: Math.round(foto.w * 0.84), y: 0, w: Math.floor(foto.w * 0.16), h: Math.round(foto.h * 0.13), escala: 3 }).catch(() => ({ linhas: [] }));
  const r = campanha.passivas(lida.icones, lerPontos(canto.linhas)), arrastar = lida.arrastar && ARRASTE[lida.arrastar.join(' ')];
  mandar('passivas', { ...r, arrastar, livres: lerLivres(canto.linhas).livres }); mandar('campanha', campanha.ver());
  aviso(arrastar || `Passive tree read: ${r.feitas} permanent bonuses found.`);
  return true;
}
// ---------- onde pôr os pontos ----------
let naTela = null; // o que a última foto da árvore mostrou: { build, em, livres, armas, outra, por, tirar, guia }
let zoomDaArvore = 0;
const qualBuild = () => { const e = calculo.estado(); return `${e.nome} ${e.em}`; };
const telaDaBuild = () => (naTela?.build === qualBuild() ? naTela : null); // build salva de novo: a leitura antiga não vale mais
const diferencas = () => { const t = telaDaBuild(); return { por: t?.por || [], tirar: t?.tirar || [] }; };
async function encaixarArvore(foto) {
  const e = await acharArvore(foto, await dadosDaArvore(), () => new Promise(setImmediate), { zoom: zoomDaArvore });
  if (e) { zoomDaArvore = e.s; return e; }
  aviso(await tituloDaArvore(foto) ? 'The tree is open, but I could not recognise it. Zoom in or out a little and click again.' : 'Open the passive tree (P) first, then click again.');
  return null;
}
async function lerPontosDaArvore(foto) {
  aviso('Reading the passive tree…');
  const e = await encaixarArvore(foto); if (!e) return;
  const { nos } = await calculo.nosDaArvore(), lido = conferir(lerEstados(foto, e, nos), nos);
  if (!lido.vistos && !lido.outra) { aviso('I could not see your points. Zoom in a little, keep the tree in the middle and click again.'); return; }
  const canto = await win.pedir('ler', { x: Math.round(foto.w * 0.84), y: 0, w: Math.floor(foto.w * 0.16), h: Math.round(foto.h * 0.13), escala: 3 }).catch(() => ({ linhas: [] }));
  naTela = { build: qualBuild(), em: Date.now(), ...lerLivres(canto.linhas), ...lido };
  const numero = marcaMod.pedacos(foto.w, foto.h).pontos;
  if (naTela.livres == null && marcaMod.ehZero(marcaMod.recortar(foto, numero), numero.w, numero.h)) naTela.livres = 0; // o leitor do Windows pula um 0 sozinho
  log(`arvore: ${JSON.stringify({ s: +e.s.toFixed(3), vistos: lido.vistos, por: lido.por?.length, tirar: lido.tirar?.length, guia: lido.guia?.length, outra: lido.outra, livres: naTela.livres, armas: naTela.armas })}`);
  aviso(lido.outra ? 'This tree is not the one in your saved build. Update the build first.' : naTela.livres != null ? `Tree read. Free points: ${naTela.livres}.` : 'Tree read. Choose how many points you want to spend.');
  mandar('arvoreLida', {});
}
// ---------- seguir uma build ----------
// O guia fica em guia.json, separado da sua build. Mobalytics e poe.ninja só mostram a build num navegador de verdade: a página abre
// sem login, só com o texto dela, e o overlay lê os dados que ela já recebeu. Se o site pedir uma verificação, a janela aparece e quem responde é você.
const ARQUIVO_DO_GUIA = path.join(DADOS, 'guia.json');
let seguido; // { guia, etapa: número ou null = a sugerida }
function guiaSeguido() {
  if (seguido === undefined) { try { seguido = JSON.parse(fs.readFileSync(ARQUIVO_DO_GUIA, 'utf8')); if (!seguido.guia.etapas.length) seguido = null; } catch { seguido = null; } }
  return seguido;
}
function seguir(novo) {
  seguido = novo;
  if (novo) { fs.mkdirSync(DADOS, { recursive: true }); fs.writeFileSync(ARQUIVO_DO_GUIA, JSON.stringify(novo)); } else fs.rmSync(ARQUIVO_DO_GUIA, { force: true });
}
const paginasDeGuia = new Set(); // as únicas janelas que podem navegar, e só dentro do próprio site
let janelaDoGuia = null;
const MEMORIA_MINIMA = 700; // em MB livres; com menos, abrir mais uma página pode derrubar o jogo
async function lerPagina({ tipo, url }) {
  if (janelaDoGuia && !janelaDoGuia.isDestroyed()) janelaDoGuia.destroy();
  const livre = Math.round(os.freemem() / 1048576);
  if (livre < MEMORIA_MINIMA) throw new Error(`Your PC has only ${livre} MB of free memory, and opening a page now could close the game. Close other programs and click again.`);
  const t = screen.getPrimaryDisplay().workArea, j = janelaDoGuia = new BrowserWindow({ width: Math.min(520, t.width), height: Math.min(640, t.height), show: false, title: NOME, icon: ICONE, autoHideMenuBar: true, webPreferences: { partition: 'persist:guias', sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const pagina = j.webContents, pedidos = pagina.session.webRequest, comeco = Date.now();
  let verificando = false, quebrou = null;
  paginasDeGuia.add(pagina.id);
  pagina.setAudioMuted(true);
  pagina.session.setPermissionRequestHandler((_w, _p, responder) => responder(false));
  // só o que traz os dados da build: sem imagens, vídeo nem anúncios, a página fica leve para abrir junto com o jogo
  pedidos.onBeforeRequest((d, responder) => responder({ cancel: !guiaMod.podeCarregar(tipo, d, verificando) }));
  pedidos.onHeadersReceived((d, responder) => {
    if (d.resourceType === 'mainFrame') {
      verificando = Object.entries(d.responseHeaders || {}).some(([k, v]) => /^cf-mitigated$/i.test(k) && /challenge/.test(String(v)));
      if (verificando) { log('guia: o site pediu uma verificação'); setTimeout(() => { if (verificando && !j.isDestroyed() && !j.isVisible()) { aviso('The site asked for a check. Answer it in the window that opened.'); j.show(); } }, 4000); } // muitas passam sozinhas
    }
    responder({});
  });
  pagina.on('render-process-gone', (_e, d) => { quebrou = d.reason; log(`guia: a página quebrou (${d.reason})`); });
  try {
    pagina.loadURL(url).catch(() => {}); // o que importa é se os dados chegaram
    while (Date.now() - comeco < (verificando ? 180000 : 30000)) {
      await dormir(250);
      if (j.isDestroyed()) throw new Error('You closed the page before I could read it.');
      if (quebrou) throw new Error('The page stopped, probably for lack of memory. Close other programs and click again.');
      const r = await Promise.race([pagina.executeJavaScript(guiaMod.NA_PAGINA[tipo]).catch(() => null), dormir(3000)]);
      if (typeof r === 'string' && r.length < 30e6) {
        const mb = app.getAppMetrics().find((x) => x.pid === pagina.getOSProcessId())?.memory.workingSetSize;
        log(`guia: ${JSON.stringify({ tipo, ms: Date.now() - comeco, livre, pagina: mb && Math.round(mb / 1024) })}`);
        return r;
      }
    }
    log(`guia: ${tipo} sem resposta, livre ${livre}`);
    throw new Error('I could not read this page. Copy the Path of Building code of the build instead.');
  } finally { if (!j.isDestroyed()) j.destroy(); if (janelaDoGuia === j) janelaDoGuia = null; }
}
async function abrirGuia(texto) { // um link ou um código do Path of Building
  const link = guiaMod.tipoDoLink(texto);
  if (link?.erro) throw new Error(link.erro);
  if (link) aviso('Reading the build from the page…');
  const lido = link && await lerPagina(link);
  if (link?.tipo === 'mobalytics') return guiaMod.doMobalytics(JSON.parse(lido), link.url);
  const xml = await buscarXml(lido || texto, { fetch: (u) => net.fetch(u, { headers: { 'User-Agent': `MyPoE2Overlay/${app.getVersion()}` } }) }), { classe, ascendencia, etapas } = guiaMod.doPob(xml);
  const personagem = link && decodeURIComponent(new URL(link.url).pathname.split('/').filter(Boolean).at(-1));
  return { nome: personagem || nomeDaBuild(xml), link: link?.url || (/^https:\/\//.test(texto.trim()) ? texto.trim().slice(0, 300) : ''), classe, ascendencia, etapas };
}
async function verGuiaSeguido() {
  const s = guiaSeguido();
  if (!s) return { nada: true };
  const { guia } = s; let minha = null, nos = null, pegos = new Map(), falha = null, outraClasse = false, nivel = 0, classe = '';
  try {
    const b = cfg().pob.ligado && await calculo.garantirBuild();
    if (b) {
      const meu = guiaMod.doPob(await fs.promises.readFile(b.arquivo, 'utf8')), lista = calculo.trocasDe(b);
      minha = meu.atual; nivel = b.resumo.nivel; classe = meu.classe;
      for (const { lugar, texto } of lista) { const i = itemMod.ler(texto); if (i) minha.itens[lugar] = { nome: i.nome, base: i.base, unico: i.raridade === 'Unique', mods: i.mods.filter((m) => !['implicit', 'enchant', 'rune'].includes(m.tipo)).map((m) => m.texto) }; }
      outraClasse = !!guia.classe && !!classe && guia.classe !== classe;
      const r = await calculo.nosDoGuia([...new Set(guia.etapas.flatMap((e) => [...e.nos, ...e.armas.flat()]))]), t = telaDaBuild();
      nos = new Map(r.nos.map((n) => [n.id, n]));
      if (outraClasse) minha = null; // o seu personagem não serve de começo
      else {
        for (const n of r.nos) if (n.a != null) pegos.set(n.id, n.a);
        for (const id of t?.por || []) pegos.set(id, 0);
        for (const id of t?.tirar || []) pegos.delete(id);
      }
    } else falha = cfg().pob.ligado ? 'No build to compare with. Save your character in Path of Building first.' : 'Turn on Path of Building in Settings to compare with your character.';
  } catch (e) { log(`guia: ${e.message}`); falha = e.message; }
  const daArvore = (id) => { const n = nos?.get(id); return nos ? !!n && !n.inicial && !n.asc : true; }, livres = telaDaBuild()?.livres;
  const pontos = [...pegos].filter(([id, m]) => m === 0 && daArvore(id)).length + (livres || 0), contar = (e) => e.nos.filter(daArvore).length;
  const sugerida = guiaMod.sugerir(guia.etapas, { pontos, nivel, contar }), qual = guia.etapas[s.etapa] ? s.etapa : sugerida;
  return {
    nome: guia.nome, link: guia.link, classe: guia.classe, deAscendencia: guia.ascendencia, minhaClasse: classe, outraClasse, nivel, falha, comparado: !!minha, livres, daTela: !!telaDaBuild(),
    etapas: guia.etapas.map((e) => ({ titulo: e.titulo, pontos: contar(e) })), sugerida, qual, ...guiaMod.comparar(guia.etapas[qual], minha, { nos, pegos }), nosProntos: !!nos,
  };
}
const emExaltados = (r) => ({ ...r, ex: r.div != null ? mercado.exaltados(r.div) : null, exPedido: r.divPedido != null ? mercado.exaltados(r.divPedido) : null });
// quanto custa um item como o do guia; o preço de um raro vem de uma busca com mods parecidos
const CATEGORIA_DO_LUGAR = { Helmet: 'armour.helmet', 'Body Armour': 'armour.chest', Gloves: 'armour.gloves', Boots: 'armour.boots', Amulet: 'accessory.amulet', Ring: 'accessory.ring', Belt: 'accessory.belt', 'Weapon 1': 'weapon' };
async function precoDoGuia(qual, lugar) {
  const g = guiaSeguido()?.guia.etapas[qual]?.itens[lugar];
  if (!g) throw new Error('This item is not in the guide anymore.');
  const item = itemMod.ler(`Item Class: Any\nRarity: ${g.unico ? 'Unique' : 'Rare'}\n${g.nome}\n${g.base || g.nome}\n--------\nItem Level: 80\n--------\n${g.mods.join('\n')}`);
  item.categoria = CATEGORIA_DO_LUGAR[lugar.replace(/^(Ring|Weapon 1).*/, '$1')] || null; item.equipamento = true;
  if (g.unico) {
    const p = await mercado.tipicoDoUnico(g.nome), base = g.base || p?.base;
    const link = await mercado.linkDaBusca({ query: { status: { option: 'securable' }, name: g.nome, ...(base && { type: base }), stats: [{ type: 'and', filters: [] }] }, sort: { price: 'asc' } });
    return { preco: p?.preco || null, link };
  }
  const ficha = cfg().pob.ligado ? (await calculo.comparar(item.texto).catch(() => null))?.ficha : null;
  const r = await mercado.precificar(item, { ficha: ficha && Object.fromEntries(['pdps', 'edps', 'ar', 'ev', 'es'].filter((k) => ficha[k] > 0).map((k) => [k, ficha[k]])), aviso: (s) => aviso(`Waiting ${s}s for the trade site limit…`) });
  return { preco: r.preco || r.pedido, link: r.link, total: r.total, folgada: !!r.folgada, incerto: !!r.incerto || !!r.fraca };
}
// ---------- marca e seta em cima da árvore ----------
// Marca os pontos escolhidos onde eles estão; o que está fora da tela ganha uma seta. A marca acompanha a árvore, tira o que já foi pego
// e apaga sozinha quando os pontos acabam ou a árvore fecha (nucleo/marca.js). Nada é clicado nem movido no jogo.
let marca = null; // { nome, passos: [{ n, pontos }], alvo: n ou null, area, e, tela, tapados }
const ALTO_PEQUENO = 540;
function desenharMarca(m) {
  const { area, e, tela } = m, k = tela.w / area.width, p0 = painel.isVisible() ? painel.getBounds() : null;
  const naTela = (p) => ({ x: (e.cx + p.x * e.s) / k, y: (e.cy + p.y * e.s) / k, grande: p.grande }), W = area.width, H = area.height;
  const visivel = (p) => p.x > 8 && p.x < W - 8 && p.y > 8 && !coberto(p.x / W, p.y / H);
  const caminhos = m.passos.map((p) => p.pontos.map(naTela)), alvos = caminhos.map((c) => c.at(-1)), pan = p0 && { x: p0.x - area.x, y: p0.y - area.y, w: p0.width, h: p0.height };
  // a seta fica no meio da parte livre da tela, ao lado do painel, e aponta dali para o ponto
  const esquerda = pan && pan.x + pan.w / 2 < W / 2 ? Math.max(0, pan.x + pan.w) : 0, direita = pan && pan.x + pan.w / 2 >= W / 2 ? Math.min(W, pan.x) : W, meio = direita - esquerda > 300 ? { x: (esquerda + direita) / 2, y: H * 0.45 } : { x: W / 2, y: H * 0.45 };
  const longe = (p) => Math.hypot(p.x - meio.x, p.y - meio.y), meu = m.passos.findIndex((p) => p.n === m.alvo), alvo = meu >= 0 ? alvos[meu] : alvos.some(visivel) ? null : [...alvos].sort((a, b) => longe(a) - longe(b))[0], qual = alvos.indexOf(alvo);
  const seta = alvo && !visivel(alvo) ? { x: meio.x, y: meio.y, angulo: Math.atan2(alvo.y - meio.y, alvo.x - meio.x), nome: meu >= 0 ? m.nome : String(m.passos[qual].n) } : null;
  etiquetas.webContents.send('marca', { nome: m.nome, alvo: meu, numeros: m.numerar ? m.passos.map((p) => p.n) : null, unidade: e.s / k, caminhos, seta }, idioma());
  // o que o overlay desenhou sai da conta na próxima olhada
  const caixa = (x, y, w, h) => ({ x: x * k, y: y * k, w: w * k, h: h * k });
  m.tapados = [...(pan ? [caixa(pan.x, pan.y, pan.w, pan.h)] : []), ...(seta ? [caixa(seta.x - 110, seta.y - 75, 220, 170)] : []), ...caminhos.flat().map((p) => caixa(p.x - 18, p.y - 18, 36, 36)), ...alvos.map((p) => caixa(p.x - 70, p.y - 45, 140, 65))];
  return { seta, atras: !!(alvo || alvos[0]) && !seta && pan && ((p) => p.x > pan.x && p.x < pan.x + pan.w && p.y > pan.y && p.y < pan.y + pan.h)(alvo || alvos[0]) };
}
async function marcarNaArvore(foto, nome, passos, alvo) {
  const e = await encaixarArvore(foto); if (!e) return;
  const area = screen.screenToDipRect(null, { x: foto.x, y: foto.y, width: foto.w, height: foto.h }), m = { nome, passos: passos.map((pontos, i) => ({ n: i + 1, pontos })), alvo: alvo == null ? null : alvo + 1, area, e, tela: { w: foto.w, h: foto.h }, foto, numerar: passos.length > 1, tapados: [] };
  clearInterval(vigia); etiquetas.setBounds(area);
  const { seta, atras } = desenharMarca(m);
  etiquetas.showInactive(); etiquetas.setAlwaysOnTop(true, 'screen-saver'); etiquetas.moveTop();
  aviso(seta ? 'The arrow shows where it is. Drag the tree the opposite way: the arrow follows.' : atras ? 'It is behind this panel. Move the panel or the tree.' : 'Marked on the game tree. The mark follows when you move it.');
  marca = m; mandar('marcaLigada', true);
  seguirMarca(m).catch((x) => { log(`marca: ${x.message}`); if (marca === m) esconderEtiquetas(); });
}
const FIM_DA_MARCA = { semPontos: 'No free points left, so the mark is off.', pegos: 'You took every marked point, so the mark is off.', perdeu: 'I lost the tree, so the mark is off. Click the point again, or paste its name in the search box of the game tree.' };
async function seguirMarca(m) {
  const arquivo = path.join(os.tmpdir(), `my-poe2-overlay-m-${process.pid}-${Date.now()}.raw`), comeco = Date.now();
  const lerFoto = async (cmd, dados) => { const f = await win.pedir(cmd, { arquivo, ...dados }); return { ...f, px: await fs.promises.readFile(arquivo) }; };
  // as contas da marca são em pixels da foto; o painel, em pontos do Windows
  const coberta = (c) => { if (!painel.isVisible()) return false; const p = painel.getBounds(), k = m.tela.w / m.area.width, x = (p.x - m.area.x) * k, y = (p.y - m.area.y) * k; return c.x < x + p.width * k && c.x + c.w > x && c.y < y + p.height * k && c.y + c.h > y; };
  let fim = 'erro';
  try {
    fim = await marcaMod.acompanhar(m, {
      ligada: () => marca === m && naFrente, pausada: () => lendo, dormir, coberta,
      olhar: async (caixas) => (await win.pedir('olhar', { caixas })).px.map((t) => Buffer.from(t, 'base64')),
      pequena: () => lerFoto('fotoPequena', { alto: ALTO_PEQUENO }),
      inteira: async () => { try { return await lerFoto('foto'); } finally { win.pedir('soltar').catch(() => {}); } },
      achar: async (f, o) => acharArvore(f, await dadosDaArvore(), () => new Promise(setImmediate), o),
      desenhar: (x) => { zoomDaArvore = x.e.s; desenharMarca(x); }, esconder: () => etiquetas.webContents.send('marca', null),
    });
  } finally {
    fs.promises.unlink(arquivo).catch(() => {});
    log(`marca: ${JSON.stringify({ fim, s: Math.round((Date.now() - comeco) / 1000), ...m.conta })}`);
    if (marca === m) { esconderEtiquetas(); if (FIM_DA_MARCA[fim]) aviso(FIM_DA_MARCA[fim]); }
  }
}

async function lerMissoes(foto) {
  const naArvore = await tituloDaArvore(foto); // a mesma tecla serve para a tela de passivas (P)
  if (naArvore && await lerBonusDaArvore(foto)) return;
  const k = foto.h / 1080, w = Math.min(foto.w, Math.round(580 * k));
  const r = await win.pedir('ler', { x: foto.w - w, y: Math.round(70 * k), w, h: Math.round(740 * k), escala: 2 });
  const m = campanha.missoes(r.linhas);
  if (!m.length && !naArvore && await lerBonusDaArvore(foto)) return; // o título pode não ter sido lido
  mandar('missoes', m); mandar('campanha', campanha.ver());
  aviso(m.length ? `${m.length} quest${m.length > 1 ? 's' : ''} found` : 'No quest found on the right side of the screen.');
}

// ---------- preços em cima do jogo ----------
let vigia = null;
// cabe dentro de uma casa: só o número, em exalted; "d" = divine. O preço inteiro fica na lista do painel.
function curto(div) {
  const ex = mercado.exaltados(div), n = (v) => (v >= 9.95 ? Math.round(v) : v >= 0.95 ? +v.toFixed(1) : +v.toFixed(v < 0.095 ? 2 : 1));
  return div >= 1 ? `${n(div)}d` : ex < 0.01 ? '0' : String(n(ex));
}
function mostrarEtiquetas(foto, itens) {
  const area = screen.screenToDipRect(null, { x: foto.x, y: foto.y, width: foto.w, height: foto.h });
  const escala = foto.w / area.width, px = (v) => v / escala;
  etiquetas.setBounds(area);
  etiquetas.webContents.send('etiquetas', itens.map((i) => ({ x: px(i.x), y: px(i.y), w: px(i.w), h: px(i.h), preco: i.casa ? curto(i.div) : i.preco, duvida: i.duvida, cada: i.cada, casa: i.casa, melhor: i.melhor, vale: mercado.exaltados(i.div) >= (cfg().venderDe ?? 5) })), idioma());
  etiquetas.showInactive(); etiquetas.setAlwaysOnTop(true, 'screen-saver');
  // o overlay não olha a tela sozinho, então não sabe quando a janela do jogo fechou: some por tempo ou pelo mouse
  const x0 = Math.min(...itens.map((i) => i.x)), y0 = Math.min(...itens.map((i) => i.y)), x1 = Math.max(...itens.map((i) => i.x + i.w)), y1 = Math.max(...itens.map((i) => i.y + i.h));
  const comeco = Date.now(); let entrou = false, fora = 0;
  clearInterval(vigia);
  vigia = setInterval(() => {
    const m = screen.dipToScreenPoint(screen.getCursorScreenPoint()), x = m.x - foto.x, y = m.y - foto.y, folga = 60 * (foto.h / 1080);
    const dentro = x > x0 - folga && x < x1 + folga && y > y0 - folga && y < y1 + folga;
    if (dentro) { entrou = true; fora = 0; } else fora ||= Date.now();
    if (Date.now() - comeco > 10000 || (Date.now() - comeco > 2000 && entrou && fora && Date.now() - fora > 400)) esconderEtiquetas();
  }, 100);
}
function esconderEtiquetas() { clearInterval(vigia); if (marca) { marca = null; mandar('marcaLigada', false); } if (etiquetas && !etiquetas.isDestroyed() && etiquetas.isVisible()) etiquetas.hide(); }

// ---------- janelas ----------
const PREF = { preload: path.join(__dirname, 'telas', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true };
const SOBRE_O_JOGO = { frame: false, transparent: true, resizable: false, skipTaskbar: true, focusable: false, hasShadow: false, show: false, alwaysOnTop: true, backgroundColor: '#00000000', webPreferences: PREF };
function criarJanelas() {
  painel = new BrowserWindow({ ...SOBRE_O_JOGO, x: 18, y: 90, width: 100, height: 100 });
  encaixar();
  painel.setAlwaysOnTop(true, 'screen-saver');
  painel.setIgnoreMouseEvents(true, { forward: true });
  painel.loadFile(path.join(__dirname, 'telas', 'painel.html'));
  painel.webContents.on('did-finish-load', () => { painel.webContents.setZoomFactor(cfg().painel.zoom); mandarTudo(); });
  etiquetas = new BrowserWindow({ ...SOBRE_O_JOGO, width: 100, height: 100 });
  etiquetas.setIgnoreMouseEvents(true);
  etiquetas.loadFile(path.join(__dirname, 'telas', 'etiquetas.html'));
}
// O painel muda de tamanho (bolinha, bolinha com avisos, painel inteiro) em volta de um ponto só: o canto guardado em
// config.painel. Perto da borda ele abre para dentro da tela, e ao fechar a bolinha volta para onde estava.
let tamanho = { w: 76, h: 76, base: 76 }; // em pontos do painel, antes do zoom; base = largura da bolinha
let lado = 'direita'; // de que lado da bolinha ficam os avisos
function encaixar() {
  const { x, y, zoom: z, largura, altura } = cfg().painel, t = screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).bounds;
  const larg = Math.round(tamanho.w * z), base = Math.round(tamanho.base * z), alt = Math.min(Math.floor(t.height * (altura ? 1 : 0.85)), Math.max(40, Math.ceil(tamanho.h * z)));
  const novo = estica ? lado : x + Math.round(largura * z) > t.x + t.width ? 'esquerda' : 'direita', mudou = novo !== lado;
  lado = novo;
  const querX = lado === 'esquerda' ? x + base - larg : x, dentro = (v, min, max) => Math.round(Math.max(min, Math.min(v, max)));
  painel.setBounds({ x: dentro(querX, t.x, t.x + t.width - larg), y: dentro(y, t.y, t.y + t.height - alt), width: larg, height: alt });
  if (mudou) mandarTudo();
}
function guardarPosicao() {
  const b = painel.getBounds(), base = Math.round(tamanho.base * cfg().painel.zoom);
  const x = lado === 'esquerda' ? b.x + b.width - base : b.x, t = screen.getDisplayNearestPoint({ x, y: b.y }).bounds;
  config.mudar({ painel: { x: Math.max(t.x, Math.min(x, t.x + t.width - base)), y: Math.max(t.y, Math.min(b.y, t.y + t.height - base)) } }); // solta para fora da tela: volta para a borda
  encaixar();
}
function mandarTudo() {
  mandar('config', { idioma: idioma(), teclas: cfg().teclas, icone: cfg().painel.icone, lado, jogo: naFrente, largura: cfg().painel.largura, altura: cfg().painel.altura, zoom: cfg().painel.zoom, movendo, melhorias: cfg().melhorias, venderDe: cfg().venderDe, categorias: mercado.CATEGORIAS, pob: cfg().pob.ligado });
  mandar('calculo', calculo.estado());
  mandar('campanha', campanha.ver());
}
let mostrarAte = Date.now() + 60000; // com o jogo fechado, o painel aparece só ao abrir o programa ou quando você pede
function atualizarVisibilidade() {
  if (!painel || painel.isDestroyed()) return;
  const quer = visivel && (naFrente || movendo || Date.now() < mostrarAte);
  if (quer && !painel.isVisible()) { painel.showInactive(); painel.setAlwaysOnTop(true, 'screen-saver'); }
  if (!quer && painel.isVisible()) painel.hide();
}
function abrirAjustes() {
  if (ajustes) { ajustes.show(); ajustes.focus(); return; }
  ajustes = new BrowserWindow({ width: 640, height: 760, title: `${NOME} · ${T('Settings')}`, icon: ICONE, backgroundColor: '#161c22', autoHideMenuBar: true, webPreferences: PREF });
  ajustes.loadFile(path.join(__dirname, 'telas', 'ajustes.html'));
  ajustes.on('closed', () => { ajustes = null; atualizarTeclas(); });
  atualizarTeclas();
}
function mover(v) {
  movendo = v;
  painel.setIgnoreMouseEvents(!v, { forward: true });
  if (!v) guardarPosicao();
  mandarTudo(); atualizarVisibilidade(); atualizarTeclas();
}

// segurando a barra de cima, o painel acompanha o mouse
let arrasto = null, estica = null, arrastou = false;
function arrastar(comeca) {
  clearInterval(arrasto); arrasto = null;
  if (!comeca) { if (arrastou) guardarPosicao(); else encaixar(); arrastou = false; return; }
  const m = screen.getCursorScreenPoint(), b = painel.getBounds(), limite = Date.now() + 30000;
  arrasto = setInterval(() => {
    if (Date.now() > limite) { arrastar(false); return; } // se o aviso de que o botão soltou se perder
    const n = screen.getCursorScreenPoint();
    if (!arrastou && Math.hypot(n.x - m.x, n.y - m.y) < 4) return; // clique com a mão tremendo não é arrastar
    arrastou = true;
    painel.setBounds({ ...b, x: b.x + n.x - m.x, y: b.y + n.y - m.y });
  }, 16);
}

// segurando o canto de baixo, o painel muda de tamanho; o tamanho fica guardado
function esticar(comeca) {
  if (estica) { clearInterval(estica.relogio); if (estica.medida) config.mudar({ painel: estica.medida }); estica = null; }
  if (!comeca) return;
  const m = screen.getCursorScreenPoint(), b = painel.getBounds(), { zoom: z, altura } = cfg().painel, t = screen.getDisplayMatching(b).bounds, limite = Date.now() + 30000;
  const cabe = (lado === 'esquerda' ? b.x + b.width - t.x : t.x + t.width - b.x) / z;
  estica = { medida: null, relogio: setInterval(() => {
    if (Date.now() > limite) { esticar(false); return; }
    const c = screen.getCursorScreenPoint(), dx = (lado === 'esquerda' ? m.x - c.x : c.x - m.x) / z, dy = (c.y - m.y) / z;
    if (!estica.medida && Math.hypot(dx, dy) < 4) return;
    estica.medida = { largura: Math.round(Math.max(440, Math.min(b.width / z + dx, cabe, 1000))), altura: !altura && Math.abs(dy) < 15 ? 0 : Math.round(Math.max(320, Math.min(b.height / z + dy, t.height / z))) }; // só para o lado: a altura continua a do conteúdo
    mandar('medida', estica.medida);
  }, 16) };
}

// ---------- teclas: só valem com o jogo na frente ----------
function umaPorAperto(f) { let t = 0; return () => { const a = Date.now(), nova = a - t > 1100; t = a; if (nova) f(); }; } // o Windows repete a tecla segurada
const ACOES = {
  tela: umaPorAperto(() => comFoto(precosDaTela)),
  missoes: umaPorAperto(() => comFoto(lerMissoes)),
  mostrar: () => { visivel = !visivel; if (visivel) mostrarAte = Date.now() + 15000; else if (marca) esconderEtiquetas(); atualizarVisibilidade(); },
  mover: () => mover(!movendo),
  recolher: () => mandar('icone'),
};
function atualizarTeclas() {
  globalShortcut.unregisterAll();
  if (ajustes || !(naFrente || movendo)) return;
  for (const [acao, tecla] of Object.entries(cfg().teclas)) {
    if (!ACOES[acao] || !tecla) continue;
    let ok = false; try { ok = globalShortcut.register(tecla, ACOES[acao]); } catch {}
    if (!ok) { log(`tecla ocupada: ${tecla}`); aviso(`Another program is using ${tecla.replace('Control', 'Ctrl')}.`); }
  }
}

// ---------- registro do jogo ----------
function abrirRegistro() {
  const arquivo = cfg().log || campanhaMod.acharRegistro(exeDoJogo);
  if (!arquivo || registro?.arquivo === arquivo) return;
  registro = new campanhaMod.Registro(arquivo, (e) => { campanha.evento(e); mudou = true; });
}
let mudou = false, saiuEm = Date.now();
function lerRegistro() {
  if (!registro) abrirRegistro();
  if (!registro) return;
  const area = campanha.estado.atual;
  const primeira = registro.pos === null;
  try { registro.ler(); } catch (e) { log(`registro: ${e.message}`); }
  if (primeira && registro.pos !== null && !campanha.temMeu() && marcasDasBuilds().size) registro.antigas(() => campanha.temMeu()).then(() => { campanha.acertarPersonagem(); mudou = true; }, (e) => log(`registro: ${e.message}`));
  if (mudou) { mudou = false; mandar('campanha', campanha.ver()); if (campanha.estado.atual !== area) esconderEtiquetas(); }
}

// ---------- versão nova ----------
// Os arquivos da pasta mudam com o programa aberto, mas só valem depois de reiniciar. Fora do jogo ele reinicia sozinho; no jogo, pergunta.
const versaoNoDisco = () => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version; } catch { return null; } };
function reiniciar() { app.relaunch(); app.quit(); }
// Instala a versão nova do overlay; quando ela pede o programa inteiro, abre a página para baixar
async function instalarVersao() {
  const e = await (novidade.estado().fase === 'completa' ? novidade.estado() : novidade.instalar());
  if (e.fase === 'completa' && novidade.pagina()) shell.openExternal(novidade.pagina()); else if (e.fase === 'erro') aviso(e.texto);
  return e;
}
let versaoVista = null, olharNovidade = () => {};
function olharVersao() {
  if (novidade.ocupado()) return; // ele mesmo reinicia quando termina
  const v = versaoNoDisco(), nova = v && v !== app.getVersion();
  if (nova && v === versaoVista) { if (naFrente || ajustes || movendo || arrasto) mandar('versaoNova', v); else reiniciar(); } // só na segunda olhada: a cópia dos arquivos já terminou
  versaoVista = nova ? v : null;
}

// O Windows não aceita "?" em nome de arquivo e o .exe é sempre o mesmo, para as atualizações acharem: o nome do app vai num atalho ao lado dele
// qual personagem do registro do jogo é o seu: pelas builds que você salvou no Path of Building (as importadas por link podem ser de outra pessoa)
let marcasLidas = { em: 0, marcas: new Set() };
function marcasDasBuilds() {
  if (Date.now() - marcasLidas.em > 15000) marcasLidas = { em: Date.now(), marcas: new Set(calculo.listarBuilds().slice(0, 100).map((b) => marcaDaBuild(b.arquivo)).filter(Boolean)) };
  return marcasLidas.marcas;
}
function daBuildDeAgora() { const { resumo: r, arquivo } = calculo.estado(); return !!r && campanha.ehDaBuild({ marca: marcaDaBuild(arquivo), classes: [r.classe, r.ascendencia] }); }
function criarAtalho() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  const atalho = path.join(path.dirname(process.execPath), `${NOME.replace(/[?]/g, '')}.lnk`);
  try { if (!fs.existsSync(atalho)) shell.writeShortcutLink(atalho, { target: process.execPath, cwd: path.dirname(process.execPath), icon: path.join(__dirname, 'icone', 'icone.ico'), iconIndex: 0 }); } catch (e) { log(`atalho: ${e.message}`); }
}
function criarTray() {
  criarAtalho();
  tray = new Tray(nativeImage.createFromPath(ICONE).resize({ width: 16, height: 16 }));
  tray.setToolTip(NOME);
  tray.on('double-click', abrirAjustes);
  menuDoTray();
}
function menuDoTray() {
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: T('Show panel'), click: () => { visivel = true; mostrarAte = Date.now() + 30000; atualizarVisibilidade(); } },
    { label: T('Settings…'), click: abrirAjustes },
    { label: T('Open data folder'), click: () => shell.openPath(DADOS) },
    { type: 'separator' },
    { label: T('Restart'), click: reiniciar },
    { label: T('Quit'), click: () => app.quit() },
  ]));
}

function ligarPedidos() {
  ipcMain.on('mouse', (_e, sobre) => { if (!movendo && !arrasto && !estica) painel.setIgnoreMouseEvents(!sobre, { forward: true }); });
  ipcMain.on('tamanho', (_e, w, h, base) => {
    if (![w, h, base].every((v) => v > 0 && v < 5000) || (w === tamanho.w && h === tamanho.h && base === tamanho.base)) return;
    if (movendo) guardarPosicao();
    tamanho = { w, h, base };
    if (!arrasto) encaixar();
  });
  ipcMain.on('acao', (_e, a, v) => {
    if (a === 'ajustes') abrirAjustes();
    else if (a === 'reiniciar') reiniciar();
    else if (a === 'sair') app.quit();
    else if (a === 'instalarVersao') instalarVersao();
    else if (a === 'personagem') { campanha.responder(String(v?.chave), !!v?.sim); mandar('campanha', campanha.ver()); if (calculo.ligado()) calculo.garantirBuild().catch(() => {}); }
    else if (a === 'marcar') { campanha.marcar(String(v)); mandar('campanha', campanha.ver()); }
    else if (a === 'abrir' && /^https:\/\/www\.pathofexile\.com\/trade2\//.test(v)) shell.openExternal(v);
    else if (a === 'copiado') itemCopiado().catch((e) => log(`copiado: ${e.message}`)); // item copiado do site de trade, no navegador
    else if (a === 'lerArvore') comFoto(async (foto) => { if (!await lerBonusDaArvore(foto)) aviso(await tituloDaArvore(foto) ? 'The tree is open, but I could not recognise it. Zoom in or out a little and click again.' : 'Open the passive tree (P) first, then click again.'); });
    else if (a === 'lerPontos') comFoto(lerPontosDaArvore);
    else if (a === 'tirarMarca') esconderEtiquetas();
    else if (a === 'lerTela') comFoto(precosDaTela);
    else if (a === 'arrastar') arrastar(!!v);
    else if (a === 'esticar') esticar(!!v);
    else if (a === 'tamanhoAutomatico') { config.mudar({ painel: { largura: configMod.PADRAO.painel.largura, altura: 0 } }); mandarTudo(); }
    else if (a === 'mover') ACOES[a]();
  });
  ipcMain.handle('refazer', async (_e, ref, a) => { try { return emExaltados(await mercado.refazer(+ref, a)); } catch (e) { return { erro: e.message }; } });
  const comErro = async (f) => { try { return await f(); } catch (e) { log(`melhorias: ${e.message}`); return { erro: e.message }; } };
  const espera = (s) => aviso(`Waiting ${s}s for the trade site limit…`);
  ipcMain.handle('equipados', () => comErro(async () => { const r = await calculo.equipados(); return { ...r, lugares: r.lugares.map((l) => ({ ...l, objetivos: objetivosDe(l) })), restam: mercado.buscasRestantes() }; }));
  const andamento = { andou: (p) => mandar('construindo', p), aviso: (s) => mandar('construindo', { espera: s }) };
  ipcMain.handle('rapida', (_e, lugar, { objetivo, precos, moeda }) => comErro(() => {
    config.mudar({ melhorias: { moeda, precos, rapida: { lugar: String(lugar), objetivos: { [String(lugar)]: String(objetivo) } } } });
    return melhorias.rapida(String(lugar), { objetivo: String(objetivo), moeda, preco: +precos[moeda] || 0 }, andamento);
  }));
  ipcMain.handle('maisRapida', () => comErro(() => melhorias.maisRapida(andamento)));
  ipcMain.handle('modsDoLugar', (_e, lugar) => comErro(async () => { const { mods, usados, unico, categoria, ficha, linhas } = await calculo.pesos(String(lugar)); return { mods, usados, unico: !!unico, totais: totais.meus(categoria, ficha, linhas) }; }));
  ipcMain.handle('prioridade', (_e, lugar, { exigir, mods, minimos = [], ordenar = '' }) => {
    const limpos = mods.slice(0, 8).map((m) => ({ id: String(m.id), texto: String(m.texto), min: +m.min || 0, de: +m.de || 0, ate: +m.ate || 0 }));
    config.mudar({ melhorias: { prioridades: { [String(lugar)]: { exigir: +exigir || 0, mods: limpos, ordenar: String(ordenar), minimos: minimos.slice(0, 15).map((m) => ({ chave: String(m.chave), min: +m.min || 0 })) } } } });
  });
  ipcMain.handle('melhorias', (_e, lugar, regras) => comErro(() => {
    const { objetivo, nivel, precos, semPerderVida, ordem, conserto } = regras, moeda = ['chaos', 'exalted', 'divine'].includes(regras.moeda) ? regras.moeda : 'divine';
    const r = { objetivo, nivel: +nivel || 0, moeda, precos, semPerderVida: !!semPerderVida, ordem };
    if (!conserto) config.mudar({ melhorias: r }); // o conserto de um problema do check-up vale só para aquela busca
    const prioridade = conserto || cfg().melhorias.prioridades[lugar] || null;
    return melhorias.procurar(String(lugar), { ...r, prioridade, preco: +precos[moeda] || 0 }, espera);
  }));
  ipcMain.handle('saude', () => comErro(async () => {
    const r = await calculo.saude(), { tabela } = await mercado.moedas().catch(() => ({ tabela: new Map() }));
    const preco = (nome) => tabela.get(mercadoMod.chaveNome(nome))?.div ?? null;
    if (daBuildDeAgora()) { // a build importada já traz os bônus de missão: marca os que estão nela. O que não está pode ser só build antiga, então nada é desmarcado.
      const { quests } = JSON.parse(await fs.promises.readFile(path.join(__dirname, 'dados', 'arvore.json'), 'utf8')), tem = new Set(r.bonus);
      campanha.passivas(quests.map((q) => ({ area: q.area, nome: q.nome, tem: tem.has(q.no) || undefined })), r.pontosDeArma, true);
      mandar('campanha', campanha.ver());
    }
    const s = saudeMod.analisar(r, { preco, faltando: campanha.ver().faltando });
    for (const p of s.problemas) { p.preco = p.div > 0 ? mercado.texto(p.div) : null; for (const x of p.runas || []) x.preco = x.div > 0 ? mercado.texto(x.div) : null; }
    return s;
  }));
  ipcMain.handle('valores', (_e, lugar, qual) => comErro(async () => (copiado?.vez === qual && !copiado.unico ? (await calculo.valores(copiado.texto, String(lugar))).mods : []))); // o que cada mod do item copiado dá na build
  ipcMain.handle('arvore', () => comErro(() => calculo.arvore(diferencas())));
  ipcMain.handle('planoDaArvore', (_e, pontos, objetivo) => comErro(async () => {
    await calculo.garantirBuild(); // antes de perguntar de que build é a leitura
    const t = telaDaBuild(), quantos = Math.min(40, Math.max(1, Math.round(+pontos) || t?.livres || 5));
    const r = await calculo.planoDaArvore({ ...diferencas(), pontos: quantos, objetivo: ['dano', 'vida', 'ambos'].includes(objetivo) ? objetivo : 'dano' });
    return { ...r, pontos: quantos, tela: t && { em: t.em, livres: t.livres, armas: t.armas, outra: !!t.outra, guia: t.guia || [] } };
  }));
  ipcMain.handle('mostrarNaArvore', (_e, nome, passos, alvo) => {
    clipboard.writeText(String(nome).slice(0, 80)); // para colar na busca da árvore do jogo
    const limpos = passos.slice(0, 40).map((c) => c.slice(-40).map((p) => ({ x: +p.x || 0, y: +p.y || 0, grande: !!p.grande }))).filter((c) => c.length);
    if (limpos.length) return comFoto((foto) => marcarNaArvore(foto, String(nome), limpos, Number.isInteger(alvo) && limpos[alvo] ? alvo : null));
  });
  ipcMain.handle('pedacoDaArvore', (_e, id, caminho) => comErro(() => calculo.pedacoDaArvore(+id, Array.isArray(caminho) ? caminho.map(Number) : undefined)));
  let lendoGuia = false;
  ipcMain.handle('guia', () => comErro(verGuiaSeguido));
  ipcMain.handle('seguir', () => comErro(async () => { // o link ou o código que você copiou
    if (lendoGuia) throw new Error('I am still reading the other page.');
    const texto = String(await clipboard.readText()).trim();
    if (!/^https?:\/\/\S+$/i.test(texto) && !/^[\w+/=\s-]{100,}$/.test(texto)) throw new Error('Copy the link of the build first (Ctrl+C on the address), then click again.');
    lendoGuia = true;
    try { const guia = await abrirGuia(texto), i = guia.etapas.findIndex((e) => e.id && texto.includes(e.id)); seguir({ guia, etapa: guia.etapas.length > 1 && i >= 0 ? i : null }); } finally { lendoGuia = false; }
    return {};
  }));
  ipcMain.handle('etapaDoGuia', (_e, i) => comErro(() => { const s = guiaSeguido(); if (s) seguir({ ...s, etapa: Number.isInteger(i) && s.guia.etapas[i] ? i : null }); return {}; }));
  ipcMain.handle('pararGuia', () => comErro(() => { seguir(null); return {}; }));
  ipcMain.handle('precoDoGuia', (_e, qual, lugar) => comErro(() => precoDoGuia(+qual, String(lugar))));
  ipcMain.on('abrirGuia', () => { const l = guiaSeguido()?.guia.link; if (/^https:\/\//.test(l || '')) shell.openExternal(l); });
  // "Estou usando este item": entra na cópia de trabalho da build, sem mudar o arquivo do Path of Building
  ipcMain.handle('vestir', (_e, lugar, qual) => comErro(async () => { if (copiado?.vez !== qual) throw new Error('Copy the item again.'); await calculo.vestir(String(lugar), copiado.texto, copiado.nome); return {}; }));
  ipcMain.handle('tirar', (_e, lugar) => comErro(async () => { await calculo.tirar(String(lugar)); return {}; }));
  ipcMain.handle('abrirPob', () => comErro(async () => {
    const pasta = calculoMod.acharPob(cfg().pob.pasta), exe = pasta && ['Path of Building-PoE2.exe', 'Path of Building.exe'].map((x) => path.join(pasta, x)).find((x) => fs.existsSync(x));
    if (!exe) throw new Error('Path of Building (PoE2) folder not found. Choose it in Settings.');
    const falha = await shell.openPath(exe); if (falha) throw new Error(falha);
    return {};
  }));
  let pararBuild = false;
  ipcMain.handle('melhoriasBuild', (_e, lugares, regras) => comErro(async () => {
    const { objetivo, nivel, semPerderVida, moeda, build } = regras, porItem = build.modo === 'cada';
    pararBuild = false;
    config.mudar({ melhorias: { objetivo, nivel: +nivel || 0, moeda, semPerderVida: !!semPerderVida, build } });
    return melhorias.procurarBuild({
      objetivo, nivel: +nivel || 0, moeda, semPerderVida: !!semPerderVida, total: porItem ? 0 : +build.total[moeda] || 0,
      lugares: lugares.map(String).map((lugar) => ({ lugar, limite: porItem ? +(build.cada[lugar]?.[moeda] ?? regras.precos[moeda]) || 0 : 0, prioridade: cfg().melhorias.prioridades[lugar] || null })),
    }, { andou: (p) => mandar('construindo', p), aviso: (s) => mandar('construindo', { espera: s }), parou: () => pararBuild });
  }));
  ipcMain.handle('todosOsLugares', (_e, { objetivo, precos, moeda }) => comErro(() => {
    if (!['chaos', 'exalted', 'divine'].includes(moeda) || !['dano', 'vida', 'ambos'].includes(objetivo)) throw new Error('unknown choice');
    pararBuild = false;
    config.mudar({ melhorias: { moeda, precos, objetivo } });
    return melhorias.procurarTodos({ objetivo, moeda, preco: +precos[moeda] || 0 }, { andou: (p) => mandar('construindo', p), aviso: (s) => mandar('construindo', { espera: s }), parou: () => pararBuild });
  }));
  ipcMain.on('copiarNome', (_e, nome) => clipboard.writeText(String(nome).slice(0, 80))); // para procurar na troca de moedas do jogo
  ipcMain.on('pararBuild', () => { pararBuild = true; });
  ipcMain.handle('abrirItem', (_e, id) => comErro(async () => { await shell.openExternal(await melhorias.linkDoItem(String(id), espera)); return {}; }));
  ipcMain.handle('mais', () => comErro(() => melhorias.mais(espera)));
  ipcMain.handle('tabela', async (_e, tipo) => { try { return await mercado.tabelaDe(String(tipo)); } catch (e) { return { erro: e.message }; } });
  ipcMain.handle('ajustes', async () => (olharNovidade(), {
    config: cfg(), idioma: idioma(), atualizacao: atualizador.estado(), novidade: novidade.estado(), builds: calculo.listarBuilds().slice(0, 100), importadas: calculoMod.listarBuilds(IMPORTADAS), distros: process.platform === 'win32' ? await calculoMod.distros() : [],
    pob: calculoMod.acharPob(cfg().pob.pasta), ligas: await mercado.ligas().catch(() => []), log: registro?.arquivo || null, calculo: calculo.estado(), versao: app.getVersion(),
  }));
  ipcMain.handle('salvar', (_e, parte) => {
    const motor = () => JSON.stringify([cfg().pob.ligado, cfg().pob.pasta, cfg().pob.distro]), antes = motor(), build = cfg().pob.build; // trocar só a build não fecha o motor
    config.mudar(parte);
    if (parte.log !== undefined) { registro = null; abrirRegistro(); }
    if (motor() !== antes) calculo.desligar();
    else if (cfg().pob.build !== build && calculo.ligado()) calculo.garantirBuild().catch(() => {});
    if (parte.idioma !== undefined) { usarIdioma(idioma()); menuDoTray(); ajustes?.setTitle(`${NOME} · ${T('Settings')}`); }
    if (parte.pob?.atualizar) atualizador.verificar();
    if (parte.liga !== undefined) { mercado.esquecer(); melhorias.esquecer(); }
    painel.webContents.setZoomFactor(cfg().painel.zoom);
    encaixar(); mandarTudo();
    return cfg();
  });
  ipcMain.handle('importar', async (_e, texto, nome) => {
    try {
      const b = await importar(texto, { fetch: (u) => net.fetch(u, { headers: { 'User-Agent': `MyPoE2Overlay/${app.getVersion()}` } }), pasta: IMPORTADAS, nome });
      config.mudar({ pob: { build: b.arquivo, ligado: true } }); mandarTudo();
      return b;
    } catch (e) { log(`importar: ${e.message}`); return { erro: e.message }; }
  });
  ipcMain.handle('atualizarPob', (_e, instalar) => atualizador.verificar({ instalar: !!instalar, insistir: true }));
  ipcMain.handle('versaoNova', (_e, instalar) => (instalar ? instalarVersao() : novidade.verificar()));
  ipcMain.handle('escolher', (_e, tipo) => {
    const r = dialog.showOpenDialogSync(ajustes, tipo === 'pasta' ? { properties: ['openDirectory'] } : { properties: ['openFile'], filters: [{ name: tipo === 'log' ? 'Client.txt' : 'Path of Building', extensions: [tipo === 'log' ? 'txt' : 'xml'] }] });
    return r?.[0] || null;
  });
  // primeiros passos: o que falta instalar. "de novo" tenta abrir o calculador depois de instalar
  ipcMain.handle('preparo', (_e, deNovo) => comErro(async () => {
    const p = calculo.preparo();
    if (deNovo && p.pob) await calculo.garantirBuild();
    return p;
  }));
  ipcMain.on('baixarPob', () => shell.openExternal('https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest'));
  ipcMain.handle('testarPob', async () => { try { const b = await calculo.garantirBuild(); return b ? { ok: true, nome: b.nome, ...b.resumo } : { erro: 'No saved build found. Save your build in Path of Building first.' }; } catch (e) { return { erro: e.message }; } });
}

function iniciar() {
  try { fs.rmSync(path.join(DADOS, 'overlay.log'), { force: true }); } catch {}
  mercado = mercadoMod.criar({ fetch: (u, o) => net.fetch(u, o), pasta: CACHE, versao: app.getVersion(), config: cfg, log });
  calculo = calculoMod.criar({ config: cfg, pastaMotor: path.join(__dirname, 'motor-pob'), pastaBuilds: path.join(app.getPath('documents'), 'Path of Building (PoE2)', 'Builds'), aoMudar: (e) => { if (e.erro) log(`calculo: ${e.erro}`); if (e.fase === 'lendo-build') melhorias.esquecer(); mandar('calculo', e); }, log, trocas: trocasMod.criar(path.join(DADOS, 'trocas.json')),
    noJogo: (b) => campanha?.nivelDe(b) });
  setInterval(() => { if (cfg().pob.ligado && calculo.ligado() && !['lendo-build', 'abrindo'].includes(calculo.estado().fase)) calculo.garantirBuild().catch(() => {}); }, 5000); // salvou de novo no Path of Building ou subiu de nível: relê sozinho
  melhorias = melhoriasMod.criar({ mercado, calculo, destaque: calculoMod.destaque, log });
  atualizador = atualizarMod.criar({
    fetch: (u) => net.fetch(u, { cache: 'no-store', headers: { 'User-Agent': `MyPoE2Overlay/${app.getVersion()}` } }), pob: () => calculoMod.acharPob(cfg().pob.pasta), pasta: path.join(DADOS, 'path-of-building'), log,
    testar: async () => { if (!cfg().pob.ligado) throw new Error('off'); if (!await calculo.garantirBuild()) await calculo.ligar(); },
    desligar: async () => { calculo.desligar(); await dormir(800); calculo.desligar(); }, // demora um pouco para soltar os arquivos
    aoMudar: (e) => { if (ajustes) ajustes.webContents.send('atualizacao', e); if (['atualizado', 'desfeito'].includes(e.fase)) { log(e.texto); aviso(e.texto); } },
  });
  novidade = versaoMod.criar({
    fetch: (u) => net.fetch(u, { cache: 'no-store', headers: { 'User-Agent': `MyPoE2Overlay/${app.getVersion()}` } }), repositorio: require('./package.json').repositorio, instalada: app.getVersion(), electron: process.versions.electron,
    raiz: __dirname, dados: DADOS, desligar: async () => { calculo.desligar(); await dormir(800); }, reiniciar, log,
    aoMudar: (e) => { mandar('novidade', e); if (ajustes) ajustes.webContents.send('novidade', e); },
  });
  try { atualizador.recuperar(); } catch (e) { log(`atualizar: ${e.message}`); }
  campanha = campanhaMod.criar({ dados: JSON.parse(fs.readFileSync(path.join(__dirname, 'dados', 'campanha.json'), 'utf8')), arquivoProgresso: path.join(DADOS, 'progresso.json'), marcas: marcasDasBuilds });
  usarIdioma(idioma());
  ligarPedidos(); criarJanelas(); criarTray();
  win.on('pronto', (e) => { temLeitor = e.leitor; if (!e.leitor) aviso('Windows has no English text reader. Add English (United States) in Settings > Time & language.'); });
  win.on('exe', (e) => { exeDoJogo = e.caminho; abrirRegistro(); });
  win.on('erro', (m) => log(`windows: ${m}`));
  win.on('copia', () => itemCopiado().catch((e) => log(`copia: ${e.message}`)));
  win.on('frente', (e) => {
    naFrente = e.jogo;
    if (naFrente) {
      mercado.moedas().catch(() => {}); // deixa os preços prontos para o primeiro Ctrl+C
      if (cfg().pob.ligado && calculo.estado().fase === 'parado') calculo.garantirBuild().catch(() => {});
    } else { esconderEtiquetas(); saiuEm = Date.now(); }
    atualizarTeclas(); atualizarVisibilidade(); mandar('jogo', naFrente);
  });
  if (process.platform === 'win32') win.abrir();
  setInterval(lerRegistro, 700);
  setInterval(atualizarVisibilidade, 1000);
  setInterval(olharVersao, 20000);
  // 10 minutos longe do jogo: fecha o Path of Building para devolver a memória (volta em poucos segundos)
  setInterval(() => { if (!naFrente && Date.now() - saiuEm > 600000 && calculo.ligado()) calculo.desligar(); }, 30000);
  // Path of Building em dia: olha ao abrir e a cada 6 horas; se ele estava aberto ou sem internet, tenta de novo antes
  const cuidarDoPob = () => { const { fase, em = 0 } = atualizador.estado(), min = { nada: 0, esperando: 10, erro: 60 }[fase] ?? 360; if (cfg().pob.atualizar && !atualizador.ocupado() && Date.now() - em >= min * 60000) atualizador.verificar(); };
  setTimeout(cuidarDoPob, 15000);
  setInterval(cuidarDoPob, 60000);
  // versão nova do overlay: só olha e avisa, ao abrir, a cada hora e ao abrir os Ajustes
  olharNovidade = () => { if (cfg().avisarVersao && novidade.ligado && !novidade.ocupado() && Date.now() - (novidade.estado().em || 0) > 60000) novidade.verificar(); };
  setTimeout(olharNovidade, 20000);
  setInterval(olharNovidade, 3600000);
  // o painel abriu e ficou de pé: se acabou de ser atualizado, a versão nova está aprovada
  const aprovar = () => setTimeout(() => { try { if (funcionou(DADOS)) aviso(`The overlay was updated to version ${app.getVersion()}.`); } catch (e) { log(`versao: ${e.message}`); } }, 5000);
  if (painel.webContents.isLoading()) painel.webContents.once('did-finish-load', aprovar); else aprovar();
  atualizarVisibilidade();
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if ((versaoNoDisco() || app.getVersion()) !== app.getVersion()) { reiniciar(); return; }
    visivel = true; mostrarAte = Date.now() + 30000; atualizarVisibilidade(); abrirAjustes(); });
  app.on('web-contents-created', (_e, c) => { c.on('will-navigate', (e) => { let casa = ''; try { casa = new URL(e.url).hostname; } catch {} if (!(paginasDeGuia.has(c.id) && /(^|\.)(mobalytics\.gg|poe\.ninja)$/.test(casa))) e.preventDefault(); }); c.on('destroyed', () => paginasDeGuia.delete(c.id)); c.setWindowOpenHandler(() => ({ action: 'deny' })); });
  app.on('window-all-closed', () => {});
  app.on('will-quit', () => { globalShortcut.unregisterAll(); win.fechar(); calculo?.desligar(); });
  app.whenReady().then(iniciar).catch((e) => { // não abriu: se foi por causa de uma atualização, volta para a versão anterior
    log(`inicio: ${e.stack || e.message}`);
    if (desistir(DADOS, __dirname)) { app.relaunch(); app.exit(0); } else throw e;
  });
}
