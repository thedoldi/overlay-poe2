# Qual é o jogo mais doido e porque é POE2?

Feito pelo Thedoldi Master of the Universe.

Overlay grátis para Path of Exile 2: preço dos itens, quanto cada item muda a sua build (contas do Path of Building), onde pôr os pontos da árvore e guia da campanha.

## Baixar

1. Na [última versão](https://github.com/thedoldi/overlay-poe2/releases/latest), baixe o arquivo `Overlay-POE2-….zip`. Precisa de Windows 10 (1903 ou mais novo) ou 11, de 64 bits.
2. Extraia o zip inteiro para uma pasta sua, como Documentos, e abra `My PoE2 Overlay.exe`.
3. O Windows pode avisar que não conhece o programa, porque ele não tem assinatura digital: *Mais informações*, *Executar assim mesmo*.

Quando sai uma versão nova, o overlay avisa. Ele só instala se você clicar.

**English:** free Path of Exile 2 overlay with item prices, build gains calculated by Path of Building, passive tree advice and a campaign guide. Download `Overlay-POE2-….zip` from the [latest release](https://github.com/thedoldi/overlay-poe2/releases/latest), extract it and open `My PoE2 Overlay.exe`. The language is the first option in Settings. The zip has a read-me in English. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Sobre

O overlay foi feito do zero. O arquivo que abre o programa continua `My PoE2 Overlay.exe`, porque o Windows não aceita `?` em nome de arquivo; ao abrir, ele cria ao lado um atalho com o nome do app. A tela tem português e inglês; os comentários do código são em português.

## Usar

1. O jogo precisa estar em janela ou janela sem borda. Em inglês tudo funciona; em português, veja o que muda logo abaixo.
2. Abra `My PoE2 Overlay.exe`. Ele começa como uma bolinha com a porcentagem do ato em que você está: clique para abrir o painel, segure e arraste para mover, e use o `–` do painel para voltar à bolinha. Copiar um item abre o painel sozinho, e ele volta a ser bolinha depois de 25 segundos sem uso. Para fechar de verdade, use *Sair* no ícone perto do relógio ou nos Ajustes. Se os arquivos da pasta mudarem de versão, ele reinicia sozinho fora do jogo e pergunta dentro dele. Para começar com o painel aberto, desmarque *Abrir como bolinha* nos Ajustes. A engrenagem do painel abre os Ajustes; o idioma é a primeira opção.
3. Escolha a build: cole um código ou link do Path of Building em **Importar uma build**, ou deixe em **Última salva** para usar a última salva no Path of Building.

O Path of Building (PoE2) precisa estar instalado, mas não precisa estar aberto: o overlay usa os arquivos dele para calcular. O calculador roda no WSL, se houver um, ou direto no Windows; dá para fixar um dos dois em *Rodar o calculador*, nos Ajustes. Os resultados são os mesmos. Sem o Path of Building, os preços e o guia da campanha funcionam normalmente.

**Atualização do Path of Building:** ao abrir e a cada 6 horas, o overlay compara a versão instalada com a oficial (GitHub do Path of Building) e baixa só o que mudou. Ele espera se o Path of Building estiver aberto, confere cada arquivo, guarda os antigos e testa o calculador; se algo falhar, volta para a versão anterior. Suas builds e opções não são tocadas. Dá para desligar nos Ajustes.

**Atualização do overlay:** ao abrir, a cada hora e quando você abre os Ajustes, ele olha se há uma versão nova neste repositório e avisa. Nada é instalado sem o seu clique. Ao clicar, ele baixa só o código (perto de 1,5 MB), confere o arquivo, guarda a versão atual e reinicia. Se a versão nova não abrir, a anterior volta sozinha. Quando muda também o programa em volta do código (Electron), ele abre a página para baixar o zip completo. O aviso pode ser desligado nos Ajustes. As mudanças que você fez no código são trocadas pela versão nova; a cópia anterior fica em `%APPDATA%\my-poe2-overlay\atualizacao-overlay\anterior`.

**Preço de raros e mágicos:** a busca usa os mods que pesam no preço, com 80% do valor de cada um. Os que quase não mudam o preço, como vida por inimigo morto, vêm desligados nos filtros, e resistências de armaduras e acessórios entram somadas. Com menos de 5 anúncios na mesma base, ela tenta qualquer base do mesmo tipo (menos cajados, varinhas, cetros e joias). Se ainda houver menos de 3, tira um mod por vez, do menos importante para o mais importante, e o painel diz o que ficou de fora. Quando sai um mod forte, o preço é um *pelo menos*. Se nem assim der, aparece *Preço incerto*. A importância de cada mod fica em `nucleo/importancia.js`.

**Limite do site de trade:** desde 30/12/2026 o site recusa buscas com filtros demais de quem não está logado (*Query is too complex*). O overlay não usa o seu login, então ele calcula o tamanho de cada busca antes de enviar e deixa de fora os filtros menos importantes. Se o site apertar o limite de novo, ele diminui a busca e tenta outra vez. As contas ficam em `nucleo/custo.js`.

**Waystones:** o preço sai do nível e dos bônus do alto (raridade de itens, tamanho dos grupos, raridade e efetividade dos monstros, chance de Waystone). Os mods dos monstros aparecem nos filtros, desligados, e a explicação diz o que cada um deixa mais difícil no mapa.

**Jogo em português:** o Path of Building só lê inglês, então o texto do Ctrl+C é traduzido antes da conta. Um mod que não esteja no dicionário fica fora e aparece em vermelho no painel. O painel de missões do jogo só é reconhecido em inglês.

| Tecla | O que faz |
|---|---|
| Ctrl+C em cima do item | se vale a pena pegar, o preço, e quanto ele muda o seu DPS e a sua vida efetiva |
| Ctrl+Shift+E | preços do inventário, do Ritual ou da lista da Expedição |
| Ctrl+Shift+Q | lê as missões na tela; com a tela de passivas (P) aberta, marca as quests de bônus permanentes. O botão *Conferir bônus da campanha*, no Início e na Campanha, faz o mesmo. Se o círculo do meio da árvore estiver fora da tela, ele diz para onde arrastar |
| Ctrl+Shift+O | mostra ou esconde o painel |
| Ctrl+Shift+M | solta ou prende o painel, para arrastar por qualquer parte da barra de cima. Segurar e arrastar a barra também funciona, sem tecla |
| Ctrl+Shift+K | bolinha ou painel |

**Início** tem um botão para cada coisa que se usa mais: onde pôr os pontos, conferir os bônus da campanha, ver os preços da tela, conferir a build, achar item melhor, mapas, lista de preços.

**Tamanho:** arraste o canto de baixo do painel para mudar a largura e a altura; clique duas vezes nele para voltar ao automático. `A−` e `A+` mudam o tamanho das letras. Tudo fica guardado.

**Números:** em `−` e `+`, segurar o botão anda mais rápido. Clique no número para digitar o valor exato num teclado na tela.

**Aba Item:** uma palavra diz o que fazer com o item copiado: *Usar*, *Guardar* (falta nível ou atributo), *Vender* ou *Deixar*. O valor a partir do qual ele manda vender fica no fim da aba. Embaixo de cada mod está o que ele faz; ao lado aparece quanto ele rende na sua build. Depois de equipar, clique em *Estou usando este item*: as contas passam a usar a peça nova até você salvar a build de novo no Path of Building.

**Aba Build:**
- *Check-up* lista os problemas, do pior para o menor, com o conserto mais barato: resistências, vida, encaixes livres, itens que ficaram para trás, recompensas da campanha.
- *Árvore* diz onde pôr os pontos. Com a árvore do jogo aberta (P), clique em *Onde pôr meus pontos*: ele lê da tela o que você já pegou e quantos pontos estão livres, e monta um plano na ordem que rende mais. O que não aparece na tela vem da build salva.
  - Clique num ponto do plano para ver o caminho desenhado em cima da árvore do jogo. Se ele estiver fora da tela, uma seta mostra o lado. O nome também é copiado, para colar na busca da árvore.
  - A marca e a seta acompanham a árvore enquanto você a move. O que você já pegou sai do desenho. Ela apaga sozinha quando os pontos livres acabam, quando você pega tudo o que estava marcado ou quando a árvore fecha. Para tirar antes, clique em *Tirar a marca da árvore do jogo*, no alto do painel, no aviso ao lado da bolinha, ou aperte Ctrl+Shift+O. Só enquanto a marca está ligada, o overlay olha três pedacinhos da tela duas vezes por segundo; a janela inteira só é fotografada quando a árvore anda ou um ponto é gasto. O overlay não move a árvore nem clica por você.
  - *no seu guia* aparece quando o ponto tem o contorno azul do guia que você carregou no jogo.
  - Pontos de conjunto de armas ficam fora do plano.
- *Pronto para mapas?* (botão no Início e no Check-up) compara a build com um alvo por tier. É um guia: 75% de resistência, e dano e vida tirados de um guia do tier 15 e ajustados pela força dos monstros. Os números ficam em `nucleo/saude.js` (`MAPAS`).
- *Seguir* mostra o que falta no seu personagem para chegar numa build de outra pessoa: passivas (na ordem, com a marca na árvore do jogo), gemas e itens. Copie o link e clique em *Seguir o link que copiei*. Vale guia do Mobalytics, personagem do poe.ninja, link ou código do Path of Building.
  - Guia com várias etapas (leveling, mapas, endgame): o overlay sugere a etapa pelos pontos que você já tem, e você pode escolher outra.
  - O guia fica separado: a sua build não muda. O Mobalytics e o poe.ninja são lidos sem login e sem imagens, vídeo nem anúncios. Só abre uma janela se o site pedir uma verificação; responda nela.
- *Atualizar build* (botão no Início e no alto do Check-up) diz de quando é a build e abre o Path of Building para importar o personagem de novo. Ao salvar lá, o overlay relê sozinho.

**Aba Campanha:** cada área que falta mostra onde fica, o passo a passo e a recompensa. Clique para marcar como feito. O que já está feito fica recolhido no fim. As áreas pelas quais você passou são marcadas sozinhas, mesmo as que você tinha desmarcado antes de chegar nelas; as que dão recompensa permanente só com o seu clique ou com *Conferir bônus da campanha*. Se você desmarcar uma quest que já foi feita, uma linha avisa. Ela volta marcada quando o overlay abrir de novo. Se marcar uma que você ainda não fez, a linha fica vermelha na hora: ou a árvore mostra que a recompensa falta, ou o registro do jogo (`Client.txt`) mostra que você não chegou lá. *Conferir bônus da campanha* também conta os pontos de passiva: um por nível e dois por quest de pontos, usados ou não. Se faltar algum, ele diz quantos e de quais quests podem ser. O registro do jogo também mostra o nível de quem está no seu grupo: o overlay reconhece o seu personagem pela build que você importou e salvou no Path of Building, e pergunta quando não dá para saber. As ilhas do Ato 4 são livres: estar numa não marca as outras.

**Aba Melhorias, Rápida:** escolha o lugar, o que você quer (mais dano, mais escudo de energia, mais vida...) e quanto quer pagar. O nível é o do seu personagem. O overlay faz uma busca para cada mod que mais pesa na sua build, lê os melhores de cada uma e testa todos no Path of Building. Quando o item tira resistência, velocidade ou espírito, ou falta atributo, ele avisa. *Procurar mais* lê os seguintes. Para juntar mais de uma coisa, como escudo de energia e resistências, clique em *Usar a busca Avançada*: ela abre com o lugar, o objetivo e o preço que você já escolheu. As regras ficam em `nucleo/rapida.js`.

*Qualquer lugar* faz isso em todas as peças, uma por uma, e mostra o melhor item de cada uma, ou por que não achou. O limite de preço vale para cada item. Os filtros marcados em *Avançada* não entram. Dá para ver primeiro o maior ganho ou o melhor custo-benefício. No fim vêm as runas para os encaixes vazios: elas, os orbes e as gemas brutas são comprados dentro do jogo (Currency Exchange, com a Ange ou a Alva), e *Copiar nome* copia o nome para procurar lá.

**Avançada:** escolha o lugar (Anel 1, Luvas...), o que melhorar, o nível, o preço máximo e a moeda dele, e clique em *Achar itens melhores*. O limite vale para itens anunciados em qualquer moeda, pelo câmbio. *Comprar* abre no navegador uma busca com compra imediata e os filtros daquele item já preenchidos (tipo, defesa ou DPS, mods, nível e preço máximo), para você mudar o que quiser. O Path of Building diz quais mods valem mais para a sua build, isso vira uma busca no trade, e cada item achado é calculado na sua build. Em *Mods que eu quero no item* você marca os mods que quer (nível de magias, dano de magia...), com o valor mínimo de cada um, e diz se o item precisa ter todos ou só alguns. Cada lugar guarda as suas. O número grande é o ganho do item como está à venda. Embaixo aparece o ganho com as suas runas e unção, e quantos encaixes faltam para isso.
*Totais que eu quero no item* pede o número do item inteiro em vez de um mod: escudo, armadura, evasão, DPS da arma, vida, resistências, atributos, mana. Todo item achado cumpre os mínimos. Escudo, armadura, evasão e DPS contam como no site, com 20% de qualidade; o resultado mostra também o número de verdade. *Mostrar primeiro* ordena pelo maior total escolhido, e aí aparecem também itens que não ajudam a build. As contas ficam em `nucleo/totais.js`.
Ao clicar num lugar, o painel já mostra os mods que mais ajudam a sua build ali, quais o seu item já tem e quais nele não ajudam em nada. Clique num deles para marcar, ou use *Marcar os melhores*.
**Build inteira** procura em todos os lugares de uma vez. Diga um valor total ou um valor por item, desmarque os lugares que não quer mexer e clique em *Procurar para a build inteira*. O overlay junta os melhores achados de cada lugar e o Path of Building calcula os conjuntos inteiros, com resistências e atributos, para ficar com o que mais ajuda dentro do valor. *Comprar* abre um item e *Abrir os links* abre todos. O site deixa fazer poucas buscas a cada 5 minutos: cada lugar gasta de uma a três e cada link aberto gasta uma; se acabarem, o overlay espera.
Uma busca traz dezenas de itens; *Ler mais* lê os próximos sem gastar outra busca. *Abrir busca com pesos* abre no navegador uma busca mais certeira, que o site só aceita com login; copie um item de lá e clique em *Conferir item copiado*.

## Onde mudar

| Quero mudar | Arquivo |
|---|---|
| cores e tamanho do painel | `telas/painel.css` |
| o que aparece no painel | `telas/painel.js` |
| os botões da tela inicial | `telas/inicio.js` |
| o que aparece na aba Build | `telas/build.js` |
| quando ele diz usar, vender ou deixar | `telas/veredito.js` |
| explicações dos mods | `telas/explicar.js` |
| check-up, itens atrasados e alvos dos mapas | `nucleo/saude.js` |
| textos em português | `telas/idiomas.js` |
| teclas e valores de fábrica | `nucleo/config.js` |
| como o preço é escolhido | `nucleo/mercado.js` (`estimar`, `montarBusca`) |
| como os itens melhores são procurados | `nucleo/melhorias.js` (números no começo) |
| como o conjunto da build inteira é escolhido | `nucleo/conjunto.js` |
| números tirados do Path of Building | `motor-pob/motor.lua` (`ESTATISTICAS`) |
| importação de builds por código ou link | `nucleo/importar.js` |
| seguir uma build: leitura do guia, etapas e o que falta | `nucleo/guia.js`, `telas/guia.js` |
| atualização do Path of Building | `nucleo/atualizar.js` |
| atualização do overlay | `nucleo/versao.js`; o repositório fica em `package.json` (`repositorio`) |
| tradução dos itens do jogo em português | `nucleo/portugues.js`; o dicionário é refeito com `ferramentas/gerar-pt.js` |
| leitura do inventário por imagem | `nucleo/grade.js`, e os números em `nucleo/digitos.js` |
| guia dos atos | `dados/campanha.json` |
| leitura da tela de passivas | `nucleo/passivas.js` e `dados/arvore.json` |

O código fica em `resources\app`. Depois de mudar, feche o overlay (ícone perto do relógio, Sair) e abra de novo.
Os seus ajustes e o registro de erros (`overlay.log`) ficam em `%APPDATA%\my-poe2-overlay`.
Testes: `node --test` (precisa do Node; os do motor pedem as variáveis `POB` e `BUILD`).

## Publicar uma versão nova

Mude `version` no `package.json` e envie para o ramo `main`. O GitHub roda os testes, monta o zip completo e o pacote do atualizador, e publica os dois sozinho (`.github/workflows/publicar.yml`). Se um teste falhar, nada sai. Um envio sem número novo só roda os testes. O botão *Run workflow*, em [Actions > Publicar](https://github.com/thedoldi/overlay-poe2/actions/workflows/publicar.yml), faz o mesmo à mão. Os programas instalados avisam em até uma hora. Se `electron` mudar de número principal no `package.json`, o atualizador pede o download completo.

## Regras seguidas

- Uma leitura da tela ou da área de transferência por tecla apertada. Nenhuma tecla ou clique é enviado ao jogo.
- O limite de buscas do site de trade é respeitado. O painel mostra quantas ainda cabem.
- O seu login do site não é usado nem guardado.
- A pasta do Path of Building só é mudada pela atualização oficial dele, e só nos arquivos da lista oficial.

## Licenças

- O código deste overlay é do autor. Ele está aberto para leitura; para reutilizar ou redistribuir, peça antes.
- Path of Building e LuaJIT: licença MIT; zlib: licença zlib. Textos em `motor-pob/terceiros/`. O `luajit.exe` foi compilado do código oficial (commit 2460b3f), com um manifesto que liga UTF-8.
- Dicionário de itens em português: Exiled Exchange 2, licença MIT, texto em `dados/LICENCA-exiled-exchange-2.txt`.
- Electron: licença junto do programa.
- O Olho de Gato (© Buzi) serviu só de referência do que um overlay faz. Nenhum código, texto ou imagem dele está aqui: a licença dele não permite publicar cópias nem versões modificadas.
- This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
