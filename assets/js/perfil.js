/* ── perfil.js ── */
const avisosContainer = document.getElementById('lista-avisos');
const avisosFallback = `\
  <div class="aviso" role="status">
    <div class="aviso__icone">?</div>
    <div>
      <p class="aviso__titulo">Aviso Administrativo</p>
      <p class="aviso__texto">Nenhum aviso no momento.</p>
    </div>
  </div>
`;

async function carregarPerfil() {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) {
    window.location.href = 'login.html';
    return;
  }

  try {
    const { data: profile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('nome, email, telefone, role, matricula, curso_id, turma, periodo_letivo, status_conta, criado_em, url_foto')
      .eq('id', user.id)
      .single();

    if (profileError) throw profileError;

    if (!profile) {
      // Perfil não existe - redirecionar para completar dados
      window.location.href = 'completar-dados.html';
      return;
    }

    // Validar papel - role deve estar presente e ser um valor válido
    const papelValido = ['aluno', 'funcionario', 'admin', 'superusuario'];
    const papelPerfil = profile.role;

    if (!papelPerfil || !papelValido.includes(papelPerfil)) {
      // Role ausente ou inválido - redirecionar para completar dados
      console.warn(`Perfil sem role válido para usuário ${user.id}, role atual: ${papelPerfil}`);
      window.location.href = 'completar-dados.html';
      return;
    }

    // Determinar tipo de usuário com base na hierarquia de funções
    // Importante: funcionário é tipo separado de aluno para controle de acesso
    const tipo = papelPerfil === 'admin' ? 'admin' : papelPerfil === 'superusuario' ? 'superusuario' : papelPerfil === 'funcionario' ? 'funcionario' : 'aluno';

    // Renderizar dados do perfil (apenas se elementos existirem)
    const perfilNome = document.getElementById('perfil-nome');
    if (perfilNome) perfilNome.textContent = profile.nome || 'Usuário';

    const perfilEmail = document.getElementById('perfil-email');
    if (perfilEmail) perfilEmail.textContent = profile.email || '';

    const badge = document.getElementById('perfil-tipo-badge');
    if (badge) {
      if (tipo === 'admin') {
        badge.textContent = 'Administrador';
        badge.className = 'badge badge--roxo';
      } else if (tipo === 'superusuario') {
        badge.textContent = 'Super';
        badge.className = 'badge badge--vermelho';
      } else if (tipo === 'funcionario') {
        badge.textContent = 'Funcionário';
        badge.className = 'badge badge--laranja';
      } else {
        badge.textContent = 'Aluno';
        badge.className = 'badge badge--azul';
      }
    }

    if (profile.status_conta) {
      const statusEl = document.getElementById('perfil-status');
      if (statusEl) {
        statusEl.textContent = profile.status_conta === 'ativo' ? 'Conta ativa' : 'Conta inativa';
        statusEl.className = 'perfil-cabecalho__status perfil-cabecalho__status--' + profile.status_conta;
      }
    }

    if (profile.criado_em) {
      const cadastroEl = document.getElementById('perfil-cadastro');
      if (cadastroEl) {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
        cadastroEl.innerHTML = svg + ' Membro desde ' + new Date(profile.criado_em).toLocaleDateString('pt-BR');
      }
    }

    const sidebarNome = document.getElementById('sidebar-nome');
    if (sidebarNome) sidebarNome.textContent = profile.nome?.split(' ')[0] || 'Usuário';

    const sidebarEmail = document.getElementById('sidebar-email');
    if (sidebarEmail) sidebarEmail.textContent = profile.email || '';

    const sidebarBadge = document.getElementById('sidebar-badge');
    if (sidebarBadge) {
      if (tipo === 'admin') {
        sidebarBadge.textContent = 'Admin';
        sidebarBadge.className = 'sidebar__badge sidebar__badge--admin';
      } else if (tipo === 'superusuario') {
        sidebarBadge.textContent = 'Superusuário';
        sidebarBadge.className = 'sidebar__badge sidebar__badge--super';
      } else if (tipo === 'funcionario') {
        sidebarBadge.textContent = 'Funcionário';
        sidebarBadge.className = 'sidebar__badge sidebar__badge--funcionario';
      } else {
        sidebarBadge.textContent = 'Aluno';
        sidebarBadge.className = 'sidebar__badge sidebar__badge--aluno';
      }
    }

    const iniciales = (profile.nome || 'U').split(' ').map(p => p[0]).join('').toUpperCase().substring(0, 2);

    // Display avatar - photo or initials (perfil page)
    const avatarEl = document.getElementById('perfil-avatar');
    if (avatarEl) {
      // Pequena alteração: verificar localStorage como fallback
      const storedAvatarUrl = localStorage.getItem('dashboard_avatar_url');
      const avatarUrl = profile.url_foto || storedAvatarUrl;

      if (avatarUrl) {
        avatarEl.innerHTML = `<img src="${avatarUrl}?t=${Date.now()}" alt="Foto de perfil" style="width:100%;height:100%;border-radius:50%;object-fit:cover">`;
      } else {
        avatarEl.textContent = iniciales;
      }
    }

    // Update sidebar avatar using shared function
    atualizarSidebarAvatar(profile);

    // View mode elements (perfil page)
    const viewNome = document.getElementById('view-nome');
    if (viewNome) viewNome.textContent = profile.nome || '';

    const viewEmail = document.getElementById('view-email');
    if (viewEmail) viewEmail.textContent = profile.email || '';

    const viewTelefone = document.getElementById('view-telefone');
    if (viewTelefone) viewTelefone.textContent = profile.telefone || 'Não informado';

    // Mostrar/esconder dados extras baseado no tipo (perfil page)
    if (tipo === 'aluno') {
      const show = (id) => { const el = document.getElementById(id); if (el) el.closest('.dado-perfil')?.classList.remove('oculto'); };
      show('dado-matricula');
      show('dado-curso');
      show('dado-turma');
      show('dado-periodo');

      const viewMat = document.getElementById('view-matricula');
      const editMat = document.getElementById('edit-matricula');
      if (viewMat && profile.matricula) { viewMat.textContent = profile.matricula; }
      if (editMat) { editMat.value = profile.matricula || ''; }

      // Buscar nome do curso separadamente com tratamento de erro próprio
      let cursoNome = 'Não informado';
      if (profile.curso_id) {
        try {
          const { data: curso, error: cursoError } = await supabaseClient
            .from('cursos')
            .select('nome')
            .eq('id', profile.curso_id)
            .maybeSingle();
          if (!cursoError && curso) {
            cursoNome = curso.nome || 'Não informado';
          }
        } catch (cursoErr) {
          console.warn('Erro ao buscar curso:', cursoErr);
        }
      }

      const viewCur = document.getElementById('view-curso');
      const editCur = document.getElementById('edit-curso');
      if (viewCur) { viewCur.textContent = cursoNome; }
      if (editCur) { editCur.value = cursoNome; }

      const viewTur = document.getElementById('view-turma');
      const editTur = document.getElementById('edit-turma');
      if (viewTur && profile.turma) { viewTur.textContent = profile.turma; }
      if (editTur) { editTur.value = profile.turma || ''; }

      const viewPer = document.getElementById('view-periodo');
      const editPer = document.getElementById('edit-periodo');
      if (viewPer && profile.periodo_letivo) { viewPer.textContent = profile.periodo_letivo; }
      if (editPer) { editPer.value = profile.periodo_letivo || ''; }
    } else if (tipo === 'superusuario') {
      const hide = (id) => { const el = document.getElementById(id); if (el) el.closest('.dado-perfil')?.classList.add('oculto'); };
      hide('dado-matricula');
      hide('dado-curso');
      hide('dado-turma');
      hide('dado-periodo');
    }
    
    // Renderizar navegação e inicializar sidebar
    // Only render navigation on perfil.html; other pages handle their own nav
    const isPerfilPage = window.location.pathname.includes('perfil.html');
    if (isPerfilPage) {
      renderizarNavegacao(tipo);
      // Carregar avisos e pendências
      carregarAvisos();
      carregarPendencias();
    }
    initSidebar();
  } catch (err) {
    console.error('Erro ao carregar perfil:', err);
    // Em caso de erro, ainda assim tenta mostrar dados básicos
    const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setText('perfil-nome', 'Erro ao carregar');
    setText('perfil-email', 'Tente novamente');
    setText('perfil-status', 'Erro');
    setText('perfil-tipo-badge', 'Erro');
    setText('view-nome', 'Erro');
    setText('view-email', 'Erro');
    setText('view-telefone', 'Erro');
    setText('sidebar-nome', 'Erro');
    setText('sidebar-email', 'Erro');
    setText('sidebar-badge', 'Erro');
    setText('perfil-avatar', 'E');
    setText('sidebar-avatar', 'E');
  }
}

