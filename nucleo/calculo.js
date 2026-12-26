// Conversa com o motor do Path of Building (motor-pob/), que roda dentro do WSL ou direto no Windows.
'use strict';
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { marcaDaBuild } = require('./personagens.js');

// C:\Users\Eu -> /mnt/c/Users/Eu
const paraWsl = (p) => p.replace(/^([A-Za-z]):/, (_, d) => `/mnt/${d.toLowerCase()}`).replace(/\\/g, '/');
// o wsl.exe responde em UTF-16; os programas dentro dele, em UTF-8
const lerSaida = (b) => (b.includes(0) ? b.toString('utf16le') : b.toString('utf8')).replace(/^\uFEFF/, '');

function distros() {
  return new Promise((ok) => execFile('wsl.exe', ['-l', '-q'], { encoding: 'buffer', windowsHide: true, timeout: 15000 }, (e, out) => {
    ok(e ? [] : lerSaida(out).split(/\r?\n/).map((s) => s.trim()).filter(Boolean));
  }));
}
// a distribuição interna do Docker não serve: não tem as bibliotecas que o LuaJIT usa
const escolherDistro = (lista, preferida) => (preferida ? lista.find((d) => d === preferida) : lista.find((d) => !/^docker-/i.test(d))) || null;

function acharPob(preferida, ambiente = process.env) {
  const nome = 'Path of Building Community (PoE2)';
  const locais = [preferida, ...[ambiente.APPDATA, ambiente.LOCALAPPDATA, ambiente.ProgramFiles, ambiente['ProgramFiles(x86)']].filter(Boolean).flatMap((r) => [path.join(r, nome), path.join(r, 'Programs', nome), path.join(r, 'Path of Building (PoE2)')])];
  return locais.filter(Boolean).find((d) => fs.existsSync(path.join(d, 'Launch.lua')) || fs.existsSync(path.join(d, 'src', 'Launch.lua'))) || null;
}
function listarBuilds(pasta, nivel = 0) {
  let itens = [];
  try { itens = fs.readdirSync(pasta, { withFileTypes: true }); } catch { return []; }
  return itens.flatMap((x) => {
    const p = path.join(pasta, x.name);
    if (x.isDirectory()) return nivel < 4 ? listarBuilds(p, nivel + 1) : [];
    if (!/\.xml$/i.test(x.name)) return [];
    try { return [{ arquivo: p, nome: x.name.replace(/\.xml$/i, ''), em: fs.statSync(p).mtimeMs }]; } catch { return []; }
  }).sort((a, b) => b.em - a.em);
}

