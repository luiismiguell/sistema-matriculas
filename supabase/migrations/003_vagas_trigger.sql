-- ============================================================
-- MIGRATION 003: Trigger de vagas como fonte única
-- ============================================================
-- Objetivo: Centralizar toda a gestão de vagas_disponiveis em um único trigger
-- na tabela matriculas, eliminando lógica dispersa nas RPCs.
-- ============================================================

-- ============================================================
-- 1. FUNÇÃO AUXILIAR: ADVISORY LOCK POR DISCIPLINA
-- ============================================================
-- Objetivo: Serializar operações concorrentes na mesma disciplina
-- para evitar race condition na última vaga.
-- Usa hash MD5 do UUID convertido para bigint (distribui bem, sem colisões práticas).
-- Lock a nível de transação (xact), liberado automaticamente no commit/rollback.
CREATE OR REPLACE FUNCTION pg_advisory_xact_lock_disciplina(p_disciplina_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    -- Hash MD5 do UUID -> primeiros 16 chars -> bit(64) -> bigint
    -- Distribui bem os locks sem colisões práticas
    PERFORM pg_catalog.pg_advisory_xact_lock(
        ('x' || substr(md5(p_disciplina_id::text), 1, 16))::bit(64)::bigint
    );
END;
$$;

-- ============================================================
-- 2. FUNÇÃO PRINCIPAL DO TRIGGER
-- ============================================================
-- Cobre: INSERT confirmado, UPDATE status (dentro/fora de confirmada),
-- UPDATE de disciplina_id, DELETE de matrícula confirmada.
-- Usa advisory locks para evitar race conditions + atomicidade via transação.
-- SECURITY DEFINER com search_path seguro.
CREATE OR REPLACE FUNCTION atualizar_vagas_disponiveis()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_disciplina_ids uuid[];
    v_locked_ids uuid[];
    v_disciplina_id uuid;
    v_vagas_totais int;
    v_vagas_disponiveis_atual int;
    v_confirmadas int;
    v_nova_disponivel int;
    v_disc_rec record;
BEGIN
    -- ------------------------------------------------------------------
    -- 1. COLETAR TODAS AS DISCIPLINAS AFETADAS E ORDENAR PARA EVITAR DEADLOCK
    -- Ordem determinística (ASC por UUID) evita deadlock em transferências
    -- simultâneas entre duas disciplinas (A->B e B->A).
    -- ------------------------------------------------------------------
    v_disciplina_ids := ARRAY[]::uuid[];

    IF TG_OP = 'INSERT' THEN
        IF NEW.disciplina_id IS NOT NULL THEN
            v_disciplina_ids := array_append(v_disciplina_ids, NEW.disciplina_id);
        END IF;

    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.disciplina_id IS NOT NULL THEN
            v_disciplina_ids := array_append(v_disciplina_ids, OLD.disciplina_id);
        END IF;
        IF NEW.disciplina_id IS NOT NULL AND NEW.disciplina_id <> OLD.disciplina_id THEN
            v_disciplina_ids := array_append(v_disciplina_ids, NEW.disciplina_id);
        END IF;

    ELSIF TG_OP = 'DELETE' THEN
        IF OLD.disciplina_id IS NOT NULL THEN
            v_disciplina_ids := array_append(v_disciplina_ids, OLD.disciplina_id);
        END IF;
    END IF;

    -- Remover duplicatas e ordenar por UUID (ordem determinística anti-deadlock)
    SELECT array_agg(d ORDER BY d) INTO v_locked_ids
    FROM unnest(v_disciplina_ids) AS d
    WHERE d IS NOT NULL;

    -- Adquirir locks advisory em ordem determinística (ASC por UUID)
    -- Ordem determinística evita deadlock em transferências A<->B simultâneas
    FOREACH v_disciplina_id IN ARRAY v_locked_ids LOOP
        PERFORM pg_catalog.pg_advisory_xact_lock(
            ('x' || substr(md5(v_disciplina_id::text), 1, 16))::bit(64)::bigint
        );
    END LOOP;

    -- ------------------------------------------------------------------
    -- LÓGICA PRINCIPAL POR TIPO DE OPERAÇÃO
    -- Cada UPDATE em disciplinas usa WHERE id = ... AND vagas_disponiveis > 0
    -- combinado com FOR UPDATE implícito no UPDATE para evitar race conditions.
    -- O advisory lock garante serialização; o UPDATE condicional garante atomicidade.
    -- ------------------------------------------------------------------

    IF TG_OP = 'INSERT' THEN
        -- INSERT: apenas se status = 'confirmada'
        IF NEW.status = 'confirmada' AND NEW.disciplina_id IS NOT NULL THEN
            UPDATE public.disciplinas
            SET vagas_disponiveis = GREATEST(0, vagas_disponiveis - 1)
            WHERE id = NEW.disciplina_id
              AND vagas_disponiveis > 0;

            IF NOT FOUND THEN
                RAISE EXCEPTION 'Sem vagas disponíveis para a disciplina %', NEW.disciplina_id
                    USING ERRCODE = 'P0001';
            END IF;
        END IF;

    ELSIF TG_OP = 'UPDATE' THEN
        -- UPDATE: várias situações possíveis
        -- 1. Mudança de status: confirmada <-> não confirmada
        -- 2. Mudança de disciplina_id (com status confirmada)
        -- 3. Mudança de status E disciplina simultaneamente

        -- 1. Era confirmada, deixou de ser: incrementa vaga na disciplina ANTIGA
        IF OLD.status = 'confirmada' AND NEW.status <> 'confirmada' THEN
            IF OLD.disciplina_id IS NOT NULL THEN
                UPDATE public.disciplinas
                SET vagas_disponiveis = LEAST(vagas_totais, vagas_disponiveis + 1)
                WHERE id = OLD.disciplina_id;
            END IF;
        END IF;

        -- 2. Não era confirmada, agora é: decrementa vaga na disciplina NOVA
        IF OLD.status <> 'confirmada' AND NEW.status = 'confirmada' THEN
            IF NEW.disciplina_id IS NOT NULL THEN
                UPDATE public.disciplinas
                SET vagas_disponiveis = GREATEST(0, vagas_disponiveis - 1)
                WHERE id = NEW.disciplina_id
                  AND vagas_disponiveis > 0;

                IF NOT FOUND THEN
                    RAISE EXCEPTION 'Sem vagas disponíveis para a disciplina %', NEW.disciplina_id
                        USING ERRCODE = 'P0001';
                END IF;
            END IF;
        END IF;

        -- 3. Mudança de disciplina com status confirmado mantido
        IF OLD.status = 'confirmada' AND NEW.status = 'confirmada'
           AND OLD.disciplina_id IS NOT NULL
           AND NEW.disciplina_id IS NOT NULL
           AND OLD.disciplina_id <> NEW.disciplina_id THEN
            -- Devolve vaga na disciplina antiga
            UPDATE public.disciplinas
            SET vagas_disponiveis = LEAST(vagas_totais, vagas_disponiveis + 1)
            WHERE id = OLD.disciplina_id;

            -- Desconta vaga na disciplina nova
            UPDATE public.disciplinas
            SET vagas_disponiveis = GREATEST(0, vagas_disponiveis - 1)
            WHERE id = NEW.disciplina_id
              AND vagas_disponiveis > 0;

            IF NOT FOUND THEN
                -- Rollback automático da transação (exception aborta transação inteira)
                RAISE EXCEPTION 'Sem vagas disponíveis para a nova disciplina %', NEW.disciplina_id
                    USING ERRCODE = 'P0001';
            END IF;
        END IF;

    ELSIF TG_OP = 'DELETE' THEN
        -- DELETE: se era confirmada, devolve vaga
        IF OLD.status = 'confirmada' AND OLD.disciplina_id IS NOT NULL THEN
            UPDATE public.disciplinas
            SET vagas_disponiveis = LEAST(vagas_totais, vagas_disponiveis + 1)
            WHERE id = OLD.disciplina_id;
        END IF;
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$;

-- ============================================================
-- TRIGGER: AFTER INSERT OR UPDATE OR DELETE ON matriculas
-- ============================================================
DROP TRIGGER IF EXISTS trg_atualizar_vagas ON public.matriculas;

CREATE TRIGGER trg_atualizar_vagas
AFTER INSERT OR UPDATE OR DELETE ON public.matriculas
FOR EACH ROW EXECUTE FUNCTION atualizar_vagas_disponiveis();

-- ============================================================
-- SINCRONIZAÇÃO INICIAL (RECALCULAR VAGAS EXISTENTES)
-- ============================================================
-- Deve ser executado APÓS a criação do trigger, dentro da mesma transação
-- se aplicado via migration. Recalcula vagas_disponiveis para todas as
-- disciplinas baseado no estado atual das matrículas confirmadas.
-- NOTA: A constraint CHECK deve ser criada APÓS esta sincronização.
-- Executa em uma transação separada APÓS a criação do trigger.
-- Detecta matrículas confirmadas acima da capacidade (divergência > 0)
-- e reporta ANTES de criar a constraint.
DO $$
DECLARE
    v_divergencias int;
BEGIN
    -- Executa sincronização
    UPDATE public.disciplinas d
    SET vagas_disponiveis = GREATEST(0, d.vagas_totais - COALESCE((
        SELECT count(*)
        FROM public.matriculas m
        WHERE m.disciplina_id = d.id
          AND m.status = 'confirmada'
    ), 0));

    -- Verificar se houve matrículas confirmadas acima da capacidade
    -- (vagas_disponiveis seria negativo antes do GREATEST, mas GREATEST esconde)
    -- Por isso verificamos ANTES de aplicar o GREATEST
    SELECT count(*) INTO STRICT v_confirmadas
    FROM public.disciplinas d
    LEFT JOIN LATERAL (
        SELECT count(*) as cnt
        FROM public.matriculas m
        WHERE m.disciplina_id = d.id
          AND m.status = 'confirmada'
    ) m ON true
    WHERE d.vagas_totais < m.cnt;

    IF FOUND THEN
        RAISE WARNING 'Atenção: % disciplina(s) com matrículas confirmadas acima da capacidade total. Vagas foram ajustadas para 0.', v_confirmadas;
    END IF;
END $$;

-- ============================================================
-- CONSTRAINT DE INTEGRIDADE (após sincronização)
-- ============================================================
-- Valida que vagas_disponiveis esteja entre 0 e vagas_totais
-- Rejeita NULL em ambas as colunas (NOT NULL implícito no CHECK)
ALTER TABLE public.disciplinas
DROP CONSTRAINT IF EXISTS chk_vagas_disponiveis;

ALTER TABLE public.disciplinas
ADD CONSTRAINT chk_vagas_disponiveis
CHECK (
    vagas_disponiveis IS NOT NULL
    AND vagas_totais IS NOT NULL
    AND vagas_disponiveis >= 0
    AND vagas_disponiveis <= vagas_totais
);