// Avatar upload
async function handleAvatarUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  // Validate file
  const maxSize = 5 * 1024 * 1024; // 5MB
  if (file.size > maxSize) {
    alert('Arquivo muito grande. Tamanho máximo: 5MB');
    event.target.value = '';
    return;
  }

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type)) {
    alert('Tipo de arquivo não suportado. Use: JPG, PNG, WebP ou GIF');
    event.target.value = '';
    return;
  }

  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return;

  // Pequena alteração: obter perfil atual para deletar foto antiga do storage
  let currentProfile = null;
  try {
    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('url_foto')
      .eq('id', user.id)
      .single();
    currentProfile = profile;
  } catch (err) {
    console.warn('Não foi possível carregar perfil antigo para deleção:', err);
  }

  // Delete foto antiga do bucket, se existir
  if (currentProfile && currentProfile.url_foto) {
    const oldFileName = currentProfile.url_foto.includes('/') 
      ? currentProfile.url_foto.split('/').pop() 
      : currentProfile.url_foto;
    try {
      await supabaseClient.storage.from('avatars').remove([oldFileName]);
      console.log('Foto antiga deletada do storage:', oldFileName);
    } catch (delErr) {
      console.warn('Não foi possível deletar foto antiga do storage:', delErr);
    }
  }

  const fileExt = file.name.split('.').pop();
  const fileName = `${user.id}/${Date.now()}.${fileExt}`;

  try {
    // Show loading state
    const avatarEl = document.getElementById('perfil-avatar');
    const originalContent = avatarEl.innerHTML;
    avatarEl.innerHTML = '<div class="spinner" style="width:24px;height:24px;border:3px solid var(--cor-borda);border-top-color:var(--azul-medio);border-radius:50%;animation:spin 1s linear infinite"></div>';

    // Upload to storage
    const { error: uploadError } = await supabaseClient.storage
      .from('avatars')
      .upload(fileName, file, { upsert: true });

    if (uploadError) throw uploadError;

    // Get public URL
    const { data } = supabaseClient.storage.from('avatars').getPublicUrl(fileName);
    const publicUrl = data.publicUrl;

    // Update profile with photo URL
    const { error: profileError } = await supabaseClient
      .from('profiles')
      .update({ url_foto: publicUrl })
      .eq('id', user.id);

    if (profileError) throw profileError;

    // Update UI
    avatarEl.innerHTML = `<img src="${publicUrl}?t=${Date.now()}" alt="Foto de perfil" style="width:100%;height:100%;border-radius:50%;object-fit:cover">`;

    // Reload profile to get updated url_foto and update sidebar
    const { data: updatedProfile } = await supabaseClient
      .from('profiles')
      .select('nome, url_foto')
      .eq('id', user.id)
      .single();
    if (updatedProfile) {
      atualizarSidebarAvatar(updatedProfile);
      // Armazena a URL do avatar em localStorage para ser lido pelo dashboard-aluno
      localStorage.setItem('dashboard_avatar_url', publicUrl);
    }

    alert('Foto de perfil atualizada com sucesso!');
  } catch (err) {
    console.error('Erro ao upload avatar:', err);
    alert('Erro ao atualizar foto: ' + err.message);
    // Restore original
    const iniciales = (document.getElementById('perfil-nome').textContent || 'U').split(' ').map(p => p[0]).join('').toUpperCase().substring(0, 2);
    document.getElementById('perfil-avatar').textContent = iniciales;
  } finally {
    event.target.value = '';
  }
}

