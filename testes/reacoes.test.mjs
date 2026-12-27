import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DURACAO_REACAO_MS, INTERVALO_MINIMO_REACAO_MS, MAX_REACOES_VISIVEIS,
  REACOES, podeReagir, reacaoValida, reacoesVisiveis,
} from '../compartilhado/reacoes.js';
import { criarGerenciadorDeSalas } from '../compartilhado/salas.js';

test('a lista de reações é fechada: coração, palmas, bandeirinha e Boa!', () => {
  assert.deepEqual(REACOES.map((r) => r.id), ['coracao', 'palmas', 'bandeirinha', 'boa']);
  assert.equal(reacaoValida('coracao').emoji, '❤️');
  assert.equal(reacaoValida('boa').rotulo, 'Boa!');
  // Texto livre, id inventado e campo vazio não são reação.
  for (const tentativa of ['oi pessoal', 'texto livre', '', null, undefined, 42, {}]) {
    assert.equal(reacaoValida(tentativa), null);
  }
});

test('limite de frequência: uma reação a cada dois segundos', () => {
  assert.equal(podeReagir(0, 1000), true);
  assert.equal(podeReagir(1000, 1000 + INTERVALO_MINIMO_REACAO_MS - 1), false);
  assert.equal(podeReagir(1000, 1000 + INTERVALO_MINIMO_REACAO_MS), true);
});

test('reação velha sai da tela e o teto visível segura a bagunça', () => {
  const agora = 100000;
  const lista = Array.from({ length: 20 }, (_, i) => ({
    id: i + 1,
    enviadaEm: agora - 1000 + i,
  }));
  lista.push({ id: 99, enviadaEm: agora - DURACAO_REACAO_MS - 1 });
  const visiveis = reacoesVisiveis(lista, agora);
  assert.equal(visiveis.length, MAX_REACOES_VISIVEIS);
  assert.ok(!visiveis.some((r) => r.id === 99));
  assert.equal(visiveis.at(-1).id, 20); // ficam as mais novas
  assert.deepEqual(reacoesVisiveis(null, agora), []);
});

function salaComDois(relogio) {
  const gerenciador = criarGerenciadorDeSalas({ agora: () => relogio.agora });
  const { sala, jogador: ana } = gerenciador.criarSala({ desenho: 'carro', cor: 'vermelho' });
  const { jogador: beto } = gerenciador.entrarNaSala(
    sala.codigo, { desenho: 'onibus', cor: 'azul' }, 'origem-beto',
  );
  return { gerenciador, sala, ana, beto };
}

test('reação pronta entra na foto da sala com o carrinho de quem mandou', () => {
  const relogio = { agora: 5000 };
  const { gerenciador, sala, ana } = salaComDois(relogio);
  const resultado = gerenciador.registrarReacao(sala, ana.id, 'coracao');
  assert.equal(resultado.erro, undefined);
  assert.equal(resultado.reacao.emoji, '❤️');
  assert.equal(resultado.reacao.nome, 'Carrinho Vermelho');
  const foto = gerenciador.fotoDaSala(sala, ana.id);
  assert.equal(foto.reacoes.length, 1);
  assert.equal(foto.reacoes[0].reacao, 'coracao');
  // Passado o tempo de tela, a foto já não mostra a reação.
  relogio.agora += DURACAO_REACAO_MS + 1;
  assert.equal(gerenciador.fotoDaSala(sala, ana.id).reacoes.length, 0);
});

test('spam de reação é recusado; outro jogador pode reagir', () => {
  const relogio = { agora: 5000 };
  const { gerenciador, sala, ana, beto } = salaComDois(relogio);
  assert.ok(gerenciador.registrarReacao(sala, ana.id, 'palmas').reacao);
  relogio.agora += 500;
  const recusada = gerenciador.registrarReacao(sala, ana.id, 'palmas');
  assert.match(recusada.erro, /Devagarinho/);
  assert.ok(gerenciador.registrarReacao(sala, beto.id, 'boa').reacao);
  relogio.agora += INTERVALO_MINIMO_REACAO_MS;
  assert.ok(gerenciador.registrarReacao(sala, ana.id, 'bandeirinha').reacao);
  assert.equal(gerenciador.fotoDaSala(sala, ana.id).reacoes.length, 3);
});

test('texto livre e jogador de fora não viram reação', () => {
  const relogio = { agora: 5000 };
  const { gerenciador, sala, ana } = salaComDois(relogio);
  assert.match(gerenciador.registrarReacao(sala, ana.id, 'me chama no privado').erro, /não conhecida/);
  assert.match(gerenciador.registrarReacao(sala, 'j999', 'coracao').erro, /não está na sala/);
  assert.equal(gerenciador.fotoDaSala(sala, ana.id).reacoes.length, 0);
});

test('quem sai da sala leva as reações junto; corrida nova começa limpa', () => {
  const relogio = { agora: 5000 };
  const { gerenciador, sala, ana, beto } = salaComDois(relogio);
  gerenciador.registrarReacao(sala, beto.id, 'coracao');
  gerenciador.sairDaSala(sala, beto.id);
  assert.equal(gerenciador.fotoDaSala(sala, ana.id).reacoes.length, 0);

  const { jogador: caio } = gerenciador.entrarNaSala(
    sala.codigo, { desenho: 'trator', cor: 'verde' }, 'origem-caio',
  );
  gerenciador.registrarReacao(sala, caio.id, 'palmas');
  assert.equal(gerenciador.fotoDaSala(sala, ana.id).reacoes.length, 1);
  gerenciador.comecarCorrida(sala, ana.id);
  assert.equal(gerenciador.fotoDaSala(sala, ana.id).reacoes.length, 0);
});
