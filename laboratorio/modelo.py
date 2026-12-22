"""Modelo fato e dimensão do laboratório. Fonte única: daqui saem o schema.sql, a planilha e a tela.

Coluna: (nome, tipo, tabela referenciada ou None, aceita nulo). A primeira coluna da dimensão é a PK.
Reconstruído a partir do handoff; não é o schema original do motor.
"""

I, T, N, D = "INTEGER", "VARCHAR", "DOUBLE", "DATE"

MODELO = {
    "dim_tempo": ("Um registro por dia", ["sk_tempo"], [
        ("sk_tempo", I, None, 0), ("data", D, None, 0), ("ano", I, None, 0), ("mes", I, None, 0),
        ("ano_mes", I, None, 0), ("dia_semana", T, None, 0)]),
    "dim_unidade": ("Setores de internação", ["sk_unidade"], [
        ("sk_unidade", I, None, 0), ("nome", T, None, 0), ("leitos", I, None, 0)]),
    "dim_convenio": ("Fonte pagadora", ["sk_convenio"], [
        ("sk_convenio", I, None, 0), ("nome", T, None, 0), ("tipo", T, None, 0)]),
    "dim_cid": ("Diagnóstico principal", ["sk_cid"], [
        ("sk_cid", I, None, 0), ("codigo", T, None, 0), ("descricao", T, None, 0)]),
    "dim_medico": ("Médicos por código, sem nome", ["sk_medico"], [
        ("sk_medico", I, None, 0), ("codigo", T, None, 0), ("especialidade", T, None, 0)]),
    "dim_paciente": ("Pacientes fictícios, sem nome", ["sk_paciente"], [
        ("sk_paciente", I, None, 0), ("sexo", T, None, 0), ("faixa_etaria", T, None, 0)]),
    "dim_item": ("Materiais e medicamentos", ["sk_item"], [
        ("sk_item", I, None, 0), ("nome", T, None, 0), ("grupo", T, None, 0), ("custo_unitario", N, None, 0)]),
    "fact_internacao": ("Uma linha por internação", ["sk_internacao"], [
        ("sk_internacao", I, None, 0), ("sk_paciente", I, "dim_paciente", 0), ("sk_unidade", I, "dim_unidade", 0),
        ("sk_convenio", I, "dim_convenio", 0), ("sk_cid", I, "dim_cid", 0), ("sk_medico", I, "dim_medico", 0),
        ("sk_tempo_entrada", I, "dim_tempo", 0), ("sk_tempo_alta", I, "dim_tempo", 1), ("tipo_alta", T, None, 1)]),
    "fact_censo_diario": ("Uma linha por unidade e dia", ["sk_tempo", "sk_unidade"], [
        ("sk_tempo", I, "dim_tempo", 0), ("sk_unidade", I, "dim_unidade", 0),
        ("pacientes_dia", I, None, 0), ("leitos_operacionais", I, None, 0)]),
    "fact_custo": ("Uma linha por mês, unidade e categoria", ["sk_tempo", "sk_unidade", "categoria"], [
        ("sk_tempo", I, "dim_tempo", 0), ("sk_unidade", I, "dim_unidade", 0), ("categoria", T, None, 0),
        ("valor", N, None, 0)]),
    "fact_atendimento_ps": ("Uma linha por atendimento no pronto-socorro", ["sk_atendimento"], [
        ("sk_atendimento", I, None, 0), ("sk_tempo", I, "dim_tempo", 0), ("sk_paciente", I, "dim_paciente", 0),
        ("sk_convenio", I, "dim_convenio", 0), ("sk_cid", I, "dim_cid", 0), ("risco", T, None, 0),
        ("espera_min", I, None, 0)]),
    "fact_cirurgia": ("Uma linha por cirurgia agendada", ["sk_cirurgia"], [
        ("sk_cirurgia", I, None, 0), ("sk_internacao", I, "fact_internacao", 0), ("sk_tempo", I, "dim_tempo", 0),
        ("sk_medico", I, "dim_medico", 0), ("porte", T, None, 0), ("duracao_min", I, None, 0),
        ("cancelada", I, None, 0)]),
    "fact_estoque_mensal": ("Uma linha por mês e item", ["sk_tempo", "sk_item"], [
        ("sk_tempo", I, "dim_tempo", 0), ("sk_item", I, "dim_item", 0), ("qtd_inicial", I, None, 0),
        ("qtd_entrada", I, None, 0), ("qtd_consumo", I, None, 0), ("qtd_perda", I, None, 0),
        ("qtd_final", I, None, 0), ("dias_ruptura", I, None, 0)]),
}

CHECKS = {
    "dim_unidade": ["leitos > 0"],
    "fact_internacao": ["sk_tempo_alta IS NULL OR sk_tempo_alta >= sk_tempo_entrada",
                        "(sk_tempo_alta IS NULL) = (tipo_alta IS NULL)"],
    "fact_censo_diario": ["pacientes_dia BETWEEN 0 AND leitos_operacionais"],
    "fact_custo": ["valor >= 0"],
    "fact_atendimento_ps": ["espera_min >= 0"],
    "fact_cirurgia": ["cancelada IN (0, 1)"],
    "fact_estoque_mensal": ["qtd_final = qtd_inicial + qtd_entrada - qtd_consumo - qtd_perda", "qtd_final >= 0"],
}


def colunas(tabela):
    return [c[0] for c in MODELO[tabela][2]]


def fks():
    return [(t, c, ref) for t, (_, _, cols) in MODELO.items() for c, _, ref, _ in cols if ref]


def ddl():
    partes = ["-- Gerado por gerar.py a partir de modelo.py. Não edite à mão."]
    for t, (desc, pk, cols) in MODELO.items():
        linhas = [f"  {c} {tipo}{'' if nulo else ' NOT NULL'}" for c, tipo, _, nulo in cols]
        linhas.append(f"  PRIMARY KEY ({', '.join(pk)})")
        linhas += [f"  FOREIGN KEY ({c}) REFERENCES {r}({MODELO[r][1][0]})" for c, _, r, _ in cols if r]
        linhas += [f"  CHECK ({c})" for c in CHECKS.get(t, [])]
        partes.append(f"-- {desc}\nCREATE TABLE {t} (\n" + ",\n".join(linhas) + "\n);")
    return "\n\n".join(partes) + "\n"
