/* conhecimento: textos de conhecimento/*.csv e tabelas oficiais. Também responde por regras, sem IA. */
const SABER = JSON.parse(document.getElementById('saber').textContent), TIPOS = ['doencas', 'exames', 'indicadores', 'solucoes', 'equipe', 'cargos', 'especialidades', 'cirurgias', 'imagens', 'faixas'];
const r2 = v => 'R$ ' + nf(v, 2), tem = (q, k) => (' ' + q + ' ').includes(' ' + k + ' '), lista = s => (s || '').split('|').filter(Boolean);
const titulo = (t, x) => x[{solucoes: 'problema', equipe: 'funcao', cargos: 'cargo', faixas: 'exame'}[t] || 'nome'];
let CHAVES, VOC;
/* tira o plural simples, para "partos normais" casar com "parto normal" */
const sing = s => s.split(' ').map(p => p.length > 4 ? p.replace(/(ais|s)$/, m => m === 'ais' ? 'al' : '') : p).join(' ');
function indexar() {
  CHAVES = Object.fromEntries(TIPOS.map(t => [t, SABER[t].flatMap(x => [...new Set([titulo(t, x), ...lista(x.sinonimos)].map(limpo))].map(k => ({k: sing(k), x})))]));
  VOC = new Set(TIPOS.flatMap(t => SABER[t].flatMap(x => [titulo(t, x), ...lista(x.sinonimos)].flatMap(n => limpo(n).split(' ')))).concat(Object.keys(SABER.precos).map(limpo)).filter(p => p.length > 5));
}
indexar();
/* corrige um erro de digitação se só uma palavra da base estiver perto */
const ajustar = q => q.split(' ').map(p => {
  if (p.length < 6 || VOC.has(p) || VOCAB.includes(p) || /\d/.test(p)) return p;
  const c = [...VOC].filter(v => Math.abs(v.length - p.length) <= 2).map(v => [distancia(p, v), v]).filter(x => x[0] <= (p.length > 7 ? 2 : 1)).sort((a, b) => a[0] - b[0]);
  return c.length && (c.length === 1 || c[0][0] < c[1][0]) ? c[0][1] : p;
}).join(' ');
/* a expressão mais longa vence: "infecção urinária" não vira "infecção" */
function casar(q, t) {
  q = sing(q);
  const a = CHAVES[t].filter(c => tem(q, c.k)).sort((x, y) => y.k.length - x.k.length), fica = a.filter((c, i) => !a.slice(0, i).some(m => m.k !== c.k && tem(m.k, c.k)));
  return fica.filter((c, i) => fica.findIndex(y => y.x === c.x) === i);
}
const cidsDe = x => D.dim_cid.filter(l => lista(x.cid).some(c => l[1].startsWith(c) || c.startsWith(l[1])));
const APELIDO = {adrenalina: 'epinefrina', noradrenalina: 'norepinefrina', fentanil: 'fentanila', aas: 'acido acetilsalicilico', 'soro fisiologico': 'cloreto de sodio', insulina: 'insulina humana', penicilina: 'benzilpenicilina', cetamina: 'escetamina'};
const apelidar = q => Object.entries(APELIDO).reduce((s, [a, b]) => tem(s, b) ? s : (' ' + s + ' ').replace(` ${a} `, ` ${b} `).trim(), q);
const remedioDe = q => Object.keys(SABER.precos).filter(k => tem(apelidar(q), limpo(k)));
const faixa = k => { const p = SABER.precos[k]; return p ? [k, p[0], p[1] === p[3] ? r2(p[1]) : `${r2(p[1])} a ${r2(p[3])}`, r2(p[2])] : [k, 0, 'sem preço na lista', '']; };
const CAB_PRECO = ['Medicamento', 'Apresentações', 'Teto por embalagem', 'Valor do meio'], dataBr = s => s.split('-').reverse().join('/');
const notaCmed = () => `Fonte: CMED/Anvisa, lista de ${dataBr(SABER.fontes.medicamentos.publicado)}, preço de fábrica com ICMS de 18%, ou 0% nos itens isentos. É o teto legal por embalagem, não o preço pago. Tamanhos e doses são diferentes, então compare a mesma apresentação.`;
const notaSus = () => `Fonte: SIGTAP, competência ${SABER.fontes.sigtap.versao}. Zero quer dizer que não há valor próprio nessa modalidade.`;
const tabSus = cs => [['Código', 'Procedimento', 'Ambulatorial', 'Internação'], cs.map(c => SABER.sus[c] ? [c, SABER.sus[c][0], r2(SABER.sus[c][1]), r2(SABER.sus[c][2])] : [c, 'código fora da cópia desta página', '', ''])];
const CLINICO = 'Apoio à gestão e ao estudo. Falta revisão de profissional habilitado. Não use para decidir o cuidado de uma pessoa.';

