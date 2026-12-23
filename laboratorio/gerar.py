"""Monta a planilha, o schema, o conexoes.json e a tela a partir de dados/*.csv.

    python gerar.py            usa os CSV como estão, sem alterar nenhum
    python gerar.py --zerar    refaz os CSV fictícios (seed 42) e apaga edições feitas neles
"""
import csv
import json
import math
import random
import sys
from base64 import b64encode
from datetime import date, timedelta
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter as L

from modelo import MODELO, colunas, ddl, fks
from testar_conexoes import ler_csv

AQUI = Path(__file__).parent
R = random.Random(42)
AQUECE, INI, FIM = date(2025, 11, 1), date(2026, 1, 1), date(2026, 11, 30)
MESES = [202600 + m for m in range(1, 12)]


def sk(d):
    return d.year * 10000 + d.month * 100 + d.day


def poisson(lam):
    lim, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= R.random()
        if p <= lim:
            return k
        k += 1


def pesos(d):
    return R.choices(list(d), list(d.values()))[0]


# (nome, leitos, ocupação alvo, permanência média, mortalidade, custo por paciente-dia)
UNIDADES = [("UTI Adulto", 20, .80, 6.5, .13, 2900), ("UTI Neonatal", 10, .72, 11, .035, 2500),
            ("Clínica Médica", 40, .84, 6, .035, 780), ("Clínica Cirúrgica", 30, .72, 3.6, .008, 980),
            ("Maternidade", 25, .66, 2.6, .0005, 720)]
CONVENIOS = [("SUS", "Público"), ("Operadora Alfa", "Plano de saúde"), ("Operadora Beta", "Plano de saúde"),
             ("Operadora Gama", "Plano de saúde"), ("Particular", "Particular")]
CIDS = [("I21", "Infarto agudo do miocárdio"), ("I50", "Insuficiência cardíaca"), ("J18", "Pneumonia"),
        ("A41", "Septicemia"), ("I64", "Acidente vascular cerebral"), ("N39", "Infecção urinária"),
        ("K35", "Apendicite aguda"), ("K80", "Cálculo da vesícula"), ("S72", "Fratura do fêmur"),
        ("K40", "Hérnia inguinal"), ("O80", "Parto normal"), ("O82", "Parto cesáreo"),
        ("P07", "Prematuridade"), ("P22", "Desconforto respiratório do recém-nascido"),
        ("R07", "Dor torácica"), ("R10", "Dor abdominal")]
CID_UN = {1: [1, 2, 3, 4, 5], 2: [13, 14], 3: [2, 3, 5, 6], 4: [7, 8, 9, 10], 5: [11, 12]}
ESPEC = ["Intensivista", "Neonatologista", "Clínico geral", "Cirurgião geral", "Obstetra"]
ITENS = [("Dipirona 500 mg/ml", "Medicamento", 1.9, 5200), ("Ceftriaxona 1 g", "Medicamento", 8.4, 1900),
         ("Omeprazol 40 mg", "Medicamento", 7.2, 1500), ("Heparina 5.000 UI", "Medicamento", 14.5, 1100),
         ("Noradrenalina 2 mg/ml", "Medicamento", 6.8, 700), ("Fentanila 50 mcg/ml", "Medicamento", 5.6, 820),
         ("Insulina regular", "Medicamento", 28.0, 160), ("Soro fisiológico 500 ml", "Solução", 5.1, 6900),
         ("Ringer com lactato 500 ml", "Solução", 5.7, 3100), ("Glicose 5% 500 ml", "Solução", 5.4, 1700),
         ("Seringa 10 ml", "Material", .55, 14500), ("Cateter venoso 20G", "Material", 2.3, 4300),
         ("Equipo macrogotas", "Material", 2.9, 5600), ("Luva de procedimento", "Material", .32, 61000),
         ("Luva estéril", "Material", 1.8, 3900), ("Máscara cirúrgica", "Material", .21, 18500),
         ("Gaze estéril", "Material", .95, 9800), ("Sonda vesical", "Material", 6.3, 640),
         ("Tubo endotraqueal", "Material", 9.7, 210), ("Fio de sutura nylon", "Material", 4.6, 1250)]


