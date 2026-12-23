/* decisão: visão por cargo, leitura de valores de exame, escala, fila e leitos. Tudo por conta e regra, sem IA. */
const numDe = s => +String(s).replace('d', '.'), n1 = v => nf(v, 1), nx = v => nf(v, v % 1 ? 1 : 0);
/* guarda a vírgula dos números: "6,8" vira "6d8", porque limpo() tira a pontuação */
const comNumeros = p => limpo(p.toLowerCase().replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2').replace(/(\d)[,.](\d)/g, '$1d$2'));
const NUM = '(\\d+(?:d\\d+)?)', LIGA = '(?: (?:de|do|da|em|esta|deu|igual|a|foi|com|total|serico|paciente|resultado|x|por))*';
const acheNum = (q, nome, depois = '') => { const m = q.match(new RegExp(`\\b(?:${nome})${LIGA} ${NUM}${depois}`)); return m ? numDe(m[1]) : null; };

/* valores de exame */
const faixaDe = n => SABER.faixas.find(x => x.exame === n);
function lerValores(q) {
  const achou = []; let resto = q;
  for (const c of SABER.faixas.flatMap(x => [x.exame, ...lista(x.sinonimos)].map(k => ({k: limpo(k), x}))).sort((a, b) => b.k.length - a.k.length)) {
    if (achou.some(a => a.x === c.x)) continue;
    const m = resto.match(new RegExp(`\\b${c.k}${LIGA} ${NUM}( mil)?\\b${c.x.unidade === '%' ? '' : '(?! ?%)'}`)); if (!m) continue;
    achou.push({x: c.x, v: numDe(m[1]) * (m[2] ? 1000 : 1)}); resto = resto.replace(m[0], ' ');
  }
  return achou;
}
function julgar({x, v}, sexo) {
  const n = k => x[k] === '' ? null : +x[k], misto = !sexo && x.min_mulher !== '', min = sexo === 'mulher' && n('min_mulher') != null ? n('min_mulher') : misto ? Math.min(n('min'), n('min_mulher')) : n('min'), max = sexo === 'mulher' && n('max_mulher') != null ? n('max_mulher') : misto ? Math.max(n('max'), n('max_mulher')) : n('max');
  const estranho = (x.unidade === '%' && v > 100) || (/^(Potássio|Sódio|Cálcio|Magnésio|Hemoglobina|Albumina)/.test(x.exame) && v > max * 2.5) || (x.exame === 'Temperatura' && (v > 45 || v < 20)) || (/^(Plaquetas|Leucócitos)/.test(x.exame) && v < 100);
  const cb = n('critico_min') != null && v <= n('critico_min'), ca = n('critico_max') != null && v >= n('critico_max');
  const s = estranho ? 'confira número e unidade' : cb ? 'crítico, muito baixo' : ca ? 'crítico, muito alto' : v < min ? 'baixo' : v > max ? 'alto' : 'dentro da faixa';
  return {s, critico: !estranho && (cb || ca), baixo: !estranho && v < min, alto: !estranho && v > max, estranho, ref: `${nf(min, min % 1 ? 1 : 0)} a ${nf(max, max % 1 ? 1 : 0)} ${x.unidade}`.trim()};
}
function gaso(ph, pco2, h) {
  const t = [];
  if (Math.abs(6.1 + Math.log10(h / (.03 * pco2)) - ph) > .08) return ['Os três valores não fecham entre si. Confira o resultado ou a amostra antes de interpretar.'];
  const comp = (nome, esp, tol, baixo, alto) => pco2 < esp - tol ? `${nome} ${baixo}` : pco2 > esp + tol ? `${nome} ${alto}` : `${nome} A resposta do pulmão é a esperada (pCO2 perto de ${nf(esp)}).`;
  const resp = (nome, ag, cr) => `${nome} Bicarbonato esperado: cerca de ${nf(ag)} se for recente e ${nf(cr)} se for crônico. Fora disso, há distúrbio metabólico junto.`;
  if (ph < 7.35 && h < 22 && pco2 > 45) t.push('Acidose mista: respiratória e metabólica.');
  else if (ph < 7.35 && h < 22) t.push(comp('Acidose metabólica.', 1.5 * h + 8, 2, 'O pulmão compensa mais que o esperado: pensar em alcalose respiratória junto.', 'O pulmão não está compensando: pensar em acidose respiratória junto.'), 'Calcular o ânion gap (sódio menos cloro menos bicarbonato). Causas comuns: lactato, cetoacidose, rim, diarreia.');
  else if (ph < 7.35) t.push(resp('Acidose respiratória: o ar não está saindo bem.', 24 + (pco2 - 40) / 10, 24 + 4 * (pco2 - 40) / 10), 'Causas comuns: DPOC, sedação, fadiga, doença neuromuscular.');
  else if (ph > 7.45 && h > 26 && pco2 < 35) t.push('Alcalose mista: respiratória e metabólica.');
  else if (ph > 7.45 && h > 26) t.push(comp('Alcalose metabólica.', .7 * (h - 24) + 40, 5, 'pCO2 abaixo do esperado: pensar em alcalose respiratória junto.', 'pCO2 acima do esperado: pensar em acidose respiratória junto.'), 'Causas comuns: vômito, sonda gástrica, diurético.');
  else if (ph > 7.45) t.push(resp('Alcalose respiratória: respiração acelerada.', 24 - 2 * (40 - pco2) / 10, 24 - 4 * (40 - pco2) / 10), 'Causas comuns: dor, ansiedade, embolia, sepse, falta de oxigênio.');
  else t.push((pco2 < 35 || pco2 > 45) && (h < 22 || h > 26) ? 'pH normal com pCO2 e bicarbonato alterados: distúrbio compensado ou misto.' : 'Sem distúrbio ácido-base evidente.');
  return t;
}
function respValores(p) {
  const q = comNumeros(p), fem = /\b(mulher|feminin\w|gestante|gravida|paciente mulher)\b/.test(q), sexo = fem ? 'mulher' : /\b(homem|masculin\w)\b/.test(q) ? 'homem' : null;
  const idade = (q.match(/\b(\d+) anos?\b/) || [])[1], vs = lerValores(q), partes = [], linhas = [], alertas = [], poe = (n, v, r, s) => linhas.push([n, v, r, s]);
  const pa = q.match(/\b(?:pressao(?: arterial)?|pa)(?: (?:de|esta|em))* (\d{1,3})(?: (?:por|x))? (\d{1,3})\b/), ph = acheNum(q, 'ph'), pco2 = acheNum(q, 'pa?co2'), bic = acheNum(q, 'bicarbonato|hco3|bic'), po2 = acheNum(q, 'pa?o2');
  const peso = (q.match(/\b(\d+(?:d\d+)?) ?(?:kg|quilos)\b/) || [])[1], alt = q.match(/\b(1d\d+|2d\d+|1\d\d|2[0-2]\d) ?(m|cm|metros?)\b/);
  if (!vs.length && !pa && ph == null && !(peso && alt)) return null;
  if (/\b(crianca|bebe|recem nascido|lactente|meses)\b/.test(q) || (idade && +idade < 18)) return {texto: 'Não interpreto exame de criança.', det: 'As faixas desta base são de adulto. Em criança elas mudam com a idade. Use a referência do laboratório e a pediatria.'};
  const J = vs.map(o => ({...o, ...julgar(o, sexo)})).sort((a, b) => b.critico - a.critico), de = n => J.find(j => j.x.exame === n), val = n => de(n) && !de(n).estranho ? de(n).v : null;
  for (const j of J) {
    poe(j.x.exame, `${nf(j.v, j.v % 1 ? (j.v * 10 % 1 ? 2 : 1) : 0)} ${j.x.unidade}`.trim(), j.ref, j.s);
    if (j.estranho) partes.push([`${j.x.exame}: confira`, 'O número não combina com a unidade. Veja se faltou vírgula.']);
    if (j.critico) alertas.push(j.x.exame.toLowerCase());
    if (j.baixo && j.x.se_baixo) partes.push([`${j.x.exame}: ${j.s}`, j.x.se_baixo]); else if (j.alto && j.x.se_alto) partes.push([`${j.x.exame}: ${j.s}`, j.x.se_alto]);
  }
  let pam = null;
  if (pa) {
    let [s, d] = [+pa[1], +pa[2]]; if (s < 30) { s *= 10; d *= 10; } pam = (s + 2 * d) / 3;
    const st = s < 90 || pam < 65 ? 'baixa, risco de choque' : s >= 180 || d >= 110 ? 'muito alta' : s >= 140 || d >= 90 ? 'alta' : 'sem alteração importante';
    poe('Pressão arterial', `${s}/${d} mmHg`, 'abaixo de 140/90', st); poe('Pressão média', `${nf(pam)} mmHg`, '65 ou mais no choque', pam < 65 ? 'baixa' : 'aceitável');
    if (s < 90 || pam < 65) alertas.push('pressão'); if (s >= 180 || d >= 110) partes.push(['Pressão muito alta', 'Repetir a medida e procurar sinal de lesão em órgão: dor no peito, falta de ar, alteração neurológica ou visual. Com esses sinais é emergência.']);
  }
  if (ph != null) {
    poe('pH', nf(ph, 2), '7,35 a 7,45', ph < 7.2 || ph > 7.6 ? 'crítico' : ph < 7.35 ? 'ácido' : ph > 7.45 ? 'alcalino' : 'dentro da faixa'); if (ph < 7.2 || ph > 7.6) alertas.push('pH');
    if (pco2 != null) poe('pCO2', `${nf(pco2)} mmHg`, '35 a 45', pco2 < 35 ? 'baixo' : pco2 > 45 ? 'alto' : 'dentro da faixa');
    if (bic != null) poe('Bicarbonato', `${n1(bic)} mEq/l`, '22 a 26', bic < 22 ? 'baixo' : bic > 26 ? 'alto' : 'dentro da faixa');
    if (po2 != null) { poe('pO2', `${nf(po2)} mmHg`, '80 a 100', po2 < 60 ? 'muito baixo' : po2 < 80 ? 'baixo' : 'dentro da faixa'); if (po2 < 60) alertas.push('oxigênio'); }
    partes.push(['Gasometria', ...(pco2 != null && bic != null ? gaso(ph, pco2, bic) : ['Informe também pCO2 e bicarbonato para eu apontar o distúrbio.'])]);
  }
  if (val('Creatinina') != null) {
    if (sexo && idade) {
      const c = val('Creatinina'), f = sexo === 'mulher', k = f ? .7 : .9, t = 142 * Math.min(c / k, 1) ** (f ? -.241 : -.302) * Math.max(c / k, 1) ** -1.2 * .9938 ** +idade * (f ? 1.012 : 1), g = t >= 90 ? 'G1' : t >= 60 ? 'G2' : t >= 45 ? 'G3a' : t >= 30 ? 'G3b' : t >= 15 ? 'G4' : 'G5';
      poe('Filtração do rim estimada', `${nf(t)} ml/min/1,73 m²`, '90 ou mais', g === 'G1' ? 'dentro da faixa (G1)' : `faixa ${g}`); partes.push(['Filtração do rim', 'Fórmula CKD-EPI 2021. Só vale com creatinina estável. Doença renal crônica pede alteração por mais de 3 meses.']);
    } else partes.push(['Filtração do rim', 'Diga também idade e sexo, por exemplo "creatinina 2,1 homem 60 anos", que eu calculo.']);
  }
  if (peso && alt) { const a = numDe(alt[1]) > 3 ? numDe(alt[1]) / 100 : numDe(alt[1]), i = numDe(peso) / a ** 2; poe('IMC', n1(i), '18,5 a 24,9', i < 18.5 ? 'baixo peso' : i < 25 ? 'dentro da faixa' : i < 30 ? 'sobrepeso' : 'obesidade'); }
  const juntos = [];
  if (val('Potássio') >= 5.5 && val('Creatinina') > 1.3) juntos.push('Potássio alto com rim reduzido: fazer eletrocardiograma e avaliar com urgência.');
  if (val('Lactato') > 2 && (val('Temperatura') > 37.8 || val('Leucócitos') > 12000 || val('Frequência respiratória') >= 22 || (pam != null && pam < 65))) juntos.push('Lactato alto com sinal de infecção ou pressão baixa: avaliar sepse agora.');
  if (val('Plaquetas') != null && val('Plaquetas') < 100000 && val('INR') > 1.5) juntos.push('Plaqueta baixa com INR alto: risco de sangramento, pensar em fígado ou coagulação consumida.');
  if (val('Potássio') != null && val('Potássio') < 3.5 && val('Magnésio') != null && val('Magnésio') < 1.6) juntos.push('Potássio e magnésio baixos: sem corrigir o magnésio, o potássio não sobe bem.');
  if (juntos.length) partes.unshift(['Olhando em conjunto', ...juntos]);
  const alter = linhas.filter(l => !/dentro da faixa|aceitável|sem alteração/.test(l[3])).length, fontes = [...new Set(J.filter(j => j.critico).map(j => j.x.fonte_critico))].join(', ');
  return {texto: alertas.length ? `Valor crítico em ${alertas.join(', ')}. Avise o médico agora.` : alter ? `${alter === 1 ? '1 resultado pede' : `${alter} resultados pedem`} atenção.` : 'Todos os valores informados estão na faixa do adulto.', tab: [['Exame', 'Valor', 'Referência no adulto', 'Situação'], linhas], partes,
    nota: `${fem && /gestante|gravida/.test(q) ? 'Na gestação várias faixas mudam. ' : ''}${fontes ? `Limite crítico usado como exemplo: ${fontes}. Cada laboratório define o seu. ` : ''}Isto compara números com faixas. O diagnóstico depende do paciente e do médico. ${CLINICO}`};
}

/* imagens: roteiro de leitura. Esta página não recebe nem analisa arquivo de imagem */
const AVISO_IMAGEM = 'Este chat não abre nem analisa a imagem. Este é o roteiro para quem lê o exame. Análise automática de exame para diagnóstico pede software regularizado na Anvisa e laudo de médico.';
const fichaImagem = x => ({texto: x.nome, det: AVISO_IMAGEM, partes: [['Serve para', x.serve_para], ['Antes de ler', x.antes_de_ler], ['Passo a passo', x.passo_a_passo], ['Achados comuns', x.achados_comuns], ['Avisar na hora', x.achados_criticos], ['Armadilhas', x.armadilhas]], extras: lista(x.sigtap).length ? [['Quanto o SUS paga', ...tabSus(lista(x.sigtap))]] : [], nota: CLINICO});
const fichaCirurgia = x => ({texto: x.nome, partes: [['Especialidade', x.especialidade + '.'], ['Quando se indica', x.indicacao], ['Preparo', x.preparo], ['Riscos', x.riscos], ['Recuperação', x.recuperacao], ['Para a gestão', x.para_gestao + '.']], extras: lista(x.sigtap).length ? [['Quanto o SUS paga', ...tabSus(lista(x.sigtap))]] : [], nota: `${notaSus()} ${CLINICO}`});
const fichaEspecialidade = x => ({texto: x.nome, partes: [['Cuida de', x.cuida], ['Doenças comuns', x.doencas_comuns], ['Exames', x.exames], ['Procedimentos', x.procedimentos], ['Quando chamar', x.quando_chamar], ['Para a gestão', x.para_gestao + '.']], nota: `Uma das 55 especialidades reconhecidas pelo CFM. ${CLINICO}`});

/* cargos */
const fichaCargo = x => ({texto: x.cargo, partes: [['Missão', x.missao], ['Formação', x.formacao], ['O que a vivência ensina', x.vivencia], ['Rotina', x.rotina], ['Perguntas que faz', x.perguntas], ['Decide sobre', x.decisoes], ['Erros comuns', x.erros], ['Indicadores', x.indicadores + '.']], nota: 'Conhecimento geral de gestão e da área. Adapte ao hospital e à norma de cada profissão.', sugestoes: [`Analise o hospital como ${x.cargo.toLowerCase()}`]});
function respCargo(x, q) {
  const p = periodo_(q); if (p && p.erro) return {texto: p.erro};
  const us = achar(q, 'dim_unidade', 1), un = us.length === 1 ? us[0] : null, f = p ? {ini: p.ini, fim: p.fim} : {ini: Math.floor(dias[0] / 100), fim: Math.floor(dias.at(-1) / 100)}, ams = [...new Set(dias.map(d => Math.floor(d / 100)))].filter(m => m >= f.ini && m <= f.fim);
  const ps = analisar(f, un).filter(a => lista(x.problemas).includes(a.sol)).slice(0, 5), vistos = new Set(), mostra = (i, g) => { const r = i.f({...g, ...(un ? {unidade: un.id} : {})}); return r.oculto ? 'suprimido' : r.v == null ? 'sem dados' : i.fmt(r.v); };
  const inds = lista(x.dados).map(indic).filter(i => i && (!un || i.dims.includes('unidade'))), longo = ams.length >= 6;
  return {texto: `Visão de ${x.cargo.toLowerCase()}${un ? ' em ' + un.n : ''}, ${eBom(f)}: ${ps.length ? `comece por ${ps[0].t[0].toLowerCase() + ps[0].t.slice(1)}` : 'nenhum ponto fora das regras na sua área'}.`,
    partes: [...ps.map((a, i) => { const novo = !vistos.has(a.sol); vistos.add(a.sol); return [`${i + 1}. ${a.t}`, `${a.dado} ${a.ref}.`, novo ? `O que fazer: ${a.fazer}` : 'O que fazer: as mesmas ações do ponto acima.']; }), ['Perguntas para a reunião', x.perguntas], ['Peça também, porque não está nestes dados', x.indicadores + '.']],
    tab: [['Indicador', 'Período todo', ...(longo ? ['Últimos 3 meses', 'Meses antes'] : [])], inds.map(i => [i.n, mostra(i, f), ...(longo ? [mostra(i, {...f, ini: ams.at(-3)}), mostra(i, {...f, fim: ams.at(-4)})] : [])])], nota: `Mostra associação, não prova a causa. Fonte: ${fonteAtual}.`, sugestoes: [`O que faz o ${x.cargo.toLowerCase()}?`]};
}

/* escala, fila e leitos */
const CUIDADO = {minimo: ['Mínimo', 4, .33], intermediario: ['Intermediário', 6, .33], 'alta dependencia': ['Alta dependência', 10, .36], 'semi intensivo': ['Semi-intensivo', 10, .42], intensivo: ['Intensivo', 18, .52]};
const QUER_AGIR = /\b(reduzir|diminuir|baixar|cortar|melhorar|controlar|como|o que fazer|por que|analis\w+)\b/;
const EC141 = 'A Emenda 141/2026 limita a semana a 42 horas desde 16/12/2026 e a 40 horas em 16/12/2027. Confirme com o jurídico como fica o 12x36.';
const semanal = q => +((q.match(/\bjornada (?:semanal )?de (\d+)/) || q.match(/\b(\d+) ?(?:h|horas) (?:semanais|por semana|na semana)/) || [])[1] || 0), folgaDe = q => +((q.match(/\b(\d+) ?%/) || [])[1] || 15) / 100;
const mediaDia = (f, u) => { const l = linhasDe('censo', {...f, unidade: u}); return {m: soma(l, x => x[2]) / l.length, pico: Math.max(...l.map(x => x[2])), leitos: l.at(-1)[3], dias: l.length}; };
function periodoDe(q) { const p = periodo_(q); return p && !p.erro ? {ini: p.ini, fim: p.fim} : {ini: Math.floor(dias[0] / 100), fim: Math.floor(dias.at(-1) / 100)}; }
function dimensionar(q) {
  const jor = semanal(q) || 36, folga = folgaDe(q), s = q.replace(/\bintermediarios\b/g, 'intermediario').replace(/\bminimos\b/g, 'minimo').replace(/\bsemi ?intensiv\w+/g, 'semi intensivo').replace(/\bintensivos\b/g, 'intensivo');
  let g = [...s.matchAll(/\b(\d+) (?:pacientes? )?(?:(?:de|em|com) )?(?:cuidados? )?(minimo|intermediario|alta dependencia|semi intensivo|intensivo)\b/g)].map(m => ({n: CUIDADO[m[2]][0], p: +m[1], c: CUIDADO[m[2]]})), f = periodoDe(q), us = achar(q, 'dim_unidade', 1), base = 'Pacientes informados na pergunta.', uti = [];
  if (!g.length) {
    const sel = unidades().filter(u => !us.length || us.some(x => x.id === u.id));
    g = sel.map(u => ({n: u.n, u, p: mediaDia(f, u.id).m, c: CUIDADO[/uti/i.test(u.n) ? 'intensivo' : 'intermediario']})); base = `Média de pacientes por dia ${eBom(f)}. Supus cuidado intensivo na UTI e intermediário nas outras. Troque pela classificação real.`;
    uti = sel.filter(u => /uti/i.test(u.n));
  }
  const conta = j => g.map(x => { const h = x.p * x.c[1], t = Math.ceil(h * 7 * (1 + folga) / j - 1e-9), e = Math.ceil(t * x.c[2] - 1e-9); return {...x, h, t, e}; }), r = conta(jor), T = (k, l = r) => soma(l, x => x[k]);
  return {texto: `Equipe de enfermagem necessária: ${nf(T('t'))} pessoas, sendo ${nf(T('e'))} enfermeiros e ${nf(T('t') - T('e'))} técnicos.`, det: `${base} Jornada de ${jor} horas por semana e ${nf(folga * 100)}% de folga para faltas e férias.`,
    tab: [['Grupo', 'Pacientes por dia', 'Cuidado', 'Horas em 24 h', 'Pessoas', 'Enfermeiros', 'Técnicos'], r.map(x => [x.n, n1(x.p), x.c[0], n1(x.h), nf(x.t), nf(x.e), nf(x.t - x.e)])],
    partes: [['Conta', `Pacientes × horas de cuidado × 7 × ${nf(1 + folga, 2)} ÷ ${jor}.`], ...(uti.length ? [['Mínimo por turno na UTI', ...uti.map(u => `${u.n}, ${u.leitos} leitos. Médicos plantonistas: ${Math.ceil(u.leitos / 10)}. Enfermeiros: ${Math.ceil(u.leitos / 8)}. Técnicos, com o de apoio: ${Math.ceil(u.leitos / 2) + 1}. Fisioterapeutas: ${Math.ceil(u.leitos / 10)}. RDC 7/2010, com enfermeiro por 8 leitos na alteração posterior. Confirme no texto vigente.`)]] : []), ['Jornada', EC141]],
    extras: [['Comparar jornadas', ['Horas por semana', 'Pessoas', 'Enfermeiros', 'Técnicos'], [30, 36, 40, 42].map(j => { const l = conta(j); return [j, nf(T('t', l)), nf(T('e', l)), nf(T('t', l) - T('e', l))]; })]],
    nota: 'Horas por cuidado: 4, 6, 10, 10 e 18 (Cofen, Parecer Normativo 1/2024). Do mesmo parecer: enfermeiros em 33%, 33%, 36%, 42% e 52% da equipe e folga mínima de 15%, com mais 5% para capacitação e rotatividade e mais 10% se 30% ou mais da equipe tiver restrição. Quem assina o cálculo é o enfermeiro responsável técnico.'};
}
function cobrir(q) {
  const s = q.replace(/\b12 ?x ?36\b/g, ' ').replace(/\b24 ?(h|horas)\b/g, ' ').replace(/\b\d+ ?%/g, ' ').replace(/\bjornada (semanal )?de \d+( horas| h)?/g, ' ').replace(/\b\d+ ?(h|horas) (semanais|por semana|na semana)/g, ' '), m = s.match(/\b(\d+)\b(?: ([a-z]+))?/); if (!m || !+m[1]) return null;
  const n = +m[1], p12 = /\b12 ?x ?36\b/.test(q), jor = semanal(q) || (p12 ? 42 : 40), folga = folgaDe(q), t = Math.ceil(n * 168 * (1 + folga) / jor - 1e-9);
  return {texto: `Para manter ${nf(n)} ${m[2] || 'pessoas'} no posto 24 horas, todos os dias, você precisa de ${nf(t)} contratados.`, det: `${p12 && !semanal(q) ? 'Escala 12x36, que dá 42 horas por semana em média.' : `Jornada de ${jor} horas por semana.`} Inclui ${nf(folga * 100)}% de folga para faltas e férias.`,
    partes: [['Conta', `${nf(n)} × 168 horas da semana × ${nf(1 + folga, 2)} ÷ ${jor}.`], ['Como montar', p12 ? `Sem a folga são 4 equipes de ${nf(n)}: duas de dia e duas de noite, que se revezam. Some férias e faltas com equipe volante.` : 'Divida em manhã, tarde e noite. Ponha mais gente no pico de chegada e menos na madrugada, sem descobrir função crítica.'], ['Atenção à lei', EC141, 'Descanso de 11 horas entre jornadas (CLT, art. 66). Adicional noturno das 22 às 5 horas (CLT, art. 73).']],
    extras: [['Comparar jornadas', ['Horas por semana', 'Contratados'], [30, 36, 40, 42].map(j => [j, nf(Math.ceil(n * 168 * (1 + folga) / j - 1e-9))])]], nota: 'Conta de planejamento. Confira convenção coletiva e norma da profissão.'};
}
/* fila com vários atendentes (Erlang C): espera média em minutos */
function esperaFila(porHora, min, c) { const a = porHora * min / 60; if (c <= a) return Infinity; let t = 1, s = 1; for (let k = 1; k < c; k++) { t *= a / k; s += t; } const u = t * a / c * c / (c - a); return u / (s + u) * min / (c - a); }
function fila(q) {
  const l = +(q.match(/\b(\d+) (?:[a-z]+ )?(?:por|a cada|na) hora\b/) || [])[1], alvo = +((q.match(/\bespera (?:maxima |media )?(?:de |ate )*(\d+) ?min/) || [])[1] || 5), d = q.replace(/\bespera (?:maxima |media )?(?:de |ate )*\d+ ?min\w*/, ' '), m = numDe((d.match(/\b(\d+(?:d\d+)?) ?min/) || [])[1]);
  if (!l || !m) return null;
  const a = l * m / 60; let c = Math.floor(a) + 1; if (a > 500) return {texto: 'Número alto demais para esta conta. Confira os valores.'}; while (esperaFila(l, m, c) > alvo) c++;
  const ls = [c - 1, c, c + 1, c + 2].filter(x => x > 0);
  return {texto: `Você precisa de ${nf(c)} ${c === 1 ? 'pessoa atendendo' : 'pessoas atendendo'} ao mesmo tempo.`, det: `${nf(l)} chegadas por hora, ${nx(m)} minutos cada, com espera média de até ${alvo} min.`, tab: [['Atendentes', 'Tempo ocupado', 'Espera média'], ls.map(x => { const w = esperaFila(l, m, x); return [x, w === Infinity ? '100%' : pct(a / x), w === Infinity ? 'a fila só cresce' : w < 1 ? 'menos de 1 min' : `${n1(w)} min`]; })],
    partes: [['Use pela hora de pico', 'Refaça a conta para cada faixa de horário. A média do dia esconde a fila da manhã.'], ['Antes de contratar', 'Reduza o tempo de cada atendimento com pré-cadastro e separe agendado de urgência.']], nota: 'Modelo de fila Erlang C: supõe chegadas ao acaso e ninguém desistindo. Pausas e faltas não entram.'};
}
function leitosNec(q) {
  const f = periodoDe(q), us = achar(q, 'dim_unidade', 1), r = unidades().filter(u => !us.length || us.some(x => x.id === u.id)).map(u => { const d = mediaDia(f, u.id); return {u, ...d, n: Math.ceil(d.m / .85 - 1e-9)}; });
  return {texto: `Leitos para trabalhar a 85% de ocupação: ${nf(soma(r, x => x.n))}. Hoje são ${nf(soma(r, x => x.leitos))}.`, det: `Pela média de pacientes por dia ${eBom(f)}.`, tab: [['Unidade', 'Leitos hoje', 'Média por dia', 'Maior dia', 'Leitos a 85%', 'Diferença'], r.map(x => [x.u.n, x.leitos, n1(x.m), nf(x.pico), nf(x.n), (x.n > x.leitos ? '+' : '') + nf(x.n - x.leitos)])],
    partes: [['Como usar', 'Diferença negativa indica folga na média, não ordem para fechar leito. Veja o maior dia, a sazonalidade e a equipe disponível.'], ['Antes de abrir leito', 'Reduzir permanência costuma ser mais rápido e barato. Pergunte: "e se a permanência cair 1 dia?".']], nota: `Referência: 75% a 85%, ANS, ficha E-EFI-01. Fonte dos dados: ${fonteAtual}.`};
}
function simular(q) {
  const m = q.match(/\b(\d+(?:d\d+)?) ?(%|dias?)/); if (!m) return null; const v = numDe(m[1]), f = periodoDe(q), us = achar(q, 'dim_unidade', 1);
  const r = unidades().filter(u => !us.length || us.some(x => x.id === u.id)).map(u => { const d = mediaDia(f, u.id), n = linhasDe('alta', {...f, unidade: u.id}).length, pd = d.m * d.dias, los = pd / n, corte = m[2] === '%' ? los * v / 100 : v; return {u, d, n, los, corte, livre: n * corte / d.dias}; });
  if (r.some(x => x.corte >= x.los)) return {texto: 'A redução pedida é maior que a permanência atual de alguma unidade.', det: r.map(x => `${x.u.n}: ${n1(x.los)} dias`).join('. ') + '.'};
  return {texto: `Reduzir ${m[2] === '%' ? nf(v) + '%' : `${nx(v)} ${v <= 1 ? 'dia' : 'dias'}`} da permanência libera cerca de ${n1(soma(r, x => x.livre))} leitos por dia.`, det: `Com o mesmo número de saídas ${eBom(f)}.`, tab: [['Unidade', 'Permanência hoje', 'Permanência nova', 'Leitos liberados', 'Ocupação hoje', 'Ocupação nova'], r.map(x => [x.u.n, n1(x.los), n1(x.los - x.corte), n1(x.livre), pct(x.d.m / x.d.leitos), pct((x.d.m - x.livre) / x.d.leitos)])],
    partes: [['O que fazer', saida('Permanência alta').o_que_fazer], ['Cuidado', 'O ganho só vira dinheiro se o leito for usado ou se o custo variável cair. Acompanhe a reinternação para ver se a alta não ficou precoce.']], nota: `Simulação simples, não é previsão. Fonte: ${fonteAtual}.`};
}

/* custo aberto por categoria, como está em fact_custo */
const CATEGORIA = [[/\b(pessoal|folha|salarios?|funcionarios|equipe|rh)\b/, 'Pessoal'], [/\b(medicamentos?|remedios?|medicacao|medicacoes|farmacia)\b/, 'Medicamentos'], [/\b(material|materiais|insumos)\b/, 'Materiais'], [/\bestrutura\b/, 'Estrutura']];
function custoCategoria(q) {
  const alvo = (CATEGORIA.find(c => c[0].test(q)) || [])[1], p = periodo_(q); if (p && p.erro) return {texto: p.erro};
  const f = periodoDe(q), us = achar(q, 'dim_unidade', 1), l = linhasDe('custo', f).filter(x => !us.length || us.some(u => u.id === x[1])), total = soma(l, x => x[3]); if (!total) return {texto: 'Não há custo lançado nesse período.'};
  const cat = [...new Set(l.map(x => x[2]))].map(n => [n, soma(l.filter(x => x[2] === n), x => x[3])]).sort((a, b) => b[1] - a[1]), a = cat.find(c => c[0] === alvo) || (alvo ? null : cat[0]); if (!a) return null;
  const onde = us.length ? ` em ${us.map(u => u.n).join(' e ')}` : '';
  return {texto: alvo ? `Custo com ${alvo.toLowerCase()}${onde} ${eBom(f)}: ${R$(a[1])}, ${pct(a[1] / total)} do total.` : `${a[0]} é o maior custo${onde} ${eBom(f)}: ${pct(a[1] / total)} do total.`,
    tab: [['Categoria', 'Custo', 'Parte do total'], [...cat.map(c => [c[0], R$(c[1]), pct(c[1] / total)]), ['Total', R$(total), '100%']]], nota: `Cálculo: soma dos custos lançados. Tabela: fact_custo. Fonte: ${fonteAtual}.`};
}

/* porta de entrada: devolve null quando nenhum destes casos se aplica */
function decidir(pergunta, q, ind, preco, sus) {
  const qn = comNumeros(pergunta);
  if (!preco && !sus) { const r = respValores(pergunta); if (r) return r; }
  if (/\b(custos?|gastos?|gasta|gastou|gastamos|despesas?)\b/.test(q) && (/\bcategorias?\b/.test(q) || CATEGORIA.some(c => c[0].test(q))) && !QUER_AGIR.test(q) && !casar(q, 'doencas').length && !remedioDe(q).length && !/\b(mais caros?|item|itens|por (mes|unidade|paciente|dia)|diaria)\b/.test(q)) { const r = custoCategoria(q); if (r) return r; }
  if (/\b(e se|se|simul\w+)\b.*\bpermanencia\b/.test(q) && /\b(cair|caisse|reduz\w+|diminu\w+|baixar|baixasse|menos)\b/.test(q)) { const r = simular(qn); if (r) return r; }
  if (/\bquantos leitos\b.*\b(precis\w+|necessari\w+|ideal|deveria\w*)\b|\bleitos necessarios\b|\bnecessidade de leitos\b/.test(q)) return leitosNec(qn);
  if (/\bhora\b/.test(q) && /\bmin/.test(q) && /\b(atendentes?|recepcionistas?|guiches?|pessoas|medicos|enfermeiros|quantos?)\b/.test(q)) { const r = fila(qn); if (r) return r; }
  if (/\b(12 ?x ?36|24 ?(h|horas)|por plantao|por turno|cobrir)\b/.test(q) && !/\bintensiv|\bintermediari/.test(q)) { const r = cobrir(qn); if (r) return r; }
  if (/\bdimension\w+ (a|o|as|os|da|de|do|equipe)\b|\bquant[oa]s (enfermeir\w+|tecnic\w+|profissionais|funcionarios|pessoas)\b.*\b(precis\w+|necessari\w+|para|ideal)\b|\bcalcul\w+ (a |o )?(escala|equipe|quadro)\b/.test(q)) return dimensionar(qn);
  const img = casar(q, 'imagens');
  if (/\b(imagem|imagens|foto|fotos)\b/.test(q) && /\b(anali\w+|avali\w+|ler|leia|interpret\w+|laud\w+|olh\w+|ve|envi\w+|anexar)\b/.test(q) && !img.length) return {texto: 'Ainda não consigo abrir nem analisar imagens.', det: 'Posso mostrar como ler cada exame, passo a passo, e o que precisa de aviso imediato.', partes: [['O que falta para isso', 'Uma IA que leia imagem, ligada por um servidor com chave protegida. Para apoiar diagnóstico, o software precisa de regularização na Anvisa (RDC 657/2022), e o médico responde pelo laudo (Resolução CFM 2.454/2026).']], tab: [['Roteiros de leitura', 'Serve para'], SABER.imagens.map(x => [x.nome, x.serve_para])], sugestoes: ['Como ler radiografia de tórax', 'Como ler eletrocardiograma', 'Potássio 6,8 e creatinina 3,2']};
  if (img.length && !preco && !sus && /\b(ler|leia|leitura|laud\w+|avali\w+|anali\w+|interpret\w+|imagem|achados?|roteiro|passo a passo|ver)\b/.test(q)) return fichaImagem(img[0].x);
  const c = casar(q, 'cargos')[0];
  if (c && !casar(q, 'especialidades').some(e => e.k !== c.k && tem(e.k, c.k)) && !casar(q, 'solucoes').some(e => e.k !== c.k && tem(e.k, c.k))) {
    if (ANALISE.test(q) || /\b(visao|olhar|painel|relatorio) (de |do |da )/.test(q)) return respCargo(c.x, q);
    if (/\b(o que (faz|deve|precisa)|papel|funcao|rotina|perguntas|conhecimento|conhecimentos|formacao|vivencia|tudo sobre|fale sobre|perfil|responsabilidade\w*)\b/.test(q) || (!ind && sing(q) === c.k)) return fichaCargo(c.x);
  }
  return null;
}
