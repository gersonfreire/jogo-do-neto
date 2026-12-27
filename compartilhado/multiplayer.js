// Corrida multiplayer pura: vários carrinhos na mesma pista, sem rede e
// sem desenho aqui dentro. Quem roda esta lógica é o servidor, que é a
// autoridade do movimento, dos portões, das estrelas e do placar; o
// cliente só diz "esquerda", "direita" e "devagar".

import {
  LARGURA_PISTA, LINHA_CENTRAL, MARGEM_GRAMA, MAX_ESTRELAS, PORTÕES,
  TEMPO_MAXIMO, VIDA_ESTRELA, VOLTAS_PARA_VENCER, criarAleatorio,
  diferencaAngulo, limitarABorda, moverCarrinho, novaEstrela,
  pontoMaisProximo,
} from './jogo.js';

export const MAX_JOGADORES = 4;
export const MIN_JOGADORES = 2;
// Ajudinha de quem ficou para trás: até 12% mais rápido, só enquanto
// estiver bem atrás do grupo. Declarada na página dos responsáveis.
export const AJUDINHA_MAXIMA = 1.12;
// Distância (em frações de volta) a partir da qual a ajudinha aparece.
const ATRASO_PARA_AJUDINHA = 0.18;
// Distância em que dois carrinhos se encostam e se empurram de leve.
const DISTANCIA_ENCOSTO = 54;

// Carrinhos que dá para escolher: desenho e cor separados, para dois
// jogadores poderem usar o mesmo desenho com cores diferentes.
export const DESENHOS = [
  { id: 'carro', nome: 'Carrinho', emoji: '🚗' },
  { id: 'onibus', nome: 'Ônibus', emoji: '🚌' },
  { id: 'caminhao', nome: 'Caminhãozinho', emoji: '🚚' },
  { id: 'trator', nome: 'Trator', emoji: '🚜' },
];
export const CORES = [
  { id: 'vermelho', nome: 'Vermelho', corpo: '#e63946', cabine: '#ffd166' },
  { id: 'azul', nome: 'Azul', corpo: '#1d7ed6', cabine: '#d0ebff' },
  { id: 'verde', nome: 'Verde', corpo: '#2a9d3a', cabine: '#d3f9d8' },
  { id: 'amarelo', nome: 'Amarelo', corpo: '#f5b301', cabine: '#fff3bf' },
  { id: 'roxo', nome: 'Roxo', corpo: '#7b2cbf', cabine: '#e5dbff' },
  { id: 'laranja', nome: 'Laranja', corpo: '#f76707', cabine: '#ffe8cc' },
];

export function desenhoValido(id) {
  return DESENHOS.some((d) => d.id === id) ? id : DESENHOS[0].id;
}

export function corValida(id) {
  return CORES.some((c) => c.id === id) ? id : CORES[0].id;
}

export function nomeDoCarrinho(desenho, cor) {
  const d = DESENHOS.find((item) => item.id === desenho) || DESENHOS[0];
  const c = CORES.find((item) => item.id === cor) || CORES[0];
  return `${d.nome} ${c.nome}`;
}

// Se a cor já estiver em uso na sala, o jogo troca sozinho pela primeira
// cor livre — ninguém fica igual a ninguém.
export function corLivre(corPedida, coresEmUso) {
  const pedida = corValida(corPedida);
  if (!coresEmUso.includes(pedida)) return pedida;
  const livre = CORES.find((c) => !coresEmUso.includes(c.id));
  return livre ? livre.id : pedida;
}

// Posição de largada de cada jogador: enfileirados atrás da linha, em
// duas fileiras, para ninguém nascer encostado no outro.
function posicaoDeLargada(ordem) {
  const total = LINHA_CENTRAL.length;
  const atras = Math.floor(ordem / 2) * 14 + 8; // pontos da linha central
  const indice = ((total - atras) % total + total) % total;
  const p = LINHA_CENTRAL[indice];
  const q = LINHA_CENTRAL[(indice + 1) % total];
  const angulo = Math.atan2(q.y - p.y, q.x - p.x);
  const lado = ordem % 2 === 0 ? -32 : 32;
  return {
    x: p.x + Math.cos(angulo + Math.PI / 2) * lado,
    y: p.y + Math.sin(angulo + Math.PI / 2) * lado,
    angulo,
  };
}

