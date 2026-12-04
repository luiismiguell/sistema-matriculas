/* ── reporte-matricula.js ── */

let cursos = [];
let disciplinas = [];
let matriculas = [];
let cursosAgregados = [];
let disciplinasAgregadas = [];
let modoAtual = 'cursos';
let periodoFiltro = 'todos';
let buscaTermo = '';

function corOcupacao(pct) {
  if (pct >= 80) return '#059669';
  if (pct >= 50) return '#F59E0B';
  return '#EF4444';
}

async function carregarDadosRelatorio() {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) {
    window.location.href = 'login.html';
    return;
  }

  const { data: profile, error: profileError } = await supabaseClient
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profileError || (profile?.role !== 'admin' && profile?.role !== 'funcionario' && profile?.role !== 'superusuario')) {
    exibirFeedback('msg-relatorio', 'Acesso restrito.', 'erro');
    return;
  }

  try {
    const { data: cursosData, error: cursosError } = await supabaseClient
      .from('cursos')
      .select('id, codigo, nome, status')
      .eq('status', 'ativo')
      .order('nome');

    if (cursosError) throw cursosError;
    cursos = cursosData || [];

    const { data: discData, error: discError } = await supabaseClient
      .from('disciplinas')
      .select('id, codigo, nome, curso_id, vagas_totais, vagas_disponiveis, status')
      .eq('status', 'ativa')
      .order('nome');

    if (discError) throw discError;
    disciplinas = discData || [];

    const { data: matData, error: matError } = await supabaseClient
      .from('matriculas')
      .select('id, disciplina_id, status, periodo_letivo')
      .eq('status', 'confirmada');

    if (matError) throw matError;
    matriculas = matData || [];

    popularFiltroPeriodos();
    processarDados();
    aplicarBusca();
  } catch (err) {
    console.error('Erro ao carregar relatórios:', err);
    exibirFeedback('msg-relatorio', 'Erro ao carregar dados: ' + err.message, 'erro');
  }
}

function popularFiltroPeriodos() {
  const select = document.getElementById('periodo-relatorio');
  if (!select) return;
  
  const periodos = [...new Set(matriculas.map(m => m.periodo_letivo).filter(Boolean))].sort();
  select.innerHTML = '<option value="todos">Todos os períodos</option>' +
    periodos.map(p => `<option value="${escaparHTML(p)}">${escaparHTML(p)}</option>`).join('');
}

function processarDados() {
  const cursoIdMap = {};
  cursos.forEach(c => { cursoIdMap[c.id] = c.nome; });

  const disciplinasPorCurso = {};
  disciplinas.forEach(d => {
    const cursoNome = cursoIdMap[d.curso_id] || '—';
    if (!disciplinasPorCurso[d.curso_id]) {
      disciplinasPorCurso[d.curso_id] = { cursoNome, dis: [] };
    }
    disciplinasPorCurso[d.curso_id].dis.push(d);
    disciplinasPorCurso[d.curso_id].cursoNome = cursoNome;
  });

  const matriculadosPorDisciplina = {};
  matriculas.forEach(m => {
    if (periodoFiltro !== 'todos' && m.periodo_letivo !== periodoFiltro) return;
    matriculadosPorDisciplina[m.disciplina_id] = (matriculadosPorDisciplina[m.disciplina_id] || 0) + 1;
  });

  cursosAgregados = cursos.map(c => {
    const grupo = disciplinasPorCurso[c.id] || { dis: [], cursoNome: c.nome };
    const dis = grupo.dis;
    const totalVagas = dis.reduce((sum, d) => sum + (d.vagas_totais || 0), 0);
    const vagasDisponiveis = dis.reduce((sum, d) => sum + (d.vagas_disponiveis || 0), 0);
    const matriculados = dis.reduce((sum, d) => sum + (matriculadosPorDisciplina[d.id] || 0), 0);
    const pct = totalVagas > 0 ? Math.round((matriculados / totalVagas) * 100) : 0;
    return {
      codigo: c.codigo,
      nome: c.nome,
      status: c.status,
      totalDisciplinas: dis.length,
      totalVagas,
      matriculados,
      vagasDisponiveis,
      pct
    };
  });

  disciplinasAgregadas = disciplinas.map(d => {
    const matriculados = matriculadosPorDisciplina[d.id] || 0;
    const totalVagas = d.vagas_totais || 0;
    const vagasDisponiveis = d.vagas_disponiveis || 0;
    const pct = totalVagas > 0 ? Math.round((matriculados / totalVagas) * 100) : 0;
    return {
      codigo: d.codigo,
      nome: d.nome,
      curso: cursoIdMap[d.curso_id] || '—',
      totalVagas,
      matriculados,
      vagasDisponiveis,
      pct
    };
  });

  aplicarBusca();
}

