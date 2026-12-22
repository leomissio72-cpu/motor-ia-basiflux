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


def test_conexoes_json_igual_ao_modelo():
    import json
    con = json.loads((c.AQUI / "conexoes.json").read_text(encoding="utf-8"))
    assert set(con["tabelas"]) == set(MODELO)
    assert all((c.AQUI / f).is_file() for f in con["tabelas"].values())
    assert [(r["de"], r["para"].split(".")[0]) for r in con["relacoes"]] == [(f"{a}.{b}", r) for a, b, r in c.fks()]
