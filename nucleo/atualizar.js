// Mantém o Path of Building instalado em dia, do mesmo jeito que o atualizador dele: compara o manifest.xml instalado com o
// oficial no GitHub, baixa só o que mudou e confere cada arquivo pelo sha1. A diferença é que guarda o que vai trocar: se
// algo falhar, ou se o calculador parar de funcionar com a versão nova, volta tudo como estava.
// Só mexe em arquivos listados no manifesto. As builds e as opções do usuário ficam em Documentos e não são tocadas.
'use strict';
const { execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const OFICIAL = 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/';
const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex');
const semXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const confere = (b, certo) => sha1(b) === certo || sha1(Buffer.from(b.toString('latin1').replace(/\n/g, '\r\n'), 'latin1')) === certo; // o manifesto pode ter sido feito com fim de linha do Windows

function lerManifesto(xml) {
  const m = { versao: null, plataforma: null, ramo: null, fontes: [], arquivos: new Map() };
  if (!/<PoBVersion>/.test(xml)) return null;
  for (const [, tipo, resto] of xml.matchAll(/<(Version|Source|File)\s([^>]*?)\/?>/g)) {
    const a = Object.fromEntries([...resto.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, k, d, s]) => [k, semXml(d ?? s)]));
    if (tipo === 'Version') Object.assign(m, { versao: a.number, plataforma: a.platform, ramo: a.branch });
    else if (tipo === 'Source') m.fontes.push({ parte: a.part, plataforma: a.platform, url: a.url });
    else if (a.name) { const nome = a.name.replace(/\{space\}/g, ' '); m.arquivos.set(nome, { nome, original: a.name, parte: a.part, plataforma: a.platform, sha1: a.sha1 }); }
  }
  return m.versao && m.arquivos.size ? m : null;
}
// nomes vindos da internet: nada que saia da pasta do Path of Building
const nomeSeguro = (n) => !/^[\\/]|[:*?"<>|\0]|(^|[\\/])\.\.?([\\/]|$)/.test(n) && n.length < 200;
const maisVelha = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };

function abertoNoWindows() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  return new Promise((ok, falha) => execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 15000, maxBuffer: 1 << 24 }, (e, saida) => {
    if (e) falha(new Error('Could not check if Path of Building is open.')); else ok(/^"Path.{0,8}of.{0,8}Building/im.test(saida));
  }));
}

const frase = (e) => ({
  verificando: 'Checking for a Path of Building update…', 'em-dia': `Path of Building ${e.instalada} is up to date.`, disponivel: `Path of Building ${e.nova} is available (you have ${e.instalada}).`,
  esperando: `Close Path of Building to update it to ${e.nova} (you have ${e.instalada}).`, baixando: `Downloading Path of Building ${e.nova}: ${e.feitos} of ${e.total} files`, trocando: `Installing Path of Building ${e.nova}…`,
  atualizado: `Path of Building was updated from ${e.anterior} to ${e.instalada}.${e.testado ? ' The calculator still works.' : ''}`, desfeito: `The update to ${e.nova} failed, so Path of Building ${e.instalada} was put back: ${e.erro}`,
  recusada: `Path of Building ${e.nova} did not work here before, so ${e.instalada} was kept.`, erro: `Update check failed: ${e.erro}`,
})[e.fase] || '';

