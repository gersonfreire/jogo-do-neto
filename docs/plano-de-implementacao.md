# Plano de implementação — Volta dos Carrinhos

Jogo multiplayer simples de pilotagem de carros, feito para uma criança de 7 anos jogar com a família, cada pessoa no seu celular, tablet ou computador, pelo navegador, sem instalar nada e sem criar conta.

## 1. A ideia

**Volta dos Carrinhos**: de 2 a 4 jogadores entram numa sala privada da família e pilotam carrinhos coloridos numa pista fechada e larga, vista de cima. O carrinho anda sozinho para a frente, numa velocidade tranquila e igual para todos; a criança só precisa **virar para a esquerda e para a direita** para seguir a pista, passar pelos portões coloridos e coletar estrelas pelo caminho. A corrida dura **2 voltas curtas ou 2 minutos**, o que acabar primeiro, e termina com comemoração para todos: quem completou as voltas aparece em destaque, mas ninguém é eliminado, nenhum carro quebra e ninguém perde pontos.

Por que esse formato funciona para a idade:

- **Pilotar sem complicar**: não há marcha, freio de mão, embreagem nem botão de acelerar para segurar. O carro anda sozinho; a criança aprende uma coisa de cada vez — virar. Um botão grande opcional de **"devagar"** ajuda nas curvas, e só.
- **Regra única e visual**: seguir a pista e passar pelo portão que brilha. Não exige leitura fluente nem contas. Botões grandes, ícones e cores fazem o trabalho; textos são curtos e sempre acompanhados de desenho.
- **Sem violência e sem susto**: não há batida com dano, capotagem, explosão nem carro saindo da pista. Encostar na grama só deixa o carrinho mais lento, com um sonzinho engraçado, e ele volta para a pista sozinho com a ajuda de setas no chão. Encostar em outro carrinho é um empurrãozinho de borracha, como carrinho de bate-bate de parque, sem ninguém rodar nem sair.
- **Sem frustração**: não há vidas, eliminação nem placar negativo. Quem fica para trás recebe uma ajudinha discreta — o carrinho anda um pouquinho mais rápido até alcançar o grupo — para a corrida continuar divertida até o fim.
- **Sem pressão competitiva**: o resultado mostra as voltas e as estrelas de cada um e celebra todos; não há ranking público nem histórico de derrotas.
- **Controle simples**: no celular e no tablet, dois botões enormes nas laterais da tela, **◀** e **▶**, viram o carrinho; no computador, as setas do teclado ou segurar o mouse do lado para onde quer virar.

Variações futuras (fora do MVP): novas pistas (praia, fazenda, cidadezinha), carrinhos diferentes (ônibus, caminhãozinho, carro de bombeiro sem sirene alta), modo cooperativo somando as estrelas da família para completar uma volta juntos, e corrida contra relógio sozinho para treinar.

## 2. Multiplayer simples e seguro

O multiplayer é **fechado por desenho**: só joga junto quem recebeu o código da sala.

- Um adulto (ou a criança, com um adulto por perto) toca em **Criar sala** e recebe um **código de 6 caracteres** fácil de ler em voz alta (sem letras e números confusos, como O/0 e I/1) e um **QR Code** para quem está do lado.
- Os outros tocam em **Entrar com código**, digitam o código ou leem o QR Code, escolhem um carrinho e entram na sala de espera.
- A sala aceita **no máximo 4 jogadores** e **expira** depois de 30 minutos sem uso ou quando o anfitrião fecha.
- **Não há busca de jogadores, lista de salas públicas nem pareamento com desconhecidos.** Sem o código, ninguém entra.
- **Não há chat aberto, texto livre, voz nem foto.** A comunicação dentro do jogo é só por **reações prontas** (coração, palmas, bandeirinha, "Boa!"), com limite de frequência para não virar bagunça na tela.
- **Não há nome digitado**: cada jogador é um carrinho com uma cor e um desenho (por exemplo, "Carrinho Vermelho"), escolhido de uma lista. Nada de nome real, apelido livre ou dado pessoal.
- O anfitrião inicia a corrida quando todos estiverem prontos e pode encerrar a sala a qualquer momento. A largada é uma contagem visual simples — três luzes que acendem e apagam — sem buzina alta nem texto para ler.

## 3. Telas

