# Guia de Limpeza de Lógica de Vagas nas RPCs
## Sistema de Matrículas Portal Vivência

> **IMPORTANTE:** Este documento é um **guia de referência**, NÃO uma migration executável.
> O arquivo original `supabase/migrations/005_rpc_vagas_cleanup.sql` foi convertido para este guia.
> A migration real `005_rpc_vagas_cleanup.sql` deve ser criada APÓS recuperar os corpos reais das RPCs.

---

## 1. RPC `confirmar_matricula_completa`

### AÇÃO NECESSÁRIA
**Remover exclusivamente** a lógica de decremento de `vagas_disponiveis`.

### O QUE PRESERVAR (intacto)
- Parâmetros: `p_aluno_id` (uuid), `p_disciplina_id` (uuid), `p_periodo_letivo` (text)
- Retorno: `{ sucesso: boolean, mensagem?: string, fila_espera?: boolean, erro?: string }`
- Validações existentes:
  - Aluno existe e está ativo
  - Disciplina existe e status='ativa'
  - Verificação de vagas (apenas validação, NÃO decrementa aqui)
  - Aluno não tem matrícula confirmada/pendente na mesma disciplina/período
  - Pré-requisitos (idade, laudo médico, disciplinas anteriores)
  - Fila de espera se vagas = 0
- Autorização: `SECURITY DEFINER` + validação `p_aluno_id = auth.uid()`
- Validação de pré-requisitos (idade, laudo médico, disciplinas anteriores)
- Lógica de fila de espera (se `vagas_disponiveis = 0` antes do trigger)

### O QUE REMOVER (exclusivamente)
```sql
-- REMOVER este bloco (onde quer que esteja na função):
UPDATE disciplinas
SET vagas_disponiveis = vagas_disponiveis - 1
WHERE id = p_disciplina_id;

-- OU variações como:
-- SET vagas_disponiveis = vagas_disponiveis - 1
-- WHERE id = p_disciplina_id;

-- O trigger fará o decremento automaticamente ao inserir matrícula com status='confirmada'.
```

### PASSOS PARA GERAR A MIGRATION REAL
1. **Recuperar corpo real da RPC:**
   ```sql
   SELECT pg_get_functiondef(oid) 
   FROM pg_proc 
   WHERE proname = 'confirmar_matricula_completa';
   ```

2. **Gerar migration real** `005_rpc_vagas_cleanup.sql` com `CREATE OR REPLACE FUNCTION` exato baseado no corpo real, removendo apenas a lógica de decremento de vagas.

---

## 2. RPC `cancelar_matricula_aluno`

### AÇÃO NECESSÁRIA
**Verificar se a RPC incrementa `vagas_disponiveis` e remover se fizer.**

### O QUE PRESERVAR (intacto)
- Parâmetros: `p_matricula_id` (uuid), `p_motivo` (text)
- Retorno: `{ sucesso: boolean, erro?: string }`
- Validações:
  - Matrícula existe e pertence ao aluno
  - Status é 'confirmada' ou 'pendente'
- Registro do motivo do cancelamento
- `SECURITY DEFINER`
- Autorização: `matricula.aluno_id = auth.uid()`

### SE A RPC INCREMENTA VAGAS (REMOVER)
```sql
-- REMOVER se existir:
UPDATE disciplinas
SET vagas_disponiveis = vagas_disponiveis + 1
WHERE id = (SELECT disciplina_id FROM matriculas WHERE id = p_matricula_id);

-- O trigger fará o incremento automaticamente ao deletar/atualizar a matrícula.
```

### PASSOS PARA GERAR A MIGRATION REAL
1. **Recuperar corpo real da RPC:**
   ```sql
   SELECT pg_get_functiondef(oid) 
   FROM pg_proc 
   WHERE proname = 'cancelar_matricula_aluno';
   ```

2. **Gerar migration real** `005_rpc_vagas_cleanup.sql` com `CREATE OR REPLACE FUNCTION` exato baseado no corpo real, removendo apenas a lógica de incremento de vagas (se existir).

---

## 3. RPC `enviar_mensagem_coordenacao`

### AÇÃO: **NÃO ALTERAR**

Esta RPC **não mexe em `vagas_disponiveis`**. Apenas cria registro em `avisos` com metadata do remetente.

### VERIFICAÇÃO NECESSÁRIA
Verificar se o corpo atual já inclui metadata do remetente (`remetente_id`, `remetente_nome`, `remetente_email`) no registro `avisos`. Se não, adicionar conforme auditoria anterior.

---

## PASSOS PARA GERAR A MIGRATION REAL 005

1. **Execute no Supabase SQL Editor:**
   ```sql
   SELECT pg_get_functiondef(oid) 
   FROM pg_proc 
   WHERE proname IN (
     'confirmar_matricula_completa', 
     'cancelar_matricula_aluno', 
     'enviar_mensagem_coordenacao'
   );
   ```

2. **Cole os resultados aqui** para que eu gere o `005_rpc_vagas_cleanup.sql` final com os corpos reais.

3. **Aguarde aprovação** para aplicar a migration em staging.

---

## CHECKLIST PARA APROVAÇÃO DA MIGRATION 005

- [ ] Corpos reais das 3 RPCs recuperados via `pg_get_functiondef()`
- [ ] `005_rpc_vagas_cleanup.sql` gerado com `CREATE OR REPLACE FUNCTION` exatos
- [ ] Lógica de vagas removida apenas das 2 RPCs necessárias
- [ ] `enviar_mensagem_coordenacao` verificada (metadata do remetente)
- [ ] Aprovação para execução em staging
- [ ] Teste E2E em staging
- [ ] Aprovação para produção