function aplicarBusca() {
  const termo = buscaTermo.toLowerCase();
  if (modoAtual === 'cursos') {
    const filtrados = cursosAgregados.filter(c =>
      c.nome.toLowerCase().includes(termo) || c.codigo.toLowerCase().includes(termo)
    );
    renderizarTabelaCursos(filtrados);
  } else {
    const filtrados = disciplinasAgregadas.filter(d =>
      d.nome.toLowerCase().includes(termo) || d.codigo.toLowerCase().includes(termo) || d.curso.toLowerCase().includes(termo)
    );
    renderizarTabelaDisciplinas(filtrados);
  }
  atualizarKPIs();
}

function atualizarKPIs() {
  const dados = modoAtual === 'cursos' ? cursosAgregados : disciplinasAgregadas;
  
  const totalCursosAtivos = cursos.filter(c => c.status === 'ativo').length;
  const totalDisciplinasAtivas = disciplinas.filter(d => d.status === 'ativa').length;
  const totalVagas = dados.reduce((s, d) => s + d.totalVagas, 0);
  const totalMatriculados = dados.reduce((s, d) => s + d.matriculados, 0);
  const totalDisponiveis = dados.reduce((s, d) => s + d.vagasDisponiveis, 0);
  const ocupacaoMedia = totalVagas > 0 ? Math.round((totalMatriculados / totalVagas) * 100) : 0;

  const kpiCursos = document.getElementById('kpi-cursos-ativos');
  const kpiMatriculas = document.getElementById('kpi-matriculas');
  const kpiOcupacao = document.getElementById('kpi-ocupacao');
  const kpiDisciplinas = document.getElementById('kpi-disciplinas');

  if (kpiCursos) kpiCursos.textContent = totalCursosAtivos;
  if (kpiMatriculas) kpiMatriculas.textContent = totalMatriculados;
  if (kpiOcupacao) kpiOcupacao.textContent = ocupacaoMedia + '%';
  if (kpiDisciplinas) kpiDisciplinas.textContent = totalDisciplinasAtivas;
}

function renderizarTabelaCursos(dados) {
  const corpo = document.getElementById('tabela-relatorio');
  if (!corpo) return;
  if (dados.length === 0) {
    corpo.innerHTML = '<tr><td colspan="6" class="tabela__vazio">Nenhum curso encontrado</td></tr>';
    return;
  }
  corpo.innerHTML = dados.map(d => `
    <tr>
      <td><span class="badge badge--azul">${escaparHTML(d.codigo)}</span></td>
      <td>${escaparHTML(d.nome)}</td>
      <td>${d.totalVagas}</td>
      <td>${d.matriculados}</td>
      <td>${d.vagasDisponiveis}</td>
      <td>
        <div class="barra-ocupacao" style="--pct: ${d.pct}%; --cor: ${corOcupacao(d.pct)}">
          <span>${d.pct}%</span>
        </div>
      </td>
    </tr>
  `).join('');
}

function renderizarTabelaDisciplinas(dados) {
  const corpo = document.getElementById('tabela-disciplinas');
  if (!corpo) return;
  if (dados.length === 0) {
    corpo.innerHTML = '<tr><td colspan="6" class="tabela__vazio">Nenhuma disciplina encontrada</td></tr>';
    return;
  }
  const top10 = [...dados].sort((a, b) => b.matriculados - a.matriculados).slice(0, 10);
  corpo.innerHTML = top10.map(d => `
    <tr>
      <td><span class="badge badge--azul">${escaparHTML(d.codigo)}</span></td>
      <td>${escaparHTML(d.nome)}</td>
      <td>${escaparHTML(d.curso)}</td>
      <td>${d.matriculados}</td>
      <td>${d.vagasDisponiveis}</td>
      <td>
        <div class="barra-ocupacao" style="--pct: ${d.pct}%; --cor: ${corOcupacao(d.pct)}">
          <span>${d.pct}%</span>
        </div>
      </td>
    </tr>
  `).join('');
}

