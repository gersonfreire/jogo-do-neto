# Imagem do Volta dos Carrinhos: só o Node e os arquivos do jogo, sem
# dependências para instalar. Quem termina o HTTPS é a hospedagem (ou o
# Caddy do exemplo em docs/publicacao.md); aqui dentro é HTTP na porta
# indicada por PORT, com CONFIAR_PROXY=1 para ler os cabeçalhos do proxy.
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    CONFIAR_PROXY=1

WORKDIR /app
COPY cliente/ cliente/
COPY compartilhado/ compartilhado/
COPY servidor/ servidor/
COPY docs/ docs/
COPY package.json ./

# Usuário sem privilégio: o jogo não escreve nada em disco.
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/saude" || exit 1

CMD ["node", "servidor/servidor.mjs"]
