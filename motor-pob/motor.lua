-- Motor de cálculo: roda o Path of Building (PoE2) sem janela, direto no Windows ou dentro do WSL, e conversa com o overlay.
--
-- Entrada (stdin):  uma linha JSON por pedido   { "id": 1, "cmd": "comparar", "texto": "Item Class: ..." }
-- Saída (stdout):   uma linha JSON por resposta { "id": 1, "ok": true, ... }
-- O que o Path of Building escreve por conta própria vai para o stderr, para não se misturar com as respostas.
--
-- Este arquivo não muda nada na pasta do Path of Building: só lê. No WSL quem o abre é o iniciar.sh; no Windows, o nucleo/calculo.js.

local PASTA = assert(os.getenv("OVERLAY_MOTOR"), "OVERLAY_MOTOR vazio: abra pelo iniciar.sh")

local saida = io.stdout
function print(...)
	local t = { ... }
	for i = 1, select("#", ...) do t[i] = tostring(t[i]) end
	io.stderr:write(table.concat(t, "\t"), "\n")
end

-- ---------- o "programa de janela" de mentira que o Path of Building espera ----------
dofile(PASTA .. "/terceiros/api-sem-janela.lua")

__callbackTable__ = {}
local function chamar(nome, ...)
	local f = __callbackTable__[nome]
	if f then return f(...) end
	if __mainObject__ and __mainObject__[nome] then return __mainObject__[nome](__mainObject__, ...) end
end

local requireOriginal = require
function require(nome)
	if nome == "lcurl.safe" then return nil end -- sem internet: o motor só faz conta
	return requireOriginal(nome)
end
if not pcall(requireOriginal, "lua-utf8") then
	-- a biblioteca de verdade é uma DLL do Windows; aqui basta o que mexe com texto simples
	package.loaded["lua-utf8"] = setmetatable({
		next = function(s, i, passo) i = (i or 1) + (passo or 1); if i >= 1 and i <= #s + 1 then return i end end,
	}, { __index = string })
end