// Initialize avatar upload listener
document.getElementById('avatar-upload')?.addEventListener('change', handleAvatarUpload);

function renderizarNavegacao(tipo) {
  const nav = document.getElementById('sidebar-nav');
  if (!nav) return;

  const SVG = {
    inicio: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
    disciplinas: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    horario: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    cursos: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    perfil: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    gestao: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    relatorio: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    obs: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
  };

  const linksAluno = [
    { href: 'dashboard-aluno.html', label: 'Início', icon: SVG.inicio },
    { href: 'disciplinas.html', label: 'Minhas Disciplinas', icon: SVG.disciplinas },
    { href: 'horario.html', label: 'Meu Horário', icon: SVG.horario },
    { href: 'visualizacao-cursos.html', label: 'Visualizar Cursos', icon: SVG.cursos },
    { href: 'perfil.html', label: 'Meu Perfil', icon: SVG.perfil, ativo: true }
  ];

  const linksFuncionario = [
    { href: 'dashboard-funcionario.html', label: 'Início', icon: SVG.inicio },
    { href: 'gestao-cursos.html', label: 'Gestão de Cursos', icon: SVG.gestao },
    { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: SVG.disciplinas },
    { href: 'reporte-matricula.html', label: 'Relatórios BI', icon: SVG.relatorio },
    { href: 'superusuario-observacoes.html', label: 'Observações', icon: SVG.obs },
    { href: 'perfil.html', label: 'Meu Perfil', icon: SVG.perfil, ativo: true }
  ];

  const linksAdmin = [
    { href: 'dashboard-admin.html', label: 'Painel', icon: SVG.inicio },
    { href: 'gestao-cursos.html', label: 'Cursos e Carreiras', icon: SVG.gestao },
    { href: 'gestao-disciplinas.html', label: 'Disciplinas', icon: SVG.disciplinas },
    { href: 'reporte-matricula.html', label: 'Relatórios', icon: SVG.relatorio },
    { href: 'perfil.html', label: 'Meu Perfil', icon: SVG.perfil, ativo: true }
  ];

  if (tipo === 'superusuario') {
    renderSidebarSuperusuario('perfil.html');
    return;
  }

  const links = tipo === 'funcionario' ? linksFuncionario : tipo === 'admin' ? linksAdmin : linksAluno;
  nav.innerHTML = links.map(link => `
    <a href="${link.href}" class="sidebar__link ${link.ativo ? 'sidebar__link--ativo' : ''}" ${link.ativo ? 'aria-current="page"' : ''}>
      ${link.icon}${link.label}
    </a>
  `).join('');


}

