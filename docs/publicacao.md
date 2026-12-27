# Publicação — o link da família

Etapa 6 do plano: domínio, HTTPS e hospedagem, para um familiar abrir o
link, criar a sala e a criança entrar pelo código em menos de um minuto,
de qualquer lugar — não só da rede de casa.

Tudo o que o jogo precisa já está no repositório: o servidor lê `PORT`,
`HOST`, `CONFIAR_PROXY` e `ENDERECO_PUBLICO` do ambiente, responde a
verificação de saúde em `/saude`, redireciona o endereço sem o "s" para
o cifrado, manda os cabeçalhos de segurança (com HSTS sobre HTTPS),
encerra com educação quando a hospedagem troca a versão e tem uma
imagem pronta no `Dockerfile`. O que falta é a escolha do mantenedor:
**onde hospedar e qual domínio usar** — conta e pagamento são dele, e
nenhum segredo entra no repositório.

## O que a hospedagem precisa ter

- **HTTPS/WSS**: a página e a corrida vão cifradas. Quase toda
  plataforma de contêiner já entrega isso com certificado automático;
  num servidor próprio, o Caddy faz o mesmo (exemplo em
  `Caddyfile.exemplo`).
- **WebSocket**: a corrida usa uma conexão `/ws` aberta por jogador.
  Plataformas que só servem página estática não servem.
- **Um processo sempre de pé**: as salas vivem na memória de um único
  processo. Não ligue várias cópias ao mesmo tempo (cada uma teria as
  próprias salas) e evite plano que "dorme" sem visita se a família for
  abrir o link e jogar na hora — acordar pode levar dezenas de segundos
  e estourar o "menos de um minuto".
- Pouca máquina basta: 4 carrinhos por sala, estado só em memória, sem
  banco de dados. O custo esperado é o da hospedagem mínima mais o
  domínio; confirme o preço atual na hora de contratar, ele muda.

## Caminho A — plataforma de contêiner (mais simples)

1. Na plataforma escolhida, crie o serviço a partir deste repositório
   (ela detecta o `Dockerfile`) ou da imagem publicada.
2. Variáveis de ambiente: `CONFIAR_PROXY=1` (a imagem já traz) e
   `ENDERECO_PUBLICO=https://SEU-ENDERECO`. A porta vem de `PORT`,
   que a plataforma define — não fixe outra.
3. Verificação de saúde: caminho `/saude`.
4. Uma única instância, sem escalonamento automático.
5. Ligue o domínio próprio no painel da plataforma e crie o registro
   DNS que ela indicar. O certificado HTTPS é automático.
6. Publicação contínua: se a plataforma oferece "publicar a cada
   mudança na branch principal", ligue. Salas em andamento terminam na
   troca (vivem na memória), então publique fora da hora da brincadeira.

## Caminho B — servidor próprio com Caddy

1. Aponte o DNS do domínio (registro A) para o servidor.
2. Suba o jogo só para dentro da máquina:

   ```bash
   HOST=127.0.0.1 PORT=3000 CONFIAR_PROXY=1 \
     ENDERECO_PUBLICO=https://carrinhos.exemplo.com npm start
   ```

   (ou o contêiner do `Dockerfile`, publicando a porta só em
   `127.0.0.1`). Um serviço do sistema (systemd, por exemplo) reinicia
   o jogo se ele cair.
3. Copie `Caddyfile.exemplo`, troque o endereço pelo domínio e rode o
   Caddy. Ele pede o certificado, renova sozinho e repassa página e
   WebSocket.

Não exponha o jogo direto na internet sem o proxy HTTPS na frente: sem
cifra, o código da sala e o token de reconexão viajariam abertos.

## Conferência depois de publicar (o critério da etapa)

Com um celular fora da rede de casa (dados móveis, por exemplo):

1. Abrir o link da família: a página carrega com cadeado (HTTPS) e a
   instrução curta para o adulto está na tela inicial.
2. Tocar em **Criar sala**: aparece o código e o QR Code.
3. Noutro aparelho, ler o QR Code — ou abrir o link do botão
   **Compartilhar convite** — escolher o carrinho e entrar. Do abrir o
   link ao entrar na sala: menos de um minuto.
4. Começar a corrida nos dois aparelhos e conferir carrinhos e placar
   iguais; desligar o Wi-Fi de um no meio e ver a volta em 20 segundos.
5. Abrir o endereço sem o "s" (`http://…`): ele redireciona para o
   cifrado, mantendo o código da sala no link.
6. `https://SEU-ENDERECO/saude` responde `{"status":"ok",…}`.

## Operação

- **Registros mínimos**: o servidor só registra início e encerramento,
  sem conteúdo de jogo nem dado de ninguém. A retenção é a da
  hospedagem; escolha a mais curta que ela oferecer.
- **Sem cópia de segurança**: não há banco nem arquivo de jogador;
  reiniciar o servidor só encerra as salas abertas.
- **Atualizar**: publicar a nova versão e repetir a conferência acima.
  Se algo quebrar, voltar à versão anterior na plataforma (ou ao
  commit anterior) resolve — não há migração de dados.
- **Custo e conta**: domínio e hospedagem ficam na conta do mantenedor.
  Se um dia o link deixar de existir, o jogo continua rodando na rede
  de casa com `npm start`, como nas etapas anteriores.
