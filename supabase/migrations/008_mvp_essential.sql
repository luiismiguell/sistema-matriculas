-- ============================================================
-- MIGRATION 008: MVP Essential - Mínimo para Autenticação e Perfil
-- ============================================================
-- Versão final: remove WHEN genérico, restringe grants, search_path='',
-- remove políticas permissivas antigas, qualifica tudo explicitamente.
-- ============================================================
-- INSTRUÇÃO: Execute no SQL Editor do Supabase Dashboard
-- ============================================================

-- ============================================================
-- 1. FUNÇÕES AUXILIARES SECURITY DEFINER (search_path = '')
-- ============================================================
-- search_path vazio força qualificação explícita de todas as refs.
-- Grants apenas para authenticated (RLS policies) + service_role.
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role IN ('funcionario', 'superusuario') FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_superusuario()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT role = 'superusuario' FROM public.profiles WHERE id = auth.uid();
$$;

GRANT EXECUTE ON FUNCTION public.get_my_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_superusuario() TO authenticated, service_role;

-- ============================================================
-- 2. TRIGGER handle_new_user() - SEMPRE criado/atualizado
-- ============================================================
-- Colunas de public.profiles (conforme schema real):
--   id uuid, email text, nome text, telefone text, role text,
--   matricula text, curso_id uuid, status_conta text, criado_em timestamptz
-- Colunas de public.cursos:
--   id uuid, status text ('ativo'/'inativo')
-- Role SEMPRE 'aluno' no cadastro público. Erros não-únicos propagam.
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_role text := 'aluno';
    v_nome text := COALESCE(NEW.raw_user_meta_data->>'nome', split_part(NEW.email, '@', 1));
    v_matricula text := COALESCE(NEW.raw_user_meta_data->>'matricula', 'MAT-' || to_char(NEW.created_at, 'YYYY') || '-' || lpad((floor(random() * 90000) + 10000)::text, 5, '0'));
    v_telefone text := NEW.raw_user_meta_data->>'telefone';
    v_curso_id uuid := NEW.raw_user_meta_data->>'curso_id';
BEGIN
    -- Validar curso_id se fornecido
    IF v_curso_id IS NOT NULL THEN
        IF NOT EXISTS (SELECT 1 FROM public.cursos WHERE id = v_curso_id) THEN
            v_curso_id := NULL;
        END IF;
    END IF;

    INSERT INTO public.profiles (
        id, email, nome, telefone, role, matricula, curso_id, status_conta, criado_em
    ) VALUES (
        NEW.id, NEW.email, v_nome, v_telefone, v_role, v_matricula, v_curso_id, 'ativo', NEW.created_at
    );

    RETURN NEW;
EXCEPTION
    WHEN unique_violation THEN
        -- Conflito de PK (id) já existe: race condition, perfil já criado
        IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
            RETURN NEW;
        END IF;
        -- Outro unique_violation (ex: email, matricula): NÃO engolir
        RAISE;
END;
$$;

-- Trigger: criar apenas se não existir
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.triggers
        WHERE trigger_name = 'on_auth_user_created'
        AND event_object_schema = 'auth'
        AND event_object_table = 'users'
    ) THEN
        CREATE TRIGGER on_auth_user_created
        AFTER INSERT ON auth.users
        FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
        RAISE NOTICE 'Trigger on_auth_user_created criado';
    ELSE
        RAISE NOTICE 'Trigger on_auth_user_created já existe';
    END IF;
END $$;

GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

-- ============================================================
-- 3. FOREIGN KEY profiles.curso_id -> cursos.id
-- ============================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_profiles_curso' AND table_schema = 'public'
    ) THEN
        ALTER TABLE public.profiles
        ADD CONSTRAINT fk_profiles_curso
        FOREIGN KEY (curso_id) REFERENCES public.cursos(id)
        ON DELETE SET NULL;
        RAISE NOTICE 'FK fk_profiles_curso criada';
    ELSE
        RAISE NOTICE 'FK fk_profiles_curso já existe';
    END IF;
END $$;

