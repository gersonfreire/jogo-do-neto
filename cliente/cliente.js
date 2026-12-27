import {
  MUNDO, LARGURA_PISTA, LINHA_CENTRAL, PORTÕES, TEMPO_MAXIMO,
  VOLTAS_PARA_VENCER, criarCorrida, passo, pontoMaisProximo, diferencaAngulo,
} from '/compartilhado/jogo.js';
import { CORES, DESENHOS } from '/compartilhado/multiplayer.js';
import { gerarQRCode } from '/compartilhado/qrcode.js';
import { criarEntrada } from '/compartilhado/entrada.js';
import {
  alternarPreferencia, bandeirinhas, criarConfetes, frequenciaMotor,
  normalizarPreferencias, notasDoSom, passoConfetes,
} from '/compartilhado/acabamento.js';
import { DURACAO_REACAO_MS, INTERVALO_MINIMO_REACAO_MS } from '/compartilhado/reacoes.js';
import {
  PRAZO_RECONEXAO_MS, atrasoDaTentativa, deveContinuarTentando,
  normalizarSessaoGuardada, segundosRestantes,
} from '/compartilhado/reconexao.js';
import { codigoLimpo, enderecoDoConvite, textoDoConvite } from '/compartilhado/convite.js';

const tela = document.getElementById('tela');
const ctx = tela.getContext('2d');
const placar = document.getElementById('placar');
const placarJogadores = document.getElementById('placar-jogadores');
const barra = document.getElementById('relogio-barra');
const aviso = document.getElementById('aviso');
const avisoTexto = document.getElementById('aviso-texto');
const botaoComecar = document.getElementById('botao-comecar');
const botaoVoltarInicio = document.getElementById('botao-voltar-inicio');
const botaoPausa = document.getElementById('botao-pausa');
const telaInicio = document.getElementById('tela-inicio');
const telaEspera = document.getElementById('tela-espera');
const telaContagem = document.getElementById('tela-contagem');
const luzesLargada = document.getElementById('luzes-largada');
const telaFimMulti = document.getElementById('tela-fim-multi');
const erroInicio = document.getElementById('erro-inicio');
const erroEspera = document.getElementById('erro-espera');
const campoCodigo = document.getElementById('campo-codigo');
const telaComoJogar = document.getElementById('tela-como-jogar');
const barraReacoes = document.getElementById('reacoes');
const reacoesFlutuantes = document.getElementById('reacoes-flutuantes');
const botaoSom = document.getElementById('botao-som');
const botaoMovimento = document.getElementById('botao-movimento');
const bandeirinhasAviso = document.getElementById('bandeirinhas-aviso');
const avisoConexao = document.getElementById('aviso-conexao');

const entrada = criarEntrada();
let modo = 'inicio'; // 'inicio' | 'sozinho' | 'multi'
let estado = criarCorrida({ semente: Date.now() % 100000 });
let correndo = false;
let pausado = false;
let ultimoQuadro = null;
let placarMostrado = '';
let fichasMostradas = '';

// Escolha do carrinho (desenho e cor), feita na tela inicial.
const escolha = { desenho: DESENHOS[0].id, cor: CORES[0].id };

// Multiplayer: conexão e última foto da sala que o servidor mandou.
let conexao = null;
let acaoAoConectar = null;
let fotoSala = null;
let fotosCorrida = []; // { recebidoEm, corrida } para interpolar
let ultimaEntradaEnviada = '';
let luzVerdeAte = 0;

// Reconexão: código + token secreto ficam só nesta aba (sessionStorage),
// para voltar à mesma vaga se o Wi-Fi cair ou a página recarregar.
const CHAVE_SESSAO = 'volta-dos-carrinhos:sessao';
let sessaoGuardada = null;
try {
  sessaoGuardada = normalizarSessaoGuardada(
    JSON.parse(sessionStorage.getItem(CHAVE_SESSAO) || 'null'),
  );
} catch { sessaoGuardada = null; }
let tentandoReconexao = false;
let inicioReconexao = 0;
let tentativaReconexao = 0;
let temporizadorReconexao = null;
let relogioReconexao = null;

function guardarSessao(codigo, token) {
  const sessao = normalizarSessaoGuardada({ codigo, token });
  if (!sessao) return;
  sessaoGuardada = sessao;
  try { sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao)); } catch { /* sem guardar */ }
}

function limparSessaoGuardada() {
  sessaoGuardada = null;
  try { sessionStorage.removeItem(CHAVE_SESSAO); } catch { /* sem guardar */ }
}

function cancelarReconexao() {
  tentandoReconexao = false;
  tentativaReconexao = 0;
  if (temporizadorReconexao) clearTimeout(temporizadorReconexao);
  if (relogioReconexao) clearInterval(relogioReconexao);
  temporizadorReconexao = null;
  relogioReconexao = null;
  mostrar(avisoConexao, false);
}

function atualizarAvisoReconexao() {
  const restantes = segundosRestantes(inicioReconexao + PRAZO_RECONEXAO_MS, Date.now());
  avisoConexao.textContent = restantes > 0
    ? `📶 A conexão caiu. Tentando voltar… (${restantes}s)`
    : '📶 A conexão caiu. Tentando voltar…';
  mostrar(avisoConexao, true);
}

function mostrar(elemento, mostrarElemento) {
  elemento.classList.toggle('escondido', !mostrarElemento);
}

function mostrarSo(painel) {
  for (const item of [telaInicio, telaComoJogar, telaEspera, telaFimMulti, aviso]) {
    mostrar(item, item === painel);
  }
}


// ---------- preferências: som e movimento ----------
// Só as duas escolhas ficam guardadas neste aparelho; nada vai para o
// servidor. Quem já pediu movimento reduzido no aparelho começa assim.
const CHAVE_PREFERENCIAS = 'volta-dos-carrinhos:preferencias';
let preferencias = normalizarPreferencias(null, {
  movimentoReduzidoDoAparelho: matchMedia('(prefers-reduced-motion: reduce)').matches,
});
try {
  preferencias = normalizarPreferencias(
    JSON.parse(localStorage.getItem(CHAVE_PREFERENCIAS) || 'null'),
    { movimentoReduzidoDoAparelho: preferencias.movimentoReduzido },
  );
} catch { /* aparelho sem guardar: vale o padrão */ }

function aplicarPreferencias() {
  document.body.classList.toggle('movimento-reduzido', preferencias.movimentoReduzido);
  botaoSom.textContent = preferencias.som ? '🔊 Som ligado' : '🔇 Som desligado';
  botaoSom.setAttribute('aria-pressed', String(preferencias.som));
  botaoMovimento.textContent = preferencias.movimentoReduzido
    ? '🐢 Movimento reduzido'
    : '✨ Movimento normal';
  botaoMovimento.setAttribute('aria-pressed', String(preferencias.movimentoReduzido));
  if (!preferencias.som) pararMotor();
  if (preferencias.movimentoReduzido) confetes = [];
  try {
    localStorage.setItem(CHAVE_PREFERENCIAS, JSON.stringify(preferencias));
  } catch { /* sem guardar, a escolha vale nesta visita */ }
}
botaoSom.addEventListener('click', () => {
  preferencias = alternarPreferencia(preferencias, 'som');
  aplicarPreferencias();
  if (preferencias.som) tocarSom('reacao');
  botaoSom.blur();
});
botaoMovimento.addEventListener('click', () => {
  preferencias = alternarPreferencia(preferencias, 'movimentoReduzido');
  aplicarPreferencias();
  botaoMovimento.blur();
});

// ---------- sons gerados no aparelho, baixinhos ----------
// Nenhum arquivo de som: notinhas suaves e um ronco grave de motorzinho,
// sempre com volume baixo e sem buzina. O som só nasce depois de um
// toque na tela, como os navegadores pedem.
let audio = null;
let motor = null;
let ultimoSomGrama = 0;

function garantirAudio() {
  if (!preferencias.som) return null;
  if (!audio) {
    const Contexto = window.AudioContext || window.webkitAudioContext;
    if (!Contexto) return null;
    audio = new Contexto();
  }
  if (audio.state === 'suspended') audio.resume();
  return audio;
}
document.addEventListener('pointerdown', () => garantirAudio());

function tocarSom(nome) {
  const contexto = garantirAudio();
  const notas = notasDoSom(nome);
  if (!contexto || !notas) return;
  let quando = contexto.currentTime;
  for (const [frequencia, duracao] of notas) {
    const oscilador = contexto.createOscillator();
    const volume = contexto.createGain();
    oscilador.type = 'sine';
    oscilador.frequency.value = frequencia;
    volume.gain.setValueAtTime(0.0001, quando);
    volume.gain.exponentialRampToValueAtTime(0.12, quando + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, quando + duracao);
    oscilador.connect(volume).connect(contexto.destination);
    oscilador.start(quando);
    oscilador.stop(quando + duracao + 0.02);
    quando += duracao;
  }
}

function atualizarMotor({ velocidade = 0, naGrama = false, devagar = false } = {}) {
  const contexto = garantirAudio();
  if (!contexto) return;
  if (!motor) {
    const oscilador = contexto.createOscillator();
    const filtro = contexto.createBiquadFilter();
    const volume = contexto.createGain();
    oscilador.type = 'triangle';
    filtro.type = 'lowpass';
    filtro.frequency.value = 320;
    volume.gain.value = 0.0001;
    oscilador.connect(filtro).connect(volume).connect(contexto.destination);
    oscilador.start();
    motor = { oscilador, volume };
  }
  const agora = contexto.currentTime;
  motor.oscilador.frequency.setTargetAtTime(
    frequenciaMotor({ velocidade, naGrama, devagar }), agora, 0.08,
  );
  motor.volume.gain.setTargetAtTime(0.035, agora, 0.1);
}

function pararMotor() {
  if (!motor || !audio) return;
  motor.volume.gain.setTargetAtTime(0.0001, audio.currentTime, 0.05);
}

function somDaGrama() {
  const agora = performance.now();
  if (agora - ultimoSomGrama < 1500) return;
  ultimoSomGrama = agora;
  tocarSom('grama');
}

// ---------- confetes e bandeirinhas da comemoração ----------
let confetes = [];
let ultimoConfete = null;

function comemorar() {
  confetes = criarConfetes({
    largura: MUNDO.largura,
    altura: MUNDO.altura,
    semente: Date.now() % 100000,
    movimentoReduzido: preferencias.movimentoReduzido,
  });
  ultimoConfete = null;
}

function desenharComemoracao(agora) {
  if (confetes.length > 0) {
    const dt = ultimoConfete === null ? 1 / 60 : (agora - ultimoConfete) / 1000;
    ultimoConfete = agora;
    confetes = passoConfetes(confetes, dt, { largura: MUNDO.largura, altura: MUNDO.altura });
    for (const confete of confetes) {
      ctx.save();
      ctx.translate(confete.x, confete.y);
      ctx.rotate(confete.angulo);
      ctx.fillStyle = confete.cor;
      ctx.fillRect(-confete.largura / 2, -confete.altura / 2, confete.largura, confete.altura);
      ctx.restore();
    }
  }
  const celebrando = (modo === 'multi' && fotoSala?.fase === 'fim')
    || (modo === 'sozinho' && estado.terminou);
  if (celebrando) {
    // Cordinha com bandeirinhas paradas no topo da pista.
    ctx.strokeStyle = '#17324a88';
    ctx.lineWidth = 3;
    ctx.beginPath();
    bandeirinhas({ largura: MUNDO.largura }).forEach((bandeira, i) => {
      if (i === 0) ctx.moveTo(bandeira.x, bandeira.y);
      else ctx.lineTo(bandeira.x, bandeira.y);
    });
    ctx.stroke();
    for (const bandeira of bandeirinhas({ largura: MUNDO.largura })) {
      ctx.fillStyle = bandeira.cor;
      ctx.beginPath();
      ctx.moveTo(bandeira.x - 13, bandeira.y);
      ctx.lineTo(bandeira.x + 13, bandeira.y);
      ctx.lineTo(bandeira.x, bandeira.y + 30);
      ctx.closePath();
      ctx.fill();
    }
  }
}

// ---------- reações prontas ----------
const reacoesJaMostradas = new Set();
let reacaoEmEsperaAte = 0;

