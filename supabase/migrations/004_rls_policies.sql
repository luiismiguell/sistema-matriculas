-- ============================================================
-- MIGRATION 004: RLS Policies por Role
-- ============================================================
-- Objetivo: Configurar Row Level Security com policies por role
-- aluno, funcionario, superusuario
-- ============================================================

-- Habilitar RLS nas tabelas principais
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cursos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disciplinas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matriculas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_disciplinas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fila_espera_nova ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documentos_medicos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avisos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notificacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracoes ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- PROFILES
-- ============================================================

-- Aluno vê apenas seu próprio perfil
DROP POLICY IF EXISTS "aluno_select_own_profile" ON public.profiles;
CREATE POLICY "aluno_select_own_profile" ON public.profiles
FOR SELECT TO authenticated
USING (id = auth.uid());

-- Funcionário e superusuario veem todos os perfis
DROP POLICY IF EXISTS "staff_select_all_profiles" ON public.profiles;
CREATE POLICY "staff_select_all_profiles" ON public.profiles
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- Aluno pode atualizar seu próprio perfil (nome, telefone)
DROP POLICY IF EXISTS "aluno_update_own_profile" ON public.profiles;
CREATE POLICY "aluno_update_own_profile" ON public.profiles
FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- Superusuario pode inserir/atualizar/deletar qualquer perfil (via Edge Function)
DROP POLICY IF EXISTS "superusuario_all_profiles" ON public.profiles;
CREATE POLICY "superusuario_all_profiles" ON public.profiles
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role = 'superusuario'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role = 'superusuario'
  )
);

-- ============================================================
-- CURSOS
-- ============================================================

-- Todos autenticados podem ver cursos ativos
DROP POLICY IF EXISTS "authenticated_select_ativos_cursos" ON public.cursos;
CREATE POLICY "authenticated_select_ativos_cursos" ON public.cursos
FOR SELECT TO authenticated
USING (status = 'ativo');

-- Funcionário e superusuario veem todos os cursos
DROP POLICY IF EXISTS "staff_select_all_cursos" ON public.cursos;
CREATE POLICY "staff_select_all_cursos" ON public.cursos
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- Funcionário e superusuario gerenciam cursos
DROP POLICY IF EXISTS "staff_manage_cursos" ON public.cursos;
CREATE POLICY "staff_manage_cursos" ON public.cursos
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- ============================================================
-- DISCIPLINAS
-- ============================================================

-- Alunos veem disciplinas ativas do seu curso
DROP POLICY IF EXISTS "aluno_select_disciplinas_curso" ON public.disciplinas;
CREATE POLICY "aluno_select_disciplinas_curso" ON public.disciplinas
FOR SELECT TO authenticated
USING (
  status = 'ativa'
  AND (
    curso_id IN (
      SELECT curso_id FROM public.profiles WHERE id = auth.uid()
    )
    OR EXISTS (
      SELECT 1 FROM public.matriculas m
      WHERE m.aluno_id = auth.uid()
      AND m.disciplina_id = disciplinas.id
      AND m.status = 'confirmada'
    )
  )
);

-- Funcionário e superusuario veem todas as disciplinas
DROP POLICY IF EXISTS "staff_select_all_disciplinas" ON public.disciplinas;
CREATE POLICY "staff_select_all_disciplinas" ON public.disciplinas
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- Funcionário e superusuario gerenciam disciplinas
DROP POLICY IF EXISTS "staff_manage_disciplinas" ON public.disciplinas;
CREATE POLICY "staff_manage_disciplinas" ON public.disciplinas
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- ============================================================
-- MATRICULAS
-- ============================================================

-- Aluno vê apenas suas próprias matrículas
DROP POLICY IF EXISTS "aluno_select_own_matriculas" ON public.matriculas;
CREATE POLICY "aluno_select_own_matriculas" ON public.matriculas
FOR SELECT TO authenticated
USING (aluno_id = auth.uid());

-- Aluno insere suas matrículas (status pendente ou confirmada via RPC)
DROP POLICY IF EXISTS "aluno_insert_own_matriculas" ON public.matriculas;
CREATE POLICY "aluno_insert_own_matriculas" ON public.matriculas
FOR INSERT TO authenticated
WITH CHECK (aluno_id = auth.uid());

-- Aluno atualiza suas matrículas (cancelar, etc)
DROP POLICY IF EXISTS "aluno_update_own_matriculas" ON public.matriculas;
CREATE POLICY "aluno_update_own_matriculas" ON public.matriculas
FOR UPDATE TO authenticated
USING (aluno_id = auth.uid())
WITH CHECK (aluno_id = auth.uid());

-- Funcionário e superusuario veem todas as matrículas
DROP POLICY IF EXISTS "staff_select_all_matriculas" ON public.matriculas;
CREATE POLICY "staff_select_all_matriculas" ON public.matriculas
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- Funcionário e superusuario gerenciam todas as matrículas (aprovar, rejeitar, cancelar)
DROP POLICY IF EXISTS "staff_manage_matriculas" ON public.matriculas;
CREATE POLICY "staff_manage_matriculas" ON public.matriculas
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- ============================================================
-- HISTORICO_DISCIPLINAS
-- ============================================================

-- Aluno vê apenas seu histórico
DROP POLICY IF EXISTS "aluno_select_own_historico" ON public.historico_disciplinas;
CREATE POLICY "aluno_select_own_historico" ON public.historico_disciplinas
FOR SELECT TO authenticated
USING (aluno_id = auth.uid());

-- Funcionário e superusuario veem todo histórico
DROP POLICY IF EXISTS "staff_select_all_historico" ON public.historico_disciplinas;
CREATE POLICY "staff_select_all_historico" ON public.historico_disciplinas
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- ============================================================
-- FILA_ESPERA_NOVA
-- ============================================================

-- Aluno vê sua posição na fila
DROP POLICY IF EXISTS "aluno_select_own_fila" ON public.fila_espera_nova;
CREATE POLICY "aluno_select_own_fila" ON public.fila_espera_nova
FOR SELECT TO authenticated
USING (aluno_id = auth.uid());

-- Aluno entra na fila
DROP POLICY IF EXISTS "aluno_insert_own_fila" ON public.fila_espera_nova;
CREATE POLICY "aluno_insert_own_fila" ON public.fila_espera_nova
FOR INSERT TO authenticated
WITH CHECK (aluno_id = auth.uid());

-- Funcionário e superusuario veem e gerenciam fila
DROP POLICY IF EXISTS "staff_manage_fila" ON public.fila_espera_nova;
CREATE POLICY "staff_manage_fila" ON public.fila_espera_nova
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- ============================================================
-- DOCUMENTOS_MEDICOS
-- ============================================================

-- Aluno vê seus próprios documentos
DROP POLICY IF EXISTS "aluno_select_own_documentos" ON public.documentos_medicos;
CREATE POLICY "aluno_select_own_documentos" ON public.documentos_medicos
FOR SELECT TO authenticated
USING (aluno_id = auth.uid());

-- Aluno insere seus documentos
DROP POLICY IF EXISTS "aluno_insert_own_documentos" ON public.documentos_medicos;
CREATE POLICY "aluno_insert_own_documentos" ON public.documentos_medicos
FOR INSERT TO authenticated
WITH CHECK (aluno_id = auth.uid());

-- Funcionário e superusuario veem e gerenciam todos
DROP POLICY IF EXISTS "staff_manage_documentos" ON public.documentos_medicos;
CREATE POLICY "staff_manage_documentos" ON public.documentos_medicos
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- ============================================================
-- AVISOS
-- ============================================================

-- Todos veem avisos ativos para seu role
DROP POLICY IF EXISTS "authenticated_select_avisos" ON public.avisos;
CREATE POLICY "authenticated_select_avisos" ON public.avisos
FOR SELECT TO authenticated
USING (
  ativo = true
  AND (
    destinatario_role = 'todos'
    OR destinatario_role = (
      SELECT role FROM public.profiles WHERE id = auth.uid()
    )
  )
);

-- Funcionário e superusuario gerenciam avisos
DROP POLICY IF EXISTS "staff_manage_avisos" ON public.avisos;
CREATE POLICY "staff_manage_avisos" ON public.avisos
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- ============================================================
-- NOTIFICACOES
-- ============================================================

-- Usuário vê notificações para seu role
DROP POLICY IF EXISTS "authenticated_select_notificacoes" ON public.notificacoes;
CREATE POLICY "authenticated_select_notificacoes" ON public.notificacoes
FOR SELECT TO authenticated
USING (
  para_role = 'todos'
  OR para_role = (
    SELECT role FROM public.profiles WHERE id = auth.uid()
  )
);

-- Usuário marca suas notificações como lidas
DROP POLICY IF EXISTS "authenticated_update_own_notificacoes" ON public.notificacoes;
CREATE POLICY "authenticated_update_own_notificacoes" ON public.notificacoes
FOR UPDATE TO authenticated
USING (
  para_role = 'todos'
  OR para_role = (
    SELECT role FROM public.profiles WHERE id = auth.uid()
  )
)
WITH CHECK (
  para_role = 'todos'
  OR para_role = (
    SELECT role FROM public.profiles WHERE id = auth.uid()
  )
);

-- Funcionário e superusuario gerenciam notificações
DROP POLICY IF EXISTS "staff_manage_notificacoes" ON public.notificacoes;
CREATE POLICY "staff_manage_notificacoes" ON public.notificacoes
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role IN ('funcionario', 'superusuario')
  )
);

-- ============================================================
-- CONFIGURACOES
-- ============================================================

-- Apenas superusuario gerencia configurações
DROP POLICY IF EXISTS "superusuario_manage_configuracoes" ON public.configuracoes;
CREATE POLICY "superusuario_manage_configuracoes" ON public.configuracoes
FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role = 'superusuario'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid()
    AND p.role = 'superusuario'
  )
);

-- ============================================================
-- VERIFICAÇÃO PÓS-APLICAÇÃO
-- ============================================================
-- SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
-- FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname;