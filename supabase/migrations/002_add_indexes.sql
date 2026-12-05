-- ============================================================
-- MIGRATION 002: Índices para performance
-- ============================================================
-- Objetivo: Criar índices para otimizar queries frequentes
-- Identificadas na auditoria do código JavaScript
-- ============================================================

-- ============================================================
-- 1. ÍNDICES PARA MATRICULAS
-- ============================================================

-- Query: dashboard-aluno.js:247 - buscar matrículas do aluno por período
-- idx_matriculas_aluno_periodo REMOVIDO (redundante com composto)

-- Query: dashboard-admin.js:57, dashboard-funcionario.js:93 - matrículas por status e período
CREATE INDEX IF NOT EXISTS idx_matriculas_status_periodo
ON matriculas (status, periodo_letivo);

-- Query: matricula.js:984 - verificar matrícula existente (aluno + disciplina + período)
CREATE INDEX IF NOT EXISTS idx_matriculas_aluno_disciplina_periodo
ON matriculas (aluno_id, disciplina_id, periodo_letivo);

-- Query: rematricula.js:122 - verificar matrícula existente no período alvo
-- Já coberto por idx_matriculas_aluno_disciplina_periodo

-- Query: dashboard-aluno.js:238 - fallback vw_situacao_matriculas_aluno
CREATE INDEX IF NOT EXISTS idx_matriculas_aluno_status_periodo
ON matriculas (aluno_id, status, periodo_letivo);

-- ============================================================
-- 2. ÍNDICES PARA DISCIPLINAS
-- ============================================================

-- Query: gestao-cursos.js:74, matricula.js:126 - disciplinas por curso e status
CREATE INDEX IF NOT EXISTS idx_disciplinas_curso_status
ON disciplinas (curso_id, status);

-- Query: matricula.js:126 - filtro por curso_id
-- idx_disciplinas_curso REMOVIDO (redundante com idx_disciplinas_curso_status)

-- Query: rematricula.js:107 - buscar disciplina por id
-- PK já existe (id)

-- ============================================================
-- 3. ÍNDICES PARA AVISOS
-- ============================================================

-- Query: dashboard-aluno.js:56, dashboard-superusuario.js:166 - avisos por role e ativo
CREATE INDEX IF NOT EXISTS idx_avisos_destinatario_ativo
ON avisos (destinatario_role, ativo);

-- ============================================================
-- 4. ÍNDICES PARA NOTIFICACOES
-- ============================================================

-- Query: dashboard-superusuario.js:100 - notificações por role e lido
CREATE INDEX IF NOT EXISTS idx_notificacoes_role_lido
ON notificacoes (para_role, lido);

-- ============================================================
-- 5. ÍNDICES PARA PROFILES
-- ============================================================

-- Query: dashboard-funcionario.js:86, dashboard-superusuario.js:91 - buscar por role
CREATE INDEX IF NOT EXISTS idx_profiles_role
ON profiles (role);

-- Query: dashboard-funcionario.js:237 - busca por nome
CREATE INDEX IF NOT EXISTS idx_profiles_nome
ON profiles (nome);

-- ============================================================
-- 5. ÍNDICES PARA HISTORICO_DISCIPLINAS
-- ============================================================

-- Query: dashboard-aluno.js:99, reporte-matricula.js:304 - histórico por aluno
CREATE INDEX IF NOT EXISTS idx_historico_aluno
ON historico_disciplinas (aluno_id);

-- ============================================================
-- VERIFICAÇÃO PÓS-APLICAÇÃO
-- ============================================================
-- Executar após aplicar para confirmar:
-- SELECT indexname, tablename FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname;