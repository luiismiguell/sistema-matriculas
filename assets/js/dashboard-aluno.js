/* ── dashboard-aluno.js ── */
initSidebar();

const avisosContainer = document.getElementById('avisos-lista');
const avisosFallback = `\
  <div class="aviso" role="status">
    <div class="aviso__icone">?</div>
    <div>
      <p class="aviso__titulo">Aviso Administrativo</p>
      <p class="aviso__texto">Nenhum aviso no momento.</p>
    </div>
  </div>
`;

async function carregarDados() {
  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) {
      window.location.href = 'login.html';
      return;
    }

    const { data: profile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('nome, matricula, curso_id, url_foto')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      console.error('Erro ao carregar perfil:', profileError);
      document.getElementById('sidebar-nome').textContent = 'Erro';
      document.getElementById('sidebar-matricula').textContent = '';
      document.getElementById('banner-saudacao').textContent = 'Olá, Usuário!';
      return;
    }

    // Pequena alteração: verificar se há uma foto recente armazenada em localStorage
    // (feita ao upload no perfil.html) e usá-la caso a profile.url_foto esteja vazia
    const storedAvatarUrl = localStorage.getItem('dashboard_avatar_url');
    if (storedAvatarUrl && (!profile.url_foto || storedAvatarUrl !== profile.url_foto)) {
      profile.url_foto = storedAvatarUrl;
    }

    document.getElementById('sidebar-nome').textContent = profile.nome || 'Usuário';
    atualizarSidebarAvatar(profile);
    document.getElementById('sidebar-matricula').textContent = profile.matricula || '';

    const nome = (profile.nome && profile.nome.split(' ')[0]) || 'Usuário';
    document.getElementById('banner-saudacao').textContent = saudacao() + ', ' + nome + '!';

    // Carregar matrículas + alertas de situação
    await carregarMatriculasEAlertas(user.id, profile);

    let avisosData = null;
    try {
      avisosData = await supabaseClient
        .from('avisos')
        .select('titulo, descricao')
        .eq('ativo', true)
        .limit(3);
    } catch (err) {
      console.error('Erro ao carregar avisos:', err);
    }

    if (avisosData && !avisosData.error && avisosData.data && avisosData.data.length > 0) {
      avisosContainer.innerHTML = avisosData.data.map(a => '<div class="aviso" role="status"><div class="aviso__icone">!</div><div><p class="aviso__titulo">' + a.titulo + '</p><p class="aviso__texto">' + a.descricao + '</p></div></div>').join('');
    } else {
      avisosContainer.innerHTML = avisosFallback;
    }

  } catch (err) {
    console.error(err);
    document.getElementById('sidebar-nome').textContent = 'Erro';
  }
}

