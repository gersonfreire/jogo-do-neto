# Segurança infantil e privacidade

A regra de ouro do Volta dos Carrinhos: **o jogo não precisa saber quem a
criança é, então não pergunta.**

## O que não existe no jogo

- **Nenhum dado pessoal**: sem conta, sem nome, sem e-mail, sem foto, sem
  localização, sem data de nascimento. O jogador é só um carrinho com uma
  cor, válido enquanto a corrida ou a sala existir.
- **Sem contato com estranhos**: o multiplayer é fechado por desenho —
  salas privadas com código de 6 caracteres e QR Code, sem lista pública,
  sem pareamento automático, sem chat, sem voz e sem texto livre. A
  comunicação é só por quatro reações prontas (coração, palmas,
  bandeirinha e "Boa!"), com limite de uma a cada dois segundos por
  jogador, conferido pelo servidor.
- **Sem publicidade, sem compras, sem moedas** e sem caixas de recompensa.
  Carrinhos e pistas novos, se um dia existirem, são iguais para todos e
  gratuitos.
- **Sem violência**: sem batida com dano, sem capotagem, sem perseguição,
  sem susto. Encostar em outro carrinho é um empurrãozinho de bate-bate.
- **Sem rastreamento**: nada de analytics de terceiros, cookies de
  publicidade ou perfilamento.
- **Sem links externos dentro do jogo.**

## LGPD

Como não há tratamento de dado pessoal de criança, o jogo fica fora do
escopo mais sensível do art. 14 da LGPD. Ainda assim, o desenho segue os
princípios da lei: finalidade clara (jogar em família), minimização (nada
além do necessário), transparência (esta página e a
[página para os responsáveis](para-responsaveis.md), em linguagem simples)
e descarte (o estado vive só na memória e some ao fechar a sala).

Se alguma funcionalidade futura pedir qualquer dado, ela só entra com
consentimento específico de um responsável e revisão deste documento.

## Proteções técnicas

- O cliente só pode dizer "esquerda", "direita" e "devagar" e mandar um
  dos quatro ids de reação pronta — nunca posição, velocidade nem texto.
  O servidor é a autoridade do movimento, dos portões, das estrelas, do
  placar e do limite das reações, e ignora qualquer outro campo que o
  cliente tente mandar.
- Código de sala sem letras confusas e com tentativas limitadas (trava de
  um minuto depois de erros seguidos), para impedir adivinhação. A mesma
  trava vale para tentativas de reconexão.
- Reconexão depois de uma queda: a vaga fica guardada por 20 segundos e
  só volta quem apresentar o código da sala junto com um token secreto
  de 24 bytes, gerado pelo servidor e guardado só na aba do navegador
  (`sessionStorage`). O token não é dado pessoal, nunca aparece para os
  outros jogadores e some quando a sala fecha, quando a pessoa sai ou
  quando o prazo acaba. Enquanto espera, o carrinho fica parado no
  acostamento, sem coletar estrela, passar portão nem empurrar ninguém.
- Mensagens do cliente têm tamanho e frequência limitados e são validadas
  uma a uma; mensagem malformada é ignorada sem derrubar a sala, e quadro
  inválido fecha só aquela conexão (a vaga espera a reconexão). Há teto
  de salas e de conexões ao mesmo tempo, e o servidor manda ping
  periódico para perceber queda silenciosa de conexão.
- Conexão sempre cifrada (HTTPS/WSS) quando publicado: o endereço sem
  o "s" redireciona para o cifrado, a página manda HSTS e os demais
  cabeçalhos de segurança, e a trava de tentativas do código enxerga o
  endereço real de cada visitante atrás do proxy da hospedagem (sem
  isso, um visitante abusando travaria a família inteira). O convite
  compartilhado pelo adulto carrega só o código da sala, que expira com
  ela; para onde o adulto manda o link é escolha dele, fora do jogo,
  que não registra nem sabe.
- Registros do servidor mínimos, sem conteúdo de jogo e com retenção curta.
- Sons baixos e gerados no aparelho, sem buzina estridente e sem piscadas
  rápidas de tela; botões de silenciar e de reduzir movimento no topo da
  tela, respeitando também o pedido de movimento reduzido do aparelho.
  As duas escolhas ficam só no aparelho e nunca vão para o servidor.
