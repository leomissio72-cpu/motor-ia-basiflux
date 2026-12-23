"""Monta a biblioteca do chat: catálogo e índice de busca.

Uso: python3 biblioteca/montar.py
- Lê todos os .md das pastas (cabeçalho entre --- e o texto; "## Página N" marca a página).
- PDF novo: coloque em biblioteca/novos/ e rode de novo. Precisa do programa pdftotext (poppler-utils).
  Só coloque documento que você pode publicar: o repositório é público.
"""
import json
import math
import re
import subprocess
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

AQUI = Path(__file__).resolve().parent
CAMPOS = ("titulo", "fonte", "autor", "ano", "licenca", "url", "pdf")
VAZIAS = set("que com para por uma uns umas dos das nos nas num numa pelo pela pelos pelas aos seu sua seus suas este esta estes estas esse essa isso isto "
             "aquele aquela como mais mas nao sem sob sobre entre ate quando onde qual quais quem ser sao foi era ter tem foram sido pode podem deve devem "
             "the and for with was were are from this that not have has been than ainda tambem ja muito cada todo toda todos todas outro outra outros outras".split())
UNIDADE, MAX_LISTA = 20000, 1500


def raiz(p):
    """Tira o plural. A mesma regra está em biblioteca.js: mude as duas juntas."""
    for a, b in (("oes", "ao"), ("aes", "ao"), ("ais", "al"), ("eis", "el"), ("ns", "m"), ("res", "r"), ("zes", "z")):
        if len(p) > 4 and p.endswith(a):
            return p[:-len(a)] + b
    return p[:-1] if len(p) > 3 and p.endswith("s") and not p.endswith("ss") else p


def termos(t):
    t = unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()
    return [raiz(p) for p in re.findall(r"[a-z][a-z0-9]{2,23}|[a-z]\d", t) if p not in VAZIAS]


def referencia(p):
    """Parágrafo de lista de referências: fica no arquivo, mas não entra na busca."""
    return bool(re.search(r"et al\.?[,;. ].*\d{4}|doi[:. ]|Dispon[ií]vel em|\d{4};\s?\d+|\.{6}", p)) and len(p) < 1200


def limpar_pdf(texto):
    """Texto do pdftotext -> parágrafos por página, sem cabeçalho repetido nem hífen de quebra."""
    paginas = texto.split("\f")
    linhas = Counter(l for p in paginas for l in {re.sub(r"\d+", "#", x.strip()) for x in p.split("\n") if x.strip()})
    repetida = {l for l, n in linhas.items() if n > max(4, len(paginas) * .25) and len(l) < 160}
    saida = []
    for i, p in enumerate(paginas, 1):
        blocos = []
        for b in re.split(r"\n\s*\n", p):
            ls = [l.strip() for l in b.split("\n") if l.strip() and re.sub(r"\d+", "#", l.strip()) not in repetida]
            t = re.sub(r"\s+", " ", re.sub(r"(\w)-\n(?=[a-zà-ú])", r"\1", "\n".join(ls))).strip()
            t = re.sub(r"[\x00-\x08\x0b-\x1f\ufffd\ue000-\uf8ff]", "", t)
            if len(t) < 3:
                continue
            if blocos and blocos[-1][-1] not in ".:;!?" and t[0].islower():
                blocos[-1] += " " + t
            else:
                blocos.append(t)
        if blocos:
            saida.append(f"## Página {i}\n\n" + "\n\n".join(re.sub(r"^#+", "", b) for b in blocos))
    return "\n\n".join(saida)


def escrever(destino, meta, corpo):
    destino.parent.mkdir(parents=True, exist_ok=True)
    cab = "\n".join(f"{k}: {re.sub(r'\s+', ' ', str(meta[k])).strip()}" for k in CAMPOS if meta.get(k))
    destino.write_text(f"---\n{cab}\n---\n\n{corpo.strip()}\n", encoding="utf-8")


def ler(arq):
    _, cab, corpo = arq.read_text(encoding="utf-8").split("---\n", 2)
    return dict(l.split(": ", 1) for l in cab.strip().split("\n") if ": " in l), corpo


def converter_novos():
    for pdf in sorted((AQUI / "novos").glob("*.pdf")):
        destino = pdf.with_suffix(".md")
        if destino.exists():
            continue
        t = subprocess.run(["pdftotext", "-enc", "UTF-8", str(pdf), "-"], capture_output=True, text=True, check=True).stdout
        if len(t) < 500:
            print("sem texto, precisa de OCR:", pdf.name)
            continue
        escrever(destino, {"titulo": pdf.stem.replace("-", " ").replace("_", " "), "fonte": "Adicionado por você", "pdf": pdf.name}, limpar_pdf(t))


def montar():
    converter_novos()
    docs, unidades, listas, tamanhos = [], [], defaultdict(list), []
    for arq in sorted(AQUI.rglob("*.md")):
        if arq.name == "README.md":
            continue
        meta, corpo = ler(arq)
        rel = arq.relative_to(AQUI)
        d = len(docs)
        docs.append([rel.with_suffix("").as_posix(), meta["titulo"], meta.get("fonte", ""), meta.get("ano", ""), arq.stat().st_size // 1024, meta.get("url", ""),
                     meta.get("pdf", ""), meta.get("autor", ""), meta.get("licenca", "")])
        bloco, n = [], 0
        ps = [p for p in corpo.split("\n\n") if not p.startswith("## Página") and not referencia(p)]
        for i, p in enumerate(ps):
            bloco.append(p)
            n += len(p)
            if n >= UNIDADE or i == len(ps) - 1:
                c = Counter(termos(meta["titulo"] + "\n" + "\n".join(bloco)))
                for t, f in c.items():
                    listas[t].append((len(unidades), f))
                unidades.append(d)
                tamanhos.append(sum(c.values()))
                bloco, n = [], 0
    media = sum(tamanhos) / len(tamanhos)
    fatias = defaultdict(dict)
    for t, l in listas.items():
        if len(l) == 1 and l[0][1] == 1:
            continue
        pesos = [(u, max(1, round(10 * f * 2.2 / (f + 1.2 * (.25 + .75 * tamanhos[u] / media))))) for u, f in l]
        if len(pesos) > MAX_LISTA:
            pesos = sorted(sorted(pesos, key=lambda x: -x[1])[:MAX_LISTA])
        seq, ant = [len(l)], 0
        for u, p in pesos:
            seq += [u - ant, p]
            ant = u
        fatias[t[:3]][t] = seq
    # arquivo por duas letras; se ficar grande, um por três letras
    juntas, partidas = defaultdict(dict), []
    for k, v in fatias.items():
        juntas[k[:2]].update(v)
    for k, v in list(juntas.items()):
        if sum(map(len, v.values())) > 45000:
            del juntas[k]
            partidas.append(k)
            juntas.update({x: y for x, y in fatias.items() if x[:2] == k})
    fatias = juntas
    busca = AQUI / "busca"
    busca.mkdir(exist_ok=True)
    for a in busca.glob("*.json"):
        a.unlink()
    for k, v in fatias.items():
        (busca / f"{k}.json").write_text(json.dumps(dict(sorted(v.items())), separators=(",", ":")), encoding="utf-8")
    (AQUI / "catalogo.json").write_text(json.dumps({"docs": docs, "unidades": unidades, "partidas": sorted(partidas)}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    pastas = Counter(d[0].split("/")[0] for d in docs)
    print(dict(pastas), "documentos:", len(docs), "partes:", len(unidades), "termos:", sum(map(len, fatias.values())))
    return docs


if __name__ == "__main__":
    montar()