async function carregarAvisos() {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return;

  const { data, error } = await supabaseClient
    .from('avisos')
    .select('titulo, descricao')
    .eq('ativo', true)
    .limit(3);

  if (!error && data?.length > 0) {
    avisosContainer.innerHTML = data.map(a => `
      <div class="aviso" role="status">
        <div class="aviso__icone">!</div>
        <div>
          <p class="aviso__titulo">${a.titulo}</p>
          <p class="aviso__texto">${a.descricao}</p>
        </div>
      </div>
    `).join('');
  } else {
    avisosContainer.innerHTML = avisosFallback;
  }
}

/**
 * Determina o próximo período letivo baseado no período atual
 * Implementação reutilizada do dashboard-aluno.js e matricula.js
 */
function proximoPeriodo(periodo) {
  if (!periodo || !periodo.match(/^\d{4}\.[12]$/)) return null;
  const [ano, sem] = periodo.split('.').map(Number);
  if (sem === 1) return `${ano}.2`;
  return `${ano + 1}.1`;
}

/**
 * Obtém o período atual no formato ANO.SEMESTRE
 */
function getPeriodoAtual() {
  const now = new Date();
  const year = now.getFullYear();
  const sem = now.getMonth() < 6 ? 1 : 2;
  return `${year}.${sem}`;
}

/**
 * Carregar pendências do usuário
 * Para alunos: matrículas pendentes, documentos médicos, rematricula
 */
