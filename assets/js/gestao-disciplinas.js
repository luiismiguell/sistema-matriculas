/* ── gestao-disciplinas.js ── */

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

let disciplinas = [];
let cursosLookup = {};

const svgEdit = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';

function formatarStatus(s) { return s === 'ativa' ? 'Ativa' : 'Inativa'; }
function classeStatus(s) { return s === 'ativa' ? 'badge--verde' : 'badge--vermelho'; }

async function carregarDisciplinas() {
  const { data, error } = await supabaseClient
    .from('disciplinas')
    .select('id, codigo, nome, curso_id, professor, vagas_totais, vagas_disponiveis, horario, horario_inicio, horario_fim, dias_semana, faixa_horario, sala, status, idade_minima, idade_maxima, exige_laudo_medico')
    .order('nome');

  if (error) {
    console.error('Erro ao carregar disciplinas:', error);
    return [];
  }

  const disciplinaData = data || [];

  cursosLookup = {};
  for (const d of disciplinaData) {
    if (!cursosLookup[d.curso_id]) {
      const { data: curso } = await supabaseClient.from('cursos').select('nome').eq('id', d.curso_id).single();
      cursosLookup[d.curso_id] = { id: d.curso_id, nome: curso?.nome || 'Desconhecido' };
    }
  }

  return disciplinaData.map(d => ({
    id: d.id,
    codigo: d.codigo,
    nome: d.nome,
    curso_id: d.curso_id,
    curso: cursosLookup[d.curso_id]?.nome || 'Desconhecido',
    professor: d.professor,
    vagas_disponiveis: d.vagas_disponiveis,
    vagas_totais: d.vagas_totais,
    vagas: d.vagas_disponiveis,
    total: d.vagas_totais,
    status: d.status,
    horario: d.horario,
    horario_inicio: d.horario_inicio,
    horario_fim: d.horario_fim,
    dias_semana: d.dias_semana,
    dias: d.dias_semana,
    faixa_horario: d.faixa_horario,
    faixa: d.faixa_horario,
    sala: d.sala,
    idade_minima: d.idade_minima,
    idade_maxima: d.idade_maxima,
    exige_laudo_medico: d.exige_laudo_medico
  }));
}

function renderizarTabela(lista = disciplinas) {
    const corpo = document.querySelector('.tabela tbody');
    if (!corpo) return;
    corpo.innerHTML = lista.map(d => `<tr>
    <td><span class="badge badge--azul">${escaparHTML(d.codigo)}</span></td>
    <td>${escaparHTML(d.nome)}</td>
    <td>${escaparHTML(d.curso)}</td>
    <td>${escaparHTML(d.professor || '—')}</td>
    <td>${d.vagas}/${d.total}</td>
    <td>${escaparHTML(d.horario || '—')}</td>
    <td><span class="badge ${classeStatus(d.status)}">${formatarStatus(d.status)}</span></td>
    <td>
      <button class="btn-acao btn-acao--editar" data-id="${d.id}" title="Editar">${svgEdit}</button>
      <button class="btn-acao btn-acao--excluir" data-id="${d.id}" title="Excluir">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
      </button>
    </td>
  </tr>`).join('');

  document.querySelectorAll('.btn-acao--editar').forEach(btn => {
    btn.addEventListener('click', () => abrirModal(btn.dataset.id));
  });
  document.querySelectorAll('.btn-acao--excluir').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('Excluir esta disciplina?')) return;
      const { error } = await supabaseClient.from('disciplinas').delete().eq('id', btn.dataset.id);
      if (!error) {
        disciplinas = disciplinas.filter(d => d.id !== btn.dataset.id);
        renderizarTabela();
      }
    });
  });
}

async function abrirModal(id = null) {
  const isNew = !id || (typeof id === 'string' && !id.includes('-'));
  const disc = isNew ? null : disciplinas.find(d => d.id === id);
  const codigoPadrao = isNew ? 'CC-'+String(Math.floor(100+Math.random()*899)).padEnd(3,'0').slice(0,3) : '';
  document.getElementById('modal-disciplina-titulo').textContent = disc ? 'Editar Disciplina' : 'Nova Disciplina';
  document.getElementById('disc-id').value = disc?.id || '';
  document.getElementById('disc-codigo').value = disc?.codigo || codigoPadrao || '';
  document.getElementById('disc-nome').value = disc?.nome || '';
  document.getElementById('disc-curso').value = disc?.curso_id || '';
  document.getElementById('disc-professor').value = disc?.professor || '';
  document.getElementById('disc-vagas').value = disc?.vagas || 0;
  document.getElementById('disc-total').value = disc?.total || 0;
  document.getElementById('disc-status').value = disc?.status || 'ativa';
  document.getElementById('disc-horario').value = disc?.horario || '';
  document.getElementById('disc-horario-inicio').value = disc?.horario_inicio ? disc.horario_inicio.slice(0,5) : '';
  document.getElementById('disc-horario-fim').value = disc?.horario_fim ? disc.horario_fim.slice(0,5) : '';
  document.getElementById('disc-sala').value = disc?.sala || '';
  document.getElementById('disc-idade-min').value = disc?.idade_minima || '';
  document.getElementById('disc-idade-max').value = disc?.idade_maxima || '';
  document.getElementById('disc-exige-laudo').checked = disc?.exige_laudo_medico || false;
  
  // Preencher checkboxes de dias da semana
  const modal = document.getElementById('modal-disciplina');
  if (modal) {
    modal.classList.remove('oculto');
    modal.removeAttribute('inert');
  }
  const diasCheckboxes = document.getElementById('disc-dias-checkboxes');
  if (diasCheckboxes && disc?.dias_semana) {
    const dias = disc.dias_semana.split(',').map(d => d.trim());
    diasCheckboxes.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      cb.checked = dias.includes(cb.value);
    });
    atualizarDiasHidden();
  } else if (diasCheckboxes) {
    diasCheckboxes.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = false);
    atualizarDiasHidden();
  }
  
  document.getElementById('modal-disciplina').classList.remove('oculto');
}

