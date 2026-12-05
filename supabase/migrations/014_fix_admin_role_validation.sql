-- ============================================================
-- MIGRATION 014: Correção de validação de papel administrativo
-- ============================================================
-- Problema: A validação de permissão deve rejeitar explicitamente
-- papéis nulos (NULL) nas funções admin_aprovar_matricula e
-- admin_rejeitar_matricula.
-- Correção: Buscar role em variável e validar com condição
-- v_role IS NULL OR v_role NOT IN ('funcionario', 'superusuario')
-- ============================================================

-- Remover versões anteriores
DROP FUNCTION IF EXISTS public.admin_aprovar_matricula(uuid);
DROP FUNCTION IF EXISTS public.admin_rejeitar_matricula(uuid, text);

-- ============================================================
-- 1. APROVAR MATRÍCULA (com validação de role NULL corrigida)
-- ============================================================

CREATE OR REPLACE FUNCTION public.admin_aprovar_matricula(
    p_matricula_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_matricula public.matriculas%ROWTYPE;
    v_role text;
BEGIN
    -- Validar usuário autenticado e papel (com rejeição explícita de NULL)
    SELECT p.role INTO v_role
    FROM public.profiles p
    WHERE p.id = auth.uid();

    IF auth.uid() IS NULL OR v_role IS NULL OR v_role NOT IN ('funcionario', 'superusuario') THEN
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Acesso negado'
        );
    END IF;

    -- Bloquear a matrícula durante a operação
    SELECT *
    INTO v_matricula
    FROM public.matriculas
    WHERE id = p_matricula_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Matrícula não encontrada'
        );
    END IF;

    IF v_matricula.status <> 'pendente' THEN
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Apenas matrículas pendentes podem ser aprovadas'
        );
    END IF;

    -- Atualizar a própria matrícula.
    -- O trigger de UPDATE deve validar e descontar a vaga.
    UPDATE public.matriculas
    SET status = 'confirmada'
    WHERE id = p_matricula_id
      AND status = 'pendente';

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Não foi possível atualizar a matrícula'
        );
    END IF;

    RETURN jsonb_build_object(
        'sucesso', true,
        'mensagem', 'Matrícula aprovada com sucesso',
        'matricula_id', p_matricula_id
    );

EXCEPTION
    WHEN SQLSTATE 'P0001' THEN
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', SQLERRM
        );

    WHEN unique_violation THEN
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Já existe uma matrícula para este aluno, disciplina e período'
        );

    WHEN OTHERS THEN
        RAISE WARNING 'Erro em admin_aprovar_matricula: %', SQLERRM;
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Erro interno ao aprovar matrícula'
        );
END;
$$;

-- ============================================================
-- 2. REJEITAR MATRÍCULA (com validação de role NULL corrigida)
-- ============================================================

CREATE OR REPLACE FUNCTION public.admin_rejeitar_matricula(
    p_matricula_id uuid,
    p_motivo text DEFAULT 'Rejeitada pela administração'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_matricula public.matriculas%ROWTYPE;
    v_was_confirmed boolean;
    v_role text;
BEGIN
    -- Validar usuário e papel (com rejeição explícita de NULL)
    SELECT p.role INTO v_role
    FROM public.profiles p
    WHERE p.id = auth.uid();

    IF auth.uid() IS NULL OR v_role IS NULL OR v_role NOT IN ('funcionario', 'superusuario') THEN
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Acesso negado'
        );
    END IF;

    -- Bloquear registro
    SELECT *
    INTO v_matricula
    FROM public.matriculas
    WHERE id = p_matricula_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Matrícula não encontrada'
        );
    END IF;

    IF v_matricula.status IN ('rejeitada', 'cancelada') THEN
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Matrícula já está ' || v_matricula.status
        );
    END IF;

    v_was_confirmed := v_matricula.status = 'confirmada';

    UPDATE public.matriculas
    SET
        status = 'rejeitada',
        motivo_rejeicao = COALESCE(
            NULLIF(trim(p_motivo), ''),
            'Rejeitada pela administração'
        ),
        rejeitado_em = now()
    WHERE id = p_matricula_id;

    RETURN jsonb_build_object(
        'sucesso', true,
        'mensagem',
            CASE
                WHEN v_was_confirmed
                THEN 'Matrícula rejeitada; o trigger deve devolver a vaga'
                ELSE 'Matrícula pendente rejeitada'
            END,
        'vaga_devolvida', v_was_confirmed
    );

EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Erro em admin_rejeitar_matricula: %', SQLERRM;
        RETURN jsonb_build_object(
            'sucesso', false,
            'erro', 'Erro interno ao rejeitar matrícula'
        );
END;
$$;

-- ============================================================
-- 3. PERMISSÕES
-- ============================================================

REVOKE ALL ON FUNCTION public.admin_aprovar_matricula(uuid)
FROM PUBLIC, anon;

REVOKE ALL ON FUNCTION public.admin_rejeitar_matricula(uuid, text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_aprovar_matricula(uuid)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.admin_rejeitar_matricula(uuid, text)
TO authenticated;

-- ============================================================
-- 4. VERIFICAÇÃO
-- ============================================================

SELECT
    p.oid::regprocedure AS assinatura,
    pg_get_function_result(p.oid) AS retorno
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
      'admin_aprovar_matricula',
      'admin_rejeitar_matricula'
  );