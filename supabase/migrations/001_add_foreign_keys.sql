-- ============================================================
-- MIGRATION 001: Foreign Keys para integridade referencial
-- ============================================================
-- Objetivo: Garantir integridade referencial entre tabelas
-- ============================================================

-- ⚠️ IMPORTANTE: Executar query de verificação de órfãos ANTES de aplicar
-- Ver queries em 006_diagnostico_vagas.sql (matrículas órfãs, alunos inexistentes, etc.)
-- Só aplicar se queries retornarem 0 resultados.

-- ============================================================
-- 1. profiles.curso_id → cursos.id
-- ============================================================
ALTER TABLE profiles
DROP CONSTRAINT IF EXISTS fk_profiles_curso;

ALTER TABLE profiles
ADD CONSTRAINT fk_profiles_curso
FOREIGN KEY (curso_id) REFERENCES cursos(id)
ON DELETE SET NULL;  -- Se curso for deletado, zera o curso do aluno (não apaga aluno)

-- ============================================================
-- 2. disciplinas.curso_id → cursos.id
-- ============================================================
ALTER TABLE disciplinas
DROP CONSTRAINT IF EXISTS fk_disciplinas_curso;

ALTER TABLE disciplinas
ADD CONSTRAINT fk_disciplinas_curso
FOREIGN KEY (curso_id) REFERENCES cursos(id)
ON DELETE RESTRICT;  -- Não permite deletar curso com disciplinas vinculadas

-- ============================================================
-- 3. matriculas.aluno_id → profiles.id
-- ============================================================
ALTER TABLE matriculas
DROP CONSTRAINT IF EXISTS fk_matriculas_aluno;

ALTER TABLE matriculas
ADD CONSTRAINT fk_matriculas_aluno
FOREIGN KEY (aluno_id) REFERENCES profiles(id)
ON DELETE RESTRICT;  -- Impede exclusão de aluno com matrículas/histórico

-- ============================================================
-- 4. matriculas.disciplina_id → disciplinas.id
-- ============================================================
ALTER TABLE matriculas
DROP CONSTRAINT IF EXISTS fk_matriculas_disciplina;

ALTER TABLE matriculas
ADD CONSTRAINT fk_matriculas_disciplina
FOREIGN KEY (disciplina_id) REFERENCES disciplinas(id)
ON DELETE RESTRICT;  -- Impede exclusão de disciplina com matrículas/histórico

-- ============================================================
-- 5. historico_disciplinas.aluno_id → profiles.id
-- ============================================================
ALTER TABLE historico_disciplinas
DROP CONSTRAINT IF EXISTS fk_historico_aluno;

ALTER TABLE historico_disciplinas
ADD CONSTRAINT fk_historico_aluno
FOREIGN KEY (aluno_id) REFERENCES profiles(id)
ON DELETE RESTRICT;  -- Histórico acadêmico é imutável

-- ============================================================
-- 6. historico_disciplinas.disciplina_id → disciplinas.id
-- ============================================================
ALTER TABLE historico_disciplinas
DROP CONSTRAINT IF EXISTS fk_historico_disciplina;

ALTER TABLE historico_disciplinas
ADD CONSTRAINT fk_historico_disciplina
FOREIGN KEY (disciplina_id) REFERENCES disciplinas(id)
ON DELETE RESTRICT;  -- Não permite deletar disciplina com histórico

-- ============================================================
-- 7. notificacoes.referencia_id → profiles.id
-- ============================================================
-- ⚠️ VERIFICAR EXISTÊNCIA DA COLUNA ANTES DE APLICAR
-- Verificar se coluna referencia_id existe em notificacoes antes de aplicar
-- SELECT column_name FROM information_schema.columns
-- WHERE table_name = 'notificacoes' AND column_name = 'referencia_id';
-- Só aplicar se a coluna existir.

ALTER TABLE notificacoes
DROP CONSTRAINT IF EXISTS fk_notificacoes_referencia;

ALTER TABLE notificacoes
ADD CONSTRAINT fk_notificacoes_referencia
FOREIGN KEY (referencia_id) REFERENCES profiles(id)
ON DELETE SET NULL;  -- Se referência for deletada, mantém notificação sem referência

-- ============================================================
-- VERIFICAÇÃO PÓS-APLICAÇÃO
-- ============================================================
-- Executar após aplicar para confirmar:
-- SELECT * FROM information_schema.table_constraints
-- WHERE constraint_type = 'FOREIGN KEY' AND table_schema = 'public';