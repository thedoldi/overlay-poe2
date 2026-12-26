'use strict';
const $ = (id) => document.getElementById(id);
const NOMES = { tela: 'Prices on screen', missoes: 'Read quests or passive tree', mostrar: 'Show or hide the panel', mover: 'Move the panel', recolher: 'Icon or panel' };
const DO_JOGO = ['Control+C', 'Control+Alt+C', 'Control+V', 'Alt+F4'];
const opcoes = (s, lista, valor) => { s.replaceChildren(...lista.map(([v, t]) => new Option(T(t), v))); if (valor && !lista.some(([v]) => v === valor)) s.add(new Option(valor, valor)); s.value = valor; };
let cfg, montada = false;

function teclaDe(e) { // tecla do navegador -> formato do Electron
  const setas = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' };
  let k = null;
  if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3); else if (/^Digit\d$/.test(e.code)) k = e.code.slice(5);
  else if (/^F\d{1,2}$/.test(e.key)) k = e.key; else if (setas[e.key]) k = setas[e.key]; else if (['Insert', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) k = e.key;
  if (!k) return null;
  const mods = [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  if (!mods.some((m) => m !== 'Shift') && !/^(F\d+|Insert|Home|End|Page)/.test(k)) return null; // letra sozinha atrapalharia o chat
  return [...mods, k].join('+');
}
function desenharTeclas() {
  $('teclas').replaceChildren(...Object.entries(NOMES).map(([id, nome]) => {
    const l = document.createElement('label'), i = document.createElement('input');
    i.readOnly = true; i.value = cfg.teclas[id].replace('Control', 'Ctrl');
    i.addEventListener('keydown', async (e) => {
      if (e.key === 'Tab') return;
      e.preventDefault();
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
      const t = teclaDe(e), dono = Object.keys(NOMES).find((x) => x !== id && cfg.teclas[x] === t);
      const erro = !t ? 'Use Ctrl or Alt with a letter, number or arrow, or a key from F1 to F12.' : DO_JOGO.includes(t) ? 'The game or Windows already uses these keys.' : dono ? `Already used by “${NOMES[dono]}”.` : '';
      $('erroTecla').textContent = T(erro);
      if (erro) return;
      cfg = await overlay.salvar({ teclas: { [id]: t } });
      desenharTeclas();
    });
    l.append(T(nome), i);
    return l;
  }));
}
async function carregar() {
  const d = await overlay.ajustes();
  cfg = d.config;
  usarIdioma(d.idioma); if (!montada) { montada = true; traduzirPagina(document.body); }
  opcoes($('idioma'), [['', 'Same as Windows'], ['pt', 'Português'], ['en', 'English']], cfg.idioma);
  $('pobAtualizar').checked = cfg.pob.atualizar; mostrarVersao(d.atualizacao);
  $('avisarVersao').checked = cfg.avisarVersao; mostrarNovidade(d.novidade);
  $('pobLigado').checked = cfg.pob.ligado;
  opcoes($('build'), [['', d.builds[0] ? `Last saved (${d.builds[0].nome})` : 'Last saved'], ...d.importadas.map((b) => [b.arquivo, `Imported: ${b.nome}`]), ...d.builds.map((b) => [b.arquivo, b.nome])], cfg.pob.build);
  $('pobPasta').value = d.pob || ''; $('pobPasta').placeholder = T('Not found');
  opcoes($('distro'), [['', 'Automatic'], ['windows', 'Directly on Windows'], ...d.distros.map((x) => [x, `WSL: ${x}`])], cfg.pob.distro);
  opcoes($('liga'), [['', 'Current league'], ...d.ligas.map((x) => [x, x])], cfg.liga);
  $('fator').value = Math.round(cfg.busca.fator * 100);
  $('zoom').value = String(cfg.painel.zoom); $('comecaIcone').checked = cfg.painel.icone;
  $('log').value = d.log || ''; $('log').placeholder = T('Found when the game opens');
  $('versao').textContent = T(`Version ${d.versao}. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.`);
  desenharTeclas();
}
const salvar = async (p) => { cfg = await overlay.salvar(p); };
$('pobLigado').addEventListener('change', (e) => salvar({ pob: { ligado: e.target.checked } }));
$('idioma').addEventListener('change', async (e) => { await salvar({ idioma: e.target.value }); location.reload(); });
$('pobAtualizar').addEventListener('change', (e) => salvar({ pob: { atualizar: e.target.checked } }));
function mostrarVersao(e) {
  const r = $('versaoPob'), b = $('verificar');
  r.textContent = T(e.texto || ''); r.className = ['erro', 'desfeito', 'recusada'].includes(e.fase) ? 'ruim' : ['em-dia', 'atualizado'].includes(e.fase) ? 'bom' : 'fraco';
  b.disabled = ['verificando', 'baixando', 'trocando'].includes(e.fase);
  b.dataset.instalar = ['disponivel', 'recusada', 'desfeito', 'esperando'].includes(e.fase) ? 'sim' : '';
  b.textContent = T(b.dataset.instalar ? 'Update now' : 'Check now');
}
overlay.ouvir('atualizacao', mostrarVersao);
const PODE = ['disponivel', 'recusada', 'completa'];
function mostrarNovidade(e) {
  const r = $('novidade'), b = $('olharVersao');
  $('cxNovidade').hidden = e.fase === 'desligado'; // sem endereço do repositório não há o que verificar
  r.textContent = T(e.texto || ''); r.className = ['erro', 'recusada'].includes(e.fase) ? 'ruim' : e.fase === 'em-dia' ? 'bom' : 'fraco';
  b.disabled = ['verificando', 'baixando', 'trocando', 'instalada'].includes(e.fase);
  b.dataset.instalar = PODE.includes(e.fase) ? 'sim' : '';
  b.textContent = T(e.fase === 'completa' ? 'Open the download page' : PODE.includes(e.fase) ? 'Update and restart' : 'Check now');
}
overlay.ouvir('novidade', mostrarNovidade);
$('olharVersao').addEventListener('click', () => overlay.versaoNova(!!$('olharVersao').dataset.instalar));
$('avisarVersao').addEventListener('change', (e) => salvar({ avisarVersao: e.target.checked }));
$('verificar').addEventListener('click', () => overlay.atualizarPob(cfg.pob.atualizar || !!$('verificar').dataset.instalar));
$('build').addEventListener('change', (e) => salvar({ pob: { build: e.target.value } }));
$('distro').addEventListener('change', (e) => salvar({ pob: { distro: e.target.value } }));
$('liga').addEventListener('change', (e) => salvar({ liga: e.target.value }));
$('zoom').addEventListener('change', (e) => salvar({ painel: { zoom: +e.target.value } }));
$('comecaIcone').addEventListener('change', (e) => salvar({ painel: { icone: e.target.checked } }));
$('fator').addEventListener('change', (e) => { const v = Math.min(100, Math.max(50, +e.target.value || 90)); e.target.value = v; salvar({ busca: { fator: v / 100 } }); });
$('pobEscolher').addEventListener('click', async () => { const p = await overlay.escolher('pasta'); if (p) { await salvar({ pob: { pasta: p } }); carregar(); } });
$('logEscolher').addEventListener('click', async () => { const p = await overlay.escolher('log'); if (p) { await salvar({ log: p }); carregar(); } });
async function testar() {
  const r = $('resultado'); r.className = 'fraco'; r.textContent = T('Starting…'); $('testar').disabled = true;
  const x = await overlay.testarPob(); $('testar').disabled = false;
  r.className = x.erro ? 'ruim' : 'bom';
  r.textContent = T(x.erro || `Working: ${x.nome}, level ${x.nivel} ${x.ascendencia && x.ascendencia !== 'None' ? x.ascendencia : x.classe}, ${Math.round(x.valores[0] || x.valores[1]).toLocaleString('en-US')} DPS`);
}
$('testar').addEventListener('click', testar);
for (const a of ['reiniciar', 'sair']) $(a).addEventListener('click', () => overlay.acao(a));
$('importar').addEventListener('click', async () => {
  const r = $('resultado'); r.className = 'fraco'; r.textContent = T('Importing…'); $('importar').disabled = true;
  const x = await overlay.importar($('codigo').value, $('nomeBuild').value); $('importar').disabled = false;
  if (x.erro) { r.className = 'ruim'; r.textContent = T(x.erro); return; }
  $('codigo').value = ''; $('nomeBuild').value = '';
  await carregar();
  testar(); // já calcula, para mostrar que a build abriu
});
carregar();