async function carregarMatriculasEAlertas(userId, profile) {
  // Matrículas confirmadas
  const { data: matriculas, error: matError } = await supabaseClient
    .from('matriculas')
    .select(`
      disciplina_id,
      periodo_letivo,
      status,
      disciplinas (nome, horario, dias_semana, curso_id, codigo, professor)
    `)
    .eq('aluno_id', userId)
    .eq('status', 'confirmada')
    .order('periodo_letivo');

  if (matError && matError.code !== 'PGRST116') throw matError;

  const cursosMatriculadas = (matriculas && matriculas.length) || 0;
  const valMat = document.getElementById('val-cursos-matriculadas');
  if (valMat) valMat.textContent = cursosMatriculadas;

  // Histórico para KPIs
  const { data: hist, error: histError } = await supabaseClient
    .from('historico_disciplinas')
    .select('total_aulas, aulas_concluidas')
    .eq('aluno_id', userId);

  if (histError && histError.code !== 'PGRST116') throw histError;

  let totalAulas = 0;
  let totalAulasConcluidas = 0;
  let concluidas = 0;
  let andamento = 0;

  if (hist && hist.length) {
    hist.forEach(h => {
      totalAulas += h.total_aulas || 0;
      totalAulasConcluidas += h.aulas_concluidas || 0;
      if ((h.total_aulas || 0) > 0 && h.aulas_concluidas >= h.total_aulas) {
        concluidas++;
      } else if ((h.aulas_concluidas || 0) > 0) {
        andamento++;
      }
    });
  }

  const valConcluidas = document.getElementById('val-cursos-aprovadas');
  const valAndamento = document.getElementById('val-cursos-andamento');
  if (valConcluidas) valConcluidas.textContent = concluidas;
  if (valAndamento) valAndamento.textContent = andamento;

  const total = concluidas + andamento;
  const pct = totalAulas > 0 ? Math.min(100, Math.round((totalAulasConcluidas / totalAulas) * 100)) : 0;
  const barra = document.getElementById('barra-cursos-aprovadas');
  if (barra) barra.style.width = pct + '%';

  // Resolve course name for banner (from profile or matriculas)
  let cursoId = profile.curso_id;
  if (!cursoId && matriculas && matriculas.length > 0 && matriculas[0].disciplinas?.curso_id) {
    cursoId = matriculas[0].disciplinas.curso_id;
  }
  if (cursoId) {
    const { data: curso, error: cursoError } = await supabaseClient
      .from('cursos')
      .select('nome')
      .eq('id', cursoId)
      .single();
    if (!cursoError && curso) {
      document.getElementById('banner-curso').textContent = curso.nome;
    }
  } else {
    document.getElementById('banner-curso').textContent = 'Selecione um curso';
  }

  // Populate UI sections
  if (matriculas && matriculas.length > 0) {
    const proxima = matriculas[0];
    const valProxima = document.getElementById('val-proxima-aula');
    if (valProxima && proxima.disciplinas) {
      valProxima.textContent = proxima.disciplinas.dias_semana + ' ' + proxima.disciplinas.horario + ' — ' + proxima.disciplinas.nome;
    }

    // Populate "Cursos do Período Atual" table
    const tbody = document.getElementById('cursos-periodo');
    if (tbody) {
      tbody.innerHTML = matriculas.map(m => {
        const d = m.disciplinas;
        if (!d) return '';
        const statusLabel = m.status === 'confirmada' ? 'Confirmada' : m.status;
        return `<tr>
          <td>${d.codigo || '—'}</td>
          <td>${d.nome || '—'}</td>
          <td>${d.professor || '—'}</td>
          <td>${d.dias_semana || '—'} ${d.horario || ''}</td>
          <td><span class="badge badge--verde">${statusLabel}</span></td>
        </tr>`;
      }).join('');
    }

    // Populate "Próximas Aulas" sidebar
    const proximasDiv = document.getElementById('proximas-aulas');
    if (proximasDiv) {
      proximasDiv.innerHTML = matriculas.slice(0, 5).map(m => {
        const d = m.disciplinas;
        if (!d) return '';
        return `<div class="proxima-aula">
          <strong>${d.nome || 'Disciplina'}</strong>
          <span class="proxima-aula__meta">${d.dias_semana || '—'} • ${d.horario || '—'}</span>
          <span class="proxima-aula__prof">${d.professor || ''}</span>
        </div>`;
      }).join('');
    }

    // Set current period from first matricula
    const periodoTexto = document.getElementById('periodo-texto');
    if (periodoTexto) {
      if (matriculas[0].periodo_letivo) {
        periodoTexto.textContent = matriculas[0].periodo_letivo;
      } else {
        const now = new Date();
        const year = now.getFullYear();
        const sem = now.getMonth() < 6 ? 1 : 2;
        periodoTexto.textContent = `${year}.${sem}`;
      }
    }
  } else {
    // No matriculas - show empty states
    const tbody = document.getElementById('cursos-periodo');
    if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="tabela__vazio">Nenhuma matrícula confirmada</td></tr>';
    const proximasDiv = document.getElementById('proximas-aulas');
    if (proximasDiv) proximasDiv.innerHTML = '<p class="tabela__vazio">Nenhuma aula agendada</p>';
    // Set period from current date
    const periodoTexto = document.getElementById('periodo-texto');
    if (periodoTexto) {
      const now = new Date();
      const year = now.getFullYear();
      const sem = now.getMonth() < 6 ? 1 : 2;
      periodoTexto.textContent = `${year}.${sem}`;
    }
  }

  // Carregar alertas de matrícula (pendentes, rematrícula, rejeitadas)
  await carregarAlertasMatricula(userId);
}

