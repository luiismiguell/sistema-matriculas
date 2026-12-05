-- ============================================================
-- MIGRATION 007: Trigger para criar perfil automaticamente
-- ============================================================
-- Objetivo: Criar perfil na tabela profiles quando usuário se cadastra via Auth
-- ============================================================

-- ============================================================
-- 1. FUNÇÃO PARA CRIAR PERFIL
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_role text := COALESCE(NEW.raw_user_meta_data->>'role', 'aluno');
    v_nome text := COALESCE(NEW.raw_user_meta_data->>'nome', split_part(NEW.email, '@', 1));
    v_matricula text := COALESCE(NEW.raw_user_meta_data->>'matricula', 'MAT-' || to_char(NEW.created_at, 'YYYY') || '-' || lpad((floor(random() * 90000) + 10000)::text, 5, '0'));
    v_telefone text := NEW.raw_user_meta_data->>'telefone';
BEGIN
    -- Validar role permitida para auto-cadastro
    IF v_role NOT IN ('aluno', 'professor') THEN
        v_role := 'aluno';
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        nome,
        telefone,
        role,
        matricula,
        status_conta,
        criado_em
    ) VALUES (
        NEW.id,
        NEW.email,
        v_nome,
        v_telefone,
        v_role,
        v_matricula,
        'ativo',
        NEW.created_at
    );

    RETURN NEW;
EXCEPTION
    WHEN unique_violation THEN
        -- Perfil já existe (pode acontecer em race conditions)
        RETURN NEW;
    WHEN others THEN
        -- Log error but don't block user creation
        RAISE WARNING 'Erro ao criar perfil para usuário %: %', NEW.id, SQLERRM;
        RETURN NEW;
END;
$$;

-- ============================================================
-- 2. TRIGGER NO auth.users
-- ============================================================
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- 3. GRANT PERMISSIONS
-- ============================================================
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO postgres, anon, authenticated, service_role;

-- ============================================================
-- VERIFICAÇÃO
-- ============================================================
-- SELECT * FROM information_schema.triggers WHERE trigger_name = 'on_auth_user_created';