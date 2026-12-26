import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LINHA_CENTRAL, PORTÕES, LARGURA_PISTA, MARGEM_GRAMA, TEMPO_MAXIMO,
  criarCorrida, passo, pontoMaisProximo, naPista,
} from '../compartilhado/jogo.js';

const DT = 1 / 60;

// Piloto automático simples para os testes: aponta para um ponto à frente
// na linha central, como uma criança seguindo a pista.
function pilotar(estado) {
  const perto = pontoMaisProximo(estado.carrinho.x, estado.carrinho.y);
  const alvo = LINHA_CENTRAL[(perto.indice + 18) % LINHA_CENTRAL.length];
  const desejado = Math.atan2(alvo.y - estado.carrinho.y, alvo.x - estado.carrinho.x);
  let diferenca = desejado - estado.carrinho.angulo;
  while (diferenca > Math.PI) diferenca -= Math.PI * 2;
  while (diferenca < -Math.PI) diferenca += Math.PI * 2;
  return { esquerda: diferenca < -0.04, direita: diferenca > 0.04, devagar: Math.abs(diferenca) > 0.7 };
}

test('carrinho anda sozinho para a frente, sem apertar nada', () => {
  const estado = criarCorrida();
  const x0 = estado.carrinho.x;
  for (let i = 0; i < 60; i++) passo(estado, {}, DT);
  assert.ok(estado.carrinho.x > x0 + 100, 'andou para a frente sozinho');
});

test('virar para esquerda e direita muda a direção', () => {
  const esquerda = criarCorrida();
  const direita = criarCorrida();
  for (let i = 0; i < 30; i++) {
    passo(esquerda, { esquerda: true }, DT);
    passo(direita, { direita: true }, DT);
  }
  assert.ok(esquerda.carrinho.angulo < -0.5);
  assert.ok(direita.carrinho.angulo > 0.5);
});

test('devagar anda menos que o normal', () => {
  const normal = criarCorrida();
  const devagar = criarCorrida();
  for (let i = 0; i < 60; i++) {
    passo(normal, {}, DT);
    passo(devagar, { devagar: true }, DT);
  }
  assert.ok(devagar.carrinho.x < normal.carrinho.x);
});

test('grama desacelera, sem parar', () => {
  const estado = criarCorrida();
  // coloca o carrinho na grama, ao lado da reta de cima
  estado.carrinho.y -= LARGURA_PISTA / 2 + 20;
  const x0 = estado.carrinho.x;
  passo(estado, {}, DT);
  assert.equal(estado.carrinho.naGrama, true);
  const avancoGrama = estado.carrinho.x - x0;
  const asfalto = criarCorrida();
  const xa = asfalto.carrinho.x;
  passo(asfalto, {}, DT);
  assert.ok(avancoGrama > 0, 'na grama continua andando');
  assert.ok(avancoGrama < asfalto.carrinho.x - xa, 'na grama anda menos');
});

test('borda macia: nunca sai da área da pista nem fica travado', () => {
  const estado = criarCorrida();
  estado.carrinho.angulo = -Math.PI / 2; // apontando para fora, sem virar
  for (let i = 0; i < 600; i++) passo(estado, {}, DT);
  const perto = pontoMaisProximo(estado.carrinho.x, estado.carrinho.y);
  assert.ok(perto.distancia <= LARGURA_PISTA / 2 + MARGEM_GRAMA + 1);
  assert.ok(Number.isFinite(estado.carrinho.x) && Number.isFinite(estado.carrinho.y));
});

test('portões em ordem contam as voltas e terminam a corrida', () => {
  const estado = criarCorrida({ semente: 7 });
  let passos = 0;
  while (!estado.terminou && passos < 60 * TEMPO_MAXIMO) {
    passo(estado, pilotar(estado), DT);
    passos++;
  }
  assert.equal(estado.terminou, true);
  assert.equal(estado.motivoFim, 'voltas');
  assert.equal(estado.voltasCompletas, 2);
  assert.ok(estado.tempo < TEMPO_MAXIMO, `terminou em ${estado.tempo.toFixed(1)}s`);
});

test('passar por portão fora de ordem não conta', () => {
  const estado = criarCorrida();
  const portaoErrado = PORTÕES[2];
  estado.carrinho.x = portaoErrado.x;
  estado.carrinho.y = portaoErrado.y;
  passo(estado, {}, DT);
  assert.equal(estado.proximoPortao, 1);
  assert.equal(estado.voltasCompletas, 0);
});

test('estrela é coletada passando por cima e some com o tempo', () => {
  const estado = criarCorrida();
  estado.estrelas.push({ x: estado.carrinho.x + 20, y: estado.carrinho.y, idade: 0 });
  for (let i = 0; i < 30; i++) passo(estado, {}, DT);
  assert.equal(estado.estrelasColetadas, 1);

  const velha = criarCorrida();
  velha.estrelas.push({ x: 480, y: 320, idade: 9.9 }); // longe, quase vencendo
  for (let i = 0; i < 30; i++) passo(velha, {}, DT);
  assert.equal(velha.estrelas.some((e) => e.x === 480 && e.y === 320), false);
});

test('tempo acaba a corrida em 2 minutos', () => {
  const estado = criarCorrida();
  estado.tempo = TEMPO_MAXIMO - 0.01;
  passo(estado, {}, DT);
  assert.equal(estado.terminou, true);
  assert.equal(estado.motivoFim, 'tempo');
});

test('largada fica na pista e portões estão sobre a linha central', () => {
  const estado = criarCorrida();
  assert.equal(naPista(estado.carrinho.x, estado.carrinho.y), true);
  for (const portao of PORTÕES) assert.equal(naPista(portao.x, portao.y), true);
});