function getPeriodoAtual() {
  const now = new Date();
  const year = now.getFullYear();
  const sem = now.getMonth() < 6 ? 1 : 2;
  return `${year}.${sem}`;
}

function proximoPeriodo(periodo) {
  if (!periodo || !periodo.match(/^\d{4}\.[12]$/)) return null;
  const [ano, sem] = periodo.split('.').map(Number);
  if (sem === 1) return `${ano}.2`;
  return `${ano + 1}.1`;
}

async function carregarAlertasMatricula(userId) {
  try {
    // Tentar usar a view vw_situacao_matriculas_aluno
    let situacao = [];
    const { data, error } = await supabaseClient
      .from('vw_situacao_matriculas_aluno')
      .select('*');

    if (!error && data) {
      situacao = data;
    } else {
      // Fallback: buscar matrículas e calcular
      const { data: mats, error: matsError } = await supabaseClient
        .from('matriculas')
        .select(`
          id,
          periodo_letivo,
          status,
          criado_em,
          disciplina_id,
          disciplinas (nome, codigo, curso_id, cursos (nome, dias_antecedencia_rematricula))
        `)
        .eq('aluno_id', userId)
        .in('status', ['confirmada', 'pendente', 'rejeitada', 'cancelada'])
        .order('periodo_letivo', { ascending: false });

      if (matsError) throw matsError;

      situacao = (mats || []).map(m => {
        const disc = m.disciplinas;
        const curso = disc?.cursos;
        const periodo = m.periodo_letivo;
        const proximo = proximoPeriodo(periodo);
        const temRematricula = m.status === 'confirmada' && proximo && !(
          (mats || []).some(m2 => 
            m2.aluno_id === userId && 
            m2.periodo_letivo === proximo && 
            m2.disciplina_id === m.disciplina_id &&
            ['confirmada', 'pendente'].includes(m2.status)
          )
        );
        
        let mesesDesde = null;
        if (periodo && periodo.match(/^\d{4}\.[12]$/)) {
          const [ano, sem] = periodo.split('.').map(Number);
          const agora = new Date();
          const mesAtual = agora.getFullYear() * 12 + (agora.getMonth() + 1);
          const mesPeriodo = ano * 12 + (sem === 1 ? 6 : 12);
          mesesDesde = Math.max(0, mesAtual - mesPeriodo);
        }

        return {
          aluno_id: userId,
          periodo_letivo: periodo,
          matricula_id: m.id,
          status: m.status,
          solicitado_em: m.criado_em,
          disciplina_id: m.disciplina_id,
          disciplina_nome: disc?.nome,
          disciplina_codigo: disc?.codigo,
          curso_id: disc?.curso_id,
          curso_nome: curso?.nome,
          dias_antecedencia_rematricula: curso?.dias_antecedencia_rematricula || 15,
          rematricula_necessaria: temRematricula && mesesDesde !== null && mesesDesde >= 0,
          meses_desde_periodo: mesesDesde
        };
      });
    }

    const periodoAtual = getPeriodoAtual();
    const matriculasPeriodo = situacao.filter(m => m.periodo_letivo === periodoAtual);
    
    const pendentes = matriculasPeriodo.filter(m => m.status === 'pendente');
    const rejeitadas = matriculasPeriodo.filter(m => m.status === 'rejeitada');
    const rematriculas = matriculasPeriodo.filter(m => m.rematricula_necessaria && m.meses_desde_periodo !== null);

    // Renderizar alertas no sidebar
    renderizarAlertasDashboard(pendentes, rejeitadas, rematriculas);

    // Atualizar badge no card "Minhas Matrículas" se houver pendentes
    atualizarBadgeMatricula(pendentes.length + rejeitadas.length + rematriculas.length);

  } catch (err) {
    console.error('Erro ao carregar alertas de matrícula:', err);
  }
}

