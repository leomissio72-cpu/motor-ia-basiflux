# Base de conhecimento

**Situação: rascunho.** Os textos clínicos e de gestão foram escritos com apoio de IA e **ainda não passaram por
revisão de profissional habilitado**. Servem para gestão, estudo e teste, não para decidir o cuidado de uma pessoa.

## Textos (pode editar no GitHub)

CSV separado por `;`. Vários valores na mesma célula usam `|`. O site relê estes arquivos ao abrir.

| Arquivo | Conteúdo |
|---|---|
| `doencas.csv` | 85 doenças e situações: sinais, exames, tratamento, medicamentos, equipe, gestão, onde conferir |
| `exames.csv` | 70 exames e escalas: para que serve, referência no adulto, como ler |
| `indicadores.csv` | 47 indicadores: fórmula, referência com fonte, leitura, ação |
| `solucoes.csv` | 20 problemas de gestão: causas, o que analisar, o que fazer, prazo, medida |
| `equipe.csv` | 21 funções da equipe multidisciplinar |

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
