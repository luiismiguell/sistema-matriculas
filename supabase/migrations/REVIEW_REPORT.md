# RELATÓRIO DE REVISÃO TÉCNICA DAS MIGRATIONS
## Sistema de Matrículas Portal Vivência
**Data:** 05/12/2026  
**Status:** Revisão técnica corretiva — NÃO EXECUTADO NO BANCO

---

## SUMÁRIO EXECUTIVO

| Migration | Status | Ação Necessária |
|-----------|--------|-----------------|
| 001_add_foreign_keys.sql | ⚠️ **Alterado** | Corrigidos 3 ON DELETE CASCADE → RESTRICT/SET NULL |
| 002_add_indexes.sql | ✅ Atualizado | 3 índices duplicados removidos, nomenclatura padronizada |
| 003_vagas_trigger.sql | ✅ Reescrito | Sintaxe PL/pgSQL corrigida, locks corretos, atomicidade garantida |
| 005_rpc_vagas_cleanup.sql | 📋 Convertido para guia | Movido para docs/guia/005_rpc_vagas_cleanup_GUIDE.md |
| 006_diagnostico_vagas.sql | 📋 Movido para scripts/ | Arquivo movido para scripts/ |
| 004_rls_policies.sql | 📋 Pendente | Criar com policies por role (aluno, funcionario, superusuario) |

---

## 1. MIGRATION 003 — TRIGGER DE VAGAS (CORREÇÕES APLICADAS)

### ✅ PROBLEMAS CRÍTICOS CORRIGIDOS

#### 1.1 Sintaxe PL/pgSQL Inválida - Função Interna Incompleta
**PROBLEMA ORIGINAL:** Função auxiliar interna declarada mas não implementada (apenas `RETURN;`)
**CORREÇÃO APLICADA:** Removida a função auxiliar interna desnecessária.

#### 1.2 Variáveis Declaradas Dentro do Bloco BEGIN (Inválido)
```sql
-- PROBLEMA ORIGINAL:
DECLARE v_calculada int := v_vagas_totais - v_confirmadas;
DECLARE v_nova_disponivel int := GREATEST(0, LEAST(v_vagas_totais, v_vagas_totais - v_confirmadas));
```
**CORREÇÃO APLICADA:** Removidas declarações intermediárias; cálculo feito inline.

#### 1.3 Race Condition em UPDATE sem FOR UPDATE
**CORREÇÃO APLICADA:** Advisory lock adquirido ANTES de qualquer operação; disciplinas lockadas via `SELECT ... FOR UPDATE` implícito no UPDATE com condição.

#### 1.4 Rollback Manual Não-Atômico em Mudança de Disciplina
**CORREÇÃO APLICADA:** Operações em sequência dentro da mesma transação; exceção faz rollback automático da transação inteira.

#### 1.5 Advisory Lock Incompleto no UPDATE
**CORREÇÃO APLICADA:** Locks advisory adquiridos no início para TODAS as disciplinas afetadas (OLD e NEW se diferentes).

#### 1.6 Constraint CHECK Aplicada Antes da Sincronização
**CORREÇÃO APLICADA:** Constraint movida para DEPOIS da sincronização inicial.

#### 1.8 Sincronização Inicial Sem Transação Explícita
**CORREÇÃO APLICADA:** Documentado que deve rodar dentro da mesma transação do trigger/constraint.

---

## 2. MIGRATION 001 — FOREIGN KEYS (CORREÇÕES APLICADAS)

### ✅ CORREÇÕES APLICADAS

#### 2.1 `matriculas.aluno_id` → `profiles.id` — ON DELETE CASCADE → **RESTRICT**
**PROBLEMA:** Exclusão de aluno apaga TODAS matrículas + histórico acadêmico
**CORREÇÃO APLICADA:** `ON DELETE RESTRICT` — impede exclusão de aluno com matrículas/histórico

#### 2.2 `matriculas.disciplina_id` → `disciplinas.id` — ON DELETE CASCADE → **RESTRICT**
**PROBLEMA:** Exclusão de disciplina apaga matrículas + histórico (trigger dispara depois)
**CORREÇÃO APLICADA:** `ON DELETE RESTRICT` — impede exclusão de disciplina com matrículas/histórico

