import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CONFETES, alternarPreferencia, bandeirinhas, criarConfetes,
  frequenciaMotor, normalizarPreferencias, notasDoSom, passoConfetes,
  preferenciasPadrao,
} from '../compartilhado/acabamento.js';

test('cada sonzinho tem notinhas calmas e curtas; nome inventado não toca', () => {
  for (const nome of ['estrela', 'portao', 'volta', 'luz', 'largada', 'grama', 'reacao', 'fim']) {
    const notas = notasDoSom(nome);
    assert.ok(Array.isArray(notas) && notas.length >= 1, nome);
    for (const [frequencia, duracao] of notas) {
      assert.ok(frequencia >= 300 && frequencia <= 1400, `${nome}: frequência calma`);
      assert.ok(duracao > 0 && duracao <= 0.35, `${nome}: nota curta`);
    }
  }
  assert.equal(notasDoSom('buzina'), null);
  assert.equal(notasDoSom(null), null);
});

test('motorzinho ronca grave: sobe com a velocidade, desce na grama', () => {
  const parado = frequenciaMotor({ velocidade: 0 });
  const correndo = frequenciaMotor({ velocidade: 200 });
  assert.ok(correndo > parado);
  assert.ok(frequenciaMotor({ velocidade: 200, naGrama: true }) < correndo);
  assert.ok(frequenciaMotor({ velocidade: 200, devagar: true }) < correndo);
  for (const velocidade of [-50, 0, 150, 300, 9999, NaN]) {
    const frequencia = frequenciaMotor({ velocidade, naGrama: true, devagar: true });
    assert.ok(frequencia >= 45 && frequencia <= 95, `velocidade ${velocidade}`);
  }
});

test('preferências: padrão respeita o aparelho e escolha guardada vale', () => {
  assert.deepEqual(preferenciasPadrao(), { som: true, movimentoReduzido: false });
  assert.deepEqual(
    preferenciasPadrao({ movimentoReduzidoDoAparelho: true }),
    { som: true, movimentoReduzido: true },
  );
  assert.deepEqual(
    normalizarPreferencias({ som: false, movimentoReduzido: true }),
    { som: false, movimentoReduzido: true },
  );
  // Lixo guardado não quebra: volta ao padrão.
  assert.deepEqual(normalizarPreferencias('lixo'), { som: true, movimentoReduzido: false });
  assert.deepEqual(
    normalizarPreferencias({ som: 'sim' }, { movimentoReduzidoDoAparelho: true }),
    { som: true, movimentoReduzido: true },
  );
  const desligado = alternarPreferencia({ som: true, movimentoReduzido: false }, 'som');
  assert.deepEqual(desligado, { som: false, movimentoReduzido: false });
  assert.deepEqual(
    alternarPreferencia(desligado, 'movimentoReduzido'),
    { som: false, movimentoReduzido: true },
  );
  assert.deepEqual(alternarPreferencia(desligado, 'outra-coisa'), desligado);
});

test('confetes caem devagar, somem por baixo e repetem com a mesma semente', () => {
  const a = criarConfetes({ semente: 42 });
  const b = criarConfetes({ semente: 42 });
  assert.deepEqual(a, b);
  assert.ok(a.length > 0 && a.length <= MAX_CONFETES);
  for (const confete of a) {
    assert.ok(confete.velocidade <= 130, 'chuva devagar, sem susto');
    assert.ok(confete.y <= 0, 'começa acima da tela');
  }
  let restantes = a;
  for (let i = 0; i < 60 * 20 && restantes.length > 0; i++) {
    restantes = passoConfetes(restantes, 1 / 60, { largura: 960, altura: 640 });
  }
  assert.equal(restantes.length, 0);
});

test('movimento reduzido: nenhum confete cai', () => {
  assert.deepEqual(criarConfetes({ movimentoReduzido: true }), []);
  assert.deepEqual(passoConfetes([], 1 / 60), []);
  assert.deepEqual(passoConfetes(null, 1 / 60), []);
});

test('bandeirinhas enfeitam o topo sem sair da tela', () => {
  const lista = bandeirinhas({ largura: 960 });
  assert.equal(lista.length, 12);
  for (const bandeira of lista) {
    assert.ok(bandeira.x >= 0 && bandeira.x <= 960);
    assert.ok(bandeira.y >= 0 && bandeira.y <= 60);
    assert.match(bandeira.cor, /^#/);
  }
  assert.ok(bandeirinhas({ quantidade: 999 }).length <= 24);
});
