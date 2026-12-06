/* ── horario.js ── Simple table-based weekly grid with dynamic range */

const aulas = [];
let userMinHour = 8;
let userMaxHour = 18;
let userDiasVisiveis = ['seg', 'ter', 'qua', 'qui', 'sex'];

// Initialize sidebar menu button immediately
initSidebar();

function popularSidebar(profile) {
  // Validar papel - role deve estar presente e ser um valor válido
  const papelValido = ['aluno', 'funcionario', 'admin', 'superusuario'];
  const papelPerfil = profile.role;

  if (!papelPerfil || !papelValido.includes(papelPerfil)) {
    // Role ausente ou inválido - usar aluno como fallback para exibição, mas logar warning
    console.warn(`Perfil sem role válido em popularSidebar, role: ${papelPerfil}`);
  }

  const tipo = papelPerfil === 'admin' ? 'admin' : papelPerfil === 'superusuario' ? 'superusuario' : papelPerfil === 'funcionario' ? 'funcionario' : 'aluno';

  const sidebarNome = document.getElementById('sidebar-nome');
  if (sidebarNome) sidebarNome.textContent = profile.nome?.split(' ')[0] || 'Usuário';

  const sidebarMatricula = document.getElementById('sidebar-matricula');
  if (sidebarMatricula) sidebarMatricula.textContent = profile.matricula || '';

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

  atualizarSidebarAvatar(profile);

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
    { href: 'perfil.html', label: 'Meu Perfil', icon: SVG.perfil }
  ];

  const linksFuncionario = [
    { href: 'dashboard-funcionario.html', label: 'Início', icon: SVG.inicio },
    { href: 'gestao-cursos.html', label: 'Gestão de Cursos', icon: SVG.gestao },
    { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: SVG.disciplinas },
    { href: 'reporte-matricula.html', label: 'Relatórios BI', icon: SVG.relatorio },
    { href: 'superusuario-observacoes.html', label: 'Observações', icon: SVG.obs },
    { href: 'perfil.html', label: 'Meu Perfil', icon: SVG.perfil }
  ];

  const linksAdmin = [
    { href: 'dashboard-admin.html', label: 'Painel', icon: SVG.inicio },
    { href: 'gestao-cursos.html', label: 'Cursos e Carreiras', icon: SVG.gestao },
    { href: 'gestao-disciplinas.html', label: 'Disciplinas', icon: SVG.disciplinas },
    { href: 'reporte-matricula.html', label: 'Relatórios', icon: SVG.relatorio },
    { href: 'superusuario-observacoes.html', label: 'Observações', icon: SVG.obs },
    { href: 'perfil.html', label: 'Meu Perfil', icon: SVG.perfil }
  ];

  const linksSuper = [
    { href: 'dashboard-superusuario.html', label: 'Painel Global', icon: SVG.inicio },
    { href: 'gestao-cursos.html', label: 'Cursos e Vagas', icon: SVG.gestao },
    { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: SVG.disciplinas },
    { href: 'reporte-matricula.html', label: 'BI e Relatórios', icon: SVG.relatorio },
    { href: 'superusuario-observacoes.html', label: 'Observações', icon: SVG.obs },
    { href: 'perfil.html', label: 'Meu Perfil', icon: SVG.perfil }
  ];

  const links = tipo === 'funcionario' ? linksFuncionario : tipo === 'admin' ? linksAdmin : tipo === 'superusuario' ? linksSuper : linksAluno;
  const currentPage = window.location.pathname.split('/').pop() || 'horario.html';

  nav.innerHTML = links.map(link => `
    <a href="${link.href}" class="sidebar__link ${link.href === currentPage ? 'sidebar__link--ativo' : ''}" ${link.href === currentPage ? 'aria-current="page"' : ''}>
      ${link.icon}${link.label}
    </a>
  `).join('');
}

const DIAS_MAP = {
  'seg': 'Segunda',
  'ter': 'Terça',
  'qua': 'Quarta',
  'qui': 'Quinta',
  'sex': 'Sexta',
  'sab': 'Sábado'
};

