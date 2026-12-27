import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarServidor } from '../servidor/servidor.mjs';

let servidor;
let base;
let baseWs;

before(async () => {
  servidor = criarServidor({ contagemLargadaSegundos: 0.3 });
  await new Promise((resolve) => servidor.listen(0, resolve));
  const porta = servidor.address().port;
  base = `http://localhost:${porta}`;
  baseWs = `ws://localhost:${porta}/ws`;
});

after(async () => {
  await new Promise((resolve) => servidor.close(resolve));
});

function conectar(url = baseWs) {
  const socket = new WebSocket(url);
  const mensagens = [];
  const esperas = [];
  socket.addEventListener('message', (evento) => {
    const mensagem = JSON.parse(evento.data);
    mensagens.push(mensagem);
    for (let i = esperas.length - 1; i >= 0; i--) {
      if (esperas[i].condicao(mensagem)) {
        esperas[i].resolve(mensagem);
        esperas.splice(i, 1);
      }
    }
  });
  const aberto = new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  return {
    socket,
    mensagens,
    aberto,
    enviar(objeto) {
      socket.send(typeof objeto === 'string' ? objeto : JSON.stringify(objeto));
    },
    marca() {
      return mensagens.length;
    },
    esperar(condicao, descricao = 'mensagem', desde = 0) {
      const jaChegou = mensagens.slice(desde).find(condicao);
      if (jaChegou) return Promise.resolve(jaChegou);
      return new Promise((resolve, reject) => {
        const espera = { condicao, resolve };
        esperas.push(espera);
        setTimeout(() => reject(new Error(`não chegou: ${descricao}`)), 8000);
      });
    },
    fechar() {
      socket.close();
    },
  };
}

test('página inicial tem criar sala, entrar com código e jogar sozinho', async () => {
  const resposta = await fetch(`${base}/`);
  const texto = await resposta.text();
  assert.match(texto, /Criar sala/);
  assert.match(texto, /Entrar com código/);
  assert.match(texto, /Jogar sozinho/);
  assert.match(texto, /qr-sala/);
  assert.match(texto, /Como jogar/);
  assert.match(texto, /data-reacao="coracao"/);
  assert.match(texto, /botao-som/);
  assert.match(texto, /botao-movimento/);
  assert.match(texto, /aviso-conexao/);
  for (const caminho of [
    '/compartilhado/multiplayer.js', '/compartilhado/salas.js', '/compartilhado/qrcode.js',
    '/compartilhado/reacoes.js', '/compartilhado/acabamento.js',
    '/compartilhado/reconexao.js',
  ]) {
    const arquivo = await fetch(`${base}${caminho}`);
    assert.equal(arquivo.status, 200, caminho);
  }
  const saude = await (await fetch(`${base}/saude`)).json();
  assert.equal(saude.status, 'ok');
  assert.equal(typeof saude.salas, 'number');
});