local ffi = require("ffi")
ffi.cdef [[ long clock(void); int uncompress(uint8_t *dest, unsigned long *destLen, const uint8_t *source, unsigned long sourceLen); ]]
local noWindows = jit.os == "Windows"
function GetTime() return tonumber(ffi.C.clock()) / (noWindows and 1 or 1000) end -- em milissegundos; o clock() do Windows já conta assim
local temZlib, zlib = pcall(ffi.load, noWindows and PASTA .. "/bin/zlib1.dll" or "z")
if not temZlib then temZlib, zlib = pcall(ffi.load, "libz.so.1") end
function Inflate(dados) -- usado pelas joias atemporais e pelos códigos de build
	if not temZlib or not dados or #dados == 0 then return "" end
	local tam = math.max(65536, #dados * 8)
	for _ = 1, 8 do
		local buf, n = ffi.new("uint8_t[?]", tam), ffi.new("unsigned long[1]", tam)
		local r = zlib.uncompress(buf, n, dados, #dados)
		if r == 0 then return ffi.string(buf, n[0]) end
		if r ~= -5 then return "" end -- -5 = faltou espaço: tenta com mais
		tam = tam * 3
	end
	return ""
end
local buscaVazia = { NextFile = function() end, GetFileName = function() return "" end, GetFileSize = function() return 0 end, GetFileModifiedTime = function() return 0 end }
function NewFileSearch() return nil, buscaVazia end
function GetUserPath() return "/tmp/overlay-pob" end -- as preferências do seu Path of Building não são tocadas

-- trava: nada que este processo rode grava dentro da pasta do Path of Building
local abrirOriginal = io.open
function io.open(nome, modo)
	if modo and modo:find("[wa+]") then return nil, "somente leitura" end
	if nome == "first.run" then return nil, "ignorado" end -- não dispara a instalação do Path of Building
	return abrirOriginal(nome, modo)
end
os.remove = function() return nil, "somente leitura" end
os.rename = function() return nil, "somente leitura" end

dofile("Launch.lua")
__mainObject__.CheckForUpdate = function() end
chamar("OnInit")
chamar("OnFrame")

local json = require("dkjson")
local function responder(t)
	saida:write(json.encode(t), "\n")
	saida:flush()
end
if __mainObject__.promptMsg then
	responder({ pronto = false, erro = "Path of Building did not start: " .. StripEscapes(tostring(__mainObject__.promptMsg)) })
	os.exit(1)
end
local principal = __mainObject__.main
local build = principal.modes["BUILD"]

-- ---------- o que sai das contas ----------
-- Para mostrar outro número no overlay, acrescente a linha aqui: chave = nome da estatística no Path of Building.
local ESTATISTICAS = {
	{ chave = "FullDPS", nome = "Full DPS", tipo = "dano" },
	{ chave = "CombinedDPS", nome = "Skill DPS", tipo = "dano" },
	{ chave = "AverageDamage", nome = "Average hit", tipo = "dano" },
	{ chave = "Speed", nome = "Attacks per second", tipo = "dano" },
	{ chave = "CritChance", nome = "Crit chance", tipo = "dano" },
	{ chave = "TotalEHP", nome = "Effective HP", tipo = "defesa" },
	{ chave = "Life", nome = "Life", tipo = "defesa" },
	{ chave = "EnergyShield", nome = "Energy shield", tipo = "defesa" },
	{ chave = "Mana", nome = "Mana", tipo = "outro" },
	{ chave = "Spirit", nome = "Spirit", tipo = "outro" },
	{ chave = "Armour", nome = "Armour", tipo = "defesa" },
	{ chave = "Evasion", nome = "Evasion", tipo = "defesa" },
	{ chave = "FireResist", nome = "Fire resistance", tipo = "defesa" },
	{ chave = "ColdResist", nome = "Cold resistance", tipo = "defesa" },
	{ chave = "LightningResist", nome = "Lightning resistance", tipo = "defesa" },
	{ chave = "ChaosResist", nome = "Chaos resistance", tipo = "defesa" },
	{ chave = "EffectiveMovementSpeedMod", nome = "Movement speed", tipo = "outro" },
	{ chave = "Str", nome = "Strength", tipo = "outro" },
	{ chave = "Dex", nome = "Dexterity", tipo = "outro" },
	{ chave = "Int", nome = "Intelligence", tipo = "outro" },
}
local REQUISITOS = { { "ReqStr", "Str", "Strength" }, { "ReqDex", "Dex", "Dexterity" }, { "ReqInt", "Int", "Intelligence" } }

local function numero(v)
	if type(v) ~= "number" or v ~= v or v == math.huge or v == -math.huge then return 0 end
	return v
end
local function tirarNumeros(o)
	local t = {}
	for i, e in ipairs(ESTATISTICAS) do t[i] = numero(o[e.chave]) end
	return t
end
local function limpar(s) return s and (StripEscapes(tostring(s)):gsub("%^x%x%x%x%x%x%x", "")) or nil end

-- ---------- a build ----------
local calcular, base -- a função de conta do Path of Building e o resultado com o que você já usa
local function preparar()
	build.buildFlag = true
	chamar("OnFrame")
	if __mainObject__.promptMsg then
		local m = limpar(__mainObject__.promptMsg)
		__mainObject__.promptMsg = nil
		error(m, 0)
	end
	calcular, base = build.calcsTab:GetMiscCalculator()
end

local function resumo()
	local spec, nivel = build.spec, build.characterLevel
	local env = build.calcsTab.mainEnv
	local hab = env and env.player and env.player.mainSkill and env.player.mainSkill.activeEffect
	return {
		classe = spec and spec.curClassName, ascendencia = spec and spec.curAscendClassName, nivel = nivel,
		habilidade = hab and hab.grantedEffect and hab.grantedEffect.name,
		estatisticas = ESTATISTICAS, valores = tirarNumeros(base),
	}
end

local cmds = {}
local vestidos = {} -- itens já lidos por cmds.conjuntos, para não reler o mesmo texto a cada conta

local lerItem, nivelSalvo, repetidas

-- Importar o personagem de novo sem marcar "Delete skills" deixa cada habilidade duas vezes na build, e o Path of Building soma
-- espírito e atributos em dobro. Aqui vale uma de cada: a de nível maior ou, se forem iguais, a primeira. O arquivo não muda.
local function tirarRepetidas()
	local grupos, vistos = build.skillsTab.socketGroupList, {}
	repetidas = 0
	for i, g in ipairs(grupos) do
		if g.enabled and not g.source and g.gemList[1] then
			local nomes, soma = {}, 0
			for _, gema in ipairs(g.gemList) do
				nomes[#nomes + 1] = tostring(gema.nameSpec) .. (gema.enabled and "" or " (off)")
				soma = soma + (tonumber(gema.level) or 0)
			end
			table.sort(nomes)
			local chave, este = table.concat(nomes, "|"), { grupo = g, indice = i, soma = soma }
			local outro = vistos[chave]
			if not outro then vistos[chave] = este
			else
				local fica, sai = outro, este
				if este.soma > outro.soma then fica, sai = este, outro end
				sai.grupo.enabled = false
				if build.mainSocketGroup == sai.indice then build.mainSocketGroup = fica.indice end
				vistos[chave] = fica
				repetidas = repetidas + 1
			end
		end
	end
	if repetidas > 0 then build.buildFlag = true; chamar("OnFrame") end
end
function cmds.carregar(p)
	local xml = p.xml
	if not xml:find("<PathOfBuilding") then error("this file is not a Path of Building build", 0) end
	calcular = nil
	vestidos = {}
	principal:SetMode("BUILD", false, p.nome or "overlay", xml)
	chamar("OnFrame")
	nivelSalvo = build.characterLevel
	tirarRepetidas()
	local recusadas = {}
	for i, x in ipairs(p.trocas or {}) do -- o que você diz estar usando, por cima da build salva
		local tela, item = build.itemsTab, lerItem(x.texto)
		local lugar = tela.slots[x.lugar]
		if item and lugar then
			item.id = 800000 + i
			tela.items[item.id] = item
			lugar.selItemId = item.id
			if x.lugar == "Weapon 1" then -- arma de duas mãos tira o que estava na outra mão
				local outro = tela.slots["Weapon 2"]
				local seu = tela.items[outro.selItemId]
				if seu and not tela:IsItemValidForSlot(seu, "Weapon 2") then outro.selItemId = 0 end
			end
		else recusadas[#recusadas + 1] = x.lugar end
	end
	preparar()
	local r = resumo()
	r.recusadas = recusadas
	return r
end

-- o nível que o jogo mostra, quando é maior que o da build salva
function cmds.nivel(p)
	if not calcular then error("no build loaded", 0) end
	build.characterLevelAutoMode = false
	build.characterLevel = p.nivel
	build.configTab:BuildModList()
	preparar()
	return resumo()
end

function cmds.resumo()
	if not calcular then error("no build loaded", 0) end
	return resumo()
end

function lerItem(texto)
	local ok, item = pcall(function()
		local novo = new("Item")
		if novo.Item then return novo:Item(texto) end
		return new("Item", texto) -- versões antigas do Path of Building
	end)
	if not ok or not item or not item.base then return nil end
	if item.BuildModList then pcall(item.BuildModList, item) end
	return item
end

-- DPS e defesa do próprio item, na conta do Path of Building
local function fichaDoItem(item)
	local f = { nome = limpar(item.name), base = item.baseName, tipo = item.type, qualidade = item.quality }
	local w = item.weaponData and (item.weaponData[1] or item.weaponData)
	if type(w) == "table" and item.base.weapon then
		f.pdps, f.edps, f.aps, f.critico = numero(w.PhysicalDPS), numero(w.ElementalDPS), numero(w.AttackRate), numero(w.CritChance)
	end
	local a = item.armourData
	if type(a) == "table" and item.base.armour then
		f.ar, f.ev, f.es = numero(a.Armour), numero(a.Evasion), numero(a.EnergyShield)
	end
	return f
end

function cmds.item(p)
	local item = lerItem(p.texto)
	if not item then error("Path of Building does not know this item", 0) end
	return { item = fichaDoItem(item) }
end

local function conjuntoDeArmas()
	return (build.calcsTab.mainEnv and build.calcsTab.mainEnv.weaponSet) or build.itemsTab.activeItemSet.weaponSet
end
local function lugarEmUso(lugar, set)
	if lugar.inactive then return false end
	if lugar.weaponSet then return lugar.weaponSet == set end
	if lugar.nodeId then return build.spec.allocNodes[lugar.nodeId] ~= nil end -- encaixe de joia que você pegou na árvore
	if type(lugar.shown) == "function" then return lugar.shown() and true or false end
	return true
end

-- troca o item em cada lugar em que ele cabe e devolve o antes e o depois
-- o item copiado é o mesmo que está vestido? Mesmo nome e os mesmos mods com os mesmos valores
local function assinatura(item)
	local t = {}
	for _, lista in ipairs({ "implicitModLines", "explicitModLines" }) do
		for _, m in ipairs(item[lista] or {}) do
			local ok, escrito = pcall(function() return m.range and itemLib.applyRange(m.line, m.range, m.valueScalar) or m.line end)
			t[#t + 1] = limpar(ok and escrito or m.line):lower()
		end
	end
	table.sort(t)
	return (item.name or "") .. "\n" .. table.concat(t, "\n")
end

function cmds.comparar(p)
	local item = lerItem(p.texto)
	if not item then error("Path of Building does not know this item", 0) end
	local r = { item = fichaDoItem(item), estatisticas = ESTATISTICAS, lugares = {} }
	if not calcular then r.semBuild = true; return r end
	local itens = build.itemsTab
	local set = conjuntoDeArmas()
	local nomes = {}
	for nome in pairs(itens.slots) do nomes[#nomes + 1] = nome end
	table.sort(nomes)
	if p.lugar then nomes = { p.lugar } end
	-- segunda conta de um item do trade: com as runas e a unção que você já usa. Pode abrir encaixes que o item não tem.
	local encaixesNovos = 0
	if p.levarRunas and p.lugar then
		local tinha = #(item.sockets or {})
		pcall(itens.CopyAnointsAndAugments, itens, item, true, false, p.lugar)
		encaixesNovos = #(item.sockets or {}) - tinha
	end
	local antes, escrito = tirarNumeros(base), assinatura(item)
	for _, nome in ipairs(nomes) do
		local lugar = itens.slots[nome]
		if not lugar then error("unknown slot: " .. nome, 0) end
		local okCabe, cabe = pcall(itens.IsItemValidForSlot, itens, item, nome)
		if okCabe and cabe and lugarEmUso(lugar, set) then
			local troca
			if item.base.flask then troca = { toggleFlask = item }
			elseif item.base.charm then troca = { toggleCharm = item }
			else troca = { repSlotName = nome, repItem = item } end
			local ok, depois = pcall(calcular, troca, true)
			local atual = itens.items[lugar.selItemId]
			if ok then
				local faltam = {}
				for _, q in ipairs(REQUISITOS) do
					local falta = numero(depois[q[1]]) - numero(depois[q[2]])
					local antesFaltava = numero(base[q[1]]) - numero(base[q[2]])
					if falta > 0 and falta > antesFaltava then faltam[#faltam + 1] = { nome = q[3], falta = math.ceil(falta) } end -- só o que a troca piora
				end
				r.lugares[#r.lugares + 1] = {
					lugar = nome, atual = atual and limpar(atual.name) or nil, mesmo = atual and assinatura(atual) == escrito or nil,
					encaixesNovos = encaixesNovos,
					antes = antes, depois = tirarNumeros(depois), faltam = #faltam > 0 and faltam or nil,
					soma = (item.base.flask or item.base.charm) and true or nil, -- frasco e amuleto de carga entram somando, não trocando
				}
				if r.lugares[#r.lugares].soma then break end
			else
				r.lugares[#r.lugares + 1] = { lugar = nome, erro = limpar(depois) }
			end
		end
	end
	return r
end

-- ---------- procurar itens melhores ----------
local ajudaTrade -- módulo do próprio Path of Building que sabe a categoria de cada item no site de trade
local function categoria(nome, item)
	ajudaTrade = ajudaTrade or LoadModule("Classes/TradeHelpers")
	local ok, site, pob = pcall(ajudaTrade.getTradeCategory, nome, item)
	if not ok or not site or not pob then return nil end
	if pob == "Jewel" then pob = (item and item.jewelRadiusLabel) and "RadiusJewel" or "BaseJewel" end
	return site, pob
end

-- os itens que você usa e que dá para procurar no trade
function cmds.equipados()
	if not calcular then error("no build loaded", 0) end
	local itens, set, r = build.itemsTab, conjuntoDeArmas(), {}
	for nome, lugar in pairs(itens.slots) do
		local item = itens.items[lugar.selItemId]
		local site = item and lugarEmUso(lugar, set) and not (item.base.flask or item.base.charm) and categoria(nome, item)
		if site then
			r[#r + 1] = { lugar = nome, nome = limpar(item.name), categoria = site, unico = item.rarity == "UNIQUE" or nil, ficha = fichaDoItem(item) }
		end
	end
	table.sort(r, function(a, b) return a.lugar < b.lugar end)
	return { lugares = r, nivel = build.characterLevel }
end

local modsDoTrade
local function estatisticaDeDano()
	for _, k in ipairs({ "FullDPS", "CombinedDPS", "AverageDamage" }) do if numero(base[k]) > 0 then return k end end
end

-- quanto vale cada mod de um item naquele lugar: tira um por vez e vê quanto a build perde
local function valorDeCadaMod(texto, lugar)
	local dano, r = estatisticaDeDano(), {}
	local function medir(item)
		local o = calcular({ repSlotName = lugar, repItem = item }, true)
		return dano and numero(o[dano]) or 0, numero(o.TotalEHP)
	end
	local inteiro = lerItem(texto)
	if not inteiro then return r end
	texto = inteiro:BuildRaw()
	local dps0, ehp0 = medir(inteiro)
	for i = 1, #inteiro.explicitModLines do
		local copia = lerItem(texto)
		local m = copia and copia.explicitModLines[i]
		if m then
			local okTexto, escrito = pcall(function() return m.range and itemLib.applyRange(m.line, m.range, m.valueScalar) or m.line end) -- "(37-42)%" vira o valor sorteado
			table.remove(copia.explicitModLines, i)
			local ok, dps, ehp = pcall(function() copia:BuildAndParseRaw(); return medir(copia) end)
			if ok then r[#r + 1] = { texto = limpar(okTexto and escrito or m.line), dps = dps > 0 and (dps0 / dps - 1) * 100 or 0, ehp = ehp > 0 and (ehp0 / ehp - 1) * 100 or 0 } end
		end
	end
	return r
end
function cmds.valores(p)
	if not calcular then error("no build loaded", 0) end
	return { mods = valorDeCadaMod(p.texto, p.lugar) }
end

-- quanto cada mod possível naquele lugar vale para a sua build: põe um por vez no item que você usa e refaz a conta
function cmds.pesos(p)
	if not calcular then error("no build loaded", 0) end
	local itens = build.itemsTab
	local lugar = itens.slots[p.lugar]
	local usado = lugar and itens.items[lugar.selItemId]
	if not usado then error("nothing equipped in this slot", 0) end
	local site, pob = categoria(p.lugar, usado)
	if not site then error("this slot cannot be searched", 0) end
	modsDoTrade = modsDoTrade or LoadModule("Data/QueryMods")

	-- único tem regras próprias que mudariam a conta: nesse caso o ponto de partida é a base sem mods
	local texto = usado.rarity == "UNIQUE" and ("Rarity: RARE\nTest\n" .. usado.baseName) or usado:BuildRaw()
	local teste = lerItem(texto)
	if not teste then error("Path of Building could not read the equipped item", 0) end
	local dano = estatisticaDeDano()
	local function medir()
		local o = calcular({ repSlotName = p.lugar, repItem = teste }, true)
		return dano and numero(o[dano]) or 0, numero(o.TotalEHP)
	end
	local dps0, ehp0 = medir()
	local n, r = #teste.explicitModLines, {}
	for _, m in pairs(modsDoTrade.Explicit or {}) do
		local faixa = m[pob]
		if faixa then
			local valor = math.ceil((faixa.min + faixa.max) / 2)
			local especial = m.specialCaseData or {}
			local linha = (math.abs(valor) == 1 and especial.overrideModLineSingular) or (math.abs(valor) ~= 1 and especial.overrideModLinePlural) or especial.overrideModLine or m.tradeMod.text
			local mostrado = tostring(valor)
			if m.usePositiveSign and valor >= 0 and not linha:find("+#", 1, true) then mostrado = "+" .. mostrado end
			linha = linha:gsub("%+#", valor >= 0 and "+#" or "#"):gsub("#", mostrado):gsub("%s*%(Local%)", "")
			teste.explicitModLines[n + 1] = { line = linha, custom = true }
			local ok, dps, ehp = pcall(function() teste:BuildAndParseRaw(); return medir() end)
			if ok then
				local gd, ge = dps0 > 0 and (dps / dps0 - 1) * 100 or 0, ehp0 > 0 and (ehp / ehp0 - 1) * 100 or 0
				-- os que não mudam nada também vão, com zero: você pode querer um deles como prioridade
				local function limpo(v) return math.abs(v) > 0.05 and v or 0 end
				r[#r + 1] = { id = m.tradeMod.id, texto = m.tradeMod.text, valor = valor, min = faixa.min, max = faixa.max, dps = limpo(gd), ehp = limpo(ge) }
			end
			-- a releitura pode refazer a lista de linhas: volta ao item de antes
			teste.explicitModLines[n + 1] = nil
		end
	end
	local usados = usado.rarity ~= "UNIQUE" and valorDeCadaMod(texto, p.lugar) or {} -- em único não dá: as regras dele andam juntas
	local linhas = {}
	for _, lista in ipairs({ "implicitModLines", "explicitModLines", "enchantModLines", "runeModLines" }) do
		for _, m in ipairs(usado[lista] or {}) do
			local ok, escrito = pcall(function() return m.range and itemLib.applyRange(m.line, m.range, m.valueScalar) or m.line end)
			linhas[#linhas + 1] = limpar(ok and escrito or m.line)
		end
	end
	return { categoria = site, linhas = linhas, mods = r, usados = usados, unico = usado.rarity == "UNIQUE" or nil, ficha = fichaDoItem(usado), nivel = build.characterLevel, dano = dano }
end

-- veste vários itens de uma vez e refaz a conta. itens = { { lugar, texto } }, conjuntos = listas de posições em itens
function cmds.conjuntos(p)
	if not calcular then error("no build loaded", 0) end
	local tela, prontos, r = build.itemsTab, {}, {}
	for i, x in ipairs(p.itens) do
		if not tela.slots[x.lugar] then error("unknown slot: " .. tostring(x.lugar), 0) end
		local chave = x.lugar .. (p.levarRunas and "+\n" or "\n") .. x.texto
		if not vestidos[chave] then
			vestidos[chave] = lerItem(x.texto)
			if vestidos[chave] and p.levarRunas then pcall(tela.CopyAnointsAndAugments, tela, vestidos[chave], true, false, x.lugar) end
		end
		prontos[i] = vestidos[chave]
	end
	for k, lista in ipairs(p.conjuntos) do
		local antes = {}
		local ok, o = pcall(function()
			for _, i in ipairs(lista) do
				local item, lugar = prontos[i], tela.slots[p.itens[i].lugar]
				if not item then error("Path of Building does not know this item", 0) end
				local id = 900000 + i
				antes[#antes + 1] = { lugar = lugar, id = lugar.selItemId, novo = id }
				item.id = id; tela.items[id] = item; lugar.selItemId = id
			end
			return calcular({}, true) -- lê os lugares como estão agora
		end)
		for j = #antes, 1, -1 do antes[j].lugar.selItemId = antes[j].id; tela.items[antes[j].novo] = nil end -- devolve a build como estava
		if ok then
			local faltam = {}
			for _, q in ipairs(REQUISITOS) do
				local falta, antesFaltava = numero(o[q[1]]) - numero(o[q[2]]), numero(base[q[1]]) - numero(base[q[2]])
				if falta > 0 and falta > antesFaltava then faltam[#faltam + 1] = { nome = q[3], falta = math.ceil(falta) } end
			end
			r[k] = { depois = tirarNumeros(o), faltam = #faltam > 0 and faltam or nil }
		else r[k] = { erro = limpar(o) } end
	end
	return { estatisticas = ESTATISTICAS, antes = tirarNumeros(base), conjuntos = r }
end

-- ---------- check-up ----------
local RESISTENCIAS = { "Fire", "Cold", "Lightning", "Chaos" }
local function medida(o) -- o que interessa para comparar runas e qualidade
	local dano = estatisticaDeDano()
	return { dps = dano and numero(o[dano]) or 0, ehp = numero(o.TotalEHP), vida = numero(o.Life), es = numero(o.EnergyShield),
		Fire = numero(o.FireResistTotal or o.FireResist), Cold = numero(o.ColdResistTotal or o.ColdResist), Lightning = numero(o.LightningResistTotal or o.LightningResist), Chaos = numero(o.ChaosResistTotal or o.ChaosResist) }
end
local function diferenca(antes, depois)
	local d = {}
	for k, v in pairs(depois) do
		local x = v - antes[k]
		if k == "dps" or k == "ehp" then x = antes[k] > 0 and x / antes[k] * 100 or 0 end
		if math.abs(x) > 0.05 then d[k] = x end
	end
	return d
end
local function nivelMaximoDaGema(efeito, nivelDoPersonagem) -- sem contar bônus de itens
	local melhor = 0
	for nivel, l in pairs(efeito.levels or {}) do
		if type(nivel) == "number" and nivel <= 20 and (l.levelRequirement or 0) <= nivelDoPersonagem and nivel > melhor then melhor = nivel end
	end
	return melhor
end

function cmds.saude()
	if not calcular then error("no build loaded", 0) end
	local tela, set, nivel = build.itemsTab, conjuntoDeArmas(), build.characterLevel
	local r = { nivel = nivel, nivelSalvo = nivelSalvo, repetidas = repetidas, itens = {}, vazios = {}, runas = {}, classe = build.spec.curClassName }
	local antes = medida(calcular({}, true))
	local o = base
	r.numeros = {
		vida = numero(o.Life), es = numero(o.EnergyShield), mana = numero(o.Mana), ehp = numero(o.TotalEHP), dps = antes.dps, espirito = numero(o.SpiritUnreserved),
		vidaDoNivel = 28 + 12 * (nivel - 1) + 2 * numero(o.Str), gastoDeMana = numero(o.ManaPerSecondCost), regeneracaoDeMana = numero(o.ManaRegenRecovery), inoculacao = o.ChaosInoculation and true or nil,
	}
	r.bonus = {} -- bônus permanentes de missão que vieram com a build: pontos da árvore sem ligação com nenhum outro
	for id, no in pairs(build.spec.allocNodes) do if #(no.linked or {}) == 0 then r.bonus[#r.bonus + 1] = id end end
	local _, _, _, _, arma1, arma2, arma3 = build.spec:CountAllocNodes()
	r.pontosDeArma = math.max(numero(arma1), numero(arma2), numero(arma3))
	r.resistencias = {}
	for _, e in ipairs(RESISTENCIAS) do
		r.resistencias[#r.resistencias + 1] = { nome = e, tem = numero(o[e .. "Resist"]), total = numero(o[e .. "ResistTotal"] or o[e .. "Resist"]) }
	end
	r.faltam = {}
	for _, q in ipairs(REQUISITOS) do
		local falta = numero(o[q[1]]) - numero(o[q[2]])
		if falta > 0 then r.faltam[#r.faltam + 1] = { nome = q[3], falta = math.ceil(falta) } end
	end

	local nomes = {}
	for nome in pairs(tela.slots) do nomes[#nomes + 1] = nome end
	table.sort(nomes)
	local duasMaos = tela.items[tela.slots["Weapon 1"].selItemId]
	duasMaos = duasMaos and duasMaos.base.tags and duasMaos.base.tags.twohand
	for _, nome in ipairs(nomes) do
		local lugar = tela.slots[nome]
		local item = tela.items[lugar.selItemId]
		if lugarEmUso(lugar, set) then
			if item then
				local f = { lugar = nome, nome = limpar(item.name), tipo = item.type, unico = item.rarity == "UNIQUE" or nil, corrompido = item.corrupted and true or nil,
					qualidade = item.quality, nivel = item.requirements and item.requirements.level or 0, nivelDoItem = item.itemLevel, mods = {} }
				for _, m in ipairs(item.explicitModLines or {}) do
					local ok, escrito = pcall(function() return m.range and itemLib.applyRange(m.line, m.range, m.valueScalar) or m.line end)
					f.mods[#f.mods + 1] = limpar(ok and escrito or m.line)
				end
				local limite = item.base.socketLimit
				if limite and not (item.jewelSocketCount and item.jewelSocketCount > 0) then
					local cheios = 0
					for _, x in ipairs(item.runes or {}) do if x ~= "None" then cheios = cheios + 1 end end
					f.encaixes, f.vazios = item.itemSocketCount or 0, math.max(0, (item.itemSocketCount or 0) - cheios)
					f.abrir = item.corrupted and 0 or math.max(0, limite - 2 - f.encaixes) -- o limite do jogo conta um encaixe de item excepcional e um de corrupção
				end
				r.itens[#r.itens + 1] = f
			elseif not nome:find("Swap") and not nome:find("Jewel Socket") and not nome:find("Ring 3") and not nome:find("^Arm") and not nome:find("^Leg") and not nome:find("Coin")
				and not nome:find("Set %d") and not (nome == "Weapon 2" and duasMaos) and not (nome:match("^Charm (%d+)") and tonumber(nome:match("%d+")) > numero(o.CharmLimit)) then
				r.vazios[#r.vazios + 1] = nome
			end
		end
	end

	-- o que cada runa daria em cada peça com espaço
	for _, f in ipairs(r.itens) do
		if (f.vazios or 0) + (f.abrir or 0) > 0 then
			local usado, lista = tela.items[tela.slots[f.lugar].selItemId], {}
			for _, runa in ipairs(tela:GetValidRunesForItem(usado)) do
				if runa.name ~= "None" and runa.type == "Rune" and (runa.req or 0) <= nivel and not runa.limit then
					local ok, d = pcall(function()
						local copia = lerItem(usado:BuildRaw())
						local onde
						for i = 1, copia.itemSocketCount do if (copia.runes[i] or "None") == "None" then onde = onde or i end end
						if not onde then
							onde = copia.itemSocketCount + 1
							copia.sockets[onde] = { group = onde }
							copia.itemSocketCount = onde
						end
						for i = 1, onde do copia.runes[i] = copia.runes[i] or "None" end
						copia.runes[onde] = runa.name
						copia:UpdateRunes()
						copia:BuildAndParseRaw()
						return diferenca(antes, medida(calcular({ repSlotName = f.lugar, repItem = copia }, true)))
					end)
					if ok and next(d) then lista[#lista + 1] = { nome = runa.name, da = d, texto = runa.lines and runa.lines[1] } end
				end
			end
			r.runas[f.lugar] = lista
		end
	end

	-- qualidade em 20%: item por item
	for _, f in ipairs(r.itens) do
		if f.qualidade and f.qualidade < 20 and not f.corrompido and f.encaixes then
			local usado = tela.items[tela.slots[f.lugar].selItemId]
			local ok, d = pcall(function()
				local copia = lerItem(usado:BuildRaw())
				copia.quality = 20
				copia:BuildAndParseRaw()
				return diferenca(antes, medida(calcular({ repSlotName = f.lugar, repItem = copia }, true)))
			end)
			if ok and ((d.dps or 0) > 0.05 or (d.ehp or 0) > 0.05) then f.comQualidade = d end
		end
	end

	-- quanto a build perde sem cada peça: é o que mostra se ela ainda trabalha
	for _, f in ipairs(r.itens) do
		if f.tipo ~= "Flask" and f.tipo ~= "Charm" then
			local usado = tela.items[tela.slots[f.lugar].selItemId]
			local ok, d = pcall(function()
				local lugar = tela.slots[f.lugar]
				lugar.selItemId = 0
				local ok2, o2 = pcall(calcular, {}, true)
				lugar.selItemId = usado.id
				return diferenca(medida(o2), antes)
			end)
			if ok then f.vale = d end
		end
	end

	-- a habilidade principal e os suportes dela
	local grupo = build.skillsTab.socketGroupList[build.mainSocketGroup]
	if grupo and not grupo.source then
		local h = { suportes = 0 }
		for _, g in ipairs(grupo.gemList) do
			local efeito = g.gemData and g.gemData.grantedEffect
			if efeito and g.enabled ~= false then
				if efeito.support then h.suportes = h.suportes + 1
				elseif not h.nome then h.nome, h.nivel, h.podeTer, h.qualidade = g.nameSpec, g.level, nivelMaximoDaGema(efeito, nivel), g.quality end
			end
		end
		if h.nome then r.habilidade = h end
	end
	local usados, asc = build.spec:CountAllocNodes()
	r.pontos = { usados = usados, ascendencia = asc }
	r.penalidade = tonumber(build.configTab.input.resistancePenalty) or -60
	r.monstros = {} -- vida e golpe de um monstro comum em cada nível de área dos mapas
	for area = 65, 80 do r.monstros[#r.monstros + 1] = { area = area, vida = data.monsterLifeTable[area], golpe = data.monsterDamageTable[area] } end
	return r
end

-- ---------- próximo ponto da árvore ----------
-- os pontos do desenho da árvore, para comparar com a tela do jogo
function cmds.nosDaArvore()
	local r = {}
	for id, n in pairs(build.spec.nodes) do
		if n.x and not n.ascendancyName and #(n.linked or {}) > 0 then
			local l = {}
			for _, v in ipairs(n.linked) do if v.id and not v.ascendancyName then l[#l + 1] = v.id end end
			r[#r + 1] = { id = id, x = n.x, y = n.y, t = n.type, a = n.alloc and 1 or nil, m = n.alloc and (n.allocMode or 0) or 0, l = l }
		end
	end
	return { nos = r }
end
-- Os pontos de um guia (p.ids), mais os que você já tem: nome, lugar e ligações. inicial = o ponto de partida da classe ou da ascendência, que é de graça.
function cmds.nosDoGuia(p)
	if not calcular then error("no build loaded", 0) end
	local spec, r, visto = build.spec, {}, {}
	local function entra(n)
		if not n or visto[n.id] then return end
		visto[n.id] = true
		local l, textos, inicio = {}, {}, nil
		for _, v in ipairs(n.linked or {}) do
			if v.id then l[#l + 1] = v.id end
			if v.type == "ClassStart" or v.type == "AscendClassStart" then inicio = true end
		end
		for _, t in ipairs(n.sd or {}) do textos[#textos + 1] = limpar(t) end
		local inicial = (n.type == "ClassStart" or n.type == "AscendClassStart") or nil
		r[#r + 1] = { id = n.id, nome = n.dn, tipo = n.type, x = n.x, y = n.y, l = l, textos = textos, inicio = inicio, inicial = inicial, asc = n.ascendancyName, a = n.alloc and (n.allocMode or 0) or nil }
	end
	for _, id in ipairs(p.ids or {}) do entra(spec.nodes[id]) end
	for _, n in pairs(spec.nodes) do if n.alloc then entra(n) end end
	return { nos = r }
end
-- A árvore salva com o que a tela mostrou de diferente. p.por e p.tirar: ids. A build em si não muda: tudo entra só na conta.
local function arvoreDaTela(p)
	local spec, t = build.spec, { pegos = {}, por = {}, tirar = {} }
	for id, n in pairs(spec.nodes) do if n.alloc and not n.ascendancyName and (n.allocMode or 0) == 0 then t.pegos[id] = n end end
	for _, id in ipairs(p.por or {}) do local n = spec.nodes[id]; if n and not n.alloc then t.pegos[id] = n; t.por[n] = true end end
	for _, id in ipairs(p.tirar or {}) do local n = spec.nodes[id]; if n and n.alloc then t.pegos[id] = nil; t.tirar[n] = true end end
	function t.conta(caminho) -- a build com mais estes pontos
		local soma = {}
		for n in pairs(t.por) do soma[n] = true end
		for _, n in ipairs(caminho or {}) do soma[n] = true end
		return medida(calcular({ addNodes = soma, removeNodes = t.tirar }, true))
	end
	return t
end
-- o caminho mais curto dos pontos pegos até cada um dos outros, até "longe" pontos
local function alcance(pegos, longe)
	local r, fila = {}, {}
	for _, n in pairs(pegos) do fila[#fila + 1] = { n = n, d = 0 } end
	local i = 1
	while fila[i] do
		local f = fila[i]
		i = i + 1
		if f.d < longe then
			for _, v in ipairs(f.n.linked or {}) do
				local tipo = v.type
				if v.id and not pegos[v.id] and not r[v.id] and not v.alloc and v.x and not v.ascendancyName and not v.isOnlyWeaponSet and (tipo == "Normal" or tipo == "Notable" or tipo == "Socket") then
					r[v.id] = { n = v, d = f.d + 1, de = f.d == 0 and f.n or nil, volta = f.d > 0 and f or nil }
					fila[#fila + 1] = r[v.id]
				end
			end
		end
	end
	return r
end
local function caminhoDe(a) -- do ponto que você já tem até ele
	local ida, x = {}, a
	while x do table.insert(ida, 1, x.n); if x.de then return ida, x.de end; x = x.volta end
	return ida
end
local function descrever(a, da)
	local ida, de = caminhoDe(a)
	local textos, caminho = {}, {}
	for _, t in ipairs(a.n.sd or {}) do textos[#textos + 1] = limpar(t) end
	if de then caminho[1] = { x = de.x, y = de.y } end
	for _, n in ipairs(ida) do caminho[#caminho + 1] = { id = n.id, x = n.x, y = n.y } end
	return { id = a.n.id, nome = a.n.dn, notavel = a.n.type == "Notable" or nil, pontos = a.d, da = da, textos = textos, caminho = caminho }
end
-- experimenta os pontos ao alcance do que você já tem; os caminhos mais longos só até os notáveis
local function vale(a) return a.d <= 2 and a.n.type ~= "Socket" or a.n.type == "Notable" end
local LONGE = 6
function cmds.arvore(p)
	if not calcular then error("no build loaded", 0) end
	local r, t = {}, arvoreDaTela(p)
	local antes = t.conta()
	for _, a in pairs(alcance(t.pegos, LONGE)) do
		if vale(a) then
			local ok, d = pcall(function() return diferenca(antes, t.conta((caminhoDe(a)))) end)
			if ok and ((d.dps or 0) > 0.05 or (d.ehp or 0) > 0.05) then r[#r + 1] = descrever(a, d) end
		end
	end
	return { lista = r, nivel = build.characterLevel }
end
-- Vários pontos em ordem: a cada passo, o que rende mais por ponto, já contando os de antes.
-- p.pontos: quantos gastar; p.objetivo: dano, vida ou ambos
function cmds.planoDaArvore(p)
	if not calcular then error("no build loaded", 0) end
	local t, passos, feitos, sobra = arvoreDaTela(p), {}, {}, p.pontos
	local comeco = t.conta()
	local antes, notas = comeco, {} -- notas[id] = { v = ganho por ponto, chave = por onde passa }
	local function ganho(d) return p.objetivo == "vida" and (d.ehp or 0) or p.objetivo == "ambos" and (d.dps or 0) + (d.ehp or 0) or (d.dps or 0) end
	local function testar(a)
		local tudo = {}
		for _, n in ipairs(feitos) do tudo[#tudo + 1] = n end
		for _, n in ipairs((caminhoDe(a))) do tudo[#tudo + 1] = n end
		local ok, o = pcall(t.conta, tudo)
		if not ok then return { v = 0 } end
		local d = diferenca(antes, o)
		return { v = ganho(d) / a.d, d = d, o = o, d_ = a.d }
	end
	while sobra > 0 do
		local perto, lista = alcance(t.pegos, math.min(LONGE, sobra)), {}
		for id, a in pairs(perto) do
			if vale(a) then
				-- o ganho de cada ponto muda pouco de um passo para o outro: a conta de antes ordena, e só os primeiros são refeitos
				if not notas[id] or notas[id].d_ ~= a.d then notas[id] = testar(a); notas[id].passo = #passos end
				lista[#lista + 1] = a
			end
		end
		table.sort(lista, function(x, y) local a, b = notas[x.n.id].v, notas[y.n.id].v; if a ~= b then return a > b end; return x.n.id < y.n.id end)
		local melhor
		for i, a in ipairs(lista) do
			local n = notas[a.n.id]
			if melhor and (i > 12 or n.v <= notas[melhor.n.id].v) then break end
			if n.passo ~= #passos then n = testar(a); n.passo = #passos; notas[a.n.id] = n end
			if not melhor or n.v > notas[melhor.n.id].v then melhor = a end
		end
		local n = melhor and notas[melhor.n.id]
		if not n or n.v <= 0.05 then break end
		passos[#passos + 1] = descrever(melhor, n.d)
		for _, x in ipairs((caminhoDe(melhor))) do feitos[#feitos + 1] = x; t.pegos[x.id] = x end
		sobra = sobra - melhor.d
		antes = n.o
	end
	return { passos = passos, total = diferenca(comeco, antes), sobra = sobra }
end
-- um pedaço da árvore em volta de um ponto, para o desenho
function cmds.pedacoDaArvore(p)
	local spec, nos, linhas, dentro = build.spec, {}, {}, {}
	local alvo = spec.nodes[p.no]
	if not alvo then error("unknown passive", 0) end
	local x0, x1, y0, y1 = alvo.x, alvo.x, alvo.y, alvo.y
	local ida = {} -- o caminho do plano; sem ele, o do Path of Building
	for _, id in ipairs(p.caminho or {}) do ida[#ida + 1] = spec.nodes[id] end
	if not ida[1] then ida = alvo.path or {} end
	for _, n in ipairs(ida) do x0, x1, y0, y1 = math.min(x0, n.x), math.max(x1, n.x), math.min(y0, n.y), math.max(y1, n.y) end
	local no_caminho = {}
	for _, n in ipairs(ida) do no_caminho[n.id] = true end
	local meio = math.max(x1 - x0, y1 - y0) / 2 + 700
	local cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
	for id, n in pairs(spec.nodes) do
		if n.x and not n.ascendancyName and #(n.linked or {}) > 0 and math.abs(n.x - cx) <= meio and math.abs(n.y - cy) <= meio then
			dentro[id] = true
			nos[#nos + 1] = { x = n.x, y = n.y, tem = n.alloc and true or nil, vai = no_caminho[id], alvo = id == p.no or nil, tipo = n.type, nome = (n.type == "Notable" or n.type == "Keystone") and n.dn or nil }
		end
	end
	for id in pairs(dentro) do
		local n = spec.nodes[id]
		for _, v in ipairs(n.linked) do
			if v.id and v.id > id and dentro[v.id] then
				linhas[#linhas + 1] = { n.x, n.y, v.x, v.y, (n.alloc or no_caminho[id]) and (v.alloc or no_caminho[v.id]) and ((no_caminho[id] or no_caminho[v.id]) and 2 or 1) or 0 }
			end
		end
	end
	return { x = cx, y = cy, meio = meio, nos = nos, linhas = linhas }
end

responder({ pronto = true, versao = __mainObject__.versionNumber })

for linha in io.stdin:lines() do
	local p = json.decode(linha)
	if type(p) == "table" then
		if p.cmd == "sair" then break end
		local f = cmds[p.cmd]
		local r
		if not f then r = { ok = false, erro = "unknown request: " .. tostring(p.cmd) }
		else
			local ok, v = pcall(f, p)
			if ok then r = v; r.ok = true else r = { ok = false, erro = tostring(v) } end
		end
		r.id = p.id
		responder(r)
		collectgarbage("step", 200)
	end
end