const DIAS_ORDER = ['seg', 'ter', 'qua', 'qui', 'sex'];

function parseDiasSemana(diasStr) {
  if (!diasStr) return [];
  const normalized = diasStr.toLowerCase()
    .replace(/ç/g, 'c')
    .replace(/ã/g, 'a')
    .replace(/õ/g, 'o')
    .replace(/á/g, 'a')
    .replace(/é/g, 'e')
    .replace(/í/g, 'i')
    .replace(/ó/g, 'o')
    .replace(/ú/g, 'u');

  const result = [];
  const dayPatterns = {
    'seg': ['segunda', 'segundas', 'seg'],
    'ter': ['terca', 'tercas', 'ter'],
    'qua': ['quarta', 'quartas', 'qua'],
    'qui': ['quinta', 'quintas', 'qui'],
    'sex': ['sexta', 'sextas', 'sex'],
    'sab': ['sabado', 'sabados', 'sab']
  };

  DIAS_ORDER.forEach(dia => {
    const patterns = dayPatterns[dia] || [];
    if (patterns.some(p => normalized.includes(p))) {
      result.push(dia);
    }
  });
  return result;
}

function timeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!match) return 0;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
}

function minutesToLabel(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

async function carregarAulas() {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) {
    window.location.href = 'login.html';
    return;
  }

  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('curso_id')
    .eq('id', user.id)
    .single();

  const periodoAtual = new Date().getFullYear() + '.' + (new Date().getMonth() < 6 ? 1 : 2);
  const { data, error } = await supabaseClient
    .from('matriculas')
    .select(`
      disciplina_id,
      status,
      periodo_letivo,
      disciplinas (nome, codigo, sala, dias_semana, horario, cor_tema, professor, horario_inicio, horario_fim, curso_id)
    `)
    .eq('aluno_id', user.id)
    .eq('periodo_letivo', periodoAtual)
    .eq('status', 'confirmada');

  if (error) {
    console.error('Erro ao carregar matrículas:', error);
    return;
  }

  aulas.length = 0;
  let periodoLetivo = null;
  let cursoId = null;
  (data || []).forEach(d => {
    const disc = d.disciplinas;
    const dias = parseDiasSemana(disc.dias_semana);

    aulas.push({
      nome: disc.nome,
      codigo: disc.codigo,
      sala: disc.sala,
      professor: disc.professor,
      dias,
      horario_raw: disc.horario,
      horario_inicio: disc.horario_inicio,
      horario_fim: disc.horario_fim,
      cor: disc.cor_tema
    });
    if (!periodoLetivo && d.periodo_letivo) {
      periodoLetivo = d.periodo_letivo;
    }
    if (!cursoId && disc.curso_id) {
      cursoId = disc.curso_id;
    }
  });
  aulas.periodoLetivo = periodoLetivo;
  aulas.cursoId = cursoId;

  autoAjustarFaixa();
}

function autoAjustarFaixa() {
  let minH = 23, maxH = 7;
  aulas.forEach(a => {
    if (a.horario_inicio && a.horario_fim) {
      const ini = timeToMinutes(a.horario_inicio);
      const fim = timeToMinutes(a.horario_fim);
      minH = Math.min(minH, Math.floor(ini / 60));
      maxH = Math.max(maxH, Math.ceil(fim / 60));
    }
  });
  userMinHour = Math.max(6, minH - 1);
  userMaxHour = Math.min(22, maxH + 1);
}

function getHoras() {
  const horas = [];
  for (let h = userMinHour; h < userMaxHour; h++) {
    horas.push(h);
  }
  return horas;
}

function getDiasVisiveis() {
  return DIAS_ORDER.filter(d => userDiasVisiveis.includes(d));
}

