import {
  MUNDO, LARGURA_PISTA, LINHA_CENTRAL, PORTÕES, TEMPO_MAXIMO,
  VOLTAS_PARA_VENCER, criarCorrida, passo, pontoMaisProximo,
} from '/compartilhado/jogo.js';
import { criarEntrada } from '/compartilhado/entrada.js';

const tela = document.getElementById('tela');
const ctx = tela.getContext('2d');
const placar = document.getElementById('placar');
const barra = document.getElementById('relogio-barra');
const aviso = document.getElementById('aviso');
const avisoTexto = document.getElementById('aviso-texto');
const botaoComecar = document.getElementById('botao-comecar');
const botaoPausa = document.getElementById('botao-pausa');

const entrada = criarEntrada();
let estado = criarCorrida({ semente: Date.now() % 100000 });
let correndo = false;
let pausado = false;
let ultimoQuadro = null;
let placarMostrado = '';

function desenharPista() {
  ctx.fillStyle = '#7ec850'; // grama
  ctx.fillRect(0, 0, MUNDO.largura, MUNDO.altura);
  // flores na grama, sempre nos mesmos lugares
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

function desenharPortoes() {
  const desenhos = ['🏁', '❤️', '🌙', '🎈'];
  PORTÕES.forEach((portao, i) => {
    const proximo = i === estado.proximoPortao && correndo;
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
  // seta grande apontando para o portão que brilha
  if (correndo && !estado.terminou) {
    const alvo = PORTÕES[estado.proximoPortao];
    const carro = estado.carrinho;
    const angulo = Math.atan2(alvo.y - carro.y, alvo.x - carro.x);
    desenharSeta(
      carro.x + Math.cos(angulo) * 64,
      carro.y + Math.sin(angulo) * 64,
      angulo, '#ffb703', 18,
    );
  }
}

// Na grama, uma setinha verde aponta de volta para o meio da pista.
function desenharVoltaParaPista() {
  if (!correndo || estado.terminou || !estado.carrinho.naGrama) return;
  const carro = estado.carrinho;
  const meio = pontoMaisProximo(carro.x, carro.y);
  const angulo = Math.atan2(meio.y - carro.y, meio.x - carro.x);
  desenharSeta(
    carro.x + Math.cos(angulo) * 52,
    carro.y + Math.sin(angulo) * 52,
    angulo, '#2a9d3a', 15,
  );
}

function desenharEstrelas() {
  ctx.font = '36px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const estrela of estado.estrelas) ctx.fillText('⭐', estrela.x, estrela.y);
}

function desenharCarrinho() {
  const { x, y, angulo } = estado.carrinho;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angulo);
  ctx.fillStyle = '#222'; // rodinhas
  for (const [rx, ry] of [[16, -20], [16, 14], [-22, -20], [-22, 14]]) ctx.fillRect(rx, ry, 14, 7);
  ctx.fillStyle = '#e63946'; // corpo
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-30, -19, 62, 38, 14); else ctx.rect(-30, -19, 62, 38);
  ctx.fill();
  ctx.fillStyle = '#ffd166'; // cabine
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-12, -14, 26, 28, 9); else ctx.rect(-12, -14, 26, 28);
  ctx.fill();
  ctx.fillStyle = '#fff'; // faróis
  ctx.beginPath(); ctx.arc(29, -10, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(29, 10, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function desenhar() {
  desenharPista();
  desenharPortoes();
  desenharVoltaParaPista();
  desenharEstrelas();
  desenharCarrinho();
  const volta = Math.min(estado.volta, VOLTAS_PARA_VENCER);
  const textoPlacar = `Volta ${volta} de ${VOLTAS_PARA_VENCER} · ⭐ ${estado.estrelasColetadas}`;
  // Só mexe no texto quando muda: o leitor de tela não fica repetindo o placar.
  if (textoPlacar !== placarMostrado) {
    placarMostrado = textoPlacar;
    placar.textContent = textoPlacar;
  }
  barra.style.width = `${Math.max(0, 100 - (estado.tempo / TEMPO_MAXIMO) * 100)}%`;
}

function quadro(agora) {
  if (correndo && !pausado) {
    const dt = ultimoQuadro === null ? 1 / 60 : (agora - ultimoQuadro) / 1000;
    passo(estado, entrada.estado(), dt);
    if (estado.terminou) {
      correndo = false;
      avisoTexto.innerHTML = estado.motivoFim === 'voltas'
        ? `🎉 Você completou a corrida!<br>⭐ ${estado.estrelasColetadas} estrelas`
        : `🎉 Fim da corrida!<br>${estado.voltasCompletas} volta(s) · ⭐ ${estado.estrelasColetadas} estrelas`;
      botaoComecar.textContent = '↻ Correr de novo';
      botaoPausa.disabled = true;
      entrada.soltarTudo();
      pintarBotoes();
      aviso.classList.remove('escondido');
    }
  }
  ultimoQuadro = agora;
  desenhar();
  requestAnimationFrame(quadro);
}

botaoComecar.addEventListener('click', () => {
  estado = criarCorrida({ semente: Date.now() % 100000 });
  correndo = true;
  pausado = false;
  botaoPausa.disabled = false;
  botaoPausa.textContent = '⏸';
  botaoPausa.setAttribute('aria-label', 'Pausar');
  entrada.soltarTudo();
  pintarBotoes();
  ultimoQuadro = null;
  aviso.classList.add('escondido');
  botaoComecar.blur(); // depois, espaço é o "devagar", não um novo clique
});

function pausar(alternar) {
  if (!correndo) return;
  pausado = alternar ? !pausado : true;
  entrada.soltarTudo();
  pintarBotoes();
  ultimoQuadro = null;
  botaoPausa.textContent = pausado ? '▶' : '⏸';
  botaoPausa.setAttribute('aria-label', pausado ? 'Continuar' : 'Pausar');
}
botaoPausa.addEventListener('click', () => { pausar(true); botaoPausa.blur(); });

// Botões grandes: apertar e segurar, com dedo ou mouse. Cada dedo é uma
// origem própria, então virar e "devagar" ao mesmo tempo funciona, e
// soltar um dedo não solta o outro.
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
  });
  const soltar = (e) => { entrada.soltar(`botao-${e.pointerId}`); pintarBotoes(); };
  botao.addEventListener('pointerup', soltar);
  botao.addEventListener('pointercancel', soltar);
  botao.addEventListener('contextmenu', (e) => e.preventDefault());
}
ligarBotao('esquerda');
ligarBotao('direita');
ligarBotao('devagar');

