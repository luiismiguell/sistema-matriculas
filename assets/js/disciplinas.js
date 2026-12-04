// disciplinas.js - Página "Minhas Disciplinas" (substitui plano-estudos)
let historico = [];
let cursoAtual = null;
let periodoAtualIndex = -1;

document.addEventListener('DOMContentLoaded', async () => {
  await carregarDadosAluno();
});

async function carregarDadosAluno() {
  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) {
      window.location.href = '../index.html';
      return;
    }

    // Buscar perfil do aluno
    const { data: perfil } = await supabaseClient
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (!perfil) {
      throw new Error('Perfil não encontrado');
    }

    document.getElementById('sidebar-nome').textContent = perfil.nome;
    document.querySelector('.sidebar__sub').textContent = perfil.matricula || '—';
    atualizarSidebarAvatar(perfil);

    // Buscar curso do aluno
    let cursoId = perfil.curso_id;
    if (!cursoId) {
      // Tentar buscar da primeira matrícula confirmada (join com disciplinas para obter curso_id)
      const { data: matricula } = await supabaseClient
        .from('matriculas')
        .select('disciplina_id, disciplinas(curso_id)')
        .eq('aluno_id', user.id)
        .eq('status', 'confirmada')
        .limit(1)
        .single();
      if (matricula?.disciplinas?.curso_id) cursoId = matricula.disciplinas.curso_id;
    }

    if (cursoId) {
      const { data: curso } = await supabaseClient
        .from('cursos')
        .select('*')
        .eq('id', cursoId)
        .single();
      cursoAtual = curso;
    }

    // Carregar histórico COM observações
    await carregarHistoricoComObservacoes(user.id);

  } catch (err) {
    console.error('Erro ao carregar dados:', err);
    mostrarEstadoVazio('Erro ao carregar suas disciplinas');
  }
}

async function carregarHistoricoComObservacoes(alunoId) {
  try {
    const { data, error } = await supabaseClient
      .from('historico_disciplinas')
      .select(`
        *,
        disciplinas (
          id,
          nome,
          codigo,
          curso_id,
          periodo
        ),
        observacoes_aula (
          id,
          data_aula,
          numero_aula,
          observacao,
          professor_id,
          criado_em,
          profiles:professor_id (nome)
        )
      `)
      .eq('aluno_id', alunoId)
      .order('periodo_letivo', { ascending: false });

    if (error) throw error;

    historico = data || [];
    processarHistorico();
    renderizarTudo();

  } catch (err) {
    console.error('Erro ao carregar histórico:', err);
    mostrarEstadoVazio('Erro ao carregar histórico');
  }
}

function processarHistorico() {
  // Agrupar por período
  const periodosMap = new Map();

  historico.forEach(h => {
    const periodo = h.periodo_letivo || 'Sem período';
    if (!periodosMap.has(periodo)) {
      periodosMap.set(periodo, {
        periodo,
        disciplinas: [],
        totalAulas: 0,
        aulasConcluidas: 0,
        concluidas: 0,
        andamento: 0,
        naoIniciadas: 0,
        trancadas: 0
      });
    }
    const p = periodosMap.get(periodo);
    p.disciplinas.push(h);
    p.totalAulas += h.total_aulas || 0;
    p.aulasConcluidas += h.aulas_concluidas || 0;

    // Status baseado no campo 'situacao' do banco (respeita constraint CHECK)
    const situacao = h.situacao || 'nao-iniciado';
    if (situacao === 'concluido') {
      p.concluidas++;
      h.statusCalculado = 'concluido';
      h.statusLabel = 'Concluído';
      h.statusClass = 'badge--verde';
    } else if (situacao === 'em andamento') {
      p.andamento++;
      h.statusCalculado = 'andamento';
      h.statusLabel = 'Em andamento';
      h.statusClass = 'badge--laranja';
    } else if (situacao === 'trancado') {
      p.trancadas++;
      h.statusCalculado = 'trancado';
      h.statusLabel = 'Trancado';
      h.statusClass = 'badge--cinza';
    } else {
      p.naoIniciadas++;
      h.statusCalculado = 'nao-iniciado';
      h.statusLabel = 'Não iniciado';
      h.statusClass = 'badge--azul';
    }
  });

  // Converter para array e ordenar
  historico = Array.from(periodosMap.values()).sort((a, b) => b.periodo.localeCompare(a.periodo));

  // Detectar período atual (mais recente com disciplinas em andamento)
  periodoAtualIndex = historico.findIndex(p => p.andamento > 0);
  if (periodoAtualIndex === -1 && historico.length > 0) {
    periodoAtualIndex = 0; // Primeiro (mais recente)
  }
}

function renderizarTudo() {
  if (!historico.length) {
    mostrarEstadoVazio('Você ainda não possui disciplinas cursadas');
    return;
  }

  // Atualizar banner
  if (cursoAtual) {
    document.getElementById('banner-curso').textContent = cursoAtual.nome;
  }

  // Mostrar seções
  document.getElementById('resumo-curso').style.display = 'block';
  document.getElementById('kpis-container').style.display = 'grid';

  renderizarResumoCurso();
  renderizarKPIs();
  renderizarPeriodos();
}

function renderizarResumoCurso() {
  const totalPeriodos = historico.length;
  const totalDisciplinas = historico.reduce((sum, p) => sum + p.disciplinas.length, 0);
  const totalConcluidas = historico.reduce((sum, p) => sum + p.concluidas, 0);
  const totalAulas = historico.reduce((sum, p) => sum + p.totalAulas, 0);
  const totalAulasConcluidas = historico.reduce((sum, p) => sum + p.aulasConcluidas, 0);
  const pctGeral = totalAulas > 0 ? Math.round((totalAulasConcluidas / totalAulas) * 100) : 0;

  document.getElementById('resumo-curso-nome').textContent = cursoAtual?.nome || 'Curso não definido';
  document.getElementById('resumo-curso-meta').textContent = `${totalPeriodos} período(s) • ${totalDisciplinas} disciplina(s) • ${totalConcluidas} concluída(s)`;
  document.getElementById('resumo-curso-barra').style.width = `${pctGeral}%`;
  document.getElementById('resumo-curso-pct').textContent = `${pctGeral}%`;
}

function renderizarKPIs() {
  const totalConcluidas = historico.reduce((sum, p) => sum + p.concluidas, 0);
  const totalAndamento = historico.reduce((sum, p) => sum + p.andamento, 0);
  const totalNaoIniciadas = historico.reduce((sum, p) => sum + p.naoIniciadas, 0);
  const totalTrancadas = historico.reduce((sum, p) => sum + (p.trancadas || 0), 0);
  const totalDisciplinas = totalConcluidas + totalAndamento + totalNaoIniciadas + totalTrancadas;
  const pctConcluidas = totalDisciplinas > 0 ? Math.round((totalConcluidas / totalDisciplinas) * 100) : 0;

  document.getElementById('kpi-concluidas').textContent = totalConcluidas;
  document.getElementById('kpi-concluidas-barra').style.width = `${pctConcluidas}%`;
  document.getElementById('kpi-andamento').textContent = totalAndamento;
  document.getElementById('kpi-nao-iniciadas').textContent = totalNaoIniciadas;
  document.getElementById('kpi-total').textContent = totalDisciplinas;
}

function renderizarPeriodos() {
  const container = document.getElementById('periodos-lista');
  container.innerHTML = historico.map((p, i) => renderizarPeriodoCard(p, i)).join('');

  // Abrir período atual por padrão
  if (periodoAtualIndex >= 0) {
    setTimeout(() => {
      const card = container.children[periodoAtualIndex];
      if (card) {
        card.classList.add('aberto');
        // Scroll suave
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 100);
  }
}

function renderizarPeriodoCard(p, index) {
  const totalDisc = p.disciplinas.length;
  const pctPeriodo = p.totalAulas > 0 ? Math.round((p.aulasConcluidas / p.totalAulas) * 100) : 0;
  const isAtual = index === periodoAtualIndex;

  let statusPeriodo = 'Não iniciado';
  let statusClass = 'badge--azul';
  if (p.concluidas === totalDisc && totalDisc > 0) {
    statusPeriodo = 'Concluído';
    statusClass = 'badge--verde';
  } else if (p.andamento > 0) {
    statusPeriodo = 'Em andamento';
    statusClass = 'badge--laranja';
  } else if (p.trancadas > 0 && p.naoIniciadas === 0 && p.concluidas === 0) {
    statusPeriodo = 'Trancado';
    statusClass = 'badge--cinza';
  }

  return `
    <article class="periodo-card ${isAtual ? 'periodo-atual' : ''}" data-index="${index}">
      <header class="periodo-card__header" onclick="togglePeriodo(${index})" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' ') {event.preventDefault(); togglePeriodo(${index})}">
        <div class="periodo-card__titulo-wrap">
          <h4 class="periodo-card__titulo">${p.periodo}</h4>
          ${isAtual ? '<span class="badge badge--pequeno badge--azul" style="background:var(--azul-claro); color:var(--azul-escuro);">📍 Atual</span>' : ''}
        </div>
        <div class="periodo-card__meta">
          <div class="periodo-card__progresso">
            <div class="periodo-card__barra-wrapper">
              <div class="periodo-card__barra" style="width: ${pctPeriodo}%"></div>
            </div>
            <span class="periodo-card__pct">${pctPeriodo}%</span>
          </div>
          <span class="badge ${statusClass} badge--pequeno">${statusPeriodo}</span>
          <span class="periodo-card__seta" aria-hidden="true">▼</span>
        </div>
      </header>
      <div class="periodo-card__corpo">
        <p class="secao__subtitulo">${totalDisc} disciplina(s) • ${p.aulasConcluidas}/${p.totalAulas} aulas concluídas</p>
        <div class="tabela-wrapper">
          <table class="tabela" aria-label="Disciplinas do período ${p.periodo}">
            <thead>
              <tr>
                <th scope="col" style="width:40%">Disciplina</th>
                <th scope="col" style="width:15%">Código</th>
                <th scope="col" style="width:15%">Status</th>
                <th scope="col" style="width:15%">Progresso</th>
                <th scope="col" style="width:15%">Observações</th>
              </tr>
            </thead>
            <tbody>
              ${p.disciplinas.map(d => renderizarDisciplinaRow(d)).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </article>
  `;
}

function renderizarDisciplinaRow(d) {
  const totalAulas = d.total_aulas || 0;
  const aulasConcluidas = d.aulas_concluidas || 0;
  const pct = totalAulas > 0 ? Math.round((aulasConcluidas / totalAulas) * 100) : 0;
  const obsCount = d.observacoes_aula?.length || 0;

  return `
    <tr>
      <td>
        <strong>${d.disciplinas?.nome || 'Disciplina'}</strong>
      </td>
      <td><span style="font-family:monospace; font-size:.8rem;">${d.disciplinas?.codigo || '—'}</span></td>
      <td><span class="badge ${d.statusClass} badge--pequeno">${d.statusLabel}</span></td>
      <td>
        <div style="display:flex; align-items:center; gap:.5rem;">
          <div class="aulas-barra" style="max-width:80px; flex:1;">
            <div class="aulas-barra-fill" style="width:${pct}%"></div>
          </div>
          <span style="font-size:.75rem; color:var(--texto-sec);">${aulasConcluidas}/${totalAulas}</span>
        </div>
      </td>
      <td>
        ${obsCount > 0 ? `
          <button class="btn-icon" onclick="mostrarObservacoesDisciplina('${d.id}')" aria-label="Ver ${obsCount} observação(ões)" title="${obsCount} observação(ões)">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/></svg>
            <span style="margin-left:-.5rem; font-size:.7rem; color:var(--azul-medio);">${obsCount}</span>
          </button>
        ` : '<span style="color:var(--texto-sec); font-size:.75rem;">—</span>'}
      </td>
    </tr>
  `;
}

function togglePeriodo(index) {
  const cards = document.querySelectorAll('.periodo-card');
  cards.forEach((card, i) => {
    if (i === index) {
      card.classList.toggle('aberto');
    } else {
      card.classList.remove('aberto');
    }
  });
}

function mostrarObservacoesDisciplina(historicoId) {
  const h = historico.flatMap(p => p.disciplinas).find(x => x.id === historicoId);
  if (!h || !h.observacoes_aula?.length) {
    alert('Nenhuma observação para esta disciplina');
    return;
  }

  const disciplinaNome = h.disciplinas?.nome || 'Disciplina';
  const obs = h.observacoes_aula.sort((a, b) => new Date(b.data_aula) - new Date(a.data_aula));

  let html = `<h4 style="margin:0 0 1rem; color:var(--azul-escuro);">${disciplinaNome}</h4>`;
  
  obs.forEach(o => {
    const data = new Date(o.data_aula).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const prof = o.profiles?.nome || 'Professor';
    html += `
      <div class="observacao-card" style="margin-bottom:1rem;">
        <div class="observacao-card__header">
          <div class="observacao-card__data">
            <span>📅 ${data}</span>
            <span class="observacao-card__numero">Aula ${o.numero_aula}</span>
          </div>
          <span class="observacao-card__professor">Por: ${prof}</span>
        </div>
        <div class="observacao-card__texto">${o.observacao}</div>
      </div>
    `;
  });

  // Criar modal simples
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="modal" style="max-width:600px;">
      <div class="modal__header">
        <h3>Observações de Desempenho</h3>
        <button class="modal__fechar" onclick="this.closest('.modal-overlay').remove(); document.body.style.overflow=''" aria-label="Fechar">&times;</button>
      </div>
      <div class="modal__body" style="max-height:70vh; overflow-y:auto;">
        ${html}
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  document.body.style.overflow = 'hidden';

  // Fechar clicando fora
  modal.addEventListener('click', e => {
    if (e.target === modal) {
      modal.remove();
      document.body.style.overflow = '';
    }
  });
}

function mostrarEstadoVazio(mensagem) {
  document.getElementById('periodos-lista').innerHTML = `
    <div class="estado-vazio">
      <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" style="opacity:.3;"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
      <h3>Nenhuma disciplina encontrada</h3>
      <p>${mensagem}</p>
    </div>
  `;
  document.getElementById('resumo-curso').style.display = 'none';
  document.getElementById('kpis-container').style.display = 'none';
}

// Fechar modal com ESC
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay').forEach(m => m.remove());
    document.body.style.overflow = '';
  }
});