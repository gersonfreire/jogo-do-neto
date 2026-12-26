import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALFABETO_CODIGO, codigoValido, criarGerenciadorDeSalas, gerarCodigo,
  normalizarCodigo,
} from '../compartilhado/salas.js';

function gerenciadorDeTeste() {
  let relogio = 1_000_000;
  let semente = 42;
  const aleatorio = () => {
    semente = (semente * 1664525 + 1013904223) >>> 0;
    return semente / 4294967296;
  };
  return {
    gerenciador: criarGerenciadorDeSalas({ aleatorio, agora: () => relogio }),
    avancarRelogio: (ms) => { relogio += ms; },
  };
}

test('código tem 6 caracteres sem letras confusas', () => {
  for (let i = 0; i < 200; i++) {
    const codigo = gerarCodigo(Math.random);
    assert.equal(codigo.length, 6);
    for (const letra of codigo) assert.ok(ALFABETO_CODIGO.includes(letra));
    assert.ok(!/[O0I1L]/.test(codigo));
    assert.ok(codigoValido(codigo));
  }
  assert.equal(normalizarCodigo(' ab-c23 '), 'ABC23');
  assert.equal(codigoValido('ABC23'), false);
  assert.equal(codigoValido('ABC230'), false); // zero não entra
});

test('criar e entrar na sala, com cor repetida trocada sozinha', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, jogador: anfitriao } = gerenciador.criarSala({ desenho: 'carro', cor: 'vermelho' });
  assert.equal(sala.fase, 'espera');
  assert.equal(sala.anfitriaoId, anfitriao.id);

  const entrada = gerenciador.entrarNaSala(sala.codigo.toLowerCase(), { desenho: 'carro', cor: 'vermelho' });
  assert.ok(!entrada.erro);
  assert.equal(entrada.jogador.cor, 'azul'); // mesma cor não pode
  assert.equal(sala.jogadores.length, 2);

  const foto = gerenciador.fotoDaSala(sala, entrada.jogador.id);
  assert.equal(foto.codigo, sala.codigo);
  assert.equal(foto.souAnfitriao, false);
  assert.equal(foto.jogadores.length, 2);
});

test('código errado, sala cheia e corrida começada têm erro amigável', () => {
  const { gerenciador } = gerenciadorDeTeste();
  assert.match(gerenciador.entrarNaSala('ZZZZZZ', {}).erro, /Não achei/);
  const { sala, jogador: anfitriao } = gerenciador.criarSala({});
  gerenciador.entrarNaSala(sala.codigo, {});
  gerenciador.entrarNaSala(sala.codigo, {});
  gerenciador.entrarNaSala(sala.codigo, {});
  assert.match(gerenciador.entrarNaSala(sala.codigo, {}).erro, /cheia/);
  gerenciador.comecarCorrida(sala, anfitriao.id);
  assert.match(gerenciador.entrarNaSala(sala.codigo, {}).erro, /já começou/);
});

test('só o anfitrião começa, e só com pelo menos 2 carrinhos', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, jogador: anfitriao } = gerenciador.criarSala({});
  assert.match(gerenciador.comecarCorrida(sala, anfitriao.id).erro, /pelo menos 2/);
  const { jogador: convidado } = gerenciador.entrarNaSala(sala.codigo, {});
  assert.match(gerenciador.comecarCorrida(sala, convidado.id).erro, /criou a sala/);
  assert.ok(!gerenciador.comecarCorrida(sala, anfitriao.id).erro);
  assert.equal(sala.fase, 'contagem');
});

test('contagem de três luzes e depois a corrida anda no servidor', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, jogador: anfitriao } = gerenciador.criarSala({});
  gerenciador.entrarNaSala(sala.codigo, {});
  gerenciador.comecarCorrida(sala, anfitriao.id);
  gerenciador.avancar(sala, 1);
  assert.equal(sala.fase, 'contagem');
  assert.equal(gerenciador.fotoDaSala(sala, anfitriao.id).contagem, 2);
  gerenciador.avancar(sala, 1);
  gerenciador.avancar(sala, 1);
  assert.equal(sala.fase, 'correndo');
  const xAntes = sala.corrida.jogadores[0].carrinho.x;
  for (let i = 0; i < 30; i++) gerenciador.avancar(sala, 1 / 30);
  assert.notEqual(sala.corrida.jogadores[0].carrinho.x, xAntes);
});

