// Testa o motor de verdade. Precisa de Linux (ou WSL) e da pasta do Path of Building:
//   POB=/caminho/PathOfBuilding BUILD=/caminho/build.xml node --test
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { criar, destaque } = require('../nucleo/calculo.js');
const pastaMotor = path.join(__dirname, '..', 'motor-pob');
const { POB, BUILD } = process.env;

test('motor: carrega a build e compara um item', { skip: !POB || !BUILD }, async () => {
  const fases = [];
  const c = criar({ config: () => ({ pob: { build: BUILD } }), pastaMotor, pastaBuilds: '/nada', aoMudar: (e) => fases.push(e.fase), abrir: () => ['/bin/sh', [path.join(pastaMotor, 'iniciar.sh'), POB]] });
  const r = await c.comparar('Item Class: Bows\nRarity: Rare\nHavoc Fletch\nWarmonger Bow\n--------\nItem Level: 80\n--------\n400% increased Physical Damage');
  assert.equal(r.lugares[0].lugar, 'Weapon 1');
  assert.ok(r.ficha.pdps > 100);
  assert.ok(destaque(r.lugares[0]).dps.pct > 0);
  await assert.rejects(c.comparar('Item Class: X\nRarity: Currency\nDivine Orb'), /does not know/);
  assert.deepEqual(fases, ['abrindo', 'pronto', 'lendo-build', 'pronto']);
  c.desligar();
});

test('motor: erro claro quando a pasta está errada', { skip: !POB }, async () => {
  const c = criar({ config: () => ({ pob: {} }), pastaMotor, pastaBuilds: '/nada', abrir: () => ['/bin/sh', [path.join(pastaMotor, 'iniciar.sh'), '/tmp']] });
  await assert.rejects(c.ligar(), /not found/);
});
