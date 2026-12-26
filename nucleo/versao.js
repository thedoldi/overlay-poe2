// Atualiza o próprio overlay pelos lançamentos (releases) do GitHub. Só olha sozinho; para instalar, o usuário clica.
// O endereço do repositório fica em package.json ("repositorio": "dono/nome"). Vazio = atualizador desligado.
// Cada lançamento traz um pacote pequeno, só com o código (ferramentas/empacotar.js). Ele é baixado inteiro e conferido antes de
// mexer em qualquer coisa, e a versão anterior fica guardada. Se a nova não abrir, inicio.js volta para ela sozinho.
// Builds e opções não ficam na pasta do programa e não são tocadas.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { nomeSeguro } = require('./atualizar.js');
const { lugares, gravar, voltar } = require('./voltar.js');

const PACOTE = 'overlay-codigo.json.gz', MAIOR = 60e6;
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const NUMERO = /^v?(\d+)\.(\d+)\.(\d+)$/;
function maisNova(a, b) { // a é mais nova que b?
  const x = NUMERO.exec(a), y = NUMERO.exec(b);
  if (!x || !y) return false;
  for (let i = 1; i < 4; i++) if (+x[i] !== +y[i]) return +x[i] > +y[i];
  return false;
}

function empacotar(versao, electron, arquivos) { // arquivos: [[nome, Buffer]]
  return zlib.gzipSync(JSON.stringify({ versao, electron, arquivos: arquivos.map(([nome, b]) => ({ nome, sha256: sha256(b), b64: b.toString('base64') })) }), { level: 9 });
}
function abrirPacote(buffer, versao) {
  let p;
  try { p = JSON.parse(zlib.gunzipSync(buffer, { maxOutputLength: MAIOR * 3 }).toString('utf8')); } catch { throw new Error('The downloaded update is damaged. Nothing was changed.'); }
  const arquivos = (Array.isArray(p?.arquivos) ? p.arquivos : []).map((f) => ({ nome: String(f.nome), conteudo: Buffer.from(String(f.b64), 'base64'), sha256: f.sha256 }));
  const nomes = new Set(arquivos.map((f) => f.nome.toLowerCase())), pacote = arquivos.find((f) => f.nome === 'package.json');
  const certo = p?.versao === versao && nomes.size === arquivos.length && ['package.json', 'inicio.js', 'main.js', 'nucleo/voltar.js'].every((n) => nomes.has(n))
    && arquivos.every((f) => nomeSeguro(f.nome) && !f.nome.includes('\\') && sha256(f.conteudo) === f.sha256) && JSON.parse(pacote.conteudo.toString('utf8')).version === versao;
  if (!certo) throw new Error('The downloaded update is damaged. Nothing was changed.');
  return { electron: String(p.electron || ''), arquivos };
}