function mostrarReacoes(reacoes) {
  for (const reacao of reacoes || []) {
    const chave = `${fotoSala?.codigo || ''}:${reacao.id}`;
    if (reacoesJaMostradas.has(chave)) continue;
    reacoesJaMostradas.add(chave);
    const bolha = document.createElement('div');
    bolha.className = 'reacao-flutuante';
    const desenho = DESENHOS.find((d) => d.id === reacao.desenho) || DESENHOS[0];
    bolha.textContent = reacao.reacao === 'boa'
      ? `${reacao.emoji} Boa! ${desenho.emoji} ${reacao.nome}`
      : `${reacao.emoji} ${desenho.emoji} ${reacao.nome}`;
    reacoesFlutuantes.appendChild(bolha);
    while (reacoesFlutuantes.children.length > 4) {
      reacoesFlutuantes.firstElementChild.remove();
    }
    setTimeout(() => bolha.remove(), DURACAO_REACAO_MS);
    tocarSom('reacao');
  }
}

function pintarBotoesReacao() {
  const emEspera = performance.now() < reacaoEmEsperaAte;
  barraReacoes.querySelectorAll('button').forEach((botao) => {
    botao.disabled = emEspera;
  });
}
barraReacoes.addEventListener('click', (evento) => {
  const botao = evento.target.closest('button');
  if (!botao || modo !== 'multi' || performance.now() < reacaoEmEsperaAte) return;
  reacaoEmEsperaAte = performance.now() + INTERVALO_MINIMO_REACAO_MS;
  pintarBotoesReacao();
  setTimeout(pintarBotoesReacao, INTERVALO_MINIMO_REACAO_MS + 30);
  enviar({ tipo: 'reacao', reacao: botao.dataset.reacao });
  botao.blur();
});

// ---------- desenho da pista e dos carrinhos ----------

function desenharPista() {
  ctx.fillStyle = '#7ec850'; // grama
  ctx.fillRect(0, 0, MUNDO.largura, MUNDO.altura);
  ctx.font = '20px serif';
  for (const [x, y] of [[90, 80], [860, 90], [120, 560], [850, 550], [480, 320], [330, 300], [640, 340]]) {
    ctx.fillText('🌼', x, y);
  }
  const caminho = () => {
    ctx.beginPath();
    LINHA_CENTRAL.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
  };
  caminho();
  ctx.strokeStyle = '#ffffff'; // borda branca
  ctx.lineWidth = LARGURA_PISTA + 14;
  ctx.lineJoin = 'round';
  ctx.stroke();
  caminho();
  ctx.strokeStyle = '#5b6670'; // asfalto
  ctx.lineWidth = LARGURA_PISTA;
  ctx.stroke();
  caminho();
  ctx.strokeStyle = '#ffffffaa'; // faixa do meio
  ctx.lineWidth = 5;
  ctx.setLineDash([22, 26]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function desenharSeta(x, y, angulo, cor, tamanho) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angulo);
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.moveTo(tamanho, 0);
  ctx.lineTo(-tamanho * 0.55, -tamanho * 0.72);
  ctx.lineTo(-tamanho * 0.55, tamanho * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// proximoPortao e carro são do jogador desta tela: só o portão dele brilha.
function desenharPortoes(proximoPortao, carro, mostrarSeta) {
  const desenhos = ['🏁', '❤️', '🌙', '🎈'];
  PORTÕES.forEach((portao, i) => {
    const proximo = i === proximoPortao && mostrarSeta;
    ctx.save();
    ctx.translate(portao.x, portao.y);
    ctx.rotate(portao.angulo);
    ctx.fillStyle = proximo ? '#ffb703' : '#ffffff55';
    ctx.fillRect(-7, -LARGURA_PISTA / 2, 14, LARGURA_PISTA);
    ctx.restore();
    ctx.font = proximo ? '44px serif' : '30px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(desenhos[i], portao.x, portao.y - LARGURA_PISTA / 2 - 24);
  });
  if (mostrarSeta && carro) {
    const alvo = PORTÕES[proximoPortao];
    const angulo = Math.atan2(alvo.y - carro.y, alvo.x - carro.x);
    desenharSeta(
      carro.x + Math.cos(angulo) * 64,
      carro.y + Math.sin(angulo) * 64,
      angulo, '#ffb703', 18,
    );
  }
}

// Na grama, uma setinha verde aponta de volta para o meio da pista.
function desenharVoltaParaPista(carro) {
  if (!carro || !carro.naGrama) return;
  const meio = pontoMaisProximo(carro.x, carro.y);
  const angulo = Math.atan2(meio.y - carro.y, meio.x - carro.x);
  desenharSeta(
    carro.x + Math.cos(angulo) * 52,
    carro.y + Math.sin(angulo) * 52,
    angulo, '#2a9d3a', 15,
  );
}

function desenharEstrelas(estrelas) {
  ctx.font = '36px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const estrela of estrelas) ctx.fillText('⭐', estrela.x, estrela.y);
}

function retanguloArredondado(x, y, largura, altura, raio) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, largura, altura, raio);
  else ctx.rect(x, y, largura, altura);
  ctx.fill();
}

