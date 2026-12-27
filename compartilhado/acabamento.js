// Acabamento da etapa 4, em lógica pura: as notinhas dos sons, os
// confetes da comemoração e as preferências de som e movimento. Quem
// toca o som e desenha é o cliente; aqui só ficam as decisões, para
// dar para testar sem navegador. Nenhum arquivo de som: as notas são
// geradas no aparelho, baixinhas e sem buzina estridente.

// Sequências de notas [frequência em Hz, duração em segundos] de cada
// sonzinho. Tudo em região calma, volume baixo no cliente.
export const SONS = {
  estrela: [[880, 0.09], [1318, 0.14]],
  portao: [[659, 0.08], [784, 0.1]],
  volta: [[784, 0.09], [988, 0.09], [1175, 0.16]],
  luz: [[523, 0.12]],
  largada: [[784, 0.1], [1047, 0.22]],
  grama: [[392, 0.09], [330, 0.12]],
  reacao: [[988, 0.07], [1175, 0.09]],
  fim: [[659, 0.11], [784, 0.11], [988, 0.11], [1318, 0.3]],
};

export function notasDoSom(nome) {
  return SONS[nome] || null;
}

// O motorzinho: um ronco grave e baixinho que sobe um pouco com a
// velocidade e desce na grama. Sempre entre 45 e 95 Hz — ronco de
// brinquedo, nunca sirene.
export function frequenciaMotor({ velocidade = 0, naGrama = false, devagar = false } = {}) {
  const vel = Number.isFinite(velocidade) ? Math.max(0, Math.min(300, velocidade)) : 0;
  let frequencia = 48 + (vel / 300) * 42;
  if (naGrama) frequencia -= 8;
  if (devagar) frequencia -= 6;
  return Math.max(45, Math.min(95, Math.round(frequencia)));
}

// Preferências de quem joga: som ligado e movimento reduzido. Ficam só
// no aparelho (o cliente guarda as duas escolhas), nunca vão para o
// servidor e não dizem nada sobre quem a pessoa é.
export function preferenciasPadrao({ movimentoReduzidoDoAparelho = false } = {}) {
  return { som: true, movimentoReduzido: movimentoReduzidoDoAparelho === true };
}

export function normalizarPreferencias(bruto, opcoes = {}) {
  const padrao = preferenciasPadrao(opcoes);
  if (!bruto || typeof bruto !== 'object') return padrao;
  return {
    som: typeof bruto.som === 'boolean' ? bruto.som : padrao.som,
    movimentoReduzido: typeof bruto.movimentoReduzido === 'boolean'
      ? bruto.movimentoReduzido
      : padrao.movimentoReduzido,
  };
}

export function alternarPreferencia(preferencias, campo) {
  const atuais = normalizarPreferencias(preferencias);
  if (campo !== 'som' && campo !== 'movimentoReduzido') return atuais;
  return { ...atuais, [campo]: !atuais[campo] };
}

// Confetes da comemoração: papelzinhos coloridos caindo devagar, com
// balanço. Com movimento reduzido não cai nada — a comemoração fica
// nas bandeirinhas paradas e no resultado. Aleatório com semente para
// os testes repetirem a mesma chuva.
export const CORES_CONFETE = ['#e63946', '#ffb703', '#2a9d3a', '#1d7ed6', '#7b2cbf', '#f76707'];
export const MAX_CONFETES = 90;

function aleatorioComSemente(semente) {
  let estado = (Math.floor(Math.abs(semente)) % 2147483647) || 1;
  return () => {
    estado = (estado * 16807) % 2147483647;
    return (estado - 1) / 2147483646;
  };
}

export function criarConfetes({
  largura = 960, altura = 640, quantidade = 70, semente = 1, movimentoReduzido = false,
} = {}) {
  if (movimentoReduzido) return [];
  const total = Math.max(0, Math.min(MAX_CONFETES, Math.floor(quantidade) || 0));
  const aleatorio = aleatorioComSemente(semente);
  return Array.from({ length: total }, () => ({
    x: aleatorio() * largura,
    y: -aleatorio() * altura * 0.7,
    largura: 7 + aleatorio() * 7,
    altura: 10 + aleatorio() * 8,
    cor: CORES_CONFETE[Math.floor(aleatorio() * CORES_CONFETE.length)],
    velocidade: 55 + aleatorio() * 70, // cai devagar, sem susto
    balanco: aleatorio() * Math.PI * 2,
    giro: (aleatorio() - 0.5) * 2.4,
    angulo: aleatorio() * Math.PI,
  }));
}

// Um passo da chuva de confetes. Quem sai por baixo some; a lista
// vazia diz ao cliente que a comemoração acabou.
export function passoConfetes(confetes, dt, { largura = 960, altura = 640 } = {}) {
  const passoSeguro = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.05) : 0;
  const restantes = [];
  for (const confete of Array.isArray(confetes) ? confetes : []) {
    confete.y += confete.velocidade * passoSeguro;
    confete.balanco += passoSeguro * 2.2;
    confete.x += Math.sin(confete.balanco) * 26 * passoSeguro;
    confete.angulo += confete.giro * passoSeguro;
    if (confete.x < -20) confete.x = largura + 10;
    if (confete.x > largura + 20) confete.x = -10;
    if (confete.y - confete.altura <= altura) restantes.push(confete);
  }
  return restantes;
}

// Bandeirinhas de festa penduradas no topo da tela de fim: posições ao
// longo de uma cordinha com uma barriguinha no meio. Paradas sempre —
// enfeite não precisa balançar.
export function bandeirinhas({ largura = 960, quantidade = 12 } = {}) {
  const total = Math.max(2, Math.min(24, Math.floor(quantidade) || 12));
  return Array.from({ length: total }, (_, i) => {
    const fracao = total === 1 ? 0.5 : i / (total - 1);
    return {
      x: 24 + fracao * (largura - 48),
      y: 14 + Math.sin(fracao * Math.PI) * 26,
      cor: CORES_CONFETE[i % CORES_CONFETE.length],
    };
  });
}
