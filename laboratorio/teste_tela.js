// Teste da tela no navegador: node laboratorio/teste_tela.js [pasta para prints]
const { chromium } = require('playwright'), { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const prints = process.argv[2], aqui = __dirname;
const py = cod => execFileSync('python3', ['-c', cod], { cwd: aqui, encoding: 'utf8' });

(async () => {
  const esperado = JSON.parse(py(`
import json, testar_conexoes as c
t = c.ler_csv(); con = c.abrir_duckdb(t)
print(json.dumps([[a, b, u, {**c.metricas(con, a, b, u), "reinternacoes": c.reinternacoes(t, a, b, u)}]
  for a, b in ((202601, 202611), (202603, 202605)) for u in (None, 1, 2, 3, 4, 5)]))`));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-')), editada = path.join(tmp, 'editada.xlsx');
  // Altera um custo e cria um item de estoque sem dimensão.
  py(`
from openpyxl import load_workbook
w = load_workbook('planilha_teste.xlsx'); w['fact_custo']['D2'] = 999999; w['fact_estoque_mensal']['B2'] = 77
w.save(${JSON.stringify(editada)})`);
  const nav = await chromium.launch(), p = await nav.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: prints ? 2 : 1 }), erros = [];
  p.on('pageerror', e => erros.push(e.message)); p.on('console', m => m.type() === 'error' && erros.push(m.text()));
  const foto = async n => prints && p.screenshot({ path: path.join(prints, n + '.png'), fullPage: true });
  const texto = id => p.textContent('#' + id);
  await p.goto('file://' + path.join(aqui, 'index.html'));

  for (const [a, b, u, m] of esperado) {
    const r = await p.evaluate(([a, b, u]) => metricas(a, b, u), [a, b, u]);
    for (const k in m) assert(Math.abs(r[k] - m[k]) < .01, `${a}-${b} unidade ${u}: ${k} tela ${r[k]} x SQL ${m[k]}`);
  }
  console.log('OK indicadores da tela iguais ao SQL:', esperado.length, 'combinações');
  await foto('painel');
  await p.selectOption('#f-un', '1'); assert.equal(await p.locator('.ala.fora').count(), 4);
  await p.click('.ala[data-un="1"]'); assert.equal(await p.inputValue('#f-un'), ''); await p.click('.ala[data-un="1"]'); assert.equal(await p.inputValue('#f-un'), '1');
  await p.selectOption('#f-ini', '202611'); await p.selectOption('#f-fim', '202603'); assert.equal(await p.inputValue('#f-ini'), '202603');
  await p.fill('#dia', '0'); assert.match(await texto('dia-nome'), /^1 de março/);
  await p.click('#tocar'); await p.waitForFunction(() => +document.getElementById('dia').value > 1); await p.click('#tocar');
  await p.selectOption('#f-un', '');
  console.log('OK filtros e mapa de leitos');

  await p.click('#a-modelo');
  for (const f of await p.locator('#f-fato option').allTextContents()) {
    await p.selectOption('#f-fato', f);
    assert.equal(await p.locator('#estrela path').count(), await p.locator('#estrela [data-fk]').count());
  }
  await p.selectOption('#f-fato', 'fact_internacao'); await foto('modelo');
  await p.click('[data-t=dim_paciente]'); assert.equal(await texto('t-nome'), 'dim_paciente');
  console.log('OK fato e dimensão');

  await p.click('#a-conexoes'); assert.match(await texto('resumo'), /testes passaram/); await foto('conexoes');
  await p.click('#b-erro'); assert.match(await texto('resumo'), /falharam/); assert(await p.isVisible('#aviso'));
  await p.click('#b-volta'); assert.match(await texto('resumo'), /passaram/);
  await p.setInputFiles('#arq', path.join(aqui, 'planilha_teste.xlsx')); await p.waitForSelector('#msg.ok');
  assert.match(await texto('msg'), /13 tabelas/);
  assert(await p.evaluate(() => JSON.stringify(D) === JSON.stringify(CARGA.dados)), 'planilha lida difere dos dados');
  await p.setInputFiles('#arq', editada); await p.waitForFunction(() => /editada/.test(document.getElementById('msg').textContent));
  assert.equal(await p.evaluate(() => D.fact_custo[0][3]), 999999); assert.match(await texto('resumo'), /1 de \d+ testes falharam/);
  console.log('OK planilha original e planilha editada');
  await p.click('#b-volta');
  await p.setInputFiles('#arq', path.join(aqui, 'dados', 'fact_custo.csv')); await p.waitForSelector('#msg.ok'); assert.match(await texto('msg'), /1 tabela lida/);
  const antes = await p.evaluate(() => JSON.stringify(D.fact_custo));
  for (const [nome, corpo] of [['fact_custo.csv', 'sk_tempo,valor\n1,2'], ['fact_custo.csv', 'sk_tempo,sk_unidade,categoria,valor\n20261399,1,x,2'], ['quebrada.xlsx', 'nada']]) {
    await p.evaluate(() => document.getElementById('msg').textContent = '');
    await p.setInputFiles('#arq', { name: nome, mimeType: 'text/csv', buffer: Buffer.from(corpo) });
    await p.waitForFunction(() => /^Não conectou/.test(document.getElementById('msg').textContent));
  }
  assert.equal(await p.evaluate(() => JSON.stringify(D.fact_custo)), antes);
  console.log('OK CSV e arquivos inválidos, sem perder os dados anteriores');

  await p.setViewportSize({ width: 390, height: 844 });
  for (const a of ['a-painel', 'a-modelo', 'a-conexoes']) {
    await p.click('#' + a); await p.waitForTimeout(250);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'rolagem lateral em ' + a);
    await foto('celular-' + a);
  }
  await p.emulateMedia({ colorScheme: 'dark' }); await p.setViewportSize({ width: 1280, height: 900 }); await p.click('#a-painel'); await p.waitForTimeout(250); await foto('escuro');
  console.log('OK celular sem rolagem lateral');
  assert.deepEqual(erros, []); await nav.close(); fs.rmSync(tmp, { recursive: true });
  console.log('Tela: todos os testes passaram');
})().catch(e => { console.error('FALHA', e.message); process.exit(1); });
