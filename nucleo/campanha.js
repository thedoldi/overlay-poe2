// Guia da campanha: acompanha a área pelo Client.txt (o registro que o jogo grava) e guarda o que já foi feito.
'use strict';
const fs = require('fs');
const path = require('path');
const { simples, distancia } = require('./lista.js');
const personagens = require('./personagens.js');

// "2026/12/25 21:14:03 ...", na hora do PC
function quando(l) { const m = /^(\d{4})\/(\d\d)\/(\d\d) (\d\d):(\d\d):(\d\d)/.exec(l); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : undefined; }
function lerLinha(l) {
  let m;
  if ((m = /Generating level (\d+) area "([^"]+)"/.exec(l))) return { area: m[2], nivelArea: +m[1] };
  if ((m = /\] : (.+?) \(([^)]+)\) (?:is now level|chegou ao n.{1,2}vel) (\d+)/.exec(l))) return { nivel: +m[3], personagem: `${m[1]} (${m[2]})`, quando: quando(l) };
  if ((m = /\] : (\S+) (?:has (?:joined|left) the area|entrou na área|saiu da área)/.exec(l))) return { visita: m[1] };
  return null;
}

class Registro { // lê só o que foi acrescentado no arquivo desde a última vez
  constructor(arquivo, aoLer) { this.arquivo = arquivo; this.aoLer = aoLer; this.pos = null; this.resto = ''; }
  ler() {
    let tam; try { tam = fs.statSync(this.arquivo).size; } catch { return; }
    if (this.pos === null) this.pos = Math.max(0, tam - 4 * 1024 * 1024); // começa pelo fim: basta a sessão mais recente
    if (tam < this.pos) { this.pos = 0; this.resto = ''; }
    while (this.pos < tam) {
      const b = Buffer.alloc(Math.min(tam - this.pos, 1024 * 1024)), fd = fs.openSync(this.arquivo, 'r');
      let n; try { n = fs.readSync(fd, b, 0, b.length, this.pos); } finally { fs.closeSync(fd); }
      if (!n) break;
      this.pos += n;
      const linhas = (this.resto + b.toString('latin1', 0, n)).split('\n');
      this.resto = linhas.pop();
      for (const l of linhas) { const e = lerLinha(l); if (e) this.aoLer(e); }
    }
  }
  // mais para trás no arquivo, só os níveis: serve quando o seu personagem não sobe há muito tempo. Para quando achou() responde sim
  async antigas(achou, maximo = 200 * 1024 * 1024) {
    const f = await fs.promises.open(this.arquivo, 'r');
    try {
      let fim = Math.max(0, (await f.stat()).size - 4 * 1024 * 1024); const chao = Math.max(0, fim - maximo), b = Buffer.alloc(4 * 1024 * 1024 + 400);
      while (fim > chao && !achou()) {
        const de = Math.max(0, fim - 4 * 1024 * 1024), { bytesRead } = await f.read(b, 0, Math.min(b.length, fim - de + 400), de); // um pouco a mais, para a linha cortada na divisa
        const t = b.toString('latin1', 0, bytesRead);
        for (const m of t.matchAll(/^.*(?:is now level|chegou ao n.{1,2}vel) \d+.*$/gm)) { const e = lerLinha(m[0]); if (e?.nivel && e.quando) this.aoLer({ ...e, antiga: true }); }
        fim = de;
      }
    } finally { await f.close(); }
  }
}