/* tabelas oficiais inteiras: só são baixadas quando a pergunta precisa */
const OFICIAL = {}, BAIXANDO = {};
function baixar(t) {
  return BAIXANDO[t] ||= (async () => {
    if (!location.protocol.startsWith('http')) throw Error('esta consulta usa a tabela completa, que só abre no site publicado');
    const r = await fetch(`conhecimento/oficial/${t}.csv`); if (!r.ok) throw Error(`a tabela ${t} respondeu ${r.status}`);
    const [cab, ...ls] = lerCsv(await r.text()).linhas, busca = t === 'medicamentos' ? [0, 1, 2] : [0, 1];
    OFICIAL[t] = ls.map(l => ({...Object.fromEntries(cab.map((c, i) => [c, l[i]])), _b: ' ' + limpo(busca.map(i => l[i]).join(' ')) + ' '}));
  })().catch(e => { delete BAIXANDO[t]; throw e; });
}
const VAZIAS = /^(qual|quais|que|quanto|quanta|custa|custam|custo|custos|preco|precos|valor|valores|tabela|codigo|codigos|cid|cid10|sigtap|tuss|sus|cmed|pmc|teto|maximo|paga|pago|pagam|reembolso|procedimento|procedimentos|medicamento|medicamentos|remedio|remedios|generico|genericos|mais|barato|baratos|caro|para|por|com|sem|uma|uns|dos|das|nos|nas|the|sao|foi|tem|ver|mostre|mostrar|buscar|busque|procure|liste|lista|exame|o|a|os|as|e|de|do|da|no|na|em|um|me)$/;
const FORMA = {injetavel: 'inj', comprimido: 'com', comprimidos: 'com', xarope: 'xpe', capsula: 'cap', capsulas: 'cap', solucao: 'sol', creme: 'crem', pomada: 'pom'};
function procurar(t, q) {
  let ps = q.split(' ').filter(p => !VAZIAS.test(p)).map(p => t === 'medicamentos' ? FORMA[p] || p : p); if (!ps.length) return [];
  const acha = xs => OFICIAL[t].filter(l => xs.every(p => t === 'medicamentos' || p.length < 5 ? l._b.includes(` ${p} `) : l._b.includes(' ' + p.slice(0, Math.max(5, p.length - 1)))));
  const r = acha(ps); if (r.length || t !== 'medicamentos') return r;
  ps = ps.filter(p => acha([p]).length && !/^\d+$/.test(p) && p.length > 3); return ps.length ? acha(ps) : [];
}

