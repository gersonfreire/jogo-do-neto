// Convite da sala: o link que o adulto mostra no QR Code ou manda para
// a família. Carrega só o código da sala — que expira com ela — e nenhum
// dado de ninguém. Lógica pura, a mesma na tela e nos testes.

export function codigoLimpo(texto) {
  return String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function enderecoDoConvite(origem, codigo) {
  const limpo = codigoLimpo(codigo);
  const base = String(origem || '').replace(/\/+$/, '');
  return limpo.length === 6 ? `${base}/?sala=${limpo}` : `${base}/`;
}

export function textoDoConvite(origem, codigo) {
  const limpo = codigoLimpo(codigo);
  return `🏁 Volta dos Carrinhos: entra na sala da família pelo link `
    + `${enderecoDoConvite(origem, codigo)} (código ${limpo})`;
}
