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

## Publicar para a família (link com HTTPS)

Para jogar de qualquer lugar, o jogo vai para uma hospedagem pequena
com domínio e HTTPS, e a família recebe um link só. O servidor já está
pronto para isso — imagem no `Dockerfile`, verificação de saúde em
`/saude`, redirecionamento para o endereço cifrado e configuração por
variáveis de ambiente (`PORT`, `HOST`, `CONFIAR_PROXY`,
`ENDERECO_PUBLICO`). O passo a passo, com os dois caminhos (plataforma
de contêiner ou servidor próprio com Caddy) e a conferência de menos
de um minuto, está em [`docs/publicacao.md`](docs/publicacao.md). Quem
estiver longe entra pelo botão **📩 Compartilhar convite** da sala de
espera, que manda o link com o código pelo compartilhamento do
aparelho ou copia para colar na conversa da família.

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
   alcançar o grupo. Para comemorar, os botões ❤️ 👏 🏁 👍 mandam uma
   reação pronta para a família — uma a cada dois segundos por pessoa,
   sem escrever nada: não há chat nem texto livre.
5. No fim, **Correr de novo** volta todo mundo à sala de espera com o
   mesmo código. Quem criou a sala pode fechá-la a qualquer momento, e
   ela expira sozinha depois de 30 minutos sem uso.
6. Se o Wi-Fi cair no meio da corrida, o carrinho espera parado no
   **acostamento** por até **20 segundos** e a tela tenta voltar sozinha
   para a mesma vaga, com o mesmo código — a corrida dos outros não
   para. Recarregar a página também volta para a mesma vaga. Se não
   voltar no prazo, o carrinho sai da corrida sem punição para ninguém.

Não há lista de salas públicas nem busca de jogadores: sem o código,
ninguém entra. Também dá para **jogar sozinho**, para treinar.

## Controles

- **Celular/tablet**: segurar os botões enormes ◀ e ▶ nas laterais.
- **Computador**: setas do teclado (ou A/D), ou segurar o mouse do lado
  para onde quer virar.
- **🐢 devagar**: botão opcional que deixa o carrinho mais lento na curva.
  Dá para segurar virar e devagar ao mesmo tempo, com dois dedos.
- **❓ Como jogar**: três desenhos curtos na tela inicial — entrar na
  sala, virar com os botões grandes e seguir o portão que brilha.
- **🔊 som / ✨ movimento**: botões no topo para silenciar e para
  reduzir o movimento. Os sons são gerados no aparelho, baixinhos —
  motorzinho, estrela, portão, largada e comemoração, sem buzina.
  Com movimento reduzido, os confetes não caem e nada balança; quem já
  pediu isso no aparelho começa assim. As duas escolhas ficam só no
  aparelho e nunca vão para o servidor.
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
                salas, QR Code, reações, acabamento, reconexão e
                convite), a
                mesma no servidor e nos testes
testes/         testes da lógica, das salas, do QR Code, das reações,
                da reconexão e do servidor,
                incluindo duas janelas correndo a mesma corrida
docs/           plano, segurança infantil, página para os responsáveis
                e guia de publicação
```

O servidor é a autoridade da corrida multiplayer: ele move os
carrinhos, valida portões e estrelas e mantém o placar, mandando a foto
da corrida 15 vezes por segundo. O cliente só diz "esquerda", "direita"
e "devagar" e um dos quatro ids de reação pronta — nunca posição,
velocidade nem texto livre. Salas, jogadores e placares
vivem só na memória e somem quando a sala fecha; não há banco de dados.

## Segurança infantil

O jogo não pede nome, conta, foto nem qualquer dado pessoal, não tem chat
nem contato com estranhos, não tem publicidade nem compras. Detalhes em
[`docs/seguranca-infantil.md`](docs/seguranca-infantil.md) e
[`docs/para-responsaveis.md`](docs/para-responsaveis.md).

## Estado

Etapas 1, 2, 3, 4, 5 e 6 prontas: estrutura do projeto, pilotagem de um
jogador completa, **salas e multiplayer** — criar sala com código e QR
Code, entrar com código, escolha de carrinho e cor, sala de espera,
largada com três luzes, sincronização pelo servidor com interpolação
na tela, empurrãozinho entre carrinhos, ajudinha para quem ficou para
trás, placar de todos, tela de fim e "Correr de novo" — e **reações
prontas e acabamento**: botões ❤️ 👏 🏁 👍 com limite de frequência
conferido pelo servidor, sons gerados no aparelho (motorzinho,
estrela, portão, volta, grama, largada e fim), confetes e
bandeirinhas na comemoração, botões de silenciar e de reduzir
movimento e a tela "Como jogar" em três desenhos — e **robustez**:
reconexão em 20 segundos com o carrinho esperando no acostamento
(sem coletar estrela, passar portão nem empurrar ninguém), volta
automática da tela com código + token secreto guardado só na aba,
ping do servidor para perceber queda silenciosa, expiração de sala,
trava contra adivinhação do código, teto de salas e conexões e
mensagens inválidas descartadas sem derrubar a sala — e **publicação**
preparada: servidor pronto para hospedagem com HTTPS (configuração por
ambiente, proxy confiável com origem real do visitante para a trava do
código, redirecionamento para o endereço cifrado mantendo o código do
link, HSTS, ETag, encerramento educado na troca de versão), imagem
Docker sem privilégio com verificação de saúde, exemplo de Caddy para
servidor próprio, guia de publicação com a conferência de menos de um
minuto, instrução curta para o adulto na tela inicial e botão de
compartilhar o convite na sala de espera. Os testes incluem
duas conexões correndo a mesma corrida, vendo o mesmo placar,
trocando reações sem nenhum texto digitado e uma conexão caindo no
meio da corrida e voltando para a mesma vaga sem parar os outros.
Com isso o plano do MVP está completo; o que vem depois é o uso real
da família (e, na ordem do plano, modo cooperativo, novas pistas e
carrinhos, corrida contra o relógio e PWA).

Limites honestos desta etapa: o jogo ainda não foi publicado de
verdade — domínio, conta de hospedagem e pagamento são do mantenedor,
e o guia em `docs/publicacao.md` deixa esse passo pronto para
executar, com a conferência em aparelho fora da rede de casa. Também
ainda não foi testado em aparelhos reais nem com a criança — os sons e
os confetes foram conferidos pela lógica e pelos testes, não ouvidos
nem vistos num celular de verdade; a queda de conexão foi provada
fechando a conexão nos testes, não desligando o Wi-Fi de um celular de
verdade (a volta automática depende de o navegador perceber a queda e
de a rede voltar dentro dos 20 segundos); o QR Code e o convite
guardam o endereço pelo qual a página foi aberta, então o link da
família é o endereço publicado (ou o da rede de casa, jogando em casa).

## Licença

MIT — veja [`LICENSE`](LICENSE).
