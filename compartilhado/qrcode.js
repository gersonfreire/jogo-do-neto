// QR Code gerado aqui mesmo, sem biblioteca: modo byte, nível de
// correção M, versões 1 a 6 (cabe um endereço de sala com folga).
// O QR guarda só o endereço da sala com o código — nenhum dado pessoal.

const EXP = new Array(512);
const LOG = new Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}

function multiplicar(a, b) {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

// Polinômio gerador de Reed-Solomon para n bytes de correção.
function geradorRS(n) {
  let polinomio = [1];
  for (let i = 0; i < n; i++) {
    const seguinte = new Array(polinomio.length + 1).fill(0);
    for (let j = 0; j < polinomio.length; j++) {
      seguinte[j] ^= multiplicar(polinomio[j], EXP[i]);
      seguinte[j + 1] ^= polinomio[j];
    }
    polinomio = seguinte;
  }
  return polinomio; // coeficientes do menor para o maior grau
}

function correcaoRS(dados, n) {
  const gerador = geradorRS(n);
  const resto = new Array(n).fill(0);
  for (const byte of dados) {
    const fator = byte ^ resto.shift();
    resto.push(0);
    for (let i = 0; i < n; i++) {
      resto[i] ^= multiplicar(gerador[n - 1 - i], fator);
    }
  }
  return resto;
}

// Versões 1–6, nível M: bytes de dados, correção por bloco, nº de blocos
// (todos do mesmo tamanho nestas versões) e centros de alinhamento.
const VERSOES = [
  null,
  { dados: 16, correcao: 10, blocos: 1, alinhamento: [] },
  { dados: 28, correcao: 16, blocos: 1, alinhamento: [6, 18] },
  { dados: 44, correcao: 26, blocos: 1, alinhamento: [6, 22] },
  { dados: 64, correcao: 18, blocos: 2, alinhamento: [6, 26] },
  { dados: 86, correcao: 24, blocos: 2, alinhamento: [6, 30] },
  { dados: 108, correcao: 16, blocos: 4, alinhamento: [6, 34] },
];

function bytesDoTexto(texto) {
  return [...new TextEncoder().encode(texto)];
}

function escolherVersao(quantidadeBytes) {
  for (let versao = 1; versao < VERSOES.length; versao++) {
    // Cabeçalho do modo byte: 4 bits de modo + 8 bits de tamanho.
    if (12 + quantidadeBytes * 8 <= VERSOES[versao].dados * 8) return versao;
  }
  throw new Error('texto longo demais para o QR Code da sala');
}

function codewordsDeDados(bytes, versao) {
  const { dados } = VERSOES[versao];
  const bits = [];
  const empurrar = (valor, largura) => {
    for (let i = largura - 1; i >= 0; i--) bits.push((valor >> i) & 1);
  };
  empurrar(0b0100, 4); // modo byte
  empurrar(bytes.length, 8);
  for (const byte of bytes) empurrar(byte, 8);
  const capacidade = dados * 8;
  empurrar(0, Math.min(4, capacidade - bits.length)); // terminador
  while (bits.length % 8 !== 0) bits.push(0);
  const preenchimento = [0xec, 0x11];
  for (let i = 0; bits.length < capacidade; i++) empurrar(preenchimento[i % 2], 8);
  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    codewords.push(bits.slice(i, i + 8).reduce((valor, bit) => (valor << 1) | bit, 0));
  }
  return codewords;
}

function intercalar(codewords, versao) {
  const { correcao, blocos } = VERSOES[versao];
  const porBloco = codewords.length / blocos;
  const blocosDados = [];
  const blocosCorrecao = [];
  for (let b = 0; b < blocos; b++) {
    const bloco = codewords.slice(b * porBloco, (b + 1) * porBloco);
    blocosDados.push(bloco);
    blocosCorrecao.push(correcaoRS(bloco, correcao));
  }
  const resultado = [];
  for (let i = 0; i < porBloco; i++) for (const bloco of blocosDados) resultado.push(bloco[i]);
  for (let i = 0; i < correcao; i++) for (const bloco of blocosCorrecao) resultado.push(bloco[i]);
  return resultado;
}

