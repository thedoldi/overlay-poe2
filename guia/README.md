# Guia: do Path of Building ao overlay

O overlay mostra o preço dos itens e diz quanto cada um melhora o seu personagem. Preços e guia da campanha funcionam sem instalar mais nada. Para comparar itens com a sua build, ele usa o Path of Building (PoB), que é grátis.

Se você só quer preços, pule para a parte 3.

## 1. Instalar o Path of Building

1. Abra a [página oficial de download](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest).
2. Em **Assets**, baixe o arquivo que termina em **Setup.exe**.
3. Abra o arquivo e siga a instalação.
4. Abra o Path of Building.

> ⚠️ Existe um Path of Building para cada jogo. Confira se o nome tem **PoE2**: o do primeiro Path of Exile não serve.

## 2. Importar o seu personagem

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

## 3. Baixar e abrir o overlay

Precisa de Windows 10 (versão 1903 ou mais nova) ou Windows 11, de 64 bits.

1. Abra a [página da última versão](https://github.com/thedoldi/overlay-poe2/releases/latest) e baixe o arquivo **Overlay-POE2-….zip** (perto de 160 MB). O arquivo `overlay-codigo.json.gz` é só do atualizador; ignore.
2. Clique com o botão direito no zip, escolha **Extrair tudo** e use uma pasta sua, como Documentos. Não abra o programa de dentro do zip.
3. Abra **My PoE2 Overlay.exe**.
4. O Windows pode avisar que não conhece o programa, porque ele não tem assinatura digital. Se você baixou da página acima, clique em **Mais informações** e em **Executar assim mesmo**.
5. No jogo, em Opções > Gráficos, use **Janela** ou **Janela sem borda**. Em tela cheia o overlay não aparece por cima.

Aparece uma bolinha na tela com a porcentagem do ato em que você está. Clique para abrir o painel, ou segure e arraste para mudar de lugar. O **–** no alto do painel volta para a bolinha.

## 4. Ligar o overlay à sua build

Se você salvou a build na parte 2, o overlay já usa a **última salva** no Path of Building. Só confira:

1. No painel, clique em **Ajustes** (embaixo, à esquerda).
2. Em **Build**, deixe **Última salva** ou escolha outra da lista.
3. Clique em **Testar o calculador**. Se aparecer “Funcionando”, com o nome da build, o nível e o DPS, está pronto.

![Ajustes do overlay, parte do Path of Building](imagens/ajustes-build.png)
*A parte do Path of Building nos Ajustes, com o teste do calculador embaixo. Os valores são de exemplo.*

O Path of Building precisa estar instalado, mas não precisa ficar aberto.

**Não quer ligar a sua conta?** Em **Importar uma build**, nos Ajustes, cole um código do Path of Building ou um link do pobb.in, maxroll ou poe.ninja e clique em **Importar e usar**. Essa build passa a valer como sua.

## 5. Usar no jogo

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

### Ver se um item vale a pena

Passe o mouse no item e aperte Ctrl+C. O painel abre com uma palavra:

- **Usar:** é melhor que o seu.
- **Guardar:** é melhor, mas falta nível ou atributo.
- **Vender:** não ajuda você, mas vale dinheiro.
- **Deixar:** não ajuda e vende por pouco.

Embaixo aparecem o preço, a mudança no dano (DPS) e na vida efetiva (EHP, quanto dano você aguenta), e o que cada mod faz. Se você equipar o item, clique em **Estou usando este item** para as próximas contas já valerem com ele.

![Aba Item com um item copiado](imagens/item.png)
*A aba Item depois do Ctrl+C. Item, preço e ganhos são de exemplo.*

### Achar um item melhor para comprar

1. Em **Melhorias > Rápida**, escolha o lugar: arma, elmo, anel…
2. Escolha o que quer: mais dano, mais vida, mais escudo de energia…
3. Diga quanto quer pagar e clique em **Achar o melhor**.
4. Clique em **Comprar** no item escolhido. O site de trade abre no navegador com os filtros prontos.

![Busca Rápida na aba Melhorias](imagens/rapida.png)
*A busca Rápida: lugar, objetivo e preço.*

**Qualquer lugar** procura em todas as peças e leva de 1 a 5 minutos. Para juntar metas, como escudo de energia e resistências, use **Usar a busca Avançada**. Em **Build inteira** você dá um valor total e ele monta o conjunto.

Runas, orbes e gemas brutas não passam pelo site: compre no próprio jogo, no Currency Exchange. O overlay copia o nome para você procurar.

### Saber onde pôr os pontos da árvore

1. Abra a árvore no jogo (P).
2. No **Início**, clique em **Onde pôr meus pontos**.
3. Clique num ponto da lista para ver o caminho marcado em cima da árvore do jogo. Se ele estiver fora da tela, uma seta mostra o lado.

A marca apaga sozinha quando os pontos acabam ou a árvore fecha.

### Consertar o que está fraco

**Build > Check-up** lista os problemas, do pior para o menor, com o conserto mais barato de cada um. **Pronto para mapas?**, no Início, compara a sua build com cada tier.

### Seguir a build de outra pessoa

1. Copie o link: um guia do Mobalytics, um personagem do poe.ninja ou um link ou código do Path of Building.
2. Em **Build > Seguir**, clique em **Seguir o link que copiei**.
3. Escolha a etapa (o overlay sugere uma) e veja as passivas, gemas e itens que faltam.

![Aba Build, Seguir, com etapas e passivas que faltam](imagens/seguir.png)
*Seguindo um guia do Mobalytics: as etapas no alto e o que falta embaixo.*

O guia fica separado: a sua build não muda.

### Não perder recompensas da campanha

A aba **Campanha** mostra, em cada ato, onde ir, o passo a passo e a recompensa. Com a árvore aberta (P), clique em **Conferir bônus da campanha**: ele marca o que você já pegou e avisa se falta algum ponto de passiva.

![Aba Campanha com recompensas que faltam](imagens/campanha.png)
*A aba Campanha. Em vermelho, o que parece ter ficado para trás.*

## 6. Manter tudo atualizado

O overlay compara tudo com a build salva. Se ela estiver velha, os ganhos saem errados.

- **Trocou um item:** copie com Ctrl+C e clique em **Estou usando este item**. Vale só no overlay; o arquivo do Path of Building não muda.
- **Mudou a árvore, as gemas ou vários itens:** no Início, clique em **Atualizar build** e em **Abrir o Path of Building**. Repita “Trazer o personagem”, da parte 2, e salve. O overlay relê sozinho.
- **Saiu versão nova do overlay:** ele avisa e só instala se você clicar. Seus ajustes e builds ficam como estão.
- **Saiu versão nova do Path of Building:** o overlay atualiza sozinho quando ele está fechado. Dá para desligar nos Ajustes.

## 7. Se algo der errado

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
