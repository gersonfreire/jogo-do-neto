// Reconexão depois de uma queda de conexão (Wi-Fi, troca de rede,
// aba recarregada): a vaga do jogador fica guardada por 20 segundos e
// o aparelho volta sozinho com um token secreto que só ele conhece.
// O token não é dado pessoal: nasce com o jogador, fica só na aba do
// navegador e some quando a sala fecha ou o prazo acaba.

export const PRAZO_RECONEXAO_MS = 20 * 1000;
// Token de 24 bytes em hexadecimal: impossível de adivinhar, curto o
// bastante para caber numa mensagem pequena.
export const TAMANHO_TOKEN_RECONEXAO = 48;

// Espera entre uma tentativa e outra: começa rápido (a queda costuma
// ser um soluço) e desacelera para não martelar o servidor.
const ATRASOS_MS = [400, 800, 1200, 2000, 3000, 4000];

export function atrasoDaTentativa(tentativa) {
  const indice = Number.isFinite(tentativa)
    ? Math.min(Math.max(Math.floor(tentativa), 0), ATRASOS_MS.length - 1)
    : 0;
  return ATRASOS_MS[indice];
}

export function deveContinuarTentando(inicioMs, agoraMs, prazoMs = PRAZO_RECONEXAO_MS) {
  return Number.isFinite(inicioMs) && Number.isFinite(agoraMs)
    && agoraMs - inicioMs < prazoMs;
}

export function segundosRestantes(prazoAteMs, agoraMs) {
  if (!Number.isFinite(prazoAteMs) || !Number.isFinite(agoraMs)) return 0;
  return Math.max(0, Math.ceil((prazoAteMs - agoraMs) / 1000));
}

export function tokenValido(token) {
  return typeof token === 'string'
    && token.length === TAMANHO_TOKEN_RECONEXAO
    && /^[a-f0-9]+$/.test(token);
}

// O que a aba guarda para voltar à sala: só o código e o token.
// Qualquer outra coisa guardada (versão antiga, lixo) é descartada.
export function normalizarSessaoGuardada(valor) {
  if (!valor || typeof valor !== 'object') return null;
  const codigo = String(valor.codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (codigo.length !== 6 || !tokenValido(valor.token)) return null;
  return { codigo, token: valor.token };
}
