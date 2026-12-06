if (typeof supabaseClient === 'undefined') {
  console.warn('supabaseClient não carregado');
}

async function initDashboardSuperusuario() {
  const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
  if (authError || !user) {
    window.location.href = 'login.html';
    return;
  }

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('nome, email, role, url_foto')
    .eq('id', user.id)
    .single();

  if (!profile || profile.role !== 'superusuario') {
    alert('Acesso restrito a superusuários.');
    window.location.href = 'login.html';
    return;
  }

  document.getElementById('sidebar-nome').textContent = profile.nome || 'Superusuário';
  atualizarSidebarAvatar(profile);
  document.getElementById('sidebar-email').textContent = profile.email || user.email;
  document.getElementById('banner-saudacao').textContent = `Olá, ${profile.nome || 'Superusuário'}!`;

  initSidebar();

  const nav = document.getElementById('sidebar-nav');
  const sidebarNome = document.getElementById('sidebar-nome');
  const sidebarEmail = document.getElementById('sidebar-email');
  const sidebarBadge = document.getElementById('sidebar-badge');

  if (sidebarNome) sidebarNome.textContent = profile.nome || 'Superusuário';
  atualizarSidebarAvatar(profile);
  if (sidebarEmail) sidebarEmail.textContent = profile.email || user.email;
  if (sidebarBadge) {
    sidebarBadge.textContent = 'Superusuário';
    sidebarBadge.className = 'sidebar__badge sidebar__badge--super';
  }

  renderSidebarSuperusuario('dashboard-superusuario.html');

  carregarEstatisticasECards();
  carregarUsuarios();
  carregarAuditoria();
  carregarMensagensAlunos();
  configurarFiltros();
  configurarFormularioUsuario();
  carregarDisciplinasGestao();
  carregarCursosParaFiltroDisciplinas();
  configurarFiltrosDisciplinas();
}