-- ============================================================
-- 4. RLS POLICIES - MVP (profiles, cursos, disciplinas, matriculas)
-- ============================================================
-- Remove TODAS as políticas antigas conhecidas + permissivas genéricas.
-- Usa funções auxiliares is_staff()/is_superusuario() (SEM recursão).
-- Valores de status conferidos no schema real:
--   public.cursos.status = 'ativo'/'inativo'
--   public.disciplinas.status = 'ativa'/'inativa'
-- ============================================================

-- Habilitar RLS (idempotente)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cursos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disciplinas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matriculas ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 4.1 PROFILES
-- ============================================================
DROP POLICY IF EXISTS "aluno_select_own_profile" ON public.profiles;
DROP POLICY IF EXISTS "staff_select_all_profiles" ON public.profiles;
DROP POLICY IF EXISTS "aluno_update_own_profile" ON public.profiles;
DROP POLICY IF EXISTS "superusuario_all_profiles" ON public.profiles;
-- Políticas permissivas genéricas antigas
DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_all" ON public.profiles;
DROP POLICY IF EXISTS "enable_read_for_users" ON public.profiles;
DROP POLICY IF EXISTS "enable_insert_for_users" ON public.profiles;
DROP POLICY IF EXISTS "enable_update_for_users" ON public.profiles;
DROP POLICY IF EXISTS "enable_delete_for_users" ON public.profiles;

-- Aluno vê apenas seu próprio perfil
CREATE POLICY "aluno_select_own_profile" ON public.profiles
FOR SELECT TO authenticated
USING (id = auth.uid());

-- Staff vê todos (via função segura, sem recursão)
CREATE POLICY "staff_select_all_profiles" ON public.profiles
FOR SELECT TO authenticated
USING (public.is_staff());

-- Aluno atualiza apenas seu próprio perfil
CREATE POLICY "aluno_update_own_profile" ON public.profiles
FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- Superusuario gerencia todos
CREATE POLICY "superusuario_all_profiles" ON public.profiles
FOR ALL TO authenticated
USING (public.is_superusuario())
WITH CHECK (public.is_superusuario());

-- ============================================================
-- 4.2 CURSOS (status = 'ativo'/'inativo')
-- ============================================================
DROP POLICY IF EXISTS "authenticated_select_ativos_cursos" ON public.cursos;
DROP POLICY IF EXISTS "staff_select_all_cursos" ON public.cursos;
DROP POLICY IF EXISTS "staff_manage_cursos" ON public.cursos;
DROP POLICY IF EXISTS "cursos_select_policy" ON public.cursos;
DROP POLICY IF EXISTS "cursos_insert_policy" ON public.cursos;
DROP POLICY IF EXISTS "cursos_update_policy" ON public.cursos;
DROP POLICY IF EXISTS "cursos_delete_policy" ON public.cursos;
DROP POLICY IF EXISTS "cursos_all" ON public.cursos;
DROP POLICY IF EXISTS "enable_read_for_users" ON public.cursos;
DROP POLICY IF EXISTS "enable_insert_for_users" ON public.cursos;
DROP POLICY IF EXISTS "enable_update_for_users" ON public.cursos;
DROP POLICY IF EXISTS "enable_delete_for_users" ON public.cursos;

-- Todos autenticados veem cursos ativos
CREATE POLICY "authenticated_select_ativos_cursos" ON public.cursos
FOR SELECT TO authenticated
USING (status = 'ativo');

-- Staff gerencia cursos
CREATE POLICY "staff_manage_cursos" ON public.cursos
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

-- ============================================================
-- 4.3 DISCIPLINAS (status = 'ativa'/'inativa')
-- ============================================================
DROP POLICY IF EXISTS "aluno_select_disciplinas_curso" ON public.disciplinas;
DROP POLICY IF EXISTS "staff_select_all_disciplinas" ON public.disciplinas;
DROP POLICY IF EXISTS "staff_manage_disciplinas" ON public.disciplinas;
DROP POLICY IF EXISTS "disciplinas_select_policy" ON public.disciplinas;
DROP POLICY IF EXISTS "disciplinas_insert_policy" ON public.disciplinas;
DROP POLICY IF EXISTS "disciplinas_update_policy" ON public.disciplinas;
DROP POLICY IF EXISTS "disciplinas_delete_policy" ON public.disciplinas;
DROP POLICY IF EXISTS "disciplinas_all" ON public.disciplinas;
DROP POLICY IF EXISTS "enable_read_for_users" ON public.disciplinas;
DROP POLICY IF EXISTS "enable_insert_for_users" ON public.disciplinas;
DROP POLICY IF EXISTS "enable_update_for_users" ON public.disciplinas;
DROP POLICY IF EXISTS "enable_delete_for_users" ON public.disciplinas;

