# Plano de implementação — Corrida das Estrelas

Jogo multiplayer simples, feito para uma criança de 7 anos jogar com a família, cada pessoa no seu celular, tablet ou computador, pelo navegador, sem instalar nada e sem criar conta.

## 1. A ideia

**Corrida das Estrelas**: de 2 a 4 jogadores entram numa sala privada da família e, durante 90 segundos, movem seus bichinhos por um jardim colorido coletando as estrelas que aparecem na tela. Quem coletar mais estrelas aparece em destaque no fim, mas ninguém é eliminado, ninguém perde pontos e todos recebem uma comemoração com o total que juntaram. A partida é curta, dá para jogar de novo com um toque e uma criança de 7 anos entende em segundos: mover e encostar na estrela.

Por que esse formato funciona para a idade:

- **Regra única e visual**: não exige leitura fluente nem contas. Botões grandes, ícones e cores fazem o trabalho; textos são curtos e sempre acompanhados de desenho.
- **Partida curta**: 90 segundos seguram a atenção sem cansar; o botão "Jogar de novo" reinicia na hora.
- **Sem frustração**: não há inimigos, vidas, eliminação nem placar negativo. A estrela coletada some com um brilho e um som alegre.
- **Sem pressão competitiva**: o resultado mostra as estrelas de cada um e celebra todos; não há ranking público nem histórico de derrotas.
- **Controle simples**: no celular e no tablet, arrastar o dedo move o bichinho; no computador, setas do teclado ou mouse.

Variações futuras (fora do MVP): estrelas douradas que valem 3, nuvens que empurram de leve, modo cooperativo somando as estrelas da família para atingir uma meta, e novos cenários (praia, floresta, espaço).

## 2. Multiplayer simples e seguro

O multiplayer é **fechado por desenho**: só joga junto quem recebeu o código da sala.

- Um adulto (ou a criança, com um adulto por perto) toca em **Criar sala** e recebe um **código de 6 caracteres** fácil de ler em voz alta (sem letras e números confusos, como O/0 e I/1) e um **QR Code** para quem está do lado.
- Os outros tocam em **Entrar com código**, digitam o código ou leem o QR Code, escolhem um bichinho e entram na sala de espera.
- A sala aceita **no máximo 4 jogadores** e **expira** depois de 30 minutos sem uso ou quando o anfitrião fecha.
- **Não há busca de jogadores, lista de salas públicas nem pareamento com desconhecidos.** Sem o código, ninguém entra.
- **Não há chat aberto, texto livre, voz nem foto.** A comunicação dentro do jogo é só por **reações prontas** (coração, palmas, estrela, "Boa!"), com limite de frequência para não virar bagunça na tela.
- **Não há nome digitado**: cada jogador é um bichinho com uma cor (por exemplo, "Raposa Laranja"), escolhido de uma lista. Nada de nome real, apelido livre ou dado pessoal.
- O anfitrião inicia a partida quando todos estiverem prontos e pode encerrar a sala a qualquer momento.

## 3. Telas

1. **Início** — desenho do jardim, título e dois botões grandes: "Criar sala" e "Entrar com código". Um botão menor "Como jogar" e um link discreto "Para os responsáveis" com as informações de segurança e privacidade.
2. **Escolher bichinho** — grade de animais (raposa, coelho, tartaruga, passarinho, gato, sapo) e cores, com prévia grande. Toque único confirma.
3. **Sala de espera** — código da sala em letras enormes, QR Code, lista dos bichinhos que já entraram e, para o anfitrião, o botão "Começar" (ativo a partir de 2 jogadores). Para os demais, aviso animado de "Esperando começar…".
4. **Jogo** — jardim em tela cheia, estrelas surgindo em pontos aleatórios, bichinhos se movendo, contador de estrelas de cada jogador no topo com o desenho do bicho, relógio visual (barra que encolhe) em vez de números, e botões de reação prontos num canto.
5. **Fim da partida** — comemoração com confetes suaves, estrelas de cada jogador, destaque para quem coletou mais e botões "Jogar de novo" e "Sair".
6. **Como jogar** — três desenhos animados curtos: entrar na sala, mover o bichinho, coletar estrelas. Sem parede de texto.
7. **Para os responsáveis** — explicação curta de como a sala funciona, o que não é coletado (nenhum dado pessoal), como encerrar a sala e contato do mantenedor.

Todas as telas funcionam em retrato e paisagem, com alvos de toque de pelo menos 48 px, contraste alto e sem depender só de cor para distinguir jogadores (cada bicho tem forma própria).

## 4. Regras do jogo

- 2 a 4 jogadores por sala; partida de **90 segundos**.
- Uma estrela nova aparece a cada 1–2 segundos, em posição aleatória, até um máximo de 5 estrelas na tela ao mesmo tempo. Estrela não coletada some depois de 8 segundos.
- Encostar na estrela coleta: +1 estrela, brilho e som. Não há roubo de estrelas nem empurrão entre jogadores; os bichinhos atravessam uns aos outros para não travar ninguém.
- A velocidade de todos os bichinhos é igual. Não há itens que deem vantagem nem compras dentro do jogo.
- Se um jogador desconectar no meio, o bichinho dele fica parado por até 20 segundos esperando reconexão com o mesmo código; depois sai da partida sem punição para ninguém e a partida continua.
- No fim, vence quem coletou mais estrelas; empate é empate, celebrado do mesmo jeito. O botão "Jogar de novo" volta todos à sala de espera com o mesmo código.

## 5. Tecnologia

Escolha enxuta, fácil de manter e barata de hospedar:

- **Cliente**: página web única em **TypeScript + Vite**, desenhando o jogo em **Canvas 2D** (sem motor de jogo pesado). Funciona em qualquer navegador moderno, sem loja de aplicativos. Pode virar PWA depois, para ganhar ícone na tela inicial.
- **Servidor**: **Node.js** com **WebSocket** (biblioteca `ws`), um único processo pequeno. O servidor é a autoridade: ele sorteia as estrelas, valida a coleta e mantém o placar; o cliente só envia a direção do movimento e desenha o que o servidor confirma. Isso evita trapaça simples e mantém todos sincronizados.
- **Estado só em memória**: salas, jogadores e placares vivem na memória do servidor e somem quando a sala fecha. **Sem banco de dados no MVP** — menos custo, menos dado guardado, menos risco.
- **Sincronização**: servidor envia o estado do jogo 10 vezes por segundo; o cliente interpola o movimento para ficar suave. Para um jardim com 4 bichinhos, isso é leve até em internet doméstica fraca.
- **Hospedagem**: um serviço pequeno com HTTPS/WSS (por exemplo, uma instância mínima ou plataforma de contêiner de baixo custo), com domínio próprio e certificado automático. Custo esperado de poucos reais por mês; o jogo da família usa uma fração disso.
- **Repositório público novo** (sugerido: `corrida-das-estrelas`), com README explicando a ideia, como rodar localmente e as decisões de segurança infantil. Licença MIT. Nenhum segredo, chave ou dado pessoal no repositório.

Estrutura prevista do repositório:

```text
corrida-das-estrelas/
  cliente/        # telas, Canvas, sons e desenhos
  servidor/       # salas, WebSocket, regras e placar
  compartilhado/  # tipos e mensagens trocadas entre cliente e servidor
  testes/         # testes unitários e de ponta a ponta
  docs/           # segurança infantil, privacidade e decisões
```

## 6. Segurança infantil e LGPD

A regra de ouro: **o jogo não precisa saber quem a criança é, então não pergunta.**

- **Nenhum dado pessoal coletado**: sem conta, sem nome, sem e-mail, sem foto, sem localização, sem data de nascimento. O jogador é só um bichinho com uma cor, válido enquanto a sala existir.
- **Sem contato com estranhos**: salas privadas por código, sem lista pública, sem pareamento automático, sem chat, sem voz, sem texto livre e sem links externos dentro do jogo.
- **Sem publicidade, sem compras, sem moedas, sem caixas de recompensa** e sem qualquer incentivo a gastar ou a ficar mais tempo do que a partida dura.
- **Sem rastreamento**: nada de analytics de terceiros, cookies de publicidade ou perfilamento. Se um dia houver estatística, será contagem agregada e anônima (por exemplo, número de partidas), nunca por criança.
- **LGPD**: como não há tratamento de dado pessoal de criança, o jogo fica fora do escopo mais sensível do art. 14 da LGPD; ainda assim, o desenho segue os princípios da lei — finalidade clara (jogar em família), minimização (nada além do necessário), transparência (página "Para os responsáveis" em linguagem simples) e descarte (tudo some ao fechar a sala). Se alguma funcionalidade futura pedir qualquer dado, ela só entra com consentimento específico de um responsável e revisão desta seção.
- **Proteções técnicas**: código de sala com tentativas limitadas (trava temporária após erros repetidos) para impedir adivinhação; mensagens do cliente validadas e limitadas em tamanho e frequência; conexão sempre cifrada (HTTPS/WSS); cabeçalhos de segurança no servidor; registros do servidor mínimos, sem conteúdo de jogo e com retenção curta.
- **Conteúdo**: desenhos e sons próprios ou de licença livre, linguagem sempre positiva, sem violência, sem sustos e sem piscadas rápidas de tela (respeito a quem tem sensibilidade a luz e movimento, com opção de reduzir animações e desligar o som).

