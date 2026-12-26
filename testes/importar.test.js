'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { importar, enderecoDoCodigo } = require('../nucleo/importar.js');
const XML = `<?xml version="1.0"?>\n<PathOfBuilding2><Build ascendClassName="Gemling Legionnaire" className="Mercenary" level="70"/>${'<x/>'.repeat(200)}</PathOfBuilding2>`;
const codigo = (x) => zlib.deflateSync(Buffer.from(x)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ov-'));
const semRede = () => { throw new Error('sem rede'); };

test('importar: código, link e nome', async () => {
  const b = await importar(` ${codigo(XML)}\n`, { fetch: semRede, pasta });
  assert.equal(b.nome, 'Gemling Legionnaire lvl 70');
  assert.equal(fs.readFileSync(b.arquivo, 'utf8'), XML);
  let url;
  const l = await importar('https://pobb.in/AbC-_9', { pasta, nome: '../../Mine: 1', fetch: async (u) => { url = u; return { ok: true, text: async () => codigo(XML) }; } });
  assert.equal(url, 'https://pobb.in/pob/AbC-_9');
  assert.equal(path.dirname(l.arquivo), pasta);
  assert.equal(enderecoDoCodigo('https://maxroll.gg/poe2/pob/abc123'), 'https://maxroll.gg/poe2/api/pob/abc123');
});
test('importar: erros claros', async () => {
  const o = { fetch: semRede, pasta };
  await assert.rejects(importar('', o), /Paste/);
  await assert.rejects(importar('hello', o), /not a Path of Building code/);
  await assert.rejects(importar(codigo(XML).slice(0, 120), o), /incomplete/);
  await assert.rejects(importar(codigo(XML.replace(/PathOfBuilding2/g, 'PathOfBuilding')), o), /Path of Exile 1/);
  await assert.rejects(importar('https://example.com/x', o), /not supported/);
  await assert.rejects(importar('https://pobb.in/x', o), /Could not open/);
});