function criarSeletorFaixa() {
  const container = document.getElementById('grade-controles');
  if (!container) return;

  const horasOpcoes = Array.from({length: 16}, (_, i) => i + 6).map(h => 
    `<option value="${h}" ${h === userMinHour ? 'selected' : ''}>${h.toString().padStart(2, '0')}:00</option>`
  ).join('');
  const horasOpcoesFim = Array.from({length: 16}, (_, i) => i + 7).map(h => 
    `<option value="${h}" ${h === userMaxHour ? 'selected' : ''}>${h.toString().padStart(2, '0')}:00</option>`
  ).join('');

  container.innerHTML = `
    <div class="grade-filtros">
      <div class="filtro-grupo">
        <label for="hora-inicio">Início</label>
        <select id="hora-inicio">${horasOpcoes}</select>
      </div>
      <div class="filtro-grupo">
        <label for="hora-fim">Fim</label>
        <select id="hora-fim">${horasOpcoesFim}</select>
      </div>
      <div class="filtro-grupo dias-filtro">
        <label>Dias</label>
        <div class="dias-checkboxes">
          ${DIAS_ORDER.map(d => `
            <label class="dia-check">
              <input type="checkbox" value="${d}" ${userDiasVisiveis.includes(d) ? 'checked' : ''}>
              <span>${DIAS_MAP[d][0]}</span>
            </label>
          `).join('')}
        </div>
      </div>
      <button type="button" id="btn-aplicar-faixa" class="btn btn--primario">Aplicar</button>
    </div>
  `;

  document.getElementById('btn-aplicar-faixa').addEventListener('click', () => {
    const ini = parseInt(document.getElementById('hora-inicio').value, 10);
    const fim = parseInt(document.getElementById('hora-fim').value, 10);
    if (ini >= fim) {
      alert('Hora de início deve ser menor que hora de fim');
      return;
    }
    userMinHour = ini;
    userMaxHour = fim;
    userDiasVisiveis = Array.from(document.querySelectorAll('.dias-checkboxes input:checked')).map(cb => cb.value);
    if (userDiasVisiveis.length === 0) {
      alert('Selecione pelo menos um dia');
      return;
    }
    renderizarGrade();
  });
}

function renderizarGrade() {
  const grid = document.getElementById('grade-horario');
  const horas = getHoras();
  const diasVisiveis = getDiasVisiveis();

  if (!diasVisiveis.length) {
    grid.innerHTML = '<p class="tabela__vazio" style="padding:2rem;text-align:center">Selecione pelo menos um dia nos filtros</p>';
    return;
  }

  if (!horas.length) {
    grid.innerHTML = '<p class="tabela__vazio" style="padding:2rem;text-align:center">Faixa de horário inválida</p>';
    return;
  }

  // Build header
  const headerHTML = `
    <thead>
      <tr>
        <th class="grade__hora" scope="col">Horário</th>
        ${diasVisiveis.map(d => `<th scope="col">${DIAS_MAP[d]}</th>`).join('')}
      </tr>
    </thead>
  `;

  // Build body rows - one row per hour
  const rowsHTML = horas.map(h => {
    const hourLabel = `${h.toString().padStart(2, '0')}:00`;
    const cells = diasVisiveis.map((dia, colIdx) => 
      `<td data-dia="${dia}" data-hora="${h}" style="height: 60px; position: relative;"></td>`
    ).join('');
    return `<tr><td class="grade__hora-celula">${hourLabel}</td>${cells}</tr>`;
  }).join('');

  grid.innerHTML = headerHTML + `<tbody>${rowsHTML}</tbody>`;

  // Now place class blocks using rowspan
  const tbody = grid.querySelector('tbody');
  const rows = tbody.querySelectorAll('tr');

  // Track which cells are covered by blocks to hide them
  const covered = new Set();

  aulas.forEach(aula => {
    if (!aula.horario_inicio || !aula.horario_fim) return;
    const inicio = timeToMinutes(aula.horario_inicio);
    const fim = timeToMinutes(aula.horario_fim);

    // Only render if class falls within visible range
    if (fim <= userMinHour * 60 || inicio >= userMaxHour * 60) return;

    const startHour = Math.floor(inicio / 60);
    const endHour = Math.ceil(fim / 60);
    const rowSpan = endHour - startHour;

    if (rowSpan <= 0) return;

    // Calculate which row index in our visible grid
    const startRowIdx = startHour - userMinHour;
    const endRowIdx = endHour - userMinHour;

    if (startRowIdx < 0 || startRowIdx >= rows.length) return;

    aula.dias.forEach(dia => {
      if (!diasVisiveis.includes(dia)) return;
      const colIdx = diasVisiveis.indexOf(dia);
      if (colIdx === -1) return;

      const targetRow = rows[startRowIdx];
      if (!targetRow) return;

      const cell = targetRow.cells[colIdx + 1]; // +1 for time column
      if (!cell) return;

      // Mark covered cells
      for (let r = startRowIdx; r < endRowIdx && r < rows.length; r++) {
        const c = rows[r].cells[colIdx + 1];
        if (c) covered.add(c);
      }

      // Set rowspan on starting cell
      cell.rowSpan = Math.min(rowSpan, rows.length - startRowIdx);
      cell.innerHTML = `
        <div class="aula-bloco aula--${aula.cor}">
          <span class="aula-bloco__nome">${escaparHTML(aula.nome)}</span>
          <span class="aula-bloco__sala">${escaparHTML(aula.sala)}</span>
          <span class="aula-bloco__time">${minutesToLabel(inicio)} - ${minutesToLabel(fim)}</span>
        </div>
      `;
      cell.style.verticalAlign = 'top';
      cell.style.padding = '2px';
    });
  });

  // Hide covered cells (except the first one which has rowspan)
  covered.forEach(cell => {
    if (cell.rowSpan !== 1 && cell.rowSpan !== undefined) return; // keep the anchor
    if (cell.innerHTML.trim() === '') {
      cell.style.display = 'none';
    }
  });
}

