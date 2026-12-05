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

// Controle de operações em andamento (único Set)
const matriculasEmProcessamento = new Set();

// Obtém o período atual no formato ANO.SEMESTRE
function getPeriodoAtual() {
  const now = new Date();
  const year = now.getFullYear();
  const sem = now.getMonth() < 6 ? 1 : 2;
  return `${year}.${sem}`;
}

async function carregarDados() {
  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) {
      window.location.href = 'login.html';
      return;
    }

    const { data: profile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('nome, matricula, curso_id, url_foto, cpf, data_nascimento, role')
      .eq('id', user.id)
      .single();

    if (profileError || !profile) {
      console.error('Erro ao carregar perfil:', profileError);
      document.getElementById('sidebar-nome').textContent = 'Erro';
      document.getElementById('sidebar-matricula').textContent = '';
      document.getElementById('banner-saudacao').textContent = 'Olá, Usuário!';
      return;
    }

    // Verificar se usuário tem permissão para acessar dashboard de aluno
    const ehAluno = profile.role === 'aluno';
    if (!ehAluno) {
      // Usuário não-aluno tentando acessar dashboard de aluno - redirecionar para seu dashboard
      if (profile.role === 'funcionario' || profile.role === 'superusuario') {
        alert('Acesso negado: este painel é exclusivo para alunos.');
        window.location.href = 'dashboard-funcionario.html';
      } else if (profile.role === 'admin') {
        alert('Acesso negado: este painel é exclusivo para alunos.');
        window.location.href = 'dashboard-admin.html';
      } else {
        alert('Acesso negado: este painel é exclusivo para alunos.');
        window.location.href = 'login.html';
      }
      return;
    }

    // Verificar se dados essenciais estão completos
    if (!profile.cpf || !profile.data_nascimento) {
      // Redirecionar para completar dados
      window.location.href = 'completar-dados.html';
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
    await carregarMatriculasEAlertas(user, profile);

    // Carregar disciplinas disponíveis para nova matrícula
    await carregarDisciplinasDisponiveis(user);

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

async function carregarMatriculasEAlertas(user, profile) {
  if (!user) {
    console.warn('Usuário não autenticado em carregarMatriculasEAlertas');
    return;
  }

  // Matrículas com todos os status
  const { data: matriculas, error: matError } = await supabaseClient
    .from('matriculas')
    .select(`
      id,
      disciplina_id,
      periodo_letivo,
      status,
      motivo_rejeicao,
      disciplinas (nome, horario, dias_semana, curso_id, codigo, professor)
    `)
    .eq('aluno_id', user.id)
    .in('status', ['pendente', 'confirmada', 'rejeitada', 'cancelada'])
    .order('periodo_letivo');

  if (matError && matError.code !== 'PGRST116') {
    console.error('Erro ao carregar matrículas:', matError);
  }

  const cursosMatriculadas = (matriculas && matriculas.length) || 0;
  const valMat = document.getElementById('val-matriculadas');
  if (valMat) valMat.textContent = cursosMatriculadas;

  // Histórico para KPIs
  const { data: hist, error: histError } = await supabaseClient
    .from('historico_disciplinas')
    .select('total_aulas, aulas_concluidas')
    .eq('aluno_id', user.id);

  if (histError && histError.code !== 'PGRST116') {
    console.error('Erro ao carregar histórico:', histError);
  }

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

  // Carregar disciplinas do curso do aluno
  await carregarDisciplinasDoCurso(user, cursoId);

  // Populate UI sections
  if (matriculas && matriculas.length > 0) {
    const proxima = matriculas[0];
    const valProxima = document.getElementById('val-proxima-aula');
    if (valProxima && proxima.disciplinas) {
      valProxima.textContent = proxima.disciplinas.dias_semana + ' ' + proxima.disciplinas.horario + ' — ' + proxima.disciplinas.nome;
    }

    // Populate "Minhas Matrículas" table
    const tbody = document.getElementById('cursos-periodo');
    if (tbody) {
      tbody.innerHTML = matriculas.map(m => {
        const d = m.disciplinas;
        if (!d) return '';
        const statusBadge = getStatusBadge(m.status);
        const motivo = m.motivo_rejeicao ? `<span class="motivo-rejeicao">${escaparHTML(m.motivo_rejeicao)}</span>` : '—';
        const acao = getAcaoMatricula(m);
        return `<tr>
          <td>${d.codigo || '—'}</td>
          <td>${d.nome || '—'}</td>
          <td>${d.professor || '—'}</td>
          <td>${d.dias_semana || '—'} ${d.horario || ''}</td>
          <td>${statusBadge}</td>
          <td>${motivo}</td>
          <td>${acao}</td>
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
        periodoTexto.textContent = getPeriodoAtual();
      }
    }
  } else {
    // No matriculas - show empty states
    const tbody = document.getElementById('cursos-periodo');
    if (tbody) tbody.innerHTML = '<tr><td colspan="7" class="tabela__vazio">Nenhuma matrícula encontrada</td></tr>';
    const proximasDiv = document.getElementById('proximas-aulas');
    if (proximasDiv) proximasDiv.innerHTML = '<p class="tabela__vazio">Nenhuma aula agendada</p>';
    // Set period from current date
    const periodoTexto = document.getElementById('periodo-texto');
    if (periodoTexto) {
      periodoTexto.textContent = getPeriodoAtual();
    }
  }

  // Carregar alertas de matrícula (pendentes, rematrícula, rejeitadas)
  await carregarAlertasMatricula(user);
}

// Carregar disciplinas do curso do aluno
async function carregarDisciplinasDoCurso(user, cursoId) {
  if (!user) return;

  try {
    const { data: disciplinas, error } = await supabaseClient
      .from('disciplinas')
      .select('id, codigo, nome, professor, horario, dias_semana, periodo, status')
      .eq('curso_id', cursoId)
      .eq('status', 'ativa')
      .order('periodo')
      .order('nome');

    if (error) throw error;

    const tbody = document.getElementById('disciplinas-curso');
    if (!tbody) return;

    if (!disciplinas || disciplinas.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="tabela__vazio">Nenhuma disciplina disponível para este curso</td></tr>';
      return;
    }

    tbody.innerHTML = disciplinas.map(d => `
      <tr>
        <td>${d.codigo || '—'}</td>
        <td>${d.nome || '—'}</td>
        <td>${d.professor || '—'}</td>
        <td>${d.dias_semana || '—'} ${d.horario || ''}</td>
        <td><span class="badge badge--azul">${d.periodo || '—'}º período</span></td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('Erro ao carregar disciplinas do curso:', err);
    const tbody = document.getElementById('disciplinas-curso');
    if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="tabela__vazio">Erro ao carregar disciplinas</td></tr>';
  }
}

function getStatusBadge(status) {
  switch (status) {
    case 'confirmada':
      return '<span class="badge badge--verde">✓ Confirmada</span>';
    case 'pendente':
      return '<span class="badge badge--laranja">⏳ Pendente</span>';
    case 'rejeitada':
      return '<span class="badge badge--vermelho">✗ Rejeitada</span>';
    case 'cancelada':
      return '<span class="badge badge--cinza">○ Cancelada</span>';
    default:
      return `<span class="badge badge--cinza">${status}</span>`;
  }
}

function getAcaoMatricula(m) {
  if (m.status === 'pendente' || m.status === 'confirmada') {
    const matriculaId = m.id.replace(/'/g, "\\'");
    return `<button class="btn btn--pequeno btn--outline" onclick="cancelarMatricula('${matriculaId}')">Cancelar</button>`;
  }
  return '—';
}


async function carregarAlertasMatricula(user) {
  if (!user) {
    console.warn('Usuário não autenticado em carregarAlertasMatricula');
    return;
  }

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
        .eq('aluno_id', user.id)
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
            m2.aluno_id === user.id &&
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
          aluno_id: user.id,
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
  // Adicionar badge no link "Minhas Disciplinas" do sidebar se houver alertas de matrícula
  const linkDisciplinas = document.querySelector('.sidebar__link[href="disciplinas.html"]');
  if (!linkDisciplinas) return;

  // Remover badge existente
  const existingBadge = linkDisciplinas.querySelector('.sidebar__badge-alerta');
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
    linkDisciplinas.appendChild(badge);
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

// Calcular idade
function calcularIdade(dataStr) {
  if (!dataStr) return null;
  const [ano, mes, dia] = String(dataStr).split('-').map(Number);
  if (!ano || !mes || !dia) return null;
  const hoje = new Date();
  let idade = hoje.getFullYear() - ano;
  if (hoje.getMonth() + 1 < mes || (hoje.getMonth() + 1 === mes && hoje.getDate() < dia)) idade--;
  return idade;
}

// Solicitar matrícula
window.solicitarMatricula = async function(disciplinaId) {
  if (matriculasEmProcessamento.has(disciplinaId)) {
    return;
  }
  matriculasEmProcessamento.add(disciplinaId);

  // Desabilitar botão
  const botoes = document.querySelectorAll(`button[onclick*="solicitarMatricula('${disciplinaId}')"]`);
  botoes.forEach(btn => {
    btn.disabled = true;
    btn.dataset.originalText = btn.textContent;
    btn.textContent = 'Processando...';
  });

  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) {
      window.location.href = 'login.html';
      return;
    }

    const { data, error } = await supabaseClient.rpc('confirmar_matricula_completa', {
      p_aluno_id: user.id,
      p_disciplina_id: disciplinaId,
      p_periodo_letivo: getPeriodoAtual()
    });

    if (error) throw error;

    if (data?.fila_espera) {
      alert('Você entrou na fila de espera. Aguarde a liberação de vagas.');
    } else if (data?.sucesso) {
      alert('Solicitação enviada! Aguarde a aprovação da coordenação.');
    } else {
      throw new Error(data?.erro || 'Erro ao solicitar matrícula');
    }

    await carregarTudo();
  } catch (err) {
    alert('Erro ao solicitar matrícula: ' + err.message);
  } finally {
    matriculasEmProcessamento.delete(disciplinaId);
    const { data: { user } } = await supabaseClient.auth.getUser();
    await carregarDisciplinasDisponiveis(user);
  }
};

// Cancelar matrícula
window.cancelarMatricula = async function(matriculaId) {
  if (!confirm('Tem certeza que deseja cancelar esta matrícula?')) return;

  const motivo = prompt('Motivo do cancelamento:', 'Cancelamento solicitado pelo aluno');
  if (motivo === null) return;

  try {
    const { data, error } = await supabaseClient.rpc('cancelar_matricula_aluno', {
      p_matricula_id: matriculaId,
      p_motivo: motivo || 'Cancelamento solicitado pelo aluno'
    });

    if (error) throw error;
    if (!data?.sucesso) throw new Error(data?.erro || 'Erro ao cancelar matrícula');

    alert(data.mensagem || 'Matrícula cancelada com sucesso!');
    await carregarTudo();
  } catch (err) {
    alert('Erro ao cancelar matrícula: ' + err.message);
  }
};

// Carregar disciplinas disponíveis para o curso do aluno
async function carregarDisciplinasDisponiveis(user) {
  const tbody = document.getElementById('disciplinas-disponiveis');
  if (!tbody) return;

  if (!user) {
    tbody.innerHTML = '<tr><td colspan="7" class="tabela__vazio">Erro: Usuário não autenticado</td></tr>';
    return;
  }

  const { data: profile, error: profileError } = await supabaseClient
    .from('profiles')
    .select('curso_id, data_nascimento, cpf')
    .eq('id', user.id)
    .single();

  if (profileError || !profile) {
    console.error('Erro ao carregar perfil:', profileError);
    tbody.innerHTML = '<tr><td colspan="7" class="tabela__vazio">Erro ao carregar dados do usuário. Tente recarregar a página.</td></tr>';
    return;
  }

  if (!profile.curso_id) {
    tbody.innerHTML = '<tr><td colspan="7" class="tabela__vazio">Nenhum curso vinculado ao seu perfil</td></tr>';
    return;
  }

  if (!profile.cpf || !profile.data_nascimento) {
    tbody.innerHTML = '<tr><td colspan="7" class="tabela__vazio">Complete seus dados em <a href="completar-dados.html">Completar Dados</a></td></tr>';
    return;
  }

  // Buscar matrículas do aluno para verificar pendentes/confirmadas e solicitações pendentes
  const { data: matriculas, error: matError } = await supabaseClient
    .from('matriculas')
    .select('disciplina_id, status')
    .eq('aluno_id', user.id)
    .in('status', ['pendente', 'confirmada', 'cancelada', 'rejeitada']);

  if (matError && matError.code !== 'PGRST116') {
    console.error('Erro ao carregar matrículas:', matError);
  }

  // Conjunto de disciplinas com matrícula pendente ou confirmada
  const disciplinasComMatricula = new Set((matriculas || [])
    .filter(m => m.status === 'pendente' || m.status === 'confirmada')
    .map(m => m.disciplina_id));

  // Buscar fila de espera do aluno
  const { data: filaEspera, error: filaError } = await supabaseClient
    .from('fila_espera_nova')
    .select('disciplina_id')
    .eq('aluno_id', user.id)
    .eq('status_fila', 'aguardando');

  if (filaError && filaError.code !== 'PGRST116') {
    console.error('Erro ao carregar fila de espera:', filaError);
  }

  // Conjunto de disciplinas em que o aluno está na fila
  const disciplinasEmFila = new Set((filaEspera || []).map(f => f.disciplina_id));

  const { data: disciplinas, error } = await supabaseClient
    .from('disciplinas')
    .select('id, codigo, nome, professor, horario, dias_semana, periodo, vagas_disponiveis, vagas_totais, status, exige_laudo_medico, idade_minima, idade_maxima')
    .eq('curso_id', profile.curso_id)
    .eq('status', 'ativa')
    .order('periodo')
    .order('nome');

  if (error) {
    console.error('Erro ao carregar disciplinas disponíveis:', error);
    tbody.innerHTML = '<tr><td colspan="7" class="tabela__vazio">Erro ao carregar disciplinas. Tente recarregar a página.</td></tr>';
    return;
  }

  if (!disciplinas || disciplinas.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="tabela__vazio">Nenhuma disciplina disponível para este curso</td></tr>';
    return;
  }

  const idade = calcularIdade(profile?.data_nascimento);

  tbody.innerHTML = disciplinas.map(d => {
    const jaMatriculado = disciplinasComMatricula.has(d.id);
    const naFila = disciplinasEmFila.has(d.id);
    const semVagas = d.vagas_disponiveis <= 0;
    const idadeIncompativel = idade != null && (
      (d.idade_minima != null && idade < d.idade_minima) ||
      (d.idade_maxima != null && idade > d.idade_maxima)
    );

    let acaoHtml = '';

    if (jaMatriculado) {
      acaoHtml = '<span class="badge badge--verde">✓ Já matriculado ou solicitação pendente</span>';
    } else if (naFila) {
      acaoHtml = '<button class="btn btn--outline" disabled>✓ Na fila de espera</button>';
    } else if (semVagas) {
      acaoHtml = '<button class="btn btn--outline" disabled>Sem vagas</button>';
    } else if (idadeIncompativel) {
      acaoHtml = '<span class="badge badge--azul" style="font-size: .75rem; padding: .3rem .6rem;">Idade incompatível</span>';
    } else {
      acaoHtml = `<button class="btn btn--primario" onclick="solicitarMatricula('${d.id}')">Solicitar Matrícula</button>`;
    }

    return `
      <tr>
        <td>${d.codigo || '—'}</td>
        <td>${d.nome || '—'}</td>
        <td>${d.professor || '—'}</td>
        <td>${d.periodo || '—'}º período</td>
        <td>${d.dias_semana || '—'} ${d.horario || ''}</td>
        <td>${d.vagas_disponiveis > 0 ? `${d.vagas_disponiveis}/${d.vagas_totais}` : '<span class="badge badge--vermelho">Esgotado</span>'}</td>
        <td>${acaoHtml}</td>
      </tr>
    `;
  }).join('');
}

// Atualização completa do dashboard após operações
async function carregarTudo() {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return;

  const { data: profile, error: profileError } = await supabaseClient
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (profileError || !profile) {
    console.error('Erro ao carregar perfil:', profileError);
    return;
  }

  await Promise.all([
    carregarMatriculasEAlertas(user, profile),
    carregarDisciplinasDisponiveis(user),
    carregarDisciplinasDoCurso(user, profile.curso_id)
  ]);
}

carregarDados();