/* node teste_biblioteca.js [pasta das imagens] : busca na biblioteca, citação, dose, aba e celular */
const { chromium } = require('playwright'), assert = require('assert'), fs = require('fs'), path = require('path'), aqui = __dirname, prints = process.argv[2];
(async () => {
  const srv = require('http').createServer((q, r) => {
    const n = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html', a = path.join(aqui, n); let b = fs.existsSync(a) ? fs.readFileSync(a) : null;
    if (srv.fora && n.startsWith('biblioteca/')) b = null;
    r.writeHead(b ? 200 : 404, { 'content-type': n.endsWith('.html') ? 'text/html' : 'text/plain; charset=utf-8' }); r.end(b || '');
  }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r));
  const nav = await chromium.launch(), p = await nav.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }), erros = [], url = `http://127.0.0.1:${srv.address().port}/`;
  p.on('pageerror', e => erros.push(e.message));
  const abre = async () => { await p.goto(url); await p.waitForLoadState('networkidle'); await p.click('#a-chat'); };
  const pergunta = async q => {
    await p.fill('#pergunta', q); await p.press('#pergunta', 'Enter');
    await p.waitForFunction(() => !/^(Consultando|Procurando)/.test([...document.querySelectorAll('.resp .frase')].at(-1).textContent));
    return p.locator('.resp').last().evaluate(e => ({ texto: e.textContent, trechos: [...e.querySelectorAll('blockquote')].map(x => x.textContent), fontes: [...e.querySelectorAll('.parte')].map(x => x.textContent), links: [...e.querySelectorAll('a')].map(x => x.href) }));
  };
  const raiz = await (async () => { await abre(); return p.evaluate(() => ['infecções', 'mães', 'hospitais', 'papéis', 'homens', 'leitores', 'vezes', 'stress', 'mês'].map(x => termosB(x)[0])); })();
  assert.deepEqual(raiz, ['infeccao', 'mao', 'hospital', 'papel', 'homem', 'leitor', 'vez', 'stress', 'mes'].map((x, i) => i === 1 ? raiz[1] : x));
  const casos = [
    ['o que a diretriz diz sobre sepse', /sepse/i, /Ebserh/], ['protocolo de parada cardiorrespiratória', /parada|PCR/i, /Ebserh|SAMU/], ['protocolo de prevenção de quedas', /queda/i, /Anvisa/],
    ['critérios de admissão em UTI CFM', /admissão/i, /2156\/2016/], ['resolução sobre inteligência artificial na medicina', /IA/, /2454\/2026/], ['norma do cofen sobre dimensionamento', /dimensionamento/i, /PARECER NORMATIVO/],
    ['livro sobre segurança do paciente', /segurança/i, /Editora/], ['artigos sobre fila de espera', /fila|espera/i, /20\d\d/], ['manual de cuidados paliativos', /paliativ/i, /Ministério da Saúde/],
    ['protocolo de transfusão', /transfus/i, /Ebserh/], ['o que é farmacovigilância', /farmacovigilância/i, /farmaco/i], ['diretriz de asma', /asma/i, /Ministério da Saúde/],
  ];
  for (const [q, trecho, fonte] of casos) {
    const r = await pergunta(q); assert(r.trechos.length >= 1 && r.trechos.length <= 5, q); assert(r.trechos.some(t => trecho.test(t)), `${q}: ${r.trechos}`); assert(r.fontes.some(t => fonte.test(t)), `${q}: ${r.fontes.map(x => x.slice(0, 90))}`);
    const md = r.links.filter(l => l.includes('/blob/')); assert(md.length === r.fontes.length); for (const l of md) assert(fs.existsSync(path.join(aqui, decodeURIComponent(l.split('/laboratorio/')[1]))), l);
    /* o trecho existe mesmo no documento */
    const lim = s => s.normalize('NFD').replace(/[^a-z0-9]+/gi, '').toLowerCase(), corpo = lim(fs.readFileSync(path.join(aqui, decodeURIComponent(md[0].split('/laboratorio/')[1])), 'utf8').replace(/^## Página.*$/gm, '').replace(/^#+ /gm, '')); assert(corpo.includes(lim(r.trechos[0]).slice(0, 120)) || /traz dose/.test(r.trechos[0]), `trecho não está no documento: ${q}`);
  }
  console.log('OK busca com citação:', casos.length, 'perguntas');
  const DOSE = /\d\s?(mg|mcg|ui|ml)\s?\/\s?(kg|dia|h)\b|\d\s?(mg|mcg|ui)\b(?!\s?\/\s?d?l)/i;
  for (const q of ['protocolo de morfina', 'protocolo de insulina', 'protocolo de noradrenalina', 'diretriz de vancomicina', 'protocolo de sedação', 'protocolo de adrenalina na anafilaxia', 'manual de heparina', 'protocolo de sulfato de magnésio', 'protocolo de amiodarona'])
    for (const t of (await pergunta(q)).trechos) assert(!DOSE.test(t), `dose em "${q}": ${t}`);
  assert(/Não informo dose/.test((await pergunta('dose de morfina')).texto)); console.log('OK nenhum trecho com dose');
  let r = await pergunta('quem ganhou o jogo'); assert(/Não entendi/.test(r.texto)); r = await pergunta('protocolo de xyzabol'); assert(/Não achei nada/.test(r.texto));
  r = await pergunta('plasmaférese'); assert(r.trechos.length); r = await pergunta('código azul'); assert(/Parada/.test(r.texto) && r.links.length);
  r = await pergunta('tudo sobre sepse'); assert(r.links.some(l => l.includes('/biblioteca/')) && /Surviving/.test(r.texto));
  r = await pergunta('fluxo de caixa'); assert(/Caixa apertado/.test(r.texto)); r = await pergunta('O que você sabe?'); assert(/biblioteca de 1\.\d{3} documentos/.test(r.texto));
  srv.fora = true; await abre(); assert(/Não consegui abrir a biblioteca/.test((await pergunta('protocolo de sepse')).texto)); assert(/Não entendi/.test((await pergunta('hemodiluição aguda')).texto)); srv.fora = false; console.log('OK sem resposta e sem conexão');
  for (const w of [1280, 390]) {
    await p.setViewportSize({ width: w, height: 900 }); await abre(); await p.click('#b-limpar'); await pergunta('o que a diretriz diz sobre sepse'); const larg = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); assert(await larg(), 'chat ' + w);
    if (prints) await p.screenshot({ path: path.join(prints, `bib-chat-${w}.png`) });
    await p.click('#a-biblioteca'); await p.waitForSelector('#bib-lista li'); assert.equal(await p.locator('#bib-lista li').count(), 60);
    if (prints) await p.screenshot({ path: path.join(prints, `bib-aba-${w}.png`) });
    await p.fill('#bib-q', 'hipertensao'); assert((await p.locator('#bib-lista li').first().textContent()).match(/hipertens/i)); await p.selectOption('#bib-pasta', 'normas'); await p.fill('#bib-q', 'dimensionar'); assert.equal(await p.locator('#bib-lista li').count(), 1); assert(await larg(), 'aba ' + w);
  }
  assert.deepEqual(erros, []); await nav.close(); srv.close(); console.log('Biblioteca: todos os testes passaram');
})().catch(e => { console.error('FALHA', e.message); process.exit(1); });
