// Lógica pura do Volta dos Carrinhos: pista, carrinho, portões e estrelas.
// Sem desenho e sem rede aqui dentro, para poder testar tudo sozinho e,
// nas próximas etapas, rodar a mesma lógica no servidor.

export const MUNDO = { largura: 960, altura: 640 };
export const LARGURA_PISTA = 140; // largura do asfalto
export const MARGEM_GRAMA = 34; // grama antes da borda macia
export const VELOCIDADE = 175; // px por segundo, igual para todos
export const VELOCIDADE_GRAMA = 88;
export const VELOCIDADE_DEVAGAR = 92;
export const GIRO = 2.25; // radianos por segundo virando
export const VOLTAS_PARA_VENCER = 2;
export const TEMPO_MAXIMO = 120; // segundos
export const MAX_ESTRELAS = 3;
export const VIDA_ESTRELA = 10; // segundos na pista

// Geometria pensada para pista + grama caberem inteiras na tela:
// linha central entre x=105 e x=855, mais 104 de pista/grama de cada lado.
const RETA = { x1: 255, x2: 705, y1: 170, y2: 470, raio: 150 };

// Linha do meio da pista: retângulo arredondado, sentido horário,
// começando no meio da reta de cima (a largada).
export function gerarLinhaCentral() {
  const pontos = [];
  const { x1, x2, y1, y2, raio } = RETA;
  const meioX = (x1 + x2) / 2;
  const trecho = (de, ate, passos) => {
    for (let i = 0; i < passos; i++) {
      const t = i / passos;
      pontos.push({ x: de.x + (ate.x - de.x) * t, y: de.y + (ate.y - de.y) * t });
    }
  };
  const curva = (cx, cy, inicio, fim, passos) => {
    for (let i = 0; i < passos; i++) {
      const a = inicio + ((fim - inicio) * i) / passos;
      pontos.push({ x: cx + Math.cos(a) * raio, y: cy + Math.sin(a) * raio });
    }
  };
  trecho({ x: meioX, y: y1 }, { x: x2, y: y1 }, 40); // reta de cima, metade
  curva(x2, y1 + raio, -Math.PI / 2, 0, 40); // curva superior direita
  trecho({ x: x2 + raio, y: y1 + raio }, { x: x2 + raio, y: y2 - raio }, 24);
  curva(x2, y2 - raio, 0, Math.PI / 2, 40); // curva inferior direita
  trecho({ x: x2, y: y2 }, { x: x1, y: y2 }, 80); // reta de baixo
  curva(x1, y2 - raio, Math.PI / 2, Math.PI, 40); // curva inferior esquerda
  trecho({ x: x1 - raio, y: y2 - raio }, { x: x1 - raio, y: y1 + raio }, 24);
  curva(x1, y1 + raio, Math.PI, Math.PI * 1.5, 40); // curva superior esquerda
  trecho({ x: x1, y: y1 }, { x: meioX, y: y1 }, 40); // reta de cima, outra metade
  // Sem pontos repetidos: nas junções curva/reta o mesmo ponto aparecia
  // várias vezes e confundia o "sentido da pista" na borda macia.
  return pontos.filter((p, i) => {
    if (i === 0) return true;
    const anterior = pontos[i - 1];
    return Math.hypot(p.x - anterior.x, p.y - anterior.y) > 0.01;
  });
}

export const LINHA_CENTRAL = gerarLinhaCentral();

// Portões em ordem ao redor da pista; o 0 é largada/chegada.
export const PORTÕES = [0, 0.25, 0.5, 0.75].map((fracao, i) => {
  const indice = Math.floor(fracao * LINHA_CENTRAL.length) % LINHA_CENTRAL.length;
  const p = LINHA_CENTRAL[indice];
  const q = LINHA_CENTRAL[(indice + 1) % LINHA_CENTRAL.length];
  return { numero: i, indice, x: p.x, y: p.y, angulo: Math.atan2(q.y - p.y, q.x - p.x) };
});

export function pontoMaisProximo(x, y) {
  let melhor = null;
  for (let i = 0; i < LINHA_CENTRAL.length; i++) {
    const p = LINHA_CENTRAL[i];
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (!melhor || d2 < melhor.d2) melhor = { ...p, indice: i, d2, distancia: Math.sqrt(d2) };
  }
  return melhor;
}

export function naPista(x, y) {
  return pontoMaisProximo(x, y).distancia <= LARGURA_PISTA / 2;
}

// Gerador simples com semente, para os testes serem repetíveis.
export function criarAleatorio(semente = 1) {
  let estado = semente >>> 0 || 1;
  return () => {
    estado = (estado * 1664525 + 1013904223) >>> 0;
    return estado / 4294967296;
  };
}

export function criarCorrida({ semente = 1 } = {}) {
  const largada = LINHA_CENTRAL[0];
  return {
    tempo: 0,
    terminou: false,
    motivoFim: null, // 'voltas' ou 'tempo'
    carrinho: { x: largada.x, y: largada.y, angulo: 0, naGrama: false, velocidade: VELOCIDADE },
    volta: 1,
    voltasCompletas: 0,
    proximoPortao: 1,
    estrelasColetadas: 0,
    estrelas: [],
    proximaEstrelaEm: 1.5,
    aleatorio: criarAleatorio(semente),
  };
}

