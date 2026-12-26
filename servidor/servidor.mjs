// Servidor local simples: entrega os arquivos do jogo e nada mais.
// Sem dependências, sem banco de dados, sem guardar nada de ninguém.
// Nas próximas etapas entram aqui as salas e o WebSocket.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};
// Só estas pastas vão para o navegador.
const PASTAS_PUBLICAS = ['cliente', 'compartilhado', 'docs'];

export function criarServidor() {
  return createServer(async (pedido, resposta) => {
    const caminho = decodeURIComponent(new URL(pedido.url, 'http://localhost').pathname);
    if (caminho === '/saude') {
      resposta.writeHead(200, { 'content-type': 'application/json' });
      resposta.end(JSON.stringify({ status: 'ok', jogo: 'volta-dos-carrinhos' }));
      return;
    }
    const relativo = caminho === '/' ? 'cliente/index.html' : caminho.replace(/^\//, '');
    const seguro = normalize(relativo);
    if (seguro.startsWith('..') || !PASTAS_PUBLICAS.some((p) => seguro.startsWith(`${p}/`))) {
      resposta.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      resposta.end('Não encontrado');
      return;
    }
    try {
      const conteudo = await readFile(join(RAIZ, seguro));
      resposta.writeHead(200, {
        'content-type': TIPOS[extname(seguro)] || 'application/octet-stream',
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
      });
      resposta.end(conteudo);
    } catch {
      resposta.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      resposta.end('Não encontrado');
    }
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const porta = Number(process.env.PORT || 3000);
  criarServidor().listen(porta, () => {
    console.log(`Volta dos Carrinhos em http://localhost:${porta}`);
  });
}