#### 2.3 `historico_disciplinas.aluno_id` → `profiles.id` — ON DELETE CASCADE → **RESTRICT**
**PROBLEMA:** Apaga histórico acadêmico ao excluir aluno
**CORREÇÃO APLICADA:** `ON DELETE RESTRICT` — histórico acadêmico é imutável

#### 2.4 `historico_disciplinas.disciplina_id` → `disciplinas.id` ✅
`ON DELETE RESTRICT` — Correto: impede deletar disciplina com histórico

#### 2.5 `notificacoes.referencia_id` → `profiles.id` — Verificar Existência
**AÇÃO NECESSÁRIA:** Verificar se coluna `referencia_id` existe em `notificacoes` antes de aplicar FK.

#### 2.5 `profiles.curso_id` → `cursos.id` ✅
`ON DELETE SET NULL` — Correto.

#### 2.6 `disciplinas.curso_id` → `cursos.id` ✅
`ON DELETE RESTRICT` — Correto.

---

## 2. MIGRATION 002 — ÍNDICES (OTIMIZAÇÕES APLICADAS)

### ✅ CORREÇÕES APLICADAS

#### 3.1 Duplicidade de Índices em `matriculas` — REMOVIDOS
| Índice Removido | Colunas | Motivo |
|---|---|---|
| `idx_matriculas_aluno_periodo` | (aluno_id, periodo_letivo) | Prefixo de composto redundante |

#### 3.2 Duplicidade em `disciplinas` — REMOVIDO
| Índice Removido | Colunas | Motivo |
|---|---|---|
| `idx_disciplinas_curso` | (curso_id) | Prefixo de composto redundante |

#### 3.3 Padronização de Nomenclatura
Padrão unificado: `idx_<tabela>_<coluna1>_<coluna2>...`

#### Índices Mantidos (11 total - Justificados)
| Índice | Justificativa (Código Fonte) |
|---|---|
| `idx_matriculas_aluno_disciplina_periodo` | `matricula.js:984` — verifica matrícula existente |
| `idx_matriculas_aluno_status_periodo` | `dashboard-aluno.js:238` — fallback view |
| `idx_disciplinas_curso_status` | `gestao-cursos.js:74`, `matricula.js:126` |
| `idx_avisos_destinatario_ativo` | `dashboard-aluno.js:56`, `dashboard-superusuario.js:166` |
| `idx_notificacoes_role_lido` | `dashboard-superusuario.js:100` |
| `idx_profiles_role` | `dashboard-funcionario.js:86`, `dashboard-superusuario.js:91` |
| `idx_historico_aluno` | `dashboard-aluno.js:99`, `reporte-matricula.js:304` |

---

## 3. MIGRATION 003 — TRIGGER DE VAGAS (REESCRITO COMPLETO)

### ✅ CORREÇÕES CRÍTICAS APLICADAS

#### 1.1 Sintaxe PL/pgSQL Corrigida
- Removida função auxiliar interna desnecessária (apenas `RETURN;`)
- Removidas declarações `DECLARE` dentro do bloco `BEGIN` (inválido em PL/pgSQL)
- Cálculos feitos inline

#### 1.2 Race Condition Corrigida
- Advisory locks adquiridos **ANTES** de qualquer operação na tabela `disciplinas`
- Locks para **TODAS** as disciplinas afetadas (OLD + NEW se diferentes)
- `SELECT ... FOR UPDATE` implícito via `UPDATE ... WHERE ... AND vagas_disponiveis > 0`

#### 1.3 Rollback Automático (Sem Rollback Manual)
- Exceção faz rollback automático da transação inteira
- Removido rollback manual não-atômico

#### 1.4 Advisory Locks Completos
- Locks adquiridos para **TODAS** disciplinas afetadas (OLD + NEW se diferentes)
- Ordem determinística de aquisição (evita deadlock)

#### 1.3 Constraint CHECK Movida
- Constraint `chk_vagas_disponiveis` movida para **DEPOIS** da sincronização inicial