const hora = () => { const d = new Date(); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const frase = (e) => ({
  verificando: 'Looking for a new version of the overlay…', 'em-dia': `The overlay ${e.instalada} is up to date. Checked at ${hora()}.`, 'sem-versao': `No version has been published yet. Checked at ${hora()}.`, disponivel: `Version ${e.nova} of the overlay is available (you have ${e.instalada}).`,
  recusada: `Version ${e.nova} did not open here, so ${e.instalada} was put back.`, completa: `Version ${e.nova} needs the full download. Your settings and builds stay.`,
  baixando: `Downloading version ${e.nova}…`, trocando: `Installing version ${e.nova}…`, instalada: `Version ${e.nova} is installed. Restarting…`, erro: `Update check failed: ${e.erro}`,
})[e.fase] || '';

// raiz = pasta do código; dados = pasta das opções; desligar() = solta os arquivos em uso; reiniciar() = abre a versão nova
function criar({ fetch, repositorio, instalada, electron, raiz, dados, desligar = async () => {}, reiniciar = () => {}, aoMudar = () => {}, log = () => {} }) {
  const valido = /^[\w-]+\/[\w.-]+$/.test(repositorio || ''), L = lugares(dados);
  let estado = { fase: valido ? 'nada' : 'desligado', texto: '' }, achada = null, rodando = null;
  const mudar = (e) => { estado = { ...e, texto: frase(e), em: Date.now() }; aoMudar(estado); return estado; };
  const falha = (e) => { log(`versao: ${e.stack || e.message}`); return mudar({ fase: 'erro', erro: e.message, instalada }); };
  const uma = (f) => (valido ? (rodando ||= f().catch(falha).finally(() => { rodando = null; })) : Promise.resolve(estado));
  const pedir = async (url) => {
    const r = await fetch(url).catch((e) => { throw new Error(`Download failed (${e.message}).`); });
    if (r.status === 404 && url.includes('/releases/latest')) return null; // ainda não há nenhum lançamento
    if (!r.ok) throw new Error(`Download failed (HTTP ${r.status}).`);
    return Buffer.from(await r.arrayBuffer());
  };

  async function olhar() {
    mudar({ ...estado, fase: 'verificando' });
    const b = await pedir(`https://api.github.com/repos/${repositorio}/releases/latest`), r = b && JSON.parse(b.toString('utf8'));
    achada = null;
    if (!r) return mudar({ fase: 'sem-versao', instalada });
    if (r.draft || r.prerelease || !maisNova(r.tag_name, instalada)) return mudar({ fase: 'em-dia', instalada });
    const nova = r.tag_name.replace(/^v/, ''), a = (r.assets || []).find((x) => x.name === PACOTE), hash = /^sha256:([0-9a-f]{64})$/.exec(a?.digest || '')?.[1];
    const serve = a && hash && a.size <= MAIOR && String(a.browser_download_url).toLowerCase().startsWith(`https://github.com/${repositorio}/releases/download/`.toLowerCase());
    achada = { nova, url: serve ? a.browser_download_url : null, hash, pagina: `https://github.com/${repositorio}/releases/latest` };
    if (!serve) return mudar({ fase: 'completa', nova, instalada });
    const recusada = fs.existsSync(L.RECUSADA) && fs.readFileSync(L.RECUSADA, 'utf8') === nova;
    return mudar({ fase: recusada ? 'recusada' : 'disponivel', nova, instalada });
  }

  async function trocar() {
    const { nova, url, hash } = achada, v = { nova, instalada };
    mudar({ fase: 'baixando', ...v });
    const b = await pedir(url);
    if (!b || sha256(b) !== hash) throw new Error('The downloaded update is damaged. Nothing was changed.');
    const p = abrirPacote(b, nova);
    if (p.electron.split('.')[0] !== electron.split('.')[0]) return mudar({ fase: 'completa', ...v }); // o programa em volta do código também mudou
    const mudou = p.arquivos.filter((f) => { try { return !fs.readFileSync(path.join(raiz, f.nome)).equals(f.conteudo); } catch { return true; } });
    const disco = fs.statfsSync(dados);
    if (disco.bavail * disco.bsize < 100e6) throw new Error('Not enough free disk space for the update.');
    mudar({ fase: 'trocando', ...v });
    await desligar();
    const existe = (n) => fs.existsSync(path.join(raiz, n)), guardados = mudou.map((f) => f.nome).filter(existe), novos = mudou.map((f) => f.nome).filter((n) => !guardados.includes(n));
    fs.rmSync(L.ANTES, { recursive: true, force: true });
    for (const n of guardados) gravar(path.join(L.ANTES, n), fs.readFileSync(path.join(raiz, n)));
    const d = { raiz, de: instalada, para: nova, guardados, novos };
    gravar(L.DIARIO, JSON.stringify(d));
    try {
      for (const f of mudou.sort((x, y) => (x.nome === 'package.json') - (y.nome === 'package.json'))) gravar(path.join(raiz, f.nome), f.conteudo);
      gravar(L.TESTE, JSON.stringify(d)); // a versão nova apaga isto quando abre direito
    } catch (e) { voltar(dados, d); throw new Error(`The new version could not be installed, so nothing was changed: ${e.message}`); }
    fs.rmSync(L.DIARIO, { force: true }); fs.rmSync(L.RECUSADA, { force: true });
    mudar({ fase: 'instalada', ...v });
    reiniciar();
    return estado;
  }
  return {
    ligado: valido, estado: () => estado, ocupado: () => !!rodando, pagina: () => achada?.pagina || null,
    verificar: () => uma(olhar),
    instalar: () => uma(async () => { if (!achada?.url) await olhar(); return achada?.url ? trocar() : estado; }),
  };
}
module.exports = { criar, empacotar, abrirPacote, maisNova, PACOTE };
