// O registro do jogo mostra o nível de todo o grupo: só o seu personagem pode mudar a build e a Campanha.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const { criar, Registro } = require('../nucleo/campanha.js');
const { marcaDaBuild } = require('../nucleo/personagens.js');
const dados = require('../dados/campanha.json');
const sha = (n) => crypto.createHash('sha1').update(n, 'utf8').digest('hex'), pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ov-'));
const hora = (h, dia = 25) => `2026/12/${String(dia).padStart(2, '0')} ${String(h).padStart(2, '0')}:00:00 1 a [INFO Client 1] : `, ms = (h, dia = 25) => new Date(2026, 11, dia, h).getTime();
const subiu = (nome, classe, nivel, h, dia) => `${hora(h, dia)}${nome} (${classe}) is now level ${nivel}\n`, area = (id) => `2026/12/25 10:00:00 1 a [DEBUG Client 1] Generating level 50 area "${id}" with seed 1\n`;
function jogo(linhas, marcas = []) {
  const p = pasta(), log = path.join(p, 'Client.txt'), arquivoProgresso = path.join(p, 'p.json'); fs.writeFileSync(log, linhas.join(''));
  const c = criar({ dados, arquivoProgresso, marcas: () => new Set(marcas) }), r = new Registro(log, c.evento); r.ler();
  return { c, r, log, arquivoProgresso, mais: (...l) => { fs.appendFileSync(log, l.join('')); r.ler(); } };
}
test('personagens: o nível 63 de outro jogador do grupo não vira o seu', () => {
  const { c } = jogo([subiu('Zed', 'Stormweaver', 54, 10), area('G4_town'), subiu('Amigo', 'Stormweaver', 63, 11), area('G4_7')], [sha('Zed')]);
  assert.deepEqual([c.ver().personagem, c.ver().nivel], ['Zed (Stormweaver)', 54]);
  assert.equal(c.nivelDe({ marca: sha('Zed'), classes: ['Sorceress', 'Stormweaver'], salvaEm: ms(9) }), 54);
  // sem a marca na build e com dois nomes, não adivinha
  assert.equal(jogo([subiu('Zed', 'Stormweaver', 54, 10), subiu('Amigo', 'Stormweaver', 63, 11)]).c.nivelDe({ marca: null, classes: ['Stormweaver'], salvaEm: ms(9) }), null);
});
test('personagens: personagem antigo, com outro nome ou com o mesmo, não muda a build nova', () => {
  const { c } = jogo([subiu('Velho', 'Stormweaver', 63, 10, 1), subiu('Zed', 'Stormweaver', 54, 10)], [sha('Velho'), sha('Zed')]);
  assert.equal(c.ver().nivel, 54); assert.equal(c.nivelDe({ marca: sha('Zed'), classes: [], salvaEm: ms(11) }), 54);
  const mesmo = jogo([subiu('Zed', 'Stormweaver', 63, 10, 1)], [sha('Zed')]).c;
  assert.equal(mesmo.nivelDe({ marca: sha('Zed'), classes: [], salvaEm: ms(10) }), null);
  assert.equal(jogo([subiu('Velho', 'Stormweaver', 63, 10, 1)]).c.nivelDe({ marca: null, classes: ['Stormweaver'], salvaEm: ms(10) }), null);
});
test('personagens: quem entra na sua área é outra pessoa, e a sua resposta vale mais e fica guardada', () => {
  const g = jogo([subiu('Amigo', 'Witch', 63, 10), area('G4_7'), subiu('Zed', 'Monk', 20, 11), `${hora(12)}Amigo has joined the area.\n`]), c = g.c;
  assert.equal(c.ver().personagem, 'Zed (Monk)');
  g.mais(subiu('Amigo', 'Witch', 64, 13)); assert.equal(c.ver().nivel, 20);
  g.mais(subiu('Outro', 'Monk', 40, 14)); c.responder('Outro (Monk)', false); assert.deepEqual([c.ver().personagem, c.ver().nivel], ['Zed (Monk)', 20]);
  assert.ok(!c.ver().personagens.some((p) => p.perguntar)); // só sobrou um: não pergunta mais
  c.responder('Zed (Monk)', true); g.mais(subiu('Outro', 'Monk', 41, 15)); assert.equal(c.ver().personagem, 'Zed (Monk)');
  const d = criar({ dados, arquivoProgresso: g.arquivoProgresso }); new Registro(g.log, d.evento).ler(); assert.equal(d.ver().personagem, 'Zed (Monk)');
});
test('personagens: nome com acento, a marca da build, e o seu nível lá atrás num registro grande', async () => {
  const arquivo = path.join(pasta(), 'b.xml'); fs.writeFileSync(arquivo, `<PathOfBuilding2><Import lastCharacterHash="${sha('Çedê')}"/></PathOfBuilding2>`);
  const g = jogo([subiu('Çedê', 'Monk', 54, 10), 'x'.repeat(200) + '\n', ...Array(70).fill(`${'y'.repeat(65535)}\n`), subiu('Amigo', 'Monk', 63, 11)], [marcaDaBuild(arquivo)]);
  assert.equal(g.c.temMeu(), false);
  await g.r.antigas(() => g.c.temMeu()); g.c.acertarPersonagem();
  assert.deepEqual([g.c.ver().personagem, g.c.ver().nivel], ['Çedê (Monk)', 54]);
});
