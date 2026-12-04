/* ── disponibilidade.js ── */
initSidebar();
initModals();

/* Estado da aplicação */
const estado = {
  usuario: null,
  perfil: null,
  matriculas: [],
  periodos: [],
  periodoSelecionado: '',
  preferencias: null,
  celulaSelecionada: null
};

/* Horários padrão da grade (30 min intervalos) */
const HORARIOS_GRADE = [
  '07:00', '07:30', '08:00', '08:30', '09:00', '09:30',
  '10:00', '10:30', '11:00', '11:30', '12:00', '12:30',
  '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
  '16:00', '16:30', '17:00', '17:30', '18:00', '18:30',
  '19:00', '19:30', '20:00', '20:30', '21:00', '21:30'
];

const DIAS_SEMANA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/* Mapeamento de dias da semana do banco para índice */
const DIA_MAP = {
  'Segunda': 0, 'Terça': 1, 'Quarta': 2,
  'Quinta': 3, 'Sexta': 4, 'Sábado': 5,
  'segunda': 0, 'terça': 1, 'quarta': 2,
  'quinta': 3, 'sexta': 4, 'sábado': 5,
  'monday': 0, 'tuesday': 1, 'wednesday': 2,
  'thursday': 3, 'friday': 4, 'saturday': 5
};

/* Inicialização */
if (typeof supabaseClient === 'undefined') {
  console.warn('supabaseClient não carregado');
}

async function initDisponibilidade() {
  await carregarDadosIniciais();
  configurarEventos();
}

async function carregarDadosIniciais() {
  try {
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser();
    if (authError || !user) {
      window.location.href = 'login.html';
      return;
    }
    estado.usuario = user;

    // Carregar perfil
    const { data: profile, error: profileError } = await supabaseClient
      .from('profiles')
      .select('nome, matricula, curso_id, periodo_letivo, preferencias_horario, url_foto')
      .eq('id', user.id)
      .single();

    if (profileError) throw profileError;
    estado.perfil = profile;

    // Atualizar UI do perfil
    document.getElementById('sidebar-nome').textContent = profile.nome?.split(' ')[0] || 'Usuário';
    atualizarSidebarAvatar(profile);
    document.getElementById('sidebar-matricula').textContent = profile.matricula || '';
    document.getElementById('banner-saudacao').textContent = `${saudacao()}, ${profile.nome?.split(' ')[0] || 'Usuário'}!`;
    document.getElementById('periodo-texto').textContent = profile.periodo_letivo || 'Não definido';

    // Carregar preferências salvas
    if (profile.preferencias_horario) {
      try {
        estado.preferencias = typeof profile.preferencias_horario === 'string'
          ? JSON.parse(profile.preferencias_horario)
          : profile.preferencias_horario;
        renderizarPreferencias();
      } catch (e) {
        console.warn('Erro ao parsear preferências:', e);
      }
    }

    // Carregar matrículas confirmadas
    const { data: matriculas, error: matError } = await supabaseClient
      .from('matriculas')
      .select(`
        disciplina_id,
        periodo_letivo,
        status,
        disciplinas (nome, horario, dias_semana, professor_id, local)
      `)
      .eq('aluno_id', user.id)
      .eq('status', 'confirmada')
      .order('periodo_letivo');

    if (matError && matError.code !== 'PGRST116') throw matError;
    estado.matriculas = matriculas || [];

    // Extrair períodos únicos
    const periodosUnicos = [...new Set(estado.matriculas.map(m => m.periodo_letivo).filter(Boolean))];
    estado.periodos = periodosUnicos.sort().reverse();
    popularFiltroPeriodos();

    // Carregar grade inicial
    if (estado.periodos.length > 0) {
      estado.periodoSelecionado = estado.periodos[0];
      document.getElementById('filtro-periodo').value = estado.periodoSelecionado;
    }
    renderizarGrade();

    // Atualizar resumo
    atualizarResumo();

  } catch (err) {
    console.error('Erro ao carregar dados:', err);
    exibirFeedback('msg-preferencias', 'Erro ao carregar dados. Tente novamente.', 'erro');
  }
}

function popularFiltroPeriodos() {
  const select = document.getElementById('filtro-periodo');
  const valorAtual = select.value;

  // Manter a opção "Todos os períodos"
  select.innerHTML = '<option value="">Todos os períodos</option>';

  estado.periodos.forEach(periodo => {
    const option = document.createElement('option');
    option.value = periodo;
    option.textContent = periodo;
    select.appendChild(option);
  });

  if (valorAtual) select.value = valorAtual;
}

function renderizarGrade() {
  const tbody = document.getElementById('grade-disponibilidade');
  const periodo = estado.periodoSelecionado;

  // Filtrar matrículas do período selecionado
  const matriculasPeriodo = periodo
    ? estado.matriculas.filter(m => m.periodo_letivo === periodo)
    : estado.matriculas;

  // Construir mapa de ocupação: [dia][horario] = { tipo, disciplina, ... }
  const ocupacao = {};
  DIAS_SEMANA.forEach((_, i) => { ocupacao[i] = {}; });

  matriculasPeriodo.forEach(mat => {
    const disc = mat.disciplinas;
    if (!disc || !disc.dias_semana || !disc.horario) return;

    const dias = disc.dias_semana.split(',').map(d => d.trim());
    const horario = normalizarHorario(disc.horario);

    dias.forEach(dia => {
      const idx = DIA_MAP[dia];
      if (idx !== undefined && horario) {
        const chave = `${horario.inicio}-${horario.fim}`;
        if (!ocupacao[idx][chave]) {
          ocupacao[idx][chave] = {
            tipo: 'aula',
            disciplina: disc.nome,
            horario: disc.horario,
            professor: disc.professor_id,
            local: disc.local
          };
        }
      }
    });
  });

  // Aplicar preferências pessoais
  if (estado.preferencias) {
    const { horario_inicio, horario_fim, dias_semana } = estado.preferencias;
    if (horario_inicio && horario_fim && dias_semana?.length) {
      DIAS_SEMANA.forEach((dia, idx) => {
        if (dias_semana.includes(dia)) {
          HORARIOS_GRADE.forEach(horario => {
            if (horarioComparar(horario, horario_inicio) >= 0 && horarioComparar(horario, horario_fim) < 0) {
              const chave = `${horario}-${proximoHorario(horario)}`;
              if (!ocupacao[idx][chave] || ocupacao[idx][chave].tipo === 'livre') {
                ocupacao[idx][chave] = { tipo: 'preferencia' };
              } else if (ocupacao[idx][chave].tipo === 'aula') {
                ocupacao[idx][chave] = { ...ocupacao[idx][chave], tipo: 'mista' };
              }
            }
          });
        }
      });
    }
  }

  // Renderizar linhas da grade
  tbody.innerHTML = HORARIOS_GRADE.map(horario => {
    const proximo = proximoHorario(horario);
    const chave = `${horario}-${proximo}`;

    const celulas = DIAS_SEMANA.map((dia, idx) => {
      const oc = ocupacao[idx][chave];
      let classe = 'celula-livre';
      let tipoTexto = 'Livre';
      let disciplinaTexto = '';
      let iconeSVG = '';
      let ariaLabel = `${dia} às ${formatarHorario(horario)} - Horário livre`;

      if (oc) {
        switch (oc.tipo) {
          case 'aula':
            classe = 'celula-aula';
            tipoTexto = 'Aula';
            disciplinaTexto = oc.disciplina || '';
            ariaLabel = `${dia} às ${formatarHorario(horario)} - Aula: ${oc.disciplina}`;
            iconeSVG = '<svg class="celula-icone" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';
            break;
          case 'preferencia':
            classe = 'celula-preferencia';
            tipoTexto = 'Preferência';
            ariaLabel = `${dia} às ${formatarHorario(horario)} - Preferência pessoal`;
            iconeSVG = '<svg class="celula-icone" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
            break;
          case 'indisponivel':
            classe = 'celula-indisponivel';
            tipoTexto = 'Indisponível';
            ariaLabel = `${dia} às ${formatarHorario(horario)} - Indisponível`;
            iconeSVG = '<svg class="celula-icone" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>';
            break;
          case 'mista':
            classe = 'celula-mista';
            tipoTexto = 'Aula + Pref.';
            disciplinaTexto = oc.disciplina || '';
            ariaLabel = `${dia} às ${formatarHorario(horario)} - Aula: ${oc.disciplina} (também preferência)`;
            iconeSVG = '<svg class="celula-icone" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
            break;
        }
      }

      return `
        <td class="${classe}" role="button" tabindex="0"
            data-dia="${idx}" data-horario="${horario}" data-chave="${chave}"
            aria-label="${escaparHTML(ariaLabel)}"
            onclick="selecionarCelula(this, ${idx}, '${horario}', '${chave}')"
            onkeydown="if(event.key==='Enter'||event.key===' ')selecionarCelula(this, ${idx}, '${horario}', '${chave}')">
          <div class="celula-conteudo">
            ${iconeSVG}
            <span class="celula-tipo celula-tipo--${oc?.tipo || 'livre'}">${tipoTexto}</span>
            ${disciplinaTexto ? `<span class="celula-disciplina" title="${escaparHTML(disciplinaTexto)}">${escaparHTML(disciplinaTexto)}</span>` : ''}
          </div>
        </td>
      `;
    }).join('');

    return `
      <tr>
        <th scope="row" class="grade__hora-cabecalho">${formatarHorario(horario)} - ${formatarHorario(proximo)}</th>
        ${celulas}
      </tr>
    `;
  }).join('');

  // Limpar detalhes
  limparDetalhes();
}