test('duas janelas correm a mesma corrida vendo o mesmo placar', async () => {
  const ana = conectar();
  const beto = conectar();
  await Promise.all([ana.aberto, beto.aberto]);
  try {
    ana.enviar({ tipo: 'criar', desenho: 'carro', cor: 'vermelho' });
    const esperaAna = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'espera', 'sala criada',
    );
    assert.match(esperaAna.codigo, /^[A-Z2-9]{6}$/);
    assert.equal(esperaAna.souAnfitriao, true);
    assert.equal(esperaAna.jogadores.length, 1);

    // Código errado: erro amigável, sem derrubar a conexão.
    beto.enviar({ tipo: 'entrar', codigo: 'ZZZZZZ', desenho: 'onibus', cor: 'azul' });
    const erro = await beto.esperar((m) => m.tipo === 'erro', 'erro de código');
    assert.match(erro.mensagem, /Não achei/);

    // Mensagem malformada também não derruba nada.
    beto.enviar('isto não é json');
    beto.enviar({ tipo: 'inventado', x: 0, y: 0 });

    beto.enviar({ tipo: 'entrar', codigo: esperaAna.codigo, desenho: 'onibus', cor: 'vermelho' });
    const esperaBeto = await beto.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'espera' && m.jogadores.length === 2,
      'beto na sala',
    );
    assert.equal(esperaBeto.souAnfitriao, false);
    // Cor repetida foi trocada pelo servidor.
    const cores = esperaBeto.jogadores.map((j) => j.cor);
    assert.equal(new Set(cores).size, 2);

    // Quem não criou a sala não começa a corrida.
    beto.enviar({ tipo: 'comecar' });
    const erroComecar = await beto.esperar(
      (m) => m.tipo === 'erro' && /criou a sala/.test(m.mensagem), 'só anfitrião começa',
    );
    assert.ok(erroComecar);

    ana.enviar({ tipo: 'comecar' });
    const contagem = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'contagem', 'contagem da largada',
    );
    assert.ok(contagem.contagem >= 1 && contagem.contagem <= 3);
    assert.equal(contagem.corrida.jogadores.length, 2);

    const correndoAna = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'correndo', 'corrida andando (ana)',
    );
    const correndoBeto = await beto.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'correndo', 'corrida andando (beto)',
    );
    assert.ok(correndoAna.corrida && correndoBeto.corrida);

    // Comandos de virar; posição inventada vai junto e é ignorada.
    ana.enviar({ tipo: 'entrada', direita: true, x: 0, y: 0, velocidade: 9999 });
    beto.enviar({ tipo: 'entrada', esquerda: true });

    // Espera a corrida andar um pouco e confere que as duas telas veem
    // os carrinhos nas mesmas posições e o mesmo placar.
    const fotoAna = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'correndo' && m.corrida.tempo >= 0.5,
      'foto depois de meio segundo',
    );
    const fotoBeto = await beto.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'correndo' && m.corrida.tempo === fotoAna.corrida.tempo,
      'mesma foto na outra tela',
    );
    assert.deepEqual(fotoBeto.corrida.jogadores, fotoAna.corrida.jogadores);
    for (const jogador of fotoAna.corrida.jogadores) {
      assert.ok(jogador.x > 0 && jogador.x < 960, 'posição dentro da pista');
      assert.ok(jogador.velocidade < 300, 'velocidade inventada não valeu');
      assert.equal(jogador.volta, 1);
    }

    // Reação pronta: os dois veem, e o campo de texto inventado não vai junto.
    ana.enviar({ tipo: 'reacao', reacao: 'coracao', texto: 'oi pessoal' });
    const comCoracao = await beto.esperar(
      (m) => m.tipo === 'estado' && m.reacoes?.length === 1, 'reação na outra tela',
    );
    assert.equal(comCoracao.reacoes[0].emoji, '❤️');
    assert.equal(comCoracao.reacoes[0].nome, 'Carrinho Vermelho');
    assert.equal('texto' in comCoracao.reacoes[0], false);

    // Spam da mesma pessoa e texto livre são recusados; a reação do
    // outro jogador entra — corrida completa sem texto digitado.
    ana.enviar({ tipo: 'reacao', reacao: 'palmas' });
    beto.enviar({ tipo: 'reacao', reacao: 'me chama no privado' });
    beto.enviar({ tipo: 'reacao', reacao: 'boa' });
    const comDuas = await ana.esperar(
      (m) => m.tipo === 'estado' && m.reacoes?.length === 2, 'segunda reação válida',
    );
    assert.deepEqual(comDuas.reacoes.map((r) => r.reacao), ['coracao', 'boa']);

    // Anfitrião fecha a sala: os dois são avisados.
    ana.enviar({ tipo: 'fecharSala' });
    await ana.esperar((m) => m.tipo === 'salaFechada', 'sala fechada (ana)');
    await beto.esperar((m) => m.tipo === 'salaFechada', 'sala fechada (beto)');
  } finally {
    ana.fechar();
    beto.fechar();
  }
});

