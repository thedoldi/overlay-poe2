'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const { criar, empacotar, abrirPacote, maisNova, PACOTE } = require('../nucleo/versao.js');
const volta = require('../nucleo/voltar.js');
const REPO = 'alguem/overlay', URL_PACOTE = `https://github.com/${REPO}/releases/download/v1.1.0/${PACOTE}`;
const arquivos = (v) => ({ 'package.json': JSON.stringify({ version: v }), 'inicio.js': `i${v}`, 'main.js': `m${v}`, 'nucleo/voltar.js': 'igual' });
const pacote = (v, mais = {}, electron = '45.1.0', dentro = v) => empacotar(v, electron, Object.entries({ ...arquivos(dentro), ...mais }).map(([n, c]) => [n, Buffer.from(c)]));

function montar({ zip = pacote('1.1.0', { 'telas/nova.js': 'n' }), tag = 'v1.1.0', digest, asset = {}, ...mais } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ver-')), raiz = path.join(base, 'app'), dados = path.join(base, 'dados'), pedidos = [];
  fs.mkdirSync(dados);
  for (const [n, c] of Object.entries({ ...arquivos('1.0.0'), 'meu.txt': 'meu' })) { fs.mkdirSync(path.dirname(path.join(raiz, n)), { recursive: true }); fs.writeFileSync(path.join(raiz, n), c); }
  fs.writeFileSync(path.join(dados, 'config.json'), 'minhas opções');
  let reinicios = 0;
  const fetch = async (u) => {
    pedidos.push(u);
    const corpo = u === URL_PACOTE ? zip : tag && JSON.stringify({ tag_name: tag, assets: [{ name: PACOTE, size: zip.length, digest: digest ?? `sha256:${crypto.createHash('sha256').update(zip).digest('hex')}`, browser_download_url: URL_PACOTE, ...asset }] });
    return corpo ? { ok: true, status: 200, arrayBuffer: async () => Buffer.from(corpo) } : { ok: false, status: 404 };
  };
  const v = criar({ fetch, repositorio: REPO, instalada: '1.0.0', electron: '45.8.2', raiz, dados, reiniciar: () => { reinicios++; }, ...mais });
  const foto = () => Object.fromEntries(fs.readdirSync(raiz, { recursive: true, withFileTypes: true }).filter((x) => x.isFile()).map((x) => [path.relative(raiz, path.join(x.parentPath, x.name)).replace(/\\/g, '/'), fs.readFileSync(path.join(x.parentPath, x.name), 'utf8')]));
  return { v, raiz, dados, foto, pedidos, reinicios: () => reinicios, L: volta.lugares(dados) };
}