function selecionarCelula(td, diaIdx, horario, chave) {
  // Remover seleção anterior
  document.querySelectorAll('.grade--disponibilidade td.selecionada').forEach(el => {
    el.classList.remove('selecionada');
    el.removeAttribute('aria-selected');
  });

  // Adicionar seleção
  td.classList.add('selecionada');
  td.setAttribute('aria-selected', 'true');
  estado.celulaSelecionada = { td, diaIdx, horario, chave };

  // Buscar dados da ocupação
  const matriculasPeriodo = estado.periodoSelecionado
    ? estado.matriculas.filter(m => m.periodo_letivo === estado.periodoSelecionado)
    : estado.matriculas;

  let detalhe = null;
  matriculasPeriodo.forEach(mat => {
    const disc = mat.disciplinas;
    if (!disc || !disc.dias_semana || !disc.horario) return;
    const dias = disc.dias_semana.split(',').map(d => d.trim());
    const h = normalizarHorario(disc.horario);
    if (h && dias.includes(DIAS_SEMANA[diaIdx]) && h.inicio === horario) {
      detalhe = {
        tipo: 'aula',
        disciplina: disc.nome,
        horario: disc.horario,
        professor: disc.professor_id,
        local: disc.local,
        periodo: mat.periodo_letivo
      };
    }
  });

  // Verificar preferência
  const temPreferencia = estado.preferencias &&
    estado.preferencias.dias_semana?.includes(DIAS_SEMANA[diaIdx]) &&
    horarioComparar(horario, estado.preferencias.horario_inicio) >= 0 &&
    horarioComparar(horario, estado.preferencias.horario_fim) < 0;

  renderizarDetalhes(diaIdx, horario, detalhe, temPreferencia);
}

function renderizarDetalhes(diaIdx, horario, aula, temPreferencia) {
  const container = document.getElementById('detalhes-conteudo');
  const dia = DIAS_SEMANA[diaIdx];
  const horarioFim = proximoHorario(horario);

  let html = `
    <div class="detalhe-item">
      <span class="detalhe-label">Dia da semana</span>
      <span class="detalhe-valor detalhe-valor--destaque">${dia}</span>
    </div>
    <div class="detalhe-item">
      <span class="detalhe-label">Horário</span>
      <span class="detalhe-valor">${formatarHorario(horario)} - ${formatarHorario(horarioFim)}</span>
    </div>
  `;

  if (aula) {
    html += `
      <div class="detalhe-item">
        <span class="detalhe-label">Tipo</span>
        <span class="detalhe-valor"><span class="badge badge--azul">Aula confirmada</span></span>
      </div>
      <div class="detalhe-item">
        <span class="detalhe-label">Disciplina</span>
        <span class="detalhe-valor detalhe-valor--destaque">${escaparHTML(aula.disciplina)}</span>
      </div>
      ${aula.professor ? `
        <div class="detalhe-item">
          <span class="detalhe-label">Professor</span>
          <span class="detalhe-valor">${escaparHTML(aula.professor)}</span>
        </div>
      ` : ''}
      ${aula.local ? `
        <div class="detalhe-item">
          <span class="detalhe-label">Local</span>
          <span class="detalhe-valor">${escaparHTML(aula.local)}</span>
        </div>
      ` : ''}
      ${aula.periodo ? `
        <div class="detalhe-item">
          <span class="detalhe-label">Período letivo</span>
          <span class="detalhe-valor">${escaparHTML(aula.periodo)}</span>
        </div>
      ` : ''}
    `;
  } else if (temPreferencia) {
    html += `
      <div class="detalhe-item">
        <span class="detalhe-label">Tipo</span>
        <span class="detalhe-valor"><span class="badge badge--roxo">Preferência pessoal</span></span>
      </div>
      <div class="detalhe-item">
        <span class="detalhe-label">Status</span>
        <span class="detalhe-valor">Horário marcado como preferência</span>
      </div>
    `;
  } else {
    html += `
      <div class="detalhe-item">
        <span class="detalhe-label">Tipo</span>
        <span class="detalhe-valor"><span class="badge badge--verde">Horário livre</span></span>
      </div>
      <div class="detalhe-item">
        <span class="detalhe-label">Status</span>
        <span class="detalhe-valor">Disponível para agendamento</span>
      </div>
    `;
  }

  container.innerHTML = html;
}

