'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { criar, Registro } = require('../nucleo/campanha.js');
const dados = require('../dados/campanha.json');

test('campanha: segue o registro do jogo, marca o que passou e lembra dos prêmios', () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), log = path.join(pasta, 'Client.txt'), arquivoProgresso = path.join(pasta, 'p.json');
  const c = criar({ dados, arquivoProgresso }), r = new Registro(log, c.evento);
  r.ler();
  fs.writeFileSync(log, '2026/12/25 [INFO Client 1] : Zed (Mercenary) is now level 17\n2026/12/25 [DEBUG] Generating level 18 area "G2_10_2" with');
  r.ler();
  fs.appendFileSync(log, ' seed 1\n');
  r.ler();
  const v = c.ver();
  assert.deepEqual([v.ato, v.area.nome, v.nivel, v.proxima.nome], [2, 'Mawdun Mine', 17, "Traitor's Passage"]);
  assert.ok(v.atos[1].lista.find((a) => a.id === 'G2_10_1').feita);
  assert.deepEqual(v.atos.map((a) => a.ato), [1, 2, 3, 4, 5, 6]);
  assert.ok(v.atos[0].pct > 0 && v.atos[0].pct < 100 && v.atos[0].faltam > 0); // história feita, prêmios por conferir
  assert.equal(v.atos[5].pct, 0);
  assert.ok(v.faltando.some((a) => a.nome === 'Freythorn'));
  c.marcar('G1_12');
  assert.ok(!criar({ dados, arquivoProgresso }).ver().faltando.length || !c.ver().faltando.some((a) => a.nome === 'Freythorn'));
  assert.deepEqual(c.missoes([{ t: 'Defeat Jamanra, the Rlsen King' }, { t: 'Find the entrance to Keth' }, { t: 'zzz' }]).map((m) => m.nome), ['The Halani Gates', 'Keth']);
});

test('campanha: bônus que já vêm na build marcam a missão, e o que falta nela não desmarca nada', () => {
  const fs = require('fs'), path = require('path'), os = require('os');
  const ler = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'dados', f), 'utf8'));
  const c = require('../nucleo/campanha.js').criar({ dados: ler('campanha.json'), arquivoProgresso: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json') });
  c.marcar('G1_2');
  const tem = new Set([9654, 30762, 61559]); // Eye of Hinekora e só duas das três tatuagens
  c.passivas(ler('arvore.json').quests.map((q) => ({ area: q.area, nome: q.nome, tem: tem.has(q.no) || undefined })), 10);
  const feita = (id) => c.ver().atos.flatMap((a) => a.lista).find((a) => a.id === id).feita;
  assert.deepEqual(['G1_2', 'G4_4_1', 'G4_4_2'].map(feita), [true, true, false]);
});

test('campanha: ilhas do Ato 4 não marcam umas às outras, e a próxima nunca é uma já feita', () => {
  const c = criar({ dados, arquivoProgresso: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json') });
  const feita = (id) => c.ver().atos[3].lista.find((a) => a.id === id).feita;
  c.evento({ area: 'G4_town' }); assert.equal(c.ver().proxima.nome, 'Isle of Kin');
  c.evento({ area: 'G4_3_2' }); assert.deepEqual(['G4_1_1', 'G4_1_2', 'G4_3_1'].map(feita), [false, false, false]);
  assert.equal(c.ver().proxima.nome, 'Abandoned Prison');
  c.evento({ area: 'G4_5_2' }); c.marcar('G4_7'); c.marcar('G4_5_1');
  c.evento({ area: 'G4_10' }); assert.deepEqual(['G4_1_1', 'G4_1_2', 'G4_3_2', 'G4_8a', 'X_beast'].map(feita), [true, true, true, true, false]); // a Escavação só abre depois das ilhas
  c.evento({ area: 'G4_town' }); assert.equal(c.ver().proxima.nome, 'Whakapanu Island');
  for (const a of c.ver().atos[3].lista) if (!a.feita) c.marcar(a.id);
  assert.equal(c.ver().proxima.nome, 'Oriath Harbour');
});

test('campanha: desmarcar uma quest já feita avisa, e ela continua desmarcada', () => {
  const arquivoProgresso = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json'), c = criar({ dados, arquivoProgresso });
  const ver = (id) => { const { feita, prova } = c.ver().atos[3].lista.find((a) => a.id === id); return [feita, prova]; };
  c.evento({ area: 'G4_11_2' });
  assert.deepEqual(ver('G4_8a'), [true, null]);
  c.marcar('G4_8a'); assert.deepEqual(ver('G4_8a'), [false, { tipo: 'area', nome: 'Heart of the Tribe' }]);
  const licao = [{ area: 'G4_3_1', nome: 'Karui Lesson', tem: true }];
  assert.deepEqual(ver('G4_3_1'), [false, null]); // chegar mais longe não prova que a recompensa foi pega
  c.passivas(licao, null, true); assert.deepEqual(ver('G4_3_1'), [true, null]);
  c.marcar('G4_3_1'); assert.deepEqual(ver('G4_3_1'), [false, { tipo: 'arvore' }]);
  c.passivas(licao, null, true); assert.equal(ver('G4_3_1')[0], false); // a build não desfaz o seu clique
  assert.deepEqual(criar({ dados, arquivoProgresso }).ver().atos[3].lista.find((a) => a.id === 'G4_3_1').prova, { tipo: 'arvore' });
  c.passivas(licao, null); assert.equal(ver('G4_3_1')[0], true); // o botão de conferir marca de novo
  c.passivas([{ ...licao[0], tem: false }], null); assert.deepEqual(ver('G4_3_1'), [false, null]);
  c.marcar('X_beast'); c.marcar('X_beast'); assert.deepEqual(ver('X_beast'), [false, { tipo: 'marcada' }]);
});