def gerar():
    t = {k: [] for k in MODELO}
    dias = [AQUECE + timedelta(i) for i in range((FIM - AQUECE).days + 1)]
    semana = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]
    t["dim_tempo"] = [[sk(d), d, d.year, d.month, d.year * 100 + d.month, semana[d.weekday()]] for d in dias]
    t["dim_unidade"] = [[i, u[0], u[1]] for i, u in enumerate(UNIDADES, 1)]
    t["dim_convenio"] = [[i, *c] for i, c in enumerate(CONVENIOS, 1)]
    t["dim_cid"] = [[i, *c] for i, c in enumerate(CIDS, 1)]
    t["dim_medico"] = [[i, f"MED-{i:03d}", ESPEC[(i - 1) % 5]] for i in range(1, 41)]
    t["dim_item"] = [[i, *x[:3]] for i, x in enumerate(ITENS, 1)]

    # Pacientes: quem já passou pelo hospital pode voltar, menos quem morreu ou está internado.
    pac, livre_em, mortos, altas_rec = [], {}, set(), {u: [] for u in range(1, 6)}

    def novo(un):
        if un == 2:
            p = [R.choice("FM"), "0 a 1"]
        elif un == 5:
            p = ["F", "18 a 39"]
        else:
            p = [R.choice("FM"), pesos({"18 a 39": 2, "40 a 59": 3, "60 a 79": 4, "80 ou mais": 1.6})]
        pac.append(p)
        return len(pac)

    conv = {1: 60, 2: 15, 3: 11, 4: 9, 5: 5}
    internacoes, censo = [], {}
    for d in dias:
        fator = 1 + .10 * math.sin((d.month - 3) / 12 * 2 * math.pi)  # mais procura no inverno
        for u, (_, leitos, ocup, perm, morte, _) in enumerate(UNIDADES, 1):
            presentes = sum(1 for x in internacoes if x[2] == u and x[6] <= d < x[7])
            for _ in range(min(poisson(leitos * ocup / perm * fator), leitos - presentes)):
                volta = [p for p, fim in altas_rec[u] if (d - fim).days <= 30 and livre_em[p] < d and p not in mortos]
                p = R.choice(volta) if volta and R.random() < .06 and u not in (2, 5) else novo(u)
                obito = R.random() < morte
                alta = d + timedelta(max(1, round(R.gammavariate(1.8, perm / 1.8))))
                livre_em[p] = alta
                if obito:
                    mortos.add(p)
                else:
                    altas_rec[u].append((p, alta))
                tipo = "Óbito" if obito else pesos({"Melhorado": 94, "Transferência": 4, "A pedido": 2})
                med = R.choice([m for m in range(1, 41) if (m - 1) % 5 == u - 1])
                internacoes.append([p, None, u, pesos(conv), R.choice(CID_UN[u]), med, d, alta, tipo])
            if d >= INI:
                censo[d, u] = sum(1 for x in internacoes if x[2] == u and x[6] <= d < x[7])
                t["fact_censo_diario"].append([sk(d), u, censo[d, u], leitos])

    n_cir = 0
    for x in internacoes:
        p, _, u, cv, cid, med, ent, alta, tipo = x
        if alta < INI:  # terminou antes do período analisado
            continue
        aberta = alta > FIM
        k = len(t["fact_internacao"]) + 1
        t["fact_internacao"].append([k, p, u, cv, cid, med, sk(ent), None if aberta else sk(alta), None if aberta else tipo])
        if (u == 4 and R.random() < .88) or (u == 5 and cid == 12) or (u == 1 and R.random() < .12):
            d = min(ent + timedelta(R.randint(0, 1)), alta, FIM)
            if d >= INI:
                n_cir += 1
                porte = pesos({"Pequeno": 3, "Médio": 5, "Grande": 2})
                base = {"Pequeno": 50, "Médio": 95, "Grande": 190}[porte]
                t["fact_cirurgia"].append([n_cir, k, sk(d), med, porte, max(20, round(R.gauss(base, base * .2))),
                                           int(R.random() < .07)])

    risco = {"Vermelho": 3, "Laranja": 12, "Amarelo": 34, "Verde": 42, "Azul": 9}
    espera = {"Vermelho": 1, "Laranja": 12, "Amarelo": 48, "Verde": 105, "Azul": 170}
    n = 0
    for d in dias:
        if d < INI:
            continue
        for _ in range(poisson(12)):
            n += 1
            r = pesos(risco)
            t["fact_atendimento_ps"].append([n, sk(d), novo(3), pesos(conv), R.choice([1, 3, 6, 7, 15, 16]), r,
                                             0 if r == "Vermelho" else max(0, round(R.gauss(espera[r], espera[r] * .35)))])

    usados = sorted({x[1] for x in t["fact_internacao"]} | {x[2] for x in t["fact_atendimento_ps"]})
    novo_sk = {p: i for i, p in enumerate(usados, 1)}
    t["dim_paciente"] = [[novo_sk[p], *pac[p - 1]] for p in usados]
    for x in t["fact_internacao"]:
        x[1] = novo_sk[x[1]]
    for x in t["fact_atendimento_ps"]:
        x[2] = novo_sk[x[2]]

    partes = {"Pessoal": .52, "Medicamentos": .18, "Materiais": .14, "Estrutura": .16}
    saldo = {i: round(x[3] * R.uniform(.7, 1.3)) for i, x in enumerate(ITENS, 1)}
    for am in MESES:
        m1 = am * 100 + 1
        ndias = (date(2026, am % 100 + 1, 1) - date(2026, am % 100, 1)).days
        for u, x in enumerate(UNIDADES, 1):
            pd = sum(v for (d, un), v in censo.items() if un == u and d.month == am % 100)
            for cat, f in partes.items():
                t["fact_custo"].append([m1, u, cat, round(pd * x[5] * f * R.uniform(.93, 1.08), 2)])
        for i, x in enumerate(ITENS, 1):
            ini, demanda = saldo[i], round(x[3] * R.uniform(.85, 1.15))
            ent = max(0, round((x[3] * 1.6 - ini) * R.uniform(.3, 1.15)))
            perda = round(x[3] * R.uniform(.004, .03)) if R.random() < .3 else 0
            cons = min(demanda, ini + ent - perda)
            rupt = min(ndias, math.ceil((demanda - cons) / demanda * ndias))
            saldo[i] = ini + ent - cons - perda
            t["fact_estoque_mensal"].append([m1, i, ini, ent, cons, perda, saldo[i], rupt])
    return t