1. **Início** — desenho da pista com os carrinhos, título e dois botões grandes: "Criar sala" e "Entrar com código". Um botão menor "Como jogar" e um link discreto "Para os responsáveis" com as informações de segurança e privacidade.
2. **Escolher carrinho** — grade de carrinhos (carro, ônibus, caminhãozinho, trator) e cores, com prévia grande. Toque único confirma. Dois jogadores podem escolher o mesmo desenho, desde que a cor seja diferente; o jogo troca a cor sozinho se repetir.
3. **Sala de espera** — código da sala em letras enormes, QR Code, lista dos carrinhos que já entraram enfileirados na largada e, para o anfitrião, o botão "Começar" (ativo a partir de 2 jogadores). Para os demais, aviso animado de "Esperando começar…".
4. **Corrida** — pista em tela cheia vista de cima, carrinhos andando, portão seguinte brilhando com uma seta grande, estrelas espalhadas pela pista, contador de voltas e estrelas de cada jogador no topo com o desenho do carrinho, e os botões enormes de virar nas laterais. Relógio visual (barra que encolhe) em vez de números, e botões de reação prontos num canto.
5. **Fim da corrida** — comemoração com confetes suaves e bandeirinhas, voltas e estrelas de cada jogador, destaque para quem completou primeiro e botões "Correr de novo" e "Sair".
6. **Como jogar** — três desenhos animados curtos: entrar na sala, virar com os botões grandes, seguir o portão que brilha. Sem parede de texto.
7. **Para os responsáveis** — explicação curta de como a sala funciona, o que não é coletado (nenhum dado pessoal), como encerrar a sala e contato do mantenedor.

Todas as telas funcionam em retrato e paisagem, com alvos de toque de pelo menos 48 px (os botões de virar bem maiores), contraste alto e sem depender só de cor para distinguir jogadores (cada carrinho tem forma e desenho próprios).

## 4. Regras do jogo

- 2 a 4 jogadores por sala; corrida de **2 voltas ou 2 minutos**, o que acabar primeiro. A pista do MVP é um circuito fechado, largo e com curvas suaves, sem cruzamentos nem atalhos.
- O carrinho **anda sozinho** para a frente, sempre na mesma velocidade base para todos. Virar é a única ação obrigatória; o botão opcional "devagar" reduz a velocidade enquanto estiver apertado, para facilitar a curva.
- **Portões em ordem**: a pista tem portões coloridos numerados pelo desenho (estrela, coração, lua…); só o portão seguinte de cada jogador brilha, com uma seta apontando para ele. Passar pelo portão certo avança o progresso da volta; passar por outro não acontece nada. Isso impede atalho e ensina o caminho sem precisar de mapa.
- **Estrelas** aparecem na pista, uma a cada poucos segundos, até um máximo de 3 ao mesmo tempo. Passar por cima coleta: +1 estrela, brilho e som alegre. Estrela não coletada some depois de 10 segundos. Não há roubo de estrelas.
- **Grama e bordas**: sair da pista para a grama deixa o carrinho mais lento, sem parar e sem punição; setas desenhadas no chão apontam de volta. As bordas da pista são macias: encostar desliza o carrinho de volta, nunca trava nem vira.
- **Encontro entre carrinhos**: encostar em outro carrinho empurra os dois de leve, como bate-bate, sem dano, sem rodar e sem ninguém sair da pista. Não há itens de ataque, casca, óleo, turbo para derrubar o outro nem qualquer compra dentro do jogo.
- **Ajudinha para quem ficou para trás**: quem estiver muito atrás do grupo anda um pouquinho mais rápido até se aproximar. A ajuda é discreta, igual para qualquer jogador e declarada na página "Para os responsáveis" — é para a corrida continuar junto, não para decidir o resultado.
- Se um jogador desconectar no meio, o carrinho dele para no acostamento por até 20 segundos esperando reconexão com o mesmo código; depois sai da corrida sem punição para ninguém e a corrida continua.
- No fim, vence quem completou as 2 voltas primeiro; se o tempo acabar antes, vence quem passou por mais portões, e as estrelas desempatam. Empate é empate, celebrado do mesmo jeito. O botão "Correr de novo" volta todos à sala de espera com o mesmo código.

## 5. Tecnologia

Escolha enxuta, fácil de manter e barata de hospedar:

