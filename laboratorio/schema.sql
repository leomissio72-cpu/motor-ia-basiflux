-- Gerado por gerar.py a partir de modelo.py. Não edite à mão.

-- Um registro por dia
CREATE TABLE dim_tempo (
  sk_tempo INTEGER NOT NULL,
  data DATE NOT NULL,
  ano INTEGER NOT NULL,
  mes INTEGER NOT NULL,
  ano_mes INTEGER NOT NULL,
  dia_semana VARCHAR NOT NULL,
  PRIMARY KEY (sk_tempo)
);

-- Setores de internação
CREATE TABLE dim_unidade (
  sk_unidade INTEGER NOT NULL,
  nome VARCHAR NOT NULL,
  leitos INTEGER NOT NULL,
  PRIMARY KEY (sk_unidade),
  CHECK (leitos > 0)
);

-- Fonte pagadora
CREATE TABLE dim_convenio (
  sk_convenio INTEGER NOT NULL,
  nome VARCHAR NOT NULL,
  tipo VARCHAR NOT NULL,
  PRIMARY KEY (sk_convenio)
);

-- Diagnóstico principal
CREATE TABLE dim_cid (
  sk_cid INTEGER NOT NULL,
  codigo VARCHAR NOT NULL,
  descricao VARCHAR NOT NULL,
  PRIMARY KEY (sk_cid)
);

-- Médicos por código, sem nome
CREATE TABLE dim_medico (
  sk_medico INTEGER NOT NULL,
  codigo VARCHAR NOT NULL,
  especialidade VARCHAR NOT NULL,
  PRIMARY KEY (sk_medico)
);

-- Pacientes fictícios, sem nome
CREATE TABLE dim_paciente (
  sk_paciente INTEGER NOT NULL,
  sexo VARCHAR NOT NULL,
  faixa_etaria VARCHAR NOT NULL,
  PRIMARY KEY (sk_paciente)
);

-- Materiais e medicamentos
CREATE TABLE dim_item (
  sk_item INTEGER NOT NULL,
  nome VARCHAR NOT NULL,
  grupo VARCHAR NOT NULL,
  custo_unitario DOUBLE NOT NULL,
  PRIMARY KEY (sk_item)
);

-- Uma linha por internação
CREATE TABLE fact_internacao (
  sk_internacao INTEGER NOT NULL,
  sk_paciente INTEGER NOT NULL,
  sk_unidade INTEGER NOT NULL,
  sk_convenio INTEGER NOT NULL,
  sk_cid INTEGER NOT NULL,
  sk_medico INTEGER NOT NULL,
  sk_tempo_entrada INTEGER NOT NULL,
  sk_tempo_alta INTEGER,
  tipo_alta VARCHAR,
  PRIMARY KEY (sk_internacao),
  FOREIGN KEY (sk_paciente) REFERENCES dim_paciente(sk_paciente),
  FOREIGN KEY (sk_unidade) REFERENCES dim_unidade(sk_unidade),
  FOREIGN KEY (sk_convenio) REFERENCES dim_convenio(sk_convenio),
  FOREIGN KEY (sk_cid) REFERENCES dim_cid(sk_cid),
  FOREIGN KEY (sk_medico) REFERENCES dim_medico(sk_medico),
  FOREIGN KEY (sk_tempo_entrada) REFERENCES dim_tempo(sk_tempo),
  FOREIGN KEY (sk_tempo_alta) REFERENCES dim_tempo(sk_tempo),
  CHECK (sk_tempo_alta IS NULL OR sk_tempo_alta >= sk_tempo_entrada),
  CHECK ((sk_tempo_alta IS NULL) = (tipo_alta IS NULL))
);

-- Uma linha por unidade e dia
CREATE TABLE fact_censo_diario (
  sk_tempo INTEGER NOT NULL,
  sk_unidade INTEGER NOT NULL,
  pacientes_dia INTEGER NOT NULL,
  leitos_operacionais INTEGER NOT NULL,
  PRIMARY KEY (sk_tempo, sk_unidade),
  FOREIGN KEY (sk_tempo) REFERENCES dim_tempo(sk_tempo),
  FOREIGN KEY (sk_unidade) REFERENCES dim_unidade(sk_unidade),
  CHECK (pacientes_dia BETWEEN 0 AND leitos_operacionais)
);

-- Uma linha por mês, unidade e categoria
CREATE TABLE fact_custo (
  sk_tempo INTEGER NOT NULL,
  sk_unidade INTEGER NOT NULL,
  categoria VARCHAR NOT NULL,
  valor DOUBLE NOT NULL,
  PRIMARY KEY (sk_tempo, sk_unidade, categoria),
  FOREIGN KEY (sk_tempo) REFERENCES dim_tempo(sk_tempo),
  FOREIGN KEY (sk_unidade) REFERENCES dim_unidade(sk_unidade),
  CHECK (valor >= 0)
);

-- Uma linha por atendimento no pronto-socorro
CREATE TABLE fact_atendimento_ps (
  sk_atendimento INTEGER NOT NULL,
  sk_tempo INTEGER NOT NULL,
  sk_paciente INTEGER NOT NULL,
  sk_convenio INTEGER NOT NULL,
  sk_cid INTEGER NOT NULL,
  risco VARCHAR NOT NULL,
  espera_min INTEGER NOT NULL,
  PRIMARY KEY (sk_atendimento),
  FOREIGN KEY (sk_tempo) REFERENCES dim_tempo(sk_tempo),
  FOREIGN KEY (sk_paciente) REFERENCES dim_paciente(sk_paciente),
  FOREIGN KEY (sk_convenio) REFERENCES dim_convenio(sk_convenio),
  FOREIGN KEY (sk_cid) REFERENCES dim_cid(sk_cid),
  CHECK (espera_min >= 0)
);

-- Uma linha por cirurgia agendada
CREATE TABLE fact_cirurgia (
  sk_cirurgia INTEGER NOT NULL,
  sk_internacao INTEGER NOT NULL,
  sk_tempo INTEGER NOT NULL,
  sk_medico INTEGER NOT NULL,
  porte VARCHAR NOT NULL,
  duracao_min INTEGER NOT NULL,
  cancelada INTEGER NOT NULL,
  PRIMARY KEY (sk_cirurgia),
  FOREIGN KEY (sk_internacao) REFERENCES fact_internacao(sk_internacao),
  FOREIGN KEY (sk_tempo) REFERENCES dim_tempo(sk_tempo),
  FOREIGN KEY (sk_medico) REFERENCES dim_medico(sk_medico),
  CHECK (cancelada IN (0, 1))
);

-- Uma linha por mês e item
CREATE TABLE fact_estoque_mensal (
  sk_tempo INTEGER NOT NULL,
  sk_item INTEGER NOT NULL,
  qtd_inicial INTEGER NOT NULL,
  qtd_entrada INTEGER NOT NULL,
  qtd_consumo INTEGER NOT NULL,
  qtd_perda INTEGER NOT NULL,
  qtd_final INTEGER NOT NULL,
  dias_ruptura INTEGER NOT NULL,
  PRIMARY KEY (sk_tempo, sk_item),
  FOREIGN KEY (sk_tempo) REFERENCES dim_tempo(sk_tempo),
  FOREIGN KEY (sk_item) REFERENCES dim_item(sk_item),
  CHECK (qtd_final = qtd_inicial + qtd_entrada - qtd_consumo - qtd_perda),
  CHECK (qtd_final >= 0)
);