AZUL, FUNDO = Font(name="Arial", size=10, color="0000FF"), PatternFill("solid", fgColor="FFFF00")
CAB = PatternFill("solid", fgColor="0F4C5C")
FOLGA = 1000  # linhas extras cobertas pelas fórmulas, para quem acrescentar dados


def planilha(t, destino):
    wb = Workbook()
    fonte, neg = Font(name="Arial", size=10), Font(name="Arial", size=10, bold=True)
    tit = Font(name="Arial", size=14, bold=True, color="0F4C5C")

    def faixa(tab, col):
        c = L(colunas(tab).index(col) + 1)
        return f"{tab}!${c}$2:${c}${len(t[tab]) + 1 + FOLGA}"

    def cab(ws, linha, nomes):
        for j, nome in enumerate(nomes, 1):
            c = ws.cell(linha, j, nome)
            c.font, c.fill = Font(name="Arial", size=10, bold=True, color="FFFFFF"), CAB
            c.alignment = Alignment(wrap_text=True, vertical="center")

    ws = wb.active
    ws.title = "Leia-me"
    for i, (a, b) in enumerate([
        ("Planilha de teste do motor hospitalar", None),
        ("Dados", "100% fictícios, gerados por gerar.py (seed 42). Período: janeiro a novembro de 2026."),
        ("Como testar", "Edite as abas dim_ e fact_, salve e abra o arquivo na aba Conexões da tela index.html."),
        ("Exemplo de linha", "fact_censo_diario: sk_tempo 20260101, sk_unidade 1, pacientes_dia 16, leitos_operacionais 20."),
        ("Chaves", "Colunas sk_ ligam os fatos às dimensões. Datas usam AAAAMMDD, por exemplo 20260315."),
        ("Painel", "Só as células amarelas são para editar: mês inicial e mês final."),
        ("Relações", "Conta valores sem correspondência na dimensão. O esperado é 0 em todas as linhas."),
        ("Limite", f"As fórmulas cobrem até {FOLGA} linhas novas em cada aba."),
        ("Permanência", "Pacientes-dia dividido por saídas. Mortalidade: óbitos dividido por saídas, sem ajuste de risco."),
        ("Paciente-dia", "Presente à meia-noite: o dia da entrada conta, o da alta não. Regra a validar com o hospital."),
        ("Premissas", "Leitos vêm do handoff. Ocupação, custos e mortalidade são hipóteses para teste, em gerar.py."),
    ], 1):
        ws.cell(i, 1, a).font = tit if i == 1 else neg
        if b:
            ws.cell(i, 2, b).font = fonte
    ws.column_dimensions["A"].width, ws.column_dimensions["B"].width = 24, 105

    ws = wb.create_sheet("Painel")
    ws["A1"], ws["A1"].font = "Indicadores por unidade", tit
    for i, (r, v) in enumerate([("Mês inicial (AAAAMM)", MESES[0]), ("Mês final (AAAAMM)", MESES[-1])], 3):
        ws.cell(i, 1, r).font = neg
        ws.cell(i, 2, v).font, ws.cell(i, 2).fill = AZUL, FUNDO
    cab(ws, 6, ["Unidade", "Pacientes-dia", "Leitos-dia", "Ocupação", "Saídas", "Óbitos", "Permanência (dias)",
                "Mortalidade", "Custo (R$)", "Custo por paciente-dia (R$)"])

    def per(tab, col):
        return f'{faixa(tab, col)},">="&$B$3*100+1,{faixa(tab, col)},"<="&$B$4*100+31'

    ult = 6 + len(UNIDADES)
    for i in range(1, len(UNIDADES) + 2):
        r, total = 6 + i, i > len(UNIDADES)

        def un(tab):
            return "" if total else f",{faixa(tab, 'sk_unidade')},{i}"
        ce, fi, cu = "fact_censo_diario", "fact_internacao", "fact_custo"
        vals = ["Hospital" if total else f"=dim_unidade!$B${i + 1}",
                f"=SUM(B7:B{ult})" if total else f"=SUMIFS({faixa(ce, 'pacientes_dia')},{per(ce, 'sk_tempo')}{un(ce)})",
                f"=SUM(C7:C{ult})" if total else f"=SUMIFS({faixa(ce, 'leitos_operacionais')},{per(ce, 'sk_tempo')}{un(ce)})",
                f"=IF(C{r}=0,0,B{r}/C{r})",
                f"=SUM(E7:E{ult})" if total else f"=COUNTIFS({per(fi, 'sk_tempo_alta')}{un(fi)})",
                f"=SUM(F7:F{ult})" if total else f"=COUNTIFS({per(fi, 'sk_tempo_alta')}{un(fi)},{faixa(fi, 'tipo_alta')},\"Óbito\")",
                f"=IF(E{r}=0,0,B{r}/E{r})", f"=IF(E{r}=0,0,F{r}/E{r})",
                f"=SUM(I7:I{ult})" if total else f"=SUMIFS({faixa(cu, 'valor')},{per(cu, 'sk_tempo')}{un(cu)})",
                f"=IF(B{r}=0,0,I{r}/B{r})"]
        for j, (v, f) in enumerate(zip(vals, ["@", "#,##0", "#,##0", "0.0%", "#,##0", "#,##0", "0.0", "0.0%", "#,##0", "#,##0"]), 1):
            c = ws.cell(r, j, v)
            c.font, c.number_format = neg if total else fonte, "General" if f == "@" else f
    ws.column_dimensions["A"].width = 26
    for j in range(2, 11):
        ws.column_dimensions[L(j)].width = 16
    ws.row_dimensions[6].height = 30

    ws = wb.create_sheet("Relações")
    cab(ws, 1, ["Fato", "Coluna (FK)", "Dimensão", "Chave (PK)", "Sem correspondência", "Resultado"])
    for i, (tab, col, ref) in enumerate(fks(), 2):
        pk = MODELO[ref][1][0]
        a, b = faixa(tab, col), faixa(ref, pk)
        for j, v in enumerate([tab, col, ref, pk, f'=SUMPRODUCT(({a}<>"")*(COUNTIF({b},{a})=0))',
                               f'=IF(E{i}=0,"OK","FALHA")'], 1):
            ws.cell(i, j, v).font = fonte
    for j, w in enumerate([24, 20, 20, 18, 20, 12], 1):
        ws.column_dimensions[L(j)].width = w

    for tab, linhas in t.items():
        ws = wb.create_sheet(tab)
        cols = colunas(tab)
        cab(ws, 1, cols)
        for lin in linhas:
            ws.append(lin)
        for j, c in enumerate(cols, 1):
            ws.column_dimensions[L(j)].width = 30 if c in ("nome", "descricao") else max(12, len(c) + 3)
        for lin in ws.iter_rows(min_row=2):
            for c in lin:
                c.font = fonte
                if cols[c.column - 1] == "data":
                    c.number_format = "yyyy-mm-dd"
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = ws.dimensions
        ws.sheet_properties.tabColor = "0F4C5C" if tab.startswith("dim") else "F47230"
    wb.save(destino)


