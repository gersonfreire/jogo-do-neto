import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarServidor } from '../servidor/servidor.mjs';

let servidor;
let base;

before(async () => {
  servidor = criarServidor();
  await new Promise((resolve) => servidor.listen(0, resolve));
  base = `http://localhost:${servidor.address().port}`;
});

after(() => servidor.close());

test('página inicial do jogo responde', async () => {
  const resposta = await fetch(`${base}/`);
  assert.equal(resposta.status, 200);
  const texto = await resposta.text();
  assert.match(texto, /Volta dos Carrinhos/);
  assert.match(texto, /botao-esquerda/);
});

test('arquivos do cliente e da lógica são entregues', async () => {
  for (const caminho of ['/cliente/cliente.js', '/cliente/estilo.css', '/compartilhado/jogo.js', '/compartilhado/entrada.js']) {
    const resposta = await fetch(`${base}${caminho}`);
    assert.equal(resposta.status, 200, caminho);
  }
});

test('saúde responde ok', async () => {
  const resposta = await fetch(`${base}/saude`);
  assert.equal(resposta.status, 200);
  assert.equal((await resposta.json()).status, 'ok');
});

test('não entrega arquivo fora das pastas públicas', async () => {
  for (const caminho of ['/package.json', '/../package.json', '/servidor/servidor.mjs', '/nao-existe']) {
    const resposta = await fetch(`${base}${caminho}`);
    assert.equal(resposta.status, 404, caminho);
  }
});
