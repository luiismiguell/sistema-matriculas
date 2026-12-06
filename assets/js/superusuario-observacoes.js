// superusuario-observacoes.js
let allHistorico = [];
let allDisciplinas = [];
let allProfiles = [];
let currentObsId = null;

async function initObservacoes() {
  if (typeof supabaseClient === 'undefined') {
    console.error('supabaseClient não carregado.');
    return;
  }

  const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
  if (authError || !user) { window.location.href = 'login.html'; return; }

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

  const sidebarNome = document.getElementById('sidebar-nome');
  if (sidebarNome) sidebarNome.textContent = profile.nome || 'Superusuário';
  const sidebarEmail = document.getElementById('sidebar-email');
  if (sidebarEmail) sidebarEmail.textContent = profile.email || user.email;
  const sidebarBadge = document.getElementById('sidebar-badge');
  if (sidebarBadge) { sidebarBadge.textContent = 'Superusuário'; sidebarBadge.className = 'sidebar__badge sidebar__badge--super'; }
  atualizarSidebarAvatar(profile);
  renderSidebarSuperusuario('superusuario-observacoes.html');
  initSidebar();

  await carregarDadosIniciais();
  configurarFiltros();
}

initObservacoes().catch(err => console.error('Erro ao inicializar observações:', err));

async function carregarDadosIniciais() {
  try {
    // Carregar disciplinas
    const { data: disc } = await supabaseClient
      .from('disciplinas')
      .select('id, nome, codigo, curso_id, carga_horaria')
      .order('nome');
    allDisciplinas = disc || [];

    // Carregar perfis (alunos e professores)
    const { data: perf } = await supabaseClient
      .from('profiles')
      .select('id, nome, email, cpf, matricula, role')
      .order('nome');
    allProfiles = perf || [];

    // Preencher filtros
    preencherFiltroDisciplinas();
    preencherFiltroPeriodos();

    // Carregar histórico
    await carregarHistoricoComObservacoes();
  } catch (err) {
    console.error('Erro ao carregar dados iniciais:', err);
    document.getElementById('lista-alunos-obs').innerHTML = 
      `<tr><td colspan="9" class="tabela__vazio">Erro ao carregar dados</td></tr>`;
  }
}

function preencherFiltroDisciplinas() {
  const select = document.getElementById('filtro-disciplina');
  allDisciplinas.forEach(d => {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = `${d.codigo} - ${d.nome}`;
    select.appendChild(opt);
  });
}

function preencherFiltroPeriodos() {
  const select = document.getElementById('filtro-periodo');
  const periodos = [...new Set(allHistorico.map(h => h.periodo_letivo))].sort().reverse();
  periodos.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p;
    opt.textContent = p;
    select.appendChild(opt);
  });
}

function configurarFiltros() {
  document.getElementById('filtro-disciplina').addEventListener('change', aplicarFiltros);
  document.getElementById('filtro-aluno').addEventListener('input', debounce(aplicarFiltros, 300));
  document.getElementById('filtro-periodo').addEventListener('change', aplicarFiltros);
}

function aplicarFiltros() {
  const disciplinaId = document.getElementById('filtro-disciplina').value;
  const alunoBusca = document.getElementById('filtro-aluno').value.toLowerCase();
  const periodo = document.getElementById('filtro-periodo').value;

  let filtrados = allHistorico;

  if (disciplinaId) {
    filtrados = filtrados.filter(h => h.disciplina_id === disciplinaId);
  }
  if (periodo) {
    filtrados = filtrados.filter(h => h.periodo_letivo === periodo);
  }
  if (alunoBusca) {
    filtrados = filtrados.filter(h => {
      const aluno = allProfiles.find(p => p.id === h.aluno_id);
      return aluno && aluno.nome.toLowerCase().includes(alunoBusca);
    });
  }

  renderizarTabela(filtrados);
}

async function carregarHistoricoComObservacoes() {
  try {
    const { data, error } = await supabaseClient
      .from('historico_disciplinas')
      .select(`
        *,
        observacoes_aula (
          id,
          data_aula,
          numero_aula,
          observacao,
          professor_id,
          criado_em
        )
      `)
      .order('periodo_letivo', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) throw error;

    allHistorico = data || [];
    
    // Atualizar filtro de períodos
    preencherFiltroPeriodos();
    
    renderizarTabela(allHistorico);
  } catch (err) {
    console.error('Erro ao carregar histórico:', err);
    document.getElementById('lista-alunos-obs').innerHTML = 
      `<tr><td colspan="9" class="tabela__vazio">Erro ao carregar histórico</td></tr>`;
  }
}

