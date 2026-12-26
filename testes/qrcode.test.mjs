import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarQRCode } from '../compartilhado/qrcode.js';

test('QR tem buscadores nos três cantos e linhas de tempo', () => {
  const qr = gerarQRCode('http://192.168.0.10:3000/?sala=ABC234');
  const { tamanho, modulos } = qr;
  assert.equal(tamanho, qr.versao * 4 + 17);
  // Miolo escuro de cada buscador.
  assert.equal(modulos[3][3], true);
  assert.equal(modulos[3][tamanho - 4], true);
  assert.equal(modulos[tamanho - 4][3], true);
  // Anel claro ao redor do miolo e anel externo escuro.
  assert.equal(modulos[1][1], false);
  assert.equal(modulos[0][0], true);
  assert.equal(modulos[6][6], true);
  // Respiro claro depois do buscador.
  assert.equal(modulos[7][0], false);
  assert.equal(modulos[0][7], false);
  // Linhas de tempo alternam.
  for (let i = 8; i < tamanho - 8; i++) {
    assert.equal(modulos[6][i], i % 2 === 0);
    assert.equal(modulos[i][6], i % 2 === 0);
  }
  // Módulo escuro fixo.
  assert.equal(modulos[tamanho - 8][8], true);
});

test('versão cresce com o tamanho do endereço e texto longo demais recusa', () => {
  assert.equal(gerarQRCode('A').versao, 1);
  assert.equal(gerarQRCode('http://localhost:3000/?sala=ABC234').versao, 3);
  assert.ok(gerarQRCode('x'.repeat(100)).versao <= 6);
  assert.throws(() => gerarQRCode('x'.repeat(200)), /longo demais/);
});

test('mesmo endereço gera o mesmo QR, endereço diferente gera outro', () => {
  const a = gerarQRCode('http://localhost:3000/?sala=ABC234');
  const b = gerarQRCode('http://localhost:3000/?sala=ABC234');
  const c = gerarQRCode('http://localhost:3000/?sala=XYZ789');
  assert.deepEqual(a.modulos, b.modulos);
  assert.notDeepEqual(a.modulos, c.modulos);
});
