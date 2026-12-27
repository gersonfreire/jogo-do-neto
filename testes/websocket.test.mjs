import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ConexaoWebSocket } from '../servidor/websocket.mjs';

function socketFalso() {
  const socket = new EventEmitter();
  socket.destroyed = false;
  socket.escritos = [];
  socket.write = (dados) => { socket.escritos.push(dados); return true; };
  socket.end = (dados) => { if (dados) socket.escritos.push(dados); };
  return socket;
}

// Quadro do cliente: sempre mascarado, como o navegador manda.
function quadroCliente(opcode, dados = Buffer.alloc(0)) {
  const mascara = Buffer.from([1, 2, 3, 4]);
  const mascarados = Buffer.from(dados.map((byte, i) => byte ^ mascara[i % 4]));
  return Buffer.concat([
    Buffer.from([0x80 | opcode, 0x80 | dados.length]), mascara, mascarados,
  ]);
}

test('ping do servidor sai como quadro de ping', () => {
  const socket = socketFalso();
  const conexao = new ConexaoWebSocket(socket, {});
  assert.equal(conexao.ping(), true);
  assert.equal(socket.escritos.length, 1);
  assert.equal(socket.escritos[0][0] & 0x0f, 0x9);
});

test('pong e mensagem contam como atividade; ping do cliente ganha pong', () => {
  const socket = socketFalso();
  let atividades = 0;
  const textos = [];
  const conexao = new ConexaoWebSocket(socket, {
    aoAtividade: () => { atividades += 1; },
    aoReceberTexto: (texto) => textos.push(texto),
  });
  socket.emit('data', quadroCliente(0xa)); // pong
  socket.emit('data', quadroCliente(0x1, Buffer.from('{"tipo":"entrada"}')));
  socket.emit('data', quadroCliente(0x9)); // ping do cliente
  assert.equal(atividades, 3);
  assert.deepEqual(textos, ['{"tipo":"entrada"}']);
  assert.equal(socket.escritos.at(-1)[0] & 0x0f, 0xa); // pong de volta
  assert.equal(conexao.fechada, false);
});

test('quadro sem máscara ou com bit reservado fecha só a conexão', () => {
  for (const quadro of [
    Buffer.from([0x81, 0x02, 0x6f, 0x69]), // texto sem máscara
    Buffer.from([0xc1, 0x80, 1, 2, 3, 4]), // bit reservado ligado
  ]) {
    const socket = socketFalso();
    let fechou = 0;
    const conexao = new ConexaoWebSocket(socket, { aoFechar: () => { fechou += 1; } });
    socket.emit('data', quadro);
    assert.equal(conexao.fechada, true);
    assert.equal(fechou, 1);
  }
});
