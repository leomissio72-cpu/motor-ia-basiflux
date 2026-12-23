"""python -m pytest -q laboratorio"""
import copy
import sys
from pathlib import Path

import duckdb
import pytest

sys.path.insert(0, str(Path(__file__).parent))
import gerar  # noqa: E402
import testar_conexoes as c  # noqa: E402
from modelo import MODELO, ddl  # noqa: E402


@pytest.fixture(scope="module")
def t():
    return c.ler_csv()


def test_modelo_tem_13_tabelas():
    assert len(MODELO) == 13
    assert (c.AQUI / "schema.sql").read_text(encoding="utf-8") == ddl()


def test_chaves_e_regras(t):
    assert [x for x in c.verificar(t) if x[1]] == []


def test_excel_igual_ao_csv(t):
    x = c.ler_xlsx()
    for tab in MODELO:
        assert x[tab] == t[tab], tab


def test_conexoes_dao_o_mesmo_resultado(t):
    a, b = c.metricas(c.abrir_duckdb(t)), c.metricas(c.abrir_sqlite(t))
    assert a == pytest.approx(b)
    assert .5 < a["pacientes_dia"] / a["leitos_dia"] < .95


def test_painel_da_planilha_igual_ao_sql(t):
    from openpyxl import load_workbook
    con, ws = c.abrir_duckdb(t), load_workbook(c.AQUI / "planilha_teste.xlsx", data_only=True)["Painel"]
    for r, un in enumerate([1, 2, 3, 4, 5, None], 7):
        m = c.metricas(con, unidade=un)
        lido = [ws.cell(r, j).value for j in (2, 3, 5, 6, 9)]
        assert lido == pytest.approx([m[k] for k in ("pacientes_dia", "leitos_dia", "saidas", "obitos", "custo")])


def test_chave_orfa_e_barrada(t):
    ruim = copy.deepcopy(t)
    ruim["fact_internacao"][0][2] = 99
    with pytest.raises(duckdb.ConstraintException):
        c.abrir_duckdb(ruim)
    assert dict(c.verificar(ruim))["FK fact_internacao.sk_unidade -> dim_unidade"] == 1


def test_gerador_repete_os_mesmos_dados(t):
    novo = gerar.gerar()
    assert [list(map(str, x)) for x in novo["dim_tempo"]] == [list(map(str, x)) for x in t["dim_tempo"]]
    assert all(novo[k] == t[k] for k in MODELO if k != "dim_tempo")


@pytest.fixture(scope="module")
def saber():
    sys.path.insert(0, str(c.AQUI / "conhecimento"))
    import montar
    return montar, *montar.carregar()


def test_tudo_que_a_base_cita_existe_nas_tabelas_oficiais(saber):
    montar, base, cid, sig, med = saber
    assert montar.conferir(base, cid, sig, med) == []
    ruim = {**base, "doencas": [{**base["doencas"][0], "cid": "Z999", "medicamentos": "REMEDIO INVENTADO"}]}
    assert len(montar.conferir(ruim, cid, sig, med)) == 2


def test_tabelas_oficiais_completas_e_com_preco_valido(saber):
    import json
    montar, base, cid, sig, med = saber
    fontes = json.loads((c.AQUI / "conhecimento" / "fontes.json").read_text(encoding="utf-8"))
    assert [len(cid), len(sig), len(med)] == [fontes[k]["registros"] for k in ("cid10", "sigtap", "medicamentos")]
    assert all(float(m["preco_fabrica"]) > 0 for m in med)
    assert sig["0407020039"]["valor_internacao"] == "414.62"
    assert {m["icms"] for m in med if m["substancia"] == "ALTEPLASE"} == {"0%"}


def test_arquivo_para_ia_esta_em_dia(saber):
    import json
    montar, base, cid, sig, _ = saber
    docs = [json.loads(x) for x in (c.AQUI / "conhecimento" / "base_ia.jsonl").read_text(encoding="utf-8").splitlines()]
    assert docs == list(montar.documentos(base, cid, sig))
    assert len({d["id"] for d in docs}) == len(docs) and all(d["fonte"] and d["texto"] for d in docs)


def test_conexoes_json_igual_ao_modelo():
    import json
    con = json.loads((c.AQUI / "conexoes.json").read_text(encoding="utf-8"))
    assert set(con["tabelas"]) == set(MODELO)
    assert all((c.AQUI / f).is_file() for f in con["tabelas"].values())
    assert [(r["de"], r["para"].split(".")[0]) for r in con["relacoes"]] == [(f"{a}.{b}", r) for a, b, r in c.fks()]
