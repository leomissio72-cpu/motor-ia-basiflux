# Biblioteca

Documentos em **texto completo** que o chat consulta. Cada arquivo `.md` abre no GitHub e traz fonte, ano, licença e link do original.
O número `## Página N` é a página do PDF de origem.

| Pasta | Conteúdo |
|---|---|
| `protocolos-hospitalares/` | Protocolos de hospitais universitários da Ebserh: UTI, PCR, sepse, anestesia, obstetrícia, hemoterapia, leitos |
| `protocolos-sus/` | Protocolos clínicos e diretrizes terapêuticas do Ministério da Saúde (PCDT) |
| `seguranca-e-infeccao/` | Anvisa: protocolos de segurança do paciente, infecção, resíduos, obra hospitalar |
| `manuais-ministerio/` | Manuais e guias do Ministério da Saúde |
| `oms-e-opas/` | Publicações da OMS e da OPAS em português |
| `normas/` | Resoluções do CFM e do Cofen |
| `livros/` | Livros e apostilas de acesso aberto (SciELO Livros) |
| `artigos/` | Artigos revisados por pares, por área (PubMed Central) |
| `novos/` | Coloque aqui os seus PDFs |

`catalogo.json` e `busca/` são gerados. Não edite.

## Como acrescentar um documento

1. Ponha o PDF em `novos/`.
2. Rode `python3 biblioteca/montar.py` e depois `python3 gerar.py`. Precisa do `pdftotext` (pacote poppler-utils).
3. Envie ao GitHub. PDF escaneado, sem texto, precisa de OCR antes.

O repositório é público: só acrescente material que você pode redistribuir e **nunca** dados de paciente.

## Licenças

Atos oficiais, publicações que permitem reprodução com citação da fonte e obras Creative Commons. A licença está no
cabeçalho de cada arquivo. As que têm `NC` **não permitem uso comercial**: se o produto for vendido, retire esses
arquivos ou peça autorização. As que têm `ND` foram apenas convertidas de PDF para texto, sem mudar o conteúdo.

Livros comerciais (Harrison, Sabiston, Cecil e outros) têm direito autoral e não podem ser copiados aqui.

## Limites

- A busca copia trechos. Não interpreta, não resume e não aprende sozinha.
- Trecho com dose não aparece no chat. O link leva ao documento.
- Tabela e fluxograma em imagem podem ter saído incompletos. Nesse caso, abra o original.
- Protocolo de um hospital vale para aquele hospital. Adapte e valide com a sua equipe.
- O ano vem do documento ou da data do arquivo. Confirme se há versão mais nova.