function desenharCarrinho({
  x, y, angulo, desenho = 'carro', cor = 'vermelho', eu = false,
  esperandoReconexao = false,
}) {
  const cores = CORES.find((c) => c.id === cor) || CORES[0];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angulo);
  if (eu) { // anel amarelo: "esse sou eu", sem depender só da cor
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#222'; // rodinhas
  if (desenho === 'trator') {
    for (const [rx, ry, w, h] of [[14, -20, 12, 7], [14, 13, 12, 7], [-30, -24, 20, 10], [-30, 14, 20, 10]]) {
      ctx.fillRect(rx, ry, w, h);
    }
  } else {
    for (const [rx, ry] of [[16, -20], [16, 14], [-22, -20], [-22, 14]]) ctx.fillRect(rx, ry, 14, 7);
  }
  ctx.fillStyle = cores.corpo;
  if (desenho === 'onibus') {
    retanguloArredondado(-36, -20, 74, 40, 12);
    ctx.fillStyle = cores.cabine;
    for (const wx of [-28, -12, 4, 20]) retanguloArredondado(wx, -14, 11, 28, 4);
  } else if (desenho === 'caminhao') {
    retanguloArredondado(-36, -20, 44, 40, 5); // baú
    ctx.fillStyle = cores.cabine;
    retanguloArredondado(10, -17, 24, 34, 8); // cabine
  } else if (desenho === 'trator') {
    retanguloArredondado(-16, -16, 46, 32, 10);
    ctx.fillStyle = cores.cabine;
    retanguloArredondado(-24, -14, 24, 28, 8);
  } else {
    retanguloArredondado(-30, -19, 62, 38, 14);
    ctx.fillStyle = cores.cabine;
    retanguloArredondado(-12, -14, 26, 28, 9);
  }
  ctx.fillStyle = '#fff'; // faróis
  ctx.beginPath(); ctx.arc(31, -10, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(31, 10, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (esperandoReconexao) {
    // Esperando no acostamento: reloginho por cima do carrinho.
    ctx.font = '30px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⏳', x, y - 52);
  }
}

// Posições interpoladas entre as fotos do servidor, para o movimento
// ficar suave mesmo com foto nova só 15 vezes por segundo.
function corridaInterpolada(agora) {
  if (fotosCorrida.length === 0) return null;
  const alvo = agora - 90; // um passinho atrás, entre duas fotos
  let anterior = fotosCorrida[0];
  let seguinte = null;
  for (const foto of fotosCorrida) {
    if (foto.recebidoEm <= alvo) anterior = foto;
    else { seguinte = foto; break; }
  }
  if (!seguinte) {
    // Foto mais nova que o alvo: avança um pouquinho pela velocidade.
    const avanco = Math.min(0.09, Math.max(0, (alvo - anterior.recebidoEm) / 1000));
    return {
      ...anterior.corrida,
      jogadores: anterior.corrida.jogadores.map((jogador) => ({
        ...jogador,
        x: jogador.x + Math.cos(jogador.angulo) * jogador.velocidade * avanco,
        y: jogador.y + Math.sin(jogador.angulo) * jogador.velocidade * avanco,
      })),
    };
  }
  const trecho = seguinte.recebidoEm - anterior.recebidoEm;
  const fracao = trecho > 0 ? Math.min(1, Math.max(0, (alvo - anterior.recebidoEm) / trecho)) : 1;
  return {
    ...seguinte.corrida,
    jogadores: seguinte.corrida.jogadores.map((jogador) => {
      const antes = anterior.corrida.jogadores.find((j) => j.id === jogador.id);
      if (!antes) return jogador;
      return {
        ...jogador,
        x: antes.x + (jogador.x - antes.x) * fracao,
        y: antes.y + (jogador.y - antes.y) * fracao,
        angulo: antes.angulo + diferencaAngulo(jogador.angulo, antes.angulo) * fracao,
      };
    }),
  };
}

function desenhar(agora = performance.now()) {
  desenharPista();
  if (modo === 'multi' && fotoSala) {
    const corrida = corridaInterpolada(agora);
    const eu = corrida?.jogadores.find((j) => j.id === fotoSala.meuId);
    const correndoAgora = fotoSala.fase === 'correndo';
    desenharPortoes(eu?.proximoPortao ?? 1, eu, correndoAgora);
    if (correndoAgora) desenharVoltaParaPista(eu);
    desenharEstrelas(corrida?.estrelas || []);
    for (const jogador of corrida?.jogadores || []) {
      desenharCarrinho({ ...jogador, eu: jogador.id === fotoSala.meuId });
    }
    const restante = corrida?.tempoRestante ?? TEMPO_MAXIMO;
    barra.style.width = `${Math.max(0, (restante / TEMPO_MAXIMO) * 100)}%`;
    atualizarPlacarMulti(corrida);
    desenharComemoracao(agora);
    return;
  }
  desenharPortoes(estado.proximoPortao, estado.carrinho, correndo && !estado.terminou);
  if (correndo && !estado.terminou) desenharVoltaParaPista(estado.carrinho);
  desenharEstrelas(estado.estrelas);
  desenharCarrinho({ ...estado.carrinho, desenho: escolha.desenho, cor: escolha.cor, eu: modo === 'sozinho' });
  if (modo === 'sozinho') {
    const volta = Math.min(estado.volta, VOLTAS_PARA_VENCER);
    const textoPlacar = `Volta ${volta} de ${VOLTAS_PARA_VENCER} · ⭐ ${estado.estrelasColetadas}`;
    if (textoPlacar !== placarMostrado) {
      placarMostrado = textoPlacar;
      placar.textContent = textoPlacar;
    }
    barra.style.width = `${Math.max(0, 100 - (estado.tempo / TEMPO_MAXIMO) * 100)}%`;
  }
  desenharComemoracao(agora);
}

function atualizarPlacarMulti(corrida) {
  if (!corrida || !fotoSala) return;
  const fichas = corrida.jogadores.map((jogador) => {
    const desenho = DESENHOS.find((d) => d.id === jogador.desenho) || DESENHOS[0];
    const eu = jogador.id === fotoSala.meuId;
    const esperando = jogador.esperandoReconexao ? ' ⏳ esperando voltar' : '';
    return `<span class="ficha-jogador${eu ? ' eu' : ''}${jogador.esperandoReconexao ? ' esperando' : ''}">${desenho.emoji} ${jogador.nome} · volta ${jogador.volta}/${VOLTAS_PARA_VENCER} · ⭐ ${jogador.estrelasColetadas}${esperando}</span>`;
  }).join('');
  if (fichas !== fichasMostradas) {
    fichasMostradas = fichas;
    placarJogadores.innerHTML = fichas;
  }
  const eu = corrida.jogadores.find((j) => j.id === fotoSala.meuId);
  if (eu) {
    const texto = `Você: volta ${eu.volta} de ${VOLTAS_PARA_VENCER} · ⭐ ${eu.estrelasColetadas}`;
    if (texto !== placarMostrado) {
      placarMostrado = texto;
      placar.textContent = texto;
    }
  }
}

// ---------- telas e fluxo ----------

function voltarParaInicio(mensagem = '', { limparSessao = true } = {}) {
  cancelarReconexao();
  if (limparSessao) limparSessaoGuardada();
  modo = 'inicio';
  correndo = false;
  fotoSala = null;
  fotosCorrida = [];
  fichasMostradas = '';
  placarJogadores.innerHTML = '';
  placar.textContent = 'O carrinho anda sozinho. Você só vira! ◀ ▶';
  placarMostrado = placar.textContent;
  barra.style.width = '100%';
  botaoPausa.disabled = true;
  mostrar(telaContagem, false);
  mostrar(barraReacoes, false);
  reacoesFlutuantes.innerHTML = '';
  reacoesJaMostradas.clear();
  confetes = [];
  pararMotor();
  mostrarSo(telaInicio);
  erroInicio.textContent = mensagem;
  entrada.soltarTudo();
  pintarBotoes();
  estado = criarCorrida({ semente: Date.now() % 100000 });
}

function desenharQR(codigo) {
  const endereco = enderecoDoConvite(location.origin, codigo);
  const qr = gerarQRCode(endereco);
  const canvas = document.getElementById('qr-sala');
  const contexto = canvas.getContext('2d');
  const margem = 4; // respiro claro ao redor, como o QR pede
  const modulo = canvas.width / (qr.tamanho + margem * 2);
  contexto.fillStyle = '#fff';
  contexto.fillRect(0, 0, canvas.width, canvas.height);
  contexto.fillStyle = '#17324a';
  qr.modulos.forEach((linha, y) => {
    linha.forEach((escuro, x) => {
      if (escuro) {
        contexto.fillRect((x + margem) * modulo, (y + margem) * modulo, Math.ceil(modulo), Math.ceil(modulo));
      }
    });
  });
}

function atualizarEspera() {
  document.getElementById('codigo-sala').textContent = fotoSala.codigo;
  desenharQR(fotoSala.codigo);
  const lista = document.getElementById('lista-jogadores');
  lista.innerHTML = fotoSala.jogadores.map((jogador) => {
    const desenho = DESENHOS.find((d) => d.id === jogador.desenho) || DESENHOS[0];
    const marcas = [
      jogador.id === fotoSala.meuId ? '(você)' : '',
      jogador.anfitriao ? '🏠' : '',
      jogador.esperandoReconexao ? '⏳ esperando voltar' : '',
    ].filter(Boolean).join(' ');
    return `<li>${desenho.emoji} ${jogador.nome} ${marcas}</li>`;
  }).join('');
  const botaoComecarMulti = document.getElementById('botao-comecar-multi');
  mostrar(botaoComecarMulti, fotoSala.souAnfitriao);
  const conectados = fotoSala.jogadores.filter((j) => j.conectado).length;
  botaoComecarMulti.disabled = conectados < 2;
  botaoComecarMulti.textContent = fotoSala.jogadores.length < 2
    ? 'Esperando outro carrinho…'
    : conectados < 2
      ? 'Esperando um carrinho voltar…'
      : '🏁 Começar a corrida';
  mostrar(document.getElementById('esperando-anfitriao'), !fotoSala.souAnfitriao);
  mostrar(document.getElementById('botao-fechar-sala'), fotoSala.souAnfitriao);
}

function atualizarFim() {
  const resultado = fotoSala.corrida?.resultado;
  const lista = document.getElementById('lista-resultado');
  if (resultado) {
    lista.innerHTML = resultado.jogadores.map((jogador) => {
      const desenho = DESENHOS.find((d) => d.id === jogador.desenho) || DESENHOS[0];
      const venceu = resultado.vencedores.includes(jogador.id);
      const eu = jogador.id === fotoSala.meuId ? ' (você)' : '';
      return `<li class="${venceu ? 'vencedor' : ''}">${venceu ? '🏆' : '🎈'} ${desenho.emoji} ${jogador.nome}${eu} · ${jogador.voltasCompletas} volta(s) · ⭐ ${jogador.estrelasColetadas}</li>`;
    }).join('');
  }
  mostrar(document.getElementById('botao-correr-de-novo'), fotoSala.souAnfitriao);
  mostrar(document.getElementById('esperando-correr-de-novo'), !fotoSala.souAnfitriao);
}

let euAnterior = null;
let contagemAnterior = null;

function tratarFotoSala(foto) {
  const faseAnterior = fotoSala?.fase;
  const voltou = tentandoReconexao;
  fotoSala = foto;
  modo = 'multi';
  if (foto.meuToken) guardarSessao(foto.codigo, foto.meuToken);
  if (voltou) {
    cancelarReconexao();
    ultimaEntradaEnviada = '';
    entrada.soltarTudo();
    pintarBotoes();
  }
  mostrar(barraReacoes, true);
  mostrarReacoes(foto.reacoes);
  const eu = foto.corrida?.jogadores.find((j) => j.id === foto.meuId);
  if (foto.fase === 'contagem' && foto.contagem !== contagemAnterior) {
    contagemAnterior = foto.contagem;
    tocarSom('luz');
  }
  if (foto.fase === 'correndo' && faseAnterior === 'contagem') tocarSom('largada');
  if (foto.fase === 'fim' && faseAnterior !== 'fim') {
    tocarSom('fim');
    comemorar();
    pararMotor();
  }
  if (eu && euAnterior && foto.fase === 'correndo') {
    if (eu.estrelasColetadas > euAnterior.estrelasColetadas) tocarSom('estrela');
    else if (eu.voltasCompletas > euAnterior.voltasCompletas) tocarSom('volta');
    else if (eu.proximoPortao !== euAnterior.proximoPortao) tocarSom('portao');
    if (eu.naGrama && !euAnterior.naGrama) somDaGrama();
  }
  euAnterior = eu ? { ...eu } : null;
  botaoPausa.disabled = true; // corrida com a família não pausa numa tela só
  if (foto.corrida) {
    fotosCorrida.push({ recebidoEm: performance.now(), corrida: foto.corrida });
    if (fotosCorrida.length > 12) fotosCorrida.splice(0, fotosCorrida.length - 12);
  }
  if (foto.fase === 'espera') {
    confetes = [];
    euAnterior = null;
    contagemAnterior = null;
    fotosCorrida = [];
    fichasMostradas = '';
    placarJogadores.innerHTML = '';
    erroEspera.textContent = '';
    mostrar(telaContagem, false);
    mostrarSo(telaEspera);
    atualizarEspera();
    placar.textContent = 'Sala da família: esperando começar 🏁';
    placarMostrado = placar.textContent;
  } else if (foto.fase === 'contagem') {
    mostrarSo(null);
    mostrar(telaContagem, true);
    const acesas = Math.min(3, Math.max(1, 4 - (foto.contagem ?? 3)));
    luzesLargada.textContent = '🔴'.repeat(acesas) + '⚪'.repeat(3 - acesas);
  } else if (foto.fase === 'correndo') {
    mostrarSo(null);
    if (faseAnterior === 'contagem') {
      luzesLargada.textContent = '🟢🟢🟢';
      luzVerdeAte = performance.now() + 700;
      mostrar(telaContagem, true);
    } else if (performance.now() > luzVerdeAte) {
      mostrar(telaContagem, false);
    }
  } else if (foto.fase === 'fim') {
    mostrar(telaContagem, false);
    mostrarSo(telaFimMulti);
    atualizarFim();
    entrada.soltarTudo();
    pintarBotoes();
  }
}

// ---------- conexão com o servidor ----------

function abrirConexao(aoAbrir) {
  const protocolo = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const socket = new WebSocket(`${protocolo}//${location.host}/ws`);
  conexao = socket;
  socket.addEventListener('open', () => {
    if (conexao === socket) aoAbrir?.();
  });
  socket.addEventListener('message', (evento) => {
    if (conexao !== socket) return; // conexão antiga substituída
    let mensagem;
    try {
      mensagem = JSON.parse(evento.data);
    } catch {
      return;
    }
    if (mensagem.tipo === 'estado') tratarFotoSala(mensagem);
    else if (mensagem.tipo === 'erro') {
      if (mensagem.codigoErro === 'reconexao') {
        // Prazo acabou ou a sala não existe mais: volta ao início.
        voltarParaInicio(mensagem.mensagem);
      } else if (modo === 'multi') erroEspera.textContent = mensagem.mensagem;
      else erroInicio.textContent = mensagem.mensagem;
    } else if (mensagem.tipo === 'salaFechada') {
      voltarParaInicio(mensagem.motivo || 'A sala fechou.');
    } else if (mensagem.tipo === 'saiu') {
      voltarParaInicio();
    } else if (mensagem.tipo === 'sessaoSubstituida') {
      // O mesmo carrinho voltou em outra tela: esta aqui para por aqui,
      // sem brigar pela vaga.
      cancelarReconexao();
      limparSessaoGuardada();
      voltarParaInicio('O jogo continuou em outra tela. 🏁');
    }
  });
  socket.addEventListener('close', () => {
    if (conexao !== socket) return;
    conexao = null;
    acaoAoConectar = null;
    if ((modo === 'multi' || tentandoReconexao) && sessaoGuardada) {
      comecarReconexao();
    } else if (modo === 'multi') {
      voltarParaInicio('A conexão caiu. Crie ou entre numa sala de novo.');
    }
  });
  socket.addEventListener('error', () => {
    if (modo !== 'multi' && !tentandoReconexao) {
      erroInicio.textContent = 'Não consegui falar com o servidor do jogo.';
    }
  });
  return socket;
}

function conectar(acao) {
  if (conexao && conexao.readyState === WebSocket.OPEN) {
    acao();
    return;
  }
  acaoAoConectar = acao;
  if (conexao && conexao.readyState === WebSocket.CONNECTING) return;
  abrirConexao(() => {
    const pendente = acaoAoConectar;
    acaoAoConectar = null;
    pendente?.();
  });
}

// A conexão caiu no meio do jogo: o carrinho espera no acostamento e
// esta tela tenta voltar sozinha, com o mesmo código e o token da aba,
// por até 20 segundos. A corrida dos outros não para.
function comecarReconexao() {
  if (!sessaoGuardada) return;
  if (!tentandoReconexao) {
    tentandoReconexao = true;
    inicioReconexao = Date.now();
    tentativaReconexao = 0;
    entrada.soltarTudo();
    pintarBotoes();
    pararMotor();
    atualizarAvisoReconexao();
    relogioReconexao = setInterval(atualizarAvisoReconexao, 500);
  }
  agendarTentativa();
}

function agendarTentativa() {
  if (!tentandoReconexao) return;
  if (!deveContinuarTentando(inicioReconexao, Date.now())) {
    voltarParaInicio('Não consegui voltar desta vez. Crie ou entre numa sala de novo. 🏁');
    return;
  }
  if (temporizadorReconexao) clearTimeout(temporizadorReconexao);
  temporizadorReconexao = setTimeout(
    tentarReconectar, atrasoDaTentativa(tentativaReconexao),
  );
}

function tentarReconectar() {
  if (!tentandoReconexao || !sessaoGuardada) return;
  if (!deveContinuarTentando(inicioReconexao, Date.now())) {
    voltarParaInicio('Não consegui voltar desta vez. Crie ou entre numa sala de novo. 🏁');
    return;
  }
  tentativaReconexao += 1;
  const enviarPedido = () => enviar({
    tipo: 'reconectar',
    codigo: sessaoGuardada.codigo,
    token: sessaoGuardada.token,
  });
  if (conexao && conexao.readyState === WebSocket.OPEN) enviarPedido();
  else if (!conexao || conexao.readyState !== WebSocket.CONNECTING) {
    abrirConexao(enviarPedido);
  }
  // Se esta tentativa também cair, o fechamento agenda a próxima;
  // este relógio cobre o caso de a conexão ficar pendurada.
  agendarTentativa();
}

// Rede voltou ou a aba acordou: tenta na hora, sem esperar o relógio.
window.addEventListener('online', () => {
  if (tentandoReconexao) tentarReconectar();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (tentandoReconexao) tentarReconectar();
  else if (modo === 'multi' && sessaoGuardada
    && (!conexao || conexao.readyState === WebSocket.CLOSED)) {
    comecarReconexao();
  }
});

function enviar(objeto) {
  if (conexao && conexao.readyState === WebSocket.OPEN) {
    conexao.send(JSON.stringify(objeto));
  }
}

// Entrada multiplayer: manda quando muda e repete de tempos em tempos,
// para o servidor saber que o botão continua apertado.
function enviarEntradaMulti(forcar = false) {
  if (modo !== 'multi' || !fotoSala) return;
  if (fotoSala.fase !== 'correndo' && fotoSala.fase !== 'contagem') return;
  const atual = entrada.estado();
  const texto = JSON.stringify(atual);
  if (forcar || texto !== ultimaEntradaEnviada) {
    ultimaEntradaEnviada = texto;
    enviar({ tipo: 'entrada', ...atual });
  }
}
setInterval(() => enviarEntradaMulti(true), 200);

// ---------- botões das telas ----------

function montarEscolha() {
  const caixaDesenho = document.getElementById('escolha-desenho');
  caixaDesenho.innerHTML = DESENHOS.map((desenho) => (
    `<button type="button" data-desenho="${desenho.id}" aria-label="${desenho.nome}">${desenho.emoji}</button>`
  )).join('');
  const caixaCor = document.getElementById('escolha-cor');
  caixaCor.innerHTML = CORES.map((cor) => (
    `<button type="button" data-cor="${cor.id}" aria-label="Cor ${cor.nome}"></button>`
  )).join('');
  caixaCor.querySelectorAll('button').forEach((botao) => {
    botao.style.background = CORES.find((cor) => cor.id === botao.dataset.cor).corpo;
  });
  const pintar = () => {
    caixaDesenho.querySelectorAll('button').forEach((botao) => {
      botao.classList.toggle('selecionado', botao.dataset.desenho === escolha.desenho);
    });
    caixaCor.querySelectorAll('button').forEach((botao) => {
      botao.classList.toggle('selecionado', botao.dataset.cor === escolha.cor);
    });
  };
  caixaDesenho.addEventListener('click', (evento) => {
    const botao = evento.target.closest('button');
    if (botao) { escolha.desenho = botao.dataset.desenho; pintar(); }
  });
  caixaCor.addEventListener('click', (evento) => {
    const botao = evento.target.closest('button');
    if (botao) { escolha.cor = botao.dataset.cor; pintar(); }
  });
  pintar();
}
montarEscolha();

document.getElementById('botao-criar-sala').addEventListener('click', () => {
  erroInicio.textContent = '';
  cancelarReconexao();
  limparSessaoGuardada();
  conectar(() => enviar({ tipo: 'criar', ...escolha }));
});
document.getElementById('botao-entrar-sala').addEventListener('click', () => {
  const codigo = campoCodigo.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (codigo.length !== 6) {
    erroInicio.textContent = 'O código da sala tem 6 letras e números.';
    return;
  }
  erroInicio.textContent = '';
  cancelarReconexao();
  limparSessaoGuardada();
  conectar(() => enviar({ tipo: 'entrar', codigo, ...escolha }));
});
campoCodigo.addEventListener('input', () => {
  campoCodigo.value = codigoLimpo(campoCodigo.value);
});
document.getElementById('botao-como-jogar').addEventListener('click', () => {
  mostrarSo(telaComoJogar);
});
document.getElementById('botao-voltar-como-jogar').addEventListener('click', () => {
  mostrarSo(telaInicio);
});
document.getElementById('botao-comecar-multi').addEventListener('click', () => {
  erroEspera.textContent = '';
  enviar({ tipo: 'comecar' });
});
document.getElementById('botao-correr-de-novo').addEventListener('click', () => {
  enviar({ tipo: 'correrDeNovo' });
});
for (const id of ['botao-sair-espera', 'botao-sair-fim']) {
  document.getElementById(id).addEventListener('click', () => {
    if (conexao && conexao.readyState === WebSocket.OPEN && !tentandoReconexao) {
      enviar({ tipo: 'sair' });
    } else {
      // Sem conexão, sair aqui encerra a espera nesta tela; a vaga no
      // servidor some sozinha quando o prazo de reconexão acabar.
      voltarParaInicio();
    }
  });
}
document.getElementById('botao-fechar-sala').addEventListener('click', () => {
  enviar({ tipo: 'fecharSala' });
});

// Convite para quem está longe: o adulto escolhe para onde mandar (o
// compartilhamento do aparelho) ou copia o link. O jogo em si não manda
// nada para fora e não sabe para quem foi.
document.getElementById('botao-convite').addEventListener('click', async () => {
  if (!fotoSala?.codigo) return;
  const avisoConvite = document.getElementById('aviso-convite');
  const texto = textoDoConvite(location.origin, fotoSala.codigo);
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Volta dos Carrinhos', text: texto });
      avisoConvite.textContent = 'Convite enviado! 🏁';
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      avisoConvite.textContent = 'Link copiado! Cole na conversa da família. 📩';
    } else {
      avisoConvite.textContent = `Link da sala: ${enderecoDoConvite(location.origin, fotoSala.codigo)}`;
    }
  } catch {
    // Compartilhamento cancelado pelo adulto: nada a fazer.
  }
});

