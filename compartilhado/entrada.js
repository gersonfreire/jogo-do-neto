// Entrada do jogador, juntando todas as origens ao mesmo tempo:
// dedo no botão, outro dedo no "devagar", tecla segurada e mouse na pista.
// Cada origem segura o seu campo; soltar uma não solta as outras.
// Só existem três campos possíveis: esquerda, direita e devagar.

export const CAMPOS_ENTRADA = ['esquerda', 'direita', 'devagar'];

export function criarEntrada() {
  const origens = new Map(); // origem -> campo

  return {
    pressionar(origem, campo) {
      if (!CAMPOS_ENTRADA.includes(campo)) return;
      origens.set(String(origem), campo);
    },
    soltar(origem) {
      origens.delete(String(origem));
    },
    soltarTudo() {
      origens.clear();
    },
    // Estado atual para entregar ao passo do jogo.
    estado() {
      const estado = { esquerda: false, direita: false, devagar: false };
      for (const campo of origens.values()) estado[campo] = true;
      return estado;
    },
    // Um campo está apertado por alguma origem? (para pintar o botão)
    apertado(campo) {
      for (const valor of origens.values()) if (valor === campo) return true;
      return false;
    },
  };
}