// Carregar disciplinas para gestão no superusuario dashboard
async function carregarDisciplinasGestao(filtroCurso = '', filtroStatus = '') {
  const tbody = document.getElementById('tabela-disciplinas-gestao');
  if (!tbody) return;

  try {
    let query = supabaseClient
      .from('disciplinas')
      .select(`
        id, codigo, nome, curso_id, professor, vagas_totais, vagas_disponiveis,
        horario, dias_semana, status, curso_id,
        cursos (nome)
      `)
      .order('nome');

    if (filtroCurso) {
      query = query.eq('curso_id', filtroCurso);
    }
    if (filtroStatus) {
      query = query.eq('status', filtroStatus);
    }

    const { data: disciplinas, error } = await query;

    if (error) throw error;

    if (!disciplinas || !disciplinas.length) {
      tbody.innerHTML = `<tr><td colspan="8" class="tabela__vazio">Nenhuma disciplina encontrada.</td></tr>`;
      return;
    }

    tbody.innerHTML = disciplinas.map(d => {
      const cursoNome = d.cursos?.nome || '—';
      const vagas = `${d.vagas_disponiveis}/${d.vagas_totais}`;
      const statusClass = d.status === 'ativa' ? 'badge--verde' : 'badge--vermelho';
      const statusLabel = d.status === 'ativa' ? 'Ativa' : 'Inativa';
      return `
        <tr>
          <td><span class="badge badge--azul">${escaparHTML(d.codigo)}</span></td>
          <td>${escaparHTML(d.nome)}</td>
          <td>${escaparHTML(cursoNome)}</td>
          <td>${escaparHTML(d.professor || '—')}</td>
          <td>${vagas}</td>
          <td>${escaparHTML(d.dias_semana || '—')} ${escaparHTML(d.horario || '')}</td>
          <td><span class="badge ${statusClass}">${statusLabel}</span></td>
          <td>
            <button class="btn btn--pequeno btn--outline" onclick="abrirModalEditarDisciplina('${d.id}')">Editar</button>
            <button class="btn btn--pequeno" style="background:#dc2626; color:#fff;" onclick="excluirDisciplina('${d.id}')">Excluir</button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error('Erro ao carregar disciplinas para gestão:', err);
    tbody.innerHTML = `<tr><td colspan="8" class="tabela__vazio">Erro ao carregar disciplinas.</td></tr>`;
  }
}

// Carregar cursos para filtro de disciplinas
async function carregarCursosParaFiltroDisciplinas() {
  const select = document.getElementById('filtro-curso-disciplinas');
  if (!select) return;

  try {
    const { data: cursos, error } = await supabaseClient
      .from('cursos')
      .select('id, nome, codigo')
      .eq('status', 'ativo')
      .order('nome');

    if (error) throw error;

    if (cursos && cursos.length) {
      select.innerHTML = '<option value="">Todos os cursos</option>' +
        cursos.map(c => `<option value="${c.id}">${escaparHTML(c.codigo)} - ${escaparHTML(c.nome)}</option>`).join('');
    }
  } catch (err) {
    console.error('Erro ao carregar cursos para filtro:', err);
  }
}

// Configurar filtros de disciplinas
function configurarFiltrosDisciplinas() {
  const inputBusca = document.getElementById('busca-disciplina-admin');
  const selectCurso = document.getElementById('filtro-curso-disciplinas');
  const selectStatus = document.getElementById('filtro-status-disciplinas');

  const aplicar = () => {
    carregarDisciplinasGestao(selectCurso.value, selectStatus.value);
  };

  inputBusca?.addEventListener('input', () => {
    // Filtro local por busca
    const termo = inputBusca.value.toLowerCase();
    const rows = document.querySelectorAll('#tabela-disciplinas-gestao tr');
    rows.forEach(row => {
      const text = row.textContent.toLowerCase();
      row.style.display = text.includes(termo) ? '' : 'none';
    });
  });

  selectCurso?.addEventListener('change', aplicar);
  selectStatus?.addEventListener('change', aplicar);
}

// Funções para editar/excluir disciplinas (reutilizando do gestao-disciplinas.js)
window.abrirModalEditarDisciplina = async function(id) {
  // Redirecionar para página de gestão de disciplinas com parâmetro de edição
  window.location.href = `gestao-disciplinas.html?editar=${id}`;
};

window.excluirDisciplina = async function(id) {
  if (!confirm('Tem certeza que deseja excluir esta disciplina?')) return;

  try {
    const { error } = await supabaseClient
      .from('disciplinas')
      .delete()
      .eq('id', id);

    if (error) throw error;
    alert('Disciplina excluída com sucesso!');
    carregarDisciplinasGestao();
  } catch (err) {
    alert('Erro ao excluir disciplina: ' + err.message);
  }
};

// Carregar disciplinas ao inicializar
// Adicionar ao initDashboardSuperusuario

initDashboardSuperusuario().catch(err => console.error('Erro ao inicializar dashboard superusuario:', err));

async function carregarEstatisticasECards() {
  try {
    const { count: totalU } = await supabaseClient.from('profiles').select('*', { count: 'exact', head: true });
    document.getElementById('kpi-total-usuarios').textContent = totalU || 0;

    const { count: totalC } = await supabaseClient.from('cursos').select('*', { count: 'exact', head: true });
    document.getElementById('kpi-total-cursos').textContent = totalC || 0;

    const { count: totalM } = await supabaseClient.from('matriculas').select('*', { count: 'exact', head: true }).eq('status', 'confirmada');
    document.getElementById('kpi-total-matriculas').textContent = totalM || 0;

    const { count: totalN } = await supabaseClient.from('notificacoes').select('*', { count: 'exact', head: true }).eq('lido', false);
    document.getElementById('kpi-edicoes-pendentes').textContent = totalN || 0;
  } catch (err) {
    console.error('Erro ao carregar estatísticas:', err);
  }
}

async function carregarUsuarios(filtroNome = '', filtroRole = '') {
  const tbody = document.getElementById('tabela-usuarios');
  try {
    let query = supabaseClient.from('profiles').select('*').order('nome', { ascending: true });
    if (filtroNome) query = query.ilike('nome', `%${filtroNome}%`);
    if (filtroRole) query = query.eq('role', filtroRole);

    const { data: usuarios, error } = await query;
    if (error || !usuarios || !usuarios.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="tabela__vazio">Nenhum usuário encontrado.</td></tr>`;
      return;
    }

    tbody.innerHTML = usuarios.map(u => `
      <tr>
        <td><strong>${u.nome || '—'}</strong></td>
        <td>${u.email || '—'}</td>
        <td><span class="badge badge--${u.role}">${u.role || 'aluno'}</span></td>
        <td>${u.telefone || '—'}</td>
        <td style="text-align: right;">
          <button class="btn btn--pequeno btn--outline" onclick="abrirEditarUsuario('${u.id}', '${u.nome || ''}', '${u.email || ''}', '${u.telefone || ''}', '${u.role || 'aluno'}')">Editar</button>
          <button class="btn btn--pequeno" style="background:#dc2626; color:#fff;" onclick="excluirUsuario('${u.id}')">Excluir</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" class="tabela__vazio">Erro ao carregar usuários.</td></tr>`;
  }
}

async function carregarAuditoria() {
  const tbody = document.getElementById('tabela-auditoria');
  try {
    const { data: notif } = await supabaseClient
      .from('notificacoes')
      .select('*')
      .order('criado_em', { ascending: false })
      .limit(10);

    if (!notif || !notif.length) {
      tbody.innerHTML = `<tr><td colspan="3" class="tabela__vazio">Nenhum alerta recente.</td></tr>`;
      return;
    }

    tbody.innerHTML = notif.map(n => `
      <tr>
        <td>${new Date(n.criado_em).toLocaleString('pt-BR')}</td>
        <td><strong>${n.tipo}</strong></td>
        <td>${n.mensagem}</td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="3" class="tabela__vazio">Erro ao carregar auditoria.</td></tr>`;
  }
}

async function carregarMensagensAlunos() {
  const container = document.getElementById('lista-mensagens-alunos');
  try {
    const { data: mensagens, error } = await supabaseClient
      .from('avisos')
      .select('titulo, descricao, criado_em, metadata')
      .eq('ativo', true)
      .eq('destinatario_role', 'superusuario')
      .order('criado_em', { ascending: false })
      .limit(5);

    if (!mensagens || !mensagens.length) {
      container.innerHTML = `<p style="padding:1rem;">Nenhuma mensagem de aluno no momento.</p>`;
      return;
    }

    container.innerHTML = mensagens.map(m => {
      const remetente = m.metadata?.remetente_nome || m.metadata?.remetente_email || 'Aluno';
      const remetenteEmail = m.metadata?.remetente_email || '';
      return `
      <div style="padding:0.75rem 1rem;border-bottom:1px solid var(--cor-borda);">
        <div style="font-weight:600;font-size:0.95rem;">${m.titulo || 'Sem título'}</div>
        <div style="font-size:0.85rem;color:var(--cor-texto-secundario);margin-top:0.25rem;">
          ${m.descricao || 'Sem descrição'}<br/>
          <span style="font-size:0.75rem;color:var(--cor-texto-terciario);">
            Por ${remetente}${remetenteEmail ? ' (' + remetenteEmail + ')' : ''} — ${new Date(m.criado_em).toLocaleDateString('pt-BR')}
          </span>
        </div>
      </div>
    `; }).join('');
  } catch (err) {
    container.innerHTML = `<p style="padding:1rem;color:var(--cor-erro);">Erro ao carregar mensagens.</p>`;
    console.error('Erro ao carregar mensagens de alunos:', err);
  }
}

function configurarFiltros() {
  const inputBusca = document.getElementById('filtro-busca');
  const selectRole = document.getElementById('filtro-role');

  const aplicar = () => {
    carregarUsuarios(inputBusca.value.trim(), selectRole.value);
  };

  inputBusca?.addEventListener('input', aplicar);
  selectRole?.addEventListener('change', aplicar);
}

window.abrirModalNovoUsuario = function() {
  document.getElementById('usuario-id').value = '';
  document.getElementById('user-nome').value = '';
  document.getElementById('user-email').value = '';
  document.getElementById('user-telefone').value = '';
  document.getElementById('user-role').value = 'aluno';
  document.getElementById('modal-usuario-titulo').textContent = 'Cadastrar Novo Usuário';
};

window.abrirEditarUsuario = function(id, nome, email, telefone, role) {
  document.getElementById('usuario-id').value = id;
  document.getElementById('user-nome').value = nome;
  document.getElementById('user-email').value = email;
  document.getElementById('user-telefone').value = telefone;
  document.getElementById('user-role').value = role;
  document.getElementById('modal-usuario-titulo').textContent = 'Editar Usuário';
  
  // Abrir modal usando o helper existente
  document.getElementById('modal-usuario').classList.remove('oculto');
  document.getElementById('overlay').classList.add('ativo');
};

function configurarFormularioUsuario() {
  const form = document.getElementById('form-usuario');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('usuario-id').value;
    const nome = document.getElementById('user-nome').value.trim();
    const email = document.getElementById('user-email').value.trim();
    const telefone = document.getElementById('user-telefone').value.trim();
    const role = document.getElementById('user-role').value;

    if (!nome || !email) {
      alert('Nome e e-mail são obrigatórios.');
      return;
    }

    try {
      if (id) {
        // Atualizar perfil existente
        const { error } = await supabaseClient
          .from('profiles')
          .update({ nome, email, telefone, role })
          .eq('id', id);

        if (error) throw error;
        alert('Usuário atualizado com sucesso!');
      } else {
        // Criar novo usuário via Edge Function (precisa de senha)
        const senha = prompt('Defina uma senha inicial para o novo usuário:');
        if (!senha) {
          alert('Senha é obrigatória para criar novo usuário.');
          return;
        }

        const SUPABASE_URL = "https://qasgzavnykkssjasbcgh.supabase.co";
        const response = await fetch(`${SUPABASE_URL}/functions/v1/create-user`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email, password: senha, nome, telefone, role }),
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Erro ao criar usuário');
        alert('Usuário criado com sucesso!');
      }

      fecharModal('modal-usuario');
      carregarUsuarios();
      carregarEstatisticasECards();
    } catch (err) {
      alert('Erro ao salvar usuário: ' + err.message);
    }
  });
}

window.excluirUsuario = async function(id) {
  if (!confirm('Tem certeza que deseja excluir este usuário do sistema?')) return;

  try {
    const SUPABASE_URL = "https://qasgzavnykkssjasbcgh.supabase.co";
    const session = (await supabaseClient.auth.getSession()).data.session;
    const response = await fetch(`${SUPABASE_URL}/functions/v1/delete-user?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${session?.access_token || ''}`,
      },
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Erro ao excluir usuário');
    alert('Usuário excluído com sucesso!');
    carregarUsuarios();
    carregarEstatisticasECards();
  } catch (err) {
    alert('Erro ao excluir usuário: ' + err.message);
  }
};
