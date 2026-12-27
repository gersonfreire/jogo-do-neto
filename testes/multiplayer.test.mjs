import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AJUDINHA_MAXIMA, carrinhoNaPista, corLivre, criarCorridaMulti,
  estacionarNoAcostamento, fotoDaCorrida, nomeDoCarrinho, passoMulti,
  progressoDoJogador, removerJogadorDaCorrida, resultadoDaCorrida,
  retomarDaEspera,
} from '../compartilhado/multiplayer.js';
import { LINHA_CENTRAL, PORTÕES } from '../compartilhado/jogo.js';

const doisJogadores = () => criarCorridaMulti([
  { id: 'a', desenho: 'carro', cor: 'vermelho' },
  { id: 'b', desenho: 'onibus', cor: 'azul' },
], { semente: 7 });

test('largada enfileira os carrinhos sem encostar um no outro', () => {
  const estado = criarCorridaMulti([
    { id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' },
  ]);
  for (let i = 0; i < estado.jogadores.length; i++) {
    for (let j = i + 1; j < estado.jogadores.length; j++) {
      const a = estado.jogadores[i].carrinho;
      const b = estado.jogadores[j].carrinho;
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 54, 'nasceram encostados');
    }
  }
});

test('cor repetida troca sozinha pela primeira livre', () => {
  assert.equal(corLivre('vermelho', []), 'vermelho');
  assert.equal(corLivre('vermelho', ['vermelho']), 'azul');
  assert.equal(corLivre('cor-inventada', []), 'vermelho');
  assert.equal(nomeDoCarrinho('onibus', 'azul'), 'Ônibus Azul');
});

test('dois carrinhos correm a mesma corrida e o placar anda', () => {
  const estado = doisJogadores();
  // Pilota os dois mirando o portão seguinte, como uma criança faria.
  for (let quadro = 0; quadro < 60 * 90 && !estado.terminou; quadro++) {
    const entradas = {};
    for (const jogador of estado.jogadores) {
      const alvo = PORTÕES[jogador.proximoPortao];
      const desejado = Math.atan2(alvo.y - jogador.carrinho.y, alvo.x - jogador.carrinho.x);
      let diferenca = desejado - jogador.carrinho.angulo;
      while (diferenca > Math.PI) diferenca -= Math.PI * 2;
      while (diferenca < -Math.PI) diferenca += Math.PI * 2;
      entradas[jogador.id] = {
        esquerda: diferenca < -0.08,
        direita: diferenca > 0.08,
        devagar: Math.abs(diferenca) > 0.9,
      };
    }
    passoMulti(estado, entradas, 1 / 60);
  }
  assert.equal(estado.terminou, true);
  assert.equal(estado.motivoFim, 'voltas');
  const resultado = resultadoDaCorrida(estado);
  assert.equal(resultado.jogadores.length, 2);
  assert.ok(resultado.vencedores.length >= 1);
  assert.ok(resultado.jogadores[0].completou);
});

test('encostar empurra de leve, sem travar nem sair da pista', () => {
  const estado = doisJogadores();
  const [a, b] = estado.jogadores;
  a.carrinho.x = b.carrinho.x;
  a.carrinho.y = b.carrinho.y;
  passoMulti(estado, {}, 1 / 60);
  const distancia = Math.hypot(a.carrinho.x - b.carrinho.x, a.carrinho.y - b.carrinho.y);
  assert.ok(distancia >= 50, `continuaram sobrepostos: ${distancia}`);
  for (const jogador of estado.jogadores) {
    assert.ok(Number.isFinite(jogador.carrinho.x) && Number.isFinite(jogador.carrinho.y));
  }
});

test('quem ficou para trás ganha ajudinha discreta, com teto', () => {
  const estado = doisJogadores();
  const [frente, tras] = estado.jogadores;
  frente.voltasCompletas = 1;
  frente.portoesPassados = 4;
  passoMulti(estado, {}, 1 / 60);
  assert.equal(frente.ajudinha, 1);
  assert.ok(tras.ajudinha > 1, 'sem ajudinha para quem está atrás');
  assert.ok(tras.ajudinha <= AJUDINHA_MAXIMA);
  assert.ok(progressoDoJogador(frente) > progressoDoJogador(tras));
});

test('cliente não manda posição nem velocidade: campo inventado é ignorado', () => {
  const estado = doisJogadores();
  const antes = { ...estado.jogadores[0].carrinho };
  passoMulti(estado, {
    a: { x: 0, y: 0, velocidade: 9999, esquerda: 'sim', direita: 1 },
  }, 1 / 60);
  const depois = estado.jogadores[0].carrinho;
  assert.ok(Math.abs(depois.x - antes.x) < 10);
  assert.ok(Math.abs(depois.y - antes.y) < 10);
  assert.ok(depois.velocidade < 300);
});

test('estrela coletada conta para quem passou por cima', () => {
  const estado = doisJogadores();
  const jogador = estado.jogadores[0];
  estado.estrelas.push({ x: jogador.carrinho.x, y: jogador.carrinho.y, idade: 0 });
  estado.proximaEstrelaEm = 99;
  passoMulti(estado, {}, 1 / 60);
  assert.equal(jogador.estrelasColetadas, 1);
  assert.equal(estado.jogadores[1].estrelasColetadas, 0);
});