// jogadores: [{ id, desenho, cor }] na ordem de entrada na sala.
export function criarCorridaMulti(jogadores, { semente = 1 } = {}) {
  return {
    tempo: 0,
    terminou: false,
    motivoFim: null, // 'voltas' ou 'tempo'
    jogadores: jogadores.map((jogador, ordem) => ({
      id: jogador.id,
      desenho: desenhoValido(jogador.desenho),
      cor: corValida(jogador.cor),
      nome: nomeDoCarrinho(jogador.desenho, jogador.cor),
      carrinho: { ...posicaoDeLargada(ordem), naGrama: false, velocidade: 0 },
      volta: 1,
      voltasCompletas: 0,
      proximoPortao: 1,
      portoesPassados: 0,
      estrelasColetadas: 0,
      ajudinha: 1,
      chegouEm: null, // tempo em que completou as voltas
      esperandoReconexao: false, // conexão caiu: carrinho no acostamento
      alvoAcostamento: null,
    })),
    estrelas: [],
    proximaEstrelaEm: 1.5,
    aleatorio: criarAleatorio(semente),
  };
}

// Progresso na corrida em frações de volta: voltas completas + portões
// da volta atual + um pedacinho pelo caminho até o portão seguinte.
// Serve para a ajudinha e para decidir quem está na frente.
export function progressoDoJogador(jogador) {
  const portao = PORTÕES[jogador.proximoPortao];
  const distancia = Math.hypot(jogador.carrinho.x - portao.x, jogador.carrinho.y - portao.y);
  const fracaoDoTrecho = Math.min(0.24, Math.max(0, 0.25 - distancia / 2400));
  return jogador.voltasCompletas + jogador.portoesPassados % PORTÕES.length / PORTÕES.length
    + fracaoDoTrecho;
}

function fatorAjudinha(estado, jogador) {
  if (jogador.esperandoReconexao) return 1;
  const maior = Math.max(...estado.jogadores.map(progressoDoJogador));
  const atraso = maior - progressoDoJogador(jogador);
  if (atraso <= ATRASO_PARA_AJUDINHA) return 1;
  // Cresce devagarinho com o atraso, até o teto da ajudinha.
  return Math.min(AJUDINHA_MAXIMA, 1 + (atraso - ATRASO_PARA_AJUDINHA) * 0.25);
}

// Empurrãozinho de borracha: encostar separa os dois de leve, sem dano,
// sem rodar e sem ninguém sair da pista.
function empurrarCarrinhos(estado, dt) {
  const jogadores = estado.jogadores;
  for (let i = 0; i < jogadores.length; i++) {
    for (let j = i + 1; j < jogadores.length; j++) {
      // Quem espera no acostamento é fantasma: não empurra nem é empurrado.
      if (jogadores[i].esperandoReconexao || jogadores[j].esperandoReconexao) continue;
      const a = jogadores[i].carrinho;
      const b = jogadores[j].carrinho;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distancia = Math.hypot(dx, dy);
      if (distancia >= DISTANCIA_ENCOSTO) continue;
      // Encostados no mesmo ponto: separa para lados opostos da pista.
      const ux = distancia > 0.01 ? dx / distancia : Math.cos(a.angulo + Math.PI / 2);
      const uy = distancia > 0.01 ? dy / distancia : Math.sin(a.angulo + Math.PI / 2);
      const empurrao = (DISTANCIA_ENCOSTO - distancia) / 2;
      a.x -= ux * empurrao;
      a.y -= uy * empurrao;
      b.x += ux * empurrao;
      b.y += uy * empurrao;
      limitarABorda(a, dt);
      limitarABorda(b, dt);
    }
  }
}

// Sentido da pista no ponto mais próximo: procura um ponto à frente de
// verdade, como a borda macia faz.
function sentidoDaPista(perto) {
  let seguinte = perto;
  for (let avanco = 1; avanco <= LINHA_CENTRAL.length; avanco++) {
    seguinte = LINHA_CENTRAL[(perto.indice + avanco) % LINHA_CENTRAL.length];
    if (Math.hypot(seguinte.x - perto.x, seguinte.y - perto.y) > 24) break;
  }
  return Math.atan2(seguinte.y - perto.y, seguinte.x - perto.x);
}

// A conexão caiu: o carrinho sai da pista e espera no acostamento
// (a graminha da borda), parado, sem coletar estrela nem passar portão,
// até a pessoa voltar ou o prazo de reconexão acabar.
export function estacionarNoAcostamento(estado, jogadorId) {
  const jogador = estado?.jogadores.find((j) => j.id === jogadorId);
  if (!jogador) return false;
  const carro = jogador.carrinho;
  const perto = pontoMaisProximo(carro.x, carro.y);
  const sentido = sentidoDaPista(perto);
  let dx = carro.x - perto.x;
  let dy = carro.y - perto.y;
  const distancia = Math.hypot(dx, dy);
  if (distancia < 1) {
    // Bem no meio da pista: acostamento do lado direito do sentido.
    dx = Math.cos(sentido + Math.PI / 2);
    dy = Math.sin(sentido + Math.PI / 2);
  } else {
    dx /= distancia;
    dy /= distancia;
  }
  const afastamento = LARGURA_PISTA / 2 + MARGEM_GRAMA / 2;
  jogador.alvoAcostamento = {
    x: perto.x + dx * afastamento,
    y: perto.y + dy * afastamento,
    angulo: sentido,
  };
  jogador.esperandoReconexao = true;
  return true;
}

// A pessoa voltou: o carrinho retoma de onde esperava, no acostamento,
// e a criança vira de volta para a pista como depois de ir à grama.
export function retomarDaEspera(estado, jogadorId) {
  const jogador = estado?.jogadores.find((j) => j.id === jogadorId);
  if (!jogador) return false;
  jogador.esperandoReconexao = false;
  jogador.alvoAcostamento = null;
  jogador.carrinho.velocidade = 0;
  return true;
}

// Quem saiu de vez (ou não voltou no prazo) sai da corrida; os outros
// continuam correndo, mesmo que sobre um carrinho só.
export function removerJogadorDaCorrida(estado, jogadorId) {
  if (!estado) return false;
  const indice = estado.jogadores.findIndex((j) => j.id === jogadorId);
  if (indice === -1) return false;
  estado.jogadores.splice(indice, 1);
  return true;
}

const VELOCIDADE_ACOSTAMENTO = 110; // px/s, manobra devagarinho

// Um passinho da manobra até o acostamento; parado ao chegar.
export function passoAcostamento(jogador, dt) {
  const passoSeguro = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
  const carro = jogador.carrinho;
  const alvo = jogador.alvoAcostamento;
  if (!alvo) {
    carro.velocidade = 0;
    return;
  }
  const dx = alvo.x - carro.x;
  const dy = alvo.y - carro.y;
  const distancia = Math.hypot(dx, dy);
  const alcance = VELOCIDADE_ACOSTAMENTO * passoSeguro;
  if (distancia <= Math.max(alcance, 1.5)) {
    carro.x = alvo.x;
    carro.y = alvo.y;
    carro.velocidade = 0;
  } else {
    carro.x += (dx / distancia) * alcance;
    carro.y += (dy / distancia) * alcance;
    carro.velocidade = VELOCIDADE_ACOSTAMENTO;
  }
  // O focinho gira de leve para o sentido da pista, pronto para voltar.
  const forca = 1 - Math.exp(-passoSeguro * 5);
  carro.angulo += diferencaAngulo(alvo.angulo, carro.angulo) * forca;
  carro.angulo = diferencaAngulo(carro.angulo, 0);
  carro.naGrama = pontoMaisProximo(carro.x, carro.y).distancia > LARGURA_PISTA / 2;
}

function conferirPortao(estado, jogador) {
  const portao = PORTÕES[jogador.proximoPortao];
  const carro = jogador.carrinho;
  if (Math.hypot(carro.x - portao.x, carro.y - portao.y) >= LARGURA_PISTA / 2 + 12) return;
  jogador.portoesPassados += 1;
  if (jogador.proximoPortao === 0) {
    jogador.voltasCompletas += 1;
    jogador.volta = jogador.voltasCompletas + 1;
    if (jogador.voltasCompletas >= VOLTAS_PARA_VENCER && jogador.chegouEm === null) {
      jogador.chegouEm = estado.tempo;
    }
  }
  jogador.proximoPortao = (jogador.proximoPortao + 1) % PORTÕES.length;
}

// Resultado para a tela de fim: todo mundo aparece, quem completou as
// voltas primeiro em destaque; se o tempo acabou, quem passou por mais
// portões, com as estrelas desempatando. Empate é empate.
export function resultadoDaCorrida(estado) {
  const ordenados = [...estado.jogadores].sort((a, b) => {
    if (a.chegouEm !== null && b.chegouEm !== null) return a.chegouEm - b.chegouEm;
    if (a.chegouEm !== null) return -1;
    if (b.chegouEm !== null) return 1;
    if (b.portoesPassados !== a.portoesPassados) return b.portoesPassados - a.portoesPassados;
    return b.estrelasColetadas - a.estrelasColetadas;
  });
  const primeiro = ordenados[0];
  const vencedores = ordenados.filter((jogador) => {
    if (!primeiro) return false;
    if (primeiro.chegouEm !== null) return jogador.chegouEm === primeiro.chegouEm;
    return jogador.portoesPassados === primeiro.portoesPassados
      && jogador.estrelasColetadas === primeiro.estrelasColetadas;
  }).map((jogador) => jogador.id);
  return {
    motivoFim: estado.motivoFim,
    vencedores,
    jogadores: ordenados.map((jogador) => ({
      id: jogador.id,
      nome: jogador.nome,
      desenho: jogador.desenho,
      cor: jogador.cor,
      voltasCompletas: jogador.voltasCompletas,
      portoesPassados: jogador.portoesPassados,
      estrelasColetadas: jogador.estrelasColetadas,
      completou: jogador.chegouEm !== null,
    })),
  };
}