/* análise do hospital: compara com a referência e com o próprio histórico */
const ESPERA_MAX = {Vermelho: 0, Laranja: 10, Amarelo: 60, Verde: 120, Azul: 240}, indic = id => IND.find(i => i.id === id), saida = n => SABER.solucoes.find(s => s.problema === n);
function analisar(f, un) {
  const a = [], onde = un ? ` em ${un.n}` : '', us = un ? [un] : unidades(), ams = [...new Set(dias.map(d => Math.floor(d / 100)))].filter(m => m >= f.ini && m <= f.fim);
  const poe = (peso, t, dado, ref, sol) => a.push({peso, t, dado, ref, sol, fazer: saida(sol).o_que_fazer, equipe: saida(sol).equipe});
  for (const u of us) {
    const v = indic('ocupacao').f({...f, unidade: u.id}).v; if (v == null) continue;
    if (v > .85) poe(v > .95 ? 95 : 80 + (v - .85) * 100, `Ocupação alta em ${u.n}`, `Ocupação de ${pct(v)}.`, 'Referência da ANS: 75% a 85%', 'Superlotação do hospital');
    else if (v < .75) poe(40 + (.75 - v) * 60, `Leitos ociosos em ${u.n}`, `Ocupação de ${pct(v)}.`, 'Referência da ANS: 75% a 85%', 'Baixa ocupação');
  }
  if (!un) {
    const ps = linhasDe('ps', f), fora = Object.entries(ESPERA_MAX).filter(([c]) => c !== 'Vermelho').map(([c, m]) => { const l = ps.filter(x => x[5] === c); return {c, m, n: l.length, p: razao(l.filter(x => x[6] > m).length, l.length)}; }).filter(x => x.n >= 10 && x.p > .1).sort((x, y) => x.m - y.m);
    if (fora.length) poe(fora[0].m <= 60 ? 90 : 60, 'Espera acima do tempo no pronto-socorro', fora.map(x => `${x.c}: ${pct(x.p)} esperaram mais de ${x.m} min`).join('. ') + '.', 'Tempos do Protocolo de Manchester', 'Espera longa no pronto-socorro');
    const nomes = new Map(D.dim_item.map(i => [i[0], i])), falta = new Map(); for (const l of linhasDe('estoque', f)) falta.set(l[1], (falta.get(l[1]) || 0) + l[7]);
    const top = [...falta].filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]), med = top.filter(x => nomes.get(x[0])[2] !== 'Material');
    if (top.length) poe(med.length ? 88 : 65, 'Itens em falta no estoque', `${nf(soma(top, x => x[1]))} dias em falta em ${top.length} itens. Os maiores: ${top.slice(0, 3).map(x => `${nomes.get(x[0])[1]} (${nf(x[1])})`).join(', ')}.`, 'Item crítico não deve faltar', 'Falta de materiais e medicamentos');
    const pe = indic('perdas').f(f).v, co = indic('consumo').f(f).v; if (razao(pe, co) > .01) poe(35, 'Perda por vencimento', `${R$(pe)}, igual a ${pct(pe / co)} do consumo.`, 'O mais perto possível de zero', 'Vencimento e desperdício');
  }
  const ca = indic('canceladas').f(f); if (ca.v > .05 && !ca.oculto) poe(50 + ca.v * 100, `Cirurgias canceladas${onde}`, `${pct(ca.v)} das agendadas, ${nf(ca.n)} de ${nf(ca.d)}.`, 'Sem meta nacional. Os motivos não estão nestes dados', 'Cirurgias canceladas');
  /* tendência: últimos 3 meses contra os anteriores, só com mudança de 10% ou mais e casos suficientes */
  if (ams.length >= 6) for (const [id, sol] of [['mortalidade', 'Mortalidade em alta'], ['permanencia', 'Permanência alta'], ['custo_pd', 'Custo alto por paciente-dia'], ['reinternacao', 'Reinternação alta']]) for (const u of us) {
    const g = {...f, unidade: u.id}, x = indic(id).f({...g, ini: ams.at(-3)}), y = indic(id).f({...g, fim: ams.at(-4)}); if (!y.v || !x.v || x.oculto || y.oculto || (x.n != null && x.n < 10)) continue;
    const m = x.v / y.v - 1; if (m >= .1) poe((id === 'mortalidade' ? 70 : 45) + Math.min(m, .5) * 40, `${indic(id).n} subindo em ${u.n}`, `De ${indic(id).fmt(y.v)} para ${indic(id).fmt(x.v)} nos últimos 3 meses, alta de ${pct(m)}.`, 'Comparação com os meses anteriores da própria unidade', sol);
  }
  return a.sort((x, y) => y.peso - x.peso);
}
function respAnalise(q) {
  const p = periodo_(q); if (p && p.erro) return {texto: p.erro};
  const us = achar(q, 'dim_unidade', 1), un = us.length === 1 ? us[0] : null, f = p ? {ini: p.ini, fim: p.fim} : {ini: Math.floor(dias[0] / 100), fim: Math.floor(dias.at(-1) / 100)}, a = analisar(f, un), top = a.slice(0, 6), vistos = new Set();
  const nota = `Regras: ocupação fora da faixa, espera acima do limite, falta, perda, cancelamento acima de 5% e alta de 10% ou mais nos últimos 3 meses. Mostra associação, não prova a causa. Fonte: ${fonteAtual}.`;
  if (!a.length) return {texto: `Não encontrei ponto fora das regras${un ? ' em ' + un.n : ''} ${eBom(f)}.`, nota};
  return {texto: `${a.length === 1 ? 'Encontrei 1 ponto' : `Encontrei ${a.length} pontos`} de atenção${un ? ' em ' + un.n : ''} ${eBom(f)}. Comece por: ${top[0].t[0].toLowerCase() + top[0].t.slice(1)}.`, det: a.length > 6 ? 'Mostrando os 6 mais importantes.' : '',
    partes: top.map((x, i) => { const novo = !vistos.has(x.fazer); vistos.add(x.fazer); return [`${i + 1}. ${x.t}`, `${x.dado} ${x.ref}.`, novo ? `O que fazer: ${x.fazer}` : 'O que fazer: as mesmas ações do ponto acima.', novo ? `Quem: ${x.equipe}.` : '']; }), nota};
}