function renderizarTabela(historico) {
  const tbody = document.getElementById('lista-alunos-obs');
  
  if (!historico.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="tabela__vazio">Nenhum registro encontrado</td></tr>`;
    return;
  }

  tbody.innerHTML = historico.map(h => {
    const aluno = allProfiles.find(p => p.id === h.aluno_id);
    const disciplina = allDisciplinas.find(d => d.id === h.disciplina_id);
    const professor = h.observacoes_aula?.[0] ? allProfiles.find(p => p.id === h.observacoes_aula[0].professor_id) : null;

    const totalAulas = h.total_aulas || 0;
    const aulasConcluidas = h.aulas_concluidas || 0;
    const pct = totalAulas > 0 ? Math.round((aulasConcluidas / totalAulas) * 100) : 0;
    
    let statusClass = 'status-badge--nao-iniciado';
    let statusTexto = 'Não iniciado';
    if (aulasConcluidas >= totalAulas && totalAulas > 0) {
      statusClass = 'status-badge--concluido';
      statusTexto = 'Concluído';
    } else if (aulasConcluidas > 0) {
      statusClass = 'status-badge--andamento';
      statusTexto = 'Em andamento';
    }

    const obsCount = h.observacoes_aula?.length || 0;

    return `
      <tr>
        <td>
          <div class="aluno-info">
            <span class="aluno-nome">${aluno?.nome || '—'}</span>
            <span class="aluno-cpf">${formatarCPF(aluno?.cpf) || 'CPF não informado'}</span>
          </div>
        </td>
        <td>${aluno?.cpf ? formatarCPF(aluno.cpf) : '—'}</td>
        <td>${aluno?.matricula || '—'}</td>
        <td>${aluno?.email || '—'}</td>
        <td>${disciplina?.nome || '—'} ${disciplina ? `<br><small style="color:var(--texto-sec)">${disciplina.codigo}</small>` : ''}</td>
        <td>${h.periodo_letivo || '—'}</td>
        <td><span class="status-badge ${statusClass}">${statusTexto}</span></td>
        <td>
          <div class="aulas-info">
            <div class="aulas-barra" style="max-width: 120px;">
              <div class="aulas-barra-fill" style="width: ${pct}%"></div>
            </div>
            <span class="aulas-texto">${aulasConcluidas}/${totalAulas}</span>
          </div>
        </td>
        <td>
          <div class="acoes-cell">
            <button class="btn-icon" onclick="abrirModalAluno('${h.id}')" aria-label="Ver detalhes do aluno" title="Ver detalhes">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
            <button class="btn-icon" onclick="abrirModalObs('${h.id}')" aria-label="Gerenciar observações" title="Observações (${obsCount})">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/></svg>
            </button>
            <button class="btn-icon" onclick="editarProgresso('${h.id}')" aria-label="Editar progresso" title="Editar aulas">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

async function abrirModalAluno(historicoId) {
  const h = allHistorico.find(x => x.id === historicoId);
  if (!h) return;

  const aluno = allProfiles.find(p => p.id === h.aluno_id);
  const disciplina = allDisciplinas.find(d => d.id === h.disciplina_id);
  const professor = allProfiles.find(p => p.id === h.observacoes_aula?.[0]?.professor_id);

  const totalAulas = h.total_aulas || 0;
  const aulasConcluidas = h.aulas_concluidas || 0;
  const pct = totalAulas > 0 ? Math.round((aulasConcluidas / totalAulas) * 100) : 0;

  let statusClass = 'status-badge--nao-iniciado';
  let statusTexto = 'Não iniciado';
  if (aulasConcluidas >= totalAulas && totalAulas > 0) {
    statusClass = 'status-badge--concluido';
    statusTexto = 'Concluído';
  } else if (aulasConcluidas > 0) {
    statusClass = 'status-badge--andamento';
    statusTexto = 'Em andamento';
  }

  const iniciais = aluno?.nome ? aluno.nome.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2) : '?';

  const modal = document.getElementById('modal-aluno');
  const corpo = document.getElementById('modal-aluno-corpo');

  corpo.innerHTML = `
    <div class="aluno-detalhe">
      <div class="aluno-detalhe__header">
        <div class="aluno-detalhe__avatar">${iniciais}</div>
        <div class="aluno-detalhe__info">
          <h3>${aluno?.nome || 'Aluno não encontrado'}</h3>
          <div class="aluno-detalhe__meta">
            <span><strong>CPF:</strong> ${aluno?.cpf ? formatarCPF(aluno.cpf) : 'Não informado'}</span>
            <span><strong>Matrícula:</strong> ${aluno?.matricula || 'Não informada'}</span>
            <span><strong>Email:</strong> ${aluno?.email || 'Não informado'}</span>
          </div>
        </div>
      </div>

      <div style="display:grid; gap:1rem; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));">
        <div style="padding:1rem; background:var(--cor-superficie); border-radius:var(--raio); border:1px solid var(--cor-borda);">
          <p style="font-size:.75rem; color:var(--texto-sec); margin:0 0 .25rem;">Disciplina</p>
          <p style="font-weight:600; margin:0;">${disciplina?.nome || '—'}</p>
          <p style="font-size:.8rem; color:var(--texto-sec); margin:.25rem 0 0;">${disciplina?.codigo || ''}</p>
        </div>
        <div style="padding:1rem; background:var(--cor-superficie); border-radius:var(--raio); border:1px solid var(--cor-borda);">
          <p style="font-size:.75rem; color:var(--texto-sec); margin:0 0 .25rem;">Período</p>
          <p style="font-weight:600; margin:0;">${h.periodo_letivo || '—'}</p>
        </div>
        <div style="padding:1rem; background:var(--cor-superficie); border-radius:var(--raio); border:1px solid var(--cor-borda);">
          <p style="font-size:.75rem; color:var(--texto-sec); margin:0 0 .25rem;">Status</p>
          <span class="status-badge ${statusClass}">${statusTexto}</span>
        </div>
        <div style="padding:1rem; background:var(--cor-superficie); border-radius:var(--raio); border:1px solid var(--cor-borda);">
          <p style="font-size:.75rem; color:var(--texto-sec); margin:0 0 .25rem;">Progresso</p>
          <div style="display:flex; align-items:center; gap:.5rem;">
            <div class="aulas-barra" style="flex:1; max-width:150px;">
              <div class="aulas-barra-fill" style="width:${pct}%"></div>
            </div>
            <span style="font-weight:600;">${aulasConcluidas}/${totalAulas} aulas (${pct}%)</span>
          </div>
        </div>
      </div>

      <div style="padding:1rem; background:var(--cor-superficie); border-radius:var(--raio); border:1px solid var(--cor-borda);">
        <h4 style="margin:0 0 1rem; font-size:.9rem; color:var(--azul-escuro);">Observações de Desempenho (${h.observacoes_aula?.length || 0})</h4>
        <div class="observacoes-lista" id="obs-lista-aluno">
          ${renderizarObservacoesAluno(h.observacoes_aula || [])}
        </div>
      </div>

      <div style="display:flex; gap:.75rem; justify-content:flex-end; margin-top:1rem;">
        <button class="btn btn--secundario" onclick="fecharModalAluno()">Fechar</button>
        <button class="btn btn--primario" onclick="abrirModalObs('${h.id}'); fecharModalAluno()">Gerenciar Observações</button>
      </div>
    </div>
  `;

  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden';
}

function renderizarObservacoesAluno(observacoes) {
  if (!observacoes.length) {
    return `
      <div class="observacoes-vazio">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="16" y1="13" x2="8" y2="13"/>
        </svg>
        <p>Nenhuma observação registrada</p>
      </div>
    `;
  }

  return observacoes.sort((a, b) => new Date(b.data_aula) - new Date(a.data_aula)).map(obs => {
    const prof = allProfiles.find(p => p.id === obs.professor_id);
    const dataFormatada = new Date(obs.data_aula).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return `
      <div class="observacao-card">
        <div class="observacao-card__header">
          <div class="observacao-card__data">
            <span>📅 ${dataFormatada}</span>
            <span class="observacao-card__numero">Aula ${obs.numero_aula}</span>
          </div>
          ${prof ? `<span class="observacao-card__professor">Por: ${prof.nome}</span>` : ''}
        </div>
        <div class="observacao-card__texto">${obs.observacao}</div>
      </div>
    `;
  }).join('');
}

async function abrirModalObs(historicoId) {
  const h = allHistorico.find(x => x.id === historicoId);
  if (!h) return;

  const aluno = allProfiles.find(p => p.id === h.aluno_id);
  const disciplina = allDisciplinas.find(d => d.id === h.disciplina_id);

  document.getElementById('modal-obs-titulo').textContent = `Observações - ${aluno?.nome} - ${disciplina?.nome}`;

  // Carregar observações existentes
  await carregarObservacoesExistentes(h.id);

  // Preencher campos ocultos
  document.getElementById('obs-historico-id').value = h.id;
  document.getElementById('obs-aluno-id').value = h.aluno_id;
  document.getElementById('obs-disciplina-id').value = h.disciplina_id;

  // Reset form para nova observação
  document.getElementById('form-obs').reset();
  document.getElementById('obs-id').value = '';
  document.getElementById('obs-numero-aula').value = (h.observacoes_aula?.length || 0) + 1;
  document.getElementById('obs-data').value = new Date().toISOString().split('T')[0];

  document.getElementById('modal-obs').style.display = 'flex';
  document.body.style.overflow = 'hidden';
}

async function carregarObservacoesExistentes(historicoId) {
  // As observações já vêm no histórico, mas podemos buscar atualizadas
  const { data } = await supabaseClient
    .from('observacoes_aula')
    .select('*')
    .eq('historico_id', historicoId)
    .order('numero_aula', { ascending: true });

  const container = document.getElementById('obs-lista-modal');
  if (container) {
    container.innerHTML = renderizarObservacoesExistentes(data || []);
  }
}

function renderizarObservacoesExistentes(observacoes) {
  if (!observacoes.length) {
    return '<p style="color:var(--texto-sec); text-align:center; padding:1rem;">Nenhuma observação</p>';
  }
  return observacoes.map(obs => {
    const prof = allProfiles.find(p => p.id === obs.professor_id);
    const dataFormatada = new Date(obs.data_aula).toLocaleDateString('pt-BR');
    return `
      <div class="observacao-card" style="margin-bottom:.5rem;">
        <div class="observacao-card__header">
          <div class="observacao-card__data">
            <span>📅 ${dataFormatada}</span>
            <span class="observacao-card__numero">Aula ${obs.numero_aula}</span>
          </div>
          ${prof ? `<span class="observacao-card__professor">Por: ${prof.nome}</span>` : ''}
        </div>
        <div class="observacao-card__texto">${obs.observacao}</div>
      </div>
    `;
  }).join('');
}

async function salvarObservacao(e) {
  e.preventDefault();
  
  const form = e.target;
  const obsId = document.getElementById('obs-id').value;
  const historicoId = document.getElementById('obs-historico-id').value;
  const alunoId = document.getElementById('obs-aluno-id').value;
  const disciplinaId = document.getElementById('obs-disciplina-id').value;
  const dataAula = document.getElementById('obs-data').value;
  const numeroAula = parseInt(document.getElementById('obs-numero').value);
  const observacao = document.getElementById('obs-texto').value.trim();

  if (!observacao) {
    alert('Digite uma observação');
    return;
  }

  try {
    const usuarioAtual = (await supabaseClient.auth.getUser()).data.user;
    
    const payload = {
      historico_id: historicoId,
      aluno_id: alunoId,
      disciplina_id: disciplinaId,
      professor_id: usuarioAtual?.id,
      data_aula: dataAula,
      numero_aula: numeroAula,
      observacao: observacao
    };

    let error;
    if (obsId) {
      // Atualizar
      const result = await supabaseClient
        .from('observacoes_aula')
        .update({ observacao, data_aula: dataAula, numero_aula: numeroAula })
        .eq('id', obsId);
      error = result.error;
    } else {
      // Inserir
      const result = await supabaseClient
        .from('observacoes_aula')
        .insert(payload);
      error = result.error;
    }

    if (error) throw error;

    alert('Observação salva com sucesso!');
    fecharModalObs();
    await carregarHistoricoComObservacoes(); // Recarregar tudo
  } catch (err) {
    console.error('Erro ao salvar observação:', err);
    alert('Erro ao salvar: ' + err.message);
  }
}

function editarProgresso(historicoId) {
  const h = allHistorico.find(x => x.id === historicoId);
  if (!h) return;

  const novoTotal = prompt(`Total de aulas da disciplina:`, h.total_aulas || 0);
  if (novoTotal === null) return;
  
  const novoConcluidas = prompt(`Aulas concluídas pelo aluno:`, h.aulas_concluidas || 0);
  if (novoConcluidas === null) return;

  const total = parseInt(novoTotal) || 0;
  const concluidas = parseInt(novoConcluidas) || 0;

  supabaseClient
    .from('historico_disciplinas')
    .update({ total_aulas: total, aulas_concluidas: concluidas })
    .eq('id', historicoId)
    .then(({ error }) => {
      if (error) throw error;
      alert('Progresso atualizado!');
      carregarHistoricoComObservacoes();
    })
    .catch(err => alert('Erro: ' + err.message));
}

function fecharModalAluno() {
  document.getElementById('modal-aluno').style.display = 'none';
  document.body.style.overflow = '';
}

function fecharModalObs() {
  document.getElementById('modal-obs').style.display = 'none';
  document.body.style.overflow = '';
}

function formatarCPF(cpf) {
  if (!cpf) return '';
  const nums = cpf.replace(/\D/g, '');
  if (nums.length !== 11) return cpf;
  return nums.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}

function debounce(fn, delay) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn.apply(this, args), delay);
  };
}

// Fechar modais ao clicar no overlay
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', e => {
    if (e.target === overlay) {
      if (overlay.id === 'modal-aluno') fecharModalAluno();
      if (overlay.id === 'modal-obs') fecharModalObs();
    }
  });
});

// Fechar com ESC
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    fecharModalAluno();
    fecharModalObs();
  }
});

// Form submit
document.getElementById('form-obs')?.addEventListener('submit', salvarObservacao);