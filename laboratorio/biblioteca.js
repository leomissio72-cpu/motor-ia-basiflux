/* biblioteca: busca com citação nos documentos em texto completo. Só copia trechos, não interpreta. */
const PASTAS = {'protocolos-hospitalares': 'Protocolos hospitalares', 'protocolos-sus': 'Protocolos do SUS', 'seguranca-e-infeccao': 'Segurança e infecção', 'manuais-ministerio': 'Manuais do Ministério', 'oms-e-opas': 'OMS e OPAS', normas: 'Normas CFM e Cofen', livros: 'Livros', artigos: 'Artigos', novos: 'Adicionados por você'};
const VAZIAS_B = new Set('que com para por uma uns umas dos das nos nas num numa pelo pela pelos pelas aos seu sua seus suas este esta estes estas esse essa isso isto aquele aquela como mais mas nao sem sob sobre entre ate quando onde qual quais quem ser sao foi era ter tem foram sido pode podem deve devem the and for with was were are from this that not have has been than ainda tambem ja muito cada todo toda todos todas outro outra outros outras'.split(' '));
const PEDE = /\b(bibliotecas?|diretriz(es)?|protocolos?|pcdt|artigos?|livros?|manua(l|is)|estudos?|evidencias?|normas?|resoluc(ao|oes)|portarias?|literatura|apostilas?|guias?|fluxos?|fluxogramas?|pesquis(e|ar|a)|procur(e|ar)|documentos?|cfm|cofen|anvisa|oms|opas)\b/;
const FRACAS = /\b(biblioteca|diretriz(es)?|protocolos?|pcdt|artigos?|livros?|manua(l|is)|estudos?|evidencias?|literatura|apostilas?|guias?|fluxos?|fluxogramas?|pesquis(e|ar|a)|procur(e|ar)|documentos?|diz(em)?|fala(m)?|me|mostre|mostrar|quero|saber|existe(m)?|voce|clinic[oa]s? de|o que|sus)\b/g;
const PERGUNTA = /\b(como|qual|quais|quando|quem|segundo|conforme|existe|tratar|fazer|decide|usad[ao]|o que e|o que sao|para que serve|norma do|cofen|cfm|anvisa|oms|opas|ministerio)\b/g;
const PASTA_DE = [[/\bartigos?|estudos?\b/, 'artigos'], [/\blivros?|apostilas?\b/, 'livros'], [/\b(pcdt|protocolos? do sus)\b/, 'protocolos-sus'], [/\b(cfm|cofen|resoluc(ao|oes))\b/, 'normas'], [/\b(oms|opas)\b/, 'oms-e-opas'], [/\banvisa\b/, 'seguranca-e-infeccao']];
/* mesma regra de plural de biblioteca/montar.py: mude as duas juntas */
const raizB = p => { for (const [a, b] of [['oes', 'ao'], ['aes', 'ao'], ['ais', 'al'], ['eis', 'el'], ['ns', 'm'], ['res', 'r'], ['zes', 'z']]) if (p.length > 4 && p.endsWith(a)) return p.slice(0, -a.length) + b; return p.length > 3 && p.endsWith('s') && !p.endsWith('ss') ? p.slice(0, -1) : p; };
const termosB = t => (t.replace(/\bIA\b|\bia\b/g, 'inteligência artificial').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z][a-z0-9]{2,23}|[a-z]\d/g) || []).filter(p => !VAZIAS_B.has(p)).map(raizB);
const guardaB = new Map();
function pegaB(u, json) {
  if (location.protocol === 'file:') return Promise.reject(Error('ela só abre no site publicado'));
  if (!guardaB.has(u)) guardaB.set(u, fetch(`biblioteca/${u}`).then(r => { if (r.status === 404 && json) return {}; if (!r.ok) throw Error(`${u} respondeu ${r.status}`); return json ? r.json() : r.text(); }).catch(e => { guardaB.delete(u); throw e; }));
  return guardaB.get(u);
}
const urlTexto = d => `https://github.com/${CARGA.conexoes.repositorio}/blob/${CARGA.conexoes.branch}/${CARGA.conexoes.pasta}/biblioteca/${d}.md`;
const DOSE = /\d\s*(mg|mcg|µg|μg|ui|u|ml|g|meq)\s*\/\s*(kg|dia|dose|h|hora|min|m²|m2)\b|\d\s*(mg|mcg|µg|μg|ui|ml|meq|miligramas?|microgramas?|mililitros?|unidades? internaciona\w+|gotas?|ampolas?|comprimidos?|c[áa]psulas?|jatos?|puffs?|frascos?)\b(?!\s*\/\s*d?l\b)|(mg|mcg|µg|μg|ui|ml|meq)\s*\/\s*kg|equipot|equianalg|vezes mais potente|\d\s*(g|gramas?|u|unidades)\b.{0,25}\b(ev|iv|vo|im|sc|dia|horas|h|insulina|\d+\s*\/\s*\d+)\b/i;
/* frases que orientam valem mais que frases de passagem */
const DEFINE = /\b(recomenda|deve(m|rá|rão)?|consiste|é defini|caracteriza|objetivo|indicad[oa]|critérios|medidas|prevenção)\b/i;
const RUIM = p => (p.match(/\b[A-Z]{2,}[A-Za-z]* ?[-–:] ?[A-Z][a-zà-ú]/g) || []).length > 3 || /et al\.?[,;. ].*\d{4}|doi[:. ]|Dispon[ií]vel em|\d{4};\s?\d+|\.{5}|https?:|www\.|Nada a ser declarado|Declaração financeira|CONSIDERANDO|\bCRM\b|\bLista de siglas\b|autoriza(do|ção).{0,40}reprodu|\bCEP\b/i.test(p) || (p.match(/\b[A-Z]\d{2}(\.\d)?\b/g) || []).length > 2 || (p.match(/ [-–•] |:/g) || []).length > p.length / 60 || (p.match(/\d/g) || []).length > p.length * .16 || (p.match(/[a-zà-ú]/g) || []).length < p.length * .6;