function atualizarDiasHidden() {
  const checkboxes = document.getElementById('disc-dias-checkboxes');
  if (!checkboxes) return;
  const selecionados = Array.from(checkboxes.querySelectorAll('input[type="checkbox"]:checked'))
    .map(cb => cb.value);
  document.getElementById('disc-dias').value = selecionados.join(', ');
}

function fecharModal() {
  const modal = document.getElementById('modal-disciplina');
  if (modal) {
    modal.classList.add('oculto');
    modal.removeAttribute('inert');
    modal.removeAttribute('aria-hidden');
  }
  document.getElementById('form-disciplina').reset();
}

document.getElementById('btn-nova-disciplina')?.addEventListener('click', () => abrirModal());
document.getElementById('modal-fechar')?.addEventListener('click', fecharModal);
document.getElementById('btn-cancelar')?.addEventListener('click', fecharModal);
document.getElementById('modal-disciplina')?.addEventListener('click', e => {
  if (e.target === e.currentTarget) fecharModal();
});

// Event listeners para checkboxes de dias
document.getElementById('disc-dias-checkboxes')?.addEventListener('change', atualizarDiasHidden);

document.getElementById('form-disciplina')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  console.log('Form submit triggered');
  const btn = document.querySelector('#form-disciplina button[type="submit"]');
  const id = document.getElementById('disc-id').value;
  console.log('disc-id:', id);
  
  // Validar horários
  const inicio = document.getElementById('disc-horario-inicio').value;
  const fim = document.getElementById('disc-horario-fim').value;
  if (inicio && fim && inicio >= fim) {
    return exibirFeedback('msg-gestao-disciplinas', 'Horário de fim deve ser posterior ao de início.', 'erro');
  }
  
  const payload = {
    codigo: document.getElementById('disc-codigo').value.trim(),
    nome: document.getElementById('disc-nome').value.trim(),
    curso_id: document.getElementById('disc-curso').value,
    periodo: document.getElementById('disc-periodo').value,
    professor: document.getElementById('disc-professor').value.trim() || null,
    vagas_disponiveis: parseInt(document.getElementById('disc-vagas').value, 10),
    vagas_totais: parseInt(document.getElementById('disc-total').value, 10),
    status: document.getElementById('disc-status').value,
    horario: document.getElementById('disc-horario').value.trim() || null,
    horario_inicio: inicio || null,
    horario_fim: fim || null,
    dias_semana: document.getElementById('disc-dias').value.trim() || null,
    faixa_horario: document.getElementById('disc-faixa') ? document.getElementById('disc-faixa').value.trim() || null : null,
    sala: document.getElementById('disc-sala').value.trim() || null,
    idade_minima: document.getElementById('disc-idade-min').value ? parseInt(document.getElementById('disc-idade-min').value, 10) : null,
    idade_maxima: document.getElementById('disc-idade-max').value ? parseInt(document.getElementById('disc-idade-max').value, 10) : null,
    exige_laudo_medico: document.getElementById('disc-exige-laudo').checked
  };
  if (!payload.codigo || !payload.nome || !payload.curso_id || !payload.periodo) { console.log('Validation failed: missing fields'); return exibirFeedback('msg-gestao-disciplinas', 'Preencha código, nome, curso e período antes de salvar.', 'erro'); }

  setCarregando(btn, true);
  let error;
  if (id) {
    ({ error } = await supabaseClient.from('disciplinas').update(payload).eq('id', id));
  } else {
    ({ error } = await supabaseClient.from('disciplinas').insert(payload));
  }
  setCarregando(btn, false);

  if (!error) {
    fecharModal();
    disciplinas = await carregarDisciplinas();
    renderizarTabela();
  } else {
    const errMsg = error.message || error.statusText || 'Erro ao salvar disciplina';
    console.error('Erro Supabase:', error);
    exibirFeedback('msg-gestao-disciplinas', errMsg, 'erro');
  }
});

