// Salas privadas da família: código, espera, largada, corrida e fim.
// Lógica pura, sem rede aqui dentro — o servidor liga cada conexão a um
// jogador e entrega as mensagens; esta parte decide o que pode acontecer.
// Nada é guardado em disco: a sala vive na memória e some ao fechar.

import {
  MAX_JOGADORES, MIN_JOGADORES, corLivre, criarCorridaMulti, desenhoValido,
  fotoDaCorrida, nomeDoCarrinho, passoMulti,
} from './multiplayer.js';
import { podeReagir, reacaoValida, reacoesVisiveis } from './reacoes.js';

// Sem letras e números confusos ao ler em voz alta (nada de O/0, I/1, L).
export const ALFABETO_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const TAMANHO_CODIGO = 6;
export const EXPIRACAO_SALA_MS = 30 * 60 * 1000; // 30 minutos sem uso
export const CONTAGEM_LARGADA_SEGUNDOS = 3; // três luzes
// Tentativas de código erradas seguidas travam a entrada por um minuto.
export const MAX_TENTATIVAS_CODIGO = 8;
export const TRAVA_CODIGO_MS = 60 * 1000;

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

export function criarGerenciadorDeSalas({
  aleatorio = Math.random,
  agora = () => Date.now(),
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

  function novoJogador(sala, { desenho, cor } = {}) {
    const corFinal = corLivre(cor, sala.jogadores.map((j) => j.cor));
    const desenhoFinal = desenhoValido(desenho);
    return {
      id: `j${proximoId++}`,
      desenho: desenhoFinal,
      cor: corFinal,
      nome: nomeDoCarrinho(desenhoFinal, corFinal),
      conectado: true,
      entrada: { esquerda: false, direita: false, devagar: false },
      entradaEm: 0,
      ultimaReacaoEm: 0,
    };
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
        anfitriao: jogador.id === sala.anfitriaoId,
      })),
      corrida: sala.corrida ? fotoDaCorrida(sala.corrida) : null,
      reacoes: reacoesVisiveis(sala.reacoes, agora()),
    };
  }

  return {
    criarSala(escolha = {}) {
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
      const registro = tentativas.get(origem);
      if (registro && registro.travadoAte > agora()) {
        return { erro: 'Muitas tentativas. Espere um pouquinho e tente de novo.' };
      }
      const codigo = normalizarCodigo(codigoTexto);
      const sala = codigoValido(codigo) ? salas.get(codigo) : null;
      if (!sala) {
        const erros = (registro?.erros || 0) + 1;
        tentativas.set(origem, {
          erros,
          travadoAte: erros >= MAX_TENTATIVAS_CODIGO ? agora() + TRAVA_CODIGO_MS : 0,
        });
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

    // Trocar de carrinho na sala de espera (cor repetida troca sozinha).
    trocarCarrinho(sala, jogadorId, escolha = {}) {
      if (sala.fase !== 'espera' && sala.fase !== 'fim') return { erro: 'A corrida já começou.' };
      const jogador = sala.jogadores.find((j) => j.id === jogadorId);
      if (!jogador) return { erro: 'Jogador não está na sala.' };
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
      if (sala.anfitriaoId !== jogadorId) {
        return { erro: 'Só quem criou a sala pode começar a corrida.' };
      }
      if (sala.fase !== 'espera' && sala.fase !== 'fim') {
        return { erro: 'A corrida já começou.' };
      }
      if (sala.jogadores.length < MIN_JOGADORES) {
        return { erro: 'Precisa de pelo menos 2 carrinhos para correr.' };
      }
      sala.reacoes = [];
      sala.fase = 'contagem';
      sala.contagemRestante = CONTAGEM_LARGADA_SEGUNDOS;
      sala.corrida = criarCorridaMulti(sala.jogadores, { semente: sala.semente++ });
      for (const jogador of sala.jogadores) {
        jogador.entrada = { esquerda: false, direita: false, devagar: false };
      }
      tocar(sala);
      return { sala };
    },

    // "Correr de novo": todos voltam à sala de espera, com o mesmo código.
    voltarParaEspera(sala, jogadorId) {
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
      if (!jogador || !entrada || typeof entrada !== 'object') return false;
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
      if (!jogador) return { erro: 'Jogador não está na sala.' };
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

    sairDaSala(sala, jogadorId) {
      const indice = sala.jogadores.findIndex((j) => j.id === jogadorId);
      if (indice === -1) return { fechou: false };
      const [saiu] = sala.jogadores.splice(indice, 1);
      sala.reacoes = sala.reacoes.filter((reacao) => reacao.jogadorId !== jogadorId);
      if (sala.jogadores.length === 0) {
        salas.delete(sala.codigo);
        return { fechou: true, saiu };
      }
      // Se o anfitrião sair, o próximo da fila assume — a sala da família
      // não cai porque uma aba fechou.
      if (sala.anfitriaoId === jogadorId) sala.anfitriaoId = sala.jogadores[0].id;
      tocar(sala);
      return { fechou: false, saiu };
    },

    fecharSala(sala, jogadorId) {
      if (sala.anfitriaoId !== jogadorId) {
        return { erro: 'Só quem criou a sala pode fechá-la.' };
      }
      salas.delete(sala.codigo);
      return { fechou: true };
    },

    // Avança o relógio da sala: contagem da largada e passos da corrida.
    // Devolve true se algo mudou e vale avisar os clientes.
    avancar(sala, dt) {
      if (sala.fase === 'contagem') {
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
      return false;
    },

    // Salas sem uso por 30 minutos expiram e somem da memória.
    expirarSalas() {
      const limite = agora() - EXPIRACAO_SALA_MS;
      const expiradas = [];
      for (const sala of salas.values()) {
        if (sala.ultimoUso < limite && sala.fase !== 'correndo' && sala.fase !== 'contagem') {
          salas.delete(sala.codigo);
          expiradas.push(sala);
        }
      }
      for (const [origem, registro] of tentativas) {
        if (registro.travadoAte && registro.travadoAte <= agora()) tentativas.delete(origem);
      }
      return expiradas;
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
