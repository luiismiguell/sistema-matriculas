// Controle de operações em andamento para evitar chamadas duplicadas
const matriculasEmProcessamento = new Set();

if (typeof supabaseClient === 'undefined') {
  console.warn('supabaseClient não carregado');
}



async function initDashboardFuncionario() {
  if (typeof supabaseClient === 'undefined') {
    console.error('Supabase client não carregado.');
    return;
  }

  try {
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    if (authError || !user) {
      window.location.href = 'login.html';
      return;
    }

    const { data: profile, error: profError } = await supabaseClient
      .from('profiles')
      .select('nome, email, role, periodo_letivo, url_foto')
      .eq('id', user.id)
      .single();

    if (profError || !profile) {
      // Perfil não existe - redirecionar para completar dados
      window.location.href = 'completar-dados.html';
      return;
    }

    if (profile.role !== 'funcionario' && profile.role !== 'superusuario') {
      // Usuário não-autorizado - redirecionar para seu dashboard correspondente
      let redirecionamento = 'login.html';
      if (profile.role === 'aluno') {
        redirecionamento = 'dashboard-aluno.html';
      } else if (profile.role === 'admin') {
        redirecionamento = 'dashboard-admin.html';
      } else if (profile.role === 'superusuario') {
        redirecionamento = 'dashboard-superusuario.html';
      }
      alert('Acesso restrito a funcionários.');
      window.location.href = redirecionamento;
      return;
    }

    document.getElementById('sidebar-nome').textContent = profile.nome || 'Funcionário';
    atualizarSidebarAvatar(profile);
    document.getElementById('sidebar-email').textContent = profile.email || user.email;

    // Atualizar badge do papel
    const badge = document.getElementById('sidebar-badge');
    if (badge) {
      badge.textContent = profile.role === 'superusuario' ? 'Superusuário' : 'Funcionário';
      badge.className = profile.role === 'superusuario' ? 'sidebar__badge sidebar__badge--super' : 'sidebar__badge sidebar__badge--funcionario';
    }

    // Popular menu dinâmico da sidebar conforme o papel real (profiles.role)
    if (profile.role === 'superusuario') {
      renderSidebarSuperusuario('dashboard-funcionario.html');
    } else {
      renderSidebarFuncionario('dashboard-funcionario.html');
    }
    document.getElementById('banner-saudacao').textContent = `Olá, ${profile.nome || 'Funcionário'}!`;
    document.getElementById('periodo-texto').textContent = profile.periodo_letivo || '2026/1';

    initSidebar();
    carregarKPIsEListas(profile);
    configurarBuscaUsuarios();
    configurarRematricula();
  } catch (err) {
    console.error('Erro ao inicializar dashboard funcionário:', err);
  }
}

initDashboardFuncionario().catch(err => console.error('Erro ao inicializar dashboard funcionário:', err));

async function carregarKPIsEListas(profile) {
  try {
    // Alunos ativos
    const { count: totalAlunos } = await supabaseClient
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'aluno');
    document.getElementById('val-total-alunos').textContent = totalAlunos || 0;

    // Professores
    const { count: totalProf } = await supabaseClient
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'professor');
    document.getElementById('val-total-professores').textContent = totalProf || 0;

    // Matrículas pendentes
    const { count: matPendentes } = await supabaseClient
      .from('matriculas')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pendente');
    document.getElementById('val-matriculas-pendentes').textContent = matPendentes || 0;

    // Atestados pendentes (documentos médicos)
    const { data: documentos, error: docError } = await supabaseClient
      .from('documentos_medicos')
      .select('*')
      .eq('status', 'analise');

    const totalAtestados = documentos ? documentos.length : 0;
    document.getElementById('val-pendentes-atestado').textContent = totalAtestados;

    // Renderizar tabela de atestados
    renderizarAtestados(documentos || []);

    // Renderizar matrículas pendentes na sidebar
    carregarMatriculasPendentesSidebar();

    // Carregar notificações para funcionário / superusuário
    const role = profile?.role === 'superusuario' ? 'superusuario' : 'funcionario';
    carregarNotificacoes(role);

    // Carregar matrículas para aprovação
    carregarMatriculasParaAprovacao();
  } catch (err) {
    console.error('Erro ao carregar KPIs:', err);
  }
}