function exportarCSV() {
  const dados = modoAtual === 'cursos' ? cursosAgregados : disciplinasAgregadas;
  if (dados.length === 0) {
    exibirFeedback('msg-relatorio', 'Nenhum dado para exportar', 'aviso');
    return;
  }
  
  let cabecalho, linhas;
  if (modoAtual === 'cursos') {
    cabecalho = 'Código,Nome,Vagas Totais,Matriculados,Disponíveis,Ocupação (%)\n';
    linhas = dados.map(d =>
      `"${d.codigo}","${d.nome}",${d.totalVagas},${d.matriculados},${d.vagasDisponiveis},${d.pct}`
    ).join('\n');
  } else {
    cabecalho = 'Código,Disciplina,Curso,Matriculados,Vagas Disponíveis,Ocupação (%)\n';
    linhas = dados.map(d =>
      `"${d.codigo}","${d.nome}","${d.curso}",${d.matriculados},${d.vagasDisponiveis},${d.pct}`
    ).join('\n');
  }
  const csv = cabecalho + linhas;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `relatorio-${modoAtual}-${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function trocarModo(novoModo) {
  modoAtual = novoModo;
  const btnCursos = document.getElementById('btn-modo-cursos');
  const btnDisciplinas = document.getElementById('btn-modo-disciplinas');
  const tabelaHead = document.querySelector('#tabela-relatorio').parentElement.parentElement.querySelector('thead tr');
  
  if (btnCursos && btnDisciplinas) {
    btnCursos.classList.toggle('btn--primario', modoAtual === 'cursos');
    btnCursos.classList.toggle('btn--outline', modoAtual !== 'cursos');
    btnDisciplinas.classList.toggle('btn--primario', modoAtual === 'disciplinas');
    btnDisciplinas.classList.toggle('btn--outline', modoAtual !== 'disciplinas');
  }

  if (tabelaHead) {
    if (modoAtual === 'cursos') {
      tabelaHead.innerHTML = `
        <th scope="col">Código</th>
        <th scope="col">Curso</th>
        <th scope="col">Vagas Totais</th>
        <th scope="col">Matriculados</th>
        <th scope="col">Disponíveis</th>
        <th scope="col">Taxa de Ocupação</th>
      `;
    } else {
      tabelaHead.innerHTML = `
        <th scope="col">Código</th>
        <th scope="col">Disciplina</th>
        <th scope="col">Curso</th>
        <th scope="col">Matriculados</th>
        <th scope="col">Vagas Disponíveis</th>
        <th scope="col">Ocupação</th>
      `;
    }
  }

  processarDados();
}

async function initReporteMatricula() {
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

    initSidebar();

    if (nav) {
      let links = [];
      if (profile.role === 'superusuario') {
        links = [
          { href: 'dashboard-superusuario.html', label: 'Painel Global', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>' },
          { href: 'gestao-cursos.html', label: 'Cursos e Vagas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'reporte-matricula.html', label: 'BI e Relatórios', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>', active: true },
          { href: 'perfil.html', label: 'Meu Perfil', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' }
        ];
      } else if (profile.role === 'funcionario') {
        links = [
          { href: 'dashboard-funcionario.html', label: 'Início', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'gestao-cursos.html', label: 'Gestão de Cursos', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>' },
          { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>' },
          { href: 'reporte-matricula.html', label: 'Relatórios BI', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>', active: true },
          { href: 'perfil.html', label: 'Meu Perfil', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' }
        ];
      } else {
        links = [
          { href: 'dashboard-admin.html', label: 'Painel', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'gestao-cursos.html', label: 'Cursos e Carreiras', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>' },
          { href: 'gestao-disciplinas.html', label: 'Disciplinas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>' },
          { href: 'reporte-matricula.html', label: 'Relatórios', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>', active: true },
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

    document.getElementById('busca-relatorio')?.addEventListener('input', (e) => {
      buscaTermo = e.target.value;
      aplicarBusca();
    });

    document.getElementById('periodo-relatorio')?.addEventListener('change', (e) => {
      periodoFiltro = e.target.value;
      processarDados();
    });

    document.getElementById('btn-modo-cursos')?.addEventListener('click', () => trocarModo('cursos'));
    document.getElementById('btn-modo-disciplinas')?.addEventListener('click', () => trocarModo('disciplinas'));

    document.getElementById('btn-imprimir')?.addEventListener('click', () => {
      window.print();
    });

    document.getElementById('btn-exportar-csv')?.addEventListener('click', exportarCSV);

    await carregarDadosRelatorio();
  } catch (err) {
    console.error('Erro ao inicializar relatórios:', err);
  }
}

initReporteMatricula().catch(err => console.error('Erro ao inicializar relatórios:', err));