function limparDetalhes() {
  const container = document.getElementById('detalhes-conteudo');
  container.innerHTML = `
    <div class="detalhes-vazio">
      <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
      <p>Clique em um horário na grade para ver detalhes</p>
    </div>
  `;
  estado.celulaSelecionada = null;
}

function atualizarResumo() {
  const container = document.getElementById('grade-resumo');
  const matriculasPeriodo = estado.periodoSelecionado
    ? estado.matriculas.filter(m => m.periodo_letivo === estado.periodoSelecionado)
    : estado.matriculas;

  let totalAulas = 0;
  let totalHoras = 0;
  const disciplinasUnicas = new Set();

  matriculasPeriodo.forEach(mat => {
    const disc = mat.disciplinas;
    if (disc) {
      disciplinasUnicas.add(disc.nome);
      const h = normalizarHorario(disc.horario);
      if (h) {
        const duracao = calcularDuracaoMinutos(h.inicio, h.fim);
        totalHoras += duracao;
        totalAulas++;
      }
    }
  });

  const horas = Math.floor(totalHoras / 60);
  const minutos = totalHoras % 60;
  const tempoStr = horas > 0 ? `${horas}h ${minutos}min` : `${minutos}min`;

  container.hidden = false;
  container.querySelector('.resumo-texto').innerHTML = `
    <strong>${disciplinasUnicas.size}</strong> disciplina(s) matriculada(s) —
    <strong>${totalAulas}</strong> aula(s) por semana —
    <strong>${tempoStr}</strong> de carga horária semanal
  `;
}

/* Preferências */
function renderizarPreferencias() {
  if (!estado.preferencias) return;

  const { horario_inicio, horario_fim, dias_semana, observacoes } = estado.preferencias;

  document.getElementById('pref-horario').textContent =
    horario_inicio && horario_fim ? `${formatarHorario(horario_inicio)} - ${formatarHorario(horario_fim)}` : 'Não definido';

  document.getElementById('pref-dias').textContent =
    dias_semana?.length ? dias_semana.join(', ') : 'Não definido';

  document.getElementById('pref-obs').textContent =
    observacoes || 'Nenhuma';

  // Preencher formulário de edição
  document.getElementById('pref-horario-inicio').value = horario_inicio || '';
  document.getElementById('pref-horario-fim').value = horario_fim || '';

  const checkboxes = document.querySelectorAll('input[name="pref-dias"]');
  checkboxes.forEach(cb => {
    cb.checked = dias_semana?.includes(cb.value) || false;
  });

  document.getElementById('pref-observacoes').value = observacoes || '';
}

function configurarEventos() {
  // Filtro de período
  document.getElementById('filtro-periodo').addEventListener('change', (e) => {
    estado.periodoSelecionado = e.target.value || '';
    renderizarGrade();
    atualizarResumo();
  });

  // Editar preferências
  document.getElementById('btn-editar-preferencias').addEventListener('click', () => {
    document.getElementById('visualizacao-preferencias').classList.add('oculto');
    document.getElementById('form-preferencias').classList.remove('oculto');
    document.getElementById('btn-editar-preferencias').setAttribute('aria-expanded', 'true');
  });

  // Cancelar edição
  document.getElementById('btn-cancelar-preferencias').addEventListener('click', () => {
    document.getElementById('form-preferencias').classList.add('oculto');
    document.getElementById('visualizacao-preferencias').classList.remove('oculto');
    document.getElementById('btn-editar-preferencias').setAttribute('aria-expanded', 'false');
    renderizarPreferencias(); // Resetar formulário
  });

  // Salvar preferências
  document.getElementById('form-preferencias').addEventListener('submit', async (e) => {
    e.preventDefault();
    await salvarPreferencias();
  });
}

