---
name: perfil-role-fix
description: Correção da identificação de tipo de usuário em perfil.html para reconhecer funcionário corretamente
metadata:
  type: project
---

**Causa Raiz Identificada:**
- `perfil.js` determinava tipo de usuário com padrão `'aluno'` para qualquer papel não reconhecido
- Código original: `const tipo = profile.role === 'admin' ? 'admin' : profile.role === 'superusuario' ? 'superusuario' : 'aluno';`
- Funcionário (`'funcionario'`) era tratado como aluno, causando redirecionamento para dashboard-aluno

**Correções Implementadas:**
1. Atualizado `perfil.js` para reconhecer hierarquia completa de papéis:
   ```javascript
   const papelPerfil = profile.role || 'aluno';
   const tipo = papelPerfil === 'admin' ? 'admin' : papelPerfil === 'superusuario' ? 'superusuario' : papelPerfil === 'funcionario' ? 'funcionario' : 'aluno';
   ```
2. Adicionada verificação de autorização para usuários não-alunos:
   - Funcionários/Admin devem ter dados completos (CPF, data_nascimento) antes de acessar perfil
   - Redirecionamento para `completar-dados.html` se necessário
3. Garantida renderização de navegação correta para cada papel

**Arquivos Afetados:**
- `assets/js/perfil.js` - Lógica de tipo de usuário e autorização

**Testes Executados:**
- Verificação estática das expressões de tipo de usuário
- Confirmação de que funcionário é reconhecido como `'funcionario'` e não `'aluno'`
- Validação de que sidebar renderiza links corretos para funcionário

**Próximos Passos:**
- Testar login como funcionário e acesso a perfil.html
- Verificar que dashboard-funcionario permanece acessível
- Confirmar que acesso indevido ao dashboard-aluno é bloqueado

[[perfil-access-issue]] - Problema original de acesso indevido ao dashboard aluno