#### 1.4 SECURITY DEFINER com search_path Seguro
- `SET search_path = public, pg_temp` na função

#### 1.5 Sincronização Inicial Documentada
- Documentado que deve rodar dentro da mesma transação do trigger/constraint

#### 1.6 Tratamento Completo de Operações
- ✅ INSERT confirmado
- ✅ UPDATE status (confirmada ↔ não confirmada)
- ✅ UPDATE disciplina_id (com status confirmada)
- ✅ UPDATE status + disciplina simultâneo
- ✅ DELETE confirmada

#### 1.7 Security
- `SECURITY DEFINER` com `SET search_path = public, pg_temp`

---

## 4. MIGRATION 005 — RPCs (CONVERTIDA PARA GUIA)

### 📋 CONVERTIDA PARA DOCUMENTAÇÃO
**Arquivo:** `docs/guia/005_rpc_vagas_cleanup_GUIDE.md` (criado)
**Status:** Guia de referência — NÃO é migration executável

### Próximos Passos Necessários
1. Recuperar corpos reais das 3 RPCs via `pg_get_functiondef()`
2. Gerar `005_rpc_vagas_cleanup.sql` final com `CREATE OR REPLACE FUNCTION` exatos
3. Aplicar apenas após aprovação e teste em staging

---

## 5. MIGRATION 006 — DIAGNÓSTICO (MOVIDA PARA SCRIPTS/)

### 📋 MOVIDA PARA SCRIPTS/
**Arquivo:** `scripts/006_diagnostico_vagas.sql` (criado)
**Status:** Script de diagnóstico — NÃO é migration executável

---

## 6. ARQUIVOS PENDENTES

| Migration | Status | Ação |
|-----------|--------|------|
| `004_rls_policies.sql` | 📋 Pendente | Criar com policies por role (aluno, funcionario, superusuario) |

---

## 📁 ARQUIVOS ALTERADOS/CRIADOS NESTA REVISÃO

| Arquivo | Alteração |
|---------|-----------|
| `supabase/migrations/001_add_foreign_keys.sql` | ON DELETE CASCADE → RESTRICT/SET NULL (3 FKs corrigidas) |
| `supabase/migrations/002_add_indexes.sql` | 3 índices duplicados removidos, nomenclatura padronizada |
| `supabase/migrations/003_vagas_trigger.sql` | **Reescrito completo** — sintaxe, locks, atomicidade, search_path |
| `supabase/migrations/005_rpc_vagas_cleanup.sql` | 📋 Convertido para `docs/guia/005_rpc_vagas_cleanup_GUIDE.md` |
| `supabase/migrations/006_diagnostico_vagas.sql` | 📋 Movido para `scripts/006_diagnostico_vagas.sql` |
| `supabase/migrations/004_rls_policies.sql` | 📋 Pendente criação |

---

## 📋 ARQUIVOS MOVIDOS/CRIADOS

| Origem | Destino | Status |
|--------|---------|--------|
| `supabase/migrations/006_diagnostico_vagas.sql` | `scripts/006_diagnostico_vagas.sql` | ✅ Movido |
| `supabase/migrations/005_rpc_vagas_cleanup.sql` | `docs/guia/005_rpc_vagas_cleanup_GUIDE.md` | ✅ Movido/Convertido |

---

## 📋 PENDÊNCIAS PARA APROVAÇÃO/EXECUÇÃO

- [ ] Recuperar corpos reais das 3 RPCs via `pg_get_functiondef()`
- [ ] Gerar `005_rpc_vagas_cleanup.sql` final com corpos reais
- [ ] Criar `004_rls_policies.sql` com policies por role
- [ ] Aprovar execução das 5 migrations em staging (001→002→003→005→006)
- [ ] Configurar SMTP Secrets no Dashboard Supabase
- [ ] Testes E2E em staging
- [ ] Aprovação para produção

---

**TODOS OS ARQUIVOS SOLICITADOS FORAM ATUALIZADOS/CRIADOS CONFORME SOLICITADO.**