## 7. Etapas de implementação

1. **Base do repositório** — estrutura de pastas, README, licença, página "Para os responsáveis" e o documento de segurança infantil em `docs/`. Critério de pronto: outra pessoa consegue clonar, instalar e rodar o servidor local com um comando.
2. **Jogo de um jogador** — jardim, bichinho movendo por toque/teclado/mouse, estrelas surgindo e sendo coletadas, relógio de 90 segundos e tela de fim. Critério de pronto: uma criança consegue jogar uma partida inteira sozinha, sem ajuda, num celular.
3. **Salas e multiplayer** — criar sala com código e QR Code, entrar com código, sala de espera, sincronização pelo servidor, placar de todos e "Jogar de novo". Critério de pronto: duas janelas do navegador, em aparelhos diferentes, jogam a mesma partida com o mesmo placar.
4. **Reações prontas e acabamento** — botões de reação com limite de frequência, sons, confetes, opção de silenciar e de reduzir movimento, telas de "Como jogar". Critério de pronto: partida completa sem nenhum texto digitado por jogador.
5. **Robustez** — reconexão em 20 segundos, expiração de sala, limites contra abuso do código, mensagens inválidas descartadas sem derrubar a sala. Critério de pronto: desligar o Wi-Fi no meio da partida e voltar não quebra o jogo dos outros.
6. **Publicação** — domínio, HTTPS, hospedagem, página inicial com o link para a família e instruções curtas para o adulto criar a sala. Critério de pronto: um familiar abre o link, cria a sala e a criança entra pelo código em menos de um minuto.

Depois do MVP, nesta ordem: modo cooperativo da família, novos cenários e bichinhos, estrela dourada, PWA com ícone na tela inicial.

## 8. Testes

- **Unitários** (Vitest): regras de coleta e placar, sorteio de estrelas dentro do jardim, expiração de sala, validação do código e das mensagens.
- **Integração do servidor**: criar sala, entrar com código certo e errado, sala cheia, anfitrião saindo, reconexão dentro e fora do prazo — tudo com clientes WebSocket simulados.
- **Ponta a ponta** (Playwright): dois navegadores entram na mesma sala, jogam uma partida curta de teste e veem o mesmo resultado; fluxo completo de criar sala → código → entrar → jogar → jogar de novo.
- **Aparelhos reais**: celular Android, iPhone/iPad se houver na família e computador; retrato e paisagem; toque, mouse e teclado.
- **Acessibilidade**: contraste, tamanho dos botões, jogar sem som, jogar com movimento reduzido e distinguir jogadores sem depender só de cor.
- **Segurança**: tentativas repetidas de código são travadas; mensagem malformada não derruba o servidor; nenhuma página pede dado pessoal; nenhum link externo dentro do jogo.
- **Teste com a criança**: observar uma partida de verdade com um responsável ao lado — onde ela hesita, o que ela toca sem querer, se entende o fim da partida. Ajustar o que travar antes de qualquer funcionalidade nova.

## 9. Publicação e operação

- Repositório público com README claro, licença MIT e as decisões de segurança documentadas — quem quiser pode auditar que não há coleta de dados nem chat.
- Publicação contínua simples: cada versão aprovada na branch principal gera a página e reinicia o servidor; salas em andamento terminam antes da troca ou são avisadas com antecedência (uso familiar, janela curta).
- Monitoramento mínimo: o servidor responde a uma verificação de saúde; se cair, reinicia sozinho. Sem painel de usuários, porque não há usuários cadastrados.
- Custo: hospedagem mínima e domínio; sem banco de dados, sem serviços pagos de terceiros e sem publicidade para sustentar.
- Evolução guiada pelo uso real da família: primeiro o que a criança pedir ou onde ela travar, depois as variações listadas no fim da seção 7 — sempre mantendo as regras da seção 6 como limite que nenhuma funcionalidade nova pode cruzar.
