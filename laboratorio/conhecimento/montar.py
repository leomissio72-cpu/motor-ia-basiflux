"""Monta as tabelas oficiais e o arquivo para IA.

python montar.py            confere os códigos e refaz base_ia.jsonl e fontes.json
python montar.py PASTA      antes, refaz oficial/ a partir dos pacotes npm extraídos em PASTA:
                            cid10/ sigtap/ tuss/ (de @br-health-kit) e cmed/ (de mcp-saude-br)
Só lê dados desses pacotes, não executa nada deles.
"""
import csv
import gzip
import io
import json
import re
import sys
import unicodedata
from pathlib import Path

AQUI = Path(__file__).parent
OFICIAL = AQUI / "oficial"
CURADOS = ("doencas", "exames", "indicadores", "solucoes", "equipe", "cargos", "especialidades", "cirurgias", "imagens", "faixas")


def limpo(s):
    s = unicodedata.normalize("NFD", s.lower())
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9%\s]", " ", "".join(c for c in s if not unicodedata.combining(c)))).strip()


def ler(caminho):
    with open(caminho, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f, delimiter=";"))


def gravar(nome, cab, linhas):
    with open(OFICIAL / f"{nome}.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, delimiter=";", lineterminator="\n")
        w.writerow(cab)
        w.writerows(linhas)


def importar(raiz):
    OFICIAL.mkdir(exist_ok=True)
    fontes = {}

    def pacote(nome):
        base = next((raiz / nome).glob("package/data/*/metadata.json")).parent
        m = json.loads((base / "metadata.json").read_text(encoding="utf-8"))
        fontes[nome] = {"fonte": m["source"], "versao": m["version"], "publicado": m["publishedAt"][:10], "url": m["sourceUrl"]}
        return lambda t: json.loads((base / "tables" / f"{t}.json").read_text(encoding="utf-8"))

    t = pacote("cid10")
    cap = {c["number"] if "number" in c else c.get("code"): c["description"] for c in t("chapters")}
    linhas = [(x["code"], x["description"], cap.get(x["chapter"], x["chapter"])) for x in t("categories") + t("subcategories")]
    gravar("cid10", ["codigo", "descricao", "capitulo"], sorted(linhas))
    t = pacote("sigtap")
    grupo = {g["code"]: g["name"] for g in t("groups")}
    comp = {"primaryCare": "Atenção primária", "mediumComplexity": "Média", "highComplexity": "Alta", "notApplicable": "Não se aplica"}
    gravar("sigtap", ["codigo", "nome", "grupo", "complexidade", "valor_ambulatorial", "valor_internacao"],
           [(x["code"], x["name"], grupo.get(x["group"], x["group"]), comp.get(x["complexity"], x["complexity"]), f'{x["ambulatoryValueCents"] / 100:.2f}',
             f'{(x["hospitalValueCents"] + x["professionalValueCents"]) / 100:.2f}') for x in t("procedures")])
    t = pacote("tuss")
    gravar("tuss", ["codigo", "nome"], [(x["code"], x["name"]) for x in t("procedures") if not x["endsAt"]])

    a = raiz / "cmed" / "package" / "assets"
    m = next(x for x in json.loads((a / "manifest.json").read_text())["datasets"] if x["file"].startswith("cmed"))
    fontes["medicamentos"] = {"fonte": "CMED/Anvisa, lista de preços máximos ao consumidor", "versao": m["dataDate"][:10],
                              "publicado": m["dataDate"][:10], "url": m["sourceUrl"]}
    with gzip.open(a / "cmed-precos-consumidor.csv.gz") as g:
        r = csv.reader(io.TextIOWrapper(g, encoding="utf-8-sig", newline=""), delimiter=";")
        ix = {c.strip(): i for i, c in enumerate(next(r))}
        # asterisco na lista: item isento de ICMS (convênio Confaz), vale o preço da alíquota 0%
        num = lambda v: v.replace(".", "").replace(",", ".") if re.fullmatch(r"[\d.]+,\d+", v.strip()) else ""
        sel = [(x[ix["SUBSTÂNCIA"]], x[ix["PRODUTO"]], x[ix["APRESENTAÇÃO"]], x[ix["LABORATÓRIO"]],
                re.sub(r"^\S+ - ", "", x[ix["CLASSE TERAPÊUTICA"]]), x[ix["TIPO DE PRODUTO (STATUS DO PRODUTO)"]].strip(" -"),
                re.sub(r"^- \(\*\)$", "", x[ix["TARJA"]].strip()).replace("Tarja Sem Tarja", "Sem tarja"),
                "S" if x[ix["RESTRIÇÃO HOSPITALAR"]] == "Sim" else "N", "S" if x[ix["COMERCIALIZAÇÃO 2025"]] == "Sim" else "N",
                *((num(x[ix["PF 0%"]]), num(x[ix["PMC 0 %"]]), "0%") if x[ix["ICMS 0%"]] == "Sim" else
                  (num(x[ix["PF 18 %"]]), num(x[ix["PMC 18 %"]]), "18%"))) for x in r]
    gravar("medicamentos", ["substancia", "produto", "apresentacao", "laboratorio", "classe", "tipo", "tarja", "uso_hospitalar",
                            "vendido_2025", "preco_fabrica", "preco_consumidor", "icms"], sorted(sel))
    for k in fontes:
        fontes[k]["registros"] = len(ler(OFICIAL / f"{k}.csv"))
    (AQUI / "fontes.json").write_text(json.dumps(fontes, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def conferir(base, cid, sig, med):
    """Lista cada código ou medicamento citado que não existe na tabela oficial."""
    erros, subst = [], [limpo(s) for s in sorted({m["substancia"] for m in med})]
    codigos = {c["codigo"] for c in cid}
    for d in base["doencas"]:
        erros += [f'{d["nome"]}: CID {c}' for c in d["cid"].split("|") if c and c not in codigos]
        erros += [f'{d["nome"]}: SIGTAP {c}' for c in d["sigtap"].split("|") if c and c not in sig]
        erros += [f'{d["nome"]}: medicamento {m}' for m in d["medicamentos"].split("|") if m and not any(f" {limpo(m)} " in f" {s} " for s in subst)]
    for e in base["exames"]:
        erros += [f'{e["nome"]}: SIGTAP {c}' for c in e["busca_sigtap"].split("|") if c and c not in sig]
    for t in ("cirurgias", "imagens"):
        erros += [f'{x["nome"]}: SIGTAP {c}' for x in base.get(t, []) for c in x["sigtap"].split("|") if c and c not in sig]
    problemas = {x["problema"] for x in base["solucoes"]}
    erros += [f'{x["cargo"]}: problema {p}' for x in base.get("cargos", []) for p in x["problemas"].split("|") if p not in problemas]
    for t, linhas in base.items():
        nomes = [x[next(iter(x))] for x in linhas]
        erros += [f"{t}: nome repetido {n}" for n in set(nomes) if nomes.count(n) > 1]
    return erros


def carregar():
    base = {t: ler(AQUI / f"{t}.csv") for t in CURADOS}
    return base, ler(OFICIAL / "cid10.csv"), {x["codigo"]: x for x in ler(OFICIAL / "sigtap.csv")}, ler(OFICIAL / "medicamentos.csv")


def para_tela(base, cid, sig, med):
    """O que a tela leva embutido: textos curados, só os códigos citados e a faixa de preço dos medicamentos citados."""
    cita = lambda t, k: {c for x in base[t] for c in x[k].split("|") if c}
    precos = {}
    for k in sorted(cita("doencas", "medicamentos")):
        ms = [m for m in med if m["preco_fabrica"] and f" {limpo(k)} " in f' {limpo(m["substancia"])} ']
        ms = [m for m in ms if ";" not in m["substancia"]] or ms
        v = sorted(float(m["preco_fabrica"]) for m in [m for m in ms if m["vendido_2025"] == "S"] or ms)
        precos[k] = [len(v), v[0], v[len(v) // 2], v[-1]] if v else None
    nomes = {c["codigo"]: c["descricao"] for c in cid}
    docs, total, arq = {}, 0, AQUI.parent / "biblioteca" / "catalogo.json"
    if arq.exists():
        todos = json.loads(arq.read_text(encoding="utf-8"))["docs"]
        total = len(todos)
        oficiais = [d for d in todos if not d[0].startswith(("livros/", "artigos/")) or re.match(r"diretriz|posicionamento", d[1], re.I)]
        for x in base["doencas"]:
            ks = [f" {limpo(k)} " for k in [x["nome"], *x["sinonimos"].split("|")] if len(k) > 2]
            ach = [d for d in oficiais if any(k in f" {limpo(d[1])} " for k in ks)]
            if ach:
                docs[x["nome"]] = [d[:6] for d in sorted(ach, key=lambda d: (not d[0].startswith("protocolos"), "crian" in d[1].lower(), -int(d[3] or 0)))[:4]]
    return {**base, "docs": docs, "biblioteca": total, "precos": precos, "cids": {c: nomes[c] for c in sorted(cita("doencas", "cid"))},
            "sus": {c: [sig[c]["nome"], float(sig[c]["valor_ambulatorial"]), float(sig[c]["valor_internacao"])]
                    for c in sorted(cita("doencas", "sigtap") | cita("exames", "busca_sigtap") | cita("cirurgias", "sigtap") | cita("imagens", "sigtap"))},
            "fontes": json.loads((AQUI / "fontes.json").read_text(encoding="utf-8"))}


def documentos(base, cid, sig):
    """Um texto por assunto, com fonte e situação, pronto para busca por IA."""
    nomes = {c["codigo"]: c["descricao"] for c in cid}
    for t, linhas in base.items():
        for x in linhas:
            titulo, partes = x[next(iter(x))], []
            for k, v in list(x.items())[1:]:
                if not v or k in ("dados", "problemas"):
                    continue
                if k == "cid":
                    v = "; ".join(f"{c} {nomes[c]}" for c in v.split("|"))
                elif k in ("sigtap", "busca_sigtap"):
                    k, v = "valor na tabela SUS", "; ".join(
                        f'{c} {sig[c]["nome"]}: ambulatorial R$ {sig[c]["valor_ambulatorial"]}, internação R$ {sig[c]["valor_internacao"]}' for c in v.split("|"))
                partes.append(f'{k.replace("_", " ")}: {v.replace("|", ", ")}')
            yield {"id": f"{t}/{limpo(titulo).replace(' ', '-')}", "tipo": t, "titulo": titulo, "texto": "\n".join(partes),
                   "fonte": x.get("conferir") or x.get("fonte_referencia") or x.get("fonte_critico") or "conhecimento geral de gestão e saúde",
                   "situacao": "rascunho, falta revisão de profissional habilitado"}


def main():
    if len(sys.argv) > 1:
        importar(Path(sys.argv[1]))
    base, cid, sig, med = carregar()
    erros = conferir(base, cid, sig, med)
    if erros:
        sys.exit("Citados e não encontrados nas tabelas oficiais:\n" + "\n".join(erros))
    docs = list(documentos(base, cid, sig))
    (AQUI / "base_ia.jsonl").write_text("".join(json.dumps(d, ensure_ascii=False) + "\n" for d in docs), encoding="utf-8")
    print({t: len(x) for t, x in base.items()}, len(docs), "textos para IA")


if __name__ == "__main__":
    main()
