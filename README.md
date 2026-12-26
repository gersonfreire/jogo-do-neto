# 🏁 Volta dos Carrinhos

Jogo simples de pilotagem de carros, feito para uma criança de 7 anos jogar
com a família pelo navegador, sem instalar nada e sem criar conta.

O carrinho anda sozinho, numa velocidade tranquila e igual para todos.
A criança só **vira para a esquerda e para a direita** com botões enormes,
segue o portão que brilha, coleta estrelas e completa **2 voltas ou
2 minutos**. Sem batida com dano, sem eliminação, sem compras e sem chat.

O plano completo está em
[`docs/plano-de-implementacao.md`](docs/plano-de-implementacao.md).

## Como rodar

Precisa só do Node.js 18 ou mais novo. Sem dependências para instalar:

```bash
npm start
```

Depois abra <http://localhost:3000> no navegador. Para jogar com a
família em outros aparelhos da mesma rede de casa, abra pelo endereço
que o servidor mostra ao iniciar (`http://192.168.…:3000`, por exemplo):
assim o QR Code da sala aponta para um endereço que o celular alcança.

## Como jogar com a família

1. Uma pessoa toca em **Criar sala**, depois de escolher o carrinho
   (desenho e cor), e recebe um **código de 6 letras e números** e um
   **QR Code**.
2. As outras tocam em **Entrar com código**, digitam o código — ou leem
   o QR Code com a câmera, que já abre a página com o código preenchido.
   A sala aceita de **2 a 4 jogadores**; cor repetida o jogo troca
   sozinho.
3. Quem criou a sala toca em **Começar a corrida**. Três luzes acendem
   e todo mundo larga junto, cada um no seu aparelho, vendo os mesmos
   carrinhos e o mesmo placar.
4. Encostar em outro carrinho é só um empurrãozinho de borracha. Quem
   fica muito para trás ganha uma ajudinha discreta de velocidade até
   alcançar o grupo.
5. No fim, **Correr de novo** volta todo mundo à sala de espera com o
   mesmo código. Quem criou a sala pode fechá-la a qualquer momento, e
   ela expira sozinha depois de 30 minutos sem uso.

Não há lista de salas públicas nem busca de jogadores: sem o código,
ninguém entra. Também dá para **jogar sozinho**, para treinar.

## Controles

- **Celular/tablet**: segurar os botões enormes ◀ e ▶ nas laterais.
- **Computador**: setas do teclado (ou A/D), ou segurar o mouse do lado
  para onde quer virar.
- **🐢 devagar**: botão opcional que deixa o carrinho mais lento na curva.
  Dá para segurar virar e devagar ao mesmo tempo, com dois dedos.
- **⏸ pausa**: no jogo sozinho, para e continua quando quiser; trocar de
  aplicativo pausa sozinho. Na corrida com a família não há pausa numa
  tela só.
- Sair da pista para a grama só desacelera, com uma setinha verde apontando
  de volta; as bordas são macias e o carrinho nunca fica travado — nem
  sem apertar nada, nem segurando um lado só a corrida inteira.

## Testes

```bash
npm test
```

## Estrutura

```text
cliente/        telas, desenho da pista e controles (Canvas 2D)
servidor/       arquivos do jogo, salas e WebSocket (sem dependências)
compartilhado/  lógica pura (pista, movimento, corrida multiplayer,
                salas e QR Code), a mesma no servidor e nos testes
testes/         testes da lógica, das salas, do QR Code e do servidor,
                incluindo duas janelas correndo a mesma corrida
docs/           plano, segurança infantil e página para os responsáveis
```

O servidor é a autoridade da corrida multiplayer: ele move os
carrinhos, valida portões e estrelas e mantém o placar, mandando a foto
da corrida 15 vezes por segundo. O cliente só diz "esquerda", "direita"
e "devagar" — nunca posição nem velocidade. Salas, jogadores e placares
vivem só na memória e somem quando a sala fecha; não há banco de dados.

## Segurança infantil

O jogo não pede nome, conta, foto nem qualquer dado pessoal, não tem chat
nem contato com estranhos, não tem publicidade nem compras. Detalhes em
[`docs/seguranca-infantil.md`](docs/seguranca-infantil.md) e
[`docs/para-responsaveis.md`](docs/para-responsaveis.md).

## Estado

Etapas 1, 2 e 3 prontas: estrutura do projeto, pilotagem de um jogador
completa e **salas e multiplayer** — criar sala com código e QR Code,
entrar com código, escolha de carrinho e cor, sala de espera, largada
com três luzes, sincronização pelo servidor com interpolação na tela,
empurrãozinho entre carrinhos, ajudinha para quem ficou para trás,
placar de todos, tela de fim e "Correr de novo", com testes incluindo
duas conexões correndo a mesma corrida e vendo o mesmo placar. A próxima
etapa do plano traz reações prontas e acabamento (sons, confetes,
silenciar e reduzir movimento, telas de "Como jogar").

Limites honestos desta etapa: ainda não foi testado em aparelhos reais
nem com a criança; se a conexão de um jogador cair no meio da corrida, o
carrinho dele segue reto sem comando e a reconexão com o mesmo código é
a etapa de robustez do plano; o QR Code guarda o endereço pelo qual a
página foi aberta, então para a família entrar de outro aparelho o jogo
precisa ser aberto pelo endereço da rede de casa (ou pelo endereço
publicado, na etapa de publicação).

## Licença

MIT — veja [`LICENSE`](LICENSE).
