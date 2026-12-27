import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALFABETO_CODIGO, codigoValido, criarGerenciadorDeSalas, gerarCodigo,
  normalizarCodigo,
} from '../compartilhado/salas.js';

function gerenciadorDeTeste(opcoes = {}) {
  let relogio = 1_000_000;
  let semente = 42;
  const aleatorio = () => {
    semente = (semente * 1664525 + 1013904223) >>> 0;
    return semente / 4294967296;
  };
  return {
    gerenciador: criarGerenciadorDeSalas({ aleatorio, agora: () => relogio, ...opcoes }),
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

function corridaAndando(gerenciador) {
  const { sala, jogador: anfitriao } = gerenciador.criarSala({ cor: 'vermelho' });
  const { jogador: convidado } = gerenciador.entrarNaSala(sala.codigo, { cor: 'azul' });
  gerenciador.comecarCorrida(sala, anfitriao.id);
  for (let i = 0; i < 3; i++) gerenciador.avancar(sala, 1);
  assert.equal(sala.fase, 'correndo');
  return { sala, anfitriao, convidado };
}

test('token de reconexão é secreto: só o dono recebe o próprio', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, jogador: anfitriao } = gerenciador.criarSala({});
  const { jogador: convidado } = gerenciador.entrarNaSala(sala.codigo, {});
  const fotoAna = gerenciador.fotoDaSala(sala, anfitriao.id);
  const fotoBeto = gerenciador.fotoDaSala(sala, convidado.id);
  assert.match(fotoAna.meuToken, /^[a-f0-9]{48}$/);
  assert.match(fotoBeto.meuToken, /^[a-f0-9]{48}$/);
  assert.notEqual(fotoAna.meuToken, fotoBeto.meuToken);
  assert.equal(JSON.stringify(fotoAna.jogadores).includes(fotoBeto.meuToken), false);
  assert.equal(JSON.stringify(fotoBeto.jogadores).includes(fotoAna.meuToken), false);
});

test('queda no meio da corrida guarda a vaga e voltar retoma o mesmo carrinho', () => {
  const { gerenciador, avancarRelogio } = gerenciadorDeTeste();
  const { sala, anfitriao, convidado } = corridaAndando(gerenciador);
  const naCorrida = sala.corrida.jogadores.find((j) => j.id === convidado.id);
  naCorrida.estrelasColetadas = 2;
  naCorrida.portoesPassados = 1;

  gerenciador.desconectarJogador(sala, convidado.id);
  assert.equal(sala.jogadores.length, 2); // vaga guardada, ninguém removido
  const foto = gerenciador.fotoDaSala(sala, anfitriao.id);
  const esperando = foto.jogadores.find((j) => j.id === convidado.id);
  assert.equal(esperando.conectado, false);
  assert.equal(esperando.esperandoReconexao, true);
  assert.equal(esperando.segundosParaVoltar, 20);
  // Entrar como jogador novo no meio da corrida continua recusado.
  assert.match(gerenciador.entrarNaSala(sala.codigo, {}).erro, /já começou/);
  // Token errado não retoma a vaga de ninguém.
  assert.match(
    gerenciador.reconectarNaSala(sala.codigo, 'b'.repeat(48)).erro,
    /Não consegui voltar/,
  );

  // A corrida dos outros anda enquanto o carrinho espera no acostamento.
  for (let i = 0; i < 90; i++) gerenciador.avancar(sala, 1 / 30);
  assert.equal(naCorrida.carrinho.velocidade, 0);
  assert.equal(naCorrida.carrinho.naGrama, true);

  avancarRelogio(10_000); // voltou dentro do prazo
  const volta = gerenciador.reconectarNaSala(sala.codigo, convidado.tokenReconexao);
  assert.ok(!volta.erro);
  assert.equal(volta.jogador.id, convidado.id);
  assert.equal(volta.jogador.cor, convidado.cor);
  assert.equal(naCorrida.estrelasColetadas, 2);
  assert.equal(naCorrida.portoesPassados, 1);
  assert.equal(naCorrida.esperandoReconexao, false);
  // E o carrinho volta a andar.
  const antes = { ...naCorrida.carrinho };
  for (let i = 0; i < 30; i++) gerenciador.avancar(sala, 1 / 30);
  assert.ok(Math.hypot(naCorrida.carrinho.x - antes.x, naCorrida.carrinho.y - antes.y) > 5);
});

