import {
  MUNDO, LARGURA_PISTA, LINHA_CENTRAL, PORTÕES, TEMPO_MAXIMO,
  VOLTAS_PARA_VENCER, criarCorrida, passo,
} from '/compartilhado/jogo.js';

const tela = document.getElementById('tela');
const ctx = tela.getContext('2d');
const placar = document.getElementById('placar');
const barra = document.getElementById('relogio-barra');
const aviso = document.getElementById('aviso');
const avisoTexto = document.getElementById('aviso-texto');
const botaoComecar = document.getElementById('botao-comecar');

const entrada = { esquerda: false, direita: false, devagar: false };
let estado = criarCorrida({ semente: Date.now() % 100000 });
let correndo = false;
let ultimoQuadro = null;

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
    ctx.save();
    ctx.translate(carro.x + Math.cos(angulo) * 64, carro.y + Math.sin(angulo) * 64);
    ctx.rotate(angulo);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(18, 0); ctx.lineTo(-10, -13); ctx.lineTo(-10, 13); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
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
  ctx.roundRect(-30, -19, 62, 38, 14);
  ctx.fill();
  ctx.fillStyle = '#ffd166'; // cabine
  ctx.beginPath();
  ctx.roundRect(-12, -14, 26, 28, 9);
  ctx.fill();
  ctx.fillStyle = '#fff'; // faróis
  ctx.beginPath(); ctx.arc(29, -10, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(29, 10, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function desenhar() {
  desenharPista();
  desenharPortoes();
  desenharEstrelas();
  desenharCarrinho();
  const volta = Math.min(estado.volta, VOLTAS_PARA_VENCER);
  placar.textContent = `Volta ${volta} de ${VOLTAS_PARA_VENCER} · ⭐ ${estado.estrelasColetadas}`;
  barra.style.width = `${Math.max(0, 100 - (estado.tempo / TEMPO_MAXIMO) * 100)}%`;
}

function quadro(agora) {
  if (correndo) {
    const dt = ultimoQuadro === null ? 1 / 60 : (agora - ultimoQuadro) / 1000;
    passo(estado, entrada, dt);
    if (estado.terminou) {
      correndo = false;
      avisoTexto.innerHTML = estado.motivoFim === 'voltas'
        ? `🎉 Você completou a corrida!<br>⭐ ${estado.estrelasColetadas} estrelas`
        : `🎉 Fim da corrida!<br>⭐ ${estado.estrelasColetadas} estrelas`;
      botaoComecar.textContent = '↻ Correr de novo';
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
  ultimoQuadro = null;
  aviso.classList.add('escondido');
});

// Botões grandes: apertar e segurar, com dedo ou mouse.
function ligarBotao(id, campo) {
  const botao = document.getElementById(id);
  const ligar = (e) => { e.preventDefault(); entrada[campo] = true; botao.classList.add('apertado'); };
  const desligar = () => { entrada[campo] = false; botao.classList.remove('apertado'); };
  botao.addEventListener('pointerdown', ligar);
  botao.addEventListener('pointerup', desligar);
  botao.addEventListener('pointerleave', desligar);
  botao.addEventListener('pointercancel', desligar);
  botao.addEventListener('contextmenu', (e) => e.preventDefault());
}
ligarBotao('botao-esquerda', 'esquerda');
ligarBotao('botao-direita', 'direita');
ligarBotao('botao-devagar', 'devagar');

// Teclado: setas ou A/D viram; seta para baixo ou espaço é o devagar.
const teclas = {
  ArrowLeft: 'esquerda', a: 'esquerda', A: 'esquerda',
  ArrowRight: 'direita', d: 'direita', D: 'direita',
  ArrowDown: 'devagar', ' ': 'devagar',
};
addEventListener('keydown', (e) => {
  const campo = teclas[e.key];
  if (campo) { entrada[campo] = true; e.preventDefault(); }
});
addEventListener('keyup', (e) => {
  const campo = teclas[e.key];
  if (campo) entrada[campo] = false;
});

// Mouse na pista: segurar do lado esquerdo/direito vira para aquele lado.
tela.addEventListener('pointerdown', (e) => {
  const caixa = tela.getBoundingClientRect();
  const lado = (e.clientX - caixa.left) / caixa.width < 0.5 ? 'esquerda' : 'direita';
  entrada[lado] = true;
  const soltar = () => { entrada[lado] = false; removeEventListener('pointerup', soltar); };
  addEventListener('pointerup', soltar);
});

desenhar();
requestAnimationFrame(quadro);