/* fichas */
function fichaDoenca(x, q) {
  const cs = cidsDe(x), todo = {ini: Math.floor(dias[0] / 100), fim: Math.floor(dias.at(-1) / 100)};
  const campos = [['sinais', /sintoma|sinais|sente|reconhec/, 'Sinais e sintomas'], ['exames', /exame|diagnostic|investig|detect/, 'Exames'], ['tratamento', /trat(a|o|e)|conduta|cura|o que fazer|manejo|solucao/, 'Tratamento'], ['medicamentos', /medicament|medicac|remedio|farmaco|preco|custa|custo/, 'Medicamentos citados, para tratar ou prevenir'],
    ['equipe', /equipe|quem (cuida|atende|trata)|profission|multi/, 'Equipe'], ['gestao', /indicador|gestao|medir|reduzir|melhorar|evitar|prevenir|protocolo/, 'Para a gestão']];
  const pedidos = campos.filter(c => c[1].test(q)), usa = pedidos.length ? pedidos : campos, meds = lista(x.medicamentos), partes = [['O que é', x.resumo]], extras = [];
  for (const [c, , n] of usa) if (c === 'medicamentos') { if (meds.length) { partes.push([n, meds.map(m => m.toLowerCase()).join(', ') + '. Dose e escolha dependem do paciente.']); extras.push(['Teto de preço dos medicamentos', CAB_PRECO, meds.map(faixa)]); } } else partes.push([n, x[c]]);
  const cods = lista(x.sigtap); if (cods.length && (!pedidos.length || /preco|custa|custo|sus/.test(q))) extras.push(['Quanto o SUS paga', ...tabSus(cods)]);
  if (!pedidos.length) partes.push(['CID-10', lista(x.cid).map(c => `${c} ${SABER.cids[c] || ''}`.trim()).join('; ')]);
  if (cs.length && !pedidos.length) { const f = {...todo, doenca: cs.map(c => c[0])}, n = indic('internacoes').f(f), mo = indic('mortalidade').f(f); if (n.v >= 3) partes.push(['Nestes dados fictícios', `${nf(n.v)} internações ${eBom(todo)}. Mortalidade: ${mo.v == null ? 'sem saídas' : mo.oculto ? 'suprimida' : pct(mo.v)}.`]); }
  return {texto: x.nome, partes, extras, nota: `Conferir em: ${x.conferir}. ${extras.some(e => e[1] === CAB_PRECO) ? notaCmed() + ' ' : ''}${CLINICO}`, fontes: (SABER.docs[x.nome] || []).map(doc => ({doc})), sugestoes: [...(pedidos.length ? [`Tudo sobre ${x.nome.toLowerCase()}`] : []), `O que a diretriz diz sobre ${x.nome.toLowerCase()}?`, `Artigos sobre ${x.nome.toLowerCase()}`]};
}
function fichaExame(x) {
  const cods = lista(x.busca_sigtap);
  return {texto: x.nome, partes: [['Para que serve', x.para_que_serve], ['Referência no adulto', x.referencia_adulto], ['Como ler', x.como_ler]], extras: cods.length ? [['Quanto o SUS paga', ...tabSus(cods)]] : [], nota: `A referência varia com o laboratório e o método. ${cods.length ? notaSus() + ' ' : ''}${CLINICO}`};
}
function agora(q, id) {
  const i = indic(id), us = achar(q, 'dim_unidade', 1), f = {ini: Math.floor(dias[0] / 100), fim: Math.floor(dias.at(-1) / 100), ...(us.length === 1 && i.dims.includes('unidade') ? {unidade: us[0].id} : {})}, r = i.f(f);
  return ['Valor nestes dados', `${i.n}${f.unidade ? ` (${us[0].n})` : ''} ${eBom(f)}: ${r.oculto ? 'suprimido' : r.v == null ? 'sem dados' : i.fmt(r.v)}.`];
}
function fichaIndicador(x, q, ind) {
  return {texto: x.nome, partes: [['Fórmula', x.formula + '.'], ['Referência', x.referencia + (x.fonte_referencia ? `. ${x.fonte_referencia}` : '') + '.'], ['Como ler', x.como_ler], ['O que fazer', x.o_que_fazer], ...(ind ? [agora(q, ind.id)] : [])], nota: 'Conhecimento geral de gestão. Valide a ficha e a meta com o hospital.'};
}
function fichaSolucao(x, q, ind) {
  tema = {id: 'solucao', x};
  return {texto: x.problema, partes: ind && ind.id !== 'saidas' ? [agora(q, ind.id)] : [], tabs: [['Causas comuns e o que analisar', ...tabCausa(x)], ['O que fazer', ...tabFazer(x)], ['Como medir', ...tabMedir(x)]], nota: 'Conhecimento geral de gestão. Adapte ao hospital.', fim: 'Pode continuar: "quais as causas?", "quem participa?", "como medir?".', sugestoes: ['Analise o hospital e diga o que fazer']};
}
const fichaEquipe = x => ({texto: x.funcao, partes: [['O que faz', x.o_que_faz], ['Quando acionar', x.quando_acionar], ['Indicadores', x.indicadores + '.'], ['Dimensionamento', x.dimensionamento]], nota: 'Confira a norma vigente antes de usar o dimensionamento.'});

