/* conversa sobre o tempo de espera: guarda o assunto, os filtros e o que a pessoa contou. Tudo por conta e regra, sem IA. */
const CORES = ['Vermelho', 'Laranja', 'Amarelo', 'Verde', 'Azul'], CFM_MAX = 120, SEMANA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
let tema = null; /* {id: 'espera', f: filtros, sim: números contados} ou {id: 'solucao', x: ficha} */
const minu = v => v == null ? 'sem dados' : nf(v) + ' min', limMin = m => m ? `até ${m} min` : 'imediato';

/* etapas do caminho do paciente: o que trava, o que fazer e o que medir */
const ETAPAS = [
  {id: 'chegada', n: 'Chegada', re: /\b(chegada|pico|picos|movimento|muita gente|muitos pacientes|lotad\w+|cheio|superlot\w+|demanda)\b/, causa: 'Chegada concentrada em poucas horas, com escala igual o dia todo.', ver: 'Chegadas por hora e por dia da semana', quem: 'Coordenação da emergência'},
  {id: 'recepcao', n: 'Recepção', re: /\b(recepc\w+|cadastro\w*|guiche\w*|ficha|atendentes?|documentos?|convenio demora|autorizac\w+)\b/, causa: 'Cadastro completo antes da triagem, guichê único, documento pedido na hora.', ver: 'Minutos da chegada até a triagem', quem: 'Recepção'},
  {id: 'triagem', n: 'Triagem', re: /\b(triage\w+|classificac\w+|classificar|reclassific\w+|enfermeir\w+|enfermagem)\b/, causa: 'Um só enfermeiro no pico, sala única, ninguém reavalia quem espera.', ver: 'Minutos até classificar e reclassificações feitas', quem: 'Enfermagem'},
  {id: 'medico', n: 'Consulta médica', re: /\b(medic[oa]s?|consulta|consultorio\w*|plantonista\w*|plantao)\b/, causa: 'Médico dividido com sala vermelha, observação e retorno de exame.', ver: 'Pacientes por hora por médico e pausas na fila', quem: 'Coordenação médica'},
  {id: 'exame', n: 'Exame e laudo', re: /\b(exames?|laudos?|laboratorio|raio x|radiografia|tomografia|imagem|sangue)\b/, causa: 'Exame de emergência na mesma fila do internado, coleta tardia, laudo que ninguém avisa.', ver: 'Minutos do pedido ao laudo lido', quem: 'Laboratório e imagem'},
  {id: 'leito', n: 'Leito e internação', re: /\b(leitos?|vagas?|internac\w+|internar|internad\w+|macas?|corredor|observacao|alta|altas|limpeza|higiene)\b/, causa: 'Paciente já internado ocupa box porque a alta sai tarde ou o leito não foi limpo.', ver: 'Horas entre decidir internar e subir', quem: 'NIR e enfermagem'},
  {id: 'leves', n: 'Casos leves', re: /\b(casos? leves?|leves|verde e azul|azul e verde|posto|ubs|upa|sem gravidade|simples)\b/, causa: 'Verde e azul disputam a mesma sala e o mesmo médico dos mais graves.', ver: 'Parte de verde e azul e tempo de atendimento deles', quem: 'Emergência'},
  {id: 'aviso', n: 'Informação ao paciente', re: /\b(avis\w+|inform\w+|reclam\w+|familia\w*|briga\w*|agress\w+|irritad\w+|nervos\w+|comunica\w+|(dizer|falar|explicar) (para |pro |ao |aos |a )?(o |os )?(pacientes?|familia\w*|publico))\b/, causa: 'A pessoa não sabe a cor, a ordem nem o tempo previsto.', ver: 'Reclamações por mil atendimentos', quem: 'Recepção, enfermagem e ouvidoria'},
  {id: 'evasao', n: 'Desistência', re: /\b(evas\w+|desist\w+|vao embora|vai embora|foi embora|foram embora|sem ser atendid\w+)\b/, causa: 'Espera longa e sem informação.', ver: 'Quem saiu sem ser visto, por cor', quem: 'Enfermagem e recepção'},
  {id: 'sistema', n: 'Sistema', re: /\b(sistema\w*|computador\w*|internet|prontuario|totem|ti)\b/, causa: 'Sistema lento, dado digitado duas vezes, horário sem registro.', ver: 'Horário de cada etapa e tempo fora do ar', quem: 'TI'}];
const etapa = id => ETAPAS.find(e => e.id === id);

/* [ação, etapas, cores que ajuda (vazio = todas), quem, prazo em dias, custo, como medir] */
const R = 'Reorganizar', H = 'Hora de equipe', C = 'Compra ou obra';
const ACOES = [
  ['Levar laranja direto à sala de atendimento, com aviso sonoro ou telefone ao médico', ['medico', 'triagem'], ['Laranja', 'Vermelho'], 'Emergência', 7, R, 'Laranja visto em até 10 min'],
  ['Classificar antes do cadastro completo; cadastro termina depois', ['recepcao', 'triagem'], [], 'Recepção e enfermagem', 7, R, 'Chegada até a triagem'],
  ['Reclassificar quem passou do tempo da cor, com horário marcado', ['triagem', 'evasao'], ['Amarelo', 'Verde', 'Azul'], 'Enfermagem', 7, R, 'Reclassificações feitas no prazo'],
  ['Informar a cor, a ordem e o tempo previsto, e atualizar a cada 30 min', ['aviso', 'evasao'], ['Verde', 'Azul'], 'Recepção e enfermagem', 7, R, 'Reclamações e desistências'],
  ['Registrar o horário de chegada, triagem, consulta, exame e saída', ['sistema', 'chegada'], [], 'TI e recepção', 15, R, 'Campos de horário preenchidos'],
  ['Fluxo rápido: sala e profissional só para verde e azul', ['leves', 'medico', 'chegada'], ['Verde', 'Azul', 'Amarelo'], 'Emergência', 15, H, 'Verde e azul dentro do tempo'],
  ['Médico junto da triagem no pico, para pedir exame e resolver caso simples', ['medico', 'triagem', 'chegada'], ['Amarelo', 'Verde', 'Azul'], 'Coordenação médica', 15, H, 'Triagem até a consulta'],
  ['Mudar o início dos plantões para antes do pico, sem deixar horário descoberto', ['chegada', 'medico'], [], 'Coordenação médica e enfermagem', 30, R, 'Espera na hora de pico'],
  ['Segundo enfermeiro ou segunda sala de triagem no pico', ['triagem', 'chegada'], [], 'Enfermagem', 15, H, 'Fila da triagem'],
  ['Guichê extra no pico e pré-cadastro por celular ou totem com ajuda', ['recepcao'], [], 'Recepção e TI', 30, C, 'Minutos no guichê'],
  ['Protocolos que deixam a enfermagem iniciar eletro e coleta na triagem', ['exame', 'triagem'], ['Laranja', 'Amarelo'], 'Médicos e enfermagem', 30, R, 'Porta-ECG e pedido até a coleta'],
  ['Fila própria da emergência no laboratório e na imagem', ['exame'], ['Laranja', 'Amarelo'], 'Laboratório e imagem', 30, R, 'Pedido até o laudo'],
  ['Aviso automático quando o resultado sai', ['exame', 'sistema'], ['Laranja', 'Amarelo'], 'TI', 45, C, 'Laudo pronto até a leitura'],
  ['Retorno de exame em horário e sala separados da primeira consulta', ['medico', 'exame'], ['Amarelo', 'Verde'], 'Emergência', 15, R, 'Pacientes vistos por hora'],
  ['Alta até o meio-dia e reunião diária de leitos', ['leito'], [], 'NIR, médicos e enfermagem', 30, R, 'Hora da alta e decisão até subir'],
  ['Equipe de higiene no horário das altas', ['leito'], [], 'Higiene', 30, H, 'Tempo de limpeza do leito'],
  ['Plano de capacidade plena: gatilho escrito e quem decide', ['leito', 'chegada'], [], 'Direção técnica e NIR', 30, R, 'Horas acima do gatilho'],
  ['Médico coordenador de fluxo, com autoridade sobre leito e exame', ['leito', 'exame', 'chegada'], [], 'Direção técnica', 30, H, 'Tempo por etapa'],
  ['Acordo com posto e UPA: retorno marcado para caso leve, sempre após consulta', ['leves', 'chegada'], ['Verde', 'Azul'], 'Direção e serviço social', 60, R, 'Retornos em 7 dias'],
  ['Ligar no dia seguinte para quem saiu sem ser visto', ['evasao'], [], 'Enfermagem', 15, R, 'Contatos feitos e casos graves'],
  ['Folha de contingência para quando o sistema cair', ['sistema', 'recepcao'], [], 'TI e recepção', 15, R, 'Tempo parado por queda'],
  ['Painel do dia com a fila por cor e reunião de 10 min por turno', ['chegada', 'sistema', 'medico'], [], 'Coordenação e TI', 30, R, 'Parte dentro do tempo por cor']];
const tabAcoes = as => [['Nº', 'Ação', 'Etapa', 'Quem', 'Prazo', 'Custo', 'Como medir'], as.map((a, i) => [String(i + 1), a[0], etapa(a[1][0]).n, a[3], `${a[4]} dias`, a[5], a[6]])];

/* contas */
const linhasE = f => { const s = f.dia == null ? null : new Set(D.dim_tempo.filter(l => limpo(l[5]) === limpo(f.dia)).map(l => l[0])); return linhasDe('ps', f).filter(l => (!s || s.has(l[1])) && (!f.lista || f.lista.includes(Math.floor(l[1] / 100)))); };
const quantil = (o, p) => { if (!o.length) return null; const i = (o.length - 1) * p, a = Math.floor(i); return o[a] + ((o[a + 1] ?? o[a]) - o[a]) * (i - a); };
function medir(l) {
  const o = l.map(x => x[6]).sort((a, b) => a - b), n = o.length, fora = l.filter(x => x[6] > ESPERA_MAX[x[5]]).length;
  return {n, m: razao(soma(o, x => x), n), med: quantil(o, .5), p90: quantil(o, .9), max: o.at(-1), fora, ok: n ? 1 - fora / n : null, cfm: l.filter(x => x[6] > CFM_MAX).length, oculto: n > 0 && n < 3};
}
const linhaE = (nome, l) => { const r = medir(l); return !r.n ? [nome, '0', '', '', '', '', '', ''] : r.oculto ? [nome, 'menos de 3', 'suprimido', '', '', '', '', ''] : [nome, nf(r.n), minu(r.m), minu(r.med), minu(r.p90), minu(r.max), pct(r.ok), nf(r.fora)]; };
const cabE = n => [n, 'Atendimentos', 'Média', 'Metade espera até', '9 em cada 10 até', 'Maior espera', 'Dentro do tempo', 'Passaram do tempo'];
const mesesDe = f => (f.lista || [...new Set(dias.map(d => Math.floor(d / 100)))].filter(a => a >= f.ini && a <= f.fim));
const semLinhas = (f, k) => { const g = {...f}; delete g[k]; return g; };
const CORTES = {
  cor: ['Cor', f => CORES.map(c => [c, linhasE({...semLinhas(f, 'risco'), risco: c})])],
  mes: ['Mês', f => mesesDe(f).map(a => [mesNome(a), linhasE({...f, lista: null, ini: a, fim: a})])],
  dia: ['Dia da semana', f => SEMANA.map(d => [d[0].toUpperCase() + d.slice(1), linhasE({...f, dia: d})])],
  convenio: ['Convênio', f => D.dim_convenio.map(c => [c[1], linhasE({...f, convenio: c[0]})])],
  doenca: ['Diagnóstico', f => D.dim_cid.map(c => [c[2], linhasE({...f, doenca: c[0]})]).filter(x => x[1].length)]};
const corte = (k, f) => [cabE(CORTES[k][0]), CORTES[k][1](f).map(x => linhaE(...x))];
const NOMEC = {cor: 'cor', mes: 'mês', dia: 'dia da semana', convenio: 'convênio', doenca: 'diagnóstico'};
function pioresDias(f, n = 10) {
  const m = new Map(), sem = new Map(D.dim_tempo.map(l => [l[0], l[5]])); for (const l of linhasE(f)) (m.get(l[1]) || m.set(l[1], []).get(l[1])).push(l);
  return [['Data', 'Dia', 'Atendimentos', 'Média', 'Maior espera', 'Passaram do tempo'], [...m].filter(x => x[1].length >= 5).map(([d, l]) => [d, medir(l)]).sort((a, b) => b[1].m - a[1].m).slice(0, n).map(([d, r]) => [`${d % 100} de ${mesNome(Math.floor(d / 100))}`, sem.get(d), nf(r.n), minu(r.m), minu(r.max), nf(r.fora)])];
}
const tabCor = f => [['Cor', 'Tempo máximo', 'Atendimentos', 'Média', 'Metade espera até', '9 em cada 10 até', 'Maior espera', 'Dentro do tempo', 'Passaram do tempo'],
  [...CORTES.cor[1](f).map(([c, l]) => { const x = linhaE(c, l); return [c, limMin(ESPERA_MAX[c]), ...x.slice(1)]; }), (x => [x[0], '', ...x.slice(1)])(linhaE('Todas', linhasE(semLinhas(f, 'risco'))))]];
/* a pior cor: a mais urgente em que mais de 1 em cada 10 passa do tempo */
const piorCor = f => CORTES.cor[1](f).map(([c, l]) => ({c, ...medir(l)})).filter(x => x.n >= 10 && x.fora / x.n > .1).sort((a, b) => ESPERA_MAX[a.c] - ESPERA_MAX[b.c]);
const ondeE = f => { const p = [f.risco && `cor ${f.risco.toLowerCase()}`, f.dia, f.convenio != null && (D.dim_convenio.find(c => c[0] === f.convenio) || [])[1], f.nomeDoenca].filter(Boolean); return p.length ? ` (${p.join(', ')})` : ''; };
const quandoE = f => f.lista ? 'em ' + f.lista.map(mesNome).join(' e ') : eBom(f);
const notaE = () => `Tempo máximo por cor: Protocolo de Manchester, confira o que seu hospital adota. Tabela: fact_atendimento_ps. Fonte: ${fonteAtual}.`;
const CFM = 'Resolução CFM 2.077/2014, anexo: o tempo até ser classificado deve tender a zero e o menos urgente não deve passar de 120 minutos.';
const todoE = () => ({ini: Math.floor(dias[0] / 100), fim: Math.floor(dias.at(-1) / 100)});
const FALTAM = [['Hora de chegada', 'Achar o pico e ajustar a escala'], ['Hora da triagem', 'Separar a espera da recepção da espera pelo médico'], ['Hora da primeira consulta', 'Confirmar onde a espera termina'], ['Hora do pedido e do laudo', 'Medir quanto o exame segura o paciente'], ['Hora da decisão de internar e da subida', 'Medir quem ocupa box esperando leito'], ['Hora e motivo da saída', 'Contar quem foi embora sem ser visto'], ['Médicos e enfermeiros por turno', 'Comparar equipe com movimento']];

/* respostas */
function espGeral(f) {
  const g = semLinhas(f, 'risco'), r = medir(linhasE(f)), ps = piorCor(g), p = ps[0], d = new Set(linhasE(f).map(l => l[1])).size, porDia = razao(r.n, d), azul = medir(linhasE({...g, risco: 'Azul'}));
  if (!r.n) return {texto: `Não há atendimentos${ondeE(f)} ${quandoE(f)}.`};
  const semana = CORTES.dia[1](f).map(([nome, l]) => ({nome, ...medir(l)})).filter(x => x.n >= 10).sort((a, b) => b.m - a.m), ms = CORTES.mes[1](f).map(([nome, l]) => ({nome, ...medir(l)})).filter(x => x.n >= 10).sort((a, b) => b.m - a.m);
  const partes = [];
  if (!f.risco && ps.length) partes.push(['Onde está o problema', ps.map(x => `${x.c}: ${pct(x.fora / x.n)} passaram de ${ESPERA_MAX[x.c]} min (${nf(x.fora)} de ${nf(x.n)}).`).join(' '), `Comece pelo ${p.c.toLowerCase()}: é o mais grave entre os que atrasam. A média geral esconde isso.`]);
  if (semana.length > 1 && ms.length > 1) partes.push(['O dia e o mês pesam pouco ou muito?', `Do pior ao melhor dia: ${semana[0].nome.toLowerCase()} ${minu(semana[0].m)}, ${semana.at(-1).nome.toLowerCase()} ${minu(semana.at(-1).m)}. Do pior ao melhor mês: ${ms[0].nome} ${minu(ms[0].m)}, ${ms.at(-1).nome} ${minu(ms.at(-1).m)}.`, semana[0].m / semana.at(-1).m < 1.15 && ms[0].m / ms.at(-1).m < 1.15 ? 'A diferença é pequena. O atraso parece ser do processo de todo dia, não de um dia ou mês específico.' : 'A diferença é grande o bastante para investigar o que muda nesses dias.']);
  if (!f.risco && azul.n >= 10) partes.push(['Atenção à norma', `${CFM} Nestes dados, ${nf(azul.cfm)} de ${nf(azul.n)} azuis passaram de 120 min.`]);
  return {texto: `A espera média${ondeE(f)} ${quandoE(f)} foi de ${minu(r.m)}, e ${pct(1 - r.ok)} passaram do tempo da sua cor.`, det: `${nf(r.n)} atendimentos, cerca de ${nf(porDia)} por dia. ${f.risco ? '' : p ? `O ponto mais urgente é o ${p.c.toLowerCase()}.` : 'Nenhuma cor tem mais de 10% fora do tempo.'}`, partes, _p: p};
}
function espSolucao(f) {
  const b = espGeral(f); if (!b.partes) return b;
  const cor = f.risco || (b._p && b._p.c), as = [...ACOES].filter(a => !f.risco || !a[2].length || a[2].includes(f.risco)).sort((x, y) => (y[2].includes(cor) - x[2].includes(cor)) || x[4] - y[4]);
  return {...b, tabs: [['Situação por cor', ...tabCor(f)], [`O que fazer, em ordem (${as.length} ações)`, ...tabAcoes(as)], ['Onde o tempo se perde', ...tabCausas()], ['Metas para 90 dias', ...tabMetas(f)], ['Mês a mês', ...corte('mes', f)], ['Dia da semana', ...corte('dia', f)]],
    extras: [['Por convênio', ...corte('convenio', f)], ['Por diagnóstico', ...corte('doenca', f)], ['Os 10 piores dias', ...pioresDias(f)], ['O que falta medir nestes dados', ['Dado que não existe aqui', 'Para que serve'], FALTAM]],
    nota: `${notaE()} As ações são conhecimento geral de gestão: a equipe médica e de enfermagem precisa validar.`, fim: 'Conte como é aí: "à noite só tenho 1 médico", "a recepção demora", "chegam 12 por hora".', sugestoes: ['Por que demora?', 'O que dá para fazer sem contratar?', 'Quantos médicos eu preciso?', 'E no laranja?']};
}
const tabCausas = (es = ETAPAS) => [['Etapa', 'Causa comum', 'O que medir para confirmar', 'Primeira ação', 'Quem'], es.map(e => [e.n, e.causa, e.ver, (ACOES.find(a => a[1][0] === e.id) || ACOES.find(a => a[1].includes(e.id)))[0], e.quem])];
function tabMetas(f) {
  const ls = CORTES.cor[1](f).map(([c, l]) => ({c, ...medir(l)})).filter(x => x.n >= 10);
  return [['Cor', 'Tempo máximo', 'Dentro do tempo hoje', 'Em 30 dias', 'Em 60 dias', 'Em 90 dias'], ls.map(x => { const alvo = Math.max(x.ok, .95), p = i => pct(x.ok + (alvo - x.ok) * i / 3); return [x.c, limMin(ESPERA_MAX[x.c]), pct(x.ok), p(1), p(2), p(3)]; })];
}
const base = (f, mais) => ({nota: notaE(), ...mais});
function espCausas(f) {
  const n = linhasE(f), d = new Set(n.map(l => l[1])).size, pd = razao(n.length, d) || 0;
  return base(f, {texto: 'Os dados mostram quem espera demais, mas não em qual etapa. Estas são as causas a checar.', partes: [['O que os números já dizem', `São cerca de ${nf(pd)} atendimentos por dia. Com até 3 pacientes por hora por médico, isso daria perto de ${nf(pd / 3, 1)} horas de consulta por dia. Se a espera é longa assim mesmo, veja primeiro o pico, o médico dividido com outros setores e o paciente parado esperando exame ou leito.`]],
    tabs: [['Causas por etapa', ...tabCausas()], ['O que falta medir', ['Dado que não existe aqui', 'Para que serve'], FALTAM]], nota: 'Referência de 3 pacientes por hora: Resolução CFM 2.077/2014, base de planejamento. Causas: conhecimento geral de gestão.', fim: 'Qual dessas acontece aí? Pode escrever do seu jeito.', sugestoes: ['A recepção demora', 'O laudo demora', 'Falta leito para internar', 'À noite só tenho 1 médico']});
}
function espPlano(q, f) {
  let as = ACOES, t = 'Plano para reduzir a espera'; const es = etapasDe(q);
  if (/\b(sem (contratar|custo|gastar|dinheiro|investi\w+)|barat\w+|gratis|de graca)\b/.test(q)) { as = as.filter(a => a[5] === R); t = 'O que dá para fazer sem contratar nem comprar'; }
  else if (/\b(rapid\w+|agora|hoje|imediat\w+|urgente|essa semana|esta semana|primeir\w+|comec\w+|priorida\w+)\b/.test(q)) { as = as.filter(a => a[4] <= 15); t = 'Por onde começar: ações de até 15 dias'; }
  if (f.risco) { as = as.filter(a => !a[2].length || a[2].includes(f.risco)).sort((x, y) => y[2].includes(f.risco) - x[2].includes(f.risco)); t += `, para o ${f.risco.toLowerCase()}`; }
  if (es.length) { const g = as.filter(a => a[1].some(i => es.some(e => e.id === i))); if (g.length) { as = g; t += `: ${es.map(e => e.n.toLowerCase()).join(' e ')}`; } }
  as = [...as].sort((a, b) => f.risco ? 0 : a[4] - b[4]);
  const quem = {}; for (const a of as) (quem[a[3]] ||= []).push(a);
  return base(f, {texto: `${t}: ${as.length} ${as.length === 1 ? 'ação' : 'ações'}.`, tabs: [['Ações', ...tabAcoes(as)], ['Quem faz o quê', ['Responsável', 'Quantas ações', 'Primeira entrega'], Object.entries(quem).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => [k, String(v.length), v[0][0]])], ['Metas', ...tabMetas(semLinhas(f, 'risco'))]],
    partes: /\b(cust\w+|orcamento|invest\w+)\b/.test(q) ? [['Sobre custo', 'Não tenho preço dessas ações nestes dados e não vou estimar. A coluna Custo separa o que é só reorganizar, o que usa mais hora de equipe e o que pede compra ou obra.']] : [], nota: 'Prazos e metas são uma proposta. Ajuste com a equipe. Conhecimento geral de gestão.', sugestoes: ['Quais indicadores acompanhar?', 'O que dizer ao paciente?', 'Quais são os riscos?']});
}
function espCorte(k, f, q) {
  const menor = /\b(menor|melhor|menos)\b/.test(q), v = CORTES[k][1](f).map(([nome, l]) => ({nome, ...medir(l)})), ok = v.filter(x => x.n >= 3 && !(k === 'cor' && x.nome === 'Vermelho')).sort((a, b) => menor ? a.m - b.m : b.m - a.m), alto = ok[0], baixo = ok.at(-1); if (!alto) return {texto: `Não há dados suficientes${ondeE(f)} ${quandoE(f)}.`};
  return base(f, {texto: k === 'cor' ? `Espera por cor ${quandoE(f)}: ${piorCor(f).map(x => `${x.c.toLowerCase()} com ${pct(x.fora / x.n)} fora do tempo`).join(', ') || 'nenhuma cor com mais de 10% fora do tempo'}.` : `Espera por ${NOMEC[k]}${ondeE(f)}: a ${menor ? 'menor' : 'maior'} é ${alto.nome}, com ${minu(alto.m)}. A ${menor ? 'maior' : 'menor'} é ${baixo.nome}, com ${minu(baixo.m)}.`,
    graf: {itens: v.map(x => ({n: x.nome, v: x.oculto || !x.n ? null : x.m, t: x.oculto ? 'suprimido' : null})), fmt: minu, cab: [CORTES[k][0], 'Espera média']}, tab: k === 'cor' ? tabCor(f) : corte(k, f),
    det: k !== 'cor' && Math.max(alto.m, baixo.m) / Math.min(alto.m, baixo.m) < 1.15 ? 'A diferença é pequena e pode ser acaso. Não sugere um culpado aqui.' : '', extras: k === 'cor' ? [] : [['Por cor', ...tabCor(f)]], sugestoes: ['cor', 'dia', 'mes', 'convenio', 'doenca'].filter(x => x !== k).slice(0, 4).map(x => `Espera por ${NOMEC[x]}`)});
}
/* resposta com filtro: "e no verde?", "e na segunda?", "e em julho?" */
function espFiltro(f, antes) {
  const r = medir(linhasE(f)); if (!r.n) return {texto: `Não há atendimentos${ondeE(f)} ${quandoE(f)}.`};
  if (r.oculto) return {texto: `Espera média no pronto-socorro${ondeE(f)} ${quandoE(f)}: valor suprimido, porque são menos de 3 casos.`};
  const geral = medir(linhasE(todoE())), dif = r.m - geral.m, umMes = f.ini === f.fim, as = f.risco ? ACOES.filter(a => a[2].includes(f.risco)) : [];
  return base(f, {texto: `Espera média no pronto-socorro${ondeE(f)} ${quandoE(f)}: ${minu(r.m)}.`, det: `${nf(r.n)} atendimentos. ${pct(r.ok)} dentro do tempo e ${nf(r.fora)} fora. 9 em cada 10 esperaram até ${minu(r.p90)}. ${f.risco ? `Tempo máximo do ${f.risco.toLowerCase()}: ${limMin(ESPERA_MAX[f.risco])}.` : Math.abs(dif) < 1 ? 'Igual à média geral.' : `Fica ${minu(Math.abs(dif))} ${dif > 0 ? 'acima' : 'abaixo'} da média geral.`}`,
    tabs: [...(f.risco ? [] : [['Por cor', ...tabCor(f)]]), ...(umMes ? [] : [['Mês a mês', ...corte('mes', f)]]), ...(f.dia ? [] : [['Dia da semana', ...corte('dia', f)]]), ...(as.length ? [[`O que mais ajuda o ${f.risco.toLowerCase()}`, ...tabAcoes(as)]] : [])],
    extras: [...(f.convenio != null ? [] : [['Por convênio', ...corte('convenio', f)]]), ...(f.doenca != null ? [] : [['Por diagnóstico', ...corte('doenca', f)]]), ['Piores dias', ...pioresDias(f)]], sugestoes: ['O que fazer nesse caso?', 'Voltar ao geral']});
}
function espCompara(f, g) {
  const a = medir(linhasE(f)), b = medir(linhasE(g)); if (a.n < 3 || b.n < 3) return {texto: 'Não há casos suficientes para comparar.'};
  const ma = mesesDe(f).length, mb = mesesDe(g).length, nm = [quandoE(f), quandoE(g)].map(s => s.replace(/^(em|de) /, '')), d = b.m - a.m, L = (n, x, y, fmt, dd) => [n, fmt(x), fmt(y), dd];
  const sinal = (v, fmt) => v === 0 ? 'igual' : (v > 0 ? '+' : '−') + fmt(Math.abs(v)), ptos = v => sinal(Math.round(v * 1000) / 10, x => `${nf(x, 1)} ponto${x >= 2 ? 's' : ''}`);
  const cor = CORES.map(c => { const x = medir(linhasE({...f, risco: c})), y = medir(linhasE({...g, risco: c})); return x.n < 3 || y.n < 3 ? [c, 'suprimido', '', '', '', ''] : [c, minu(x.m), minu(y.m), pct(x.ok), pct(y.ok), ptos(y.ok - x.ok)]; });
  return base(f, {texto: Math.abs(d / a.m) < .05 ? `A espera ficou quase igual: ${minu(a.m)} e depois ${minu(b.m)}.` : `A espera ${d > 0 ? 'piorou' : 'melhorou'}: de ${minu(a.m)} para ${minu(b.m)}.`, det: `Comparo ${nm[0]} com ${nm[1]}.`,
    tabs: [['Comparação', ['Medida', nm[0], nm[1], 'Mudança'], [L('Atendimentos por mês', a.n / ma, b.n / mb, nf, sinal(Math.round(b.n / mb) - Math.round(a.n / ma), nf)), L('Espera média', a.m, b.m, minu, sinal(Math.round(d), minu)), L('9 em cada 10 até', a.p90, b.p90, minu, sinal(Math.round(b.p90 - a.p90), minu)), L('Maior espera', a.max, b.max, minu, sinal(b.max - a.max, minu)), L('Dentro do tempo', a.ok, b.ok, pct, ptos(b.ok - a.ok)), L('Passaram do tempo por mês', a.fora / ma, b.fora / mb, nf, sinal(Math.round(b.fora / mb) - Math.round(a.fora / ma), nf))]],
      ['Por cor', ['Cor', `Média, ${nm[0]}`, `Média, ${nm[1]}`, `Dentro, ${nm[0]}`, `Dentro, ${nm[1]}`, 'Mudança'], cor], ['Mês a mês', ...corte('mes', {...f, ini: Math.min(f.ini, g.ini), fim: Math.max(f.fim, g.fim), lista: null})]], sugestoes: ['Por que demora?', 'O que fazer primeiro?']});
}
function espTendencia(f) { const m = mesesDe(todoE()), k = m.at(-3), a = m.at(-4); return espCompara({...f, lista: null, ini: m[0], fim: a}, {...f, lista: null, ini: k, fim: m.at(-1)}); }
function espEtapas(es, f, conto) {
  const as = ACOES.filter(a => a[1].some(i => es.some(e => e.id === i))).sort((a, b) => es.some(e => e.id === b[1][0]) - es.some(e => e.id === a[1][0]) || a[4] - b[4]), proprias = as.length, nomes = es.map(e => e.n.toLowerCase()).join(' e ');
  /* poucas ações próprias: completa com as mais rápidas das outras etapas */
  as.push(...ACOES.filter(a => !as.includes(a) && a[4] <= 15).slice(0, Math.max(0, 8 - as.length)));
  const avisos = [];
  if (es.some(e => ['leves', 'triagem'].includes(e.id))) avisos.push(['Cuidado', 'Quem foi classificado por enfermeiro não pode ser liberado nem mandado a outro local sem consulta médica (Resolução CFM 2.077/2014).']);
  if (es.some(e => e.id === 'leito')) avisos.push(['Quando lotar', 'Sem leito e com superlotação, o plantonista aciona o coordenador de fluxo ou o diretor técnico (Resolução CFM 2.077/2014).']);
  if (es.some(e => e.id === 'evasao')) avisos.push(['Nestes dados', 'Não há registro de quem foi embora sem ser visto. Não vou estimar.']);
  const extra = es.some(e => e.id === 'aviso') ? [['O que dizer em cada momento', ['Momento', 'O que dizer'], FALAS]] : [];
  return base(f, {texto: conto ? `Pelo que você contou, o ponto a atacar é: ${nomes}.` : `Espera ligada a: ${nomes}.`, partes: [...es.map(e => [e.n, `Causa comum: ${e.causa[0].toLowerCase() + e.causa.slice(1)}`, `Para confirmar, meça: ${e.ver[0].toLowerCase() + e.ver.slice(1)}.`]), ...avisos], tabs: [...extra, [proprias < as.length ? `O que fazer: ${proprias === 1 ? 'a primeira é' : `as ${proprias} primeiras são`} deste ponto, as outras ajudam junto` : `O que fazer (${as.length} ações)`, ...tabAcoes(as)], ['Onde isso entra no caminho do paciente', ...tabCausas([...es, ...ETAPAS.filter(e => !es.includes(e))].slice(0, Math.max(5, es.length)))]],
    nota: 'Conhecimento geral de gestão. Estes dados não têm horário por etapa, então a confirmação depende da sua medição.', fim: es.some(e => ['medico', 'chegada', 'triagem', 'recepcao'].includes(e.id)) ? 'Para eu calcular a equipe, diga: quantos chegam por hora no pico, quantos minutos leva cada atendimento e quantas pessoas atendem.' : 'Quer que eu monte o plano só com isso, ou há outro ponto que trava?', sugestoes: ['O que dá para fazer sem contratar?', 'Quais indicadores acompanhar?', 'Quantos médicos eu preciso?']});
}
const FALAS = [['Na chegada', 'Aqui a ordem é pela gravidade, não pela chegada. Em instantes um profissional vai avaliar você.'], ['Depois da triagem', 'Sua cor é esta. O tempo previsto é este. Se piorar, avise na hora.'], ['Quando passar do tempo', 'Passamos do tempo previsto. Vamos avaliar você de novo agora.'], ['Quando chega um caso grave', 'Chegou uma pessoa com risco de vida. A fila vai atrasar, e avisaremos a nova previsão.'], ['Esperando exame', 'Seu exame foi colhido às tantas horas. O resultado costuma sair em tanto tempo.'], ['Esperando leito', 'A internação já foi decidida. O leito está sendo preparado, e você segue sendo cuidado aqui.'], ['Quem quer ir embora', 'Antes de sair, fale com a enfermagem. Explicamos os riscos e quando voltar.']];
function espMedir(f) {
  const r = medir(linhasE(f)), n = pct(r.ok), S = 'sim', N = 'não';
  return base(f, {texto: 'Acompanhe poucos números, todo dia, separados por cor e por turno.', tab: [['Indicador', 'Como calcular', 'Referência', 'Quando olhar', 'Quem', 'Tem nestes dados'], [
    ['Dentro do tempo por cor', 'Atendidos no tempo da cor ÷ atendidos', 'Proposta: 95%', 'Todo dia', 'Emergência', `${S}: ${n}`], ['Espera média', 'Soma dos minutos ÷ atendimentos', 'Comparar com a própria série', 'Toda semana', 'Emergência', `${S}: ${minu(r.m)}`], ['Espera de 9 em cada 10', 'Percentil 90 dos minutos', 'Menor que o tempo da cor', 'Toda semana', 'Emergência', `${S}: ${minu(r.p90)}`],
    ['Chegada até a triagem', 'Hora da triagem menos a da chegada', 'Tender a zero (CFM 2.077/2014)', 'Todo dia', 'Enfermagem', N], ['Reclassificação no prazo', 'Reavaliados ÷ quem passou do tempo', 'Todos', 'Todo turno', 'Enfermagem', N], ['Saída sem atendimento', 'Saíram sem ser vistos ÷ chegadas', 'Comparar com a própria série', 'Toda semana', 'Recepção', N], ['Porta-ECG na dor no peito', 'Hora do eletro menos a da chegada', 'Até 10 min', 'Todo caso', 'Enfermagem', N], ['Pedido até o laudo', 'Hora do laudo lido menos a do pedido', 'Definir por exame', 'Toda semana', 'Laboratório e imagem', N], ['Decisão até subir ao leito', 'Hora da subida menos a da decisão', 'Definir meta interna', 'Todo dia', 'NIR', N], ['Pacientes por hora por médico', 'Atendidos ÷ horas de médico', 'Planejar com até 3 (CFM 2.077/2014)', 'Todo mês', 'Coordenação médica', N], ['Retorno em 72 horas', 'Voltaram em 72 h ÷ altas', 'Comparar com a própria série', 'Todo mês', 'Qualidade', N], ['Reclamação por espera', 'Reclamações ÷ mil atendimentos', 'Comparar com a própria série', 'Todo mês', 'Ouvidoria', N]]], extras: [['Metas por cor', ...tabMetas(semLinhas(f, 'risco'))]], sugestoes: ['Quais dados eu preciso coletar?', 'O que fazer primeiro?']});
}
function espRiscos(f) {
  const l = linhasE(semLinhas(f, 'risco'));
  return base(f, {texto: 'O maior risco é o paciente grave que espera como se fosse leve.', tabs: [['Quem passou muito do tempo', ['Cor', 'Tempo máximo', 'Passaram do tempo', 'Passaram do dobro', 'Maior espera'], CORES.slice(1).map(c => { const x = l.filter(y => y[5] === c), m = ESPERA_MAX[c], a = x.filter(y => y[6] > m).length, b = x.filter(y => y[6] > 2 * m).length; return [c, limMin(m), nf(a), b && b < 3 ? 'menos de 3' : nf(b), x.length > 2 ? minu(Math.max(...x.map(y => y[6]))) : '']; })],
    ['Riscos e proteção', ['Risco', 'Como aparece', 'Proteção', 'Quem'], [['Piora na sala de espera', 'Dor, falta de ar, sonolência, pele fria', 'Reavaliar por horário e à vista da equipe', 'Enfermagem'], ['Infarto, AVC ou sepse na fila', 'Sinal de alerta não reconhecido', 'Perguntas-chave na chegada e acionamento único', 'Recepção e enfermagem'], ['Saída sem consulta', 'Cadeira vazia ao chamar', 'Informar o tempo e ligar no dia seguinte', 'Enfermagem'], ['Classificação errada', 'Cor muda na consulta', 'Auditar amostra toda semana', 'Enfermagem e médicos'], ['Erro por pressa', 'Troca de paciente, remédio ou exame', 'Dois identificadores sempre', 'Todos'], ['Infecção na espera', 'Sala cheia, tosse sem máscara', 'Máscara e área separada', 'Controle de infecção'], ['Agressão à equipe', 'Espera sem informação', 'Previsão atualizada e botão de alerta', 'Segurança'], ['Cansaço da equipe', 'Plantão sem pausa', 'Pausa coberta e escala pelo pico', 'Coordenação']]]],
    nota: 'Em piora ou sinal de gravidade, o paciente é avaliado na hora, sem depender da cor anterior. Conhecimento geral de gestão; valide com a equipe.', sugestoes: ['O que fazer com o laranja?', 'O que dizer ao paciente?']});
}
function espColetar(f) {
  return base(f, {texto: 'Estes dados não têm hora de chegada, turno nem horário por etapa. Com uma semana de coleta, já dá para achar o gargalo.', tabs: [['O que anotar por paciente', ['Dado que não existe aqui', 'Para que serve'], FALTAM], ['Modelo de contagem por faixa', ['Faixa', 'Chegadas', 'Médicos', 'Enfermeiros', 'Maior espera'], ['0h às 4h', '4h às 7h', '7h às 10h', '10h às 13h', '13h às 16h', '16h às 19h', '19h às 22h', '22h às 24h'].map(x => [x, 'anotar', 'anotar', 'anotar', 'anotar'])]], partes: [['Enquanto isso', 'Posso separar por cor, mês, dia da semana, convênio e diagnóstico.']], fim: 'Se você sabe o movimento, escreva: "chegam 12 por hora, 15 minutos cada, 3 médicos".', nota: '', sugestoes: ['Espera por dia da semana', 'Quantos médicos eu preciso?']});
}
function espAcima(min, f) {
  const l = linhasE(f), n = l.filter(x => x[6] > min).length, s = v => v && v < 3 ? 'menos de 3' : nf(v);
  return base(f, {texto: `${s(n)} de ${nf(l.length)} atendimentos${ondeE(f)} esperaram mais de ${nf(min)} min ${quandoE(f)}, ou ${pct(razao(n, l.length))}.`, tab: [['Cor', 'Atendimentos', `Mais de ${nf(min)} min`, 'Parte'], CORES.filter(c => !f.risco || f.risco === c).map(c => { const x = l.filter(y => y[5] === c), a = x.filter(y => y[6] > min).length; return [c, nf(x.length), s(a), a && a < 3 ? 'suprimido' : pct(razao(a, x.length))]; })],
    extras: [['Outros cortes', ['Esperaram mais de', 'Atendimentos', 'Parte'], [10, 30, 60, 90, 120, 180, 240].map(m => { const a = l.filter(x => x[6] > m).length; return [`${m} min`, s(a), a && a < 3 ? 'suprimido' : pct(razao(a, l.length))]; })]], sugestoes: ['Espera por cor', 'O que fazer primeiro?']});
}
/* simulação de médicos com os números que a pessoa informou */
const NUMERO = {um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, quinze: 15, vinte: 20, trinta: 30};
const comDigitos = q => q.split(' ').map((p, i, a) => NUMERO[p] && /^(medic\w+|minutos?|min|pacientes?|pessoas?|por|mais|plantonistas?)$/.test(a[i + 1] || '') ? NUMERO[p] : p).join(' ');
function lerSim(qn, sim) {
  const q = comDigitos(qn), s = {...sim}, g = r => (q.match(r) || [])[1];
  const l = g(/\b(\d+(?:d\d+)?) (?:[a-z]+ )?(?:por|a cada|na|cada) hora\b/), m = g(/\b(\d+(?:d\d+)?) ?(?:minutos?|min)\b/), mais = g(/\bmais (\d+) (?:medic|plantonista)/), menos = g(/\bmenos (\d+) (?:medic|plantonista)/), c = mais || menos ? null : g(/\b(\d+) (?:medic|plantonista)/);
  let mudou = false; const poe = (k, v) => { if (v != null && numDe(v) > 0) { s[k] = numDe(v); mudou = true; } };
  poe('l', l); poe('m', m); poe('c', c); if (s.c && mais) { s.c += +mais; mudou = true; } if (s.c > 1 && menos) { s.c -= Math.min(+menos, s.c - 1); mudou = true; }
  return {s, mudou, mais: +mais || 0};
}
function espSim(s) {
  const falta = [!s.l && 'quantos pacientes chegam por hora no pico', !s.m && 'quantos minutos o médico leva em cada atendimento', !s.c && 'quantos médicos atendem ao mesmo tempo'].filter(Boolean), sei = [s.l && `${nx(s.l)} por hora`, s.m && `${nx(s.m)} minutos cada`, s.c && `${nf(s.c)} ${s.c === 1 ? 'médico' : 'médicos'}`].filter(Boolean);
  if (!s.l || !s.m) return {texto: `Para calcular, preciso saber ${falta.join(' e ').replace(/ e (?=.* e )/g, ', ')}.`, det: sei.length ? `Já anotei: ${sei.join(', ')}.` : 'Estes dados não trazem a hora de chegada, então uso os números que você informar.',
    tabs: [['Exemplo: consulta de 20 minutos, referência de 3 por hora', ['Chegadas por hora', 'Mínimo de médicos', 'Médicos para esperar até 15 min', 'Espera média'], [3, 6, 9, 12, 15, 18, 24, 30].map(l => { let c = Math.floor(l * 20 / 60) + 1; while (esperaFila(l, 20, c) > 15) c++; return [String(l), String(Math.ceil(l / 3)), String(c), minu(esperaFila(l, 20, c))]; })]], fim: 'Pode responder aos poucos, por exemplo: "chegam 12 por hora".', nota: 'Referência de até 3 pacientes por hora por médico: Resolução CFM 2.077/2014, base de planejamento. Fila: modelo Erlang C.', sugestoes: ['Chegam 12 por hora, 15 minutos cada, 3 médicos']};
  if (s.l > 300 || s.m > 240 || (s.c || 0) > 200) return {texto: 'Número alto demais para esta conta. Confira os valores.', limpar: true};
  const a = s.l * s.m / 60, min = Math.floor(a) + 1, W = (l, m, c) => esperaFila(l, m, c), txt = w => w === Infinity ? 'a fila só cresce' : w < 1 ? 'menos de 1 min' : minu(w);
  const passa = (c, t) => { const w = W(s.l, s.m, c); if (w === Infinity) return '100%'; const pw = w * (c - a) / s.m; return pct(pw * Math.exp(-(c - a) * t / s.m)); };
  let bom = min; while (W(s.l, s.m, bom) > 10) bom++;
  const c = s.c || bom, w = W(s.l, s.m, c), de = Math.max(1, Math.min(min - 1, c - 1)), ate = Math.min(Math.max(bom + 2, c + 2), de + 11), hoje = x => x === s.c ? `${x} (hoje)` : x === bom ? `${x} (sugerido)` : String(x);
  const cen = (n, l, m) => [n, `${nx(l)} por hora, ${nx(m)} min`, txt(W(l, m, c))];
  return {texto: s.c ? w === Infinity ? `Com ${nf(s.c)} ${s.c === 1 ? 'médico' : 'médicos'} a fila só cresce: chega mais gente do que a equipe consegue atender.` : `Com ${nf(s.c)} ${s.c === 1 ? 'médico' : 'médicos'}, a espera média fica perto de ${txt(w).replace('menos', 'menos')}.` : `Para esperar até 10 minutos em média, são ${nf(bom)} médicos ao mesmo tempo.`,
    det: `${nx(s.l)} chegadas por hora, ${nx(s.m)} minutos cada. ${s.c && s.c < bom ? `Para baixar a até 10 minutos, seriam ${nf(bom)} ao mesmo tempo.` : ''}`, tabs: [['Quantidade de médicos', ['Médicos', 'Tempo ocupado', 'Espera média', 'Esperam mais de 30 min', 'Esperam mais de 60 min'], Array.from({length: ate - de + 1}, (_, i) => de + i).map(x => [hoje(x), x <= a ? '100%' : pct(a / x), txt(W(s.l, s.m, x)), passa(x, 30), passa(x, 60)])],
      [`Se algo mudar, com ${nf(c)} ${c === 1 ? 'médico' : 'médicos'}`, ['Mudança', 'Movimento', 'Espera média'], [cen('Como está', s.l, s.m), cen('Chegam 20% a mais', s.l * 1.2, s.m), cen('Chegam 10% a mais', s.l * 1.1, s.m), cen('Chegam 10% a menos', s.l * .9, s.m), cen('Chegam 20% a menos', s.l * .8, s.m), cen('Atendimento 2 min mais curto', s.l, Math.max(1, s.m - 2)), cen('Atendimento 5 min mais curto', s.l, Math.max(1, s.m - 5)), cen('Atendimento 5 min mais longo', s.l, s.m + 5)]]],
    partes: [['Conferir com a norma', `Com até 3 pacientes por hora por médico, seriam ${nf(Math.ceil(s.l / 3))} médicos (Resolução CFM 2.077/2014, base de planejamento). A sala vermelha precisa de médico exclusivo, fora desta conta.`], ...(s.c && s.c < min ? [['Agora', 'Reforce no pico e tire do médico o que não é consulta: retorno de exame, papel e busca de leito. Encurtar a consulta à força não é solução.']] : [])],
    nota: 'Modelo de fila Erlang C: chegadas ao acaso, uma fila só, ninguém desiste. Não separa por cor e não inclui pausa. Use como estimativa.', fim: 'Mude um número por vez: "e com 1 médico a mais?", "e se chegarem 20 por hora?".', sugestoes: ['E com mais 1 médico?', 'O que dá para fazer sem contratar?', 'Voltar ao geral']};
}
const PODE = [['Entender', 'Por que demora? Quem espera mais? Melhorou ou piorou?'], ['Separar', 'Por cor, mês, dia da semana, convênio ou diagnóstico'], ['Filtrar', 'E no laranja? E na segunda? E em julho? E no SUS?'], ['Contar', 'Quantos esperaram mais de 2 horas?'], ['Agir', 'O que fazer primeiro? E sem contratar? O que a recepção faz?'], ['Contar sua situação', 'À noite só tenho 1 médico. O laudo demora. Falta leito.'], ['Calcular equipe', 'Chegam 12 por hora, 15 minutos cada, 3 médicos'], ['Acompanhar', 'Quais indicadores? Quais metas? Quais riscos?'], ['Falar com o paciente', 'O que dizer a quem espera?'], ['Comparar', 'Compare março e maio']];
const espMenu = t => ({texto: t, tab: [['Você pode', 'Escreva assim'], PODE], sugestoes: ['Por que demora?', 'O que fazer primeiro?', 'E no laranja?', 'Sair deste assunto']});

const etapasDe = q => ETAPAS.filter(e => e.re.test(q)).slice(0, 3);
const FALA_ESPERA = /\b(esper(a|as|ar|am|ando|aram|ou)|demor\w+|filas?)\b/;
/* outro tipo de espera ou outro assunto: segue o caminho normal */
const IRMAS = /^(Espera longa|Superlotação|Fila na recepção|Exame com laudo|Reclamação|Violência|Sistema fora)/;
const OUTRA_FILA = /\b(uti|cirurgi\w+|transplante|consulta eletiva|ambulatorio|lista de espera|fila da recepcao|fila na recepcao)\b/;
function conversar(pergunta) {
  const q = corrigir(limpo(pergunta)).replace(/\bfeira\b/g, ' ').replace(/\s+/g, ' ').trim(), qn = comNumeros(pergunta), eu = tema && tema.id === 'espera', fala = FALA_ESPERA.test(q), palavras = q.split(' ').length;
  if (tema && /\b(sair (deste|desse|do) (assunto|tema)|mudar de assunto|outro assunto|encerrar assunto)\b/.test(q)) { tema = null; ctx = null; return {texto: 'Pronto, saímos do assunto. Pode perguntar sobre outra coisa.', sugestoes: EXEMPLOS.slice(0, 4)}; }
  if (tema && tema.id === 'solucao' && !fala) { const r = continuarSolucao(q, palavras); if (r) return r; }
  if (!eu && (!fala || OUTRA_FILA.test(q)) && !(/\bmedic/.test(q) && /\bhora\b/.test(q) && /\bmin/.test(q))) return null;
  if (/\b(doses?|posologia|mg|precos?|cid|sigtap|tuss|protocolos?|diretriz\w*|artigos?|livros?|normas?|biblioteca|tudo sobre|o que e|o que sao|cargo|diretor\w*|conexoes)\b/.test(q) && !(fala && !/\b(doses?|cid|cargo|diretor\w*)\b/.test(q) && QUER_ESPERA.test(q))) return null;
  if (/\bpor (unidade|setor|sexo|idade|item)\b|\bcomo\b.*\bcalcul/.test(q)) return null;
  const lido = lerSim(qn, {}).s, conta = lido.l && lido.m && /\bmedic/.test(q);
  if (eu && !fala && (OUTRA_FILA.test(q) || casar(q, 'solucoes').some(c => !IRMAS.test(c.x.problema)))) return null;
  const outro = IND.find(i => i.id !== 'espera' && i.id !== 'atendimentos' && !(eu && i.id === 'saidas' && !/\b(altas?|saidas?)\b/.test(q)) && i.re.test(q)); if (outro && !fala && !etapasDe(q).length && !/\b(quant\w+ cust\w+|qual o custo|custo disso|sem custo)\b/.test(q)) return null;
  if (!eu && outro && !/\bpronto\b/.test(q) && !/\b(tempo de espera|espera)\b/.test(q)) return null;
  /* fila de atendentes: a conta que já existia continua valendo */
  if (/\b(atendentes?|recepcionistas?|guiches?)\b/.test(q) && /\d/.test(q)) return null;
  /* pergunta inteira recomeça sem filtro; continuação e divisão mantêm */
  const novo = !eu, f0 = eu && !(fala && !/^e\b/.test(q) && !/\bpor \w+|\bquantos\b/.test(q)) ? tema.f : todoE(), sim0 = eu ? tema.sim : {}; let f = {...f0};
  const fica = (r, g = f, sim = sim0) => { if (r.limpar) sim = {}; tema = {id: 'espera', f: g, sim}; ctx = {ind: indic('espera'), f: {ini: g.ini, fim: g.fim}, nomes: {}, lista: null}; return r; };
  if (/\b(voltar ao geral|no geral|geral|limpar filtros?|todas as cores|todos os casos)\b/.test(q)) { f = todoE(); return fica(espSolucao(f), f, sim0); }
  /* conta de equipe */
  const {s, mudou, mais} = lerSim(qn, sim0), temporal = /\b(mais|menos|acima|passou|passaram) de \d+/.test(qn);
  if (!temporal && (conta || mudou || (mais && !sim0.c)) && (eu || s.l || s.c) && (/\bmedic\w+|\bhora\b|\bplantonista/.test(q) || sim0.l || sim0.c || sim0.m)) {
    if (s.l && s.m) return fica(espSim(s), f, s);
    /* contou só uma parte: responde ao relato e pede o resto */
    const r = espEtapas([etapa(s.l ? 'chegada' : 'medico')], f, true), p = espSim(s); if (/\bnoite|madrugada|noturno/.test(q)) r.partes.push(['À noite', 'Combine quem cobre a sala vermelha quando o médico é chamado, deixe exame e retorno sob protocolo e tenha sobreaviso definido por escrito.']);
    return fica({...r, det: p.texto + ' ' + p.det, fim: p.fim}, f, s);
  }
  if (/\b(quant[oa]s medic\w+|mais (um |uma |\d+ )?medic\w+|dimension\w+|simul\w+|contratar (mais )?medic\w+)\b/.test(q)) return fica(espSim(s), f, s);
  /* "mais de 2 horas" */
  const t = comDigitos(qn).match(/\b(?:mais|acima|passou|passaram|alem) de (\d+(?:d\d+)?) ?(horas?|h|minutos?|min)\b/) || q.match(/\b(?:mais|acima) de (uma|duas|tres|quatro) (horas?)\b/);
  /* filtros novos */
  const p = periodo_(q); if (p && p.erro) return fica({texto: p.erro}, f0);
  const cores = CORES.filter(c => new RegExp(`\\b${limpo(c)}\\b`).test(q)), dia = SEMANA.find(d => new RegExp(`\\b${limpo(d)}s?\\b`).test(q)), conv = achar(q, 'dim_convenio', 1), cit = casar(q, 'doencas')[0]; let algo = false;
  if (cit) { const c = cidsDe(cit.x); if (!c.length) return fala || /^e\b/.test(q) ? fica({texto: `Não há casos de ${cit.x.nome.toLowerCase()} nestes dados.`}, f0) : null; f.doenca = c.map(l => l[0]); f.nomeDoenca = cit.x.nome.toLowerCase(); algo = true; }
  if (cores.length === 1) { f.risco = cores[0]; algo = true; } if (dia) { f.dia = dia; algo = true; } if (conv.length === 1) { f.convenio = conv[0].id; algo = true; }
  if (p) { f.ini = p.ini; f.fim = p.fim; f.lista = p.lista && p.lista.length > 1 ? p.lista : null; algo = true; }
  if (t) return fica(espAcima((NUMERO[t[1]] || numDe(t[1])) * (/^h/.test(t[2]) ? 60 : 1), f), f);
  if (p && p.lista && p.lista.length === 2) { const g = m => ({...f, lista: null, ini: m, fim: m}); return fica(espCompara(g(p.lista[0]), g(p.lista[1])), {...f, lista: null, ini: f0.ini, fim: f0.fim}); }
  if (/\b(melhor(ou|ando)|pior(ou|ando)|tendencia|evolu\w+|aument(ou|ando)|subi(u|ndo)|caiu|caindo|ultimos meses)\b/.test(q)) return fica(espTendencia(f), f);
  const k = /\b(por|cada) (cor|cores|risco|classificacao)\b|\bquais cores|\bque cor\b|\bqual cor\b/.test(q) ? 'cor' : /\b(por|cada|qual|que) dia\b|\bdias? da semana\b|\bqual o (pior|melhor) dia/.test(q) ? 'dia' : DIMS.mes.test(q) ? 'mes' : /\b(por|cada|qual|que) (convenio|operadora|plano)\b/.test(q) ? 'convenio' : /\b(por|cada|qual|que) (doenca|diagnostico)\b/.test(q) ? 'doenca' : null;
  if (/\bpiores dias\b/.test(q)) return fica(base(f, {texto: `Os 10 dias com maior espera média${ondeE(f)} ${quandoE(f)}.`, tab: pioresDias(f), nota: `Só dias com 5 atendimentos ou mais. ${notaE()}`, sugestoes: ['Espera por dia da semana', 'Por que demora?']}));
  if (k) return fica(espCorte(k, f, q), f);
  if (/\b(quem espera (mais|menos)|grupos?)\b/.test(q)) return fica(espCorte('cor', f, q), f);
  if (/\b(por que|porque|causas?|motivos?|razao|gargalos?|culpa|explica)\b/.test(q)) return fica(espCausas(f), f);
  if (/\b(hora|horas|horario\w*|colet\w+|dados (eu )?(preciso|faltam))\b/.test(q)) return fica(espColetar(f), f);
  if (!cores.length && /\b(riscos?|perig\w+|grave|graves|gravidade|segur\w+|morr\w+|piorar)\b/.test(q)) return fica(espRiscos(f), f);
  if (/\b(indicador\w*|medir|acompanh\w+|monitor\w+|painel|kpi)\b/.test(q)) return fica(espMedir(f), f);
  if (/\b(metas?|ideal|aceitavel|limite|referencia|normal|tempo maximo|correto)\b/.test(q)) { const b = medir(linhasE(f)); return fica(base(f, {texto: `O tempo máximo depende da cor. Hoje, ${pct(b.ok)} dos atendimentos${ondeE(f)} ficam dentro dele.`, partes: [['Norma', CFM, 'O azul do Manchester vai até 240 min. Pela norma do CFM, use 120 min como teto também para o azul.']], tabs: [['Situação por cor', ...tabCor(f)], ['Metas propostas', ...tabMetas(f)]], sugestoes: ['O que fazer primeiro?', 'Quais indicadores acompanhar?']}), f); }
  const es = etapasDe(q), acao = PEDE_ACAO.test(q);
  if (/\b(noite|noturno|madrugada|manha|tarde|turnos?|pico)\b/.test(q) && !es.length && !acao) { const r = espEtapas([etapa('chegada'), etapa('medico')], f, true); return fica({...r, det: 'Estes dados não têm hora nem turno, então não consigo mostrar esse horário em números.'}, f); }
  if (/\b(sem (contratar|custo|gastar|dinheiro|investi\w+)|barat\w+|cust\w+|orcamento|investimento|primeir\w+|comec\w+|priorida\w+|prazos?|quem (faz|deve|cuida|resolve|participa)|plano|rapid\w+)\b/.test(q)) return fica(espPlano(q, f), f);
  if (es.length) return fica(espEtapas(es, f, !acao && !/^(e|o que|quais?) /.test(q)), f);
  if (acao && !novo && f.risco) return fica(espPlano(q, f), f);
  if (acao || /\b(analis\w+|solucao|solucoes|resumo|situacao|detalh\w+|tudo|falar|conversar|explique|complet\w+)\b/.test(q)) return fica(espSolucao(f), f);
  if (algo && (fala || /^e\b/.test(q) || palavras <= 6)) return fica(espFiltro(f), f);
  if (/^(e )?(mais|continue|continua|fale mais|fala mais|mais detalhes|quero saber mais|sim|ok|certo|e ai|e agora)$/.test(q)) return fica(espMenu('Vamos seguir na espera. Escolha um caminho ou conte o que acontece aí.'), f0);
  if (fala) return fica(espSolucao(f), f);
  return null;
}
const QUER_ESPERA = /\b(por que|causas?|solucao|solucoes|diminu\w+|reduz\w+|melhor\w+|espera no pronto)\b/, PEDE_ACAO = /\b(o que (eu )?(devo |posso |da para |dá para )?(fazer|faz|resolve)|como (diminu\w+|reduz\w+|melhor\w+|resolv\w+|acab\w+|baix\w+|evit\w+)|diminu\w+|reduz\w+|melhorar|resolver|solucao|solucoes|acoes|acao|sugest\w+|recomend\w+|fazer|ajud\w+)\b/;

/* qualquer outro problema da base também aceita continuação curta */
function indicadoresDe(x) { return lista(x.medir.replace(/, /g, '|')).map(m => { const i = SABER.indicadores.find(y => [y.nome, ...lista(y.sinonimos)].some(n => sing(limpo(n)) === sing(limpo(m)))) || (casar(limpo(m), 'indicadores')[0] || {}).x; return [m, i ? i.formula : 'definir com a equipe', i ? i.referencia : 'comparar com a própria série', i ? i.o_que_fazer : 'rever as ações acima']; }); }
const frases = s => s.split(/\.\s+/).map(p => p.replace(/\.$/, '').trim()).filter(Boolean);
const tabFazer = x => [['Nº', 'Ação', 'Quem participa', 'Prazo'], frases(x.o_que_fazer).map((a, i) => [String(i + 1), a, x.equipe, x.prazo])], tabMedir = x => [['Indicador', 'Como calcular', 'Referência', 'Se estiver ruim'], indicadoresDe(x)];
const itens = s => s.replace(/\.$/, '').split(/, | e (?=[^,]*$)/).map(p => p.trim()).filter(Boolean).map(p => p[0].toUpperCase() + p.slice(1));
const tabCausa = x => { const a = itens(x.causas), b = itens(x.o_que_analisar); return [['Causa comum', 'O que analisar'], Array.from({length: Math.max(a.length, b.length)}, (_, i) => [a[i] || '', b[i] || ''])]; };
function continuarSolucao(q, palavras) {
  const x = tema.x; if (palavras > 7 || IND.some(i => i.re.test(q)) || ['doencas', 'solucoes', 'exames', 'cirurgias', 'cargos', 'especialidades', 'imagens'].some(t => casar(q, t).length)) return null;
  const s = ['Quais são as causas?', 'O que fazer?', 'Como medir?', 'Sair deste assunto'], nota = 'Conhecimento geral de gestão. Adapte ao hospital.', r = (texto, tab) => ({texto: `${x.problema}: ${texto}`, tab, nota, sugestoes: s});
  if (/\b(por que|porque|causas?|motivos?|analisar)\b/.test(q)) return r('causas e o que analisar', tabCausa(x));
  if (/\b(medir|indicador\w*|metas?|acompanhar|referencia)\b/.test(q)) return r('o que acompanhar', tabMedir(x));
  if (/\b(quem|equipe|prazos?|quanto tempo|o que fazer|como resolver|acoes|acao|plano|primeiro|comecar)\b/.test(q)) return r('o que fazer, quem e em quanto tempo', tabFazer(x));
  return null;
}
/* faixa acima da caixa de pergunta: mostra o assunto e deixa sair dele */
function mostrarTema() {
  const a = $('assunto'), t = tema && (tema.id === 'espera' ? 'Tempo de espera' + ondeE(tema.f) : tema.x.problema); a.hidden = !t; if (!t) { $('pergunta').placeholder = 'Ex.: como diminuir o tempo de espera'; return; }
  a.replaceChildren(el('span', {}, 'Assunto: ', el('strong', {}, t)), el('button', {type: 'button', className: 'acao', onclick: () => { tema = null; ctx = null; mostrarTema(); $('pergunta').focus(); }}, 'Sair do assunto'));
  $('pergunta').placeholder = tema.id === 'espera' ? 'Continue: e na segunda? por que demora?' : 'Continue: quais as causas? como medir?';
}