- **Cliente**: página web única em **TypeScript + Vite**, desenhando a pista e os carrinhos em **Canvas 2D** (sem motor de jogo pesado nem 3D). Funciona em qualquer navegador moderno, sem loja de aplicativos. Pode virar PWA depois, para ganhar ícone na tela inicial.
- **Servidor**: **Node.js** com **WebSocket** (biblioteca `ws`), um único processo pequeno. O servidor é a autoridade: ele move os carrinhos, valida a passagem pelos portões e a coleta de estrelas e mantém voltas e placar; o cliente só envia "virando para a esquerda/direita" e "devagar" e desenha o que o servidor confirma. Isso evita trapaça simples e mantém todos sincronizados.
- **Física simples e previsível**: movimento em passos fixos no servidor (posição, direção e velocidade), colisão apenas com bordas, grama e outros carrinhos no empurrãozinho de borracha. Nada de motor de física realista — o comportamento precisa ser sempre igual e fácil de testar.
- **Estado só em memória**: salas, jogadores, posições e placares vivem na memória do servidor e somem quando a sala fecha. **Sem banco de dados no MVP** — menos custo, menos dado guardado, menos risco.
- **Sincronização**: servidor envia o estado da corrida 15 vezes por segundo; o cliente interpola o movimento para ficar suave e prevê o próprio carrinho entre uma confirmação e outra, corrigindo sem tranco. Para uma pista com 4 carrinhos, isso é leve até em internet doméstica fraca.
- **Hospedagem**: um serviço pequeno com HTTPS/WSS (por exemplo, uma instância mínima ou plataforma de contêiner de baixo custo), com domínio próprio e certificado automático. Custo esperado de poucos reais por mês; o jogo da família usa uma fração disso.
- **Repositório público** (`jogo-do-neto`), com README explicando a ideia, como rodar localmente e as decisões de segurança infantil. Licença MIT. Nenhum segredo, chave ou dado pessoal no repositório.

Estrutura prevista do repositório:

```text
jogo-do-neto/
  cliente/        # telas, Canvas, pista, sons e desenhos
  servidor/       # salas, WebSocket, movimento, portões e placar
  compartilhado/  # tipos e mensagens trocadas entre cliente e servidor
  testes/         # testes unitários e de ponta a ponta
  docs/           # plano, segurança infantil, privacidade e decisões
```

## 6. Segurança infantil e LGPD

A regra de ouro: **o jogo não precisa saber quem a criança é, então não pergunta.**

- **Nenhum dado pessoal coletado**: sem conta, sem nome, sem e-mail, sem foto, sem localização, sem data de nascimento. O jogador é só um carrinho com uma cor, válido enquanto a sala existir.
- **Sem contato com estranhos**: salas privadas por código, sem lista pública, sem pareamento automático, sem chat, sem voz, sem texto livre e sem links externos dentro do jogo.
- **Sem publicidade, sem compras, sem moedas, sem caixas de recompensa** e sem qualquer incentivo a gastar ou a ficar mais tempo do que a corrida dura. Carrinhos e pistas novos, se um dia existirem, são iguais para todos e gratuitos.
- **Sem violência**: sem batida com dano, sem perseguição policial, sem atropelamento, sem susto. O tom é o de uma brincadeira de parque, não o de uma corrida de verdade.
- **Sem rastreamento**: nada de analytics de terceiros, cookies de publicidade ou perfilamento. Se um dia houver estatística, será contagem agregada e anônima (por exemplo, número de corridas), nunca por criança.
- **LGPD**: como não há tratamento de dado pessoal de criança, o jogo fica fora do escopo mais sensível do art. 14 da LGPD; ainda assim, o desenho segue os princípios da lei — finalidade clara (jogar em família), minimização (nada além do necessário), transparência (página "Para os responsáveis" em linguagem simples) e descarte (tudo some ao fechar a sala). Se alguma funcionalidade futura pedir qualquer dado, ela só entra com consentimento específico de um responsável e revisão desta seção.
- **Proteções técnicas**: código de sala com tentativas limitadas (trava temporária após erros repetidos) para impedir adivinhação; mensagens do cliente validadas e limitadas em tamanho e frequência — o cliente só pode dizer "esquerda", "direita" e "devagar", nunca posição nem velocidade; conexão sempre cifrada (HTTPS/WSS); cabeçalhos de segurança no servidor; registros do servidor mínimos, sem conteúdo de jogo e com retenção curta.
- **Conteúdo**: desenhos e sons próprios ou de licença livre, linguagem sempre positiva, sons baixos e sem buzina estridente, sem piscadas rápidas de tela (respeito a quem tem sensibilidade a luz e movimento, com opção de reduzir animações e desligar o som).

## 7. Etapas de implementação

