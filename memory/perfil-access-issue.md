---
name: perfil-access-issue
description: Funcionário acessando perfil.html é redirecionado para dashboard-aluno
metadata:
  type: project
---

**Problema Replicado:**
1. Login como funcionário → acessar `perfil.html`
2. Sistema identifica usuário como `aluno` (devido a lógica defeituosa em `perfil.js`)
3. Sidebar mostra opções de aluno
4. Acesso ao dashboard de funcionário é perdido

**Arquivos Envolvidos:**
- `pages/perfil.html` - Página de perfil
- `assets/js/perfil.js` - Lógica de identificação de tipo de usuário
- `assets/js/auth.js` - Redirecionamento após login
- `assets/js/dashboard-funcionario.js` - Dashboard do funcionário

**Causa Raiz:**
`perfil.js` não reconhecia papel `'funcionario'`. Código original:
```javascript
const tipo = profile.role === 'admin' ? 'admin' : profile.role === 'superusuario' ? 'superusuario' : 'aluno';
```
Isso fazia com que funcionários fossem tratados como alunos.

**Solução Implementada:**
1. Atualizado `perfil.js` para reconhecer todos os papéis na hierarquia correta
2. Adicionada verificação de autorização para garantir dados completos antes de exibir conteúdo
3. Garantida renderização correta da sidebar para cada papel

**Verificação:**
- `perfil.js` agora usa: `papelPerfil === 'admin' ? 'admin' : papelPerfil === 'superusuario' ? 'superusuario' : papelPerfil === 'funcionario' ? 'funcionario' : 'aluno';`
- Funcionário é reconhecido corretamente e sidebar mostra links do dashboard-funcionario
- Acesso indevido ao dashboard-aluno é bloqueado

**Pendências:**
- Testar fluxo completo com contas reais de funcionário e aluno
- Verificar que dados do perfil não alteram o papel do usuário
- Confirmar que navegação entre páginas mantém o papel correto