document.getElementById('busca-disciplina-admin')?.addEventListener('input', (e) => {
  const termo = e.target.value.toLowerCase();
  const filtrados = disciplinas.filter(d =>
    d.nome.toLowerCase().includes(termo) || d.codigo.toLowerCase().includes(termo) || d.curso.toLowerCase().includes(termo)
  );
  renderizarTabela(filtrados);
});

document.getElementById('filtro-curso')?.addEventListener('change', (e) => {
  const curso = e.target.value;
  const filtrados = disciplinas.filter(d => !curso || d.curso === curso);
  renderizarTabela(filtrados);
});

document.getElementById('filtro-status')?.addEventListener('change', (e) => {
  const status = e.target.value;
  const filtrados = disciplinas.filter(d => !status || d.status === status);
  renderizarTabela(filtrados);
});

async function carregarCursosParaSelect() {
  const { data } = await supabaseClient.from('cursos').select('id, nome, codigo').eq('status', 'ativo').order('nome');
  const cursoSelect = document.getElementById('disc-curso');
  const filtroCurso = document.getElementById('filtro-curso');
  if (cursoSelect && data) {
    cursoSelect.innerHTML = '<option value="">Selecione o curso</option>' + data.map(c => `<option value="${c.id}">${escaparHTML(c.codigo)} - ${escaparHTML(c.nome)}</option>`).join('');
  }
  if (filtroCurso && data) {
    filtroCurso.innerHTML = '<option value="">Todos os cursos</option>' + data.map(c => `<option value="${c.nome}">${escaparHTML(c.nome)}</option>`).join('');
  }
}

if (typeof supabaseClient === 'undefined') {
  console.warn('supabaseClient não carregado');
}

async function initGestaoDisciplinas() {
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
      .select('nome, email, role, url_foto')
      .eq('id', user.id)
      .single();

    if (profError || !profile || (profile.role !== 'funcionario' && profile.role !== 'superusuario' && profile.role !== 'admin')) {
      alert('Acesso restrito.');
      window.location.href = 'login.html';
      return;
    }

    // Montar sidebar baseado no role
    const nav = document.getElementById('sidebar-nav');
    const sidebarNome = document.getElementById('sidebar-nome');
    const sidebarEmail = document.getElementById('sidebar-email');
    const sidebarBadge = document.getElementById('sidebar-badge');

    if (sidebarNome) sidebarNome.textContent = profile.nome || 'Usuário';
    atualizarSidebarAvatar(profile);
    if (sidebarEmail) sidebarEmail.textContent = profile.email || user.email;
    if (sidebarBadge) {
      if (profile.role === 'superusuario') {
        sidebarBadge.textContent = 'Superusuário';
        sidebarBadge.style.background = 'rgba(220,38,38,.15)';
        sidebarBadge.style.color = '#dc2626';
      } else if (profile.role === 'admin') {
        sidebarBadge.textContent = 'Admin';
        sidebarBadge.className = 'sidebar__badge sidebar__badge--admin';
      } else {
        sidebarBadge.textContent = 'Funcionário';
        sidebarBadge.className = 'sidebar__badge sidebar__badge--func';
      }
    }

    if (nav) {
      let links = [];
      if (profile.role === 'superusuario') {
        links = [
          { href: 'dashboard-superusuario.html', label: 'Painel Global', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'gestao-cursos.html', label: 'Cursos e Vagas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>' },
          { href: 'gestao-disciplinas.html', label: 'Disciplinas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>', active: true },
          { href: 'reporte-matricula.html', label: 'BI e Relatórios', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>' },
          { href: 'perfil.html', label: 'Meu Perfil', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' }
        ];
      } else if (profile.role === 'funcionario') {
        links = [
          { href: 'dashboard-funcionario.html', label: 'Início', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'gestao-cursos.html', label: 'Gestão de Cursos', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>' },
          { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>', active: true },
          { href: 'reporte-matricula.html', label: 'Relatórios BI', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>' },
          { href: 'perfil.html', label: 'Meu Perfil', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' }
        ];
      } else { // admin
        links = [
          { href: 'dashboard-admin.html', label: 'Painel', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'gestao-cursos.html', label: 'Cursos e Carreiras', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>' },
          { href: 'gestao-disciplinas.html', label: 'Disciplinas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>', active: true },
          { href: 'reporte-matricula.html', label: 'Relatórios', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>' },
          { href: 'perfil.html', label: 'Meu Perfil', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' }
        ];
      }

      nav.innerHTML = links.map(link => `
        <a href="${link.href}" class="sidebar__link ${link.active ? 'sidebar__link--ativo' : ''}" ${link.active ? 'aria-current="page"' : ''}>
          ${link.icon}
          ${link.label}
          ${link.active ? '<span class="sidebar__badge sidebar__badge--admin">Você está aqui</span>' : ''}
        </a>
      `).join('');
    }

    initSidebar();

    await carregarCursosParaSelect();
    disciplinas = await carregarDisciplinas();
    renderizarTabela();
  } catch (err) {
    console.error('Erro ao inicializar gestão de disciplinas:', err);
  }
}

initGestaoDisciplinas().catch(err => console.error('Erro ao inicializar gestão de disciplinas:', err));