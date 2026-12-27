// Servidor do Volta dos Carrinhos: entrega os arquivos do jogo e roda as
// salas privadas da família. Sem dependências, sem banco de dados, sem
// guardar nada de ninguém — salas e corridas vivem só na memória.
// O servidor é a autoridade: move os carrinhos, valida portões e
// estrelas e mantém o placar; o cliente só diz esquerda/direita/devagar.

import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarGerenciadorDeSalas } from '../compartilhado/salas.js';
import { aceitarWebSocket } from './websocket.mjs';
import {
  cabecalhosDeSeguranca, destinoRedirecionamentoHttps, lerConfiguracao,
  origemDoPedido, pedidoVeioPorHttps,
} from './configuracao.mjs';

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
const MAX_CONEXOES = 200;
// Coração da conexão: ping a cada 5 segundos; 15 segundos sem sinal
// (nem pong, nem mensagem) é queda, e o carrinho espera no acostamento.
const INTERVALO_PING_MS = 5000;
const LIMITE_SILENCIO_MS = 15000;

export function criarServidor(opcoes = {}) {
  const {
    intervaloPingMs = INTERVALO_PING_MS,
    limiteSilencioMs = LIMITE_SILENCIO_MS,
    limiteConexoes = MAX_CONEXOES,
    configuracao = lerConfiguracao(),
    ...opcoesSalas
  } = opcoes;
  const gerenciador = criarGerenciadorDeSalas(opcoesSalas);
  const conexoesPorSala = new Map(); // código -> Set de sessões
  const sessoes = new Set(); // todas as conexões abertas

  function sessoesDaSala(codigo) {
    if (!conexoesPorSala.has(codigo)) conexoesPorSala.set(codigo, new Set());
    return conexoesPorSala.get(codigo);
  }

  function enviar(sessao, objeto) {
    sessao.conexao?.enviar(JSON.stringify(objeto));
  }

  function difundirEstado(sala) {
    for (const sessao of [...sessoesDaSala(sala.codigo)]) {
      enviar(sessao, gerenciador.fotoDaSala(sala, sessao.jogadorId));
    }
  }

  function avisarSalaFechada(codigo, motivo) {
    for (const sessao of [...sessoesDaSala(codigo)]) {
      enviar(sessao, { tipo: 'salaFechada', motivo });
      sessao.sala = null;
      sessao.jogadorId = null;
    }
    conexoesPorSala.delete(codigo);
  }

  function desvincular(sessao) {
    if (sessao.sala) sessoesDaSala(sessao.sala.codigo).delete(sessao);
    sessao.sala = null;
    sessao.jogadorId = null;
  }

  // Sair de propósito (botão sair, trocar de sala): sai na hora.
  function sairDaSalaAtual(sessao) {
    if (!sessao.sala) return;
    const sala = sessao.sala;
    const jogadorId = sessao.jogadorId;
    desvincular(sessao);
    const resultado = gerenciador.sairDaSala(sala, jogadorId);
    if (resultado.fechou) conexoesPorSala.delete(sala.codigo);
    else difundirEstado(sala);
  }

  // A conexão caiu sem sair: a vaga fica guardada pelo prazo de
  // reconexão, o carrinho espera no acostamento e os outros seguem
  // jogando. A sala continua no relógio mesmo se todos caírem, para a
  // corrida andar e o prazo vencer na hora certa.
  function desconectarSessao(sessao) {
    if (!sessao.sala) return;
    const sala = sessao.sala;
    const jogadorId = sessao.jogadorId;
    desvincular(sessao);
    gerenciador.desconectarJogador(sala, jogadorId);
    difundirEstado(sala);
  }

  function entrarNaSessao(sessao, sala, jogador) {
    if (sessao.sala && sessao.sala !== sala) sairDaSalaAtual(sessao);
    // Se o mesmo jogador ainda tinha uma conexão aberta (a queda que o
    // servidor não viu), a nova assume e a antiga é encerrada sem
    // derrubar a vaga: quem volta é o mesmo carrinho.
    for (const outra of [...sessoesDaSala(sala.codigo)]) {
      if (outra !== sessao && outra.jogadorId === jogador.id) {
        outra.substituida = true;
        desvincular(outra);
        enviar(outra, { tipo: 'sessaoSubstituida' });
        outra.conexao?.fechar(1000);
      }
    }
    sessao.sala = sala;
    sessao.jogadorId = jogador.id;
    sessao.substituida = false;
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
    if (!mensagem || typeof mensagem !== 'object' || Array.isArray(mensagem)) return;
    const escolha = { desenho: mensagem.desenho, cor: mensagem.cor };

    switch (mensagem.tipo) {
      case 'criar': {
        if (sessao.sala) break; // já está numa sala: sair primeiro
        const resultado = gerenciador.criarSala(escolha);
        if (resultado.erro) enviar(sessao, { tipo: 'erro', mensagem: resultado.erro });
        else entrarNaSessao(sessao, resultado.sala, resultado.jogador);
        break;
      }
      case 'entrar': {
        if (sessao.sala) break;
        const resultado = gerenciador.entrarNaSala(mensagem.codigo, escolha, sessao.origem);
        if (resultado.erro) enviar(sessao, { tipo: 'erro', mensagem: resultado.erro });
        else entrarNaSessao(sessao, resultado.sala, resultado.jogador);
        break;
      }
      case 'reconectar': {
        // Só código + token secreto do aparelho. Qualquer outro campo
        // é ignorado, e a vaga retomada é exatamente a mesma.
        const resultado = gerenciador.reconectarNaSala(
          mensagem.codigo, mensagem.token, sessao.origem,
        );
        if (resultado.erro) {
          enviar(sessao, {
            tipo: 'erro', codigoErro: 'reconexao', mensagem: resultado.erro,
          });
        } else {
          entrarNaSessao(sessao, resultado.sala, resultado.jogador);
        }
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
    const https = pedidoVeioPorHttps(pedido, configuracao.confiarProxy);
    const seguranca = cabecalhosDeSeguranca({ https });
    let caminho;
    try {
      caminho = decodeURIComponent(new URL(pedido.url, 'http://localhost').pathname);
    } catch {
      resposta.writeHead(400, { 'content-type': 'text/plain; charset=utf-8', ...seguranca });
      resposta.end('Pedido inválido');
      return;
    }
    // Endereço sem o "s" vai para o cifrado (a verificação de saúde fica
    // de fora: quem a chama é a hospedagem, por dentro).
    if (caminho !== '/saude') {
      const destino = destinoRedirecionamentoHttps(pedido, configuracao);
      if (destino) {
        resposta.writeHead(308, { location: destino, ...seguranca });
        resposta.end();
        return;
      }
    }
    if (pedido.method !== 'GET' && pedido.method !== 'HEAD') {
      resposta.writeHead(405, {
        'content-type': 'text/plain; charset=utf-8', allow: 'GET, HEAD', ...seguranca,
      });
      resposta.end('Método não permitido');
      return;
    }
    if (caminho === '/saude') {
      const corpo = JSON.stringify({
        status: 'ok',
        jogo: 'volta-dos-carrinhos',
        salas: gerenciador.quantidadeDeSalas(),
      });
      resposta.writeHead(200, {
        'content-type': 'application/json', 'cache-control': 'no-store', ...seguranca,
      });
      resposta.end(pedido.method === 'HEAD' ? undefined : corpo);
      return;
    }
    const relativo = caminho === '/' ? 'cliente/index.html' : caminho.replace(/^\//, '');
    const seguro = normalize(relativo);
    if (seguro.startsWith('..') || !PASTAS_PUBLICAS.some((p) => seguro.startsWith(`${p}/`))) {
      resposta.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', ...seguranca });
      resposta.end('Não encontrado');
      return;
    }
    try {
      const conteudo = await readFile(join(RAIZ, seguro));
      // Sem nomes com versão nos arquivos, o navegador confere sempre
      // (ETag) e só baixa de novo quando algo mudou: atualização do jogo
      // chega na hora, sem custo de baixar tudo a cada visita.
      const etag = `"${createHash('sha256').update(conteudo).digest('base64url')}"`;
      if (pedido.headers['if-none-match'] === etag) {
        resposta.writeHead(304, { etag, 'cache-control': 'no-cache', ...seguranca });
        resposta.end();
        return;
      }
      resposta.writeHead(200, {
        'content-type': TIPOS[extname(seguro)] || 'application/octet-stream',
        'content-length': conteudo.length,
        'cache-control': 'no-cache',
        etag,
        ...seguranca,
      });
      resposta.end(pedido.method === 'HEAD' ? undefined : conteudo);
    } catch {
      resposta.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', ...seguranca });
      resposta.end('Não encontrado');
    }
  });

  servidor.on('upgrade', (pedido, socket, cabeca) => {
    let caminho = null;
    try {
      caminho = new URL(pedido.url, 'http://localhost').pathname;
    } catch { /* caminho inválido cai no 404 abaixo */ }
    if (caminho !== '/ws') {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      return;
    }
    if (sessoes.size >= limiteConexoes) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
      return;
    }
    const sessao = {
      conexao: null,
      sala: null,
      jogadorId: null,
      origem: origemDoPedido(pedido, configuracao.confiarProxy),
      mensagens: [],
      ultimaAtividade: Date.now(),
      ultimoPing: 0,
      substituida: false,
    };
    sessoes.add(sessao);
    sessao.conexao = aceitarWebSocket(pedido, socket, cabeca, {
      aoReceberTexto: (texto) => {
        // Mensagem inválida ou inesperada nunca derruba o servidor.
        try { tratarMensagem(sessao, texto); } catch { /* ignora */ }
      },
      aoAtividade: () => { sessao.ultimaAtividade = Date.now(); },
      aoFechar: () => {
        sessoes.delete(sessao);
        // Conexão substituída pela reconexão do mesmo aparelho não
        // derruba a vaga; queda de verdade guarda a vaga pelo prazo.
        if (!sessao.substituida) desconectarSessao(sessao);
      },
    });
    if (!sessao.conexao) sessoes.delete(sessao);
  });

  // Relógio das salas: avança contagens e corridas, difunde a foto e
  // expira sala sem uso. Parado quando o servidor fecha.
  let passoNumero = 0;
  const relogio = setInterval(() => {
    passoNumero++;
    // Prazos primeiro: quem não voltou em 20 segundos sai da sala e da
    // corrida; sala sem uso por 30 minutos expira. Os outros são avisados
    // com a foto nova e a corrida continua.
    const { desconectadosExpirados, salasExpiradas } = gerenciador.processarPrazos();
    for (const evento of desconectadosExpirados) {
      if (evento.fechou) conexoesPorSala.delete(evento.sala.codigo);
      else difundirEstado(evento.sala);
    }
    for (const sala of salasExpiradas) {
      avisarSalaFechada(sala.codigo, 'A sala expirou depois de 30 minutos sem uso.');
    }
    for (const codigo of [...conexoesPorSala.keys()]) {
      const sala = gerenciador.salaPorCodigo(codigo);
      if (!sala) {
        conexoesPorSala.delete(codigo);
        continue;
      }
      const mudou = gerenciador.avancar(sala, PASSO_SEGUNDOS);
      if (mudou && (passoNumero % 2 === 0 || sala.fase === 'fim')) difundirEstado(sala);
    }
    // Coração das conexões: ping periódico e queda percebida mesmo
    // quando o Wi-Fi some sem fechar a conexão.
    const agoraMs = Date.now();
    for (const sessao of [...sessoes]) {
      if (agoraMs - sessao.ultimaAtividade > limiteSilencioMs) {
        sessao.conexao?.fechar(1001);
      } else if (agoraMs - sessao.ultimoPing >= intervaloPingMs) {
        sessao.ultimoPing = agoraMs;
        sessao.conexao?.ping();
      }
    }
  }, PASSO_SEGUNDOS * 1000);
  relogio.unref?.();
  servidor.on('close', () => clearInterval(relogio));

  return servidor;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const configuracao = lerConfiguracao();
  const servidor = criarServidor({ configuracao });
  servidor.listen(configuracao.porta, configuracao.host, () => {
    console.log(`Volta dos Carrinhos em http://localhost:${configuracao.porta}`);
    if (configuracao.enderecoPublico) {
      console.log(`Endereço da família: ${configuracao.enderecoPublico}`);
    }
    // Endereços da rede de casa: abrir por um deles faz o QR Code da sala
    // apontar para um endereço que o celular da família alcança.
    for (const enderecos of Object.values(networkInterfaces())) {
      for (const endereco of enderecos || []) {
        if (endereco.family === 'IPv4' && !endereco.internal) {
          console.log(`Na rede de casa: http://${endereco.address}:${configuracao.porta}`);
        }
      }
    }
  });
  // A hospedagem troca a versão mandando SIGTERM: fecha sem cortar no
  // meio de um pedido e sai. Salas em andamento terminam (vivem só na
  // memória); por isso atualizar fora da hora da brincadeira.
  let encerrando = false;
  for (const sinal of ['SIGTERM', 'SIGINT']) {
    process.on(sinal, () => {
      if (encerrando) return;
      encerrando = true;
      console.log('Encerrando…');
      servidor.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 5000).unref();
    });
  }
}
