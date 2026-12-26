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

// --- Critério da etapa 2: completar sozinha, sem nunca ficar travada ---

function distanciaPercorrida(estado, decidir, segundos = TEMPO_MAXIMO + 5) {
  let distancia = 0;
  let { x, y } = estado.carrinho;
  for (let i = 0; i < 60 * segundos && !estado.terminou; i++) {
    passo(estado, decidir(estado, i), DT);
    distancia += Math.hypot(estado.carrinho.x - x, estado.carrinho.y - y);
    ({ x, y } = estado.carrinho);
    assert.ok(Number.isFinite(x) && Number.isFinite(y), 'posição sempre válida');
    assert.ok(x >= 0 && x <= 960 && y >= 0 && y <= 640, `dentro da tela: ${x},${y}`);
  }
  return distancia;
}

test('sem apertar nada, o carrinho nunca trava na borda', () => {
  // Regressão: apontando para fora na borda leste, ele ficava parado
  // para sempre (e fora da tela). Agora desliza e continua andando.
  const estado = criarCorrida();
  const distancia = distanciaPercorrida(estado, () => ({}));
  assert.equal(estado.terminou, true);
  assert.equal(estado.motivoFim, 'tempo');
  assert.ok(distancia > 6000, `andou ${distancia.toFixed(0)}px em 2 minutos`);
});

test('segurando só um lado a corrida inteira, também nunca trava', () => {
  for (const entrada of [{ esquerda: true }, { direita: true }, { direita: true, devagar: true }]) {
    const estado = criarCorrida();
    const distancia = distanciaPercorrida(estado, () => entrada);
    assert.equal(estado.terminou, true);
    assert.ok(distancia > 6000, `andou ${distancia.toFixed(0)}px`);
  }
});

test('apertando botões ao acaso, a corrida sempre termina sem travar', async () => {
  const { criarAleatorio } = await import('../compartilhado/jogo.js');
  for (const semente of [1, 2, 3, 4, 5]) {
    const aleatorio = criarAleatorio(semente);
    const estado = criarCorrida({ semente });
    const distancia = distanciaPercorrida(estado, () => ({
      esquerda: aleatorio() < 0.3,
      direita: aleatorio() < 0.3,
      devagar: aleatorio() < 0.2,
    }));
    assert.equal(estado.terminou, true, `semente ${semente}`);
    assert.ok(distancia > 6000, `semente ${semente} andou ${distancia.toFixed(0)}px`);
  }
});

test('pilotagem imperfeita de criança completa as 2 voltas', async () => {
  // Decide só 4 vezes por segundo, mira perto e erra o lado 20% das vezes:
  // mesmo assim completa a corrida bem antes dos 2 minutos.
  const { criarAleatorio } = await import('../compartilhado/jogo.js');
  for (const semente of [1, 2, 3]) {
    const aleatorio = criarAleatorio(semente * 10);
    let atual = {};
    const estado = criarCorrida({ semente });
    distanciaPercorrida(estado, (e, i) => {
      if (i % 15 === 0) {
        const perto = pontoMaisProximo(e.carrinho.x, e.carrinho.y);
        const alvo = LINHA_CENTRAL[(perto.indice + 14) % LINHA_CENTRAL.length];
        let diferenca = Math.atan2(alvo.y - e.carrinho.y, alvo.x - e.carrinho.x) - e.carrinho.angulo;
        while (diferenca > Math.PI) diferenca -= Math.PI * 2;
        while (diferenca < -Math.PI) diferenca += Math.PI * 2;
        atual = { esquerda: diferenca < -0.08, direita: diferenca > 0.08 };
        if (aleatorio() < 0.2) atual = { esquerda: true };
      }
      return atual;
    });
    assert.equal(estado.motivoFim, 'voltas', `semente ${semente}`);
    assert.equal(estado.voltasCompletas, 2);
    assert.ok(estado.tempo < 60, `terminou em ${estado.tempo.toFixed(1)}s`);
  }
});

test('esquerda e direita ao mesmo tempo: vai reto', () => {
  const estado = criarCorrida();
  for (let i = 0; i < 60; i++) passo(estado, { esquerda: true, direita: true }, DT);
  assert.ok(Math.abs(estado.carrinho.angulo) < 0.01);
});

test('dt estranho não quebra a corrida', () => {
  const estado = criarCorrida();
  for (const dt of [NaN, Infinity, -1, 10, undefined]) passo(estado, {}, dt);
  assert.ok(Number.isFinite(estado.tempo));
  assert.ok(Number.isFinite(estado.carrinho.x));
  assert.equal(estado.terminou, false);
});
