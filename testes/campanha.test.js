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
  assert.equal(criar({ dados, arquivoProgresso }).ver().atos[3].lista.find((a) => a.id === 'G4_3_1').feita, true); // ao abrir de novo, o que tem prova volta marcado
  c.passivas(licao, null); assert.equal(ver('G4_3_1')[0], true); // o botão de conferir marca de novo
  c.passivas([{ ...licao[0], tem: false }], null); assert.deepEqual(ver('G4_3_1'), [false, { tipo: 'negada' }]);
  c.marcar('X_beast'); c.marcar('X_beast'); assert.deepEqual(ver('X_beast'), [false, { tipo: 'marcada' }]);
});

test('campanha: marcada sem estar na árvore, e pontos que faltam', () => {
  const c = criar({ dados, arquivoProgresso: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json') });
  const prova = (id) => c.ver().atos.flatMap((a) => a.lista).find((a) => a.id === id).prova, icone = (area, tem) => [{ area, nome: area, tem }];
  c.evento({ nivel: 54, personagem: 'Zed (Stormweaver)' }); c.evento({ area: 'G4_town' });
  assert.equal(c.ver().pontos, null);
  c.marcar('G1_2'); c.passivas([...icone('G1_2', false), ...icone('G1_12', false), ...icone('G3_7', null)], 16);
  assert.deepEqual([prova('G1_2'), prova('G1_12'), prova('G3_7')], [{ tipo: 'negada' }, null, null]); // só fica vermelha a que estava marcada; a que não deu para ver, não
  c.marcar('G1_12'); assert.deepEqual(prova('G1_12'), { tipo: 'contra' });
  c.passivas(icone('G1_12', true), 16); assert.equal(prova('G1_12'), null);
  // os números das telas do jogo: nível 54, 58 pontos usados e 11 livres = 69
  let p = c.ver().pontos; assert.deepEqual([p.doNivel + p.tem, p.deve, p.faltam, p.velha], [69, 16, 0, false]);
  c.passivas([], 14); p = c.ver().pontos; assert.deepEqual([p.doNivel + p.tem, p.doNivel + p.deve, p.faltam, p.velha], [67, 69, 2, false]); assert.equal(p.onde.length, 8);
  c.passivas([], 14); for (const id of ['G4_4_3', 'G4_2_2']) if (c.ver().atos[3].lista.find((a) => a.id === id).feita) c.marcar(id);
  p = c.ver().pontos; assert.equal(p.faltam, 0); // no ato em que você está, só conta o que você marcou
  c.marcar('G4_4_3'); c.marcar('G4_2_2');
  c.passivas([], 10); const n = c.ver().pontos; assert.equal(n.faltam, 6);
});
test('campanha: diz de quais quests podem ser os pontos que faltam', () => {
  const c = criar({ dados, arquivoProgresso: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json') });
  c.evento({ area: 'G4_town' });
  for (const id of ['G1_11', 'G1_13_1', 'G2_4_1', 'G3_3', 'G3_16']) c.marcar(id);
  c.passivas([], 10); assert.deepEqual([c.ver().pontos.faltam, c.ver().pontos.onde], [2, [{ nome: 'Deshar', ato: 2 }]]); // a única sem marca
  c.passivas([], 8); assert.equal(c.ver().pontos.onde.length, 6); // faltam mais do que as sem marca: pode ser qualquer uma
});
test('campanha: quest de pontos marcada depois da leitura pede outra leitura, sem dizer que falta', () => {
  const c = criar({ dados, arquivoProgresso: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json') });
  c.evento({ area: 'G4_town' }); c.passivas([], 12); assert.equal(c.ver().pontos.faltam, 0); c.evento({ area: 'G4_4_3' });
  c.marcar('G4_4_3');
  assert.deepEqual([c.ver().pontos.velha, c.ver().atos[3].lista.find((a) => a.id === 'G4_4_3').prova], [true, { tipo: 'contra' }]);
  c.passivas([], 14); assert.deepEqual([c.ver().pontos.faltam, c.ver().atos[3].lista.find((a) => a.id === 'G4_4_3').prova], [0, null]);
});

test('campanha: marcar algo de um ato aonde ainda não chegou avisa na hora', () => {
  const arquivoProgresso = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json'), c = criar({ dados, arquivoProgresso });
  const prova = (id) => c.ver().atos.flatMap((a) => a.lista).find((a) => a.id === id).prova;
  c.marcar('G5_7'); assert.equal(prova('G5_7'), null); c.marcar('G5_7'); // sem registro nenhum, não acusa
  c.evento({ nivel: 55, personagem: 'Zed (Stormweaver)' }); c.evento({ area: 'G4_11_2' }); c.passivas([], 16);
  for (const id of ['G5_5', 'G5_6', 'G5_7', 'X_vorana']) { c.marcar(id); assert.deepEqual(prova(id), { tipo: 'longe', ato: dados.atos.find((a) => a.areas.some((x) => x.ids[0] === id)).ato }); }
  assert.deepEqual([c.ver().atos[4].pct, c.ver().pontos.faltam], [0, 0]); // não contam como feitas nem cobram pontos
  c.passivas([], 16); assert.equal(prova('G5_6').tipo, 'longe'); assert.equal(c.ver().pontos.faltam, 0);
  c.marcar('G5_7'); assert.equal(prova('G5_7'), null); // desmarcou o que não fez: sem aviso
  c.evento({ area: 'G5_5' }); assert.deepEqual([prova('G5_5'), prova('G5_6')], [null, { tipo: 'longe', nome: 'The Grand Arena' }]);
  c.evento({ area: 'G5_6' }); assert.deepEqual(prova('G5_6'), { tipo: 'contra' }); // entrou lá, mas os 2 pontos ainda não apareceram
  c.passivas([], 18); assert.equal(prova('G5_6'), null);
  assert.equal(criar({ dados, arquivoProgresso }).ver().ato > 0, true);
  c.evento({ area: 'MapAlpineRidge' }); c.marcar('G6_6_1'); assert.equal(prova('G6_6_1'), null);
});
test('campanha: soma que não fecha só acusa quest quando não há dúvida de qual é', () => {
  const c = criar({ dados, arquivoProgresso: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json') });
  const vermelhas = () => c.ver().atos.flatMap((a) => a.lista).filter((a) => a.prova?.tipo === 'contra').map((a) => a.id);
  c.evento({ area: 'G5_6' }); for (const id of ['G1_11', 'G1_13_1', 'G2_4_1', 'G5_6']) c.marcar(id);
  c.passivas([], 6); assert.deepEqual(vermelhas(), []); // falta uma de quatro: não dá para saber qual, o quadro dos pontos avisa
});

test('campanha: o que ficou desmarcado antes de haver prova é marcado sozinho quando você passa dele', () => {
  const arquivoProgresso = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json'), quem = 'Fulano (Stormweaver)';
  // como ficava gravado: marcou e desmarcou o Ato 5 antes de chegar nele, e depois passou por lá
  fs.writeFileSync(arquivoProgresso, JSON.stringify({ [quem]: { G5_1: false, G5_2: false, G5_5: false, G5_14: false, _provas: { G5_1: 'G5_2', G5_2: 'G5_3_1', G5_5: 'G5_7' }, _longe: 'G5_7' } }));
  const c = criar({ dados, arquivoProgresso }), feita = (id) => c.ver().atos[4].lista.find((a) => a.id === id).feita;
  c.evento({ area: 'G5_town' }); c.evento({ nivel: 58, personagem: quem }); // o personagem só aparece depois da área
  assert.deepEqual(['G5_1', 'G5_2', 'G5_5', 'G5_7', 'G5_14'].map(feita), [true, true, true, false, false]);
  assert.equal(feita('G5_8_2'), false); assert.equal(feita('G5_6'), false); // as opcionais com prêmio esperam você ou a leitura da árvore
  c.marcar('G5_7'); c.marcar('G5_7'); c.evento({ area: 'G5_8_1' }); assert.equal(feita('G5_7'), true);
  c.marcar('G5_7'); c.evento({ area: 'G5_9' }); assert.equal(feita('G5_7'), false); // desmarcada já com a prova: respeita até fechar o overlay
});
test('campanha: a recompensa lida na árvore marca a história de antes, sem marcar as outras recompensas', () => {
  const c = criar({ dados, arquivoProgresso: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ov-')), 'p.json') });
  c.passivas([{ area: 'G5_3_1', nome: 'Cisterns', tem: true }], null);
  const { atos } = c.ver(), f = (n, id) => atos[n - 1].lista.find((a) => a.id === id).feita;
  assert.deepEqual([f(5, 'G5_1'), f(5, 'G5_2'), f(5, 'G5_3_1'), f(5, 'G5_5'), f(1, 'G1_1'), f(1, 'G1_2')], [true, true, true, false, true, false]);
});