function matrizBase(versao) {
  const tamanho = versao * 4 + 17;
  const modulos = Array.from({ length: tamanho }, () => new Array(tamanho).fill(null));
  const reservado = Array.from({ length: tamanho }, () => new Array(tamanho).fill(false));
  const marcar = (x, y, valor) => {
    if (x < 0 || y < 0 || x >= tamanho || y >= tamanho) return;
    modulos[y][x] = valor;
    reservado[y][x] = true;
  };
  const buscador = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const distancia = Math.max(Math.abs(dx), Math.abs(dy));
        // Anel externo e miolo escuros, anel do meio e respiro claros.
        marcar(cx + dx, cy + dy, distancia !== 2 && distancia < 4);
      }
    }
  };
  buscador(3, 3);
  buscador(tamanho - 4, 3);
  buscador(3, tamanho - 4);
  // Linhas de tempo entre os buscadores.
  for (let i = 8; i < tamanho - 8; i++) {
    marcar(i, 6, i % 2 === 0);
    marcar(6, i, i % 2 === 0);
  }
  // Padrões de alinhamento (fora dos buscadores).
  for (const cy of VERSOES[versao].alinhamento) {
    for (const cx of VERSOES[versao].alinhamento) {
      if ((cx <= 8 && cy <= 8) || (cx >= tamanho - 9 && cy <= 8) || (cx <= 8 && cy >= tamanho - 9)) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          marcar(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }
  // Módulo escuro fixo e reserva da informação de formato.
  marcar(8, tamanho - 8, true);
  for (let i = 0; i < 9; i++) {
    if (!reservado[8][i]) marcar(i, 8, false);
    if (!reservado[i][8]) marcar(8, i, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!reservado[8][tamanho - 1 - i]) marcar(tamanho - 1 - i, 8, false);
    if (!reservado[tamanho - 1 - i][8]) marcar(8, tamanho - 1 - i, false);
  }
  return { tamanho, modulos, reservado };
}

function colocarDados(matriz, codewords, versao) {
  const { tamanho, modulos, reservado } = matriz;
  const bits = [];
  for (const byte of codewords) {
    for (let i = 7; i >= 0; i--) bits.push((byte >> i) & 1);
  }
  const resto = versao === 1 ? 0 : 7; // bits de resto das versões 2–6
  for (let i = 0; i < resto; i++) bits.push(0);
  let indice = 0;
  let subindo = true;
  for (let x = tamanho - 1; x > 0; x -= 2) {
    if (x === 6) x = 5; // pula a coluna de tempo
    for (let passo = 0; passo < tamanho; passo++) {
      const y = subindo ? tamanho - 1 - passo : passo;
      for (const coluna of [x, x - 1]) {
        if (reservado[y][coluna]) continue;
        modulos[y][coluna] = indice < bits.length ? bits[indice] === 1 : false;
        indice++;
      }
    }
    subindo = !subindo;
  }
}

const MASCARAS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x, y) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// Informação de formato: nível M (00) + máscara, com BCH e máscara fixa.
function bitsDeFormato(mascara) {
  const dados = (0b00 << 3) | mascara;
  let resto = dados;
  for (let i = 0; i < 10; i++) resto = (resto << 1) ^ (((resto >> 9) & 1) * 0x537);
  return (((dados << 10) | (resto & 0x3ff)) ^ 0x5412) & 0x7fff;
}

function colocarFormato(matriz, mascara) {
  const { tamanho, modulos } = matriz;
  const bits = bitsDeFormato(mascara);
  const bit = (i) => ((bits >> i) & 1) === 1;
  // Primeira cópia, ao redor do buscador superior esquerdo.
  const posicoes1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  posicoes1.forEach(([x, y], i) => { modulos[y][x] = bit(14 - i); });
  // Segunda cópia, dividida entre os outros dois buscadores.
  for (let i = 0; i < 7; i++) modulos[tamanho - 1 - i][8] = bit(14 - i);
  for (let i = 0; i < 8; i++) modulos[8][tamanho - 8 + i] = bit(7 - i);
  modulos[tamanho - 8][8] = true; // módulo escuro
}

// Penalidades do padrão, para escolher a máscara mais legível.
function penalidade(modulos) {
  const tamanho = modulos.length;
  let pontos = 0;
  const linhas = [...modulos, ...modulos[0].map((_, x) => modulos.map((linha) => linha[x]))];
  for (const linha of linhas) {
    let cor = linha[0];
    let sequencia = 1;
    for (let i = 1; i <= tamanho; i++) {
      if (i < tamanho && linha[i] === cor) sequencia++;
      else {
        if (sequencia >= 5) pontos += 3 + (sequencia - 5);
        cor = linha[i];
        sequencia = 1;
      }
    }
    // Padrão parecido com buscador, com respiro claro de um lado.
    const texto = linha.map((v) => (v ? '1' : '0')).join('');
    for (const padrao of ['00001011101', '10111010000']) {
      let posicao = texto.indexOf(padrao);
      while (posicao !== -1) {
        pontos += 40;
        posicao = texto.indexOf(padrao, posicao + 1);
      }
    }
  }
  for (let y = 0; y < tamanho - 1; y++) {
    for (let x = 0; x < tamanho - 1; x++) {
      const cor = modulos[y][x];
      if (modulos[y][x + 1] === cor && modulos[y + 1][x] === cor && modulos[y + 1][x + 1] === cor) {
        pontos += 3;
      }
    }
  }
  const escuros = modulos.flat().filter(Boolean).length;
  const percentual = (escuros * 100) / (tamanho * tamanho);
  pontos += Math.floor(Math.abs(percentual - 50) / 5) * 10;
  return pontos;
}

// Gera a matriz do QR Code: true = módulo escuro. Sem a margem clara;
// quem desenha acrescenta a margem ao redor.
export function gerarQRCode(texto) {
  const bytes = bytesDoTexto(String(texto));
  const versao = escolherVersao(bytes.length);
  const codewords = intercalar(codewordsDeDados(bytes, versao), versao);
  let melhor = null;
  for (let mascara = 0; mascara < 8; mascara++) {
    const matriz = matrizBase(versao);
    colocarDados(matriz, codewords, versao);
    for (let y = 0; y < matriz.tamanho; y++) {
      for (let x = 0; x < matriz.tamanho; x++) {
        if (!matriz.reservado[y][x] && MASCARAS[mascara](x, y)) {
          matriz.modulos[y][x] = !matriz.modulos[y][x];
        }
      }
    }
    colocarFormato(matriz, mascara);
    const pontos = penalidade(matriz.modulos);
    if (!melhor || pontos < melhor.pontos) melhor = { pontos, matriz, mascara };
  }
  return {
    versao,
    tamanho: melhor.matriz.tamanho,
    mascara: melhor.mascara,
    modulos: melhor.matriz.modulos,
  };
}