async function carregarPendencias() {
  const pendenciasContainer = document.getElementById('pendencias-lista');
  const pendenciasVazio = document.getElementById('pendencias-vazio');

  // Garantir que o container existe, mas não depender da sidebar
  if (!pendenciasContainer || !pendenciasVazio) return;

  // Inicializar com carregando - será atualizado quando todas as consultas completarem
  let pendencias = [];
  let consultasComSucesso = 0;
  let consultasComErro = 0;
  const erros = [];

  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) {
      pendenciasContainer.innerHTML = '';
      pendenciasVazio?.classList.remove('oculto');
      pendenciasContainer?.classList.add('oculto');
      return;
    }

    const { data: profile } = await supabaseClient.from('profiles').select('role').eq('id', user.id).single();
    const role = profile?.role || 'aluno';

    // Para alunos, verificar pendências reais
    if (role === 'aluno') {
      // 1. Matrículas pendentes
      try {
        const { data: matriculasPendentes, error: matError } = await supabaseClient
          .from('matriculas')
          .select('id, status, disciplina_id, disciplinas(nome, codigo)')
          .eq('aluno_id', user.id)
          .eq('status', 'pendente');

        if (matError && matError.code !== 'PGRST116') {
          console.error('Erro ao carregar matrículas pendentes:', matError);
          consultasComErro++;
          erros.push('matrículas');
        } else {
          consultasComSucesso++;
          if (matriculasPendentes && matriculasPendentes.length > 0) {
            matriculasPendentes.forEach(m => {
              pendencias.push({
                tipo: 'matricula',
                titulo: 'Matrícula pendente',
                texto: `${m.disciplinas?.nome || 'Disciplina'} (${m.disciplinas?.codigo || '—'}) aguardando aprovação`,
                urgente: true
              });
            });
          }
        }
      } catch (e) {
        console.error('Erro na consulta de matrículas:', e);
        consultasComErro++;
        erros.push('matrículas');
      }

      // 2. Documentos médicos pendentes
      try {
        const { data: documentos, error: docError } = await supabaseClient
          .from('documentos_medicos')
          .select('id, tipo_documento, status')
          .eq('aluno_id', user.id)
          .eq('status', 'analise');

        if (docError && docError.code !== 'PGRST116') {
          console.error('Erro ao carregar documentos médicos:', docError);
          consultasComErro++;
          erros.push('documentos');
        } else {
          consultasComSucesso++;
          if (documentos && documentos.length > 0) {
            documentos.forEach(d => {
              pendencias.push({
                tipo: 'documento',
                titulo: 'Documento médico pendente',
                texto: `${d.tipo_documento || 'Atestado Médico'} aguardando análise`,
                urgente: true
              });
            });
          }
        }
      } catch (e) {
        console.error('Erro na consulta de documentos:', e);
        consultasComErro++;
        erros.push('documentos');
      }

      // 3. Rematricular necessária - usando a mesma lógica do dashboard-aluno.js
      // Passo 1: Carregar todas as matrículas confirmadas do aluno para análise
      let matriculasConfirmadas = [];
      let matriculasInfoError = null;
      try {
        const { data: mats, error: matsError } = await supabaseClient
          .from('matriculas')
          .select('id, periodo_letivo, disciplina_id, status')
          .eq('aluno_id', user.id)
          .eq('status', 'confirmada')
          .order('periodo_letivo', { ascending: false });

        if (matsError && matsError.code !== 'PGRST116') {
          console.error('Erro ao carregar matrículas para rematricula:', matsError);
          matriculasInfoError = matsError;
        } else {
          matriculasConfirmadas = mats || [];
        }
      } catch (e) {
        console.error('Erro na consulta de matrículas:', e);
        matriculasInfoError = e;
      }

      // Se houver erro na busca de matrículas, não pode verificar rematricula
      if (matriculasInfoError) {
        consultasComErro++;
        erros.push('rematricula');
      } else {
        consultasComSucesso++;

        // Passo 2: Carregar TODAS as matrículas do aluno para verificar existência no próximo período
        let todasMatriculas = [];
        try {
          const { data: matsAll, error: matsAllError } = await supabaseClient
            .from('matriculas')
            .select('id, periodo_letivo, disciplina_id, status')
            .eq('aluno_id', user.id)
            .order('periodo_letivo', { ascending: false });

          if (matsAllError && matsAllError.code !== 'PGRST116') {
            console.error('Erro ao carregar todas matrículas para verificação de rematricula:', matsAllError);
            // Sem dados suficientes para verificar rematricula, não adiciona pendências
          } else {
            todasMatriculas = matsAll || [];
          }
        } catch (e) {
          console.error('Erro na consulta de todas matrículas:', e);
          // Sem dados suficientes para verificar rematricula, não adiciona pendências
        }

        // Passo 3: Para cada matrícula confirmada, verificar necessidade de rematricula
        if (matriculasConfirmadas && matriculasConfirmadas.length > 0) {
          matriculasConfirmadas.forEach(m => {
            // Usar a mesma lógica do dashboard-aluno.js
            const proximo = proximoPeriodo(m.periodo_letivo);
            const mesesDesde = calcularMesesDesdePeriodo(m.periodo_letivo);

            // Rematícula é necessária se:
            // 1. Existe próximo período
            // 2. O período atual já passou (mesesDesde >= 0)
            // 3. NÃO existe outra matrícula da mesma disciplina no próximo período
            if (m.status === 'confirmada' && proximo) {
              const existeNoProximoPeriodo = todasMatriculas.some(m2 =>
                m2.disciplina_id === m.disciplina_id &&
                m2.periodo_letivo === proximo &&
                ['confirmada', 'pendente'].includes(m2.status)
              );

              if (mesesDesde >= 0 && !existeNoProximoPeriodo) {
                pendencias.push({
                  tipo: 'rematricula',
                  titulo: 'Rematrícula necessária',
                  texto: `Período ${m.periodo_letivo} - prazo expirado`,
                  urgente: false
                });
              }
            }
          });
        }
      }

      // Renderizar pendências
      if (pendencias.length > 0) {
        pendenciasContainer.innerHTML = pendencias.map(p => `
          <div class="aviso" role="status" style="border-left: 3px solid ${p.urgente ? '#d97706' : '#6b7280'};">
            <div class="aviso__icone" style="background: ${p.urgente ? '#d9770622' : '#6b728022'}; color: ${p.urgente ? '#d97706' : '#6b7280'};" aria-hidden="true">${p.urgente ? '!' : 'i'}</div>
            <div>
              <p class="aviso__titulo">${p.titulo}</p>
              <p class="aviso__texto">${p.texto}</p>
            </div>
          </div>
        `).join('');
        pendenciasContainer.classList.remove('oculto');
        pendenciasVazio.classList.add('oculto');
      } else if (consultasComErro > 0) {
        // Alguma consulta falhou, mas outras possivelmente tiveram sucesso
        // Mostrar mensagem parcial de erro
        pendenciasContainer.innerHTML = `<p class="tabela__vazio" style="color: #d97706;">Algumas pendências não puderam ser carregadas${erros.length > 0 ? ' (' + erros.join(', ') + ')' : ''}</p>`;
        pendenciasContainer.classList.remove('oculto');
        pendenciasVazio.classList.add('oculto');
      } else {
        pendenciasContainer.innerHTML = '';
        pendenciasVazio.classList.remove('oculto');
        pendenciasContainer.classList.add('oculto');
      }
    } else {
      // Para outros papéis (funcionario, admin, superusuario), não mostrar pendências específicas
      pendenciasContainer.innerHTML = '';
      pendenciasVazio.classList.remove('oculto');
      pendenciasContainer.classList.add('oculto');
    }
  } catch (err) {
    console.error('Erro ao carregar pendências:', err);
    pendenciasContainer.innerHTML = '<p class="tabela__vazio" style="color: #dc2626;">Erro ao carregar pendências. Tente novamente.</p>';
    pendenciasVazio.classList.add('oculto');
    pendenciasContainer.classList.remove('oculto');
  }
}

