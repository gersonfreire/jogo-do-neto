import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRAZO_RECONEXAO_MS, atrasoDaTentativa, deveContinuarTentando,
  normalizarSessaoGuardada, segundosRestantes, tokenValido,
} from '../compartilhado/reconexao.js';

const TOKEN = 'a'.repeat(48);

test('prazo de reconexão é de 20 segundos', () => {
  assert.equal(PRAZO_RECONEXAO_MS, 20_000);
  assert.equal(deveContinuarTentando(1000, 1000 + 19_999), true);
  assert.equal(deveContinuarTentando(1000, 1000 + 20_000), false);
  assert.equal(deveContinuarTentando(Number.NaN, 1000), false);
  assert.equal(segundosRestantes(21_000, 1000), 20);
  assert.equal(segundosRestantes(1000, 5000), 0);
});

test('tentativas começam rápidas e desaceleram, com teto', () => {
  assert.equal(atrasoDaTentativa(0), 400);
  assert.ok(atrasoDaTentativa(1) > atrasoDaTentativa(0));
  assert.ok(atrasoDaTentativa(3) > atrasoDaTentativa(1));
  assert.equal(atrasoDaTentativa(99), atrasoDaTentativa(5));
  assert.equal(atrasoDaTentativa(-3), atrasoDaTentativa(0));
  // Somando os atrasos, várias tentativas cabem nos 20 segundos.
  let total = 0;
  let tentativas = 0;
  while (total < PRAZO_RECONEXAO_MS) {
    total += atrasoDaTentativa(tentativas);
    tentativas += 1;
  }
  assert.ok(tentativas >= 6, `só ${tentativas} tentativas no prazo`);
});

test('sessão guardada só aceita código e token no formato certo', () => {
  assert.equal(tokenValido(TOKEN), true);
  assert.equal(tokenValido('curto'), false);
  assert.equal(tokenValido('g'.repeat(48)), false);
  assert.deepEqual(
    normalizarSessaoGuardada({ codigo: 'abc234', token: TOKEN, nome: 'x' }),
    { codigo: 'ABC234', token: TOKEN },
  );
  assert.equal(normalizarSessaoGuardada({ codigo: 'ABC23', token: TOKEN }), null);
  assert.equal(normalizarSessaoGuardada({ codigo: 'ABC234', token: 'inventado' }), null);
  assert.equal(normalizarSessaoGuardada(null), null);
  assert.equal(normalizarSessaoGuardada('ABC234'), null);
});