// Teclado: setas ou A/D viram; seta para baixo ou espaço é o devagar.
// preventDefault também no soltar: espaço não pode "clicar" de novo no
// botão Começar e reiniciar a corrida no meio.
const teclas = {
  ArrowLeft: 'esquerda', a: 'esquerda', A: 'esquerda',
  ArrowRight: 'direita', d: 'direita', D: 'direita',
  ArrowDown: 'devagar', ' ': 'devagar',
};
addEventListener('keydown', (e) => {
  const campo = teclas[e.key];
  if (campo) { entrada.pressionar(`tecla-${e.key}`, campo); pintarBotoes(); e.preventDefault(); }
});
addEventListener('keyup', (e) => {
  const campo = teclas[e.key];
  if (campo) { entrada.soltar(`tecla-${e.key}`); pintarBotoes(); e.preventDefault(); }
});

// Mouse ou dedo na pista: segurar do lado esquerdo/direito vira para lá.
tela.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const caixa = tela.getBoundingClientRect();
  const lado = (e.clientX - caixa.left) / caixa.width < 0.5 ? 'esquerda' : 'direita';
  entrada.pressionar(`pista-${e.pointerId}`, lado);
  pintarBotoes();
});
for (const evento of ['pointerup', 'pointercancel']) {
  addEventListener(evento, (e) => { entrada.soltar(`pista-${e.pointerId}`); pintarBotoes(); });
}
tela.addEventListener('contextmenu', (e) => e.preventDefault());

// Trocar de aba ou de aplicativo pausa e solta tudo: nada fica "apertado"
// sozinho quando a criança volta.
addEventListener('blur', () => { entrada.soltarTudo(); pintarBotoes(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pausar(false);
});

desenhar();
requestAnimationFrame(quadro);
