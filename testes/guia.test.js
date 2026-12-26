'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../nucleo/guia.js');

const gema = (nome, suporte) => `<Gem enabled="true" gemId="Metadata/Items/Gems/${suporte ? 'SupportGem' : 'SkillGem'}X" nameSpec="${nome}" skillId="X"/>`;
const habilidade = (...g) => `<Skill enabled="true" slot="">${g.map((n, i) => gema(n, i > 0)).join('')}</Skill>`;
const xml = `<?xml version="1.0"?><PathOfBuilding2>
<Build level="68" className="Shadow" ascendClassName="Infiltrator" mainSocketGroup="1"><PlayerStat stat="Life" value="1"/></Build>
<Tree activeSpec="2"><Spec title="^xFF0000Leveling {1}" classId="1" nodes="1,2,3"><URL>x</URL></Spec><Spec title="Endgame {2}" nodes="1,2,3,4,5,6"><WeaponSet1 nodes="5"/><WeaponSet2 nodes="6"/><Sockets/></Spec></Tree>
<Skills activeSkillSet="2"><SkillSet id="1" title="Leveling {1}">${habilidade('Fire Trap', 'Rapid Attacks I')}</SkillSet><SkillSet id="2" title="Endgame {2}">${habilidade('Null Trap', 'Brutality II', 'Tasalio&apos;s Rhythm')}<Skill enabled="false">${gema('Shroud')}</Skill></SkillSet></Skills>
<Items activeItemSet="1"><Item id="1">
Rarity: UNIQUE
The Lethal Draw
Broadhead Quiver
Item Level: 80
Implicits: 1
{rune}10% increased Attack Speed
{range:0.5}Adds (5-10) to (12-20) Physical Damage
<ModRange id="1" range="0.5"/></Item><Item id="2">
Rarity: RARE
Doom Loop
Ruby Ring
Implicits: 0
+21% to Fire Resistance
+40 to maximum Life
</Item><ItemSet id="1" title="Default"><Slot name="Weapon 2" itemId="1"/><Slot name="Ring 1" itemId="2"/><Slot name="Belt" itemId="0"/></ItemSet></Items></PathOfBuilding2>`;