test('Wi-Fi cai no meio da corrida e volta: mesma vaga, outros não param', async () => {
  const ana = conectar();
  let beto = conectar();
  await Promise.all([ana.aberto, beto.aberto]);
  try {
    ana.enviar({ tipo: 'criar', desenho: 'carro', cor: 'vermelho' });
    const esperaAna = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'espera', 'sala criada',
    );
    beto.enviar({ tipo: 'entrar', codigo: esperaAna.codigo, desenho: 'onibus', cor: 'azul' });
    const esperaBeto = await beto.esperar(
      (m) => m.tipo === 'estado' && m.jogadores.length === 2, 'beto na sala',
    );
    assert.match(esperaBeto.meuToken, /^[a-f0-9]{48}$/);
    ana.enviar({ tipo: 'comecar' });
    await ana.esperar((m) => m.tipo === 'estado' && m.fase === 'correndo', 'correndo');

    // O Wi-Fi do Beto cai: a conexão fecha sem ele sair da sala.
    const marcaAna = ana.marca();
    beto.fechar();
    const esperando = await ana.esperar(
      (m) => m.tipo === 'estado'
        && m.jogadores.find((j) => j.id === esperaBeto.meuId)?.esperandoReconexao,
      'beto esperando voltar', marcaAna,
    );
    assert.equal(esperando.jogadores.length, 2);
    assert.ok(
      esperando.jogadores.find((j) => j.id === esperaBeto.meuId).segundosParaVoltar >= 18,
    );
    // O carrinho dele para no acostamento e a corrida da Ana continua.
    const noAcostamento = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'correndo'
        && m.corrida.jogadores.find((j) => j.id === esperaBeto.meuId)?.esperandoReconexao
        && m.corrida.jogadores.find((j) => j.id === esperaBeto.meuId)?.velocidade === 0
        && m.corrida.jogadores.find((j) => j.id === esperaBeto.meuId)?.naGrama,
      'carrinho no acostamento', marcaAna,
    );
    const tempoAntes = noAcostamento.corrida.tempo;

    // Mensagens inválidas da Ana não derrubam a sala nem a corrida.
    ana.enviar('isto não é json');
    ana.enviar('[1,2,3]');
    ana.enviar({ tipo: 123, x: 0 });
    ana.enviar({ tipo: 'entrada', direita: true, x: 0, velocidade: 9999 });
    const depoisDoLixo = await ana.esperar(
      (m) => m.tipo === 'estado' && m.corrida.tempo > tempoAntes + 0.3,
      'corrida continua depois do lixo', marcaAna,
    );
    assert.equal(depoisDoLixo.jogadores.length, 2);

    // Beto volta numa conexão nova, com o mesmo código e o token da aba.
    beto = conectar();
    await beto.aberto;
    beto.enviar({ tipo: 'reconectar', codigo: esperaAna.codigo, token: 'c'.repeat(48) });
    const erroToken = await beto.esperar((m) => m.tipo === 'erro', 'token errado');
    assert.equal(erroToken.codigoErro, 'reconexao');
    const marcaVolta = ana.marca();
    beto.enviar({ tipo: 'reconectar', codigo: esperaAna.codigo, token: esperaBeto.meuToken });
    const voltou = await beto.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'correndo', 'beto de volta',
    );
    assert.equal(voltou.meuId, esperaBeto.meuId);
    assert.equal(voltou.jogadores.length, 2);
    assert.equal(
      voltou.corrida.jogadores.find((j) => j.id === esperaBeto.meuId).esperandoReconexao,
      false,
    );
    const anaViu = await ana.esperar(
      (m) => m.tipo === 'estado'
        && m.jogadores.find((j) => j.id === esperaBeto.meuId)?.conectado,
      'ana vê beto de volta', marcaVolta,
    );
    assert.ok(anaViu);

    ana.enviar({ tipo: 'fecharSala' });
    await ana.esperar((m) => m.tipo === 'salaFechada', 'sala fechada', marcaVolta);
  } finally {
    ana.fechar();
    beto.fechar();
  }
});

test('quadro inválido fecha só a conexão; a vaga espera e volta', async () => {
  const ana = conectar();
  const beto = conectar();
  let anaNova = null;
  await Promise.all([ana.aberto, beto.aberto]);
  try {
    ana.enviar({ tipo: 'criar', desenho: 'carro', cor: 'vermelho' });
    const esperaAna = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'espera', 'sala criada',
    );
    beto.enviar({ tipo: 'entrar', codigo: esperaAna.codigo, desenho: 'onibus', cor: 'azul' });
    await beto.esperar((m) => m.tipo === 'estado' && m.jogadores.length === 2, 'beto na sala');
    const marcaBeto = beto.marca();
    ana.socket.send(new Uint8Array([1, 2, 3])); // binário não faz parte do jogo
    const esperando = await beto.esperar(
      (m) => m.tipo === 'estado'
        && m.jogadores.find((j) => j.id === esperaAna.meuId)?.esperandoReconexao,
      'ana esperando voltar', marcaBeto,
    );
    assert.equal(esperando.jogadores.length, 2);
    anaNova = conectar();
    await anaNova.aberto;
    anaNova.enviar({ tipo: 'reconectar', codigo: esperaAna.codigo, token: esperaAna.meuToken });
    const voltou = await anaNova.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'espera', 'ana de volta',
    );
    assert.equal(voltou.meuId, esperaAna.meuId);
    assert.equal(voltou.souAnfitriao, true);
    anaNova.enviar({ tipo: 'fecharSala' });
    await beto.esperar((m) => m.tipo === 'salaFechada', 'sala fechada', marcaBeto);
  } finally {
    ana.fechar();
    beto.fechar();
    anaNova?.fechar();
  }
});

