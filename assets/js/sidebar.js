/* ── assets/js/sidebar.js ── */

/**
 * Módulo de Sidebar Compartilhado
 * Gerencia a renderização, links e estado da sidebar.
 */

const sidebarConfig = {
  aluno: [
    { href: 'dashboard-aluno.html', label: 'Início', icon: 'dashboard' },
    { href: 'disciplinas.html', label: 'Minhas Disciplinas', icon: 'disciplinas' },
    { href: 'horario.html', label: 'Meu Horário', icon: 'horario' },
    { href: 'visualizacao-cursos.html', label: 'Visualizar Cursos', icon: 'cursos' },
    { href: 'perfil.html', label: 'Meu Perfil', icon: 'perfil' },
    { type: 'separator', label: 'Ferramentas' },
    { href: 'matricula.html', label: 'Matrícula', icon: 'matricula' }
  ],
  funcionario: [
    { href: 'dashboard-funcionario.html', label: 'Início', icon: 'dashboard' },
    { href: 'gestao-cursos.html', label: 'Gestão de Cursos', icon: 'cursos' },
    { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: 'disciplinas' },
    { href: 'reporte-matricula.html', label: 'Relatórios BI', icon: 'relatorios' },
    { href: 'perfil.html', label: 'Meu Perfil', icon: 'perfil' }
  ],
  superusuario: [
    { href: 'dashboard-superusuario.html', label: 'Painel Global', icon: 'dashboard' },
    { href: 'gestao-cursos.html', label: 'Cursos e Vagas', icon: 'cursos' },
    { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: 'disciplinas' },
    { href: 'reporte-matricula.html', label: 'BI e Relatórios', icon: 'relatorios' },
    { href: 'superusuario-observacoes.html', label: 'Observações', icon: 'observacoes' },
    { href: 'perfil.html', label: 'Meu Perfil', icon: 'perfil' }
  ]
};

const icons = {
  dashboard: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
  disciplinas: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  horario: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  cursos: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  perfil: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  matricula: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
  relatorios: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  observacoes: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
};

window.renderSidebar = function(profile) {
  const container = document.getElementById('sidebar-container');
  if (!container) return;

  const role = profile.role === 'superusuario' ? 'superusuario' : (profile.role === 'funcionario' ? 'funcionario' : 'aluno');
  const links = sidebarConfig[role].slice().sort((a, b) => (a.order || 0) - (b.order || 0)); // Garante ordem estável
  const currentPage = window.location.pathname.split('/').pop() || '';

  const sidebarHTML = `
    <aside class="sidebar" id="sidebar" aria-label="Navegação">
      <div class="sidebar__perfil">
        <div class="sidebar__avatar" id="sidebar-avatar">
          ${profile.url_foto ? `<img src="${profile.url_foto}" alt="Avatar" style="width:100%;height:100%;border-radius:50%">` :
          '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'}
        </div>
        <div class="sidebar__info">
          <span class="sidebar__nome">${escapeHTML(profile.nome || 'Usuário')}</span>
          <span class="sidebar__sub">${escapeHTML(profile.email || '')}</span>
          <span class="sidebar__badge sidebar__badge--${role}">${formatRole(role)}</span>
        </div>
      </div>
      <nav class="sidebar__nav">
        ${links.map(link => {
          if (link.type === 'separator') return `<span class="sidebar__sep">${link.label}</span>`;
          const isActive = currentPage === (link.href.split('/').pop() || link.href);
          return `<a href="${link.href}" class="sidebar__link ${isActive ? 'sidebar__link--ativo' : ''}" ${isActive ? 'aria-current="page"' : ''}>
            ${icons[link.icon]} ${link.label}
          </a>`;
        }).join('')}
      </nav>
      <div class="sidebar__rodape">
        <a href="#" class="sidebar__link sidebar__link--sair" onclick="fazerLogout()">
          ${icons.logout || '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>'} Sair
        </a>
      </div>
    </aside>
  `;
  container.innerHTML = sidebarHTML;
};

function formatRole(role) {
  const map = { aluno: 'Aluno', funcionario: 'Funcionário', superusuario: 'Superusuário' };
  return map[role] || role;
}

function escapeHTML(str) {
  if (!str) return '';
  return String(str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
}
