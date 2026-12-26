// Faz o pacote que o atualizador baixa: só o código, sem testes nem ferramentas. Uso: node ferramentas/empacotar.js [pasta de saída]
'use strict';
const fs = require('fs');
const path = require('path');
const { empacotar, abrirPacote, PACOTE } = require('../nucleo/versao.js');
const RAIZ = path.join(__dirname, '..'), saida = process.argv[2] || path.join(RAIZ, 'saida');
const ENTRA = ['README.md', 'package.json', 'inicio.js', 'main.js', 'dados', 'icone', 'motor-pob', 'nucleo', 'telas'];
const arquivos = ENTRA.flatMap((n) => (fs.statSync(path.join(RAIZ, n)).isDirectory()
  ? fs.readdirSync(path.join(RAIZ, n), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(RAIZ, path.join(f.parentPath, f.name)).split(path.sep).join('/')) : [n])).sort();
const p = require('../package.json'), pacote = empacotar(p.version, p.electron, arquivos.map((n) => [n, fs.readFileSync(path.join(RAIZ, n))]));
abrirPacote(pacote, p.version); // confere o próprio pacote com as regras do atualizador
fs.mkdirSync(saida, { recursive: true });
fs.writeFileSync(path.join(saida, PACOTE), pacote);
console.log(`${PACOTE}: versão ${p.version}, ${arquivos.length} arquivos, ${(pacote.length / 1e6).toFixed(1)} MB`);