// Chegou pelo QR Code: o código já vem preenchido, é só escolher o
// carrinho e tocar em entrar.
const codigoDaUrl = new URLSearchParams(location.search).get('sala');
if (codigoDaUrl) {
  campoCodigo.value = codigoLimpo(codigoDaUrl);
}
// Página recarregada no meio do jogo: volta sozinha para a mesma vaga.
// Se o QR Code aponta para outra sala, respeita o código novo.
if (sessaoGuardada
  && (!codigoDaUrl || campoCodigo.value === sessaoGuardada.codigo)) {
  comecarReconexao();
}

// ---------- corrida de um jogador (treino) ----------

document.getElementById('botao-sozinho').addEventListener('click', () => {
  modo = 'sozinho';
  mostrar(barraReacoes, false);
  mostrarSo(aviso);
  avisoTexto.innerHTML = 'O carrinho anda sozinho.<br>Você só vira! ◀ ▶';
  botaoComecar.textContent = '▶ Começar';
});

botaoComecar.addEventListener('click', () => {
  estado = criarCorrida({ semente: Date.now() % 100000 });
  confetes = [];
  mostrar(bandeirinhasAviso, false);
  correndo = true;
  pausado = false;
  botaoPausa.disabled = false;
  botaoPausa.textContent = '⏸';
  botaoPausa.setAttribute('aria-label', 'Pausar');
  entrada.soltarTudo();
  pintarBotoes();
  ultimoQuadro = null;
  mostrar(aviso, false);
  botaoComecar.blur(); // depois, espaço é o "devagar", não um novo clique
});
botaoVoltarInicio.addEventListener('click', () => voltarParaInicio());

