# Base de conhecimento

**Situação: rascunho.** Os textos clínicos e de gestão foram escritos com apoio de IA e **ainda não passaram por
revisão de profissional habilitado**. Servem para gestão, estudo e teste, não para decidir o cuidado de uma pessoa.

## Textos (pode editar no GitHub)

CSV separado por `;`. Vários valores na mesma célula usam `|`. O site relê estes arquivos ao abrir.

| Arquivo | Conteúdo |
|---|---|
| `doencas.csv` | 85 doenças e situações: sinais, exames, tratamento, medicamentos, equipe, gestão, onde conferir |
| `exames.csv` | 70 exames e escalas: para que serve, referência no adulto, como ler |
| `indicadores.csv` | 79 indicadores: fórmula, referência com fonte, leitura, ação |
| `solucoes.csv` | 53 problemas de escala, pessoas, finanças, TI, recepção e qualidade: causas, o que analisar, o que fazer, prazo, medida |
| `equipe.csv` | 21 funções da equipe multidisciplinar |
| `cargos.csv` | 23 cargos: formação, vivência, rotina, perguntas, decisões, erros comuns |
| `especialidades.csv` | 55 especialidades médicas: o que cuida, exames, quando chamar |
| `cirurgias.csv` | 56 cirurgias e procedimentos: indicação, preparo, riscos, valor no SUS |
| `imagens.csv` | 27 roteiros de leitura de exame de imagem e de ECG |
| `faixas.csv` | 24 faixas de adulto usadas para comparar valores de exame |

Lidos no original: Observatório Anahp 2026, Parecer Normativo Cofen 1/2024, Resoluções CFM 2.454/2026 e 2.472/2026.
Conferidos só por busca, porque o site recusou o acesso: RDC 7/2010, Emenda 141/2026 e as leis. Confirme antes de usar.
Os textos completos estão em [`../biblioteca/`](../biblioteca/).

## Contas do chat (`decisao.js`)

- **Enfermagem:** pacientes × horas de cuidado (4, 6, 10, 10, 18) × 7 × 1,15 ÷ jornada.
- **Posto de 24 horas:** pessoas × 168 × 1,15 ÷ jornada.
- **Atendentes:** fila Erlang C pela hora de pico.
- **Leitos:** média de pacientes por dia ÷ 0,85.
- **Rim:** CKD-EPI 2021. **Gasometria:** fórmula de Winter e regras usuais de compensação.

O chat **não analisa arquivo de imagem**: mostra o roteiro de leitura. Isso pede IA com servidor, software regularizado
na Anvisa e laudo médico.

Não há doses: elas dependem do paciente e do protocolo do hospital.

## Tabelas oficiais (`oficial/`, não editar)

| Arquivo | Registros | Fonte e versão |
|---|---|---|
| `medicamentos.csv` | 27.076 | CMED/Anvisa, 09/12/2026. Teto por embalagem, ICMS 18% (0% nos isentos) |
| `cid10.csv` | 14.233 | DATASUS, CID-10 revisão 2008 |
| `sigtap.csv` | 5.023 | Tabela de procedimentos do SUS, agosto de 2026 |
| `tuss.csv` | 5.966 | ANS, junho de 2026. Só nomes: a TUSS não tem preço |

Vieram de cópias em pacotes npm (`@br-health-kit/cid10`, `sigtap`, `tuss` 1.0.0 e `mcp-saude-br` 2.0.2, código MIT),
porque os sites do governo estavam bloqueados onde a base foi montada. Links originais em `fontes.json`.
Antes de uso real, confira uma amostra no site de origem.

## Usar com IA

`base_ia.jsonl` tem um texto por linha, com `id`, `tipo`, `titulo`, `texto`, `fonte` e `situacao`. É para busca (RAG):
o sistema acha os textos ligados à pergunta e envia junto para a IA. Isso não treina o modelo: ele consulta a base.
Para preços e códigos, consulte as tabelas de `oficial/` em vez de deixar a IA lembrar.

## Atualizar

Depois de editar um CSV:

```bash
python laboratorio/conhecimento/montar.py
```

```bash
python laboratorio/gerar.py
```

O primeiro comando recusa CID, procedimento ou medicamento que não exista na tabela oficial.
