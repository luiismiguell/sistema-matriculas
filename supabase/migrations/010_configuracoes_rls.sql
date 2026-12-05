
-- ============================================================
-- MIGRATION 010: RLS configuracoes - período de rematrícula
-- ============================================================

-- Remover policy anterior, caso exista
DROP POLICY IF EXISTS
    "staff_manage_configuracoes_rematricula"
ON public.configuracoes;

-- Permitir leitura da configuração para funcionários
-- e superusuários.
CREATE POLICY "staff_select_configuracoes_rematricula"
ON public.configuracoes
FOR SELECT
TO authenticated
USING (
    chave = 'periodo_rematricula'
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.role IN ('funcionario', 'superusuario')
    )
);

-- Permitir inserção da configuração.
CREATE POLICY "staff_insert_configuracoes_rematricula"
ON public.configuracoes
FOR INSERT
TO authenticated
WITH CHECK (
    chave = 'periodo_rematricula'
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.role IN ('funcionario', 'superusuario')
    )
);

-- Permitir atualização da configuração.
CREATE POLICY "staff_update_configuracoes_rematricula"
ON public.configuracoes
FOR UPDATE
TO authenticated
USING (
    chave = 'periodo_rematricula'
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.role IN ('funcionario', 'superusuario')
    )
)
WITH CHECK (
    chave = 'periodo_rematricula'
    AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.role IN ('funcionario', 'superusuario')
    )
);

-- Não é concedida permissão de DELETE por esta migration.

-- ============================================================
-- VERIFICAÇÃO
-- ============================================================

SELECT
    policyname,
    cmd,
    roles,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename = 'configuracoes';
