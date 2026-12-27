// Configuração de publicação do servidor: porta, endereço de escuta e
// comportamento atrás do proxy que termina o HTTPS (plataforma de
// hospedagem ou Caddy). Funções puras, testáveis sem subir o servidor.
//
// Variáveis de ambiente:
//   PORT              porta de escuta (padrão 3000)
//   HOST              endereço de escuta (padrão 0.0.0.0)
//   CONFIAR_PROXY=1   confiar em X-Forwarded-For/Proto do proxy da frente.
//                     Sem isso, os cabeçalhos são ignorados: qualquer
//                     visitante poderia forjá-los numa exposição direta.
//   ENDERECO_PUBLICO  endereço da família, ex.: https://carrinhos.exemplo.com
//                     (só para registro e para conferir o redirecionamento)

const HOST_VALIDO = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/i;

function primeiroValor(cabecalho) {
  if (!cabecalho) return '';
  return String(cabecalho).split(',')[0].trim();
}

export function lerConfiguracao(ambiente = process.env) {
  const porta = Number(ambiente.PORT || 3000);
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535) {
    throw new Error(`PORT inválida: ${ambiente.PORT}`);
  }
  const host = String(ambiente.HOST || '0.0.0.0').trim();
  if (!host) throw new Error('HOST vazio');
  const confiarProxy = ['1', 'true', 'sim'].includes(
    String(ambiente.CONFIAR_PROXY || '').trim().toLowerCase(),
  );
  let enderecoPublico = null;
  if (ambiente.ENDERECO_PUBLICO) {
    let url;
    try {
      url = new URL(String(ambiente.ENDERECO_PUBLICO).trim());
    } catch {
      throw new Error(`ENDERECO_PUBLICO inválido: ${ambiente.ENDERECO_PUBLICO}`);
    }
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
      throw new Error('ENDERECO_PUBLICO precisa ser https (a família só entra por conexão cifrada)');
    }
    if (url.username || url.password || url.search || url.hash
      || (url.pathname !== '/' && url.pathname !== '')) {
      throw new Error('ENDERECO_PUBLICO é só o endereço, sem caminho, consulta nem senha');
    }
    enderecoPublico = url.origin;
  }
  return { porta, host, confiarProxy, enderecoPublico };
}

// De onde a conexão veio, para a trava de tentativas do código da sala.
// Atrás de proxy, sem ler o X-Forwarded-For todo mundo pareceria vir do
// mesmo endereço (o do proxy) e a trava puniria a família inteira.
export function origemDoPedido(pedido, confiarProxy) {
  if (confiarProxy) {
    const encaminhado = primeiroValor(pedido.headers?.['x-forwarded-for']);
    if (/^[0-9a-f.:]+$/i.test(encaminhado)) return encaminhado;
  }
  return pedido.socket?.remoteAddress || 'desconhecida';
}

export function pedidoVeioPorHttps(pedido, confiarProxy) {
  if (!confiarProxy) return false;
  return primeiroValor(pedido.headers?.['x-forwarded-proto']).toLowerCase() === 'https';
}

// Quem abriu o endereço sem o "s" vai para o endereço cifrado, com o
// mesmo caminho (o código da sala no link sobrevive). Só atrás de proxy
// confiável e só para o próprio endereço: cabeçalho Host inventado não
// vira redirecionamento para fora.
export function destinoRedirecionamentoHttps(pedido, configuracao) {
  if (!configuracao.confiarProxy) return null;
  if (primeiroValor(pedido.headers?.['x-forwarded-proto']).toLowerCase() !== 'http') return null;
  const host = String(pedido.headers?.host || '');
  if (!HOST_VALIDO.test(host)) return null;
  if (configuracao.enderecoPublico
    && new URL(configuracao.enderecoPublico).host !== host) return null;
  const caminho = String(pedido.url || '/');
  if (!caminho.startsWith('/') || caminho.startsWith('//')) return null;
  return `https://${host}${caminho}`;
}

export function cabecalhosDeSeguranca({ https = false } = {}) {
  const cabecalhos = {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-frame-options': 'DENY',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'content-security-policy':
      "default-src 'self'; script-src 'self'; style-src 'self'; "
      + "img-src 'self' data:; connect-src 'self' ws: wss:; base-uri 'none'; form-action 'none'",
  };
  // HSTS só faz sentido (e só é respeitado) sobre HTTPS de verdade.
  if (https) cabecalhos['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  return cabecalhos;
}