function pausar(alternar) {
  if (modo !== 'sozinho' || !correndo) return;
  pausado = alternar ? !pausado : true;
  entrada.soltarTudo();
  pintarBotoes();
  ultimoQuadro = null;
  botaoPausa.textContent = pausado ? '▶' : '⏸';
  botaoPausa.setAttribute('aria-label', pausado ? 'Continuar' : 'Pausar');
}
botaoPausa.addEventListener('click', () => { pausar(true); botaoPausa.blur(); });

function quadro(agora) {
  if (modo === 'sozinho' && correndo && !pausado) {
    const dt = ultimoQuadro === null ? 1 / 60 : (agora - ultimoQuadro) / 1000;
    const antes = {
      estrelas: estado.estrelasColetadas,
      voltas: estado.voltasCompletas,
      portao: estado.proximoPortao,
      naGrama: estado.carrinho.naGrama,
    };
    passo(estado, entrada.estado(), dt);
    if (!estado.terminou) {
      if (estado.estrelasColetadas > antes.estrelas) tocarSom('estrela');
      else if (estado.voltasCompletas > antes.voltas) tocarSom('volta');
      else if (estado.proximoPortao !== antes.portao) tocarSom('portao');
      if (estado.carrinho.naGrama && !antes.naGrama) somDaGrama();
    }
    if (estado.terminou) {
      correndo = false;
      avisoTexto.innerHTML = estado.motivoFim === 'voltas'
        ? `🎉 Você completou a corrida!<br>⭐ ${estado.estrelasColetadas} estrelas`
        : `🎉 Fim da corrida!<br>${estado.voltasCompletas} volta(s) · ⭐ ${estado.estrelasColetadas} estrelas`;
      botaoComecar.textContent = '↻ Correr de novo';
      botaoPausa.disabled = true;
      mostrar(bandeirinhasAviso, true);
      tocarSom('fim');
      comemorar();
      pararMotor();
      entrada.soltarTudo();
      pintarBotoes();
      mostrar(aviso, true);
    }
  }
  if (modo === 'multi' && performance.now() > luzVerdeAte && fotoSala?.fase === 'correndo') {
    mostrar(telaContagem, false);
  }
  // Motorzinho só enquanto o próprio carrinho está correndo.
  if (modo === 'sozinho' && correndo && !pausado) {
    atualizarMotor({ ...estado.carrinho, devagar: entrada.estado().devagar });
  } else if (modo === 'multi' && fotoSala?.fase === 'correndo' && !tentandoReconexao) {
    const eu = fotoSala.corrida?.jogadores.find((j) => j.id === fotoSala.meuId);
    if (eu) atualizarMotor({ ...eu, devagar: entrada.estado().devagar });
  } else {
    pararMotor();
  }
  ultimoQuadro = agora;
  desenhar(agora);
  requestAnimationFrame(quadro);
}

