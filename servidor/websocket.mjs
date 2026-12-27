// WebSocket mínimo do servidor, sem dependências: só o que o jogo usa.
// Mensagens de texto pequenas, ping/pong e fechamento educado. O cliente
// do navegador fala WebSocket nativamente; aqui entra a outra ponta.

import { createHash } from 'node:crypto';

const GUIA_WEBSOCKET = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export const TAMANHO_MAXIMO_MENSAGEM = 4096; // o jogo só manda comandos curtos

export function chaveDeAceite(chaveDoCliente) {
  return createHash('sha1').update(chaveDoCliente + GUIA_WEBSOCKET).digest('base64');
}

function quadro(opcode, dados) {
  const tamanho = dados.length;
  let cabecalho;
  if (tamanho < 126) {
    cabecalho = Buffer.from([0x80 | opcode, tamanho]);
  } else if (tamanho < 65536) {
    cabecalho = Buffer.alloc(4);
    cabecalho[0] = 0x80 | opcode;
    cabecalho[1] = 126;
    cabecalho.writeUInt16BE(tamanho, 2);
  } else {
    cabecalho = Buffer.alloc(10);
    cabecalho[0] = 0x80 | opcode;
    cabecalho[1] = 127;
    cabecalho.writeBigUInt64BE(BigInt(tamanho), 2);
  }
  return Buffer.concat([cabecalho, dados]);
}

// Uma conexão aceita. aoReceberTexto(texto), aoFechar() são chamados pelo
// servidor do jogo; enviar(texto) e fechar() são o caminho de volta.
export class ConexaoWebSocket {
  constructor(socket, { aoReceberTexto, aoFechar, aoAtividade }) {
    this.socket = socket;
    this.aoReceberTexto = aoReceberTexto;
    this.aoFechar = aoFechar;
    this.aoAtividade = aoAtividade;
    this.buffer = Buffer.alloc(0);
    this.fragmentos = [];
    this.tamanhoFragmentos = 0;
    this.fechada = false;
    socket.on('data', (pedaco) => this.receber(pedaco));
    socket.on('close', () => this.encerrar());
    socket.on('error', () => this.encerrar());
  }

  enviar(texto) {
    if (this.fechada || this.socket.destroyed) return false;
    try {
      this.socket.write(quadro(0x1, Buffer.from(texto, 'utf8')));
      return true;
    } catch {
      this.encerrar();
      return false;
    }
  }

  // Ping do servidor: o navegador responde pong sozinho. É assim que
  // uma queda de Wi-Fi que não fecha a conexão é percebida em segundos,
  // e o carrinho pode esperar no acostamento em vez de seguir reto.
  ping() {
    if (this.fechada || this.socket.destroyed) return false;
    try {
      this.socket.write(quadro(0x9, Buffer.alloc(0)));
      return true;
    } catch {
      this.encerrar();
      return false;
    }
  }

  fechar(codigo = 1000) {
    if (this.fechada) return;
    const dados = Buffer.alloc(2);
    dados.writeUInt16BE(codigo, 0);
    try {
      if (!this.socket.destroyed) this.socket.end(quadro(0x8, dados));
    } catch { /* socket já foi embora */ }
    this.encerrar();
  }

  encerrar() {
    if (this.fechada) return;
    this.fechada = true;
    this.aoFechar?.();
  }

  receber(pedaco) {
    this.buffer = Buffer.concat([this.buffer, pedaco]);
    // Um quadro de cada vez; mensagem grande demais fecha a conexão.
    for (;;) {
      const quadroLido = this.lerQuadro();
      if (!quadroLido) return;
      if (quadroLido === 'invalido') {
        this.fechar(1002);
        return;
      }
      this.tratarQuadro(quadroLido);
      if (this.fechada) return;
    }
  }

  lerQuadro() {
    const buffer = this.buffer;
    if (buffer.length < 2) return null;
    const final = (buffer[0] & 0x80) !== 0;
    if (buffer[0] & 0x70) return 'invalido'; // bits reservados sem extensão
    const opcode = buffer[0] & 0x0f;
    const mascarado = (buffer[1] & 0x80) !== 0;
    let tamanho = buffer[1] & 0x7f;
    let posicao = 2;
    if (tamanho === 126) {
      if (buffer.length < posicao + 2) return null;
      tamanho = buffer.readUInt16BE(posicao);
      posicao += 2;
    } else if (tamanho === 127) {
      if (buffer.length < posicao + 8) return null;
      const grande = buffer.readBigUInt64BE(posicao);
      if (grande > BigInt(TAMANHO_MAXIMO_MENSAGEM)) return 'invalido';
      tamanho = Number(grande);
      posicao += 8;
    }
    if (tamanho > TAMANHO_MAXIMO_MENSAGEM) return 'invalido';
    // Quadro de controle é curto e nunca fragmentado.
    if (opcode >= 0x8 && (!final || tamanho > 125)) return 'invalido';
    // O navegador sempre mascara o que manda; sem máscara, não é cliente válido.
    if (!mascarado) return 'invalido';
    if (buffer.length < posicao + 4 + tamanho) return null;
    const mascara = buffer.subarray(posicao, posicao + 4);
    posicao += 4;
    const dados = Buffer.alloc(tamanho);
    for (let i = 0; i < tamanho; i++) dados[i] = buffer[posicao + i] ^ mascara[i % 4];
    this.buffer = buffer.subarray(posicao + tamanho);
    return { final, opcode, dados };
  }

  tratarQuadro({ final, opcode, dados }) {
    this.aoAtividade?.();
    if (opcode === 0x8) { // fechamento
      this.fechar(1000);
      return;
    }
    if (opcode === 0x9) { // ping -> pong com o mesmo conteúdo
      if (!this.socket.destroyed) this.socket.write(quadro(0xa, dados));
      return;
    }
    if (opcode === 0xa) return; // pong: nada a fazer
    if (opcode === 0x1 || opcode === 0x0) {
      this.fragmentos.push(dados);
      this.tamanhoFragmentos += dados.length;
      if (this.tamanhoFragmentos > TAMANHO_MAXIMO_MENSAGEM) {
        this.fechar(1009);
        return;
      }
      if (!final) return;
      const completo = Buffer.concat(this.fragmentos);
      this.fragmentos = [];
      this.tamanhoFragmentos = 0;
      this.aoReceberTexto?.(completo.toString('utf8'));
      return;
    }
    // Binário e o resto não fazem parte do jogo.
    this.fechar(1003);
  }
}

// Tenta aceitar o upgrade HTTP para WebSocket. Devolve a conexão ou null
// (pedido recusado já respondido).
export function aceitarWebSocket(pedido, socket, cabeca, manipuladores) {
  const chave = pedido.headers['sec-websocket-key'];
  const upgrade = String(pedido.headers.upgrade || '').toLowerCase();
  if (upgrade !== 'websocket' || !chave) {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  // Só a própria página do jogo conecta: origem, quando presente, tem de
  // ser a mesma do endereço pedido.
  const origem = pedido.headers.origin;
  if (origem) {
    try {
      if (new URL(origem).host !== pedido.headers.host) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        return null;
      }
    } catch {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return null;
    }
  }
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n'
    + 'Upgrade: websocket\r\n'
    + 'Connection: Upgrade\r\n'
    + `Sec-WebSocket-Accept: ${chaveDeAceite(chave)}\r\n`
    + '\r\n',
  );
  socket.setNoDelay(true);
  const conexao = new ConexaoWebSocket(socket, manipuladores);
  if (cabeca && cabeca.length > 0) conexao.receber(cabeca);
  return conexao;
}