const QUER = /\b(o que e|o que sao|o que significa|o que faz\w*|para que serve|como (tratar|funciona|ler|interpretar|reduzir|diminuir|melhorar|evitar|prevenir|resolver|baixar)|trat\w+|sintomas?|sinais|exames?|equipe|causas?|protocolo|referencia|meta|metas|ideal|normal|interpret\w+|reduz\w+|diminu\w+|melhor(ar|ia)|evitar|prevenir|conduta|expli\w+|fale sobre|tudo sobre|solucao|solucoes|resolver|hospital (lotado|cheio)|quem (cuida|atende))\b/;
const ANALISE = /\b((?!analista)anali\w+|o que (devo |devemos |posso )?fazer|plano de acao|sugest\w+|sugira|sugere|recomend\w+|prioridades?|pontos? de atencao|onde (atuar|melhorar)|problemas|melhorar (o |a |os |as )?(desempenho|indicadores|resultados?|hospital|gestao)|desempenho)\b/;
/* devolve null quando a pergunta é sobre os números do hospital */
function saber(pergunta) {
  const q0 = limpo(pergunta), q = apelidar(ajustar(q0)), ind = IND.find(i => i.re.test(q)), quer = QUER.test(q);
  if (/\b(doses?|posologia|quantos (mg|ml|comprimidos)|quantas gotas)\b/.test(q)) return {texto: 'Não informo dose. Consulte a bula, o protocolo do hospital ou a farmácia clínica.', sugestoes: remedioDe(q).slice(0, 1).flatMap(k => [`O que o protocolo diz sobre ${k.toLowerCase()}`, `Preço de ${k.toLowerCase()}`])};
  const LISTAS = [['doencas', /\bdoencas\b/, 'doenças e situações clínicas', 'area'], ['imagens', /\b(imagem|imagens)\b/, 'roteiros de leitura de imagem', 'serve_para'], ['exames', /\bexames\b/, 'exames e escalas', 'tipo'], ['indicadores', /\bindicadores\b/, 'indicadores', 'area'], ['solucoes', /\b(problemas|solucoes)\b/, 'problemas com solução', 'causas'], ['cargos', /\bcargos\b/, 'cargos', 'missao'], ['especialidades', /\bespecialidades\b/, 'especialidades médicas', 'cuida'], ['cirurgias', /\bcirurgias\b/, 'cirurgias e procedimentos', 'especialidade'], ['equipe', /\b(profissionais|equipe)\b/, 'funções da equipe', 'o_que_faz']];
  if (/\b(o que voce sabe|base de conhecimento)\b/.test(q) || (/\b(quais|lista|liste|todas|todos)\b/.test(q) && /\bvoce (conhece|sabe|tem)\b/.test(q)) || (!ind && /\b(liste|lista de|todas as|todos os)\b/.test(q) && LISTAS.some(l => l[1].test(q)))) {
    const l = /o que voce sabe/.test(q) ? null : LISTAS.find(x => x[1].test(q)), F = SABER.fontes, n = k => nf(F[k].registros);
    if (l) return {texto: `Conheço ${SABER[l[0]].length} ${l[2]}.`, tab: [['Nome', {area: 'Área', tipo: 'Tipo', causas: 'Causas comuns', missao: 'Missão', cuida: 'Cuida de', especialidade: 'Especialidade', serve_para: 'Serve para', o_que_faz: 'O que faz'}[l[3]]], SABER[l[0]].map(x => [titulo(l[0], x), x[l[3]]])]};
    return {texto: `A base tem ${LISTAS.map(x => `${SABER[x[0]].length} ${x[2]}`).join(', ').replace(/, ([^,]*)$/, ' e $1')}.`,
      det: `Consulto uma biblioteca de ${nf(SABER.biblioteca)} documentos em texto completo: diretrizes, protocolos, manuais, normas, livros e artigos. ` + 'Também calculo escala, fila e leitos, comparo valores de exame com a faixa do adulto e analiso o hospital pela visão de cada cargo.',
      tab: [['Tabela oficial', 'Registros', 'Versão'], [['CID-10', n('cid10'), F.cid10.versao], ['Procedimentos do SUS (SIGTAP)', n('sigtap'), F.sigtap.versao], ['Procedimentos de convênio (TUSS), só nomes', n('tuss'), F.tuss.versao], ['Preços de medicamentos (CMED)', n('medicamentos'), dataBr(F.medicamentos.versao)]]], sugestoes: ['O que o protocolo diz sobre sepse?', 'Quais problemas você conhece?', 'Quais cargos você conhece?', 'Quais especialidades você conhece?', 'Quais cirurgias você conhece?']};
  }
  /* entre listas também vence a expressão mais longa: "cirurgia de catarata" vence "catarata" */
  const tudo = Object.fromEntries(TIPOS.filter(t => t !== 'faixas').map(t => [t, casar(q, t)])), ks = Object.values(tudo).flat().map(c => c.k), fora = c => ks.some(k => k !== c.k && tem(k, c.k));
  const [doe, sol, exa, inb, eqp, car, esp, cir] = ['doencas', 'solucoes', 'exames', 'indicadores', 'equipe', 'cargos', 'especialidades', 'cirurgias'].map(t => tudo[t].filter(c => !fora(c))), rem = remedioDe(q);
  const preco = /\b(precos?|quanto custa\w*|custa|cmed|pmc|genericos?|barat\w+)\b/.test(q), sus = /\b(sigtap|tabela sus|tabela do sus|sus paga)\b/.test(q) || (preco && /\bsus\b/.test(q));
  const dec = decidir(pergunta, q, ind, preco, sus); if (dec) return dec;
  /* códigos e tabelas oficiais */
  const cod = pergunta.toUpperCase().match(/\b[A-Z]\d{2}(\.?\d)?\b/), falaCid = /\bcid( ?10)?\b/.test(q);
  if (cod && (falaCid || q.split(' ').length <= 3) && !/B12|T4|D3/.test(cod[0])) {
    if (!OFICIAL.cid10) return {baixar: 'cid10'};
    const c = cod[0].replace(/^(...)\.?(\d)$/, '$1.$2'), ls = OFICIAL.cid10.filter(l => l.codigo.startsWith(c)), d = SABER.doencas.find(x => lista(x.cid).some(k => c.startsWith(k)));
    return ls.length ? {texto: `${ls[0].codigo}: ${ls[0].descricao}.`, det: `Capítulo: ${ls[0].capitulo}.`, tab: ls.length > 1 ? [['Código', 'Descrição'], ls.slice(1).map(l => [l.codigo, l.descricao])] : null, nota: 'Fonte: DATASUS, CID-10 revisão 2008.', sugestoes: d ? [`Tudo sobre ${d.nome.toLowerCase()}`] : null} : {texto: `Não encontrei o código ${c} na CID-10 revisão 2008.`, det: 'Códigos criados depois, como os da covid-19, não estão nessa revisão.'};
  }
  if (falaCid && !ind && /\bcid( ?10)?( \w+)? \w+/.test(q)) {
    if (doe.length) return {texto: `CID-10 de ${doe[0].x.nome.toLowerCase()}`, tab: [['Código', 'Descrição'], lista(doe[0].x.cid).map(c => [c, SABER.cids[c] || ''])], nota: 'Fonte: DATASUS, CID-10 revisão 2008.'};
    if (!OFICIAL.cid10) return {baixar: 'cid10'};
    const ls = procurar('cid10', q); return ls.length ? {texto: ls.length === 1 ? 'Encontrei 1 código na CID-10.' : `Encontrei ${nf(ls.length)} códigos na CID-10.`, tab: [['Código', 'Descrição'], ls.slice(0, 25).map(l => [l.codigo, l.descricao])], det: ls.length > 25 ? 'Mostrando 25. Use mais palavras para afinar.' : '', nota: 'Fonte: DATASUS, CID-10 revisão 2008.'} : {texto: 'Não encontrei esse nome na CID-10.'};
  }
  if (/\btuss\b/.test(q)) {
    if (!OFICIAL.tuss) return {baixar: 'tuss'};
    const ls = procurar('tuss', q); return ls.length ? {texto: `Encontrei ${nf(ls.length)} ${ls.length === 1 ? 'procedimento' : 'procedimentos'} na TUSS.`, tab: [['Código', 'Procedimento'], ls.slice(0, 25).map(l => [l.codigo, l.nome])], det: ls.length > 25 ? 'Mostrando 25. Use mais palavras para afinar.' : '', nota: `Fonte: ANS, TUSS ${SABER.fontes.tuss.versao}. A TUSS não traz preço: o valor é do contrato com cada operadora.`} : {texto: 'Não encontrei esse nome na TUSS.'};
  }
  if (cir.length && (sus || preco) && !/\b(sigtap|tabela (do )?sus)\b/.test(q)) return {texto: `Quanto o SUS paga: ${cir[0].x.nome.toLowerCase()}`, tab: tabSus(lista(cir[0].x.sigtap)), nota: `${notaSus()} O preço particular ou de convênio depende do contrato e do material.`, sugestoes: [`Tudo sobre ${cir[0].x.nome.toLowerCase()}`]};
  if (sus) {
    const nomeado = /\b(sigtap|tabela (do )?sus)\b/.test(q); if (nomeado && !OFICIAL.sigtap) return {baixar: 'sigtap'};
    if (doe.length && lista(doe[0].x.sigtap).length && !(nomeado && procurar('sigtap', q).length)) return {texto: `Quanto o SUS paga: ${doe[0].x.nome.toLowerCase()}`, tab: tabSus(lista(doe[0].x.sigtap)), nota: notaSus()};
    if (!OFICIAL.sigtap) return {baixar: 'sigtap'};
    const ls = procurar('sigtap', q); return ls.length ? {texto: `Encontrei ${nf(ls.length)} ${ls.length === 1 ? 'procedimento' : 'procedimentos'} na tabela do SUS.`, tab: [['Código', 'Procedimento', 'Ambulatorial', 'Internação'], ls.slice(0, 25).map(l => [l.codigo, l.nome, r2(+l.valor_ambulatorial), r2(+l.valor_internacao)])], det: ls.length > 25 ? 'Mostrando 25. Use mais palavras para afinar.' : '', nota: notaSus()} : {texto: 'Não encontrei esse procedimento na tabela do SUS.'};
  }
  if (preco && !doe.length && exa.length && !/\d ?(%|mg|ml|g)(?!\w)/.test(q)) return fichaExame(exa[0].x);
  const custoRem = rem.length && ind && ['custo', 'custo_pd'].includes(ind.id);
  if ((preco && !doe.length && !(ind && !rem.length && ind.id !== 'custo')) || custoRem) {
    if (!OFICIAL.medicamentos) return rem.length && !location.protocol.startsWith('http') ? {texto: `Teto de preço de ${rem.join(', ').toLowerCase()}`, tab: [CAB_PRECO, rem.map(faixa)], nota: notaCmed()} : {baixar: 'medicamentos'};
    let ls = procurar('medicamentos', q).filter(l => l.preco_fabrica); if (!ls.length) return {texto: 'Não encontrei esse medicamento na lista de preços da CMED.', det: 'Tente o nome da substância, por exemplo "preço da ceftriaxona 1 g".'};
    const puro = rem.length ? ls.filter(l => !l.substancia.includes(';')) : []; if (puro.length) ls = puro;
    const vend = ls.filter(l => l.vendido_2025 === 'S'); if (vend.length) ls = vend; ls.sort((a, b) => a.preco_fabrica - b.preco_fabrica);
    const casa = D.dim_item.filter(i => tem(apelidar(limpo(i[1])), limpo(rem[0] || '?')));
    return {texto: `${nf(ls.length)} ${ls.length === 1 ? 'apresentação' : 'apresentações'} na lista da CMED. Teto de fábrica de ${r2(+ls[0].preco_fabrica)} a ${r2(+ls.at(-1).preco_fabrica)} por embalagem.`, det: (casa.length ? `Custo cadastrado nestes dados fictícios: ${casa.map(i => `${i[1]}, ${r2(i[3])} por unidade`).join('; ')}. ` : '') + (ls.length > 15 ? 'Mostrando as 15 de menor teto.' : ''),
      tab: [['Teto de fábrica', 'Apresentação', 'Produto', 'Laboratório', 'Tipo', 'Teto ao consumidor'], ls.slice(0, 15).map(l => [r2(+l.preco_fabrica), l.apresentacao, l.produto, l.laboratorio, l.tipo, l.preco_consumidor ? r2(+l.preco_consumidor) : l.uso_hospitalar === 'S' ? 'uso hospitalar' : 'não informado'])], nota: notaCmed()};
  }
  /* análise e ação */
  if (ANALISE.test(q)) {
    if (sol.length) return fichaSolucao(sol[0].x, q, ind);
    if (doe.length) return fichaDoenca(doe[0].x, q);
    if (inb.length) return fichaIndicador(inb[0].x, q, ind);
    if (cir.length) return fichaCirurgia(cir[0].x);
    if (ind && ind.id === 'custo') return fichaSolucao(saida('Custo alto por paciente-dia'), q, ind);
    if (ind) { const s = SABER.indicadores.find(x => limpo(ind.n).split(' ').every(p => limpo(x.nome).includes(p))); if (s) return fichaIndicador(s, q, ind); }
    return respAnalise(q);
  }
  if (inb.length && /\b(meta|metas|taxa|indicador|referencia|formula)\b/.test(q) && quer) return fichaIndicador(inb[0].x, q, ind);
  /* se, tirando o nome da doença, ainda sobra um indicador, a pergunta é sobre os números */
  const sobra = (t, k) => { const s = (' ' + sing(q) + ' ').replace(` ${k} `, ' ').trim(); return IND.some(i => i.re.test(s)); }, conta_ = /\b(quant[oa]s?|taxa|numero|total|media)\b/.test(q);
  if (doe.length && (quer || !(conta_ || sobra('doencas', doe[0].k))) && !/\bcomo\b.*\bcalcul/.test(q)) return doe.length > 1 && /\b(diferenca|compar\w+)\b/.test(q) ? {texto: doe.slice(0, 2).map(d => d.x.nome).join(' e '), partes: doe.slice(0, 2).flatMap(d => [[d.x.nome, d.x.resumo], ['Sinais', d.x.sinais]]), nota: CLINICO} : fichaDoenca(doe[0].x, q);
  if (/\bcomo\b.*\bcalcul/.test(q) && ind) return null;
  if (sol.length && (quer || !ind)) return fichaSolucao(sol[0].x, q, ind);
  if (inb.length && (quer || !ind)) return fichaIndicador(inb[0].x, q, ind);
  if (cir.length && !conta_) return fichaCirurgia(cir[0].x);
  if (exa.length && !ind) return fichaExame(exa[0].x);
  if (tudo.imagens.length && !ind) return fichaImagem(tudo.imagens[0].x);
  if (!ind && (quer || !conta_)) { const [m, f] = [[esp, fichaEspecialidade], [car, fichaCargo], [eqp, fichaEquipe]].filter(x => x[0].length).sort((x, y) => y[0][0].k.length - x[0][0].k.length)[0] || []; if (m) return f(m[0].x); }
  if (rem.length && !ind) {
    const em = SABER.doencas.filter(d => lista(d.medicamentos).includes(rem[0]));
    return {texto: rem[0][0] + rem[0].slice(1).toLowerCase(), partes: [['Citado em', em.map(d => d.nome).join(', ') + '.']], extras: [['Teto de preço', CAB_PRECO, rem.map(faixa)]], nota: notaCmed() + ' ' + CLINICO, sugestoes: [`Preço de ${rem[0].toLowerCase()}`]};
  }
  const fx = !ind && casar(q, 'faixas')[0];
  if (fx) return {texto: fx.x.exame, partes: [['Referência no adulto', julgar({x: fx.x, v: +fx.x.min}).ref + '.'], ...(fx.x.se_baixo ? [['Se baixo', fx.x.se_baixo]] : []), ...(fx.x.se_alto ? [['Se alto', fx.x.se_alto]] : [])], nota: `Escreva o valor, por exemplo "${fx.x.exame.toLowerCase()} ${fx.x.max.replace('.', ',')}", que eu comparo. ${CLINICO}`};
  return null;
}
/* os textos também são relidos do GitHub ao abrir; arquivo com erro não derruba a cópia boa */
async function lerSaber() {
  const novo = {};
  try {
    await Promise.all(TIPOS.map(async t => {
      const r = await fetch(`conhecimento/${t}.csv`, {cache: 'no-cache'}); if (!r.ok) throw Error(`${t}.csv respondeu ${r.status}`);
      const [cab, ...ls] = lerCsv(await r.text()).linhas, quer = Object.keys(SABER[t][0]); if (quer.some(c => !cab.includes(c)) || !ls.length || ls.some(l => l.length !== cab.length)) throw Error(`${t}.csv está com colunas diferentes`);
      novo[t] = ls.map(l => Object.fromEntries(cab.map((c, i) => [c, l[i] || ''])));
    }));
    Object.assign(SABER, novo); indexar(); $('sb-estado').textContent = '';
  } catch (e) { $('sb-estado').textContent = `Não leu a base de conhecimento do GitHub: ${e.message}. Usando a cópia da página.`; }
}
