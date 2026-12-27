// Salas privadas da família: código, espera, largada, corrida e fim.
// Lógica pura, sem rede aqui dentro — o servidor liga cada conexão a um
// jogador e entrega as mensagens; esta parte decide o que pode acontecer.
// Nada é guardado em disco: a sala vive na memória e some ao fechar.

import {
  MAX_JOGADORES, MIN_JOGADORES, corLivre, criarCorridaMulti, desenhoValido,
  estacionarNoAcostamento, fotoDaCorrida, nomeDoCarrinho, passoAcostamento,
  passoMulti, removerJogadorDaCorrida, retomarDaEspera,
} from './multiplayer.js';
import { podeReagir, reacaoValida, reacoesVisiveis } from './reacoes.js';
import { PRAZO_RECONEXAO_MS, segundosRestantes, tokenValido } from './reconexao.js';

export { PRAZO_RECONEXAO_MS };

// Sem letras e números confusos ao ler em voz alta (nada de O/0, I/1, L).
export const ALFABETO_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const TAMANHO_CODIGO = 6;
export const EXPIRACAO_SALA_MS = 30 * 60 * 1000; // 30 minutos sem uso
export const CONTAGEM_LARGADA_SEGUNDOS = 3; // três luzes
// Tentativas de código erradas seguidas travam a entrada por um minuto.
export const MAX_TENTATIVAS_CODIGO = 8;
export const TRAVA_CODIGO_MS = 60 * 1000;
// Teto de salas ao mesmo tempo: jogo de família não precisa de mais, e
// o servidor não vira depósito de salas inventadas.
export const MAX_SALAS = 200;

export function gerarCodigo(aleatorio = Math.random) {
  let codigo = '';
  for (let i = 0; i < TAMANHO_CODIGO; i++) {
    codigo += ALFABETO_CODIGO[Math.floor(aleatorio() * ALFABETO_CODIGO.length)];
  }
  return codigo;
}

