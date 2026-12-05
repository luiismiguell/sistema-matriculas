# Portal Vivência — Sistema de Matrículas UATI

Sistema de matrícula e gestão acadêmica desenvolvido em **HTML, CSS e JavaScript puro**, sem frameworks front-end. Integração com **Supabase** (PostgreSQL, Auth, Realtime, RPC) para persistência e autenticação real.

---

## 🎯 Objetivo

Portal acadêmico para gerenciar cursos não profissionalizantes voltados à **terceira idade** (atividades de bem-estar, inclusão digital, memória, etc.):
- **Cadastro e autenticação** de alunos via Supabase Auth
- **Matrícula em disciplinas** com verificação de vagas em tempo real (RPC atômica)
- **Grade de horários** semanal
- **Plano de estudos** com histórico por período
- **Painel administrativo** para gestão de cursos, disciplinas e relatórios de ocupação

---

## 🛠 Tecnologias

| Camada | Tecnologia |
|--------|------------|
| Estrutura | HTML5 semântico |
| Estilos | CSS3 (Custom Properties, Flexbox, Grid) |
| Comportamento | JavaScript ES6+ (Vanilla) |
| Backend | **Supabase** (PostgreSQL, Auth, Realtime, RPC) |
| Fontes | Segoe UI / System UI (nativas) |
| Ícones | SVG inline |

Sem dependências de build, bundlers, TypeScript ou frameworks front-end. O SDK do Supabase é carregado via **CDN** (`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2`).

---

## 📁 Estrutura de Diretórios

```
sistema-matriculas/
├── index.html                    # Landing page pública
├── pages/                        # Páginas da aplicação
│   ├── cadastro.html             # Registro de novo aluno
│   ├── login.html                # Autenticação
│   ├── dashboard-aluno.html      # Dashboard do aluno
│   ├── matricula.html            # Matrícula em disciplinas
│   ├── horario.html              # Grade de horários semanal
│   ├── plano-estudos.html        # Histórico e progresso acadêmico
│   ├── perfil.html               # Perfil do usuário (NOVO)
│   ├── dashboard-admin.html      # Painel administrativo
│   ├── gestao-cursos.html        # CRUD de cursos
│   ├── gestao-disciplinas.html   # CRUD de disciplinas
│   └── reporte-matricula.html    # Relatórios e BI
├── assets/
│   ├── css/
│   │   ├── shared.css            # Variáveis, utilitários, componentes base
│   │   ├── auth.css              # Estilos de login/cadastro
│   │   ├── dashboard.css         # Layout dos dashboards (aluno/admin)
│   │   ├── gestao.css            # Páginas de gestão (cursos/disciplinas)
│   │   ├── matricula.css         # Página de matrícula
│   │   ├── horario.css           # Grade de horários
│   │   ├── plano-estudos.css     # Histórico por período
│   │   ├── perfil.css            # Perfil do usuário (NOVO)
│   │   ├── admin-extra.css       # Componentes extras do admin
│   │   └── relatorio.css         # Estilos de relatórios (NOVO)
│   └── js/
│       ├── shared.js             # Utilitários globais (tema, sidebar, validação)
│       ├── supabase-client.js    # Cliente Supabase (CDN + global window.supabaseClient)
│       ├── auth.js               # Login, cadastro + carregamento dinâmico de cursos
│       ├── dashboard-aluno.js    # Dados do dashboard do aluno (Supabase)
│       ├── dashboard-admin.js    # Dados do dashboard admin (Supabase)
│       ├── matricula.js          # Lógica de matrícula (carrinho, filtros, RPC)
│       ├── horario.js            # Grade de horários (Supabase)
│       ├── plano-estudos.js      # Histórico acadêmico (Supabase)
│       ├── perfil.js             # Perfil do usuário (Supabase) (NOVO)
│       ├── gestao-cursos.js      # CRUD de cursos (Supabase)
│       ├── gestao-disciplinas.js # CRUD de disciplinas (Supabase)
│       └── reporte-matricula.js  # Relatórios e gráficos (Supabase) (NOVO)
└── README.md                     # Esta documentação
```

---

## 📄 Páginas e Fluxos

### Públicas
| Página | Descrição |
|--------|-----------|
| `index.html` | Landing page com apresentação do sistema |
| `cadastro.html` | Registro de aluno (nome, e-mail, curso **carregado do Supabase**, senha) |
| `login.html` | Autenticação por e-mail/senha via Supabase Auth |

### Aluno (requer autenticação)
| Página | Descrição |
|--------|-----------|
| `dashboard-aluno.html` | Visão geral: cursos aprovadas/andamento, próxima aula, CR, ações rápidas, disciplinas do período, próximas aulas, avisos |
| `matricula.html` | Seleção de disciplinas com filtros, carrinho e confirmação via **RPC `confirmar_matricula`** (atômica, decrementa vagas) |
| `horario.html` | Grade semanal (Seg–Sex) com legenda de disciplinas matriculadas |
| `plano-estudos.html` | KPIs de progresso + histórico expansível por período com notas e status |
| `perfil.html` | Edição de dados pessoais (nome, e-mail, curso, senha) |

### Administrativo
| Página | Descrição |
|--------|-----------|
| `dashboard-admin.html` | KPIs (cursos, alunos, ocupação, disciplinas), ações rápidas, tabela de ocupação por curso |
| `gestao-cursos.html` | CRUD completo de cursos (código, nome, status) com modal |
| `gestao-disciplinas.html` | CRUD completo de disciplinas (código, nome, curso, vagas, horário, status) |
| `reporte-matricula.html` | Indicadores, tabela por curso, gráficos de barras e donut |

---

## ⚙️ Como Executar Localmente

### Pré-requisitos
- Node.js 18+
- Projeto Supabase configurado (ver seção abaixo)

```bash
# Instalar dependências (apenas para dev server Vite)
npm install

# Iniciar servidor de desenvolvimento
npm run dev
```

Acesse: `http://localhost:3000`

> **Nota**: O sistema usa módulos clássicos (`<script>`) e o SDK do Supabase via CDN. **Não há build step** — o Vite serve apenas como servidor estático com HMR para CSS.

---

## 🔧 Configuração do Supabase

### 1. Variáveis de Ambiente
Crie `.env` na raiz:
```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sua-chave-publishable
```

### 2. Banco de Dados
Execute as migrations SQL (estrutura completa com RLS, triggers, RPC):
- Tabelas: `profiles`, `cursos`, `disciplinas`, `matriculas`, `historico_disciplinas`, `avisos`
- RPC: `confirmar_matricula(p_aluno_id, p_disciplina_id, p_periodo_letivo)` — confirma matrícula atomicamente
- Trigger: `on_auth_user_created` — cria perfil automaticamente ao registrar usuário
- Políticas RLS configuradas por tabela (aluno vê apenas seus dados, admin vê tudo)

### 3. Seed Inicial (exemplo domínio terceira idade)
```sql
-- Cursos
INSERT INTO cursos (codigo, nome, status) VALUES
  ('CUR-01', 'Ginástica e Bem-Estar', 'ativo'),
  ('CUR-02', 'Inclusão Digital e Conectividade', 'ativo'),
  ('CUR-03', 'Oficina de Memória e Cognição', 'ativo');

-- Disciplinas
INSERT INTO disciplinas (codigo, nome, curso_id, periodo, horario, dias_semana, vagas_totais, vagas_disponiveis, status) VALUES
  ('GIN-01', 'Alongamento e Flexibilidade', ..., '2026.1', '08:00 - 09:00', 'Segundas e Quartas', 25, 22, 'ativa'),
  ('DIG-01', 'Smartphone Descomplicado', ..., '2026.1', '09:30 - 11:00', 'Terças e Quintas', 20, 18, 'ativa'),
  ('MEM-01', 'Ginástica Cerebral e Jogos de Raciocínio', ..., '2026.1', '14:00 - 15:30', 'Quartas', 30, 25, 'ativa');
```

---

## 🔗 Relacionamento HTML ↔ CSS ↔ JS

- Cada página HTML carrega `shared.css` + CSS específico da página
- Cada página carrega (ordem importante):
  1. `<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>` — SDK via CDN
  2. `<script src="../assets/js/supabase-client.js"></script>` — Inicializa `window.supabaseClient`
  3. `<script src="../assets/js/shared.js"></script>` — Utilitários globais
  4. `<script src="../assets/js/{pagina}.js"></script>` — Lógica específica da página