// Carregar matrículas pendentes para aprovação
async function carregarMatriculasParaAprovacao() {
  const tbody = document.getElementById('tabela-matriculas-aprovacao');
  if (!tbody) return;

  try {
    const { data: matriculas, error } = await supabaseClient
      .from('matriculas')
      .select(`
        id,
        periodo_letivo,
        status,
        criado_em,
        aluno_id,
        disciplina_id,
        profiles!matriculas_aluno_id_fkey (nome, matricula),
        disciplinas (nome, codigo, curso_id, cursos (nome))
      `)
      .eq('status', 'pendente')
      .order('criado_em', { ascending: false });

    if (error) throw error;

    if (!matriculas || !matriculas.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="tabela__vazio">Nenhuma matrícula pendente de aprovação.</td></tr>`;
      return;
    }

    tbody.innerHTML = matriculas.map(m => {
      const aluno = m.profiles;
      const disciplina = m.disciplinas;
      const curso = disciplina?.cursos;
      return `
        <tr>
          <td><strong>${aluno?.nome || 'Aluno'}</strong></td>
          <td>${aluno?.matricula || '—'}</td>
          <td>${disciplina?.nome || '—'}</td>
          <td>${curso?.nome || '—'}</td>
          <td>${m.periodo_letivo || '—'}</td>
          <td>${new Date(m.criado_em).toLocaleString('pt-BR')}</td>
          <td style="text-align: right;">
            <button class="btn btn--pequeno btn--primario" onclick="aprovarMatricula('${m.id}')">Aprovar</button>
            <button class="btn btn--pequeno btn--outline" onclick="rejeitarMatricula('${m.id}')">Rejeitar</button>
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    console.error('Erro ao carregar matrículas para aprovação:', err);
    tbody.innerHTML = `<tr><td colspan="7" class="tabela__vazio">Erro ao carregar matrículas.</td></tr>`;
  }
}

// Função para rejeitar matrícula
window.rejeitarMatricula = async function(id) {
  // Prevenção de chamadas duplicadas
  if (matriculasEmProcessamento.has(id)) {
    return;
  }
  matriculasEmProcessamento.add(id);

  try {
    // Confirmar rejeição e obter motivo
    const confirmar = confirm('Tem certeza que deseja rejeitar esta matrícula?');
    if (!confirmar) {
      return;
    }

    const motivo = prompt('Motivo da rejeição:', 'Rejeitada pela administração');
    if (motivo === null) {
      return;
    }

    // Desabilitar botões visualmente
    const botoes = document.querySelectorAll(`button[onclick*="rejeitarMatricula('${id}')"]`);
    botoes.forEach(btn => {
      btn.disabled = true;
      btn.dataset.originalText = btn.textContent;
      btn.textContent = 'Processando...';
    });

    const { data, error } = await supabaseClient.rpc('admin_rejeitar_matricula', {
      p_matricula_id: id,
      p_motivo: motivo || 'Rejeitada pela administração'
    });

    if (error) throw error;
    if (!data?.sucesso) throw new Error(data?.erro || 'Erro ao rejeitar matrícula');

    alert(data.mensagem || 'Matrícula rejeitada com sucesso!');

    try {
      await carregarKPIsEListas();
    } catch (err) {
      alert('Operação concluída, mas não foi possível atualizar a tela. Atualize a página.');
    }
  } catch (err) {
    alert('Erro ao rejeitar: ' + err.message);
  } finally {
    matriculasEmProcessamento.delete(id);
    // Restaurar botões
    const botoes = document.querySelectorAll(`button[onclick*="rejeitarMatricula('${id}')"]`);
    botoes.forEach(btn => {
      btn.disabled = false;
      if (btn.dataset.originalText) {
        btn.textContent = btn.dataset.originalText;
        delete btn.dataset.originalText;
      }
    });
  }
};

function renderizarAtestados(documentos) {
  const tbody = document.getElementById('tabela-atestados');
  if (!documentos.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="tabela__vazio">Nenhum atestado pendente no momento.</td></tr>`;
    return;
  }

  tbody.innerHTML = documentos.map(d => `
    <tr>
      <td><strong>${d.aluno_nome || 'Aluno'}</strong></td>
      <td>${d.aluno_matricula || '—'}</td>
      <td>${d.tipo_documento || 'Atestado Médico'}</td>
      <td>${new Date(d.criado_em || Date.now()).toLocaleDateString('pt-BR')}</td>
      <td><span class="badge badge--analise">Em Análise</span></td>
      <td style="text-align: right;">
        <button class="btn btn--pequeno btn--primario" onclick="avaliarAtestado('${d.id}', 'aprovado')">Aprovar</button>
        <button class="btn btn--pequeno btn--outline" onclick="avaliarAtestado('${d.id}', 'rejeitado')">Rejeitar</button>
      </td>
    </tr>
  `).join('');
}

window.avaliarAtestado = async function(id, novoStatus) {
  try {
    const { error } = await supabaseClient
      .from('documentos_medicos')
      .update({ status: novoStatus })
      .eq('id', id);

    if (error) throw error;
    alert(`Documento ${novoStatus} com sucesso!`);
    carregarKPIsEListas();
  } catch (err) {
    alert('Erro ao atualizar documento: ' + err.message);
  }
};

async function carregarMatriculasPendentesSidebar() {
  const container = document.getElementById('matriculas-pendentes');
  try {
    const { data: matriculas } = await supabaseClient
      .from('matriculas')
      .select('*, profiles(nome, matricula), disciplinas(nome)')
      .eq('status', 'pendente')
      .limit(5);

    if (!matriculas || !matriculas.length) {
      container.innerHTML = `<p class="tabela__vazio">Nenhuma matrícula pendente.</p>`;
      return;
    }

    container.innerHTML = matriculas.map(m => `
      <div style="padding: 0.75rem 0; border-bottom: 1px solid var(--cor-borda);">
        <p style="font-weight:600; font-size:0.9rem;">${m.profiles?.nome || 'Aluno'}</p>
        <p style="font-size:0.8rem; color:var(--cor-texto-secundario);">Disciplina: ${m.disciplinas?.nome || '—'}</p>
        <div style="margin-top: 0.5rem; display: flex; gap: 0.5rem;">
          <button class="btn btn--pequeno btn--primario" onclick="aprovarMatricula('${m.id}')">Aprovar</button>
        </div>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<p class="tabela__vazio">Erro ao carregar matrículas.</p>`;
  }
}

window.aprovarMatricula = async function(id) {
  // Prevenção de chamadas duplicadas
  if (matriculasEmProcessamento.has(id)) {
    return;
  }
  matriculasEmProcessamento.add(id);

  // Desabilitar botões visualmente
  const botoes = document.querySelectorAll(`button[onclick*="aprovarMatricula('${id}')"]`);
  botoes.forEach(btn => {
    btn.disabled = true;
    btn.dataset.originalText = btn.textContent;
    btn.textContent = 'Processando...';
  });

  let operacaoSucesso = false;
  try {
    // Chamar diretamente a RPC - validações (existência, status, permissões, vagas) são feitas no banco
    const { data, error } = await supabaseClient.rpc('admin_aprovar_matricula', {
      p_matricula_id: id
    });

    if (error) throw error;
    if (!data?.sucesso) throw new Error(data?.erro || 'Erro ao aprovar matrícula');

    operacaoSucesso = true;
    alert(data.mensagem || 'Matrícula aprovada com sucesso!');

    try {
      await carregarKPIsEListas();
    } catch (err) {
      alert('Operação concluída, mas não foi possível atualizar a tela. Atualize a página.');
    }
  } catch (err) {
    alert('Erro ao aprovar: ' + err.message);
  } finally {
    matriculasEmProcessamento.delete(id);
    // Restaurar botões
    const botoes = document.querySelectorAll(`button[onclick*="aprovarMatricula('${id}')"]`);
    botoes.forEach(btn => {
      btn.disabled = false;
      if (btn.dataset.originalText) {
        btn.textContent = btn.dataset.originalText;
        delete btn.dataset.originalText;
      }
    });
  }
};

async function carregarNotificacoes(role) {
  const container = document.getElementById('notificacoes-lista');
  try {
    const { data: notif } = await supabaseClient
      .from('notificacoes')
      .select('*')
      .or(`para_role.eq.${role},para_role.eq.todos`)
      .order('criado_em', { ascending: false })
      .limit(10);

    if (!notif || !notif.length) {
      container.innerHTML = `<p class="tabela__vazio">Nenhuma notificação recente.</p>`;
      return;
    }

    container.innerHTML = notif.map(n => `
      <div style="padding: 0.75rem 0; border-bottom: 1px solid var(--cor-borda); font-size: 0.85rem;">
        <p style="font-weight:600; color:var(--cor-primaria);">${n.tipo.replace('_', ' ').toUpperCase()}</p>
        <p>${n.mensagem}</p>
        <span style="font-size:0.75rem; color:var(--cor-texto-secundario);">${new Date(n.criado_em).toLocaleString('pt-BR')}</span>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = `<p class="tabela__vazio">Sem notificações.</p>`;
  }
}

function configurarBuscaUsuarios() {
  const input = document.getElementById('busca-nome');
  const selectRole = document.getElementById('busca-role');
  const tbody = document.getElementById('tabela-busca-resultado');

  const executarBusca = async () => {
    const termo = input.value.trim();
    const roleFiltro = selectRole.value;

    let query = supabaseClient.from('profiles').select('*').limit(20);
    if (termo) query = query.ilike('nome', `%${termo}%`);
    if (roleFiltro) query = query.eq('role', roleFiltro);

    const { data: usuarios, error } = await query;
    if (error || !usuarios || !usuarios.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="tabela__vazio">Nenhum usuário encontrado</td></tr>`;
      return;
    }

    tbody.innerHTML = usuarios.map(u => `
      <tr>
        <td><strong>${u.nome || '—'}</strong></td>
        <td>${u.matricula || '—'}</td>
        <td><span class="badge">${u.role || 'aluno'}</span></td>
        <td>${u.status_conta || 'Ativo'}</td>
        <td style="text-align: right;">
          <button class="btn btn--pequeno btn--outline" onclick="verDetalhesUsuario('${u.id}')">Detalhes</button>
        </td>
      </tr>
    `).join('');
  };

  input?.addEventListener('input', executarBusca);
  selectRole?.addEventListener('change', executarBusca);
}

window.verDetalhesUsuario = function(id) {
  alert('Visualizando detalhes do ID: ' + id);
};

function configurarRematricula() {
  const form = document.getElementById('form-periodo-rematricula');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inicio = document.getElementById('rematricula-inicio').value;
    const fim = document.getElementById('rematricula-fim').value;

    if (!inicio || !fim) {
      exibirFeedback('msg-periodo-rematricula', 'Preencha as datas de início e fim.', 'erro');
      return;
    }

    try {
      // Salvar configuração de período na tabela de parâmetros ou config global
      const { error } = await supabaseClient.from('configuracoes').upsert({
        chave: 'periodo_rematricula',
        valor: { inicio, fim }
      });

      // Disparar notificação para todos os alunos sobre abertura de rematrícula
      await supabaseClient.from('notificacoes').insert({
        para_role: 'aluno',
        tipo: 'rematricula_aberta',
        mensagem: `O período de rematrícula foi aberto de ${new Date(inicio).toLocaleDateString('pt-BR')} até ${new Date(fim).toLocaleDateString('pt-BR')}.`,
        lido: false
      });

      exibirFeedback('msg-periodo-rematricula', 'Período de rematrícula salvo e alunos notificados!', 'sucesso');
      setTimeout(() => fecharModal('modal-periodo-rematricula'), 1500);
    } catch (err) {
      exibirFeedback('msg-periodo-rematricula', 'Erro ao salvar: ' + err.message, 'erro');
    }
  });
}