export function normalizarCodigo(texto) {
  return String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function codigoValido(texto) {
  const codigo = normalizarCodigo(texto);
  return codigo.length === TAMANHO_CODIGO
    && [...codigo].every((letra) => ALFABETO_CODIGO.includes(letra));
}

let proximoId = 1;

function gerarTokenSeguro() {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function criarGerenciadorDeSalas({
  aleatorio = Math.random,
  agora = () => Date.now(),
  gerarToken = gerarTokenSeguro,
  prazoReconexaoMs = PRAZO_RECONEXAO_MS,
  contagemLargadaSegundos = CONTAGEM_LARGADA_SEGUNDOS,
  limiteSalas = MAX_SALAS,
} = {}) {
  const salas = new Map(); // código -> sala
  const tentativas = new Map(); // origem -> { erros, travadoAte }

  function codigoNovo() {
    for (let tentativa = 0; tentativa < 100; tentativa++) {
      const codigo = gerarCodigo(aleatorio);
      if (!salas.has(codigo)) return codigo;
    }
    throw new Error('não foi possível gerar um código de sala');
  }

  function tokenNovo() {
    for (let tentativa = 0; tentativa < 100; tentativa++) {
      const token = gerarToken();
      const emUso = [...salas.values()]
        .some((sala) => sala.jogadores.some((j) => j.tokenReconexao === token));
      if (tokenValido(token) && !emUso) return token;
    }
    throw new Error('não foi possível gerar o token de reconexão');
  }

  function novoJogador(sala, { desenho, cor } = {}) {
    const corFinal = corLivre(cor, sala.jogadores.map((j) => j.cor));
    const desenhoFinal = desenhoValido(desenho);
    return {
      id: `j${proximoId++}`,
      desenho: desenhoFinal,
      cor: corFinal,
      nome: nomeDoCarrinho(desenhoFinal, corFinal),
      conectado: true,
      // Segredo só deste aparelho, para voltar à mesma vaga se a
      // conexão cair. Nunca aparece na foto dos outros jogadores.
      tokenReconexao: tokenNovo(),
      desconectadoEm: null,
      prazoReconexaoAte: null,
      entrada: { esquerda: false, direita: false, devagar: false },
      entradaEm: 0,
      ultimaReacaoEm: 0,
    };
  }

  function escolherAnfitriao(sala) {
    // Prefere quem está conectado; se ninguém estiver, o primeiro da
    // fila assume quando voltar (ou sai no prazo e o próximo assume).
    const proximo = sala.jogadores.find((j) => j.conectado) || sala.jogadores[0];
    sala.anfitriaoId = proximo ? proximo.id : null;
  }

  // Saída de vez: da sala e, se a corrida estiver andando, da corrida.
  // No fim, o resultado continua mostrando quem correu.
  function removerJogador(sala, jogadorId) {
    const indice = sala.jogadores.findIndex((j) => j.id === jogadorId);
    if (indice === -1) return { fechou: false };
    const [saiu] = sala.jogadores.splice(indice, 1);
    sala.reacoes = sala.reacoes.filter((reacao) => reacao.jogadorId !== jogadorId);
    if (sala.corrida && (sala.fase === 'contagem' || sala.fase === 'correndo')) {
      removerJogadorDaCorrida(sala.corrida, jogadorId);
    }
    if (sala.jogadores.length === 0) {
      salas.delete(sala.codigo);
      return { fechou: true, saiu };
    }
    if (sala.anfitriaoId === jogadorId) escolherAnfitriao(sala);
    tocar(sala);
    return { fechou: false, saiu };
  }

  function registrarErroDeCodigo(origem) {
    const registro = tentativas.get(origem);
    const erros = (registro?.erros || 0) + 1;
    tentativas.set(origem, {
      erros,
      travadoAte: erros >= MAX_TENTATIVAS_CODIGO ? agora() + TRAVA_CODIGO_MS : 0,
      ultimoErroEm: agora(),
    });
  }

  function origemTravada(origem) {
    const registro = tentativas.get(origem);
    return Boolean(registro && registro.travadoAte > agora());
  }

  // Quem não voltou dentro do prazo sai da sala e da corrida, sem
  // punição; a corrida dos outros continua. Devolve o que aconteceu
  // para o servidor avisar quem ficou.
  function processarReconexoesExpiradasDaSala(sala) {
    const eventos = [];
    for (const jogador of [...sala.jogadores]) {
      if (jogador.conectado || jogador.prazoReconexaoAte === null) continue;
      if (jogador.prazoReconexaoAte > agora()) continue;
      const resultado = removerJogador(sala, jogador.id);
      eventos.push({ sala, jogador, fechou: resultado.fechou });
      if (resultado.fechou) break;
    }
    return eventos;
  }

  function processarReconexoesExpiradas() {
    return [...salas.values()].flatMap(processarReconexoesExpiradasDaSala);
  }

  function processarPrazos() {
    const desconectadosExpirados = processarReconexoesExpiradas();
    const limite = agora() - EXPIRACAO_SALA_MS;
    const salasExpiradas = [];
    for (const sala of [...salas.values()]) {
      if (sala.ultimoUso < limite && sala.fase !== 'correndo' && sala.fase !== 'contagem') {
        salas.delete(sala.codigo);
        salasExpiradas.push(sala);
      }
    }
    // Registro de tentativas também expira: nada fica guardado à toa.
    for (const [origem, registro] of tentativas) {
      const travaVencida = registro.travadoAte && registro.travadoAte <= agora();
      const erroVelho = agora() - (registro.ultimoErroEm || 0) > 10 * 60 * 1000;
      if (travaVencida || erroVelho) tentativas.delete(origem);
    }
    return { desconectadosExpirados, salasExpiradas };
  }

  function tocar(sala) {
    sala.ultimoUso = agora();
  }

  function fotoDaSala(sala, jogadorId) {
    return {
      tipo: 'estado',
      codigo: sala.codigo,
      fase: sala.fase, // 'espera' | 'contagem' | 'correndo' | 'fim'
      meuId: jogadorId,
      // Só o dono recebe o próprio token, para guardar na aba e voltar
      // à mesma vaga se a conexão cair.
      meuToken: sala.jogadores.find((j) => j.id === jogadorId)?.tokenReconexao || null,
      anfitriaoId: sala.anfitriaoId,
      souAnfitriao: sala.anfitriaoId === jogadorId,
      contagem: sala.fase === 'contagem'
        ? Math.max(0, Math.ceil(sala.contagemRestante))
        : null,
      jogadores: sala.jogadores.map((jogador) => ({
        id: jogador.id,
        nome: jogador.nome,
        desenho: jogador.desenho,
        cor: jogador.cor,
        conectado: jogador.conectado,
        esperandoReconexao: !jogador.conectado,
        segundosParaVoltar: jogador.conectado
          ? null
          : segundosRestantes(jogador.prazoReconexaoAte, agora()),
        anfitriao: jogador.id === sala.anfitriaoId,
      })),
      corrida: sala.corrida ? fotoDaCorrida(sala.corrida) : null,
      reacoes: reacoesVisiveis(sala.reacoes, agora()),
    };
  }

  return {
    criarSala(escolha = {}) {
      if (salas.size >= limiteSalas) {
        return { erro: 'Muitas salas abertas agora. Tente de novo daqui a pouquinho.' };
      }
      const sala = {
        codigo: codigoNovo(),
        fase: 'espera',
        jogadores: [],
        anfitriaoId: null,
        corrida: null,
        reacoes: [],
        proximaReacaoId: 1,
        contagemRestante: 0,
        ultimoUso: agora(),
        semente: Math.floor(aleatorio() * 100000) + 1,
      };
      const jogador = novoJogador(sala, escolha);
      sala.jogadores.push(jogador);
      sala.anfitriaoId = jogador.id;
      salas.set(sala.codigo, sala);
      return { sala, jogador };
    },

    // origem identifica quem está tentando (endereço da conexão), para a
    // trava de tentativas; não é dado pessoal guardado — some com a trava.
    entrarNaSala(codigoTexto, escolha = {}, origem = 'desconhecida') {
      if (origemTravada(origem)) {
        return { erro: 'Muitas tentativas. Espere um pouquinho e tente de novo.' };
      }
      const codigo = normalizarCodigo(codigoTexto);
      const sala = codigoValido(codigo) ? salas.get(codigo) : null;
      if (!sala) {
        registrarErroDeCodigo(origem);
        return { erro: 'Não achei essa sala. Confira o código e tente de novo.' };
      }
      tentativas.delete(origem);
      if (sala.fase === 'contagem' || sala.fase === 'correndo') {
        return { erro: 'A corrida já começou. Espere terminar para entrar.' };
      }
      if (sala.jogadores.length >= MAX_JOGADORES) {
        return { erro: 'Essa sala já está cheia, com 4 carrinhos.' };
      }
      const jogador = novoJogador(sala, escolha);
      sala.jogadores.push(jogador);
      tocar(sala);
      return { sala, jogador };
    },

    // A conexão caiu (Wi-Fi, troca de rede, aba fechada sem sair): a
    // vaga fica guardada pelo prazo de reconexão e, se a corrida estiver
    // andando, o carrinho espera no acostamento. Nada de remover na hora.
    desconectarJogador(sala, jogadorId) {
      if (!sala || salas.get(sala.codigo) !== sala) return { desconectou: false };
      const jogador = sala.jogadores.find((j) => j.id === jogadorId);
      if (!jogador || !jogador.conectado) return { desconectou: false };
      jogador.conectado = false;
      jogador.desconectadoEm = agora();
      jogador.prazoReconexaoAte = agora() + prazoReconexaoMs;
      jogador.entrada = { esquerda: false, direita: false, devagar: false };
      if (sala.corrida && (sala.fase === 'contagem' || sala.fase === 'correndo')) {
        estacionarNoAcostamento(sala.corrida, jogadorId);
      }
      tocar(sala);
      return { desconectou: true, jogador };
    },

    // Voltar à mesma vaga: código da sala + token secreto do aparelho.
    // Vale em qualquer fase, inclusive no meio da corrida. Se a conexão
    // antiga ainda estiver aberta (queda que o servidor não viu), a nova
    // assume o lugar dela. Token errado conta para a trava de tentativas,
    // igual a código errado.
    reconectarNaSala(codigoTexto, token, origem = 'desconhecida') {
      if (origemTravada(origem)) {
        return { erro: 'Muitas tentativas. Espere um pouquinho e tente de novo.' };
      }
      processarReconexoesExpiradas();
      const codigo = normalizarCodigo(codigoTexto);
      const sala = codigoValido(codigo) ? salas.get(codigo) : null;
      const jogador = sala && tokenValido(token)
        ? sala.jogadores.find((j) => j.tokenReconexao === token)
        : null;
      if (!sala || !jogador) {
        registrarErroDeCodigo(origem);
        return { erro: 'Não consegui voltar para essa sala. Crie ou entre numa sala de novo.' };
      }
      tentativas.delete(origem);
      const substituindo = jogador.conectado;
      jogador.conectado = true;
      jogador.desconectadoEm = null;
      jogador.prazoReconexaoAte = null;
      jogador.entrada = { esquerda: false, direita: false, devagar: false };
      if (sala.corrida) retomarDaEspera(sala.corrida, jogador.id);
      tocar(sala);
      return { sala, jogador, substituindo };
    },

    // Trocar de carrinho na sala de espera (cor repetida troca sozinha).
    trocarCarrinho(sala, jogadorId, escolha = {}) {
      if (sala.fase !== 'espera' && sala.fase !== 'fim') return { erro: 'A corrida já começou.' };
      const jogador = sala.jogadores.find((j) => j.id === jogadorId);
      if (!jogador || !jogador.conectado) return { erro: 'Jogador não está na sala.' };
      jogador.desenho = desenhoValido(escolha.desenho ?? jogador.desenho);
      jogador.cor = corLivre(
        escolha.cor ?? jogador.cor,
        sala.jogadores.filter((j) => j.id !== jogadorId).map((j) => j.cor),
      );
      jogador.nome = nomeDoCarrinho(jogador.desenho, jogador.cor);
      tocar(sala);
      return { jogador };
    },

    comecarCorrida(sala, jogadorId) {
      const quemPede = sala.jogadores.find((j) => j.id === jogadorId);
      if (!quemPede?.conectado) return { erro: 'Jogador não está na sala.' };
      if (sala.anfitriaoId !== jogadorId) {
        return { erro: 'Só quem criou a sala pode começar a corrida.' };
      }
      if (sala.fase !== 'espera' && sala.fase !== 'fim') {
        return { erro: 'A corrida já começou.' };
      }
      if (sala.jogadores.length < MIN_JOGADORES) {
        return { erro: 'Precisa de pelo menos 2 carrinhos para correr.' };
      }
      const conectados = sala.jogadores.filter((j) => j.conectado).length;
      if (conectados < MIN_JOGADORES) {
        return { erro: 'Esperando um carrinho voltar para começar…' };
      }
      sala.reacoes = [];
      sala.fase = 'contagem';
      sala.contagemRestante = contagemLargadaSegundos;
      sala.corrida = criarCorridaMulti(sala.jogadores, { semente: sala.semente++ });
      for (const jogador of sala.jogadores) {
        jogador.entrada = { esquerda: false, direita: false, devagar: false };
        // Quem está sem conexão larga já esperando no acostamento e
        // pode voltar no meio da corrida, dentro do prazo.
        if (!jogador.conectado) estacionarNoAcostamento(sala.corrida, jogador.id);
      }
      tocar(sala);
      return { sala };
    },

    // "Correr de novo": todos voltam à sala de espera, com o mesmo código.
    voltarParaEspera(sala, jogadorId) {
      const quemPede = sala.jogadores.find((j) => j.id === jogadorId);
      if (!quemPede?.conectado) return { erro: 'Jogador não está na sala.' };
      if (sala.anfitriaoId !== jogadorId) {
        return { erro: 'Só quem criou a sala pode chamar para correr de novo.' };
      }
      if (sala.fase !== 'fim') return { erro: 'A corrida ainda não terminou.' };
      sala.fase = 'espera';
      sala.corrida = null;
      sala.reacoes = [];
      tocar(sala);
      return { sala };
    },

    // Entrada do jogador: só os três comandos, sempre booleanos. Posição,
    // velocidade ou qualquer outro campo são simplesmente ignorados.
    registrarEntrada(sala, jogadorId, entrada) {
      const jogador = sala.jogadores.find((j) => j.id === jogadorId);
      if (!jogador?.conectado || !entrada || typeof entrada !== 'object') return false;
      jogador.entrada = {
        esquerda: entrada.esquerda === true,
        direita: entrada.direita === true,
        devagar: entrada.devagar === true,
      };
      jogador.entradaEm = agora();
      return true;
    },

    // Reação pronta: só um dos quatro ids da lista fechada, um a cada
    // dois segundos por jogador. Texto livre, id inventado ou reação
    // rápida demais são recusados sem derrubar nada — e nada do que o
    // cliente mandar além do id entra na reação que os outros veem.
    registrarReacao(sala, jogadorId, reacaoId) {
      const jogador = sala.jogadores.find((j) => j.id === jogadorId);
      if (!jogador?.conectado) return { erro: 'Jogador não está na sala.' };
      const escolhida = reacaoValida(reacaoId);
      if (!escolhida) return { erro: 'Reação não conhecida.' };
      const instante = agora();
      if (!podeReagir(jogador.ultimaReacaoEm, instante)) {
        return { erro: 'Devagarinho: uma reação de cada vez.' };
      }
      jogador.ultimaReacaoEm = instante;
      const reacao = {
        id: sala.proximaReacaoId++,
        jogadorId: jogador.id,
        nome: jogador.nome,
        desenho: jogador.desenho,
        cor: jogador.cor,
        reacao: escolhida.id,
        emoji: escolhida.emoji,
        rotulo: escolhida.rotulo,
        enviadaEm: instante,
      };
      sala.reacoes = reacoesVisiveis([...sala.reacoes, reacao], instante);
      tocar(sala);
      return { reacao };
    },

    // Sair de propósito é na hora, sem esperar reconexão.
    sairDaSala(sala, jogadorId) {
      return removerJogador(sala, jogadorId);
    },

    fecharSala(sala, jogadorId) {
      const quemPede = sala.jogadores.find((j) => j.id === jogadorId);
      if (!quemPede?.conectado) return { erro: 'Jogador não está na sala.' };
      if (sala.anfitriaoId !== jogadorId) {
        return { erro: 'Só quem criou a sala pode fechá-la.' };
      }
      salas.delete(sala.codigo);
      return { fechou: true };
    },

    // Avança o relógio da sala: contagem da largada e passos da corrida.
    // Devolve true se algo mudou e vale avisar os clientes.
    avancar(sala, dt) {
      const expirados = processarReconexoesExpiradasDaSala(sala);
      if (salas.get(sala.codigo) !== sala) return expirados.length > 0;
      if (sala.fase === 'contagem') {
        // Quem caiu durante a contagem já manobra para o acostamento.
        if (sala.corrida) {
          for (const jogador of sala.corrida.jogadores) {
            if (jogador.esperandoReconexao) passoAcostamento(jogador, dt);
          }
        }
        sala.contagemRestante -= dt;
        if (sala.contagemRestante <= 0) {
          sala.fase = 'correndo';
          sala.contagemRestante = 0;
        }
        tocar(sala);
        return true;
      }
      if (sala.fase === 'correndo' && sala.corrida) {
        const entradas = {};
        const limiteEntrada = agora() - 600; // comando velho não fica apertado
        for (const jogador of sala.jogadores) {
          entradas[jogador.id] = jogador.conectado && jogador.entradaEm >= limiteEntrada
            ? jogador.entrada
            : { esquerda: false, direita: false, devagar: false };
        }
        passoMulti(sala.corrida, entradas, dt);
        if (sala.corrida.terminou) sala.fase = 'fim';
        tocar(sala);
        return true;
      }
      return expirados.length > 0;
    },

    // Relógio dos prazos: reconexões vencidas saem da sala e salas sem
    // uso por 30 minutos expiram. Devolve tudo para o servidor avisar.
    processarPrazos,

    expirarSalas() {
      return processarPrazos().salasExpiradas;
    },

    salaPorCodigo(codigo) {
      return salas.get(normalizarCodigo(codigo)) || null;
    },

    quantidadeDeSalas() {
      return salas.size;
    },

    fotoDaSala,
  };
}