- `shared.js` expõe utilitários globais: `initTheme()`, `initSidebar()`, `initToggleSenha()`, `saudacao()`, `exibirFeedback()`, `setCarregando()`, `validarCampo()`, `validarEmail()`, `corOcupacao()`, `escaparHTML()`
- Sidebars são **replicadas em cada HTML** — o item ativo é marcado com `sidebar__link--ativo` na própria página
- **Não há mocks** — todos os dados vêm do Supabase em tempo real

---

## 🔐 Autenticação e Autorização

| Fluxo | Implementação |
|-------|---------------|
| Cadastro | `supabaseClient.auth.signUp()` + metadados (`nome`, `curso_id`, `role: 'aluno'`) |
| Login | `supabaseClient.auth.signInWithPassword()` → redireciona por `user_metadata.role` |
| Sessão | Persistida automaticamente pelo Supabase (localStorage) |
| Perfil | Tabela `profiles` sincronizada via trigger `on_auth_user_created` |
| RLS | Políticas por tabela: aluno acessa apenas seus dados; admin acessa tudo |

---

## 📊 Funcionalidades com Supabase

| Funcionalidade | Implementação |
|----------------|---------------|
| Listar cursos ativos | `supabaseClient.from('cursos').select().eq('status', 'ativo')` |
| Matrícula atômica | RPC `confirmar_matricula` (transação + decremento de vagas + histórico) |
| Ocupação em tempo real | `select(..., { count: 'exact' })` + Realtime opcional |
| CRUD admin | `insert`/`update`/`delete` com validação RLS |
| Relatórios | Agregações SQL + `count: 'exact'` para totais |

---

## ⚠️ Limitações Conhecidas

| Item | Status |
|------|--------|
| Testes automatizados | ❌ Não configurados |
| PWA / Service Worker | ❌ Não implementado |
| Acessibilidade completa (WCAG 2.1 AA) | ⚠️ Básica (labels, foco, contraste, skip links) |
| Internacionalização (i18n) | ❌ Apenas pt-BR |
| Realtime subscriptions | ⚠️ Preparado (canal `matriculas`) mas não ativado por padrão |

---

## 🚀 Melhorias Futuras Recomendadas

### Prioridade Alta
1. **Ativar Realtime** para atualização instantânea de vagas/ocupação
2. **Tratamento robusto de erros** de rede e edge cases (sessão expirada, RLS negado)
3. **Validação de pré-requisitos** no frontend (além da autoridade do backend)
4. **Paginação** em listagens grandes (admin, relatórios)

### Prioridade Média
5. **Componentizar sidebars** (evitar duplicação de HTML) — via script de build ou include
6. **Melhorar acessibilidade**: ARIA live regions, foco em modais, anúncios de mudanças
7. **Testes E2E** (Cypress/Playwright) para fluxos críticos (login, matrícula, admin)
8. **CI/CD** com lint (ESLint + Stylelint) e deploy automático

### Prioridade Baixa
9. **Tema escuro** (CSS variables já suportam — `initTheme()` implementado)
10. **Exportação PDF/Excel** real nos relatórios
11. **Notificações push** via Supabase Realtime + Service Worker
12. **Dashboard admin**: filtros de período, comparativos ano a ano
13. **Documentação técnica** (ADR, diagramas de arquitetura, contrato da API)

---

## ✅ Checklist de Verificação Final

- [x] Todos os arquivos importados existem (CSS/JS)
- [x] Links internos apontam para páginas existentes
- [x] Supabase CDN + `supabase-client.js` injetados em **todas** as páginas
- [x] `auth.js` carrega cursos dinamicamente do Supabase no cadastro
- [x] `matricula.js` usa RPC `confirmar_matricula` atômica
- [x] `dashboard-admin.js` usa `{ count: 'exact' }` para contagens
- [x] `gestao-cursos.js` e `gestao-disciplinas.js` com CRUD completo (modal)
- [x] `perfil.js`, `reporte-matricula.js`, `horario.js`, `plano-estudos.js` integrados
- [x] Políticas RLS verificadas no banco
- [x] Seed de dados compatível com domínio terceira idade
- [x] `README.md` documentado

---

**Última atualização**: Novembro 2026  
**Versão**: 2.0.0 (integração Supabase completa)