-- Alunos veem disciplinas ativas do seu curso OU em que estão matriculados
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
            AND m.disciplina_id = public.disciplinas.id
            AND m.status = 'confirmada'
        )
    )
);

-- Staff gerencia disciplinas
CREATE POLICY "staff_manage_disciplinas" ON public.disciplinas
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

-- ============================================================
-- 4.4 MATRICULAS
-- ============================================================
DROP POLICY IF EXISTS "aluno_select_own_matriculas" ON public.matriculas;
DROP POLICY IF EXISTS "aluno_insert_own_matriculas" ON public.matriculas;
DROP POLICY IF EXISTS "aluno_update_own_matriculas" ON public.matriculas;
DROP POLICY IF EXISTS "staff_select_all_matriculas" ON public.matriculas;
DROP POLICY IF EXISTS "staff_manage_matriculas" ON public.matriculas;
DROP POLICY IF EXISTS "matriculas_select_policy" ON public.matriculas;
DROP POLICY IF EXISTS "matriculas_insert_policy" ON public.matriculas;
DROP POLICY IF EXISTS "matriculas_update_policy" ON public.matriculas;
DROP POLICY IF EXISTS "matriculas_delete_policy" ON public.matriculas;
DROP POLICY IF EXISTS "matriculas_all" ON public.matriculas;
DROP POLICY IF EXISTS "enable_read_for_users" ON public.matriculas;
DROP POLICY IF EXISTS "enable_insert_for_users" ON public.matriculas;
DROP POLICY IF EXISTS "enable_update_for_users" ON public.matriculas;
DROP POLICY IF EXISTS "enable_delete_for_users" ON public.matriculas;

-- Aluno vê apenas suas próprias matrículas
CREATE POLICY "aluno_select_own_matriculas" ON public.matriculas
FOR SELECT TO authenticated
USING (aluno_id = auth.uid());

-- Aluno insere suas matrículas
CREATE POLICY "aluno_insert_own_matriculas" ON public.matriculas
FOR INSERT TO authenticated
WITH CHECK (aluno_id = auth.uid());

-- Aluno atualiza suas matrículas (cancelar, etc)
CREATE POLICY "aluno_update_own_matriculas" ON public.matriculas
FOR UPDATE TO authenticated
USING (aluno_id = auth.uid())
WITH CHECK (aluno_id = auth.uid());

-- Staff gerencia todas as matrículas
CREATE POLICY "staff_manage_matriculas" ON public.matriculas
FOR ALL TO authenticated
USING (public.is_staff())
WITH CHECK (public.is_staff());

-- ============================================================
-- 5. VERIFICAÇÃO PÓS-EXECUÇÃO
-- ============================================================
-- Trigger:
-- SELECT trigger_name FROM information_schema.triggers WHERE event_object_schema = 'auth' AND event_object_table = 'users';
-- Políticas:
-- SELECT policyname, tablename FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename, policyname;
-- Funções auxiliares:
-- SELECT proname FROM pg_proc WHERE proname IN ('get_my_role','is_staff','is_superusuario','handle_new_user') AND pronamespace = 'public'::regnamespace;

-- ============================================================
-- FIM DO MVP ESSENCIAL
-- ============================================================
-- Próximas migrações (após validar auth):
-- - 003_vagas_trigger.sql (trigger de vagas com locks)
-- - 001_add_foreign_keys.sql (FKs restantes)
-- - 002_add_indexes.sql (índices)
-- - View vw_situacao_matriculas_aluno
-- - RPCs limpas (005_rpc_vagas_cleanup.sql final)