/* melhor trecho de um documento para os termos pedidos */
function trechosDe(texto, pesos) {
  const total = [...pesos.values()].reduce((a, b) => a + b, 0), achou = []; let pag = '', temDose = false;
  const ps = []; for (const b of texto.slice(texto.indexOf('---\n', 4) + 4).split('\n\n')) {
    const p = b.trim(), m = p.match(/^## Página (\d+)/); if (m) { pag = m[1]; continue; } if (!p) continue;
    const u = ps.at(-1); if (u && u.pag === pag && u.t.length < 320 && !p.startsWith('#')) u.t += ' ' + p; else ps.push({t: p.replace(/^#+ /, '').trim(), pag});
  }
  ps.forEach((p, i) => {
    if (p.t.length < 90) return;
    const c = new Map(); for (const t of termosB(p.t)) if (pesos.has(t)) c.set(t, (c.get(t) || 0) + 1); if (!c.size) return;
    let s = 0, cob = 0; for (const [t, n] of c) { s += pesos.get(t) * Math.min(n, 3) / (Math.min(n, 3) + .8); cob += pesos.get(t); }
    s *= (cob / total) ** 1.5 * (DEFINE.test(p.t) ? 1.25 : 1) * (p.t.length > 1500 ? .8 : 1) * (1 + .15 * Math.max(0, 1 - i / ps.length)); if (RUIM(p.t)) return; if (DOSE.test(p.t)) { temDose = true; return; }
    achou.push({s, cob: cob / total, ...p});
  });
  return {melhores: achou.sort((a, b) => b.s - a.s).slice(0, 2), temDose};
}
/* corta em frase inteira, ao redor de onde os termos aparecem */
function recorte(t, pesos, max = 620) {
  if (t.length <= max) return t; const fr = t.match(/[^.!?]+[.!?]+(?=\s|$)|[^.!?]+$/g) || [t], v = fr.map(f => termosB(f).reduce((a, x) => a + (pesos.get(x) || 0), 0)); let i = v.indexOf(Math.max(...v)), j = i, r = fr[i];
  while (true) { if (j + 1 < fr.length && r.length + fr[j + 1].length <= max) r += fr[++j]; else if (i > 0 && r.length + fr[i - 1].length <= max) r = fr[--i] + r; else break; }
  r = r.trim(); if (r.length > max + 80) r = r.slice(0, max).replace(/\s\S*$/, '') + '…'; return (i ? '… ' : '') + r;
}
/* documento de um público específico só vem primeiro quando a pergunta fala dele */
const PUBLICO = /\b(pediatri\w*|crianca\w*|adolescente\w*|obstetric\w*|gestant\w*|gravidez|puerper\w*|neonat\w*|recem|rn|transplante\w*)\b/;
async function buscarBiblioteca({q, pasta, minimo, oficial}) {
  const cat = await pegaB('catalogo.json', 1); if (!cat.docs) throw Error('o catálogo da biblioteca não foi encontrado');
  const util = limpo(q).replace(PERGUNTA, ' '), ts = [...new Set(termosB(termosB(util).length ? util : q))].slice(0, 9), vazio = {vazio: true, texto: `Não achei nada na biblioteca sobre “${q}”.`, det: 'Tente palavras mais simples ou abra a aba Biblioteca para ver a lista.'}; if (!ts.length) return vazio;
  const N = cat.unidades.length, U = new Float64Array(N), cob = new Float64Array(N), pesos = new Map(), bonus = new Map(), exato = new Map();
  const lst = await Promise.all(ts.map(async t => (await pegaB(`busca/${cat.partidas.includes(t.slice(0, 2)) ? t.slice(0, 3) : t.slice(0, 2)}.json`, 1))[t]));
  ts.forEach((t, i) => { const l = lst[i]; if (!l) return; const idf = Math.log(1 + (N - l[0] + .5) / (l[0] + .5)); pesos.set(t, idf); let u = 0; for (let k = 1; k < l.length; k += 2) { u += l[k]; U[u] += idf * l[k + 1] / 10; cob[u] += idf; } });
  if (!pesos.size) return vazio; const total = [...pesos.values()].reduce((a, b) => a + b, 0), nota = new Map();
  cat.docs.forEach((d, i) => { if (pasta && !d[0].startsWith(pasta)) return; const tt = new Set(termosB(d[1])); let b = 0; for (const [t, w] of pesos) if (tt.has(t)) b += w; if (b) { bonus.set(i, b / total); exato.set(i, .6 + .7 * [...tt].filter(t => pesos.has(t)).length / tt.size); } });
  for (let u = 0; u < N; u++) if (U[u]) { const d = cat.unidades[u]; if (pasta && !cat.docs[d][0].startsWith(pasta)) continue; const s = U[u] * (cob[u] / total) ** 2; if (s > (nota.get(d) || 0)) nota.set(d, s); }
  for (const [d, s] of nota) { const x = cat.docs[d], ano = +x[3] || 2015; nota.set(d, (s + total * 1.6 * (bonus.get(d) || 0) ** 2 * (exato.get(d) || 0)) * (/^protocolos-h/.test(x[0]) ? 1.35 : /^(protocolos|seguranca|normas|manuais)/.test(x[0]) ? 1.2 : 1) * (ano < 2006 ? .8 : 1) * (oficial && /^(artigos|livros)/.test(x[0]) ? .45 : 1)); }
  const topo = [...nota].sort((a, b) => b[1] - a[1]).slice(0, 7), fontes = [];
  /* documento cujo título não cobre o tema só entra se o trecho cobrir quase tudo */
  const lidos = await Promise.all(topo.map(async ([d]) => ({d: cat.docs[d], ...trechosDe(await pegaB(cat.docs[d][0] + '.md'), pesos)})));
  lidos.forEach((l, i) => { const m = l.melhores[0], peso = topo[i][1] / topo[0][1]; if (!m && !l.temDose) return; const bt = bonus.get(topo[i][0]) || 0; if (m && m.cob < (ts.length > 1 ? .6 : .5) && bt < .5) return;
    fontes.push({bt, ordem: (PUBLICO.test(limpo(l.d[1])) && !PUBLICO.test(limpo(q)) ? .6 : 1) * (m ? m.s * (.4 + .6 * m.cob) : .1) * (.5 + peso) * (1 + .5 * bt * (exato.get(topo[i][0]) || 0)), cob: m ? m.cob : 0, doc: l.d, trecho: m ? recorte(m.t, pesos) : 'Este documento trata do assunto, mas o trecho traz dose. Leia no original.', pag: m && m.pag}); });
  fontes.sort((a, b) => b.ordem - a.ordem); const boas = fontes.slice(0, 5); if (!boas.length || (minimo && (boas[0].cob < minimo || (ts.length > 1 && !boas.some(f => f.bt >= .5))))) return vazio;
  return {texto: `O que a biblioteca traz sobre ${q}`, fontes: boas, nota: 'Trechos copiados dos documentos, sem interpretação. Trechos com dose não aparecem aqui. Confira se há versão mais nova antes de usar. ' + CLINICO};
}
const linkB = (href, t) => /^https:\/\//.test(href) ? el('a', {href, target: '_blank', rel: 'noopener'}, t) : null;
const fonteB = f => { const [id, titulo, fonte, ano, , url] = f.doc; return el('div', {className: 'parte'}, el('h3', {}, titulo), f.trecho ? el('blockquote', {}, f.trecho) : null, el('p', {className: 'sub'}, [fonte, ano, f.pag && `página ${f.pag}`].filter(Boolean).join(', ') + '. ', linkB(urlTexto(id), 'Ler o texto'), url ? ' · ' : null, linkB(url, 'Ver o original'))); };

/* decide se a pergunta vai para a biblioteca */
function pedirBiblioteca(t) {
  const q = limpo(t); if (!PEDE.test(q) || /\bfluxo de caixa\b|\bprotocolo de manchester\b|\bo que voce sabe\b|\bnormas? da casa\b/.test(q)) return null;
  const tema = t.replace(/[?!.]+$/, ''), limpa = limpo(tema).replace(FRACAS, ' ').replace(/(\s+(segundo|conforme)?\s*(o|a|os|as|do|da|de)?\s*)(anvisa|cfm|cofen|oms|opas)\s*$/, '').replace(/^\s*((o|a|os|as|de|da|do|das|dos|para|sobre|em|no|na|qual|quais|ha|tem|e|com|cofen|cfm|anvisa|oms|opas|norma|normas|resolucao)\s+)+/, '').replace(/\s+/g, ' ').trim(); if (!termosB(limpa).length) return null;
  /* mostra o tema com os acentos que a pessoa escreveu */
  const orig = tema.split(/[\s-]+/), alvo = limpa.split(' '), visivel = alvo.map(a => orig.find(o => limpo(o) === a) || a).join(' ').toLowerCase();
  return {busca: {q: visivel, oficial: !/\b(artigos?|estudos?|livros?|literatura|biblioteca|evidencias?)\b/.test(q), pasta: (PASTA_DE.find(p => p[0].test(q)) || [])[1]}};
}
async function responderBusca(b) { const r = await buscarBiblioteca(b); if (r.vazio && b.pasta && !b.senao) { const o = await buscarBiblioteca({...b, pasta: null}); return o; } return r.vazio && b.senao ? b.senao : r; }

/* aba Biblioteca */
async function abrirBiblioteca() {
  const st = $('bib-estado'), alvo = $('bib-lista'); if (alvo.childElementCount) return;
  st.textContent = 'Abrindo o catálogo…'; let cat; try { cat = await pegaB('catalogo.json', 1); if (!cat.docs) throw Error('catálogo não encontrado'); } catch (e) { st.textContent = `Não consegui abrir a biblioteca: ${e.message}.`; return; }
  const n = {}; for (const d of cat.docs) { const p = d[0].split('/')[0]; n[p] = (n[p] || 0) + 1; }
  $('bib-pasta').replaceChildren(el('option', {value: ''}, `Todas (${nf(cat.docs.length)})`), ...Object.keys(PASTAS).filter(p => n[p]).map(p => el('option', {value: p}, `${PASTAS[p]} (${nf(n[p])})`)));
  const ordem = Object.keys(PASTAS), docs = [...cat.docs].sort((a, b) => ordem.indexOf(a[0].split('/')[0]) - ordem.indexOf(b[0].split('/')[0]) || a[1].localeCompare(b[1], 'pt-BR'));
  const pinta = () => {
    const p = $('bib-pasta').value, ts = limpo($('bib-q').value).split(' ').filter(Boolean), ach = docs.filter(d => (!p || d[0].startsWith(p + '/')) && ts.every(t => limpo(`${d[1]} ${d[2]} ${d[7]}`).includes(t)));
    st.textContent = `${nf(ach.length)} ${ach.length === 1 ? 'documento' : 'documentos'}.${ach.length > 60 ? ' Mostrando 60. Filtre para ver os outros.' : ''}`;
    alvo.replaceChildren(...ach.slice(0, 60).map(d => el('li', {}, el('strong', {}, d[1]), el('span', {className: 'sub'}, [PASTAS[d[0].split('/')[0]], d[2], d[3], d[8]].filter(Boolean).join(', ') + '. ', linkB(urlTexto(d[0]), 'Ler o texto'), d[5] ? ' · ' : null, linkB(d[5], 'Ver o original'), d[6] ? ' · ' : null, d[6] ? el('a', {href: `biblioteca/${d[0].replace(/[^/]*$/, '')}${d[6]}`, target: '_blank', rel: 'noopener'}, 'PDF') : null))));
  };
  $('bib-pasta').onchange = pinta; $('bib-q').oninput = pinta; pinta();
}
