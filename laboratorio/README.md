# Laboratório do motor hospitalar

Tela, planilha e modelo fato/dimensão com **dados 100% fictícios**, para testar sem instalar nada.
Foi montado a partir do handoff e **não é o código original do motor**. Fica isolado nesta pasta.

## Testar em 1 minuto

1. Baixe a pasta e abra `index.html` no navegador.
2. Abra `planilha_teste.xlsx`, mude um valor em uma aba `fact_` e salve.
3. Na aba **Conexões**, escolha o arquivo. O painel recalcula e os 37 testes rodam de novo.

A planilha carregada vale até recarregar a página. O arquivo é lido no navegador e não é enviado.

## Mudar os dados pelo GitHub

Edite um arquivo de `dados/` no GitHub, na branch `main`. O site publicado lê os CSV ao abrir, então a
mudança aparece em alguns minutos. Se um arquivo ficar com erro, a tela avisa qual é e usa a cópia embutida.
A `planilha_teste.xlsx` não muda sozinha: rode `python laboratorio/gerar.py`.
`python laboratorio/gerar.py --zerar` refaz os dados fictícios e **apaga** as edições.

O repositório é público: não coloque dados reais de pacientes.

## Chat

Responde sobre 18 indicadores por unidade, mês, convênio, doença, risco ou item, com cálculo direto das tabelas.
Funciona por regras, **sem inteligência artificial**: quando não entende, diz que não entendeu.
As perguntas ficam guardadas só no navegador de quem usa.

O chat também consulta a base de conhecimento da pasta [`conhecimento/`](conhecimento/README.md): doenças,
exames, cirurgias, especialidades, medicamentos com preço, tabela do SUS, indicadores, cargos e o que fazer em cada
problema. Também calcula escala, fila e leitos, compara valores de exame e analisa o hospital pela visão de cada cargo.

Para perguntar aos documentos, use palavras como diretriz, protocolo, norma, livro ou artigo: "o que a diretriz diz sobre
sepse". A resposta traz trechos copiados, com fonte, ano, página e link. Os arquivos estão em [`biblioteca/`](biblioteca/README.md).

## Conversa sobre tempo de espera

No chat, pergunte "como diminuir o tempo de espera?" e continue sem repetir o assunto: "e no laranja?", "por que demora?",
"à noite só tenho 1 médico", "chegam 6 por hora", "e com mais um médico?", "compare março e maio", "o que dizer ao paciente?".
Os números saem de `fact_atendimento_ps`, que não tem hora de chegada, turno nem desistência: o chat avisa e não estima.
Para calcular médicos, ele usa os números que você escrever. Continua respondendo por regras, sem IA.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `index.html` | Tela pronta, com os dados embutidos (gerada, não edite) |
| `tela.html`, `saber.js`, `decisao.js` | Código da tela e da base de conhecimento |
| `espera.js`, `teste_espera.js` | Conversa sobre tempo de espera e seu teste, comparado com SQL |
| `biblioteca/`, `biblioteca.js` | 1.875 documentos em texto completo e a busca com citação |
| `conhecimento/` | Base de conhecimento, tabelas oficiais e arquivo para IA |
| `planilha_teste.xlsx` | 13 tabelas, painel com fórmulas e teste de relações |
| `dados/*.csv`, `schema.sql` | As mesmas tabelas em CSV e o SQL com PK, FK e CHECK |
| `fonte.woff2` | Fonte Atkinson Hyperlegible Next, licença OFL em `fonte-LICENSE.txt` |
| `conexoes.json` | Onde está cada tabela e as 20 ligações entre elas. A tela lê este arquivo |
| `modelo.py` | Definição das tabelas e chaves |
| `gerar.py` | Refaz planilha e tela a partir dos CSV, sem alterá-los (depois, abra e salve a planilha para calcular as fórmulas) |
| `testar_conexoes.py` | Compara Excel, CSV (DuckDB) e SQLite |

## Testes

```bash
pip install duckdb openpyxl pytest
```

```bash
python laboratorio/testar_conexoes.py
```

```bash
python -m pytest -q laboratorio
```

```bash
node laboratorio/teste_biblioteca.js
```

A tela é testada com `node laboratorio/teste_tela.js` e `node laboratorio/teste_conhecimento.js` (precisam do Playwright).

## Regras a validar com o hospital

- Paciente-dia: presente à meia-noite. O dia da entrada conta, o da alta não.
- Permanência média = pacientes-dia / saídas.
- Mortalidade = óbitos / saídas, sem ajuste de risco.
- Reinternação = nova entrada do mesmo paciente em até 30 dias / todas as saídas. As altas do último mês têm menos de 30 dias de acompanhamento.
- Taxas com 1 ou 2 casos aparecem como "suprimido".