test('reconectar com a conexão antiga aberta substitui sem derrubar a vaga', async () => {
  const ana = conectar();
  const beto = conectar();
  const betoNovo = conectar();
  await Promise.all([ana.aberto, beto.aberto, betoNovo.aberto]);
  try {
    ana.enviar({ tipo: 'criar', desenho: 'carro', cor: 'vermelho' });
    const esperaAna = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'espera', 'sala criada',
    );
    beto.enviar({ tipo: 'entrar', codigo: esperaAna.codigo, desenho: 'onibus', cor: 'azul' });
    const esperaBeto = await beto.esperar(
      (m) => m.tipo === 'estado' && m.jogadores.length === 2, 'beto na sala',
    );
    const marcaBeto = beto.marca();
    betoNovo.enviar({ tipo: 'reconectar', codigo: esperaAna.codigo, token: esperaBeto.meuToken });
    const voltou = await betoNovo.esperar(
      (m) => m.tipo === 'estado' && m.jogadores.length === 2, 'beto novo na sala',
    );
    assert.equal(voltou.meuId, esperaBeto.meuId);
    await beto.esperar(
      (m) => m.tipo === 'sessaoSubstituida', 'conexão antiga substituída', marcaBeto,
    );
    // A vaga continua conectada na conexão nova.
    const marcaAna = ana.marca();
    ana.enviar({ tipo: 'comecar' });
    const correndo = await betoNovo.esperar(
      (m) => m.tipo === 'estado' && (m.fase === 'contagem' || m.fase === 'correndo'),
      'corrida começa com a conexão nova',
    );
    assert.equal(correndo.jogadores.length, 2);
    ana.enviar({ tipo: 'fecharSala' });
    await ana.esperar((m) => m.tipo === 'salaFechada', 'sala fechada', marcaAna);
  } finally {
    ana.fechar();
    beto.fechar();
    betoNovo.fechar();
  }
});

test('prazo de reconexão vencido tira o carrinho e a corrida continua', async () => {
  const servidorCurto = criarServidor({
    contagemLargadaSegundos: 0.2,
    prazoReconexaoMs: 400,
  });
  await new Promise((resolve) => servidorCurto.listen(0, resolve));
  const url = `ws://localhost:${servidorCurto.address().port}/ws`;
  const ana = conectar(url);
  const beto = conectar(url);
  let betoTarde = null;
  try {
    await Promise.all([ana.aberto, beto.aberto]);
    ana.enviar({ tipo: 'criar', desenho: 'carro', cor: 'vermelho' });
    const esperaAna = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'espera', 'sala criada',
    );
    beto.enviar({ tipo: 'entrar', codigo: esperaAna.codigo, desenho: 'onibus', cor: 'azul' });
    const esperaBeto = await beto.esperar(
      (m) => m.tipo === 'estado' && m.jogadores.length === 2, 'beto na sala',
    );
    ana.enviar({ tipo: 'comecar' });
    await ana.esperar((m) => m.tipo === 'estado' && m.fase === 'correndo', 'correndo');
    const marcaAna = ana.marca();
    beto.fechar();
    const sozinha = await ana.esperar(
      (m) => m.tipo === 'estado' && m.fase === 'correndo' && m.jogadores.length === 1
        && m.corrida.jogadores.length === 1,
      'beto saiu depois do prazo', marcaAna,
    );
    assert.equal(sozinha.jogadores[0].id, esperaAna.meuId);
    betoTarde = conectar(url);
    await betoTarde.aberto;
    betoTarde.enviar({
      tipo: 'reconectar', codigo: esperaAna.codigo, token: esperaBeto.meuToken,
    });
    const erro = await betoTarde.esperar((m) => m.tipo === 'erro', 'tarde demais');
    assert.equal(erro.codigoErro, 'reconexao');
  } finally {
    ana.fechar();
    beto.fechar();
    betoTarde?.fechar();
    await new Promise((resolve) => servidorCurto.close(resolve));
  }
});
