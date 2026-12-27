// Reações prontas: a única "conversa" dentro do jogo. Lista fechada,
// sem texto livre, sem nome digitado — o cliente só pode mandar um
// destes quatro ids, e o servidor confere o limite de frequência para
// a tela não virar bagunça. Lógica pura, a mesma no servidor e nos
// testes; quem desenha a reação flutuando é o cliente.

export const REACOES = [
  { id: 'coracao', emoji: '❤️', rotulo: 'Coração' },
  { id: 'palmas', emoji: '👏', rotulo: 'Palmas' },
  { id: 'bandeirinha', emoji: '🏁', rotulo: 'Bandeirinha' },
  { id: 'boa', emoji: '👍', rotulo: 'Boa!' },
];

// Uma reação a cada dois segundos por jogador: dá para comemorar sem
// inundar a tela dos outros.
export const INTERVALO_MINIMO_REACAO_MS = 2000;
// Quanto tempo cada reação fica aparecendo na tela de todo mundo.
export const DURACAO_REACAO_MS = 3500;
// Teto de reações visíveis ao mesmo tempo na sala.
export const MAX_REACOES_VISIVEIS = 8;

export function reacaoValida(id) {
  return REACOES.find((reacao) => reacao.id === id) || null;
}

// Pode mandar outra reação agora? ultimaEm é o instante (ms) da última
// reação aceita deste jogador, ou null/0 se ele ainda não mandou.
export function podeReagir(ultimaEm, agoraMs) {
  if (!Number.isFinite(ultimaEm) || ultimaEm <= 0) return true;
  return agoraMs - ultimaEm >= INTERVALO_MINIMO_REACAO_MS;
}

// Tira da lista as reações velhas e corta no teto visível, mantendo as
// mais novas. Devolve uma lista nova, sem mexer na original.
export function reacoesVisiveis(reacoes, agoraMs) {
  const vivas = (Array.isArray(reacoes) ? reacoes : [])
    .filter((reacao) => reacao && agoraMs - reacao.enviadaEm < DURACAO_REACAO_MS);
  return vivas.slice(-MAX_REACOES_VISIVEIS);
}