export function novaEstrela(aleatorio) {
  const indice = Math.floor(aleatorio() * LINHA_CENTRAL.length);
  const p = LINHA_CENTRAL[indice];
  const q = LINHA_CENTRAL[(indice + 1) % LINHA_CENTRAL.length];
  const angulo = Math.atan2(q.y - p.y, q.x - p.x);
  const lado = (aleatorio() - 0.5) * (LARGURA_PISTA - 56);
  return {
    x: p.x + Math.cos(angulo + Math.PI / 2) * lado,
    y: p.y + Math.sin(angulo + Math.PI / 2) * lado,
    idade: 0,
  };
}

function nascerEstrela(estado) {
  estado.estrelas.push(novaEstrela(estado.aleatorio));
}

export function diferencaAngulo(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Borda macia: nunca sai da área da pista nem trava; desliza de volta
// e o focinho vira de leve para o sentido da pista.
export function limitarABorda(carro, dt = 1 / 60) {
  const perto = pontoMaisProximo(carro.x, carro.y);
  const limite = LARGURA_PISTA / 2 + MARGEM_GRAMA;
  if (perto.distancia > limite) {
    const escala = limite / perto.distancia;
    carro.x = perto.x + (carro.x - perto.x) * escala;
    carro.y = perto.y + (carro.y - perto.y) * escala;
    // Sentido da pista: procura um ponto à frente de verdade (nunca o
    // próprio ponto, que daria direção zero e travaria o carrinho
    // apontando para fora, como acontecia na borda leste).
    let seguinte = perto;
    for (let avanco = 1; avanco <= LINHA_CENTRAL.length; avanco++) {
      seguinte = LINHA_CENTRAL[(perto.indice + avanco) % LINHA_CENTRAL.length];
      if (Math.hypot(seguinte.x - perto.x, seguinte.y - perto.y) > 24) break;
    }
    const sentido = Math.atan2(seguinte.y - perto.y, seguinte.x - perto.x);
    // Vira o focinho para o sentido da pista, sem depender da taxa de quadros.
    const forca = 1 - Math.exp(-dt * 9);
    carro.angulo += diferencaAngulo(sentido, carro.angulo) * forca;
    carro.angulo = diferencaAngulo(carro.angulo, 0);
  }
  carro.naGrama = pontoMaisProximo(carro.x, carro.y).distancia > LARGURA_PISTA / 2;
  return carro;
}

// Move um carrinho por um passo. entrada: { esquerda, direita, devagar }.
// fatorVelocidade é a ajudinha de quem ficou para trás (1 = velocidade normal).
export function moverCarrinho(carro, entrada = {}, dt = 1 / 60, fatorVelocidade = 1) {
  const passoSeguro = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
  const comandos = entrada || {};
  // Esquerda e direita ao mesmo tempo se cancelam: vai reto.
  const virada = (comandos.direita ? 1 : 0) - (comandos.esquerda ? 1 : 0);
  carro.angulo += virada * GIRO * passoSeguro;
  carro.angulo = diferencaAngulo(carro.angulo, 0); // sempre entre -pi e pi

  const antes = pontoMaisProximo(carro.x, carro.y);
  carro.naGrama = antes.distancia > LARGURA_PISTA / 2;
  const fator = Number.isFinite(fatorVelocidade) ? Math.min(Math.max(fatorVelocidade, 0), 1.5) : 1;
  let velocidade = (carro.naGrama ? VELOCIDADE_GRAMA : VELOCIDADE) * fator;
  if (comandos.devagar) velocidade = Math.min(velocidade, VELOCIDADE_DEVAGAR);
  carro.velocidade = velocidade;

  carro.x += Math.cos(carro.angulo) * velocidade * passoSeguro;
  carro.y += Math.sin(carro.angulo) * velocidade * passoSeguro;
  return limitarABorda(carro, passoSeguro);
}

// Um passo da corrida de um jogador. entrada: { esquerda, direita, devagar }.
export function passo(estado, entrada = {}, dt = 1 / 60) {
  if (estado.terminou) return estado;
  // dt estranho (aba escondida, relógio pulando) nunca quebra a corrida.
  const passoSeguro = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
  estado.tempo += passoSeguro;
  const carro = estado.carrinho;
  moverCarrinho(carro, entrada, passoSeguro);

  // Portões em ordem: só o seguinte conta.
  const portao = PORTÕES[estado.proximoPortao];
  if (Math.hypot(carro.x - portao.x, carro.y - portao.y) < LARGURA_PISTA / 2 + 12) {
    if (estado.proximoPortao === 0) {
      estado.voltasCompletas += 1;
      estado.volta = estado.voltasCompletas + 1;
      if (estado.voltasCompletas >= VOLTAS_PARA_VENCER) {
        estado.terminou = true;
        estado.motivoFim = 'voltas';
      }
    }
    estado.proximoPortao = (estado.proximoPortao + 1) % PORTÕES.length;
  }

  // Estrelas: nascem, envelhecem, somem e são coletadas passando por cima.
  estado.proximaEstrelaEm -= passoSeguro;
  if (estado.proximaEstrelaEm <= 0) {
    if (estado.estrelas.length < MAX_ESTRELAS) nascerEstrela(estado);
    estado.proximaEstrelaEm = 3 + estado.aleatorio() * 3;
  }
  estado.estrelas = estado.estrelas.filter((estrela) => {
    estrela.idade += passoSeguro;
    if (Math.hypot(carro.x - estrela.x, carro.y - estrela.y) < 38) {
      estado.estrelasColetadas += 1;
      return false;
    }
    return estrela.idade < VIDA_ESTRELA;
  });

  if (!estado.terminou && estado.tempo >= TEMPO_MAXIMO) {
    estado.terminou = true;
    estado.motivoFim = 'tempo';
  }
  return estado;
}