test('entrada só aceita os três comandos booleanos', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, jogador } = gerenciador.criarSala({});
  gerenciador.registrarEntrada(sala, jogador.id, {
    esquerda: true, direita: 'sim', devagar: 1, x: 0, velocidade: 999,
  });
  assert.deepEqual(jogador.entrada, { esquerda: true, direita: false, devagar: false });
});

test('correr de novo volta todos à espera com o mesmo código', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, jogador: anfitriao } = gerenciador.criarSala({});
  const { jogador: convidado } = gerenciador.entrarNaSala(sala.codigo, {});
  gerenciador.comecarCorrida(sala, anfitriao.id);
  for (let i = 0; i < 3; i++) gerenciador.avancar(sala, 1);
  sala.corrida.tempo = 119.99;
  gerenciador.avancar(sala, 1 / 30);
  assert.equal(sala.fase, 'fim');
  assert.match(gerenciador.voltarParaEspera(sala, convidado.id).erro, /criou a sala/);
  assert.ok(!gerenciador.voltarParaEspera(sala, anfitriao.id).erro);
  assert.equal(sala.fase, 'espera');
  assert.equal(sala.jogadores.length, 2);
  assert.equal(gerenciador.salaPorCodigo(sala.codigo), sala);
});

test('anfitrião saindo passa a sala para o próximo; sala vazia some', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, jogador: anfitriao } = gerenciador.criarSala({});
  const { jogador: convidado } = gerenciador.entrarNaSala(sala.codigo, {});
  gerenciador.sairDaSala(sala, anfitriao.id);
  assert.equal(sala.anfitriaoId, convidado.id);
  const resultado = gerenciador.sairDaSala(sala, convidado.id);
  assert.equal(resultado.fechou, true);
  assert.equal(gerenciador.quantidadeDeSalas(), 0);
});

test('fechar a sala é só do anfitrião', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, jogador: anfitriao } = gerenciador.criarSala({});
  const { jogador: convidado } = gerenciador.entrarNaSala(sala.codigo, {});
  assert.match(gerenciador.fecharSala(sala, convidado.id).erro, /criou a sala/);
  assert.ok(gerenciador.fecharSala(sala, anfitriao.id).fechou);
  assert.equal(gerenciador.quantidadeDeSalas(), 0);
});

test('sala sem uso expira depois de 30 minutos', () => {
  const { gerenciador, avancarRelogio } = gerenciadorDeTeste();
  const { sala } = gerenciador.criarSala({});
  avancarRelogio(29 * 60 * 1000);
  assert.equal(gerenciador.expirarSalas().length, 0);
  avancarRelogio(2 * 60 * 1000);
  const expiradas = gerenciador.expirarSalas();
  assert.equal(expiradas.length, 1);
  assert.equal(expiradas[0].codigo, sala.codigo);
  assert.equal(gerenciador.quantidadeDeSalas(), 0);
});

test('tentativas erradas seguidas travam a entrada por um minuto', () => {
  const { gerenciador, avancarRelogio } = gerenciadorDeTeste();
  const { sala } = gerenciador.criarSala({});
  for (let i = 0; i < 8; i++) {
    assert.match(gerenciador.entrarNaSala('ZZZZZZ', {}, 'origem-teste').erro, /Não achei/);
  }
  assert.match(gerenciador.entrarNaSala(sala.codigo, {}, 'origem-teste').erro, /Muitas tentativas/);
  // Outra origem não é afetada.
  assert.ok(!gerenciador.entrarNaSala(sala.codigo, {}, 'outra-origem').erro);
  avancarRelogio(61 * 1000);
  assert.ok(!gerenciador.entrarNaSala(sala.codigo, {}, 'origem-teste').erro);
});
