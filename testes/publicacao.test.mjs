import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { request } from 'node:http';
import { criarServidor } from '../servidor/servidor.mjs';
import {
  cabecalhosDeSeguranca, destinoRedirecionamentoHttps, lerConfiguracao,
  origemDoPedido, pedidoVeioPorHttps,
} from '../servidor/configuracao.mjs';
import { codigoLimpo, enderecoDoConvite, textoDoConvite } from '../compartilhado/convite.js';

test('configuração padrão roda em casa sem proxy', () => {
  const config = lerConfiguracao({});
  assert.equal(config.porta, 3000);
  assert.equal(config.host, '0.0.0.0');
  assert.equal(config.confiarProxy, false);
  assert.equal(config.enderecoPublico, null);
});

test('configuração de publicação lê o ambiente', () => {
  const config = lerConfiguracao({
    PORT: '8080',
    HOST: '127.0.0.1',
    CONFIAR_PROXY: '1',
    ENDERECO_PUBLICO: 'https://carrinhos.exemplo.com/',
  });
  assert.equal(config.porta, 8080);
  assert.equal(config.host, '127.0.0.1');
  assert.equal(config.confiarProxy, true);
  assert.equal(config.enderecoPublico, 'https://carrinhos.exemplo.com');
});

test('configuração inválida é erro claro, não sobe torto', () => {
  assert.throws(() => lerConfiguracao({ PORT: 'abc' }), /PORT inválida/);
  assert.throws(() => lerConfiguracao({ PORT: '99999' }), /PORT inválida/);
  assert.throws(
    () => lerConfiguracao({ ENDERECO_PUBLICO: 'http://carrinhos.exemplo.com' }),
    /precisa ser https/,
  );
  assert.throws(
    () => lerConfiguracao({ ENDERECO_PUBLICO: 'https://exemplo.com/jogo' }),
    /sem caminho/,
  );
});

test('origem atrás de proxy é a do visitante, não a do proxy', () => {
  const pedido = {
    headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' },
    socket: { remoteAddress: '127.0.0.1' },
  };
  assert.equal(origemDoPedido(pedido, true), '203.0.113.7');
  // Sem confiar no proxy, cabeçalho forjado não muda a origem.
  assert.equal(origemDoPedido(pedido, false), '127.0.0.1');
  const forjado = {
    headers: { 'x-forwarded-for': 'não-é-ip' },
    socket: { remoteAddress: '127.0.0.1' },
  };
  assert.equal(origemDoPedido(forjado, true), '127.0.0.1');
});

test('endereço sem o s redireciona para o cifrado, com o código junto', () => {
  const config = lerConfiguracao({
    CONFIAR_PROXY: '1', ENDERECO_PUBLICO: 'https://carrinhos.exemplo.com',
  });
  const pedido = {
    url: '/?sala=ABC234',
    headers: { host: 'carrinhos.exemplo.com', 'x-forwarded-proto': 'http' },
  };
  assert.equal(
    destinoRedirecionamentoHttps(pedido, config),
    'https://carrinhos.exemplo.com/?sala=ABC234',
  );
  // Já cifrado: nada a fazer.
  pedido.headers['x-forwarded-proto'] = 'https';
  assert.equal(destinoRedirecionamentoHttps(pedido, config), null);
  assert.equal(pedidoVeioPorHttps(pedido, true), true);
  assert.equal(pedidoVeioPorHttps(pedido, false), false);
  // Host inventado não vira redirecionamento para fora.
  pedido.headers = { host: 'outro.exemplo.com', 'x-forwarded-proto': 'http' };
  assert.equal(destinoRedirecionamentoHttps(pedido, config), null);
  // Sem proxy confiável, cabeçalho nenhum manda no servidor.
  const semProxy = lerConfiguracao({});
  pedido.headers = { host: 'carrinhos.exemplo.com', 'x-forwarded-proto': 'http' };
  assert.equal(destinoRedirecionamentoHttps(pedido, semProxy), null);
});

test('HSTS só sobre HTTPS, resto dos cabeçalhos sempre', () => {
  assert.equal(cabecalhosDeSeguranca({ https: true })['strict-transport-security'],
    'max-age=31536000; includeSubDomains');
  assert.equal(cabecalhosDeSeguranca({ https: false })['strict-transport-security'], undefined);
  const cabecalhos = cabecalhosDeSeguranca({});
  assert.equal(cabecalhos['x-frame-options'], 'DENY');
  assert.match(cabecalhos['content-security-policy'], /connect-src 'self' ws: wss:/);
});

