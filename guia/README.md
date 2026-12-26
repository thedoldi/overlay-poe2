# Guia do overlay de Path of Exile 2

O overlay mostra o preço dos itens e diz quanto cada um melhora o seu personagem. Cada parte abaixo explica uma tela ou uma tarefa.

Preços e guia da campanha funcionam só com o overlay. Para comparar itens com a sua build, ele usa o Path of Building (PoB), que é grátis. Se você só quer preços, comece em [Baixar o overlay](#baixar-o-overlay).

<!-- grupo: Começar -->

## Instalar o Path of Building

1. Abra a [página oficial de download](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest).
2. Em **Assets**, baixe o arquivo que termina em **Setup.exe**.
3. Abra o arquivo e siga a instalação.
4. Abra o Path of Building.

> ⚠️ Existe um Path of Building para cada jogo. Confira se o nome tem **PoE2**: o do primeiro Path of Exile não serve.

## Importar o personagem

O Path of Building é todo em inglês; os nomes em negrito são os botões como aparecem nele.

### Ligar a sua conta

1. Se o programa abrir numa lista de builds, clique em **New**. Se já abrir numa build vazia, siga em frente.
2. No alto, à esquerda, clique em **Import/Export Build**.
3. Clique em **Authorize with Path of Exile**. O navegador abre no site do jogo.
4. Entre na sua conta e autorize. Você tem 60 segundos; se passar, clique no botão de novo.
5. Volte ao Path of Building. A lista dos seus personagens carrega sozinha. Se aparecer um botão **Start**, clique nele.

A senha é digitada só no site oficial do jogo, em pathofexile.com. O overlay nunca pede a sua conta.

### Trazer o personagem

1. Escolha o personagem na lista. O filtro **League** ajuda se você tem muitos.
2. Clique em **Passive Tree and Jewels**. Isso traz a árvore e as joias.
3. Deixe **Delete skills** e **Delete equipment** marcados e clique em **Items and Skills**. Isso traz os itens e as gemas.
4. Em **Main Skill**, à esquerda, escolha a habilidade com que você mais bate. O dano que o overlay mostra é o dela.
5. Clique em **Save**, no alto (ou Ctrl+S). Dê um nome à build e salve.

> ⚠️ Não pule o **Save**. O overlay só enxerga a build depois de salva.

## Baixar o overlay

Precisa de Windows 10 (versão 1903 ou mais nova) ou Windows 11, de 64 bits.

1. Abra a [página da última versão](https://github.com/thedoldi/overlay-poe2/releases/latest) e baixe o arquivo **Overlay-POE2-….zip** (perto de 160 MB). O arquivo `overlay-codigo.json.gz` é só do atualizador; ignore.
2. Clique com o botão direito no zip, escolha **Extrair tudo** e use uma pasta sua, como Documentos. Não abra o programa de dentro do zip.
3. Abra **My PoE2 Overlay.exe**.
4. O Windows pode avisar que não conhece o programa, porque ele não tem assinatura digital. Se você baixou da página acima, clique em **Mais informações** e em **Executar assim mesmo**.
5. No jogo, em Opções > Gráficos, use **Janela** ou **Janela sem borda**. Em tela cheia o overlay não aparece por cima.

Aparece uma bolinha na tela com a porcentagem do ato em que você está. Clique para abrir o painel, ou segure e arraste para mudar de lugar. O **–** no alto do painel volta para a bolinha.

## Ligar à sua build

Se você salvou a build em [Importar o personagem](#importar-o-personagem), o overlay já usa a **última salva** no Path of Building. Só confira:

1. No painel, clique em **Ajustes** (embaixo, à esquerda).
2. Em **Build**, deixe **Última salva** ou escolha outra da lista.
3. Clique em **Testar o calculador**. Se aparecer “Funcionando”, com o nome da build, o nível e o DPS, está pronto.

![Ajustes do overlay, parte do Path of Building](imagens/ajustes-build.png)
*A parte do Path of Building nos Ajustes, com o teste do calculador embaixo. Os valores são de exemplo.*

O Path of Building precisa estar instalado, mas não precisa ficar aberto.

**Não quer ligar a sua conta?** Em **Importar uma build**, nos Ajustes, cole um código do Path of Building ou um link do pobb.in, maxroll ou poe.ninja e clique em **Importar e usar**. Essa build passa a valer como sua.

<!-- grupo: Telas do overlay -->

## Tela inicial e teclas

Tudo o que você usa mais está em **Início**, a um clique. O overlay não envia teclas nem cliques ao jogo: ele só lê a tela ou o item que você copiou.

![Tela Início do overlay](imagens/inicio.png)
*A tela Início.*

| Tecla | O que faz |
| --- | --- |
| Ctrl+C em cima do item | Preço, se vale a pena e quanto muda na sua build |
| Ctrl+Shift+E | Preços do inventário, do Ritual ou da Expedição abertos na tela |
| Ctrl+Shift+Q | Com a árvore aberta (P), confere os bônus da campanha |
| Ctrl+Shift+O | Mostra ou esconde o painel |
| Ctrl+Shift+K | Troca entre bolinha e painel |
| Ctrl+Shift+M | Solta ou prende o painel, para arrastar |

Dá para trocar as teclas nos Ajustes, menos o Ctrl+C.

## Preço de um item

Passe o mouse no item e aperte Ctrl+C. O painel abre com uma palavra:

- **Usar:** é melhor que o seu.
- **Guardar:** é melhor, mas falta nível ou atributo.
- **Vender:** não ajuda você, mas vale dinheiro.
- **Deixar:** não ajuda e vende por pouco.

Embaixo aparecem o preço, a mudança no dano (DPS) e na vida efetiva (EHP, quanto dano você aguenta), e o que cada mod faz. Se você equipar o item, clique em **Estou usando este item** para as próximas contas já valerem com ele.

![Aba Item com um item copiado](imagens/item.png)
*A aba Item depois do Ctrl+C. Item, preço e ganhos são de exemplo.*

## Preços na tela

Serve para ver de uma vez quanto valem as moedas, runas e outros itens de pilha.

1. Abra no jogo o inventário, o Ritual ou a lista da Expedição.
2. Aperte Ctrl+Shift+E, ou clique em **Preços na tela** no Início.
3. No inventário e no Ritual, o preço aparece em cima de cada quadrado, em exalted. A letra **d** quer dizer divine.

![Lista de preços do que está na tela](imagens/precos-tela.png)
*O painel soma o que achou na tela. Preços de exemplo.*

O sinal **~** marca um item com desenho igual ao de uma versão mais cara; o preço mostrado é o da mais barata. Para equipamentos, use o Ctrl+C.

## Busca Rápida

É a pesquisa básica: você diz o lugar, o que quer e quanto paga, e o overlay acha um item melhor que o seu.

1. Abra **Melhorias > Rápida**, ou clique em **Achar item melhor** no Início.
2. Escolha o **lugar**: arma, elmo, anel…
3. Em **Eu quero**, escolha um objetivo: mais dano, mais sobrevivência, mais escudo de energia…
4. Em **Pagar até**, escolha a moeda (Ex, Chaos ou Div) e o valor. Clique no número para digitar.
5. Clique em **Achar o melhor**.

![Resultado da busca Rápida](imagens/rapida-resultado.png)
*O melhor item aparece primeiro. Itens, preços e ganhos são de exemplo.*

### Como ler o resultado

- **Número verde grande:** quanto você ganha ao trocar o seu item por este.
- **Falta:** atributo que você ainda não tem para usar o item.
- **Você perde:** resistência, velocidade ou espírito que some na troca.
- **Comprar:** abre o site de trade no navegador, com os filtros daquele item prontos.
- **Procurar mais:** testa os próximos da lista.

**Qualquer lugar** procura em todas as peças e mostra a melhor de cada uma. Leva de 1 a 5 minutos.

Runas, orbes e gemas brutas não passam pelo site: compre no próprio jogo, no Currency Exchange. O overlay copia o nome para você procurar.

## Busca Avançada

Use quando o item precisa ter várias coisas ao mesmo tempo, como escudo de energia e resistências.

1. Abra **Melhorias > Avançada** e escolha o lugar.
2. Em **Totais que eu quero no item**, clique no que ele precisa ter e ajuste o mínimo de cada um. Vale a soma do item inteiro.
3. Se quiser mods específicos, clique em **Escolher mods**. **Marcar os melhores** já marca os que mais ajudam a sua build.
4. Com mais de um mod marcado, diga se o item precisa ter todos ou só alguns.
5. Ajuste o nível, o preço máximo e a moeda, e clique em **Achar itens melhores**.

![Busca Avançada com dois totais marcados](imagens/avancada.png)
*Um elmo com pelo menos 150 de escudo de energia e 60 de resistência. Valores de exemplo.*

Não achou nada? Baixe um dos mínimos, peça menos mods ou aumente o preço.

## Build inteira

Você diz quanto quer gastar no total, e o overlay escolhe o conjunto de itens que mais ajuda.

1. Abra **Melhorias > Build inteira**.
2. Escolha o que melhorar: dano, sobrevivência ou os dois.
3. Em **Orçamento**, use **Um total** ou **Por item**, e ponha o valor.
4. Desmarque os lugares que você não quer trocar.
5. Clique em **Procurar para a build inteira**.

![Regras da busca para a build inteira](imagens/build-inteira.png)
*Aqui o cinto fica de fora. Valores de exemplo.*

No fim, **Comprar** abre um item e **Abrir os links** abre todos. O site de trade limita as buscas; se elas acabarem, o overlay espera e continua sozinho.

## Check-up

**Build > Check-up** lista o que está fraco, do pior para o menor. Clique num problema para ver o detalhe e o conserto mais barato.

![Check-up com quatro problemas](imagens/checkup.png)
*O botão amarelo já procura o item que conserta. Valores de exemplo.*

Se você mudou algo no Path of Building, clique em **Conferir de novo**.

## Pronto para mapas?

O botão **Pronto para mapas?**, no Início, compara a sua build com cada tier e diz o que melhorar primeiro.

![Comparação da build com cada tier](imagens/mapas.png)
*Verde está pronto, amarelo está quase e vermelho ainda não. Valores de exemplo.*

É um guia, não uma regra: 75% de resistência é o alvo de costume.

## Pontos da árvore

1. Abra a árvore no jogo (P).
2. No Início, clique em **Onde pôr meus pontos**. O overlay lê da tela o que você já pegou e quantos pontos estão livres.
3. Escolha dano, sobrevivência ou os dois.
4. Clique num ponto da lista para ver o caminho marcado em cima da árvore do jogo. Se ele estiver fora da tela, uma seta mostra o lado.

![Plano de pontos da árvore](imagens/arvore.png)
*Os pontos aparecem na ordem que rende mais. Valores de exemplo.*

Quem pega os pontos é você: o overlay não clica no jogo. A marca apaga sozinha quando os pontos acabam ou a árvore fecha.

## Seguir uma build

1. Copie o link: um guia do Mobalytics, um personagem do poe.ninja ou um link ou código do Path of Building.
2. Em **Build > Seguir**, clique em **Seguir o link que copiei**.
3. Escolha a etapa (o overlay sugere uma) e veja as passivas, gemas e itens que faltam.

![Aba Build, Seguir, com etapas e passivas que faltam](imagens/seguir.png)
*Seguindo um guia do Mobalytics: as etapas no alto e o que falta embaixo.*

O guia fica separado: a sua build não muda.

## Campanha

A aba **Campanha** mostra, em cada ato, onde ir, o passo a passo e a recompensa. Com a árvore aberta (P), clique em **Conferir bônus da campanha**: ele marca o que você já pegou e avisa se falta algum ponto de passiva.

![Aba Campanha com recompensas que faltam](imagens/campanha.png)
*A aba Campanha. Em vermelho, o que parece ter ficado para trás.*

<!-- grupo: Mais -->

## Craft de anel

<!-- arquivo: craft-de-aneis.html -->

O passo a passo completo, com o anel desenhado em cada etapa, está na aba **Craft de anel** da versão em HTML (`guia/index.html`). A receita, em resumo:

1. Compre um anel **azul**, item level 82, com 1 prefixo e 1 sufixo que você quer.
2. Use uma **essência** para virar raro com um mod garantido.
3. Ponha 20% de qualidade do tipo de mod que você busca, com catalisadores.
4. Ative o **Omen of Catalysing Exaltation** e use o **Perfect Exalted Orb**. Repita até sobrar um espaço.
5. Preencha o último espaço com **Desecrate**, que deixa escolher entre 3 opções.
6. Termine com a qualidade final e o implícito.

Baseado no [vídeo do ChibaTTV](https://www.youtube.com/watch?v=b5S_XVbwIco).

## Manter atualizado

O overlay compara tudo com a build salva. Se ela estiver velha, os ganhos saem errados.

- **Trocou um item:** copie com Ctrl+C e clique em **Estou usando este item**. Vale só no overlay; o arquivo do Path of Building não muda.
- **Mudou a árvore, as gemas ou vários itens:** no Início, clique em **Atualizar build** e em **Abrir o Path of Building**. Repita a parte “Trazer o personagem” de [Importar o personagem](#importar-o-personagem) e salve. O overlay relê sozinho.
- **Saiu versão nova do overlay:** ele avisa e só instala se você clicar. Seus ajustes e builds ficam como estão.
- **Saiu versão nova do Path of Building:** o overlay atualiza sozinho quando ele está fechado. Dá para desligar nos Ajustes.

## Se algo der errado

| O que acontece | O que fazer |
| --- | --- |
| O overlay não aparece por cima do jogo | Troque o jogo para Janela ou Janela sem borda. Depois aperte Ctrl+Shift+O. |
| “Nenhuma build salva” | Abra o Path of Building, importe o personagem e clique em **Save**. |
| “A pasta do Path of Building (PoE2) não foi achada” | Nos Ajustes, em **Pasta do Path of Building**, clique em **Escolher…** e aponte a pasta onde você instalou. |
| O DPS parece errado | Confira a **Main Skill** no Path of Building e salve de novo. |
| “Habilidades salvas em dobro” | Importe de novo com **Delete skills** marcado e salve. |
| Ctrl+Shift+E não lê nada | No Windows, em Configurações > Hora e idioma, adicione o idioma Inglês (Estados Unidos). |
| Uma tecla não responde | Outro programa pode estar usando a mesma, como o Olho de Gato. Feche o outro ou troque a tecla nos Ajustes. |
| A busca fica esperando | O site de trade limita as buscas. O overlay continua sozinho quando ele libera. |
| Um mod aparece em vermelho, “sem tradução” | Acontece com o jogo em português. Esse mod fica fora da conta. Em inglês tudo funciona. |

Para fechar de verdade, clique com o botão direito no ícone perto do relógio e escolha **Sair**. Para desinstalar, feche o overlay e apague a pasta dele e a pasta `%APPDATA%\my-poe2-overlay`.