function formatarDia(d) {
  return DIAS_MAP[d] || d;
}

function renderizarLista() {
  const lista = document.getElementById('disc-lista');
  if (!aulas.length) {
    lista.innerHTML = '<p class="tabela__vazio">Nenhuma disciplina matriculada neste período.</p>';
    return;
  }

  const unicas = aulas.filter((a, i, arr) => arr.findIndex(x => x.codigo === a.codigo) === i);

  lista.innerHTML = unicas.map(a => {
    const horario = a.horario_inicio && a.horario_fim
      ? `${minutesToLabel(timeToMinutes(a.horario_inicio))} - ${minutesToLabel(timeToMinutes(a.horario_fim))}`
      : a.horario_raw;
    return `
    <div class="disc-card">
      <div class="disc-card__cor" style="background:var(--cor-aula-${a.cor}-bg); color:var(--cor-aula-${a.cor}-txt)"></div>
      <div>
        <p class="disc-card__nome">${escaparHTML(a.nome)}</p>
        <p class="disc-card__info">${escaparHTML(a.codigo)} · ${a.professor} · ${a.dias.map(formatarDia).join(', ')} ${escaparHTML(horario)} · ${escaparHTML(a.sala)}</p>
      </div>
    </div>
  `;
  }).join('');
}

async function atualizarBanner() {
  const periodoEl = document.querySelector('.banner__saudacao');
  const tituloEl = document.querySelector('.banner__titulo');

  if (periodoEl) {
    if (aulas.periodoLetivo) {
      periodoEl.textContent = aulas.periodoLetivo;
    } else {
      const now = new Date();
      const year = now.getFullYear();
      const sem = now.getMonth() < 6 ? 1 : 2;
      periodoEl.textContent = `${year} / ${sem}º Semestre`;
    }
  }

  if (tituloEl && aulas.cursoId) {
    const { data: curso } = await supabaseClient
      .from('cursos')
      .select('nome')
      .eq('id', aulas.cursoId)
      .single();
    if (curso) {
      tituloEl.textContent = curso.nome;
    }
  }
}

async function init() {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (user) {
    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('nome, matricula, role, url_foto')
      .eq('id', user.id)
      .single();
    if (profile) popularSidebar(profile);
  }

  await carregarAulas();
  criarSeletorFaixa();
  renderizarGrade();
  renderizarLista();
  await atualizarBanner();
}

init();