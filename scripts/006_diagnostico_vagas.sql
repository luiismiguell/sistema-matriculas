-- ============================================================
-- SCRIPT: Diagnóstico de integridade de vagas
-- ============================================================
-- Objetivo: Queries para verificar integridade de vagas_disponiveis
-- antes e depois da aplicação do trigger.
-- ============================================================
-- NOTA: Este NÃO é uma migration executável. É um script de diagnóstico.
-- Execute manualmente no SQL Editor do Supabase para diagnóstico.
-- ============================================================

-- ============================================================
-- 1. DIAGNÓSTICO COMPLETO: Integridade por disciplina
-- ============================================================
-- Retorna divergência entre vagas_disponiveis armazenado vs calculado
-- Divergência = 0 significa integridade perfeita
SELECT
  d.id,
  d.codigo,
  d.nome,
  d.vagas_totais,
  d.vagas_disponiveis AS armazenado,
  COUNT(m.id) FILTER (WHERE m.status = 'confirmada') AS matriculas_confirmadas,
  (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada')) AS calculado,
  (d.vagas_disponiveis - (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada'))) AS divergencia,
  CASE
    WHEN (d.vagas_disponiveis - (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada'))) = 0
    THEN 'OK'
    ELSE 'DIVERGÊNCIA'
  END AS status
FROM disciplinas d
LEFT JOIN matriculas m ON m.disciplina_id = d.id
GROUP BY d.id, d.codigo, d.nome, d.vagas_totais, d.vagas_disponiveis
ORDER BY
  CASE WHEN (d.vagas_disponiveis - (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada'))) = 0 THEN 1 ELSE 0 END,
  d.codigo;

-- ============================================================
-- 2. RESUMO GERAL
-- ============================================================
SELECT
  COUNT(*) AS total_disciplinas,
  COUNT(*) FILTER (WHERE divergencia = 0) AS ok,
  COUNT(*) FILTER (WHERE divergencia <> 0) AS com_divergencia,
  SUM(ABS(divergencia)) AS soma_divergencias_absoluta
FROM (
  SELECT
    d.id,
    (d.vagas_disponiveis - (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada'))) AS divergencia
  FROM disciplinas d
  LEFT JOIN matriculas m ON m.disciplina_id = d.id
  GROUP BY d.id, d.vagas_totais, d.vagas_disponiveis
) sub;

-- ============================================================
-- 3. DISCIPLINAS COM DIVERGÊNCIA (DETALHE)
-- ============================================================
SELECT
  d.codigo,
  d.nome,
  d.vagas_totais,
  d.vagas_disponiveis AS armazenado,
  COUNT(m.id) FILTER (WHERE m.status = 'confirmada') AS confirmadas,
  d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada') AS calculado,
  d.vagas_disponiveis - (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada')) AS divergencia
FROM disciplinas d
LEFT JOIN matriculas m ON m.disciplina_id = d.id
GROUP BY d.id, d.codigo, d.nome, d.vagas_totais, d.vagas_disponiveis
HAVING d.vagas_disponiveis - (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada')) <> 0
ORDER BY ABS(d.vagas_disponiveis - (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada'))) DESC;

-- ============================================================
-- 4. VERIFICAÇÃO DE CONSTRAINT VIOLATIONS
-- ============================================================
SELECT
  id,
  codigo,
  vagas_totais,
  vagas_disponiveis,
  CASE
    WHEN vagas_disponiveis < 0 THEN 'NEGATIVA'
    WHEN vagas_disponiveis > vagas_totais THEN 'ACIMA_DO_TOTAL'
    ELSE 'OK'
  END AS status_constraint
FROM disciplinas
WHERE vagas_disponiveis < 0 OR vagas_disponiveis > vagas_totais;

-- ============================================================
-- 5. MATRÍCULAS ÓRFÃS (disciplina_id inexistente)
-- ============================================================
SELECT m.id, m.disciplina_id, m.aluno_id, m.status
FROM matriculas m
LEFT JOIN disciplinas d ON d.id = m.disciplina_id
WHERE d.id IS NULL;

-- ============================================================
-- 6. MATRÍCULAS COM ALUNO INEXISTENTE
-- ============================================================
SELECT m.id, m.aluno_id, m.disciplina_id, m.status
FROM matriculas m
LEFT JOIN profiles p ON p.id = m.aluno_id
WHERE p.id IS NULL;

-- ============================================================
-- 7. MATRÍCULAS DUPLICADAS (mesmo aluno, disciplina, período, status confirmada)
-- ============================================================
SELECT
  aluno_id,
  disciplina_id,
  periodo_letivo,
  count(*) as qtd
FROM matriculas
WHERE status = 'confirmada'
GROUP BY aluno_id, disciplina_id, periodo_letivo
HAVING count(*) > 1;

-- ============================================================
-- 8. VAGAS NEGATIVAS OU ACIMA DO TOTAL
-- ============================================================
SELECT id, codigo, nome, vagas_totais, vagas_disponiveis
FROM disciplinas
WHERE vagas_disponiveis < 0 OR vagas_disponiveis > vagas_totais;

-- ============================================================
-- 9. RESUMO EXECUTIVO PARA RELATÓRIO
-- ============================================================
SELECT
  'Total Disciplinas' AS metrica, COUNT(*)::text AS valor FROM disciplinas
UNION ALL
SELECT 'Com Divergência', COUNT(*)::text FROM (
  SELECT d.id
  FROM disciplinas d
  LEFT JOIN matriculas m ON m.disciplina_id = d.id
  GROUP BY d.id, d.vagas_totais, d.vagas_disponiveis
  HAVING d.vagas_disponiveis - (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada')) <> 0
) sub
UNION ALL
SELECT 'Soma Divergências Absolutas', SUM(ABS(d.vagas_disponiveis - (d.vagas_totais - COUNT(m.id) FILTER (WHERE m.status = 'confirmada'))))::text
FROM disciplinas d
LEFT JOIN matriculas m ON m.disciplina_id = d.id
GROUP BY d.id, d.vagas_totais, d.vagas_disponiveis;

-- ============================================================
-- QUERIES ADICIONAIS RECOMENDADAS (FALTANTES NO ORIGINAL)
-- ============================================================

-- Triggers existentes em matriculas
SELECT * FROM information_schema.triggers
WHERE event_object_table = 'matriculas' AND trigger_schema = 'public';

-- Definições das RPCs
SELECT pg_get_functiondef(oid)
FROM pg_proc
WHERE proname IN ('confirmar_matricula_completa', 'cancelar_matricula_aluno', 'enviar_mensagem_coordenacao');

-- RLS policies atuais
SELECT * FROM pg_policies WHERE schemaname = 'public';

-- Grants existentes
SELECT grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public';

-- Triggers existentes em matriculas (detalhado)
SELECT * FROM information_schema.triggers
WHERE event_object_table = 'matriculas';

-- View vw_situacao_matriculas_aluno existe?
SELECT * FROM pg_views WHERE viewname = 'vw_situacao_matriculas_aluno';

-- FK constraints atuais
SELECT * FROM information_schema.table_constraints
WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public';

-- Grants existentes
SELECT grantee, privilege_type
FROM information_schema.table_privileges
WHERE table_schema = 'public';