def main():
    pasta = AQUI / "dados"
    refaz = "--zerar" in sys.argv or not pasta.exists()
    if refaz:
        t = gerar()
    else:
        t = ler_csv()
        for x in t["dim_tempo"]:
            x[1] = date.fromisoformat(x[1])
    (AQUI / "schema.sql").write_text(ddl(), encoding="utf-8")
    pasta.mkdir(exist_ok=True)
    for tab, linhas in t.items() if refaz else ():
        with open(AQUI / "dados" / f"{tab}.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(colunas(tab))
            w.writerows(linhas)
    planilha(t, AQUI / "planilha_teste.xlsx")
    conexoes = {
        "repositorio": "leomissio72-cpu/motor-ia-basiflux", "branch": "main", "pasta": "laboratorio",
        "tabelas": {k: f"dados/{k}.csv" for k in MODELO},
        "relacoes": [{"de": f"{a}.{b}", "para": f"{r}.{MODELO[r][1][0]}"} for a, b, r in fks()]}
    (AQUI / "conexoes.json").write_text(json.dumps(conexoes, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    carga = {"conexoes": conexoes, "modelo": {k: {"desc": d, "pk": pk, "cols": [dict(zip(("nome", "tipo", "fk", "nulo"), c)) for c in cols]}
                        for k, (d, pk, cols) in MODELO.items()}, "dados": t}
    js = json.dumps(carga, ensure_ascii=False, separators=(",", ":"), default=str).replace("<", "\\u003c")
    html = (AQUI / "tela.html").read_text(encoding="utf-8")
    sys.path.insert(0, str(AQUI / "conhecimento"))
    import montar
    saber = json.dumps(montar.para_tela(*montar.carregar()), ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    html = html.replace("__SABER_JS__", (AQUI / "saber.js").read_text(encoding="utf-8") + (AQUI / "decisao.js").read_text(encoding="utf-8")
                        + (AQUI / "espera.js").read_text(encoding="utf-8")
                        + (AQUI / "biblioteca.js").read_text(encoding="utf-8"))
    html = html.replace("__SABER__", saber).replace("__CARGA__", js).replace(
        "__FONTE__", "data:font/woff2;base64," + b64encode((AQUI / "fonte.woff2").read_bytes()).decode())
    (AQUI / "index.html").write_text(html, encoding="utf-8")
    print({k: len(v) for k, v in t.items()})


if __name__ == "__main__":
    main()
