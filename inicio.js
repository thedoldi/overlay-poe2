// Primeiro arquivo a rodar. Se a última atualização do overlay parou no meio ou não abre, volta para a versão anterior
// (nucleo/voltar.js); depois carrega o programa de verdade, main.js.
'use strict';
const { app } = require('electron');
const path = require('path');
app.setName('My PoE2 Overlay');
app.setPath('userData', process.env.OVERLAY_DADOS || path.join(app.getPath('appData'), 'my-poe2-overlay'));
const DADOS = app.getPath('userData');
const reabrir = () => { app.relaunch(); app.exit(0); };

function abrir() {
  if (!app.requestSingleInstanceLock()) { app.quit(); return; } // já está aberto: ele mostra o painel
  let volta;
  try { volta = require('./nucleo/voltar.js'); if (volta.aoAbrir(DADOS, __dirname)) { reabrir(); return; } } catch (e) { console.error(e); }
  const falhou = (e) => { console.error(e); try { if (volta?.desistir(DADOS, __dirname)) { reabrir(); return true; } } catch (e2) { console.error(e2); } return false; };
  try { require('./main.js'); } catch (e) { if (!falhou(e)) throw e; }
}
abrir();