function criar({ dados, arquivoProgresso, marcas }) {
  const areas = dados.atos.flatMap((a) => a.areas.map((x) => ({ ...x, ato: a.ato, id: x.ids[0] })));
  let progresso = {};
  try { progresso = JSON.parse(fs.readFileSync(arquivoProgresso, 'utf8')); } catch {}
  const quem = personagens.criar({ guardado: Object.assign((progresso._geral ||= {}), { meus: progresso._geral.meus || [], outros: progresso._geral.outros || [] }), marcas });
  const estado = { atual: null, desconhecida: null, nivel: null, personagem: 'default' };
  const achar = (id) => areas.find((a) => a.ids.includes(id));
  const feitas = () => (progresso[estado.personagem] ||= {});
  const salvar = () => { fs.mkdirSync(path.dirname(arquivoProgresso), { recursive: true }); fs.writeFileSync(arquivoProgresso, JSON.stringify(progresso, null, 1)); };

  // o que se sabe de cada quest além da sua marca. 'arvore' = a recompensa foi lida no jogo ou na build; o id de uma área = você já
  // chegou nessa área, que vem depois dela na história; 'falta' = a árvore do jogo mostrou que não foi pega; 'negada' = mostrou isso e a
  // quest estava marcada
  const provas = () => (feitas()._provas ||= {}), desmarcadas = new Set();
  const provada = (id) => provas()[id] === 'arvore' || !!achar(provas()[id]);
  // até onde este personagem chegou: a área mais adiantada em que o registro do jogo mostrou ele, ou de onde veio uma recompensa lida.
  // -1 = não se sabe, e aí nada é avisado
  const ordem = (id) => areas.indexOf(achar(id));
  const longe = () => Math.max(ordem(feitas()._longe), ...Object.entries(provas()).map(([id, p]) => (id.startsWith('X_') ? -1 : p === 'arvore' ? ordem(id) : ordem(p))));
  function alem(a) { // marcada numa área aonde ele ainda não chegou
    const l = longe();
    if (l < 0 || a.cidade || a.ato < areas[l].ato) return false;
    return a.ato > areas[l].ato || (!a.id.startsWith('X_') && areas.indexOf(a) > l);
  }
  // a soma da última leitura não cobre todas as marcadas: acusa a que foi marcada depois dela, ou todas as sem prova quando a conta não deixa dúvida
  function semPontos(a) {
    const l = feitas()._pontos;
    if (!l || !dePontos(a) || provas()[a.id] === 'arvore') return false;
    const m = marcadasDePontos().filter((x) => !alem(x)), faltam = m.length * 2 - l.tem;
    return faltam > 0 && (!l.marcadas.includes(a.id) || m.filter((x) => provas()[x.id] !== 'arvore').length * 2 <= faltam);
  }
  function prova(a) {
    const p = provas()[a.id];
    if (feitas()[a.id] && p !== 'arvore' && alem(a)) return a.ato > areas[longe()].ato ? { tipo: 'longe', ato: a.ato } : { tipo: 'longe', nome: a.nome };
    if (feitas()[a.id]) return p === 'falta' || p === 'negada' || semPontos(a) ? { tipo: 'contra' } : null;
    if (p === 'arvore' || p === 'negada') return { tipo: p };
    return achar(p) ? { tipo: 'area', nome: achar(p).nome } : desmarcadas.has(`${estado.personagem} ${a.id}`) && !alem(a) ? { tipo: 'marcada' } : null;
  }
  // Pontos: cada nível dá 1 e cada quest de pontos dá 2. O jogo mostra o total das quests entre parênteses, ao lado de Weapon Set, então
  // o total que você tem é (nível - 1) + esse número, usados ou não. O que você deveria ter: as quests de todos os atos de antes e as
  // que você marcou no ato em que está.
  const dePontos = (a) => /weapon set points/.test(a.premio || ''), marcadasDePontos = () => areas.filter((a) => dePontos(a) && feitas()[a.id]);
  function contarPontos(ato) {
    const l = feitas()._pontos;
    if (!l) return null;
    const contam = areas.filter((a) => dePontos(a) && (a.ato < ato || (feitas()[a.id] && !alem(a)))), deve = Math.max(l.tem, contam.length * 2), faltam = deve - l.tem, doNivel = estado.nivel ? estado.nivel - 1 : 0;
    // de quais podem ser: primeiro as sem marca, depois as que nenhuma leitura confirmou
    const serve = (l2) => l2.length * 2 >= faltam, semMarca = contam.filter((a) => !feitas()[a.id]), semProva = contam.filter((a) => provas()[a.id] !== 'arvore'), suspeitas = [semMarca, semProva, contam].find(serve) || contam;
    return { tem: l.tem, deve, faltam, doNivel, lidoEm: l.em, velha: faltam > 0 && contam.some((a) => feitas()[a.id] && !l.marcadas.includes(a.id)), onde: faltam ? suspeitas.map((a) => ({ nome: a.nome, ato: a.ato })) : [] };
  }
  const ficha = (a) => ({ ...a, feita: !!feitas()[a.id], prova: prova(a) });

  function marcarAnteriores(a) { // chegou numa área da história: as obrigatórias de antes estão feitas. As com prêmio ficam para você conferir.
    let mudou = false;
    const outraIlha = (x) => a.ilha && x.ilha && x.ilha !== a.ilha; // as ilhas do Ato 4 são feitas em qualquer ordem: estar numa não diz nada das outras
    for (const x of areas.slice(0, areas.indexOf(a))) if (!outraIlha(x) && !x.opcional && !x.cidade && !x.premio) {
      if (!provas()[x.id]) { provas()[x.id] = a.id; desmarcadas.delete(`${estado.personagem} ${x.id}`); mudou = true; } // desmarcada antes de haver prova: agora há
    }
    if (mudou) salvar();
    marcarProvadas();
  }
  // tudo o que tem prova fica marcado, mesmo o que um dia foi desmarcado. Só não insiste no que você desmarcou, já com a prova, desde que o overlay abriu
  function marcarProvadas() {
    let mudou = false;
    for (const id of Object.keys(provas())) if (provada(id) && !feitas()[id] && !desmarcadas.has(`${estado.personagem} ${id}`)) { feitas()[id] = true; mudou = true; }
    if (mudou) salvar();
  }
  // o de agora é de outra pessoa, ou não se sabe e há um que é seu com certeza: troca pelo seu que subiu por último
  function acertarPersonagem() {
    const seu = quem.meu(estado.personagem); if (seu) return;
    const lista = [...quem.vistos.keys()], certo = lista.findLast((c) => quem.meu(c)) || (seu === false ? lista.findLast((c) => quem.meu(c) === null) : null);
    if (certo) { estado.personagem = certo; estado.nivel = quem.vistos.get(certo).nivel; } else if (seu === false) { estado.personagem = 'default'; estado.nivel = null; }
  }
  function evento(e) {
    if (e.nivel) {
      quem.subiu(e.personagem, e.nivel, e.quando);
      const seu = quem.meu(e.personagem), daqui = e.personagem === estado.personagem;
      // sem prova, vale o de agora, se ele for mesmo seu; quem subiu fica na pergunta da aba Campanha
      if (!e.antiga && (daqui || seu || (seu === null && !quem.meu(estado.personagem)))) { estado.nivel = e.nivel; estado.personagem = e.personagem; }
    }
    if (e.visita) quem.visita(e.visita);
    if (e.nivel || e.visita) acertarPersonagem();
    if (e.area) {
      const a = achar(e.area), fim = /^Map/.test(e.area) ? areas.findLast((x) => !x.id.startsWith('X_')) : null; // mapa = campanha terminada
      const la = fim || a; if (la && areas.indexOf(la) > ordem(feitas()._longe)) { feitas()._longe = la.id; salvar(); }
      if (a) { estado.atual = a.id; estado.desconhecida = null; if (!a.cidade && !a.opcional) marcarAnteriores(a); } else estado.desconhecida = e.area;
    }
  }
  // texto do painel de missões: descobre a que área cada missão se refere, pelo nome da área ou do chefe
  function missoes(linhas) {
    const achadas = [];
    for (const l of linhas) {
      const t = simples(l.t), ps = t.split(' ');
      const contem = (nome) => {
        const alvo = simples(nome.split(',')[0]).replace(/^the /, ''), n = alvo.split(' ').length;
        if (alvo.length < 5) return ps.includes(alvo);
        return ps.some((_, i) => distancia(ps.slice(i, i + n).join(' '), alvo, 2) <= Math.min(2, Math.floor(alvo.length / 7)));
      };
      const a = areas.find((x) => !x.cidade && (contem(x.nome) || (x.chefe && contem(x.chefe))));
      if (a && !achadas.some((x) => x.id === a.id)) achadas.push({ id: a.id, nome: a.nome, texto: l.t.trim() });
    }
    const daHistoria = achadas.map((x) => achar(x.id)).filter((a) => !a.opcional && !a.premio).pop();
    if (daHistoria) marcarAnteriores(daHistoria);
    return achadas;
  }
  // ícones da tela de passivas: marca e desmarca. Uma área com vários ícones (as 3 tatuagens) só fica feita com todos.
  // sozinho = veio da build, sem você pedir: aí não marca de novo o que você desmarcou
  function passivas(icones, pontos, sozinho = false) {
    const feito = (id) => { provas()[id] = 'arvore'; if (!sozinho || !desmarcadas.has(`${estado.personagem} ${id}`)) feitas()[id] = true; };
    const porArea = new Map();
    for (const i of icones) { if (!porArea.has(i.area)) porArea.set(i.area, []); porArea.get(i.area).push(i); }
    const r = { feitas: 0, faltam: [], semVer: [] };
    for (const [id, lista] of porArea) {
      const a = achar(id), falta = lista.filter((i) => i.tem === false);
      if (falta.length) { provas()[id] = feitas()[id] || provas()[id] === 'negada' ? 'negada' : 'falta'; feitas()[id] = false; desmarcadas.delete(`${estado.personagem} ${id}`); r.faltam.push({ id, nome: a.nome, ato: a.ato, premio: lista.length > 1 ? falta.map((i) => i.nome).join(', ') : a.premio }); }
      else if (lista.every((i) => i.tem)) { feito(id); r.feitas++; } else r.semVer.push(a.nome);
    }
    // os pontos de arma não têm ícone, só a soma: dá certeza apenas quando ela fecha com todas as quests até onde você chegou
    if (pontos != null) {
      const la = longe(), chegou = Math.max(ordem(estado.atual), la >= 0 ? la : Math.max(...areas.map((a, i) => (feitas()[a.id] && !a.id.startsWith('X_') ? i : -1))));
      const ate = (limite) => areas.filter((a, i) => i <= limite && dePontos(a)), noAto = areas.findLastIndex((a) => a.ato === areas[chegou]?.ato);
      // a ordem das áreas dentro de um ato é livre: a soma também pode fechar com o ato inteiro
      const daSoma = pontos > ate(chegou).length * 2 && pontos === ate(noAto).length * 2 ? ate(noAto) : ate(chegou);
      if (pontos > 0 && pontos === daSoma.length * 2) for (const a of daSoma) feito(a.id);
      if (!sozinho) feitas()._pontos = { tem: pontos, em: Date.now(), marcadas: marcadasDePontos().map((a) => a.id) };
      r.pontos = { tem: pontos, de: daSoma.length * 2 };
    }
    // a recompensa de uma área da história prova que as obrigatórias de antes estão feitas
    const ultima = areas.findLast((a) => provas()[a.id] === 'arvore' && !a.opcional && !a.id.startsWith('X_')); if (ultima) marcarAnteriores(ultima);
    r.faltam.sort((x, y) => areas.indexOf(achar(x.id)) - areas.indexOf(achar(y.id)));
    salvar();
    return r;
  }
  function proxima(i) { // a próxima da história que ainda não está feita: primeiro no ato em que você está, depois nos seguintes
    const falta = (a) => !a.opcional && !a.cidade && !feitas()[a.id] && !provada(a.id), ato = areas[i]?.ato, depois = areas.slice(i + 1).filter(falta);
    return depois.find((a) => a.ato === ato) || areas.slice(0, Math.max(0, i)).find((a) => a.ato === ato && falta(a)) || depois[0] || null;
  }
  return {
    evento, missoes, passivas, estado, acertarPersonagem,
    temMeu: () => [...quem.vistos.keys()].some((c) => quem.meu(c)),
    nivelDe: (b) => quem.nivelDe({ ...b, atual: estado.personagem }),
    // o personagem de agora é o da build?
    ehDaBuild: ({ marca, classes }) => (marca ? personagens.marcaDe(estado.personagem) === marca : classes.includes(personagens.classeDe(estado.personagem)) && quem.meu(estado.personagem) !== false),
    responder(chave, sim) {
      if (!quem.vistos.has(chave)) return;
      quem.responder(chave, sim); salvar();
      if (sim) { estado.personagem = chave; estado.nivel = quem.vistos.get(chave).nivel; } else acertarPersonagem();
    },
    marcar(id) {
      if (!achar(id)) return;
      const chave = `${estado.personagem} ${id}`;
      feitas()[id] = !feitas()[id];
      if (feitas()[id]) desmarcadas.delete(chave); else desmarcadas.add(chave);
      salvar();
    },
    ver() {
      marcarProvadas(); // o personagem pode ter sido reconhecido só depois das áreas
      const atual = achar(estado.atual), ato = atual ? atual.ato : Math.max(1, ...areas.filter((a) => a.ato && feitas()[a.id]).map((a) => a.ato)), i = areas.indexOf(atual);
      // porcentagem de cada ato: história e recompensas permanentes; área opcional sem prêmio não conta
      const atos = dados.atos.map(({ ato: n }) => {
        const doAto = areas.filter((a) => a.ato === n && !a.cidade), contam = doAto.filter((a) => !a.opcional || a.premio);
        return {
          ato: n, pct: Math.floor((contam.filter((a) => feitas()[a.id] && !['longe', 'contra'].includes(prova(a)?.tipo)).length / contam.length) * 100), faltam: contam.filter((a) => a.premio && !feitas()[a.id]).length,
          lista: doAto.map((a) => ({ ...ficha(a), aqui: a === atual })),
        };
      });
      return {
        personagem: estado.personagem === 'default' ? null : personagens.legivel(estado.personagem),
        // todos os que o registro mostrou; perguntar: apareceu há pouco e não há prova de que é seu nem de que não é
        personagens: [...quem.vistos].map(([chave, v]) => ({ chave, nome: personagens.legivel(chave), nivel: v.nivel, aqui: chave === estado.personagem, perguntar: quem.podeSer() > 1 && quem.meu(chave) === null && !(v.quando < Date.now() - 3 * 86400000) })).reverse(),
        nivel: estado.nivel, ato, area: atual || null, desconhecida: estado.desconhecida, proxima: proxima(i),
        atos, pontos: contarPontos(ato),
        faltando: areas.filter((a) => a.ato < ato && a.premio && !feitas()[a.id]).map(ficha),
      };
    },
  };
}

function acharRegistro(exeDoJogo) {
  const lugares = exeDoJogo ? [path.dirname(exeDoJogo)] : [];
  for (const d of 'CDEFG') lugares.push(`${d}:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2 - poe2_production`, `${d}:\\Program Files (x86)\\Steam\\steamapps\\common\\Path of Exile 2`, `${d}:\\SteamLibrary\\steamapps\\common\\Path of Exile 2`, `${d}:\\Program Files (x86)\\Grinding Gear Games\\Path of Exile 2`);
  return lugares.map((l) => path.join(l, 'logs', 'Client.txt')).find((f) => fs.existsSync(f)) || null;
}
module.exports = { criar, Registro, lerLinha, acharRegistro };
