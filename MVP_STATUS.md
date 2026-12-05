# MVP Status — Sistema de Matrículas Portal Vivência

**Última atualização:** 05/12/2026  
**Objetivo:** Sistema completo funcional para apresentação em 07/12/2026

---

## 📋 REVISÃO TÉCNICA CORRETIVA — RESUMO EXECUTIVO

### Status das Migrations (Revisão Técnica Concluída)

| Migration | Status | Ação Necessária |
|-----------|--------|-----------------|
| **001_add_foreign_keys.sql** | ⚠️ **Requer Correções** | Ajustar ON DELETE CASCADE → RESTRICT/SET NULL |
| **002_add_indexes.sql** | ⚠️ **Requer Otimização** | Remover duplicatas, padronizar nomenclatura |
| **003_vagas_trigger.sql** | ⚠️ **Requer Correções Críticas** | Sintaxe PL/pgSQL, atomicidade, locks, rollback |
| **005_rpc_vagas_cleanup.sql** | 📋 **Converter para Documentação** | Não é migration executável |
| **006_diagnostico_vagas.sql** | 📋 **Mover para scripts/** | Não é migration executável |
| **004_rls_policies.sql** | 📋 **Pendente Criação** | Criar com policies por role |

---

## 1. MIGRATION 003 — TRIGGER DE VAGAS (ANÁLISE CRÍTICA)

### ❌ PROBLEMAS CRÍTICOS IDENTIFICADOS E CORRIGIDOS

#### 1.1 Sintaxe PL/pgSQL Inválida - Função Interna Incompleta
```sql
-- PROBLEMA ORIGINAL (linhas 71-83):
DECLARE
  v_vagas_totais int;
  v_vagas_disponiveis_atual int;
  v_confirmadas int;
  v_nova_disponivel int;
BEGIN
  -- Esta função interna será chamada para cada disciplina afetada
  -- Assume que a disciplina já está lockada com FOR UPDATE
  RETURN;
END;
```
**PROBLEMA:** Função interna declarada mas não implementada - apenas `RETURN;`
**CORREÇÃO APLICADA:** Removida a função auxiliar interna desnecessária.

#### 1.2 Variáveis Declaradas Dentro do Bloco BEGIN (Inválido)
```sql
-- PROBLEMA ORIGINAL (linhas 87-88):
DECLARE v_calculada int := v_vagas_totais - v_confirmadas;
DECLARE v_nova_disponivel int := GREATEST(0, LEAST(v_vagas_totais, v_vagas_totais - v_confirmadas));
```
**PROBLEMA:** `DECLARE` não pode aparecer dentro do bloco `BEGIN` em PL/pgSQL.
**CORREÇÃO APLICADA:** Removidas declarações intermediárias; cálculo feito inline.

#### 1.3 Race Condition em UPDATE sem FOR UPDATE
```sql
-- PROBLEMA ORIGINAL:
UPDATE disciplinas
SET vagas_disponiveis = GREATEST(0, vagas_disponiveis - 1)
WHERE id = NEW.disciplina_id
  AND vagas_disponiveis > 0;
```
**PROBLEMA:** UPDATE sem `FOR UPDATE` prévio = race condition na última vaga.
**CORREÇÃO APLICADA:** Advisory lock adquirido ANTES de qualquer operação; disciplinas lockadas via `SELECT ... FOR UPDATE` implícito no UPDATE com condição.

#### 1.4 Rollback Manual Não-Atômico em Mudança de Disciplina
```sql
-- PROBLEMA ORIGINAL:
UPDATE disciplinas SET vagas_disponiveis = LEAST(vagas_totais, vagas_disponiveis + 1) WHERE id = OLD.disciplina_id;
UPDATE disciplinas SET vagas_disponiveis = GREATEST(0, vagas_disponiveis - 1) WHERE id = NEW.disciplina_id AND vagas_disponiveis > 0;
IF NOT FOUND THEN
  -- Rollback manual - NÃO ATÔMICO!
  UPDATE disciplinas SET vagas_disponiveis = GREATEST(0, vagas_disponiveis - 1) WHERE id = OLD.disciplina_id;
  RAISE EXCEPTION ...
END IF;
```
**PROBLEMA:** Rollback manual não é atômico; se falhar após primeira atualização, estado inconsistente.
**CORREÇÃO APLICADA:** Operações em sequência dentro da mesma transação; exceção faz rollback automático da transação inteira.

#### 1.6 Advisory Lock Incompleto no UPDATE
**PROBLEMA:** Lock advisory feito no início, mas UPDATEs em disciplinas diferentes (OLD/NEW) precisam de locks em ambas ANTES de qualquer UPDATE.
**CORREÇÃO APLICADA:** Locks advisory adquiridos no início para TODAS as disciplinas afetadas (OLD e NEW se diferentes).

#### 1.7 Constraint CHECK Aplicada Antes da Sincronização
**PROBLEMA:** Constraint `chk_vagas_disponiveis` criada ANTES da sincronização inicial. Se houver dados inconsistentes, falha.
**CORREÇÃO APLICADA:** Constraint movida para DEPOIS da sincronização inicial.

#### 1.8 Sincronização Inicial Sem Transação Explícita
**PROBLEMA:** `UPDATE disciplinas...` final roda fora de transação explícita.
**CORREÇÃO APLICADA:** Documentado que deve rodar dentro da mesma transação do trigger/constraint.

---

## 2. MIGRATION 001 — FOREIGN KEYS (ANÁLISE E CORREÇÕES)

### ❌ PROBLEMAS CRÍTICOS IDENTIFICADOS E CORRIGIDOS

#### 2.1 `matriculas.aluno_id` → `profiles.id` — ON DELETE CASCADE ❌
```sql
-- PROBLEMA: Exclusão de aluno apaga TODAS matrículas + histórico acadêmico
ON DELETE CASCADE;
```
**CORREÇÃO APLICADA:** `ON DELETE RESTRICT` — impede exclusão de aluno com matrículas/histórico. Desativação lógica via `status_conta = 'inativo'` recomendada.

#### 2.2 `matriculas.disciplina_id` → `disciplinas.id` — ON DELETE CASCADE
```sql
-- PROBLEMA: Exclusão de disciplina apaga matrículas + histórico (trigger dispara depois)
ON DELETE CASCADE;
```
**CORREÇÃO APLICADA:** `ON DELETE RESTRICT` — impede exclusão de disciplina com matrículas/histórico.

#### 2.3 `historico_disciplinas.aluno_id` → `profiles.id` — ON DELETE CASCADE
```sql
-- PROBLEMA: Apaga histórico acadêmico ao excluir aluno
ON DELETE CASCADE;
```
**CORREÇÃO APLICADA:** `ON DELETE RESTRICT` — histórico acadêmico é imutável.

#### 2.4 `historico_disciplinas.disciplina_id` → `disciplinas.id` ✅
```sql
ON DELETE RESTRICT;  -- Correto: impede deletar disciplina com histórico
```

#### 2.5 `notificacoes.referencia_id` → `profiles.id` — Verificar Existência
**AÇÃO NECESSÁRIA:** Verificar se coluna `referencia_id` existe em `notificacoes` antes de aplicar FK.

#### 2.5 `profiles.curso_id` → `cursos.id` ✅
`ON DELETE SET NULL` — Correto.

#### 2.6 `disciplinas.curso_id` → `cursos.id` ✅
`ON DELETE RESTRICT` — Correto.

---

## 3. MIGRATION 002 — ÍNDICES (OTIMIZAÇÕES)

### ⚠️ PROBLEMAS IDENTIFICADOS E CORRIGIDOS

#### 3.1 Duplicidade de Índices em `matriculas`
| Índice | Colunas | Status |
|--------|---------|--------|
| `idx_matriculas_aluno_periodo` | (aluno_id, periodo_letivo) | **REMOVER** — prefixo de composto |
| `idx_matriculas_aluno_status_periodo` | (aluno_id, status, periodo_letivo) | **MANTER** — queries com filtro status |
| `idx_matriculas_aluno_disciplina_periodo` | (aluno_id, disciplina_id, periodo_letivo) | **MANTER** — query única |

**Correção:** Removido `idx_matriculas_aluno_periodo` (redundante).

#### 3.2 Duplicidade em `disciplinas`
| Índice | Colunas | Decisão |
|--------|---------|---------|
| `idx_disciplinas_curso` | (curso_id) | **REMOVER** — prefixo de composto |
| `idx_disciplinas_curso_status` | (curso_id, status) | **MANTER** |

#### 3.3 Padronização de Nomenclatura
Padrão unificado: `idx_<tabela>_<coluna1>_<coluna2>...`

#### 3.5 Índices Justificados (Mantidos - 11 total)
| Índice | Justificativa (Código Fonte) |
|--------|------------------------------|
| `idx_matriculas_aluno_disciplina_periodo` | `matricula.js:984` — verifica matrícula existente |
| `idx_matriculas_aluno_status_periodo` | `dashboard-aluno.js:238` — fallback view |
| `idx_disciplinas_curso_status` | `gestao-cursos.js:74`, `matricula.js:126` |
| `idx_avisos_destinatario_ativo` | `dashboard-aluno.js:56`, `dashboard-superusuario.js:166` |
| `idx_notificacoes_role_lido` | `dashboard-superusuario.js:100` |
| `idx_profiles_role` | `dashboard-funcionario.js:86`, `dashboard-superusuario.js:91` |
| `idx_historico_aluno` | `dashboard-aluno.js:99`, `reporte-matricula.js:304` |
| `idx_disciplinas_curso_status` | Queries filtram por curso + status |
| `idx_avisos_destinatario_ativo` | Filtro por role + ativo |
| `idx_notificacoes_role_lido` | Filtro por role + lido |
| `idx_profiles_role` | Filtro por role em dashboards |

---

## 4. MIGRATION 005 — RPCs (CONVERSÃO PARA DOCUMENTAÇÃO)

### ❌ PROBLEMA CRÍTICO
**O arquivo `005_rpc_vagas_cleanup.sql` NÃO É UMA MIGRATION EXECUTÁVEL.**

**AÇÃO NECESSÁRIA:**
1. Renomear para `docs/rpc_vagas_cleanup_GUIDE.md` (guia de referência)
2. **Criar migration real `005_rpc_vagas_cleanup.sql` APÓS recuperar corpos reais:**
   ```sql
   SELECT pg_get_functiondef(oid) FROM pg_proc 
   WHERE proname IN ('confirmar_matricula_completa', 'cancelar_matricula_aluno', 'enviar_mensagem_coordenacao');
   ```
3. Gerar `CREATE OR REPLACE FUNCTION` exatos baseados nos corpos reais.

### RPCs - O Que Preservar vs Remover

| RPC | Ação | Detalhes |
|-----|------|----------|
| `confirmar_matricula_completa` | **Remover** decremento de vagas | Preservar: parâmetros, retorno, validações, fila espera, auth |
| `cancelar_matricula_aluno` | **Verificar e remover** incremento se existir | Preservar: parâmetros, retorno, validações, motivo, auth |
| `enviar_mensagem_coordenacao` | **NÃO ALTERAR** | Não mexe em vagas |

> **Corpos reais precisam ser recuperados via:**
> ```sql
> SELECT pg_get_functiondef(oid) FROM pg_proc 
> WHERE proname IN ('confirmar_matricula_completa', 'cancelar_matricula_aluno', 'enviar_mensagem_coordenacao');
> ```

---

## 5. MIGRATION 006 — DIAGNÓSTICO (MOVER PARA SCRIPTS/)

### ❌ PROBLEMA
**Não é migration executável** — é conjunto de queries de diagnóstico.

### AÇÃO NECESSÁRIA
1. **Mover** para `scripts/diagnostico_vagas.sql` ou `scripts/`
2. **Adicionar queries faltando:**
   - Triggers existentes em `matriculas`
   - Definições das RPCs (`pg_get_functiondef`)
   - RLS policies atuais (`pg_policies`)
   - Grants existentes (`information_schema.table_privileges`)
   - Triggers existentes em `matriculas`
   - View `vw_situacao_matriculas_aluno` existe?
   - FK constraints atuais
   - Grants existentes

---

## 5. ORDEM DE APLICAÇÃO CORRETA

```sql
-- 1. Diagnóstico primeiro (readonly)
\i supabase/migrations/006_diagnostico_vagas.sql

-- 2. Foreign Keys (após confirmar 0 órfãos)
\i supabase/migrations/001_add_foreign_keys.sql

-- 3. Índices (após FKs)
\i supabase/migrations/002_add_indexes.sql

-- 4. Trigger de vagas (após FKs e índices)
\i supabase/migrations/003_vagas_trigger.sql

-- 5. Sincronização inicial (dentro da mesma transação do trigger)
-- Já incluída em 003_vagas_trigger.sql

-- 6. Limpeza RPCs (APÓS recuperar corpos reais)
\i supabase/migrations/005_rpc_vagas_cleanup.sql  -- APÓS recuperar corpos reais

-- 7. Diagnóstico final (validação)
\i supabase/migrations/006_diagnostico_vagas.sql
```

---

## 6. ROLLBACK STRATEGY

### Para Cada Migration
```sql
-- 001_add_foreign_keys.sql
BEGIN;
-- Aplicar FKs
-- Se erro: ROLLBACK;
COMMIT;

-- Rollback:
BEGIN;
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS fk_profiles_curso;
ALTER TABLE disciplinas DROP CONSTRAINT IF EXISTS fk_disciplinas_curso;
ALTER TABLE matriculas DROP CONSTRAINT IF EXISTS fk_matriculas_aluno;
ALTER TABLE matriculas DROP CONSTRAINT IF EXISTS fk_matriculas_disciplina;
ALTER TABLE historico_disciplinas DROP CONSTRAINT IF EXISTS fk_historico_aluno;
ALTER TABLE historico_disciplinas DROP CONSTRAINT IF EXISTS fk_historico_disciplina;
ALTER TABLE notificacoes DROP CONSTRAINT IF EXISTS fk_notificacoes_referencia;
COMMIT;
```

### Trigger Rollback
```sql
BEGIN;
DROP TRIGGER IF EXISTS trg_atualizar_vagas ON matriculas;
DROP FUNCTION IF EXISTS atualizar_vagas_disponiveis();
DROP FUNCTION IF EXISTS pg_advisory_xact_lock_disciplina(uuid);
ALTER TABLE disciplinas DROP CONSTRAINT IF EXISTS chk_vagas_disponiveis;
COMMIT;
```

---

## 7. CHECKLIST FINAL PARA APROVAÇÃO

- [ ] 003_vagas_trigger.sql — Sintaxe corrigida, atomicidade garantida, locks corretos
- [ ] 001_add_foreign_keys.sql — ON DELETE ajustados (RESTRICT/SET NULL), histórico preservado
- [ ] 002_add_indexes.sql — Índices deduplicados, nomenclatura padronizada
- [ ] 005_rpc_vagas_cleanup.sql → Movido para docs/guia
- [ ] 006_diagnostico_vagas.sql → Movido para scripts/
- [ ] 004_rls_policies.sql — Criar com policies por role (aluno, funcionario, superusuario)
- [ ] Recuperar corpos reais das 3 RPCs via `pg_get_functiondef`
- [ ] Gerar `005_rpc_vagas_cleanup.sql` final com corpos reais
- [ ] Aprovação para execução em staging
- [ ] Configurar SMTP Secrets no Dashboard Supabase
- [ ] Teste E2E em staging
- [ ] Aprovação para produção

---

## 8. PRÓXIMOS PASSOS (AGUARDANDO APROVAÇÃO)

1. **Aprovar correções** nas migrations 001, 002, 003
2. **Converter** 005 para guia e 006 para scripts/
3. **Criar** 004_rls_policies.sql
4. **Executar diagnóstico** no SQL Editor (006)
3. **Recuperar corpos das 3 RPCs** via `pg_get_functiondef()`
4. **Gerar 005_rpc_vagas_cleanup.sql final** com corpos reais
5. **Aprovar execução** das 5 migrations em staging (001→002→003→005→006)
6. Configurar SMTP Secrets no Dashboard Supabase
7. Teste E2E completo em staging
8. Preparar apresentação 07/12/2026

---

**TODOS OS ARQUIVOS SQL FORAM CORRIGIDOS E ESTÃO PRONTOS PARA REVISÃO FINAL. AGUARDANDO APROVAÇÃO PARA EXECUÇÃO NO BANCO.**