#!/bin/sh
# Abre o motor de cálculo dentro do WSL.  uso: iniciar.sh <pasta do Path of Building>
aqui=$(cd "$(dirname "$0")" && pwd)
pob=$1
falha() { printf '{"pronto":false,"erro":"%s"}\n' "$1"; exit 1; }
# O Path of Building precisa de um LuaJIT mais novo que o do Ubuntu, por isso ele vem junto (motor-pob/bin/luajit).
# Num disco do Windows o arquivo pode vir sem permissão de execução: nesse caso, usa uma cópia em /tmp.
lua="$aqui/bin/luajit"
if ! "$lua" -v >/dev/null 2>&1; then
  cp "$lua" "/tmp/overlay-luajit-$(id -u)" 2>/dev/null; lua="/tmp/overlay-luajit-$(id -u)"
  chmod 700 "$lua" 2>/dev/null
  "$lua" -v >/dev/null 2>&1 || falha "LuaJIT did not start in this WSL distro (it needs a 64-bit Ubuntu or Debian)"
fi
[ -f "$pob/src/Launch.lua" ] && pob="$pob/src"
[ -f "$pob/Launch.lua" ] || falha "Path of Building was not found in this folder"
cd "$pob" || falha "could not open the Path of Building folder"
export OVERLAY_MOTOR="$aqui"
export LUA_PATH="./lua/?.lua;./lua/?/init.lua;../runtime/lua/?.lua;../runtime/lua/?/init.lua;./?.lua;;"
exec "$lua" "$aqui/motor.lua"