1. **Base do repositório** — estrutura de pastas, README, licença, página "Para os responsáveis" e o documento de segurança infantil em `docs/`. Critério de pronto: outra pessoa consegue clonar, instalar e rodar o servidor local com um comando.
2. **Pilotagem de um jogador** — pista fechada vista de cima, carrinho andando sozinho, virar com botões grandes/teclado/mouse, botão "devagar", grama que desacelera, bordas macias, portões em ordem, estrelas, 2 voltas ou 2 minutos e tela de fim. Critério de pronto: uma criança consegue completar uma corrida inteira sozinha, sem ajuda, num celular, sem nunca ficar travada.
3. **Salas e multiplayer** — criar sala com código e QR Code, entrar com código, sala de espera, largada com luzes, sincronização pelo servidor, empurrãozinho entre carrinhos, ajudinha para quem ficou para trás, placar de todos e "Correr de novo". Critério de pronto: duas janelas do navegador, em aparelhos diferentes, correm a mesma corrida vendo os carrinhos nas mesmas posições e o mesmo placar.
4. **Reações prontas e acabamento** — botões de reação com limite de frequência, sons do motorzinho e da coleta, confetes e bandeirinhas, opção de silenciar e de reduzir movimento, telas de "Como jogar". Critério de pronto: corrida completa sem nenhum texto digitado por jogador.
5. **Robustez** — reconexão em 20 segundos com o carrinho esperando no acostamento, expiração de sala, limites contra abuso do código, mensagens inválidas descartadas sem derrubar a sala. Critério de pronto: desligar o Wi-Fi no meio da corrida e voltar não quebra o jogo dos outros.
6. **Publicação** — domínio, HTTPS, hospedagem, página inicial com o link para a família e instruções curtas para o adulto criar a sala. Critério de pronto: um familiar abre o link, cria a sala e a criança entra pelo código em menos de um minuto.

Depois do MVP, nesta ordem: modo cooperativo da família, novas pistas e carrinhos, corrida contra relógio sozinho, PWA com ícone na tela inicial.

## 8. Testes

- **Unitários** (Vitest): movimento e virada do carrinho em passos fixos, desaceleração na grama, deslize nas bordas, ordem dos portões e contagem de voltas, coleta de estrelas, ajudinha para quem ficou para trás, expiração de sala, validação do código e das mensagens.
- **Integração do servidor**: criar sala, entrar com código certo e errado, sala cheia, anfitrião saindo, reconexão dentro e fora do prazo, cliente tentando enviar posição ou velocidade maior que a permitida e sendo ignorado — tudo com clientes WebSocket simulados.
- **Ponta a ponta** (Playwright): dois navegadores entram na mesma sala, correm uma corrida curta de teste e veem o mesmo resultado; fluxo completo de criar sala → código → entrar → correr → correr de novo.
- **Aparelhos reais**: celular Android, iPhone/iPad se houver na família e computador; retrato e paisagem; toque nos botões de virar, mouse e teclado. Conferir que os botões grandes não escondem a pista nem o portão seguinte.
- **Acessibilidade**: contraste, tamanho dos botões, jogar sem som, jogar com movimento reduzido e distinguir carrinhos sem depender só de cor.
- **Segurança**: tentativas repetidas de código são travadas; mensagem malformada não derruba o servidor; nenhuma página pede dado pessoal; nenhum link externo dentro do jogo.
- **Teste com a criança**: observar uma corrida de verdade com um responsável ao lado — onde ela hesita, se entende que o carro anda sozinho, o que ela toca sem querer, se percebe o portão que brilha e o fim da corrida. Ajustar o que travar antes de qualquer funcionalidade nova.

## 9. Publicação e operação

- Repositório público com README claro, licença MIT e as decisões de segurança documentadas — quem quiser pode auditar que não há coleta de dados nem chat.
- Publicação contínua simples: cada versão aprovada na branch principal gera a página e reinicia o servidor; salas em andamento terminam antes da troca ou são avisadas com antecedência (uso familiar, janela curta).
- Monitoramento mínimo: o servidor responde a uma verificação de saúde; se cair, reinicia sozinho. Sem painel de usuários, porque não há usuários cadastrados.
- Custo: hospedagem mínima e domínio; sem banco de dados, sem serviços pagos de terceiros e sem publicidade para sustentar.
- Evolução guiada pelo uso real da família: primeiro o que a criança pedir ou onde ela travar, depois as variações listadas no fim da seção 7 — sempre mantendo as regras da seção 6 como limite que nenhuma funcionalidade nova pode cruzar.