// fetch(url), pob() = pasta instalada, pasta = onde guardar as cópias, testar() = o calculador funciona?, desligar() = fecha o calculador
function criar({ fetch, pob, pasta, testar, desligar, aberto = abertoNoWindows, aoMudar = () => {}, log = () => {} }) {
  const BAIXADOS = path.join(pasta, 'baixados'), ANTES = path.join(pasta, 'anterior'), DIARIO = path.join(pasta, 'trocando.json'), RECUSADA = path.join(pasta, 'recusada.txt');
  let estado = { fase: 'nada' }, rodando = null;
  const mudar = (e) => { estado = { ...e, texto: frase(e), em: Date.now() }; aoMudar(estado); };
  const existe = (p) => fs.existsSync(p), apagar = (p) => fs.rmSync(p, { recursive: true, force: true });
  const mover = (de, para) => { fs.mkdirSync(path.dirname(para), { recursive: true }); fs.copyFileSync(de, para); };

  async function baixar(url) {
    for (let i = 1; ; i++) {
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return Buffer.from(await r.arrayBuffer());
      } catch (e) { if (i === 3) throw new Error(`Download failed (${e.message}).`); await new Promise((r) => setTimeout(r, i * 500)); }
    }
  }

  async function comparar() {
    const raiz = pob();
    if (!raiz) throw new Error('Path of Building was not found on this PC.');
    const arq = path.join(raiz, 'manifest.xml'), local = existe(arq) ? lerManifesto(fs.readFileSync(arq, 'utf8')) : null;
    // sem ramo é uma cópia do código-fonte, que o próprio Path of Building também não atualiza
    if (!local?.ramo || !/^[\w.-]+$/.test(local.ramo) || !existe(path.join(raiz, 'Launch.lua'))) throw new Error('This Path of Building folder cannot be updated from here.');
    const texto = (await baixar(`${OFICIAL}${local.ramo}/manifest.xml`)).toString('utf8'), novo = lerManifesto(texto);
    if (!novo) throw new Error('The official update list could not be read.');
    const serve = [...novo.arquivos.values()].filter((f) => !f.plataforma || f.plataforma === local.plataforma), nomes = new Set(serve.map((f) => f.nome));
    if (serve.some((f) => !nomeSeguro(f.nome) || !/^[0-9a-f]{40}$/.test(f.sha1 || ''))) throw new Error('The official update list could not be read.');
    const velha = maisVelha(novo.versao, local.versao);
    const trocar = velha ? [] : serve.filter((f) => local.arquivos.get(f.nome)?.sha1 !== f.sha1 || !existe(path.join(raiz, f.nome)));
    const tirar = velha ? [] : [...local.arquivos.values()].filter((f) => !nomes.has(f.nome) && nomeSeguro(f.nome) && existe(path.join(raiz, f.nome)));
    const url = (f) => {
      const s = novo.fontes.find((x) => x.parte === f.parte && x.plataforma === local.plataforma) || novo.fontes.find((x) => x.parte === f.parte && !x.plataforma) || novo.fontes.find((x) => x.parte === f.parte);
      if (!s?.url.startsWith(`${OFICIAL}{branch}/`) || !s.url.endsWith('/')) throw new Error('This update has a new format. Open Path of Building and update it there.');
      return s.url.replace('{branch}', local.ramo) + f.original.split('/').map(encodeURIComponent).join('/');
    };
    const manifesto = texto.replace(/<Version\s[^>]*>/, `<Version number="${novo.versao}" platform="${local.plataforma || 'win32'}" branch="${local.ramo}" />`);
    return { raiz, instalada: local.versao, nova: novo.versao, trocar, tirar, url, manifesto, marca: sha1(texto) };
  }

  function voltar() { // usa o diário: serve também se o PC desligou no meio da troca
    if (!existe(DIARIO)) return false;
    const d = JSON.parse(fs.readFileSync(DIARIO, 'utf8'));
    for (const n of d.guardados) mover(path.join(ANTES, n), path.join(d.raiz, n));
    for (const n of d.novos) fs.rmSync(path.join(d.raiz, n), { force: true });
    fs.rmSync(DIARIO, { force: true });
    return true;
  }

  async function atualizar(c) {
    const versoes = { instalada: c.instalada, nova: c.nova }, total = c.trocar.length;
    const parar = async () => { if (!await aberto()) return false; mudar({ fase: 'esperando', ...versoes }); return true; };
    if (await parar()) return;
    // baixa tudo antes de mexer na instalação; o que já veio numa tentativa anterior é aproveitado
    const guardado = (f) => path.join(BAIXADOS, f.sha1), fila = [...c.trocar];
    fs.mkdirSync(BAIXADOS, { recursive: true });
    let feitos = 0;
    mudar({ fase: 'baixando', ...versoes, feitos, total });
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let f = fila.shift(); f; f = fila.shift()) {
        if (!existe(guardado(f)) || !confere(fs.readFileSync(guardado(f)), f.sha1)) {
          const b = await baixar(c.url(f)).catch((e) => { fila.length = 0; throw e; });
          if (!confere(b, f.sha1)) { fila.length = 0; throw new Error('A downloaded file does not match the official list. Nothing was changed.'); }
          fs.writeFileSync(guardado(f), b);
        }
        if (++feitos % 20 === 0) mudar({ fase: 'baixando', ...versoes, feitos, total });
      }
    }));
    const tamanho = (p) => (existe(p) ? fs.statSync(p).size : 0), precisa = c.trocar.reduce((s, f) => s + tamanho(guardado(f)) + tamanho(path.join(c.raiz, f.nome)), 0);
    const disco = fs.statfsSync(c.raiz);
    if (disco.bavail * disco.bsize < precisa + 100e6) throw new Error('Not enough free disk space for the update.');
    const funcionava = await testar().then(() => true, () => false);
    if (await parar()) return; // pode ter sido aberto durante o download
    mudar({ fase: 'trocando', ...versoes });
    await desligar();
    const todos = [...c.trocar.map((f) => f.nome), ...c.tirar.map((f) => f.nome), 'manifest.xml'];
    const guardados = [...new Set(todos)].filter((n) => existe(path.join(c.raiz, n))), novos = c.trocar.map((f) => f.nome).filter((n) => !guardados.includes(n));
    apagar(ANTES);
    for (const n of guardados) mover(path.join(c.raiz, n), path.join(ANTES, n));
    fs.writeFileSync(DIARIO, JSON.stringify({ raiz: c.raiz, versao: c.instalada, guardados, novos }));
    let testado = false;
    try {
      for (const f of c.trocar) mover(guardado(f), path.join(c.raiz, f.nome));
      for (const f of c.tirar) fs.rmSync(path.join(c.raiz, f.nome), { force: true });
      fs.writeFileSync(path.join(c.raiz, 'manifest.xml'), c.manifesto);
      if (funcionava) { await testar(); testado = true; } // se já não funcionava antes, a culpa não é da versão nova
    } catch (e) {
      log(`atualizar: ${e.stack || e.message}`);
      await desligar();
      voltar();
      if (funcionava && !/^E(BUSY|PERM|ACCES|NOSPC)$/.test(e.code || '')) fs.writeFileSync(RECUSADA, c.marca); // não tenta sozinho a mesma versão
      mudar({ fase: 'desfeito', ...versoes, erro: e.message });
      return;
    }
    fs.rmSync(DIARIO, { force: true }); apagar(BAIXADOS); fs.rmSync(RECUSADA, { force: true });
    mudar({ fase: 'atualizado', instalada: c.nova, anterior: c.instalada, testado });
  }

  // instalar: false = só olha; insistir = o usuário pediu, então tenta de novo uma versão que já deu problema
  function verificar({ instalar = true, insistir = false } = {}) {
    rodando ||= (async () => {
      try {
        if (voltar()) log('atualizar: troca interrompida desfeita');
        mudar({ ...estado, fase: 'verificando' });
        const c = await comparar(), versoes = { instalada: c.instalada, nova: c.nova };
        if (!c.trocar.length && !c.tirar.length) mudar({ fase: 'em-dia', instalada: c.instalada });
        else if (!instalar) mudar({ fase: 'disponivel', ...versoes });
        else if (!insistir && existe(RECUSADA) && fs.readFileSync(RECUSADA, 'utf8') === c.marca) mudar({ fase: 'recusada', ...versoes });
        else await atualizar(c);
      } catch (e) { log(`atualizar: ${e.message}`); mudar({ fase: 'erro', erro: e.message }); }
      return estado;
    })().finally(() => { rodando = null; });
    return rodando;
  }
  return { verificar, estado: () => estado, ocupado: () => !!rodando, recuperar: voltar };
}
module.exports = { criar, lerManifesto, nomeSeguro };
