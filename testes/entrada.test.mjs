import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarEntrada } from '../compartilhado/entrada.js';

test('dois dedos ao mesmo tempo: virar e devagar juntos', () => {
  const entrada = criarEntrada();
  entrada.pressionar('botao-1', 'esquerda');
  entrada.pressionar('botao-2', 'devagar');
  assert.deepEqual(entrada.estado(), { esquerda: true, direita: false, devagar: true });
  entrada.soltar('botao-1');
  assert.deepEqual(entrada.estado(), { esquerda: false, direita: false, devagar: true });
  assert.equal(entrada.apertado('devagar'), true);
  assert.equal(entrada.apertado('esquerda'), false);
});

test('tecla e botão no mesmo campo: soltar um não solta o outro', () => {
  const entrada = criarEntrada();
  entrada.pressionar('tecla-ArrowLeft', 'esquerda');
  entrada.pressionar('botao-7', 'esquerda');
  entrada.soltar('tecla-ArrowLeft');
  assert.equal(entrada.estado().esquerda, true);
  entrada.soltar('botao-7');
  assert.equal(entrada.estado().esquerda, false);
});

test('soltar tudo limpa qualquer origem', () => {
  const entrada = criarEntrada();
  entrada.pressionar('a', 'direita');
  entrada.pressionar('b', 'devagar');
  entrada.soltarTudo();
  assert.deepEqual(entrada.estado(), { esquerda: false, direita: false, devagar: false });
});

test('campo inventado é ignorado', () => {
  const entrada = criarEntrada();
  entrada.pressionar('x', 'turbo');
  entrada.pressionar('y', 'posicao');
  assert.deepEqual(entrada.estado(), { esquerda: false, direita: false, devagar: false });
});