// ---------- controles ----------

const botoes = {
  esquerda: document.getElementById('botao-esquerda'),
  direita: document.getElementById('botao-direita'),
  devagar: document.getElementById('botao-devagar'),
};
function pintarBotoes() {
  for (const [campo, botao] of Object.entries(botoes)) {
    botao.classList.toggle('apertado', entrada.apertado(campo));
  }
}
function ligarBotao(campo) {
  const botao = botoes[campo];
  botao.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { botao.setPointerCapture(e.pointerId); } catch { /* navegador antigo */ }
    entrada.pressionar(`botao-${e.pointerId}`, campo);
    pintarBotoes();
    enviarEntradaMulti();
  });
  const soltar = (e) => {
    entrada.soltar(`botao-${e.pointerId}`);
    pintarBotoes();
    enviarEntradaMulti();
  };
  botao.addEventListener('pointerup', soltar);
  botao.addEventListener('pointercancel', soltar);
  botao.addEventListener('contextmenu', (e) => e.preventDefault());
}
ligarBotao('esquerda');
ligarBotao('direita');
ligarBotao('devagar');

const teclas = {
  ArrowLeft: 'esquerda', a: 'esquerda', A: 'esquerda',
  ArrowRight: 'direita', d: 'direita', D: 'direita',
  ArrowDown: 'devagar', ' ': 'devagar',
};
addEventListener('keydown', (e) => {
  // Digitando o código da sala, as teclas são do campo, não do carrinho.
  if (e.target === campoCodigo) return;
  const campo = teclas[e.key];
  if (campo) {
    entrada.pressionar(`tecla-${e.key}`, campo);
    pintarBotoes();
    enviarEntradaMulti();
    e.preventDefault();
  }
});
addEventListener('keyup', (e) => {
  if (e.target === campoCodigo) return;
  const campo = teclas[e.key];
  if (campo) {
    entrada.soltar(`tecla-${e.key}`);
    pintarBotoes();
    enviarEntradaMulti();
    e.preventDefault();
  }
});

// Mouse ou dedo na pista: segurar do lado esquerdo/direito vira para lá.
// Com um painel aberto, o toque é do painel, não da pista.
tela.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const caixa = tela.getBoundingClientRect();
  const lado = (e.clientX - caixa.left) / caixa.width < 0.5 ? 'esquerda' : 'direita';
  entrada.pressionar(`pista-${e.pointerId}`, lado);
  pintarBotoes();
  enviarEntradaMulti();
});
for (const evento of ['pointerup', 'pointercancel']) {
  addEventListener(evento, (e) => {
    entrada.soltar(`pista-${e.pointerId}`);
    pintarBotoes();
    enviarEntradaMulti();
  });
}
tela.addEventListener('contextmenu', (e) => e.preventDefault());

// Trocar de aba ou de aplicativo solta tudo: nada fica "apertado"
// sozinho. Sozinho, pausa; com a família, o carrinho segue reto.
addEventListener('blur', () => {
  entrada.soltarTudo();
  pintarBotoes();
  enviarEntradaMulti();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (modo === 'sozinho') pausar(false);
    entrada.soltarTudo();
    pintarBotoes();
    enviarEntradaMulti();
  }
});

aplicarPreferencias();
desenhar();
requestAnimationFrame(quadro);