test('convite carrega só o código da sala', () => {
  assert.equal(codigoLimpo(' ab-c234! '), 'ABC234');
  assert.equal(enderecoDoConvite('https://carrinhos.exemplo.com/', 'abc234'),
    'https://carrinhos.exemplo.com/?sala=ABC234');
  assert.equal(enderecoDoConvite('https://carrinhos.exemplo.com', 'x'),
    'https://carrinhos.exemplo.com/');
  assert.match(textoDoConvite('https://carrinhos.exemplo.com', 'ABC234'),
    /código ABC234/);
});

// Servidor como publicado: atrás do proxy que termina o HTTPS.
let servidor;
let base;

before(async () => {
  servidor = criarServidor({
    configuracao: lerConfiguracao({
      CONFIAR_PROXY: '1', ENDERECO_PUBLICO: 'https://carrinhos.exemplo.com',
    }),
  });
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => servidor.close());

// Pedido cru, como o proxy da hospedagem entrega: fetch não deixa
// trocar o cabeçalho Host, e é ele que o redirecionamento confere.
function comoProxy(caminho, { proto = 'https', metodo = 'GET', cabecalhos = {} } = {}) {
  const { port } = servidor.address();
  return new Promise((resolve, reject) => {
    const pedido = request({
      host: '127.0.0.1', port, path: caminho, method: metodo,
      headers: { host: 'carrinhos.exemplo.com', 'x-forwarded-proto': proto, ...cabecalhos },
    }, (resposta) => {
      let corpo = '';
      resposta.on('data', (pedaco) => { corpo += pedaco; });
      resposta.on('end', () => resolve({
        status: resposta.statusCode, cabecalhos: resposta.headers, corpo,
      }));
    });
    pedido.on('error', reject);
    pedido.end();
  });
}

test('publicado: http redireciona, https serve com HSTS', async () => {
  const semS = await comoProxy('/?sala=ABC234', { proto: 'http' });
  assert.equal(semS.status, 308);
  assert.equal(semS.cabecalhos.location,
    'https://carrinhos.exemplo.com/?sala=ABC234');

  const comS = await comoProxy('/');
  assert.equal(comS.status, 200);
  assert.match(comS.cabecalhos['strict-transport-security'], /max-age=/);
  assert.match(comS.corpo, /Compartilhar convite/);
  assert.match(comS.corpo, /Para o adulto/);
});

test('publicado: saúde não redireciona e não guarda em cache', async () => {
  const saude = await comoProxy('/saude', { proto: 'http' });
  assert.equal(saude.status, 200);
  assert.equal(saude.cabecalhos['cache-control'], 'no-store');
  assert.equal(JSON.parse(saude.corpo).status, 'ok');
});

test('publicado: ETag evita baixar de novo o que não mudou', async () => {
  const primeira = await comoProxy('/cliente/estilo.css');
  assert.equal(primeira.status, 200);
  const etag = primeira.cabecalhos.etag;
  assert.ok(etag);
  const segunda = await comoProxy('/cliente/estilo.css', {
    cabecalhos: { 'if-none-match': etag },
  });
  assert.equal(segunda.status, 304);
});

test('publicado: só GET e HEAD, o resto é recusado', async () => {
  const post = await comoProxy('/', { metodo: 'POST' });
  assert.equal(post.status, 405);
  const head = await comoProxy('/', { metodo: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.corpo, '');
});

test('arquivos de publicação existem e não carregam segredo', async () => {
  const dockerfile = await readFile(new URL('../Dockerfile', import.meta.url), 'utf8');
  assert.match(dockerfile, /USER node/);
  assert.match(dockerfile, /HEALTHCHECK/);
  assert.match(dockerfile, /\/saude/);
  const guia = await readFile(new URL('../docs/publicacao.md', import.meta.url), 'utf8');
  assert.match(guia, /ENDERECO_PUBLICO/);
  assert.match(guia, /menos de um minuto/);
  const caddy = await readFile(new URL('../Caddyfile.exemplo', import.meta.url), 'utf8');
  assert.match(caddy, /reverse_proxy 127\.0\.0\.1:3000/);
});
