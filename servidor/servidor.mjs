// Servidor do Volta dos Carrinhos: entrega os arquivos do jogo e roda as
// salas privadas da família. Sem dependências, sem banco de dados, sem
// guardar nada de ninguém — salas e corridas vivem só na memória.
// O servidor é a autoridade: move os carrinhos, valida portões e
// estrelas e mantém o placar; o cliente só diz esquerda/direita/devagar.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarGerenciadorDeSalas } from '../compartilhado/salas.js';
import { aceitarWebSocket } from './websocket.mjs';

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
// Relógio da corrida: passos fixos de 1/30s, foto para os clientes a
// cada dois passos (15 vezes por segundo, como pede o plano).
const PASSO_SEGUNDOS = 1 / 30;
const MAX_MENSAGENS_POR_SEGUNDO = 90;

export function criarServidor(opcoes = {}) {
  const gerenciador = criarGerenciadorDeSalas(opcoes);
  const conexoesPorSala = new Map(); // código -> Set de sessões

  function sessoesDaSala(codigo) {
    if (!conexoesPorSala.has(codigo)) conexoesPorSala.set(codigo, new Set());
    return conexoesPorSala.get(codigo);
  }

  function enviar(sessao, objeto) {
    sessao.conexao?.enviar(JSON.stringify(objeto));
  }

  function difundirEstado(sala) {
    for (const sessao of sessoesDaSala(sala.codigo)) {
      enviar(sessao, gerenciador.fotoDaSala(sala, sessao.jogadorId));
    }
  }

  function avisarSalaFechada(codigo, motivo) {
    for (const sessao of sessoesDaSala(codigo)) {
      enviar(sessao, { tipo: 'salaFechada', motivo });
      sessao.sala = null;
      sessao.jogadorId = null;
    }
    conexoesPorSala.delete(codigo);
  }

  function sairDaSalaAtual(sessao) {
    if (!sessao.sala) return;
    const sala = sessao.sala;
    sessoesDaSala(sala.codigo).delete(sessao);
    const resultado = gerenciador.sairDaSala(sala, sessao.jogadorId);
    sessao.sala = null;
    sessao.jogadorId = null;
    if (!resultado.fechou) difundirEstado(sala);
  }

  function entrarNaSessao(sessao, sala, jogador) {
    sairDaSalaAtual(sessao);
    sessao.sala = sala;
    sessao.jogadorId = jogador.id;
    sessoesDaSala(sala.codigo).add(sessao);
    difundirEstado(sala);
  }

  // Mensagens do cliente: lista fechada, tudo validado. Qualquer outra
  // coisa é ignorada sem derrubar a sala nem a conexão.
  function tratarMensagem(sessao, texto) {
    const agoraMs = Date.now();
    sessao.mensagens = sessao.mensagens.filter((instante) => agoraMs - instante < 1000);
    if (sessao.mensagens.length >= MAX_MENSAGENS_POR_SEGUNDO) return;
    sessao.mensagens.push(agoraMs);

    let mensagem;
    try {
      mensagem = JSON.parse(texto);
    } catch {
      return;
    }
    if (!mensagem || typeof mensagem !== 'object') return;
    const escolha = { desenho: mensagem.desenho, cor: mensagem.cor };

    switch (mensagem.tipo) {
      case 'criar': {
        const { sala, jogador } = gerenciador.criarSala(escolha);
        entrarNaSessao(sessao, sala, jogador);
        break;
      }
      case 'entrar': {
        const resultado = gerenciador.entrarNaSala(mensagem.codigo, escolha, sessao.origem);
        if (resultado.erro) enviar(sessao, { tipo: 'erro', mensagem: resultado.erro });
        else entrarNaSessao(sessao, resultado.sala, resultado.jogador);
        break;
      }
      case 'trocarCarrinho': {
        if (!sessao.sala) break;
        const resultado = gerenciador.trocarCarrinho(sessao.sala, sessao.jogadorId, escolha);
        if (resultado.erro) enviar(sessao, { tipo: 'erro', mensagem: resultado.erro });
        else difundirEstado(sessao.sala);
        break;
      }
      case 'comecar': {
        if (!sessao.sala) break;
        const resultado = gerenciador.comecarCorrida(sessao.sala, sessao.jogadorId);
        if (resultado.erro) enviar(sessao, { tipo: 'erro', mensagem: resultado.erro });
        else difundirEstado(sessao.sala);
        break;
      }
      case 'correrDeNovo': {
        if (!sessao.sala) break;
        const resultado = gerenciador.voltarParaEspera(sessao.sala, sessao.jogadorId);
        if (resultado.erro) enviar(sessao, { tipo: 'erro', mensagem: resultado.erro });
        else difundirEstado(sessao.sala);
        break;
      }
      case 'entrada': {
        if (sessao.sala) gerenciador.registrarEntrada(sessao.sala, sessao.jogadorId, mensagem);
        break;
      }
      case 'reacao': {
        if (!sessao.sala) break;
        // Só o id vai para a lógica; qualquer outro campo é ignorado.
        // Reação recusada (id inventado ou rápida demais) não gera
        // resposta: quem mandou já tem o botão em espera na tela.
        const resultado = gerenciador.registrarReacao(
          sessao.sala, sessao.jogadorId, mensagem.reacao,
        );
        if (!resultado.erro) difundirEstado(sessao.sala);
        break;
      }
      case 'sair': {
        sairDaSalaAtual(sessao);
        enviar(sessao, { tipo: 'saiu' });
        break;
      }
      case 'fecharSala': {
        if (!sessao.sala) break;
        const sala = sessao.sala;
        const resultado = gerenciador.fecharSala(sala, sessao.jogadorId);
        if (resultado.erro) enviar(sessao, { tipo: 'erro', mensagem: resultado.erro });
        else avisarSalaFechada(sala.codigo, 'Quem criou a sala fechou a sala.');
        break;
      }
      default:
        break; // tipo desconhecido: ignora
    }
  }

  const servidor = createServer(async (pedido, resposta) => {
    const caminho = decodeURIComponent(new URL(pedido.url, 'http://localhost').pathname);
    if (caminho === '/saude') {
      resposta.writeHead(200, { 'content-type': 'application/json' });
      resposta.end(JSON.stringify({
        status: 'ok',
        jogo: 'volta-dos-carrinhos',
        salas: gerenciador.quantidadeDeSalas(),
      }));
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
        'x-frame-options': 'DENY',
        'content-security-policy':
          "default-src 'self'; script-src 'self'; style-src 'self'; "
          + "img-src 'self' data:; connect-src 'self' ws: wss:; base-uri 'none'; form-action 'none'",
      });
      resposta.end(conteudo);
    } catch {
      resposta.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      resposta.end('Não encontrado');
    }
  });

  servidor.on('upgrade', (pedido, socket, cabeca) => {
    const caminho = new URL(pedido.url, 'http://localhost').pathname;
    if (caminho !== '/ws') {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      return;
    }
    const sessao = {
      conexao: null,
      sala: null,
      jogadorId: null,
      origem: socket.remoteAddress || 'desconhecida',
      mensagens: [],
    };
    sessao.conexao = aceitarWebSocket(pedido, socket, cabeca, {
      aoReceberTexto: (texto) => tratarMensagem(sessao, texto),
      aoFechar: () => sairDaSalaAtual(sessao),
    });
  });

  // Relógio das salas: avança contagens e corridas, difunde a foto e
  // expira sala sem uso. Parado quando o servidor fecha.
  let passoNumero = 0;
  const relogio = setInterval(() => {
    passoNumero++;
    for (const codigo of [...conexoesPorSala.keys()]) {
      const sala = gerenciador.salaPorCodigo(codigo);
      if (!sala) {
        conexoesPorSala.delete(codigo);
        continue;
      }
      const mudou = gerenciador.avancar(sala, PASSO_SEGUNDOS);
      if (mudou && (passoNumero % 2 === 0 || sala.fase === 'fim')) difundirEstado(sala);
    }
    for (const sala of gerenciador.expirarSalas()) {
      avisarSalaFechada(sala.codigo, 'A sala expirou depois de 30 minutos sem uso.');
    }
  }, PASSO_SEGUNDOS * 1000);
  relogio.unref?.();
  servidor.on('close', () => clearInterval(relogio));

  return servidor;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const porta = Number(process.env.PORT || 3000);
  criarServidor().listen(porta, () => {
    console.log(`Volta dos Carrinhos em http://localhost:${porta}`);
    // Endereços da rede de casa: abrir por um deles faz o QR Code da sala
    // apontar para um endereço que o celular da família alcança.
    for (const enderecos of Object.values(networkInterfaces())) {
      for (const endereco of enderecos || []) {
        if (endereco.family === 'IPv4' && !endereco.internal) {
          console.log(`Na rede de casa: http://${endereco.address}:${porta}`);
        }
      }
    }
  });
}
