---
name: horario-role-fix
description: Atualização do horario.js para reconhecer funcionário na determinação do tipo
metadata:
  type: project
---

**Arquivo:** `assets/js/horario.js`

**Causa:**
O arquivo `horario.js` também tinha a mesma lógica defeituosa em `popularSidebar()`:
```javascript
const tipo = profile.role === 'admin' ? 'admin' : profile.role === 'superusuario' ? 'superusuario' : 'aluno';
```

**Correção Aplicada:**
1. Adicionada verificação para `funcionario` na determinação do tipo:
   ```javascript
   const papelPerfil = profile.role || 'aluno';
   const tipo = papelPerfil === 'admin' ? 'admin' : papelPerfil === 'superusuario' ? 'superusuario' : papelPerfil === 'funcionario' ? 'funcionario' : 'aluno';
   ```

2. Adicionado caso para badge "Funcionário" no sidebar

3. Adicionado array `linksFuncionario` com navegação adequada para dashboard-funcionario.html

4. Atualizada lógica de seleção de links para priorizar funcionario

**Impacto:**
- Quando um funcionário acessa a página de horário, ele agora vê a navegação correta
- O badge do sidebar mostra "Funcionário" com estilo apropriado
- Não há mais redirecionamento indevido ao dashboard-aluno

[[perfil-role-fix]] - Correção principal em perfil.js
[[perfil-access-issue]] - Problema original de acesso indevido