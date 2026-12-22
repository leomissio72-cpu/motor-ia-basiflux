"""Liga os mesmos dados por quatro caminhos (CSV, Excel, DuckDB, SQLite) e confere se tudo bate.

    python testar_conexoes.py                    usa planilha_teste.xlsx
    python testar_conexoes.py minha.xlsx         testa outra planilha com as mesmas abas
"""
import csv
import json
import sqlite3
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path

import duckdb
from openpyxl import load_workbook

from modelo import MODELO, colunas, ddl, fks

AQUI = Path(__file__).parent


def ler_csv(pasta=AQUI / "dados"):
    t = {}
    for tab, (_, _, cols) in MODELO.items():
        with open(Path(pasta) / f"{tab}.csv", newline="", encoding="utf-8") as f:
            r = csv.reader(f)
            assert next(r) == colunas(tab), f"{tab}: cabeçalho diferente do modelo"
            conv = [{"INTEGER": int, "DOUBLE": float}.get(c[1], str) for c in cols]
            t[tab] = [[None if v == "" else fn(v) for v, fn in zip(lin, conv)] for lin in r]
    return t


def ler_xlsx(arq=AQUI / "planilha_teste.xlsx"):
    wb = load_workbook(arq, read_only=True, data_only=True)
    t = {}
    for tab in MODELO:
        assert tab in wb.sheetnames, f"falta a aba {tab}"
        n = len(colunas(tab))
        it = wb[tab].iter_rows(max_col=n, values_only=True)
        assert list(next(it)) == colunas(tab), f"{tab}: cabeçalho diferente do modelo"
        t[tab] = [[v.date().isoformat() if hasattr(v, "date") else v for v in lin]
                  for lin in it if any(v is not None for v in lin)]
    wb.close()
    return t


def carregar(con, t, inserir):
    """Cria as 13 tabelas com PK, FK e CHECK. Erro de chave interrompe a carga."""
    con.execute("BEGIN")
    for cmd in ddl().split(";"):
        if "CREATE" in cmd:
            con.execute(cmd)
    for tab, linhas in t.items():
        if linhas:
            inserir(con, tab, linhas)
    con.execute("COMMIT")
    return con


def abrir_duckdb(t, arq=":memory:"):
    with tempfile.TemporaryDirectory() as tmp:
        def copiar(con, tab, linhas):  # COPY é dezenas de vezes mais rápido que INSERT no DuckDB
            f = Path(tmp) / f"{tab}.csv"
            with open(f, "w", newline="", encoding="utf-8") as h:
                csv.writer(h).writerows(linhas)
            con.execute(f"COPY {tab} FROM '{f}' (HEADER false)")
        return carregar(duckdb.connect(arq), t, copiar)


def abrir_sqlite(t):
    con = sqlite3.connect(":memory:", isolation_level=None)
    con.execute("PRAGMA foreign_keys=ON")
    return carregar(con, t, lambda c, tab, ls: c.executemany(
        f"INSERT INTO {tab} VALUES ({','.join('?' * len(ls[0]))})", ls))


SQL = """
SELECT
 (SELECT SUM(pacientes_dia) FROM fact_censo_diario WHERE sk_tempo BETWEEN {a} AND {b} {u}) AS pacientes_dia,
 (SELECT SUM(leitos_operacionais) FROM fact_censo_diario WHERE sk_tempo BETWEEN {a} AND {b} {u}) AS leitos_dia,
 (SELECT COUNT(*) FROM fact_internacao WHERE sk_tempo_alta BETWEEN {a} AND {b} {u}) AS saidas,
 (SELECT COUNT(*) FROM fact_internacao WHERE sk_tempo_alta BETWEEN {a} AND {b} AND tipo_alta = 'Óbito' {u}) AS obitos,
 (SELECT SUM(valor) FROM fact_custo WHERE sk_tempo BETWEEN {a} AND {b} {u}) AS custo
"""


