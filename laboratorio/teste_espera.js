// Teste da conversa sobre tempo de espera: node laboratorio/teste_espera.js [pasta para prints]
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), path = require('path'), assert = require('assert'), prints = process.argv[2], aqui = __dirname;
(async () => {
  const x = JSON.parse(execFileSync('python3', ['-c', `
import json, testar_conexoes as c
con = c.abrir_duckdb(c.ler_csv())
con.execute("create temp view e as select f.*, d.ano_mes, d.dia_semana, case risco when 'Vermelho' then 0 when 'Laranja' then 10 when 'Amarelo' then 60 when 'Verde' then 120 else 240 end lim from fact_atendimento_ps f join dim_tempo d using (sk_tempo)")
m = "count(*), avg(espera_min), quantile_cont(espera_min, 0.5), quantile_cont(espera_min, 0.9), max(espera_min), 100.0*avg((espera_min<=lim)::int), sum((espera_min>lim)::int)"
t = lambda s: [list(map(lambda v: v if isinstance(v, str) else float(v), r)) for r in con.execute(s).fetchall()]
print(json.dumps(dict(cor=t(f"select risco, {m} from e group by 1"), mes=t(f"select ano_mes, {m} from e group by 1 order by 1"), dia=t(f"select dia_semana, {m} from e group by 1"),
 jul=t(f"select 'x', {m} from e where ano_mes=202607"), lar_seg=t(f"select 'x', {m} from e where risco='Laranja' and dia_semana='segunda'"), h2=t("select sum((espera_min>120)::int) from e"), mar=t(f"select 'x', {m} from e where ano_mes=202603"), mai=t(f"select 'x', {m} from e where ano_mes=202605"))))`], { cwd: aqui, encoding: 'utf8' }));
  const br = (v, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }), min = v => br(v) + ' min', medidas = r => [br(r[1]), min(r[2]), min(r[3]), min(r[4]), min(r[5]), br(r[6], 1) + '%', br(r[7])];
  const nav = await chromium.launch(), p = await nav.newPage({ viewport: { width: 1280, height: 900 } }), erros = []; p.on('pageerror', e => erros.push(e.message));
  await p.goto('file://' + path.join(aqui, 'index.html')); await p.click('#a-chat');
  const dig = async q => { await p.fill('#pergunta', q); await p.press('#pergunta', 'Enter'); return p.locator('.resp').last().evaluate(e => ({ t: e.innerText.replace(/\u00a0/g, ' '), tab: [...e.querySelectorAll('.parte')].filter(c => c.querySelector('table')).map(c => ({ n: c.querySelector('h3').textContent, l: [...c.querySelectorAll('tbody tr')].map(r => [...r.children].map(d => d.textContent.replace(/\u00a0/g, ' '))) })) })); };
  const T = (r, n) => { const t = r.tab.find(t => t.n.startsWith(n)); assert(t, `sem a tabela "${n}": ${r.tab.map(t => t.n)}`); return t.l; };
  const foto = async n => prints && p.screenshot({ path: path.join(prints, `espera-${n}.png`), fullPage: true });
  await foto('inicio');

  // a pergunta do usuário: análise com tabelas iguais ao SQL
  const r = await dig('qual a solução para diminuir o tempo de espera ?'); assert(r.tab.length >= 6);
  for (const s of x.cor) assert.deepEqual(T(r, 'Situação por cor').find(l => l[0] === s[0]).slice(2), medidas(s));
  assert.deepEqual(T(r, 'Mês a mês').map(l => l.slice(1)), x.mes.map(medidas)); assert.equal(T(r, 'O que fazer').length, 22);
  for (const s of x.dia) assert.deepEqual(T(r, 'Dia da semana').find(l => l[0].toLowerCase() === s[0]).slice(1), medidas(s));
  assert.equal(await p.locator('#assunto').isVisible(), true); await foto('analise');
  console.log('OK análise: tabelas por cor, mês e dia iguais ao SQL');

  // conversa sem repetir "espera"
  const falas = [
    ['e no laranja?', 'cor laranja'], ['e na segunda?', `cor laranja, segunda) de jan/2026 a nov/2026: ${min(x.lar_seg[0][2])}`, `${br(x.lar_seg[0][1])} atendimentos`], ['o que fazer nesse caso?', 'para o laranja'], ['voltar ao geral', '3.947 atendimentos'],
    ['por que demora?', 'causas a checar'], ['a recepção demora muito', 'Pelo que você contou', 'recepção'], ['o laudo demora', 'exame e laudo'], ['falta leito para internar', 'leito e internação'], ['os pacientes desistem e vão embora', 'Não vou estimar'], ['tem muito caso leve', 'casos leves', 'sem consulta médica'],
    ['à noite só tenho 1 médico', 'Já anotei: 1 médico', 'À noite'], ['chegam 6 por hora', 'Já anotei: 6 por hora, 1 médico'], ['15 minutos cada', 'Com 1 médico a fila só cresce'], ['e com mais um médico?', 'Com 2 médicos, a espera média fica perto de 19 min'], ['e se chegarem 20 por hora?', 'Com 2 médicos a fila só cresce'],
    ['quantos esperaram mais de 2 horas?', `${br(x.h2[0][0])} de 3.947`], ['e em julho?', `em jul/2026: ${min(x.jul[0][2])}`, `${br(x.jul[0][1])} atendimentos`], ['voltar ao geral', '3.947'], ['compare março e maio', `${min(x.mar[0][2])} e depois ${min(x.mai[0][2])}`], ['melhorou ou piorou?', 'Comparo jan/2026 a ago/2026 com set/2026 a nov/2026'],
    ['quem faz?', 'Quem faz o quê'], ['quanto custa?', 'não vou estimar'], ['o que dá para fazer sem contratar?', 'sem contratar nem comprar'], ['o que a enfermagem deve fazer?', 'triagem'], ['quais indicadores acompanhar?', 'Porta-ECG'], ['quais são os riscos?', 'Piora na sala de espera'], ['o que dizer ao paciente?', 'Na chegada'], ['qual a meta?', '120 minutos'],
    ['qual o pior dia da semana?', 'a maior é Sexta'], ['em que horário é pior?', 'não têm hora de chegada'], ['e o SUS?', '(SUS)'], ['xpto blabla', 'Não entendi essa parte sobre a espera'], ['fale mais', 'Vamos seguir na espera'],
    // sai do assunto quando a pergunta é de outro
    ['ocupação da UTI Adulto em março', 'Ocupação (UTI Adulto) em mar/2026'], ['e em abril?', 'Ocupação (UTI Adulto) em abr/2026'], ['UTI lotada, o que fazer?', 'Causas comuns e o que analisar'], ['quais as causas?', 'UTI lotada: causas'], ['como medir?', 'UTI lotada: o que acompanhar'], ['sair deste assunto', 'saímos do assunto'],
    ['Chegam 12 por hora, 15 minutos cada, 3 médicos', 'Com 3 médicos a fila só cresce', '4 (sugerido)'], ['qual a dose de dipirona?', 'Não informo dose'], ['tudo sobre sepse', 'Sepse'], ['qual a capital da França?', 'Não entendi']];
  for (const [q, ...quer] of falas) { const a = await dig(q); for (const k of quer) assert(a.t.includes(k), `"${q}" esperava "${k}" e respondeu "${a.t.slice(0, 400)}"`); assert(!/undefined|NaN|\[object/.test(a.t), `"${q}": ${a.t.slice(0, 300)}`); }
  assert.equal(await p.locator('#assunto').isVisible(), false);
  console.log('OK conversa:', falas.length, 'falas seguidas');

  // todos os filtros e divisões, sem valor quebrado
  const ruins = await p.evaluate(() => { const o = []; for (const c of ['', ...CORES]) for (const d of ['', 'segunda', 'domingo']) for (const m of ['', 'julho', 'março e maio']) for (const k of ['espera', 'espera por mês', 'espera por diagnóstico', 'espera por convênio']) { tema = null; const q = `${k} ${c} ${d} ${m}`, t = JSON.stringify(conversar(q) || 'nulo', (a, v) => typeof v === 'function' ? undefined : v === undefined || Number.isNaN(v) || v === Infinity ? '!!!' : v); if (/!!!|undefined|NaN|"nulo"/.test(t)) o.push(q + ' ' + t.slice(0, 200)); } tema = null; return o; });
  assert.deepEqual(ruins, []); console.log('OK 216 combinações de filtro');

  // depois de recarregar, a conversa e o assunto voltam
  await p.click('#b-limpar'); await dig('tempo de espera'); await dig('e no verde?'); await p.reload(); await p.click('#a-chat');
  assert.match(await p.locator('#assunto').innerText(), /verde/); assert.equal(await p.locator('.perg').count(), 2); await p.locator('#assunto button').click(); assert.equal(await p.locator('#assunto').isVisible(), false);
  await p.setViewportSize({ width: 390, height: 844 }); await p.click('#b-limpar'); await foto('celular-inicio');
  for (const q of ['qual a solução para diminuir o tempo de espera ?', 'chegam 12 por hora, 15 minutos cada, 3 médicos', 'quais os riscos?']) { await dig(q); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'rolagem lateral em ' + q); }
  await foto('celular');
  assert.deepEqual(erros, []); console.log('OK recarregar e celular\nEspera: todos os testes passaram'); await nav.close();
})().catch(e => { console.error(e.message); process.exit(1); });