/**
 * Calcula meses desde o fim do período (helper para rematricula)
 * Usa a mesma lógica do dashboard-aluno.js
 */
function calcularMesesDesdePeriodo(periodo) {
  if (!periodo || !periodo.match(/^\d{4}\.[12]$/)) return null;
  const [ano, sem] = periodo.split('.').map(Number);
  const agora = new Date();
  const mesAtual = agora.getFullYear() * 12 + (agora.getMonth() + 1);
  const mesPeriodo = ano * 12 + (sem === 1 ? 6 : 12);
  return mesAtual - mesPeriodo;
}

document.getElementById('btn-editar-perfil')?.addEventListener('click', async () => {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return;
  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('nome, email, telefone')
    .eq('id', user.id)
    .single();

  document.getElementById('edit-nome').value = profile?.nome || '';
  document.getElementById('edit-email').value = profile?.email || '';
  document.getElementById('edit-telefone').value = profile?.telefone || '';

  document.getElementById('visualizacao-perfil')?.classList.add('oculto');
  document.getElementById('form-perfil')?.classList.remove('oculto');
});

document.getElementById('btn-cancelar-edicao')?.addEventListener('click', () => {
  document.getElementById('visualizacao-perfil')?.classList.remove('oculto');
  document.getElementById('form-perfil')?.classList.add('oculto');
});