async function salvarPreferencias() {
  const horarioInicio = document.getElementById('pref-horario-inicio').value;
  const horarioFim = document.getElementById('pref-horario-fim').value;
  const observacoes = document.getElementById('pref-observacoes').value.trim();

  const diasCheckboxes = document.querySelectorAll('input[name="pref-dias"]:checked');
  const diasSelecionados = Array.from(diasCheckboxes).map(cb => cb.value);

  // Validação
  let valido = true;
  if (!horarioInicio) {
    marcarInvalido(document.getElementById('pref-horario-inicio'), 'Informe o horário de início.');
    valido = false;
  } else {
    marcarValido(document.getElementById('pref-horario-inicio'));
  }

  if (!horarioFim) {
    marcarInvalido(document.getElementById('pref-horario-fim'), 'Informe o horário de fim.');
    valido = false;
  } else {
    marcarValido(document.getElementById('pref-horario-fim'));
  }

  if (horarioInicio && horarioFim && horarioComparar(horarioInicio, horarioFim) >= 0) {
    marcarInvalido(document.getElementById('pref-horario-fim'), 'Horário de fim deve ser posterior ao de início.');
    valido = false;
  }

  if (diasSelecionados.length === 0) {
    document.getElementById('erro-pref-dias').textContent = 'Selecione pelo menos um dia da semana.';
    valido = false;
  } else {
    document.getElementById('erro-pref-dias').textContent = '';
  }

  if (!valido) return;

  const btnSalvar = document.getElementById('btn-salvar-preferencias');
  setCarregando(btnSalvar, true);

  try {
    const preferencias = {
      horario_inicio: horarioInicio,
      horario_fim: horarioFim,
      dias_semana: diasSelecionados,
      observacoes: observacoes,
      atualizado_em: new Date().toISOString()
    };

    const { error } = await supabaseClient
      .from('profiles')
      .update({ preferencias_horario: preferencias })
      .eq('id', estado.usuario.id);

    if (error) throw error;

    estado.preferencias = preferencias;
    renderizarPreferencias();
    renderizarGrade();

    document.getElementById('form-preferencias').classList.add('oculto');
    document.getElementById('visualizacao-preferencias').classList.remove('oculto');
    document.getElementById('btn-editar-preferencias').setAttribute('aria-expanded', 'false');

    exibirFeedback('msg-preferencias', 'Preferências salvas com sucesso!', 'sucesso');

  } catch (err) {
    console.error('Erro ao salvar preferências:', err);
    exibirFeedback('msg-preferencias', err.message || 'Erro ao salvar preferências.', 'erro');
  } finally {
    setCarregando(btnSalvar, false);
  }
}

/* Funções utilitárias de horário */
function normalizarHorario(horarioStr) {
  if (!horarioStr) return null;
  // Formatos esperados: "08:00-10:00", "08:00 às 10:00", "08h-10h", etc.
  const match = horarioStr.match(/(\d{1,2}:\d{2}|\d{1,2}h).{0,3}(\d{1,2}:\d{2}|\d{1,2}h)/i);
  if (!match) return null;

  let inicio = match[1].replace('h', ':00');
  let fim = match[2].replace('h', ':00');

  // Garantir formato HH:MM
  if (inicio.length === 4) inicio = '0' + inicio;
  if (fim.length === 4) fim = '0' + fim;

  return { inicio, fim };
}

function proximoHorario(horario) {
  const [h, m] = horario.split(':').map(Number);
  let novaH = h;
  let novoM = m + 30;
  if (novoM >= 60) {
    novoM = 0;
    novaH++;
  }
  return `${String(novaH).padStart(2, '0')}:${String(novoM).padStart(2, '0')}`;
}

function formatarHorario(horario) {
  return horario; // Já está no formato HH:MM
}

function horarioComparar(a, b) {
  // Retorna -1 se a < b, 0 se a == b, 1 se a > b
  const [ha, ma] = a.split(':').map(Number);
  const [hb, mb] = b.split(':').map(Number);
  if (ha !== hb) return ha - hb;
  return ma - mb;
}

function calcularDuracaoMinutos(inicio, fim) {
  const [hi, mi] = inicio.split(':').map(Number);
  const [hf, mf] = fim.split(':').map(Number);
  return (hf * 60 + mf) - (hi * 60 + mi);
}

/* Expor função para uso inline no HTML */
window.selecionarCelula = selecionarCelula;

initDisponibilidade().catch(err => console.error('Erro ao inicializar disponibilidade:', err));