// Um passo da corrida multiplayer. entradas: { [id]: { esquerda,
// direita, devagar } }. Qualquer outro campo é ignorado — o cliente
// nunca diz posição nem velocidade.
export function passoMulti(estado, entradas = {}, dt = 1 / 60) {
  if (estado.terminou) return estado;
  const passoSeguro = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
  estado.tempo += passoSeguro;

  for (const jogador of estado.jogadores) {
    jogador.ajudinha = fatorAjudinha(estado, jogador);
    if (jogador.esperandoReconexao) {
      passoAcostamento(jogador, passoSeguro);
      continue;
    }
    const entrada = entradas && typeof entradas === 'object' ? entradas[jogador.id] : null;
    moverCarrinho(jogador.carrinho, entrada || {}, passoSeguro, jogador.ajudinha);
  }
  empurrarCarrinhos(estado, passoSeguro);
  for (const jogador of estado.jogadores) {
    if (!jogador.esperandoReconexao) conferirPortao(estado, jogador);
  }

  // Estrelas da pista, compartilhadas: quem passar por cima coleta.
  estado.proximaEstrelaEm -= passoSeguro;
  if (estado.proximaEstrelaEm <= 0) {
    if (estado.estrelas.length < MAX_ESTRELAS) estado.estrelas.push(novaEstrela(estado.aleatorio));
    estado.proximaEstrelaEm = 3 + estado.aleatorio() * 3;
  }
  estado.estrelas = estado.estrelas.filter((estrela) => {
    estrela.idade += passoSeguro;
    for (const jogador of estado.jogadores) {
      if (jogador.esperandoReconexao) continue;
      const carro = jogador.carrinho;
      if (Math.hypot(carro.x - estrela.x, carro.y - estrela.y) < 38) {
        jogador.estrelasColetadas += 1;
        return false;
      }
    }
    return estrela.idade < VIDA_ESTRELA;
  });

  if (estado.jogadores.some((jogador) => jogador.chegouEm !== null)) {
    estado.terminou = true;
    estado.motivoFim = 'voltas';
  } else if (estado.tempo >= TEMPO_MAXIMO) {
    estado.terminou = true;
    estado.motivoFim = 'tempo';
  }
  return estado;
}

// Foto da corrida para mandar aos clientes: só o que a tela precisa.
export function fotoDaCorrida(estado) {
  return {
    tempo: Math.round(estado.tempo * 100) / 100,
    tempoRestante: Math.max(0, Math.round((TEMPO_MAXIMO - estado.tempo) * 100) / 100),
    terminou: estado.terminou,
    jogadores: estado.jogadores.map((jogador) => ({
      id: jogador.id,
      nome: jogador.nome,
      desenho: jogador.desenho,
      cor: jogador.cor,
      x: Math.round(jogador.carrinho.x * 10) / 10,
      y: Math.round(jogador.carrinho.y * 10) / 10,
      angulo: Math.round(jogador.carrinho.angulo * 1000) / 1000,
      velocidade: Math.round(jogador.carrinho.velocidade),
      naGrama: jogador.carrinho.naGrama,
      volta: Math.min(jogador.volta, VOLTAS_PARA_VENCER),
      voltasCompletas: jogador.voltasCompletas,
      proximoPortao: jogador.proximoPortao,
      estrelasColetadas: jogador.estrelasColetadas,
      esperandoReconexao: jogador.esperandoReconexao,
    })),
    estrelas: estado.estrelas.map((estrela) => ({
      x: Math.round(estrela.x * 10) / 10,
      y: Math.round(estrela.y * 10) / 10,
    })),
    resultado: estado.terminou ? resultadoDaCorrida(estado) : null,
  };
}

// O carrinho está na pista ou na grama? (para testes e para a tela)
export function carrinhoNaPista(jogador) {
  return pontoMaisProximo(jogador.carrinho.x, jogador.carrinho.y).distancia <= LARGURA_PISTA / 2;
}