test('versão: só avisa; com o clique instala, reinicia e guarda a anterior', async () => {
  const m = montar(), antes = m.foto();
  assert.equal((await m.v.verificar()).fase, 'disponivel'); assert.deepEqual(m.foto(), antes); assert.equal(m.pedidos.length, 1);
  assert.equal((await m.v.instalar()).fase, 'instalada'); assert.equal(m.reinicios(), 1);
  assert.deepEqual(m.foto(), { ...arquivos('1.1.0'), 'telas/nova.js': 'n', 'meu.txt': 'meu' });
  assert.equal(fs.readFileSync(path.join(m.dados, 'config.json'), 'utf8'), 'minhas opções');
  assert.equal(volta.aoAbrir(m.dados, m.raiz), null); assert.equal(volta.funcionou(m.dados), true); assert.equal(volta.funcionou(m.dados), false);
  for (let i = 0; i < 4; i++) assert.equal(volta.aoAbrir(m.dados, m.raiz), null);
  assert.equal(m.foto()['main.js'], 'm1.1.0');
});
test('versão: a nova não abre, a anterior volta e não é oferecida como novidade', async () => {
  for (const jeito of ['trava', 'erro']) {
    const m = montar(), antes = m.foto();
    await m.v.instalar();
    if (jeito === 'erro') assert.equal(volta.desistir(m.dados, m.raiz), true);
    else assert.deepEqual([1, 2, 3].map(() => volta.aoAbrir(m.dados, m.raiz)), [null, null, 'defeito']);
    assert.deepEqual(m.foto(), antes); assert.equal(volta.aoAbrir(m.dados, m.raiz), null);
    assert.equal((await m.v.verificar()).fase, 'recusada');
  }
});
test('versão: PC desligado no meio da troca volta tudo ao abrir', async () => {
  const m = montar(), antes = m.foto(), nomes = Object.keys(arquivos(''));
  for (const n of nomes) volta.gravar(path.join(m.L.ANTES, n), antes[n]);
  volta.gravar(m.L.DIARIO, JSON.stringify({ raiz: m.raiz, de: '1.0.0', para: '1.1.0', guardados: nomes, novos: ['telas/nova.js'] }));
  volta.gravar(path.join(m.raiz, 'main.js'), 'm1.1.0'); volta.gravar(path.join(m.raiz, 'telas/nova.js'), 'n');
  assert.equal(volta.aoAbrir(m.dados, m.raiz), 'interrompida'); assert.deepEqual(m.foto(), antes); assert.equal(volta.aoAbrir(m.dados, m.raiz), null);
});
test('versão: erro ao gravar um arquivo desfaz na hora', async () => {
  const m = montar({ zip: pacote('1.1.0', { 'meu.txt/x.js': 'x' }) }), antes = m.foto(); // meu.txt é um arquivo, então a pasta não pode ser criada
  assert.equal((await m.v.instalar()).fase, 'erro'); assert.deepEqual(m.foto(), antes); assert.equal(m.reinicios(), 0); assert.equal(volta.aoAbrir(m.dados, m.raiz), null);
});
test('versão: pacote estragado, trocado ou com nome perigoso não muda nada', async () => {
  for (const o of [{ digest: `sha256:${'0'.repeat(64)}` }, { zip: Buffer.from('lixo') }, { zip: pacote('1.1.0', { '../fora.js': 'x' }) }, { zip: pacote('1.2.0') }, { zip: pacote('1.1.0', {}, '45.1.0', '1.0.9') }]) {
    const m = montar(o), antes = m.foto(), e = await m.v.instalar();
    assert.equal(e.fase, 'erro'); assert.match(e.erro, /damaged/); assert.deepEqual(m.foto(), antes); assert.equal(m.reinicios(), 0);
  }
  assert.throws(() => abrirPacote(empacotar('1.1.0', '45', [['main.js', Buffer.from('x')]]), '1.1.0'), /damaged/);
});
test('versão: pede o download completo quando o pacote não serve', async () => {
  for (const o of [{ digest: '' }, { asset: { browser_download_url: 'https://example.com/x' } }, { asset: { name: 'outro.zip' } }, { zip: pacote('1.1.0', {}, '46.0.0') }]) {
    const m = montar(o), antes = m.foto(), e = await m.v.instalar();
    assert.equal(e.fase, 'completa'); assert.deepEqual(m.foto(), antes); assert.equal(m.v.pagina(), `https://github.com/${REPO}/releases/latest`);
  }
});
test('versão: em dia, sem lançamento, mais velha ou sem repositório', async () => {
  for (const tag of ['v1.0.0', '0.9.9', 'teste']) assert.match((await montar({ tag }).v.verificar()).texto, /up to date. Checked at \d+:\d\d/, tag);
  assert.equal((await montar({ tag: null }).v.verificar()).fase, 'sem-versao');
  for (const status of [403, 500]) assert.match((await montar({ fetch: async () => ({ ok: false, status }) }).v.verificar()).texto, /failed: .*HTTP/); // erro nunca aparece como "em dia"
  const m = montar({ repositorio: '' }); assert.equal((await m.v.verificar()).fase, 'desligado'); assert.equal((await m.v.instalar()).fase, 'desligado'); assert.equal(m.pedidos.length, 0);
  assert.ok(maisNova('v0.12.0', '0.9.0') && !maisNova('0.9.0', '0.12.0'));
});