def metricas(con, ini=202601, fim=202611, unidade=None):
    u = f"AND sk_unidade = {int(unidade)}" if unidade else ""
    r = con.execute(SQL.format(a=int(ini) * 100 + 1, b=int(fim) * 100 + 31, u=u)).fetchone()
    return dict(zip(("pacientes_dia", "leitos_dia", "saidas", "obitos", "custo"), [float(v or 0) for v in r]))


def dia(k):
    return date(k // 10000, k // 100 % 100, k % 100)


def reinternacoes(t, ini=202601, fim=202611, unidade=None):
    """Altas do período seguidas de nova entrada do mesmo paciente em até 30 dias, em qualquer unidade."""
    ent = {}
    for x in t["fact_internacao"]:
        ent.setdefault(x[1], []).append((x[6], x[0]))
    n = 0
    for x in t["fact_internacao"]:
        if x[7] and ini <= x[7] // 100 <= fim and (not unidade or x[2] == unidade):
            n += any(k != x[0] and e >= x[7] and (dia(e) - dia(x[7])).days <= 30 for e, k in ent[x[1]])
    return n


def verificar(t):
    """Testes de chave e de regra. Devolve [(nome, quantidade de erros)]."""
    out = []
    for tab, (_, pk, _) in MODELO.items():
        ix = [colunas(tab).index(c) for c in pk]
        ks = [tuple(l[i] for i in ix) for l in t[tab]]
        out.append((f"PK {tab}", len(ks) - len(set(ks)) + sum(None in k for k in ks)))
    for tab, col, ref in fks():
        i, j = colunas(tab).index(col), colunas(ref).index(MODELO[ref][1][0])
        pks, nulo = {l[j] for l in t[ref]}, MODELO[tab][2][i][3]
        out.append((f"FK {tab}.{col} -> {ref}", sum(l[i] not in pks and not (nulo and l[i] is None) for l in t[tab])))
    noites = {}
    for x in t["fact_internacao"]:
        d, f = dia(x[6]), dia(x[7]) if x[7] else date(2026, 12, 1)
        while d < f:
            k = d.year * 10000 + d.month * 100 + d.day
            noites[k, x[2]] = noites.get((k, x[2]), 0) + 1
            d += timedelta(1)
    out.append(("Censo igual às internações, dia a dia",
                sum(noites.get((c[0], c[1]), 0) != c[2] for c in t["fact_censo_diario"])))
    out.append(("Pacientes não passam do número de leitos", sum(c[2] > c[3] for c in t["fact_censo_diario"])))
    out.append(("Alta não é anterior à entrada", sum(bool(x[7]) and x[7] < x[6] for x in t["fact_internacao"])))
    out.append(("Saldo do estoque fecha", sum(x[2] + x[3] - x[4] - x[5] != x[6] for x in t["fact_estoque_mensal"])))
    return out


def main():
    try:
        x = ler_xlsx(sys.argv[1]) if len(sys.argv) > 1 else ler_xlsx()
    except (AssertionError, OSError) as e:
        sys.exit(f"FALHA ao ler a planilha: {e}")
    testes = verificar(x)
    ok = True
    for nome, n in testes:
        ok &= n == 0
        print(f"{'OK   ' if n == 0 else 'FALHA'} {nome}" + (f": {n} erro(s)" if n else ""))
    fontes = {"Excel": lambda: abrir_duckdb(x), "SQLite": lambda: abrir_sqlite(x)}
    if len(sys.argv) == 1:
        fontes["CSV"] = lambda: abrir_duckdb(ler_csv())
    ref = None
    for nome, abrir in fontes.items():
        try:
            m = metricas(abrir())
            ref = ref or m
            igual = all(abs(m[k] - ref[k]) < .01 for k in m)
            ok &= igual
            print(f"{'OK   ' if igual else 'FALHA'} Conexão {nome}: {json.dumps(m)}")
        except (duckdb.Error, sqlite3.Error) as e:
            ok = False
            print(f"FALHA Conexão {nome}: {str(e).splitlines()[0]}")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