document.getElementById('form-perfil')?.addEventListener('submit', async (e) => {
  e.preventDefault();

  const nome = document.getElementById('edit-nome');
  const email = document.getElementById('edit-email');
  const telefone = document.getElementById('edit-telefone');
  const btnSalvar = document.getElementById('btn-salvar-perfil');

  let valido = true;
  if (!validarCampo(nome, 'Informe seu nome completo.')) valido = false;
  if (!validarCampo(email, 'Informe seu e-mail.')) valido = false;
  else if (!validarEmail(email)) valido = false;

  if (!valido) return;

  setCarregando(btnSalvar, true);

  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    const { data: profile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('role')
      .eq('id', user?.id)
      .single();

    const ehFuncionario = profile?.role === 'funcionario' || profile?.role === 'superusuario';

    const updateData = {
      nome: nome.value.trim(),
      telefone: telefone.value.trim()
    };

    if (ehFuncionario) {
      updateData.perfil_editado = true;
      updateData.editado_em = new Date().toISOString();
    }

    const { error } = await supabaseClient
      .from('profiles')
      .update(updateData)
      .eq('id', user?.id);

    if (error) throw error;

    document.getElementById('perfil-nome').textContent = nome.value.trim();
    document.getElementById('sidebar-nome').textContent = nome.value.trim().split(' ')[0];

    if (ehFuncionario) {
      const { error: infraError } = await supabaseClient
        .from('notificacoes')
        .insert({
          para_role: 'superusuario',
          tipo: 'perfil_editado',
          mensagem: `O funcionário ${nome.value.trim()} atualizou seus dados pessoais`,
          referencia_id: user?.id,
          lido: false
        });

      if (infraError) console.error('Erro ao criar notificação:', infraError);
    }

    exibirFeedback('msg-perfil', 'Perfil atualizado com sucesso!', 'sucesso');

    document.getElementById('visualizacao-perfil')?.classList.remove('oculto');
    document.getElementById('form-perfil')?.classList.add('oculto');
  } catch (err) {
    exibirFeedback('msg-perfil', err.message || 'Erro ao salvar.', 'erro');
  } finally {
    setCarregando(btnSalvar, false);
  }
});

// Timeout wrapper to prevent infinite loading
async function carregarPerfilComTimeout() {
  try {
    await Promise.race([
      carregarPerfil(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout ao carregar perfil')), 15000))
    ]);
  } catch (err) {
    console.error('Erro fatal ao carregar perfil:', err);
    // Mostrar erro na UI
    const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setText('perfil-nome', 'Erro ao carregar');
    setText('perfil-email', 'Tempo esgotado ou erro de conexão');
    setText('view-nome', 'Erro');
    setText('view-email', 'Erro');
    setText('view-telefone', 'Erro');
    setText('sidebar-nome', 'Erro');
    setText('sidebar-email', 'Erro');
    setText('sidebar-badge', 'Erro');
  }
}

carregarPerfilComTimeout().catch(err => console.error(err));