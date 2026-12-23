// Teste da base de conhecimento no chat: node laboratorio/teste_conhecimento.js [pasta para prints]
const { chromium } = require('playwright'), { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs'), assert = require('assert'), prints = process.argv[2], aqui = __dirname;
(async () => {
  const x = JSON.parse(execFileSync('python3', ['-c', `
import json, testar_conexoes as c
con = c.abrir_duckdb(c.ler_csv()); um = lambda s: con.execute(s).fetchone()[0]
print(json.dumps(dict(
 laranja=um("select 100.0*avg((espera_min>10)::int) from fact_atendimento_ps where risco='Laranja'"),
 falta=um("select sum(dias_ruptura) from fact_estoque_mensal"),
 iam=um("select count(*) from fact_internacao join dim_cid using (sk_cid) where codigo='I21' and sk_tempo_entrada>=20260101"),
 obito=um("select 100.0*sum((tipo_alta='Óbito')::int)/count(*) from fact_internacao join dim_cid using (sk_cid) where codigo='J18' and sk_tempo_alta is not null"))))`], { cwd: aqui, encoding: 'utf8' }));
  const br = (v, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const srv = require('http').createServer((q, r) => {
    const n = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html', a = path.join(aqui, n); let b = fs.existsSync(a) ? fs.readFileSync(a) : null;
    if (n === 'conhecimento/equipe.csv' && srv.modo === 'editado') b = Buffer.from(String(b).replace('Todo paciente internado, com visita diária.', 'TEXTO EDITADO'));
    if (n === 'conhecimento/equipe.csv' && srv.modo === 'quebrado') b = Buffer.from('funcao;x\na;b\n');
    r.writeHead(b ? 200 : 404, { 'content-type': n.endsWith('.html') ? 'text/html' : 'text/plain; charset=utf-8' }); r.end(b || '');
  }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r));
  const nav = await chromium.launch(), p = await nav.newPage({ viewport: { width: 1280, height: 900 } }), erros = [], url = `http://127.0.0.1:${srv.address().port}/`;
  p.on('pageerror', e => erros.push(e.message));
  const abre = async () => { await p.goto(url); await p.waitForLoadState('networkidle'); await p.click('#a-chat'); };
  const pergunta = async q => {
    await p.fill('#pergunta', q); await p.press('#pergunta', 'Enter');
    await p.waitForFunction(() => !/^Consultando/.test([...document.querySelectorAll('.resp .frase')].at(-1).textContent));
    return (await p.locator('.resp').last().textContent()).replace(/\u00a0/g, ' ');
  };
  await abre(); assert.equal(await p.textContent('#sb-estado'), '');
  const casos = [
    ['Analise o hospital e diga o que fazer', `Laranja: ${br(x.laranja, 1)}% esperaram`, `${br(x.falta)} dias em falta`, 'O que fazer:'],
    ['analise a UTI Adulto', 'em UTI Adulto'], ['analise maternidade em 2024', 'Só tenho dados'], ['analise o custo', 'Custo alto por paciente-dia'],
    ['tudo sobre sepse', 'Surviving Sepsis Campaign 2026', 'Falta revisão de profissional'], ['penumonia', 'Pneumonia adquirida'], ['falta de ar', 'Insuficiência respiratória'],
    ['infecção urinária', 'Infecção urinária'], ['exames para avc', 'Tomografia de crânio'], ['dor no peito', 'Dor torácica'], ['dose de morfina', 'Não informo dose'],
    ['Preço da ceftriaxona 1 g', 'Teto de fábrica', 'ROCEFIN', '09/12/2026'], ['preço do alteplase', 'R$ 573,19'], ['custo da dipirona', 'Custo cadastrado nestes dados fictícios'],
    ['preço da adrenalina', 'ADREN', '1 MG/ML'], ['preço de xyzabol', 'Não encontrei esse medicamento'], ['Quanto o SUS paga por apendicite?', 'R$ 414,62'], ['tabela sus hemodiálise', 'HEMODIÁLISE CONTÍNUA'],
    ['tuss ressonância', 'A TUSS não traz preço'], ['cid J18', 'J18.0'], ['cid de escabiose', 'B86'], ['cid Z00.0', 'Z00.0'],
    ['internações por infarto', `: ${br(x.iam)}.`], ['mortalidade por pneumonia', `${br(x.obito, 1)}%`], ['mortalidade por asma', 'Não há casos de asma'], ['Quais doenças mais internam?', 'Internações por doença'],
    ['quantos partos normais', 'Internações (Parto normal)'], ['o que é ocupação', '75% a 85%'], ['meta de cesárea', '10% a 15%'], ['como reduzir a reinternação?', 'Conciliação de medicamentos'],
    ['hospital lotado', 'Superlotação'], ['glosa', 'Valor glosado'], ['equipe multidisciplinar', 'Visita multidisciplinar'], ['potássio', '3,5 a 5,0'], ['O que você sabe?', '27.076'],
    ['quais exames você conhece', 'Conheço 70'], ['ocupação da maternidade em junho', 'Ocupação (Maternidade) em jun/2026'], ['e em julho?', 'jul/2026'], ['qual a capital da França?', 'Não entendi'],
  ];
  for (const [q, ...quer] of casos) { const r = await pergunta(q); for (const k of quer) assert(r.includes(k), `"${q}" esperava "${k}" e respondeu "${r.slice(0, 300)}"`); }
  console.log('OK base de conhecimento:', casos.length, 'perguntas');
  // Cada nome da base abre a própria ficha
  const perdidos = await p.evaluate(() => TIPOS.flatMap(t => SABER[t].filter(x => !casar(ajustar(limpo(titulo(t, x))), t).some(c => c.x === x)).map(x => titulo(t, x))));
  assert.deepEqual(perdidos, []);
  srv.modo = 'editado'; await abre(); assert((await pergunta('o que faz o médico')).includes('TEXTO EDITADO'));
  srv.modo = 'quebrado'; await abre(); assert.match(await p.textContent('#sb-estado'), /equipe.csv está com colunas diferentes/); assert((await pergunta('o que faz o enfermeiro')).includes('Enfermeiro'));
  console.log('OK edição pelo GitHub e arquivo com erro');
  srv.modo = ''; for (const w of [1280, 390]) {
    await p.setViewportSize({ width: w, height: 900 }); await abre(); await p.click('#b-limpar');
    for (const q of ['Analise o hospital e diga o que fazer', 'tudo sobre infarto', 'Preço da ceftriaxona 1 g']) await pergunta(q);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'rolagem lateral em ' + w);
    if (prints) await p.screenshot({ path: path.join(prints, `base-${w}.png`), fullPage: true });
  }
  await p.goto('file://' + path.join(aqui, 'index.html')); await p.click('#a-chat'); assert.match(await pergunta('cid J18'), /só abre no site publicado/);
  assert.deepEqual(erros, []); await nav.close(); srv.close(); console.log('Base: todos os testes passaram');
})().catch(e => { console.error('FALHA', e.message); process.exit(1); });