test('não voltar em 20 segundos sai da sala e da corrida; o outro continua', () => {
  const { gerenciador, avancarRelogio } = gerenciadorDeTeste();
  const { sala, anfitriao, convidado } = corridaAndando(gerenciador);
  gerenciador.desconectarJogador(sala, convidado.id);
  avancarRelogio(19_000);
  assert.equal(gerenciador.processarPrazos().desconectadosExpirados.length, 0);
  avancarRelogio(1_001);
  const eventos = gerenciador.processarPrazos().desconectadosExpirados;
  assert.equal(eventos.length, 1);
  assert.equal(eventos[0].jogador.id, convidado.id);
  assert.equal(sala.jogadores.length, 1);
  assert.equal(sala.corrida.jogadores.length, 1);
  assert.equal(sala.anfitriaoId, anfitriao.id);
  // Token velho não ressuscita a vaga.
  assert.match(
    gerenciador.reconectarNaSala(sala.codigo, convidado.tokenReconexao).erro,
    /Não consegui voltar/,
  );
  // A corrida continua para quem ficou.
  for (let i = 0; i < 30; i++) gerenciador.avancar(sala, 1 / 30);
  assert.equal(sala.fase, 'correndo');
  assert.ok(sala.corrida.jogadores[0].carrinho.velocidade > 0);
});

test('anfitrião que cai e não volta passa a sala para quem ficou', () => {
  const { gerenciador, avancarRelogio } = gerenciadorDeTeste();
  const { sala, anfitriao, convidado } = corridaAndando(gerenciador);
  gerenciador.desconectarJogador(sala, anfitriao.id);
  // Enquanto espera, continua sendo o anfitrião guardado.
  assert.equal(sala.anfitriaoId, anfitriao.id);
  avancarRelogio(20_001);
  gerenciador.processarPrazos();
  assert.equal(sala.anfitriaoId, convidado.id);
});

test('queda na sala de espera guarda a vaga; começar pede 2 conectados', () => {
  const { gerenciador, avancarRelogio } = gerenciadorDeTeste();
  const { sala, jogador: anfitriao } = gerenciador.criarSala({});
  const { jogador: convidado } = gerenciador.entrarNaSala(sala.codigo, {});
  gerenciador.desconectarJogador(sala, convidado.id);
  assert.match(gerenciador.comecarCorrida(sala, anfitriao.id).erro, /esperando um carrinho voltar/i);
  const volta = gerenciador.reconectarNaSala(sala.codigo, convidado.tokenReconexao);
  assert.ok(!volta.erro);
  assert.ok(!gerenciador.comecarCorrida(sala, anfitriao.id).erro);
  assert.equal(sala.fase, 'contagem');
  avancarRelogio(1000);
});

test('todos caindo não fecha a sala na hora; o prazo fecha depois', () => {
  const { gerenciador, avancarRelogio } = gerenciadorDeTeste();
  const { sala, jogador: anfitriao } = gerenciador.criarSala({});
  const { jogador: convidado } = gerenciador.entrarNaSala(sala.codigo, {});
  gerenciador.desconectarJogador(sala, anfitriao.id);
  gerenciador.desconectarJogador(sala, convidado.id);
  assert.equal(gerenciador.quantidadeDeSalas(), 1);
  // Um volta dentro do prazo e a sala segue viva.
  avancarRelogio(15_000);
  assert.ok(!gerenciador.reconectarNaSala(sala.codigo, anfitriao.tokenReconexao).erro);
  avancarRelogio(6_000);
  gerenciador.processarPrazos();
  assert.equal(sala.jogadores.length, 1);
  assert.equal(gerenciador.quantidadeDeSalas(), 1);
  // Se o último também cair e não voltar, a sala some.
  gerenciador.desconectarJogador(sala, anfitriao.id);
  avancarRelogio(20_001);
  const eventos = gerenciador.processarPrazos().desconectadosExpirados;
  assert.equal(eventos.at(-1).fechou, true);
  assert.equal(gerenciador.quantidadeDeSalas(), 0);
});

test('sair de propósito no meio da corrida sai da corrida na hora', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, convidado } = corridaAndando(gerenciador);
  gerenciador.sairDaSala(sala, convidado.id);
  assert.equal(sala.jogadores.length, 1);
  assert.equal(sala.corrida.jogadores.length, 1);
});

test('reconectar com a conexão antiga ainda aberta assume a mesma vaga', () => {
  const { gerenciador } = gerenciadorDeTeste();
  const { sala, convidado } = corridaAndando(gerenciador);
  const volta = gerenciador.reconectarNaSala(sala.codigo, convidado.tokenReconexao);
  assert.ok(!volta.erro);
  assert.equal(volta.substituindo, true);
  assert.equal(volta.jogador.id, convidado.id);
  assert.equal(sala.jogadores.length, 2);
});

test('teto de salas e registro de tentativas que expira', () => {
  const { gerenciador, avancarRelogio } = gerenciadorDeTeste({ limiteSalas: 2 });
  gerenciador.criarSala({});
  const { sala } = gerenciador.criarSala({});
  assert.match(gerenciador.criarSala({}).erro, /Muitas salas/);
  for (let i = 0; i < 7; i++) gerenciador.entrarNaSala('ZZZZZZ', {}, 'origem-x');
  avancarRelogio(11 * 60 * 1000);
  gerenciador.processarPrazos();
  // Erros velhos foram esquecidos: um erro novo não trava a entrada.
  assert.match(gerenciador.entrarNaSala('ZZZZZZ', {}, 'origem-x').erro, /Não achei/);
  assert.ok(!gerenciador.entrarNaSala(sala.codigo, {}, 'origem-x').erro);
});
