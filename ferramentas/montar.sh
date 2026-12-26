#!/bin/bash
# Monta o zip completo para Windows. Uso: ferramentas/montar.sh electron-vX-win32-x64.zip pasta-de-saida
set -euo pipefail
RAIZ=$(cd "$(dirname "$0")/.." && pwd); ELECTRON=$(realpath "$1"); mkdir -p "$2"; SAIDA=$(cd "$2" && pwd)
VERSAO=$(node -p "require('$RAIZ/package.json').version")
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; P="$T/My PoE2 Overlay"
unzip -q "$ELECTRON" -d "$P"
mv "$P/electron.exe" "$P/My PoE2 Overlay.exe"; rm -f "$P/resources/default_app.asar"; mkdir -p "$P/resources/app"
for n in README.md package.json inicio.js main.js dados icone motor-pob nucleo telas; do cp -r "$RAIZ/$n" "$P/resources/app/"; done
{ printf '\xef\xbb\xbf'; sed "s/{VERSAO}/$VERSAO/; s/\$/\r/" "$RAIZ/ferramentas/LEIA-ME.txt"; } > "$P/LEIA-ME PRIMEIRO - READ ME FIRST.txt"
rm -f "$SAIDA/Overlay-POE2-$VERSAO.zip"; (cd "$T" && zip -qr -9 "$SAIDA/Overlay-POE2-$VERSAO.zip" "My PoE2 Overlay")
ls -l "$SAIDA/Overlay-POE2-$VERSAO.zip"