test('guia do Path of Building: cada título vira uma etapa, com a sua árvore, gemas e itens', () => {
  const g = G.doPob(xml);
  assert.deepEqual([g.classe, g.ascendencia, g.nivel], ['Shadow', 'Infiltrator', 68]);
  assert.deepEqual(g.etapas.map((e) => [e.titulo, e.nos, e.gemas[0].nome]), [['Leveling', [1, 2, 3], 'Fire Trap'], ['Endgame', [1, 2, 3, 4], 'Null Trap']]);
  assert.deepEqual(g.etapas[1].armas, [[5], [6]]);
  assert.deepEqual(g.etapas[0].itens['Weapon 2'], { nome: 'The Lethal Draw', base: 'Broadhead Quiver', unico: true, mods: ['Adds 8 to 16 Physical Damage'] });
  assert.equal(g.atual.nos.length, 4); assert.deepEqual(g.atual.gemas, [{ nome: 'Null Trap', suportes: ['Brutality II', "Tasalio's Rhythm"] }]);
});
test('guia do Mobalytics: variantes, nomes de gemas e a página sem build', () => {
  const p = { nome: 'Guia', tags: [['class', 'Shadow'], ['ascendancy', 'Infiltrator']], titulos: { a: 'Act 1' }, variantes: [{ id: 'a', arvore: { mainTree: { selectedSlugs: ['node-10', 'node-11'], priorityList: [{ slug: 'node-11' }] }, ascendancyTree: { selectedSlugs: null }, set1Tree: null }, gemas: { gems: [{ activeSkill: { gemSlug: 'viper-strike', name: 'Viper Strike' }, subSkills: [{ gemSlug: 'rage-of-the-sea-ii' }] }], priorityGems: null }, itens: { leftRing: { commonItem: { name: 'Iron Ring', explicitDescriptions: [{ description: 'Adds 4 to 8 [Physical|Physical] Damage to [Attack|Attacks]' }] } }, belt: null } }] };
  const g = G.doMobalytics(p, 'https://mobalytics.gg/x'), e = g.etapas[0];
  assert.deepEqual([g.classe, g.ascendencia, e.titulo, e.nos, e.prioridade], ['Shadow', 'Infiltrator', 'Act 1', [10, 11], [11]]);
  assert.deepEqual(e.gemas, [{ nome: 'Viper Strike', suportes: ['Rage of the Sea II'] }]);
  assert.deepEqual(e.itens['Ring 1'].mods, ['Adds 4 to 8 Physical Damage to Attacks']);
  assert.throws(() => G.doMobalytics({ variantes: [] }), /no build/);
});
test('guia: que link é', () => {
  assert.equal(G.tipoDoLink('https://mobalytics.gg/poe-2/builds/um-guia?x=1').url, 'https://mobalytics.gg/poe-2/builds/um-guia');
  assert.equal(G.tipoDoLink('https://poe.ninja/poe2/builds/streamers/character/conta-1/nome#i=16').tipo, 'ninja');
  assert.equal(G.tipoDoLink('https://poe.ninja/poe2/pob/abc'), null); // este é um código, sem abrir página
  assert.ok(G.tipoDoLink('https://mobalytics.gg/poe-2').erro);
  assert.equal(G.tipoDoLink('https://mobalytics.gg.exemplo.com/poe-2/builds/x'), null); assert.equal(G.tipoDoLink('eNabc'), null);
});
test('guia: a etapa sugerida', () => {
  const contar = (e) => e.n, L = (...x) => x.map(([titulo, n]) => ({ titulo, n }));
  const allie = L(['Act 1', 24], ['Acts 3-6', 89], ['Earlygame Maps', 117], ['Autobomber Swap', 99]);
  assert.deepEqual([0, 24, 90, 130].map((pontos) => G.sugerir(allie, { pontos, contar })), [0, 1, 2, 3]);
  assert.equal(G.sugerir(L(['Main Setup', 100], ['0.5 build archived do not use', 120]), { pontos: 110, contar }), 0);
  const niveis = L(['Level 1-30', 0], ['Level 31-65', 0], ['Level 65+', 0]);
  assert.deepEqual([12, 40, 90].map((nivel) => G.sugerir(niveis, { nivel, contar })), [0, 1, 2]);
  assert.equal(G.niveisDoTitulo('Acts 3-6'), null);
});
test('guia: ordem das passivas, a partir do que você já tem', () => {
  // 1 (meu) - 2 - 3 (notável) - 4 - 5 (notável) ; 1 - 6 - 7 (pontos soltos) ; 9 (notável) não encosta em nada
  const no = (id, l, tipo = 'Normal') => ({ id, nome: `n${id}`, tipo, x: id, y: 0, l, textos: [] });
  const nos = new Map([no(1, [2, 6]), no(2, [1, 3]), no(3, [2, 4], 'Notable'), no(4, [3, 5]), no(5, [4], 'Notable'), no(6, [1, 7]), no(7, [6]), no(9, [8], 'Notable')].map((n) => [n.id, n]));
  const r = G.passosDaArvore([1, 2, 3, 4, 5, 6, 7, 9], new Set([1]), nos);
  assert.deepEqual(r.map((p) => [p.id, p.pontos, !!p.solto]), [[3, 2, false], [5, 2, false], [7, 2, false], [9, 1, true]]);
  assert.deepEqual(r[0].caminho.map((c) => c.x), [1, 2, 3]); // o desenho sai do ponto que já é seu
  const etapa = { nos: [1, 2, 3], armas: [[5], []], prioridade: [], gemas: [], itens: {} };
  const c = G.comparar(etapa, { gemas: [], itens: {} }, { nos, pegos: new Map([[1, 0], [6, 0], [5, 1]]) });
  assert.deepEqual([c.arvore.tem, c.arvore.total, c.arvore.sobram.map((x) => x.nome), c.armas[0].tem], [1, 3, ['n6'], 1]);
});
test('guia: gemas e itens que faltam', () => {
  const minha = { gemas: [{ nome: 'Null Trap', suportes: ['Brutality I', 'Rearm III', 'Fork'] }], itens: { 'Ring 2': { nome: 'Doom Loop', base: 'Ruby Ring', unico: false, mods: ['+18% to Fire Resistance', '+90 to maximum Life'] }, 'Ring 1': { nome: 'Kalandras Touch', base: 'Ring', unico: true, mods: [] } } };
  const etapa = { nos: [], armas: [[], []], gemas: [{ nome: 'Null Trap', suportes: ['Brutality II', 'Rearm II', 'Expanse'] }, { nome: 'Shroud', suportes: [] }], itens: { 'Ring 1': { nome: 'Iron Ring', base: 'Iron Ring', unico: false, mods: ['+20 to Dexterity'] }, 'Ring 2': { nome: 'Kalandras Touch', base: '', unico: true, mods: [] }, Belt: { nome: 'Long Belt', base: 'Long Belt', unico: false, mods: ['+30 to maximum Life'] } } };
  const r = G.comparar(etapa, minha, {});
  assert.deepEqual(r.gemas.map((g) => [g.tem, g.suportes.map((s) => [s.falta, s.melhorar]), g.sobram]), [[true, [[true, true], [false, false], [true, false]], ['Fork']], [false, [], []]]);
  assert.deepEqual(r.itens.map((i) => [i.lugar, i.tem]), [['Ring 1', false], ['Ring 2', true], ['Belt', false]]); // o único vale no outro dedo
  assert.equal(r.arvore, undefined); // sem o Path of Building, só gemas e itens
});
test('guia: a página só baixa o que traz os dados', () => {
  const pode = (tipo, resourceType, url, v) => G.podeCarregar(tipo, { resourceType, url }, v);
  assert.equal(pode('mobalytics', 'mainFrame', 'https://mobalytics.gg/poe-2/builds/x'), true);
  for (const [t, u] of [['script', 'https://mobalytics.gg/a.js'], ['image', 'https://cdn.mobalytics.gg/a.png'], ['script', 'https://anuncio.com/a.js'], ['mainFrame', 'https://outro.com/']]) assert.equal(pode('mobalytics', t, u), false, u);
  assert.equal(pode('ninja', 'script', 'https://assets.poe.ninja/a.mjs'), true); assert.equal(pode('ninja', 'image', 'https://assets.poe.ninja/a.png'), false); assert.equal(pode('ninja', 'script', 'https://falsopoe.ninja/a.js'), false);
  assert.equal(pode('mobalytics', 'subFrame', 'https://challenges.cloudflare.com/x'), false); assert.equal(pode('mobalytics', 'subFrame', 'https://challenges.cloudflare.com/x', true), true);
});