function renderizarAlertasDashboard(pendentes, rejeitadas, rematriculas) {
  const container = document.getElementById('avisos-lista');
  if (!container) return;

  const alertas = [];

  pendentes.forEach(m => {
    alertas.push({
      tipo: 'pendente',
      icone: '⏳',
      titulo: 'Matrícula pendente',
      texto: `${m.disciplina_nome} (${m.disciplina_codigo}) aguardando aprovação.`,
      cor: 'var(--laranja)'
    });
  });

  rejeitadas.forEach(m => {
    alertas.push({
      tipo: 'rejeitada',
      icone: '✗',
      titulo: 'Matrícula rejeitada',
      texto: `${m.disciplina_nome} (${m.disciplina_codigo}) foi rejeitada.`,
      cor: 'var(--vermelho)'
    });
  });

  rematriculas.forEach(m => {
    const diasRestantes = Math.max(0, (m.dias_antecedencia_rematricula || 15) - (m.meses_desde_periodo * 30));
    alertas.push({
      tipo: 'rematricula',
      icone: diasRestantes <= 7 ? '🚨' : '⏰',
      titulo: 'Rematrícula necessária',
      texto: `${m.disciplina_nome} (${m.disciplina_codigo}) — ${diasRestantes > 0 ? `${diasRestantes} dias` : 'Prazo expirado'}.`,
      cor: diasRestantes <= 7 ? 'var(--vermelho)' : 'var(--laranja)'
    });
  });

  // Avisos administrativos existentes
  const avisosAdmin = container.querySelectorAll('.aviso:not([data-matricula-alert])');
  const adminHtml = Array.from(avisosAdmin).map(a => a.outerHTML).join('');

  if (alertas.length > 0) {
    const alertasHtml = alertas.map(a => `
      <article class="aviso" data-matricula-alert style="border-left: 3px solid ${a.cor};">
        <div class="aviso__icone" style="background: ${a.cor}22; color: ${a.cor};" aria-hidden="true">${a.icone}</div>
        <div>
          <p class="aviso__titulo">${a.titulo}</p>
          <p class="aviso__texto">${a.texto}</p>
        </div>
      </article>
    `).join('');
    container.innerHTML = alertasHtml + adminHtml;
  } else if (adminHtml) {
    // Manter apenas avisos administrativos
    container.innerHTML = adminHtml;
  }
}

function atualizarBadgeMatricula(totalAlertas) {
  // Adicionar badge no link "Matrícula" do sidebar se houver alertas
  const linkMatricula = document.querySelector('.sidebar__link[href="matricula.html"]');
  if (!linkMatricula) return;

  // Remover badge existente
  const existingBadge = linkMatricula.querySelector('.sidebar__badge-alerta');
  if (existingBadge) existingBadge.remove();

  if (totalAlertas > 0) {
    const badge = document.createElement('span');
    badge.className = 'sidebar__badge-alerta';
    badge.style.cssText = `
      background: var(--vermelho);
      color: white;
      font-size: .6rem;
      font-weight: 700;
      padding: .1rem .35rem;
      border-radius: 10px;
      margin-left: auto;
      min-width: 18px;
      text-align: center;
    `;
    badge.textContent = totalAlertas > 9 ? '9+' : totalAlertas;
    linkMatricula.appendChild(badge);
  }
}

function escaparHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function saudacao() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

carregarDados();