test('tempo acaba a corrida e o resultado celebra todo mundo', () => {
  const estado = doisJogadores();
  estado.tempo = 119.99;
  estado.jogadores[0].portoesPassados = 3;
  estado.jogadores[1].portoesPassados = 3;
  estado.jogadores[1].estrelasColetadas = 2;
  passoMulti(estado, {}, 1 / 30);
  assert.equal(estado.terminou, true);
  assert.equal(estado.motivoFim, 'tempo');
  const resultado = resultadoDaCorrida(estado);
  assert.deepEqual(resultado.vencedores, ['b']); // estrelas desempatam
  assert.equal(resultado.jogadores.length, 2);
});

test('foto da corrida traz posição, volta e estrelas de todos', () => {
  const estado = doisJogadores();
  passoMulti(estado, { a: { direita: true } }, 1 / 30);
  const foto = fotoDaCorrida(estado);
  assert.equal(foto.jogadores.length, 2);
  for (const jogador of foto.jogadores) {
    assert.ok(Number.isFinite(jogador.x) && Number.isFinite(jogador.y));
    assert.equal(jogador.volta, 1);
    assert.equal(jogador.estrelasColetadas, 0);
  }
  assert.ok(foto.tempoRestante < 120 && foto.tempoRestante > 119);
  assert.equal(foto.resultado, null);
  // A linha central continua sendo a referência da pista.
  assert.ok(LINHA_CENTRAL.length > 100);
});

test('conexão caiu: carrinho espera parado no acostamento e os outros correm', () => {
  const estado = doisJogadores();
  const [ana, beto] = estado.jogadores;
  // Ana já tinha progresso: nada disso se perde esperando.
  ana.estrelasColetadas = 2;
  ana.portoesPassados = 1;
  assert.equal(estacionarNoAcostamento(estado, ana.id), true);
  const fotoEsperando = fotoDaCorrida(estado).jogadores.find((j) => j.id === ana.id);
  assert.equal(fotoEsperando.esperandoReconexao, true);

  const betoAntes = { ...beto.carrinho };
  for (let i = 0; i < 120; i++) passoMulti(estado, {}, 1 / 60);
  // Parou no acostamento: na grama da borda, velocidade zero.
  assert.equal(ana.carrinho.velocidade, 0);
  assert.equal(ana.carrinho.naGrama, true);
  assert.equal(carrinhoNaPista(ana), false);
  const parado = { ...ana.carrinho };
  for (let i = 0; i < 60; i++) passoMulti(estado, { a: { direita: true } }, 1 / 60);
  assert.equal(ana.carrinho.x, parado.x);
  assert.equal(ana.carrinho.y, parado.y);
  // Beto continuou correndo normalmente.
  assert.ok(Math.hypot(beto.carrinho.x - betoAntes.x, beto.carrinho.y - betoAntes.y) > 50);
  assert.equal(ana.estrelasColetadas, 2);
  assert.equal(ana.portoesPassados, 1);
});

test('esperando no acostamento não coleta estrela, não passa portão e não empurra', () => {
  const estado = doisJogadores();
  const [ana, beto] = estado.jogadores;
  estacionarNoAcostamento(estado, ana.id);
  for (let i = 0; i < 120; i++) passoMulti(estado, {}, 1 / 60);
  // Estrela em cima do carrinho parado não é coletada.
  estado.estrelas.push({ x: ana.carrinho.x, y: ana.carrinho.y, idade: 0 });
  estado.proximaEstrelaEm = 99;
  // Beto encostado no carrinho parado não é empurrado por ele.
  beto.carrinho.x = ana.carrinho.x;
  beto.carrinho.y = ana.carrinho.y;
  const anaAntes = { ...ana.carrinho };
  passoMulti(estado, {}, 1 / 60);
  assert.equal(ana.estrelasColetadas, 0);
  assert.equal(ana.carrinho.x, anaAntes.x);
  assert.equal(ana.carrinho.y, anaAntes.y);
  assert.equal(ana.portoesPassados, 0);
});

test('voltar retoma do acostamento com o mesmo progresso', () => {
  const estado = doisJogadores();
  const [ana] = estado.jogadores;
  ana.estrelasColetadas = 3;
  estacionarNoAcostamento(estado, ana.id);
  for (let i = 0; i < 120; i++) passoMulti(estado, {}, 1 / 60);
  assert.equal(retomarDaEspera(estado, ana.id), true);
  assert.equal(ana.esperandoReconexao, false);
  const antes = { ...ana.carrinho };
  for (let i = 0; i < 60; i++) passoMulti(estado, {}, 1 / 60);
  assert.ok(Math.hypot(ana.carrinho.x - antes.x, ana.carrinho.y - antes.y) > 20);
  assert.equal(ana.estrelasColetadas, 3);
});

test('quem não volta sai da corrida e o outro continua sozinho', () => {
  const estado = doisJogadores();
  assert.equal(removerJogadorDaCorrida(estado, 'a'), true);
  assert.equal(removerJogadorDaCorrida(estado, 'a'), false);
  assert.equal(estado.jogadores.length, 1);
  for (let i = 0; i < 60; i++) passoMulti(estado, {}, 1 / 60);
  assert.equal(estado.terminou, false);
  assert.ok(estado.jogadores[0].carrinho.velocidade > 0);
});
