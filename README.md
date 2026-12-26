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

Depois abra <http://localhost:3000> no navegador.

## Como jogar

- **Celular/tablet**: segurar os botões enormes ◀ e ▶ nas laterais.
- **Computador**: setas do teclado (ou A/D), ou segurar o mouse do lado
  para onde quer virar.
- **🐢 devagar**: botão opcional que deixa o carrinho mais lento na curva.
  Dá para segurar virar e devagar ao mesmo tempo, com dois dedos.
- **⏸ pausa**: para e continua quando quiser; trocar de aplicativo pausa
  sozinho.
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
servidor/       servidor local que entrega os arquivos do jogo
compartilhado/  lógica pura do jogo (pista, movimento, portões, estrelas)
testes/         testes da lógica e do servidor
docs/           plano, segurança infantil e página para os responsáveis
```

## Segurança infantil

O jogo não pede nome, conta, foto nem qualquer dado pessoal, não tem chat
nem contato com estranhos, não tem publicidade nem compras. Detalhes em
[`docs/seguranca-infantil.md`](docs/seguranca-infantil.md) e
[`docs/para-responsaveis.md`](docs/para-responsaveis.md).

## Estado

Etapas 1 e 2 prontas: estrutura do projeto e pilotagem de um jogador
completa — pista fechada, carrinho andando sozinho, botões enormes,
teclado e mouse, devagar, grama que desacelera, bordas macias, portões em
ordem, estrelas, 2 voltas ou 2 minutos e tela de fim, com testes provando
que o carrinho nunca fica travado. A próxima etapa do plano traz as salas
privadas da família com código e QR Code e o multiplayer.

## Licença

MIT — veja [`LICENSE`](LICENSE).
