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
  const x = JSON.parse(py(`
import json, testar_conexoes as c
con = c.abrir_duckdb(c.ler_csv()); um = lambda s: con.execute(s).fetchone()[0]
print(json.dumps(dict(
 espera=um("select avg(espera_min) from fact_atendimento_ps where risco='Verde' and sk_tempo between 20260401 and 20260430"),
 cir=um("select count(*) from fact_cirurgia join fact_internacao using (sk_internacao) where cancelada=0 and sk_unidade=4 and sk_tempo between 20260101 and 20260630"),
 canc=um("select 100.0*sum(cancelada)/count(*) from fact_cirurgia"),
 consumo=um("select sum(qtd_consumo*custo_unitario) from fact_estoque_mensal join dim_item using (sk_item) where sk_tempo=20260501"),
 perda=um("select sum(qtd_perda*custo_unitario) from fact_estoque_mensal join dim_item using (sk_item)"),
 cobertura=um("select sum(qtd_final*custo_unitario)/(sum(qtd_consumo*custo_unitario)/31.0) from fact_estoque_mensal join dim_item using (sk_item) where sk_tempo=20260501"),
 falta=con.execute("select nome, sum(dias_ruptura) s from fact_estoque_mensal join dim_item using (sk_item) group by 1 order by 2 desc").fetchone(),
 sus=um("select count(*) from fact_internacao where sk_convenio=1 and sk_tempo_alta between 20260301 and 20260531"),
 ps=um("select count(*) from fact_atendimento_ps"))))`));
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

  // Chat: cada resposta confere com o SQL
  await p.click('#b-volta'); await p.click('#a-chat'); assert.equal(await p.locator('#exemplos button').count(), 8);
  const br = (v, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sql = (a, b, u) => esperado.find(e => e[0] === a && e[1] === b && e[2] === u)[3], ano = u => sql(202601, 202611, u), tri = u => sql(202603, 202605, u);
  const casos = [
    ['Qual foi a ocupação da UTI Adulto de março a maio?', br(tri(1).pacientes_dia / tri(1).leitos_dia * 100, 1) + '%'],
    ['e na maternidade?', br(tri(5).pacientes_dia / tri(5).leitos_dia * 100, 1) + '%'],
    ['ocupaçao da maternidde no ano', br(ano(5).pacientes_dia / ano(5).leitos_dia * 100, 1) + '%'],
    ['Qual unidade tem o maior custo por paciente-dia?', `R$ ${br(ano(1).custo / ano(1).pacientes_dia)}, de UTI Adulto`],
    ['permanência média da clínica médica', br(ano(3).pacientes_dia / ano(3).saidas, 1) + ' dias'],
    ['mortalidade geral', br(ano(null).obitos / ano(null).saidas * 100, 1) + '%'],
    ['reinternação da clínica cirúrgica', br(ano(4).reinternacoes / ano(4).saidas * 100, 1) + '%'],
    ['quantos óbitos na maternidade?', 'suprimido'],
    ['quanto custou o hospital? custo total', 'R$ ' + br(ano(null).custo)],
    ['espera do risco verde em abril', br(x.espera) + ' min'],
    ['quantas cirurgias na clínica cirúrgica no primeiro semestre', br(x.cir)],
    ['taxa de cirurgias canceladas', br(x.canc, 1) + '%'],
    ['consumo em maio', 'R$ ' + br(x.consumo)], ['perdas por vencimento', 'R$ ' + br(x.perda)], ['cobertura em maio', br(x.cobertura, 1) + ' dias'],
    ['Quais itens mais faltaram no estoque?', `${x.falta[1]} dias em falta, de ${x.falta[0]}`],
    ['qual mês teve mais óbitos na maternidade', 'Nenhum chegou a 3 casos'], ['medicamentos com mais perda', 'por item, só medicamento'],
    ['custo da dipirona', 'Teto de preço de dipirona'], ['quais remédios faltaram em abril', 'só medicamento'], ['qual o mês com mais internações?', 'Internações por mês'],
    ['quantos leitos livres hoje', 'São 125 leitos, com 24 livres em 30/nov/2026'], ['como é calculada a ocupação?', 'pacientes-dia divididos por leitos-dia'],
    ['consumo de máscara cirúrgica', 'Máscara cirúrgica'], ['ruptura da luva', 'por item'],
    ['saídas do SUS entre março e maio', br(x.sus)], ['quantos atendimentos no pronto-socorro', br(x.ps)],
    ['compare a ocupação de março e maio', 'por mês, em mar/2026 e mai/2026'], ['ocupação das UTIs, uti por unidade', 'UTI Adulto'],
    ['ocupação em dezembro', 'Não tenho dados de dez/2026'], ['ocupação em 2024', 'Só tenho dados de'], ['espera por unidade', 'não pode ser separado por unidade'],
    ['mortalidade por sexo', 'Ainda não respondo'], ['qual a capital da França?', 'Não entendi'], ['As conexões estão funcionando?', 'os 37 testes'], ['ajuda', 'Pergunte sobre um indicador'],
    ['<img src=x onerror=alert(1)>', 'Não entendi'],
  ];
  for (const [q, quer] of casos) {
    await p.fill('#pergunta', q); await p.press('#pergunta', 'Enter');
    const r = (await p.locator('.resp').last().locator('.frase').textContent()).replace(/\u00a0/g, ' ');
    assert(r.includes(quer), `"${q}" esperava "${quer}" e respondeu "${r}"`);
  }
  await p.reload(); await p.click('#a-chat'); assert.equal(await p.locator('.perg').count(), 30);
  await p.click('#b-limpar'); assert.equal(await p.locator('.perg').count(), 0);
  for (const q of ['Qual foi a ocupação da UTI Adulto em março?', 'Qual unidade tem o maior custo por paciente-dia?']) { await p.fill('#pergunta', q); await p.click('#f-chat button[type=submit]'); }
  await p.waitForTimeout(500); await foto('chat');
  console.log('OK chat:', casos.length, 'perguntas');

  // Leitura dos arquivos do repositório por HTTP, com edição e com erro
  const srv = require('http').createServer((q, r) => {
    const n = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html', a = path.join(aqui, n); let b = fs.existsSync(a) ? fs.readFileSync(a) : null;
    if (n === 'dados/fact_custo.csv' && srv.modo === 'editado') b = Buffer.from(String(b).replace(/^(20260101,1,Pessoal,).*$/m, '$1123456.5'));
    if (n === 'dados/fact_custo.csv' && srv.modo === 'quebrado') b = Buffer.from('sk_tempo,valor\n1,2\n');
    r.writeHead(b ? 200 : 404, { 'content-type': n.endsWith('.html') ? 'text/html' : 'text/plain; charset=utf-8' }); r.end(b || '');
  }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r));
  const web = await nav.newPage({ viewport: { width: 1280, height: 900 } }); web.on('pageerror', e => erros.push(e.message));
  await web.goto(`http://127.0.0.1:${srv.address().port}/`); await web.click('#a-conexoes'); await web.waitForSelector('#gh-estado.ok');
  assert.match(await web.textContent('#gh-estado'), /13 tabelas e 20 ligações/); assert.match(await web.textContent('#fonte'), /tabelas do GitHub/);
  assert(await web.evaluate(() => JSON.stringify(D) === JSON.stringify(CARGA.dados)), 'CSV do repositório difere da cópia embutida');
  await web.waitForTimeout(300); assert.equal(await web.textContent('#sb-estado'), '');
  if (prints) await web.screenshot({ path: path.join(prints, 'github.png') });
  srv.modo = 'editado'; await web.click('#b-reler'); await web.waitForFunction(() => D.fact_custo.some(l => l[3] === 123456.5));
  srv.modo = 'quebrado'; await web.click('#b-reler'); await web.waitForSelector('#gh-estado.erro');
  assert.match(await web.textContent('#gh-estado'), /fact_custo está sem a coluna/); assert(await web.evaluate(() => D.fact_custo.some(l => l[3] === 123456.5)));
  await web.close(); srv.close();
  console.log('OK leitura do GitHub, edição e arquivo com erro');

  await p.setViewportSize({ width: 390, height: 844 });
  for (const a of ['a-painel', 'a-modelo', 'a-conexoes', 'a-chat']) {
    await p.click('#' + a); await p.waitForTimeout(250);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'rolagem lateral em ' + a);
    await foto('celular-' + a);
  }
  await p.emulateMedia({ colorScheme: 'dark' }); await p.setViewportSize({ width: 1280, height: 900 }); await p.click('#a-painel'); await p.waitForTimeout(250); await foto('escuro');
  console.log('OK celular sem rolagem lateral');
  assert.deepEqual(erros, []); await nav.close(); fs.rmSync(tmp, { recursive: true });
  console.log('Tela: todos os testes passaram');
})().catch(e => { console.error('FALHA', e.message); process.exit(1); });