// Direto no Windows: abre de dentro da pasta do Path of Building e usa caminhos relativos, que não passam pelo nome do usuário (acentos atrapalham o Lua)
const WINDOWS = 'windows';
function noWindows(pob, pastaMotor) {
  const cwd = fs.existsSync(path.join(pob, 'src', 'Launch.lua')) ? path.join(pob, 'src') : pob, motor = path.relative(cwd, pastaMotor);
  return [path.join(pastaMotor, 'bin', 'luajit.exe'), [path.join(motor, 'motor.lua')], { cwd, env: { ...process.env, OVERLAY_MOTOR: motor, LUA_PATH: './lua/?.lua;./lua/?/init.lua;../runtime/lua/?.lua;../runtime/lua/?/init.lua;./?.lua' } }];
}
const SEM_BUILD = 'No saved build found. Import your character in Path of Building and save it.';
function criar({ config, pastaMotor, pastaBuilds, aoMudar = () => {}, log = () => {}, abrir = null, trocas = null, noJogo = () => null }) {
  let proc = null, pronto = null, seq = 0, resto = '', erros = '';
  const esperando = new Map();
  let estado = { fase: 'parado' }, carregada = null; // { arquivo, em }
  const mudar = (e) => { estado = e; aoMudar(e); };

  function encerrar(motivo) {
    const p = proc;
    proc = null; pronto = null; carregada = null; resto = '';
    for (const f of esperando.values()) f({ ok: false, erro: motivo });
    esperando.clear();
    if (p) try { p.stdin.end(); p.kill(); } catch {}
  }
  function pedir(cmd, dados = {}, ms = 60000) {
    return new Promise((ok, falha) => {
      if (!proc) { falha(new Error('the calculator is closed')); return; }
      const id = ++seq;
      const t = setTimeout(() => { esperando.delete(id); falha(new Error('the calculator took too long')); }, ms);
      esperando.set(id, (r) => { clearTimeout(t); if (r.ok) ok(r); else falha(new Error(r.erro || 'calculator error')); });
      proc.stdin.write(`${JSON.stringify({ id, cmd, ...dados })}\n`);
    });
  }

  // De que jeitos dá para abrir o motor, na ordem de preferência: no WSL, se ele existe, e direto no Windows (motor-pob/bin/luajit.exe).
  // Nos Ajustes dá para fixar um: config().pob.distro = 'windows' ou o nome de uma distribuição.
  async function jeitos() {
    if (abrir) return [abrir()]; // usado nos testes
    const pob = acharPob(config().pob.pasta), fixo = config().pob.distro;
    if (!pob) throw new Error('Path of Building (PoE2) folder not found. Choose it in Settings.');
    const distro = fixo === WINDOWS ? null : escolherDistro(await distros(), fixo);
    return [...(distro ? [['wsl.exe', ['-d', distro, '--exec', '/bin/sh', paraWsl(path.join(pastaMotor, 'iniciar.sh')), paraWsl(pob)]]] : []), ...(fixo && distro ? [] : [noWindows(pob, pastaMotor)])];
  }
  // o que falta neste PC para as contas da build: os preços não precisam de nada disto
  const preparo = () => ({ pob: !!abrir || !!acharPob(config().pob.pasta), build: !!buildAtual() });

  function abrirMotor([exe, args, opcoes = {}]) {
    return new Promise((ok, falha) => {
      erros = ''; resto = '';
      const p = spawn(exe, args, { windowsHide: true, ...opcoes });
      let abriu = false;
      const acabou = (m) => { clearTimeout(t); if (!abriu) { if (proc === p) proc = null; try { p.kill(); } catch {} falha(new Error(m)); } };
      const t = setTimeout(() => acabou('the calculator did not start in 90 seconds'), 90000);
      proc = p;
      p.on('error', (e) => acabou(e.message));
      p.on('exit', () => {
        acabou(erros.trim().split('\n').pop() || 'the calculator closed');
        if (abriu && proc === p) { encerrar('the calculator closed'); mudar({ fase: 'erro', erro: 'the calculator closed' }); }
      });
      p.stdin.on('error', () => {});
      p.stderr.on('data', (d) => { erros = (erros + lerSaida(d)).slice(-2000); });
      p.stdout.on('data', (d) => {
        const linhas = (resto + d.toString('utf8')).split('\n');
        resto = linhas.pop();
        for (const l of linhas) {
          let r; try { r = JSON.parse(l); } catch { log(`motor: ${l.slice(0, 200)}`); continue; }
          if (r.pronto === true) { abriu = true; clearTimeout(t); ok(); } else if (r.pronto === false) acabou(r.erro);
          else { const f = esperando.get(r.id); esperando.delete(r.id); if (f) f(r); }
        }
      });
    });
  }
  function ligar() {
    if (pronto) return pronto;
    pronto = (async () => {
      mudar({ fase: 'abrindo' });
      const lista = await jeitos();
      for (const [i, jeito] of lista.entries()) {
        try { await abrirMotor(jeito); log(`motor aberto: ${jeito[0]}`); break; } catch (e) { if (i === lista.length - 1) throw e; log(`motor: ${jeito[0]}: ${e.message}`); }
      }
      mudar({ fase: 'pronto' });
    })();
    pronto.catch((e) => { encerrar(e.message); mudar({ fase: 'erro', erro: e.message }); });
    return pronto;
  }

  // a build escolhida, ou a salva por último; salvou de novo no Path of Building, ela é relida
  function buildAtual() {
    const fixa = config().pob.build;
    if (fixa) { try { return { arquivo: fixa, nome: path.basename(fixa, '.xml'), em: fs.statSync(fixa).mtimeMs }; } catch { return null; } }
    return listarBuilds(pastaBuilds)[0] || null;
  }
  // O registro do jogo diz o nível de quem subiu, e também mostra gente do seu grupo: só vale o do personagem desta build (nucleo/personagens.js).
  function nivelCerto(r, b, salvo) { return Math.max(salvo, noJogo({ marca: marcaDaBuild(b.arquivo), classes: [r.classe, r.ascendencia], salvaEm: b.em }) || 0); }
  let garantindo = null;
  const garantirBuild = () => (garantindo ||= carregar().finally(() => { garantindo = null; }));
  async function vestir(lugar, texto, nome) { const b = await garantirBuild(); if (!b) throw new Error(SEM_BUILD); trocas.vestir(b, lugar, texto, nome); await garantirBuild(); }
  async function tirar(lugar) { const b = await garantirBuild(); if (b) { trocas.tirar(b, lugar); await garantirBuild(); } }
  async function carregar() {
    await ligar();
    const b = buildAtual();
    if (!b) { mudar({ fase: 'sem-build' }); return null; }
    const rev = trocas?.versao() || 0, mesma = carregada && carregada.arquivo === b.arquivo && carregada.em === b.em && carregada.rev === rev;
    if (mesma && nivelCerto(carregada.resumo, b, carregada.nivelSalvo) === carregada.resumo.nivel) return carregada;
    mudar({ fase: 'lendo-build', nome: b.nome });
    try {
      const lista = trocas?.lista(b) || [];
      let r = mesma ? carregada.resumo : await pedir('carregar', { xml: fs.readFileSync(b.arquivo, 'utf8'), nome: b.nome, trocas: lista.map(({ lugar, texto }) => ({ lugar, texto })) });
      const nivelSalvo = mesma ? carregada.nivelSalvo : r.nivel, nivel = nivelCerto(r, b, nivelSalvo);
      if (nivel !== r.nivel) r = await pedir('nivel', { nivel });
      carregada = { ...b, rev, resumo: r, nivelSalvo };
      mudar({ fase: 'pronto', nome: b.nome, arquivo: b.arquivo, em: b.em, rev, resumo: r, nivelSalvo, trocas: lista.map(({ lugar, nome }) => ({ lugar, nome })) });
      return carregada;
    } catch (e) { mudar({ fase: 'erro', erro: e.message }); throw e; }
  }

  // quanto o item muda a build, em cada lugar em que ele cabe
  // opcoes: { lugar } = só naquele lugar; { levarRunas } = com as runas e a unção do item que você usa
  const mudancasDe = (nomes, a, d) => nomes.map((n, i) => {
    const antes = a[i], depois = d[i];
    return { chave: n.chave, nome: n.nome, tipo: n.tipo, antes, depois, dif: depois - antes, pct: antes ? ((depois - antes) / Math.abs(antes)) * 100 : null };
  }).filter((m) => Math.abs(m.dif) > 0.005);
  // vários itens vestidos ao mesmo tempo. itens: [{ lugar, texto }], listas: [[posições], ...]
  async function conjuntos(itens, listas, opcoes = {}) {
    const saida = [];
    for (let i = 0; i < listas.length; i += 25) {
      const parte = listas.slice(i, i + 25), usados = [...new Set(parte.flat())], onde = new Map(usados.map((u, k) => [u, k + 1])); // o Lua conta a partir de 1
      const r = await comBuild('conjuntos', { itens: usados.map((u) => itens[u]), conjuntos: parte.map((l) => l.map((u) => onde.get(u))), ...opcoes });
      saida.push(...r.conjuntos.map((c) => (c.erro ? c : { faltam: c.faltam || [], mudancas: mudancasDe(r.estatisticas, r.antes, c.depois) })));
    }
    return saida;
  }
  async function comparar(texto, opcoes = {}) {
    const b = await garantirBuild();
    const r = await pedir('comparar', { texto, ...opcoes });
    const nomes = r.estatisticas;
    return {
      ficha: r.item, build: b?.nome || null,
      lugares: r.lugares.map((l) => (l.erro ? { lugar: l.lugar, erro: l.erro } : {
        lugar: l.lugar, atual: l.atual || null, mesmo: !!l.mesmo, faltam: l.faltam || [], encaixesNovos: l.encaixesNovos || 0, soma: !!l.soma,
        mudancas: mudancasDe(nomes, l.antes, l.depois),
      })),
    };
  }
  const comBuild = async (cmd, dados) => {
    if (!await garantirBuild()) throw new Error(SEM_BUILD);
    return pedir(cmd, dados);
  };
  return { preparo, trocasDe: (b) => trocas?.lista(b) || [], vestir, tirar, ligar, comparar, conjuntos, equipados: () => comBuild('equipados'), pesos: (lugar) => comBuild('pesos', { lugar }), saude: () => comBuild('saude'), arvore: (tela) => comBuild('arvore', tela), planoDaArvore: (p) => comBuild('planoDaArvore', p), nosDaArvore: () => comBuild('nosDaArvore'), nosDoGuia: (ids) => comBuild('nosDoGuia', { ids }), pedacoDaArvore: (id, caminho) => comBuild('pedacoDaArvore', { no: id, caminho }), valores: (texto, lugar) => comBuild('valores', { texto, lugar }), garantirBuild, desligar: () => { encerrar('closed'); mudar({ fase: 'parado' }); }, estado: () => estado, listarBuilds: () => listarBuilds(pastaBuilds), ligado: () => !!proc };
}

// O número que resume a troca: Full DPS se a build usa, senão o DPS da habilidade; e a vida efetiva.
function destaque(lugar) {
  const m = (k) => lugar.mudancas.find((x) => x.chave === k);
  return { dps: m('FullDPS') || m('CombinedDPS') || m('AverageDamage') || null, ehp: m('TotalEHP') || null };
}
module.exports = { criar, noWindows, WINDOWS, paraWsl, distros, escolherDistro, acharPob, listarBuilds, lerSaida, destaque };
