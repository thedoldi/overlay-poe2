'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const { criar, nomeSeguro } = require('../nucleo/atualizar.js');
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');
const RAIZ = 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/';
const manifesto = (versao, arquivos, extra = '') => `<?xml version='1.0'?>\n<PoBVersion>\n<Version number="${versao}" ${extra}/>\n<Source part="program" url="${RAIZ}{branch}/src/" />\n<Source part="runtime" platform="win32" url="${RAIZ}{branch}/runtime/" />\n${Object.entries(arquivos).map(([n, c]) => `<File name="${n}" part="${/dll|exe/.test(n) ? 'runtime' : 'program'}" sha1="${sha(c)}" />`).join('\n')}\n</PoBVersion>`;

function montar({ rede = {}, testar = async () => {}, ...mais } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'atz-')), pob = path.join(base, 'pob'), pasta = path.join(base, 'dados');
  const velho = { 'Launch.lua': 'v1', 'Data/a.lua': 'a1', 'Data/sai.lua': 'x', 'Path of Building.exe': 'exe' };
  const novo = { 'Launch.lua': 'v2', 'Data/a.lua': 'a1', 'Novo/b.lua': 'b\n', 'Path{space}of{space}Building.exe': 'exe2' };
  for (const [n, c] of Object.entries({ ...velho, 'manifest.xml': manifesto('1.0.0', velho, 'platform="win32" branch="master" '), 'minha.txt': 'meu' })) { fs.mkdirSync(path.dirname(path.join(pob, n)), { recursive: true }); fs.writeFileSync(path.join(pob, n), c); }
  const site = { 'master/manifest.xml': manifesto('1.1.0', { ...novo, 'Novo/b.lua': 'b\r\n' }), 'master/src/Launch.lua': 'v2', 'master/src/Novo/b.lua': 'b\n', 'master/runtime/Path%7Bspace%7Dof%7Bspace%7DBuilding.exe': 'exe2', ...rede };
  const pedidos = [];
  const fetch = async (u) => { pedidos.push(u); const c = site[u.replace(RAIZ, '')]; return c === undefined ? { ok: false, status: 404 } : { ok: true, arrayBuffer: async () => Buffer.from(c) }; };
  const a = criar({ fetch, pob: () => pob, pasta, testar, desligar: async () => {}, aberto: async () => false, ...mais });
  const foto = () => Object.fromEntries(fs.readdirSync(pob, { recursive: true, withFileTypes: true }).filter((x) => x.isFile()).map((x) => [path.relative(pob, path.join(x.parentPath, x.name)), fs.readFileSync(path.join(x.parentPath, x.name), 'utf8')]).sort());
  return { a, foto, pob, pasta, pedidos };
}

test('atualizar: troca só o que mudou e depois está em dia', async () => {
  const { a, foto, pedidos } = montar();
  const e = await a.verificar();
  assert.equal(e.fase, 'atualizado'); assert.equal(e.instalada, '1.1.0'); assert.equal(e.testado, true);
  const f = foto();
  assert.equal(f['Launch.lua'], 'v2'); assert.equal(f['Novo/b.lua'], 'b\n'); assert.equal(f['Path of Building.exe'], 'exe2'); assert.equal(f['minha.txt'], 'meu');
  assert.equal(f['Data/sai.lua'], undefined);
  assert.match(f['manifest.xml'], /number="1.1.0" platform="win32" branch="master"/);
  assert.equal(pedidos.length, 4);
  assert.equal((await a.verificar()).fase, 'em-dia');
});
test('atualizar: só olhar, ou Path of Building aberto, não muda nada', async () => {
  for (const [opcoes, extra, fase] of [[{ instalar: false }, {}, 'disponivel'], [{}, { aberto: async () => true }, 'esperando']]) {
    const m = montar(extra), antes = m.foto();
    const e = await m.a.verificar(opcoes);
    assert.equal(e.fase, fase); assert.equal(e.nova, '1.1.0'); assert.deepEqual(m.foto(), antes);
  }
});
test('atualizar: arquivo errado ou endereço fora do oficial não muda nada', async () => {
  for (const rede of [{ 'master/src/Launch.lua': 'outro' }, { 'master/manifest.xml': manifesto('1.1.0', { 'Launch.lua': 'v2' }).replaceAll(RAIZ, 'https://example.com/') }, { 'master/manifest.xml': manifesto('1.1.0', { '../fora.lua': 'v2' }) }]) {
    const m = montar({ rede }), antes = m.foto();
    assert.equal((await m.a.verificar()).fase, 'erro'); assert.deepEqual(m.foto(), antes);
  }
  for (const n of ['../a', 'a/../../b', 'C:\\x', '/etc/x', '..']) assert.equal(nomeSeguro(n), false, n);
});
test('atualizar: calculador quebrou com a versão nova, volta e não insiste sozinho', async () => {
  let n = 0;
  const m = montar({ testar: async () => { if (++n % 2 === 0) throw new Error('quebrou'); } }), antes = m.foto();
  const e = await m.a.verificar();
  assert.equal(e.fase, 'desfeito'); assert.deepEqual(m.foto(), antes);
  assert.equal((await m.a.verificar()).fase, 'recusada');
  assert.equal((await m.a.verificar({ insistir: true })).fase, 'desfeito');
});
test('atualizar: troca interrompida no meio é desfeita ao abrir', async () => {
  const m = montar(), antes = m.foto();
  fs.mkdirSync(path.join(m.pasta, 'anterior'), { recursive: true });
  fs.writeFileSync(path.join(m.pasta, 'anterior', 'Launch.lua'), 'v1');
  fs.writeFileSync(path.join(m.pasta, 'trocando.json'), JSON.stringify({ raiz: m.pob, guardados: ['Launch.lua'], novos: ['novo.lua'] }));
  fs.writeFileSync(path.join(m.pob, 'Launch.lua'), 'meio'); fs.writeFileSync(path.join(m.pob, 'novo.lua'), 'x');
  assert.equal(m.a.recuperar(), true); assert.deepEqual(m.foto(), antes);
});
