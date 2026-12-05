/* ── matricula.js ──
   Página de matrícula: lista disciplinas ativas reais do banco,
   respeita vagas, restrições de idade, laudo médico, matrículas
   existentes e fila de espera. Confirma via RPC
   confirmar_matricula_completa (SECURITY DEFINER no Supabase).
*/

let cursos = [];
let carrinho = [];
let matriculadasIds = new Set();
let filaIds = new Set();
let perfilAluno = null;

/* ── Utilidades locais ── */

function calcularIdade(dataStr) {
  if (!dataStr) return null;
  const [ano, mes, dia] = String(dataStr).split('-').map(Number);
  if (!ano || !mes || !dia) return null;
  const hoje = new Date();
  let idade = hoje.getFullYear() - ano;
  if (hoje.getMonth() + 1 < mes || (hoje.getMonth() + 1 === mes && hoje.getDate() < dia)) idade--;
  return idade;
}

function formatarHorario(d) {
  const partes = [];
  if (d.diasSemana) partes.push(String(d.diasSemana));
  if (d.horario) {
    const dias = d.diasSemana ? String(d.diasSemana).slice(0, 3).toLowerCase() : '';
    const jaContemDias = dias && String(d.horario).toLowerCase().includes(dias);
    if (!jaContemDias) partes.push(String(d.horario));
    else return escaparHTML(d.horario);
  }
  return escaparHTML(partes.join(' • '));
}

function ordenarPeriodos(a, b) {
  const na = parseFloat(a), nb = parseFloat(b);
  const aNum = !isNaN(na) && isFinite(na);
  const bNum = !isNaN(nb) && isFinite(bNum);
  if (aNum && bNum) return na - nb;
  if (aNum) return -1;
  if (bNum) return 1;
  return String(a).localeCompare(String(b), 'pt-BR');
}

/* ── Verificação de dados obrigatórios ── */
async function verificarDadosCompletos(userId) {
  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('cpf, data_nascimento')
    .eq('id', userId)
    .single();

  if (!profile) return false;
  return !!profile.cpf && !!profile.data_nascimento;
}

/* ── Carregamento de dados reais do banco ── */

async function carregarDisciplinas() {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) {
    window.location.href = 'login.html';
    return [];
  }

  // Verificar se o aluno tem dados completos
  const { data: profile } = await supabaseClient
    .from('profiles')
    .select('cpf, data_nascimento')
    .eq('id', user.id)
    .single();

  if (!profile?.cpf || !profile?.data_nascimento) {
    window.location.href = 'completar-dados.html';
    return [];
  }

  // Perfil do aluno (data de nascimento para restrição de idade)
  try {
    const { data: perfil } = await supabaseClient
      .from('profiles')
      .select('data_nascimento')
      .eq('id', user.id)
      .single();
    perfilAluno = perfil || null;
  } catch (e) {
    perfilAluno = null;
  }

  // Matrículas confirmadas do aluno (RLS: aluno vê as próprias)
  matriculadasIds = new Set();
  try {
    const { data: mats } = await supabaseClient
      .from('matriculas')
      .select('disciplina_id, status')
      .eq('aluno_id', user.id)
      .eq('status', 'confirmada');
    (mats || []).forEach(m => m.disciplina_id && matriculadasIds.add(m.disciplina_id));
  } catch (e) {
    console.error('Erro ao carregar matrículas:', e);
  }

  // Fila de espera do aluno
  filaIds = new Set();
  try {
    const { data: filas } = await supabaseClient
      .from('fila_espera_nova')
      .select('disciplina_id, status_fila')
      .eq('aluno_id', user.id)
      .eq('status_fila', 'aguardando');
    (filas || []).forEach(f => f.disciplina_id && filaIds.add(f.disciplina_id));
  } catch (e) {
    console.error('Erro ao carregar fila de espera:', e);
  }

  // Disciplinas ativas — SEM filtro de período quebrado; período será filtrado dinamicamente
  const { data, error } = await supabaseClient
    .from('disciplinas')
    .select('id, codigo, nome, periodo, professor, vagas_disponiveis, vagas_totais, horario, dias_semana, horario_inicio, horario_fim, cor_tema, status, exige_laudo_medico, idade_minima, idade_maxima, curso_id')
    .eq('status', 'ativa')
    .order('periodo')
    .order('nome');

  if (error) {
    console.error('Erro ao carregar disciplinas:', error);
    exibirFeedback('msg-matricula', 'Erro ao carregar disciplinas: ' + error.message, 'erro');
    return [];
  }

  // Normalizar dados com contexto do aluno
  const idade = calcularIdade(perfilAluno?.data_nascimento);

  const lista = (data || []).map(d => ({
    id: d.id,
    codigo: d.codigo || '',
    nome: d.nome || 'Sem nome',
    periodo: d.periodo != null ? String(d.periodo) : '',
    professor: d.professor || '',
    vagas: typeof d.vagas_disponiveis === 'number' ? d.vagas_disponiveis : 0,
    vagasTotais: d.vagas_totais,
    diasSemana: d.dias_semana || '',
    horario: d.horario || '',
    horarioInicio: d.horario_inicio || '',
    horarioFim: d.horario_fim || '',
    status: d.status,
    exigeLaudo: !!d.exige_laudo_medico,
    idadeMinima: d.idade_minima,
    idadeMaxima: d.idade_maxima,
    matriculada: matriculadasIds.has(d.id),
    naFila: filaIds.has(d.id),
    curso_id: d.curso_id,
    idadeIncompativel:
      idade != null &&
      ((d.idade_minima != null && idade < d.idade_minima) ||
       (d.idade_maxima != null && idade > d.idade_maxima))
  }));

  construirFiltroPeriodos(lista);
  return lista;
}

function construirFiltroPeriodos(lista) {
  const select = document.getElementById('filtro-periodo');
  if (!select) return;
  const anterior = select.value;
  const periodos = [...new Set(lista.map(d => d.periodo).filter(Boolean))].sort(ordenarPeriodos);
  select.innerHTML = '<option value="">Todos os períodos</option>' +
    periodos.map(p => `<option value="${escaparHTML(p)}">${escaparHTML(p)}</option>`).join('');
  if (periodos.includes(anterior)) select.value = anterior;
}

function motivoBloqueio(d) {
  if (d.matriculada) return 'Você já está matriculado nesta disciplina';
  if (d.naFila) return 'Você já está na fila de espera desta disciplina';
  if (d.vagas <= 0) return 'Sem vagas disponíveis — utilize a opção de fila de espera';
  if (d.idadeIncompativel) {
    const faixa = d.idadeMinima != null && d.idadeMaxima != null
      ? `${d.idadeMinima} a ${d.idadeMaxima} anos`
      : d.idadeMinima != null ? `${d.idadeMinima} anos ou mais` : `até ${d.idadeMaxima} anos`;
    return `Faixa etária permitida: ${faixa}`;
  }
  return null;
}

function podeSelecionar(d) {
  if (d.matriculada) return false;
  if (d.naFila) return false;
  if (d.vagas <= 0) return false;
  if (d.idadeIncompativel) return false;
  return true;
}

function calcularBadgeIdade(d) {
  if (!d.idadeMinima && !d.idadeMaxima) return '';
  const faixa = d.idadeMinima != null && d.idadeMaxima != null
    ? `${d.idadeMinima} a ${d.idadeMaxima} anos`
    : d.idadeMinima != null ? `${d.idadeMinima}+ anos` : `até ${d.idadeMaxima} anos`;
  return `<span class="badge badge--azul" title="Restrição de idade">${faixa}</span>`;
}

/* ── Renderização das tabelas ── */

function renderizarTabela(lista) {
  const disponiveis = lista.filter(d => !d.matriculada);
  const matriculadas = lista.filter(d => d.matriculada);

  renderizarDisponiveis(disponiveis);
  renderizarMatriculadas(matriculadas);
}

function renderizarDisponiveis(lista) {
  const corpo = document.getElementById('lista-cursos');
  if (!corpo) return;
  if (!lista.length) {
    corpo.innerHTML = '<tr><td colspan="6" class="tabela__vazio">Nenhuma disciplina disponível.</td></tr>';
    return;
  }
  corpo.innerHTML = lista.map(d => {
    const noCarrinho = carrinho.some(c => c.id === d.id);
    const bloqueio = motivoBloqueio(d);
    const selecaoOK = podeSelecionar(d);
    // Monta badges extras
    const badgesExtra = [];
    if (d.exigeLaudo) badgesExtra.push('<span class="badge badge--roxo" title="Exige laudo médico">🩺 Laudo</span>');
    if (d.idadeMinima || d.idadeMaxima) {
      const txt = d.idadeMinima && d.idadeMaxima ? `${d.idadeMinima}-${d.idadeMaxima} anos` :
                  d.idadeMinima ? `${d.idadeMinima}+ anos` : `até ${d.idadeMaxima} anos`;
      badgesExtra.push(`<span class="badge badge--azul" title="Restrição de idade">${txt}</span>`);
    }
    const professorBox = d.professor ? `<div style="font-size:.75rem;color:var(--texto-sec);margin-top:.15rem">${escaparHTML(d.professor)}</div>` : '';
    const checkboxDisabled = !selecaoOK ? 'disabled' : '';
    const checkboxChecked = noCarrinho ? 'checked' : '';
    return `<tr data-disciplina-id="${d.id}">
      <td><input type="checkbox" class="disc-check" data-id="${d.id}" ${checkboxChecked} ${checkboxDisabled} title="${escaparHTML(bloqueio || '')}"></td>
      <td><span class="badge badge--azul">${escaparHTML(d.codigo)}</span></td>
      <td>${escaparHTML(d.nome)} ${badgesExtra.join(' ')} ${professorBox}</td>
      <td>${escaparHTML(d.periodo)}</td>
      <td>${vagasParaTexto(d.vagas)}</td>
      <td style="font-size:.78rem;color:var(--texto-sec)">${formatarHorario(d)}</td>
    </tr>`;
  }).join('');

  document.querySelectorAll('.disc-check').forEach(cb => {
    cb.addEventListener('change', () => {
      const disc = cursos.find(c => c.id === cb.dataset.id);
      if (!disc) return;
      if (cb.checked) {
        if (!carrinho.some(c => c.id === disc.id)) carrinho.push(disc);
      } else {
        carrinho = carrinho.filter(c => c.id !== disc.id);
      }
      renderizarCarrinho();
    });
  });

  // Click na linha (exceto checkbox) abre detalhes
  corpo.querySelectorAll('tr[data-disciplina-id]').forEach(row => {
    row.addEventListener('click', (e) => {
      if (e.target.type === 'checkbox') return;
      const id = row.dataset.disciplinaId;
      const disc = cursos.find(c => c.id === id);
      if (disc) mostrarDetalhesDisciplinaContainer(disc);
    });
  });
}

function renderizarMatriculadas(lista) {
  const corpo = document.getElementById('lista-matriculadas');
  if (!corpo) return;
  if (!lista.length) {
    corpo.innerHTML = '<tr><td colspan="6" class="tabela__vazio">Nenhuma matrícula confirmada.</td></tr>';
    return;
  }
  corpo.innerHTML = lista.map(d => {
    const badgesExtra = [];
    if (d.exigeLaudo) badgesExtra.push('<span class="badge badge--roxo" title="Exige laudo médico">🩺 Laudo</span>');
    if (d.idadeMinima || d.idadeMaxima) {
      const txt = d.idadeMinima && d.idadeMaxima ? `${d.idadeMinima}-${d.idadeMaxima} anos` :
                  d.idadeMinima ? `${d.idadeMinima}+ anos` : `até ${d.idadeMaxima} anos`;
      badgesExtra.push(`<span class="badge badge--azul" title="Restrição de idade">${txt}</span>`);
    }
    const professorBox = d.professor ? `<div style="font-size:.75rem;color:var(--texto-sec);margin-top:.15rem">${escaparHTML(d.professor)}</div>` : '';
    return `<tr>
      <td><span class="badge badge--verde" title="Matrícula confirmada">✓</span></td>
      <td><span class="badge badge--azul">${escaparHTML(d.codigo)}</span></td>
      <td>${escaparHTML(d.nome)} ${badgesExtra.join(' ')} ${professorBox}</td>
      <td>${escaparHTML(d.periodo)}</td>
      <td><span class="badge badge--verde">${vagasParaTexto(d.vagas)}</span></td>
      <td style="font-size:.78rem;color:var(--texto-sec)">${formatarHorario(d)}</td>
    </tr>`;
  }).join('');
}

/* Troca de abas */
function trocarAba(qual) {
  const btnDisp = document.getElementById('aba-disponiveis');
  const btnMat = document.getElementById('aba-matriculadas');
  const painelDisp = document.getElementById('painel-disponiveis');
  const painelMat = document.getElementById('painel-matriculadas');

  if (qual === 'disponiveis') {
    btnDisp.classList.add('aba-btn--ativa');
    btnDisp.setAttribute('aria-selected', 'true');
    btnMat.classList.remove('aba-btn--ativa');
    btnMat.setAttribute('aria-selected', 'false');
    painelDisp.style.display = '';
    painelMat.style.display = 'none';
  } else {
    btnMat.classList.add('aba-btn--ativa');
    btnMat.setAttribute('aria-selected', 'true');
    btnDisp.classList.remove('aba-btn--ativa');
    btnDisp.setAttribute('aria-selected', 'false');
    painelMat.style.display = '';
    painelDisp.style.display = 'none';
  }
}

function vagasParaTexto(q) {
  if (q === 0) return '<span class="badge badge--vermelho">Esgotado</span>';
  return `<span class="badge ${q <= 5 ? 'badge--laranja' : 'badge--verde'}">${q} vaga${q === 1 ? '' : 's'}</span>`;
}

/* ── Renderização do carrinho ── */

function renderizarCarrinho() {
  const container = document.getElementById('carrinho-itens');
  const resumo = document.getElementById('carrinho-resumo');
  const btnConf = document.getElementById('btn-confirmar');

  if (!container) return;

  if (!carrinho.length) {
    container.innerHTML = '<p class="carrinho__vazio">Nenhuma disciplina selecionada.</p>';
    resumo.style.display = 'none';
    if (btnConf) btnConf.disabled = true;
    return;
  }

  container.innerHTML = carrinho.map(d => `
    <div class="carrinho__item">
      <div>
        <p class="carrinho__item-nome">${escaparHTML(d.nome)}</p>
        <p class="carrinho__item-info">${escaparHTML(d.codigo)}${d.exigeLaudo ? '<span class="badge badge--roxo" style="font-size:.6rem">🩺 Laudo</span>' : ''}</p>
      </div>
      <button class="carrinho__remover" data-id="${d.id}" aria-label="Remover">
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
    </div>
  `).join('');

  document.querySelectorAll('.carrinho__remover').forEach(btn => {
    btn.addEventListener('click', () => {
      carrinho = carrinho.filter(c => c.id !== btn.dataset.id);
      renderizarCarrinho();
      renderizarTabela(filtrarCursos());
    });
  });

  document.getElementById('carr-qtd').textContent = carrinho.length;
  resumo.style.display = 'flex';
  if (btnConf) btnConf.disabled = false;
}

/* ── Filtro de busca ── */

function filtrarCursos() {
  const busca = document.getElementById('busca-disciplina')?.value.toLowerCase() || '';
  const periodo = document.getElementById('filtro-periodo')?.value || '';
  // Garante que cursos tenha dados antes de filtrar
  if (!cursos || !cursos.length) return [];
  return cursos.filter(d => {
    const matchBusca = !busca || d.nome.toLowerCase().includes(busca) || d.codigo.toLowerCase().includes(busca);
    const matchPeriodo = !periodo || String(d.periodo) === String(periodo);
    return matchBusca && matchPeriodo;
  });
}

// ── Cache de cursos ──
const cursoCache = {};

// ── Container de detalhes da disciplina (no centro da tela) ──
async function mostrarDetalhesDisciplinaContainer(disciplina) {
  if (!disciplina) {
    console.error('Disciplina não encontrada');
    return;
  }
  // Carregar curso associado (com fallback se curso_id for undefined)
  let curso = cursoCache[disciplina.curso_id] || {};
  if (!curso.id && disciplina.curso_id) {
    curso = await carregarCurso(disciplina.curso_id);
  }

  const container = document.createElement('div');
  container.className = 'disciplina-detalhe-container';
  container.innerHTML = `
    <div class="disciplina-detalhe-backdrop" onclick="fecharDisciplinaDetalhe()"></div>
    <div class="disciplina-detalhe-card">
      <button class="disciplina-detalhe-fechar" aria-label="Fechar" onclick="fecharDisciplinaDetalhe()">&times;</button>
      
      <div class="disciplina-conteudo">
        <div class="disciplina-header">
          <h3>${escaparHTML(disciplina.nome)}</h3>
          ${disciplina.periodo ? `<span class="badge badge--azul">${escaparHTML(disciplina.periodo)}º período</span>` : ''}
        </div>
        ${curso?.nome ? `<p class="disciplina-curso-nome">${escaparHTML(curso.nome)}</p>` : ''}
        ${curso?.categoria ? `<p class="disciplina-curso-categoria">${escaparHTML(curso.categoria)}</p>` : ''}
        
        <div class="linha-dados">
          <div class="campo">
            <strong>Código</strong>
            <span>${escaparHTML(disciplina.codigo)}</span>
          </div>
          <div class="campo">
            <strong>Professor</strong>
            <span>${escaparHTML(disciplina.professor || 'Não informado')}</span>
          </div>
          <div class="campo">
            <strong>Vagas</strong>
            <span>${disciplina.vagas > 0 ? `${disciplina.vagas} vagas` : 'Esgotado'}</span>
          </div>
        </div>
        
        <div class="linha-dados">
          <div class="campo">
            <strong>Horário</strong>
            <span>${disciplina.horario || disciplina.diasSemana || 'Não informado'}</span>
          </div>
          <div class="campo">
            <strong>Restrição Etária</strong>
            <span>${disciplina.idadeMinima && disciplina.idadeMaxima ? `${disciplina.idadeMinima} a ${disciplina.idadeMaxima} anos` : disciplina.idadeMinima ? `${disciplina.idadeMinima}+ anos` : `até ${disciplina.idadeMaxima} anos`}</span>
          </div>
          <div class="campo">
            <strong>Laudo Médico</strong>
            <span>${disciplina.exigeLaudo ? 'Sim' : 'Não'}</span>
          </div>
        </div>
      </div>

      ${(curso && curso.id) || disciplina.curso_id ? `
      <div class="acao-curso">
        <button class="btn btn--secundario" onclick="window.location.href='visualizacao-cursos.html?curso_id=${encodeURIComponent(curso?.id || disciplina.curso_id)}'" style="width:100%;justify-content:center">
          <span>Ver detalhes do curso${curso?.nome ? `: ${escaparHTML(curso.nome)}` : ''}</span>
        </button>
      </div>` : ''}

      <div class="acao-confirmar">
        <button class="btn btn--primario" onclick="matricularDisciplina(disciplina); fecharDisciplinaDetalhe()">Confirmar Matrícula</button>
      </div>
    </div>
  `;
  document.body.appendChild(container);
}

function fecharDisciplinaDetalhe() {
  const container = document.querySelector('.disciplina-detalhe-container');
  if (container) document.body.removeChild(container);
}

async function matricularDisciplina(disciplina) {
  document.body.removeChild(document.querySelector('.disciplina-detalhe-container'));
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return;
  setCarregando(document.querySelector('.btn--primario') || document.getElementById('btn-confirmar'), true);
  try {
    // Verificar dados completos antes de matricular
    const dadosCompletos = await verificarDadosCompletos(user.id);
    if (!dadosCompletos) {
      window.location.href = 'completar-dados.html';
      return;
    }
    const periodoAtual = new Date().getFullYear() + '.' + (new Date().getMonth() < 6 ? 1 : 2);
    const { data, error } = await supabaseClient.rpc('confirmar_matricula_completa', {
      p_aluno_id: user.id,
      p_disciplina_id: disciplina.id,
      p_periodo_letivo: periodoAtual
    });
    if (error) throw error;
    exibirFeedback('msg-matricula', data?.mensagem || 'Matrícula confirmada!', 'sucesso');
    console.table([{ disciplina: disciplina.nome, resultado: data }]);
    cursos = await carregarDisciplinas();
    renderizarTabela(filtrarCursos());
    renderizarCarrinho();
  } catch (err) {
    exibirFeedback('msg-matricula', err.message || 'Erro ao matricular.', 'erro');
  } finally {
    setCarregando(document.querySelector('.btn--primario') || document.getElementById('btn-confirmar'), false);
  }
}

// Função para carregar dados do curso do banco
async function carregarCurso(cursoId) {
  try {
    const { data, error } = await supabaseClient.from('cursos').select('*').eq('id', cursoId).single();
    if (error) throw error;
    cursoCache[data.id] = data;
    return data;
  } catch (err) {
    console.error('Erro ao carregar curso:', err);
    return null;
  }
}

// ── Confirmação de matrícula ──

document.getElementById('btn-confirmar')?.addEventListener('click', async () => {
  const btn = document.getElementById('btn-confirmar');
  if (!carrinho.length) return;
  setCarregando(btn, true);
  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) { window.location.href = 'login.html'; return; }

    const dadosCompletos = await verificarDadosCompletos(user.id);
    if (!dadosCompletos) { window.location.href = 'completar-dados.html'; return; }

    const periodoAtual = new Date().getFullYear() + '.' + (new Date().getMonth() < 6 ? 1 : 2);
    const resultados = [];

    for (const item of carrinho) {
      const { data, error } = await supabaseClient.rpc('confirmar_matricula_completa', {
        p_aluno_id: user.id,
        p_disciplina_id: item.id,
        p_periodo_letivo: periodoAtual
      });
      if (error) {
        resultados.push({ nome: item.nome, ok: false, tipo: 'erro', msg: error.message });
      } else if (data?.sucesso) {
        resultados.push({ nome: item.nome, ok: true, tipo: 'sucesso', msg: data.mensagem || 'Matrícula confirmada' });
      } else if (data?.fila_espera) {
        resultados.push({ nome: item.nome, ok: false, tipo: 'fila', msg: data.mensagem || 'Adicionado à fila de espera' });
      } else {
        resultados.push({ nome: item.nome, ok: false, tipo: 'erro', msg: data?.erro || 'Erro desconhecido' });
      }
    }

    const sucessos = resultados.filter(r => r.tipo === 'sucesso');
    const filas = resultados.filter(r => r.tipo === 'fila');
    const erros = resultados.filter(r => r.tipo === 'erro');

    let msg = '';
    if (sucessos.length) msg += `${sucessos.length} matrícula(s) confirmada(s)`;
    if (filas.length) msg += `${msg ? ', ' : ''}${filas.length} na fila de espera`;
    if (erros.length) msg += `${msg ? ', ' : ''}${erros.length} com erro`;
    msg += '.';
    exibirFeedback('msg-matricula', msg, erros.length && !sucessos.length ? 'erro' : (sucessos.length ? 'sucesso' : 'aviso'));
    console.table(resultados);

    carrinho = [];
    renderizarCarrinho();
    cursos = await carregarDisciplinas();
    renderizarTabela(filtrarCursos());
  } catch (err) {
    exibirFeedback('msg-matricula', err.message || 'Erro ao confirmar matrícula.', 'erro');
  } finally {
    setCarregando(btn, false);
  }
});

/* ── Inicialização ── */

async function init() {
  // Verificar parâmetros de URL para rematrícula
  const urlParams = new URLSearchParams(window.location.search);
  const rematriculaDiscId = urlParams.get('rematricula');
  const rematriculaPeriodo = urlParams.get('periodo');

  cursos = await carregarDisciplinas();

  // Se carregarDisciplinas retornou array vazio por redirecionamento, não continuar
  if (!cursos || cursos.length === 0) {
    // O redirecionamento já foi feito em carregarDisciplinas
    return;
  }
  
  // Se veio de alerta de rematrícula, pré-selecionar a disciplina
  if (rematriculaDiscId) {
    const disc = cursos.find(c => c.id === rematriculaDiscId);
    if (disc && !disc.matriculada && !disc.naFila && disc.vagas > 0) {
      // Definir período no filtro se fornecido
      if (rematriculaPeriodo) {
        const select = document.getElementById('filtro-periodo');
        if (select) select.value = rematriculaPeriodo;
      }
      // Adicionar ao carrinho
      carrinho.push(disc);
      renderizarCarrinho();
      // Mostrar notificação
      exibirFeedback('msg-matricula', `Disciplina ${disc.nome} adicionada para rematrícula (período ${rematriculaPeriodo || 'atual'})`, 'info');
    }
  }

  // Limpar carrinho de itens que não são mais selecionáveis
  if (carrinho.length) {
    carrinho = carrinho.filter(c => {
      const d = cursos.find(x => x.id === c.id);
      return d && !d.matriculada && !d.naFila && d.vagas > 0;
    });
  }
  renderizarTabela(filtrarCursos());
  renderizarCarrinho();

  // Filtros
  document.getElementById('busca-disciplina')?.addEventListener('input', () => renderizarTabela(filtrarCursos()));
  document.getElementById('filtro-periodo')?.addEventListener('change', () => renderizarTabela(filtrarCursos()));

  // Carregar situação de matrículas
  await carregarSituacaoMatriculas();
}

init();

/* ── SITUAÇÃO DE MATRÍCULAS ── */

let situacaoAtual = [];

async function carregarSituacaoMatriculas() {
  const { data: { user } } = await supabaseClient.auth.getUser();
  if (!user) return;

  try {
    // Carregar da view vw_situacao_matriculas_aluno
    const { data, error } = await supabaseClient
      .from('vw_situacao_matriculas_aluno')
      .select('*')
      .order('periodo_letivo', { ascending: false });

    if (error) {
      // Fallback se a view não existir
      console.warn('View vw_situacao_matriculas_aluno não encontrada, usando fallback:', error.message);
      await carregarSituacaoFallback(user.id);
      return;
    }

    situacaoAtual = data || [];
    renderizarSituacaoAtual();
    renderizarSituacaoHistorico();
    renderizarAlertas();
    renderizarStatusGeral();

  } catch (err) {
    console.error('Erro ao carregar situação de matrículas:', err);
    await carregarSituacaoFallback(user.id);
  }
}

async function carregarSituacaoFallback(userId) {
  const { data, error } = await supabaseClient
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

  if (error) throw error;

  situacaoAtual = (data || []).map(m => {
    const disc = m.disciplinas;
    const curso = disc?.cursos;
    const periodo = m.periodo_letivo;
    const proximo = proximoPeriodo(periodo);
    const temRematricula = m.status === 'confirmada' && proximo && !(
      // Verificar se já tem matrícula no próximo período
      (data || []).some(m2 => 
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
      const mesPeriodo = ano * 12 + (sem === 1 ? 6 : 12); // aprox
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

  renderizarSituacaoAtual();
  renderizarSituacaoHistorico();
  renderizarAlertas();
  renderizarStatusGeral();
}

function proximoPeriodo(periodo) {
  if (!periodo || !periodo.match(/^\d{4}\.[12]$/)) return null;
  const [ano, sem] = periodo.split('.').map(Number);
  if (sem === 1) return `${ano}.2`;
  return `${ano + 1}.1`;
}

function renderizarSituacaoAtual() {
  const tbody = document.getElementById('lista-situacao-atual');
  if (!tbody) return;

  const periodoAtual = getPeriodoAtual();
  const matriculasPeriodo = situacaoAtual.filter(m => m.periodo_letivo === periodoAtual);

  if (!matriculasPeriodo.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="tabela__vazio tabela__vazio--situacao"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg><p>Nenhuma matrícula no período atual</p><p style="font-size:.75rem;margin-top:.5rem">Período: ' + periodoAtual + '</p></td></tr>';
    return;
  }

  tbody.innerHTML = matriculasPeriodo.map(m => {
    const statusClass = getStatusBadgeClass(m.status);
    const statusLabel = getStatusLabel(m.status);
    const showRematricula = m.rematricula_necessaria && m.meses_desde_periodo !== null;
    const diasRestantes = showRematricula ? Math.max(0, (m.dias_antecedencia_rematricula || 15) - (m.meses_desde_periodo * 30)) : null;
    
    let acoesHtml = '';
    if (m.status === 'pendente') {
      acoesHtml = `<button class="btn btn--outline btn--sm" onclick="verDetalhesMatricula('${m.matricula_id}')">Ver detalhes</button>`;
    } else if (showRematricula && diasRestantes !== null && diasRestantes <= 30) {
      acoesHtml = `<button class="btn btn--primario btn--sm" onclick="fazerRematricula('${m.disciplina_id}', '${m.periodo_letivo}')">Rematricular (${diasRestantes}d)</button>`;
    } else if (m.status === 'confirmada') {
      acoesHtml = `<button class="btn btn--outline btn--sm" onclick="verDetalhesMatricula('${m.matricula_id}')">Ver</button>`;
    } else if (m.status === 'rejeitada') {
      acoesHtml = `<button class="btn btn--outline btn--sm" onclick="verDetalhesMatricula('${m.matricula_id}')">Ver motivo</button>`;
    }

    return `<tr>
      <td><span class="badge badge--status-${m.status}">${statusLabel}</span></td>
      <td><span class="badge badge--azul">${escaparHTML(m.disciplina_codigo || '—')}</span></td>
      <td><strong>${escaparHTML(m.disciplina_nome || '—')}</strong><br><span style="font-size:.7rem;color:var(--texto-sec)">${escaparHTML(m.curso_nome || '')}</span></td>
      <td style="text-align:center">${escaparHTML(m.periodo_letivo || '—')}</td>
      <td style="text-align:center">—</td>
      <td>${acoesHtml}</td>
    </tr>`;
  }).join('');
}

function renderizarSituacaoHistorico() {
  const tbody = document.getElementById('lista-situacao-historico');
  if (!tbody) return;

  const periodoAtual = getPeriodoAtual();
  const historico = situacaoAtual.filter(m => m.periodo_letivo !== periodoAtual);

  if (!historico.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="tabela__vazio tabela__vazio--situacao"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg><p>Nenhum histórico de matrículas anterior</p></td></tr>';
    return;
  }

  tbody.innerHTML = historico.map(m => {
    const statusClass = getStatusBadgeClass(m.status);
    const statusLabel = getStatusLabelFinal(m.status);
    const dataFormatada = m.solicitado_em ? new Date(m.solicitado_em).toLocaleDateString('pt-BR') : '—';
    
    return `<tr>
      <td>${escaparHTML(m.periodo_letivo || '—')}</td>
      <td><span class="badge badge--azul">${escaparHTML(m.disciplina_codigo || '—')}</span></td>
      <td><strong>${escaparHTML(m.disciplina_nome || '—')}</strong></td>
      <td><span class="badge ${statusClass}">${statusLabel}</span></td>
      <td style="text-align:center">${dataFormatada}</td>
      <td><button class="btn btn--outline btn--sm" onclick="baixarComprovante('${m.matricula_id}')">PDF</button></td>
    </tr>`;
  }).join('');
}

function getPeriodoAtual() {
  const now = new Date();
  const year = now.getFullYear();
  const sem = now.getMonth() < 6 ? 1 : 2;
  return `${year}.${sem}`;
}

function getStatusBadgeClass(status) {
  switch (status) {
    case 'confirmada': return 'badge--status-confirmada';
    case 'pendente': return 'badge--status-pendente';
    case 'rejeitada': return 'badge--status-rejeitada';
    case 'cancelada': return 'badge--status-cancelada';
    case 'concluida': return 'badge--status-concluida';
    case 'trancada': return 'badge--status-trancada';
    default: return 'badge--azul';
  }
}

function getStatusLabel(status) {
  switch (status) {
    case 'confirmada': return '✓ Confirmada';
    case 'pendente': return '⏳ Pendente';
    case 'rejeitada': return '✗ Rejeitada';
    case 'cancelada': return '○ Cancelada';
    default: return status;
  }
}

function getStatusLabelFinal(status) {
  switch (status) {
    case 'confirmada': return 'Concluída';
    case 'pendente': return 'Pendente';
    case 'rejeitada': return 'Rejeitada';
    case 'cancelada': return 'Cancelada';
    case 'concluida': return 'Concluída';
    case 'trancada': return 'Trancada';
    default: return status;
  }
}

function renderizarAlertas() {
  const container = document.getElementById('alertas-container');
  if (!container) return;

  const alertas = [];
  const periodoAtual = getPeriodoAtual();

  situacaoAtual.forEach(m => {
    if (m.status === 'pendente') {
      alertas.push({
        tipo: 'pendente',
        titulo: 'Matrícula pendente de aprovação',
        desc: `${m.disciplina_nome} (${m.disciplina_codigo}) — Período ${m.periodo_letivo}. Aguardando análise da coordenação.`,
        acao: { label: 'Ver detalhes', onclick: `verDetalhesMatricula('${m.matricula_id}')` },
        prioridade: 1
      });
    }
    if (m.rematricula_necessaria && m.meses_desde_periodo !== null) {
      const diasRestantes = Math.max(0, (m.dias_antecedencia_rematricula || 15) - (m.meses_desde_periodo * 30));
      alertas.push({
        tipo: 'rematricula',
        titulo: 'Rematrícula necessária',
        desc: `${m.disciplina_nome} (${m.disciplina_codigo}) — Período ${m.periodo_letivo} encerrado. ${diasRestantes > 0 ? `Prazo: ${diasRestantes} dias` : 'Prazo expirado'}.`,
        acao: { label: diasRestantes > 0 ? 'Fazer rematrícula' : 'Contatar coordenação', onclick: diasRestantes > 0 ? `fazerRematricula('${m.disciplina_id}', '${m.periodo_letivo}')` : `contatarCoordenacao('${m.curso_id}')` },
        prioridade: diasRestantes <= 7 ? 0 : 2
      });
    }
    if (m.status === 'rejeitada') {
      alertas.push({
        tipo: 'rejeitada',
        titulo: 'Matrícula rejeitada',
        desc: `${m.disciplina_nome} (${m.disciplina_codigo}) — Período ${m.periodo_letivo}. Consulte a coordenação para saber o motivo.`,
        acao: { label: 'Ver motivo', onclick: `verDetalhesMatricula('${m.matricula_id}')` },
        prioridade: 1
      });
    }
  });

  // Ordenar por prioridade
  alertas.sort((a, b) => a.prioridade - b.prioridade);

  if (!alertas.length) {
    container.innerHTML = '';
    return;
  }

  container.innerHTML = alertas.map(a => `
    <div class="alerta-card alerta-card--${a.tipo}" role="alert">
      <div class="alerta-card__icone" aria-hidden="true">
        ${a.tipo === 'pendente' ? '⏳' : a.tipo === 'rematricula' ? '⚠' : '✗'}
      </div>
      <div class="alerta-card__conteudo">
        <p class="alerta-card__titulo">${a.titulo}</p>
        <p class="alerta-card__desc">${a.desc}</p>
        <div class="alerta-card__meta">
          <span>Período: ${periodoAtual}</span>
        </div>
      </div>
      <div class="alerta-card__acoes">
        <button class="btn btn--primario btn--sm alerta-card__btn" onclick="${a.acao.onclick}">${a.acao.label}</button>
      </div>
    </div>
  `).join('');
}

function renderizarStatusGeral() {
  const container = document.getElementById('status-geral');
  if (!container) return;

  const periodoAtual = getPeriodoAtual();
  const matriculasPeriodo = situacaoAtual.filter(m => m.periodo_letivo === periodoAtual);
  
  const confirmadas = matriculasPeriodo.filter(m => m.status === 'confirmada').length;
  const pendentes = matriculasPeriodo.filter(m => m.status === 'pendente').length;
  const rejeitadas = matriculasPeriodo.filter(m => m.status === 'rejeitada').length;
  const rematriculas = matriculasPeriodo.filter(m => m.rematricula_necessaria && m.meses_desde_periodo !== null).length;

  let statusClass = 'status-geral--ok';
  let icone = '✓';
  let titulo = 'Tudo OK';
  let sub = '';

  if (rejeitadas > 0 || pendentes > 0) {
    statusClass = 'status-geral--bloqueio';
    icone = '⚠';
    titulo = 'Atenção necessária';
    const partes = [];
    if (pendentes) partes.push(`${pendentes} pendente${pendentes > 1 ? 's' : ''}`);
    if (rejeitadas) partes.push(`${rejeitadas} rejeitada${rejeitadas > 1 ? 's' : ''}`);
    sub = partes.join(' • ');
  } else if (rematriculas > 0) {
    statusClass = 'status-geral--atencao';
    icone = '⏰';
    titulo = 'Rematrícula necessária';
    sub = `${rematriculas} disciplina${rematriculas > 1 ? 's' : ''} precisam de rematrícula`;
  } else if (confirmadas > 0) {
    statusClass = 'status-geral--ok';
    icone = '✓';
    titulo = 'Todas as matrículas confirmadas';
    sub = `${confirmadas} matrícula${confirmadas > 1 ? 's' : ''} ativa${confirmadas > 1 ? 's' : ''} no período ${periodoAtual}`;
  } else {
    statusClass = 'status-geral--atencao';
    icone = '○';
    titulo = 'Nenhuma matrícula no período atual';
    sub = 'Faça sua matrícula na aba "Disponíveis" acima';
  }

  container.className = `status-geral ${statusClass}`;
  container.style.display = 'flex';
  container.innerHTML = `
    <div class="status-geral__icone" aria-hidden="true">${icone}</div>
    <div class="status-geral__texto">
      <p class="status-geral__titulo">${titulo}</p>
      <p class="status-geral__sub">${sub}</p>
    </div>
  `;
}

function trocarAbaSituacao(qual) {
  const btnAtual = document.getElementById('aba-atual');
  const btnHist = document.getElementById('aba-historico');
  const painelAtual = document.getElementById('painel-atual');
  const painelHist = document.getElementById('painel-historico');

  if (qual === 'atual') {
    btnAtual.classList.add('aba-btn--ativa');
    btnAtual.setAttribute('aria-selected', 'true');
    btnHist.classList.remove('aba-btn--ativa');
    btnHist.setAttribute('aria-selected', 'false');
    painelAtual.style.display = '';
    painelHist.style.display = 'none';
  } else {
    btnHist.classList.add('aba-btn--ativa');
    btnHist.setAttribute('aria-selected', 'true');
    btnAtual.classList.remove('aba-btn--ativa');
    btnAtual.setAttribute('aria-selected', 'false');
    painelHist.style.display = '';
    painelAtual.style.display = 'none';
  }
}

// Ações dos botões nos alertas/cards
async function fazerRematricula(disciplinaId, periodoAnterior) {
  const { data: { user } } = await supabaseClient.auth.getUser();

  if (!user) {
    // Usuário não logado - abrir login modally em vez de redirect direto
    const loginHtml = `
      <div style="position:fixed; inset:0; background:rgba(0,0,0,0.8); display:flex; align-items:center; justify-content:center; z-index:1000;">
        <div style="background:var(--cor-fundo); padding:32px; border-radius:8px; width:90%; max-width:400px; max-height:80vh; overflow-y:auto;">
          <h2 style="margin:0 0 16px; text-align:center;">Área Restrita</h2>
          <p style="margin:0 0 16px; text-align:center; color:var(--cor-texto-secundario);">Você precisa estar logado para realizar a rematrícula.</p>
          <div style="display:flex; gap:16px; justify-content:center;">
            <a href="login.html" style="flex:1; padding:12px; background:var(--cor-primary); color:white; text-decoration:none; border-radius:4; font-size:16px;">Entrar</a>
            <a href="perfil.html" style="flex:1; padding:12px; border:1px solid var(--cor-borda); border-radius:4; font-size:16px; background:white; text-decoration:none;">Cadastro</a>
          </div>
          <p style="margin:16px 0 0; text-align:center; color:var(--cor-texto-secundario); font-size:12;">Não tem cadastro? <a href="registro.html" style="color:var(--cor-primary);">Registre-se</a></p>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeEnd', loginHtml);
    return;
  }

  const proximo = proximoPeriodo(periodoAnterior);
  if (!proximo) {
    alert('Não foi possível determinar o próximo período');
    return;
  }

  // Verificar se já tem matrícula no próximo período
  const { data: existente } = await supabaseClient
    .from('matriculas')
    .select('id, status')
    .eq('aluno_id', user.id)
    .eq('disciplina_id', disciplinaId)
    .eq('periodo_letivo', proximo)
    .maybeSingle();

  if (existente) {
    if (existente.status === 'confirmada' || existente.status === 'pendente') {
      alert('Você já possui matrícula para esta disciplina no próximo período.');
      return;
    }
  }

  // Redirecionar para página de rematrícula com a disciplina pré-selecionada
  // Usa caminho relativo pois matricula.html e rematricula.html estão na mesma pasta (pages/)
  const url = new URL('rematricula.html', window.location.href);
  url.searchParams.set('rematricula', disciplinaId);
  url.searchParams.set('periodo', proximo);
  window.location.href = url.toString();
}

async function verDetalhesMatricula(matriculaId) {
  const m = situacaoAtual.find(x => x.matricula_id === matriculaId);
  if (!m) return;

  let html = `
    <h4 style="margin:0 0 1rem; color:var(--azul-escuro);">${escaparHTML(m.disciplina_nome)}</h4>
    <div style="display:grid; grid-template-columns: 1fr 1fr; gap:.5rem; font-size:.8rem;">
      <div><strong>Código:</strong> ${escaparHTML(m.disciplina_codigo)}</div>
      <div><strong>Período:</strong> ${escaparHTML(m.periodo_letivo)}</div>
      <div><strong>Curso:</strong> ${escaparHTML(m.curso_nome || '—')}</div>
      <div><strong>Status:</strong> <span class="badge ${getStatusBadgeClass(m.status)}">${getStatusLabel(m.status)}</span></div>
      <div><strong>Solicitado em:</strong> ${m.solicitado_em ? new Date(m.solicitado_em).toLocaleString('pt-BR') : '—'}</div>
    </div>
  `;

  if (m.status === 'rejeitada') {
    html += '<p style="margin-top:1rem; color:var(--vermelho); font-size:.8rem;">Esta matrícula foi rejeitada. Entre em contato com a coordenação do curso para saber o motivo.</p>';
  }

  if (m.rematricula_necessaria) {
    const diasRestantes = Math.max(0, (m.dias_antecedencia_rematricula || 15) - (m.meses_desde_periodo * 30));
    html += `<p style="margin-top:1rem; color:var(--laranja); font-size:.8rem;"><strong>Rematrícula necessária:</strong> O período ${m.periodo_letivo} encerrou. ${diasRestantes > 0 ? `Restam ${diasRestantes} dias para rematricular.` : 'Prazo expirado.'}</p>`;
  }

  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.style.display = 'flex';
  modal.innerHTML = `
    <div class="modal" style="max-width:500px;">
      <div class="modal__header">
        <h3 class="modal__titulo">Detalhes da Matrícula</h3>
        <button class="modal__fechar" onclick="this.closest('.modal-overlay').remove(); document.body.style.overflow=''" aria-label="Fechar">&times;</button>
      </div>
      <div class="modal__body" style="padding:1.25rem;">
        ${html}
      </div>
      <div class="modal__acoes">
        ${m.rematricula_necessaria ? `<button class="btn btn--primario" onclick="fazerRematricula('${m.disciplina_id}', '${m.periodo_letivo}'); this.closest('.modal-overlay').remove();">Fazer Rematrícula</button>` : ''}
        <button class="btn btn--outline" onclick="this.closest('.modal-overlay').remove();">Fechar</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  document.body.style.overflow = 'hidden';
}

async function contatarCoordenacao(cursoId) {
  const { data: user } = await supabaseClient.auth.getUser();
  
  if (user) {
    // Buscar dados do curso e disciplina para preencher o modal
    const { data: curso } = await supabaseClient
      .from('cursos')
      .select('nome, coordenador_id')
      .eq('id', cursoId)
      .single();
    
    // Montar conteúdo preenchido
    const disciplinaInfo = document.querySelector('.alerta-card--rematricula') ?
      document.querySelector('.alerta-card--rematricula').dataset.disciplinaInfo : '';
    
    const assunto = `Dúvida sobre rematrícula - ${curso?.nome || 'Disciplina'} - Período em aberto`;
    
    const mensagem = `Prezados,

Gostaria de entrar em contato referente à minha rematrícula.

Dados do aluno:
- Nome: [NOME DO ALUNO]
- Matrícula: [MATRÍCULA]
- Curso: ${curso?.nome || '—'}
- E-mail: ${user.email || '—'}

Detalhes:
- Disciplina: [NOME DA DISCIPLINA]
- Período atual: [PERIODO ATUAL]
- Problema/duvida: [DESCREVA SUA DÚVIDA AQUI]

Atenciosamente,
[SEU NOME]`;

    const modal = document.createElement('div');
    modal.id = 'modal-contato-coordenacao-overlay';
    modal.style = `
      position:fixed; inset:0; background:rgba(0,0,0,0.6); display:flex; align-items:center; justify-content:center; z-index:1000;
    `;
    modal.innerHTML = `
      <div style="background:var(--cor-fundo); padding:24px; border-radius:8px; width:90%; max-width:500px; max-height:90vh; overflow-y:auto;">
        <h3 style="margin:0 0 1rem; text-align:center;">Contatar Coordenação do Curso</h3>
        <button onclick="document.getElementById('modal-contato-coordenacao-overlay').remove()" style="margin:-24px -24px 16px; padding:8px 16px; float:right; border:none; background:var(--cor-primary); color:white; border-radius:8px; font-size:14px;">×</button>
        <p style="margin:0 0 1rem; color:var(--cor-texto-secundario); font-size:14px; text-align:center;">Para solicitar rematrícula ou esclarecer dúvidas sobre matrícula.</p>

        <div class="campo" style="margin:16px 0 24px;">
          <label class="campo__label" style="display:block; font-size:14px; color:var(--cor-texto);">Assunto <span style="color:var(--cor-vermelho);">*</span></label>
          <input type="text" id="contato-assunto-input" class="campo__input" style="width:100%; padding:12px 16px; border:1px solid var(--cor-borda); border-radius:4px; background:var(--cor-superficial); color:var(--cor-texto); font-size:14px; font-family:inherit;"
            value="${escaparHTML(assunto)}" required>
        </div>

        <div class="campo" style="margin-bottom:24px;">
          <label class="campo__label" style="display:block; font-size:14px; color:var(--cor-texto);">Mensagem <span style="color:var(--cor-vermelho);">*</span></label>
          <textarea id="contato-mensagem-input" class="campo__input" style="width:100%; padding:12px 16px; border:1px solid var(--cor-borda); border-radius:4px; background:var(--cor-superficial); color:var(--cor-texto); font-size:14px; font-family:inherit; min-height:160px; resize:vertical;" required>${escaparHTML(mensagem)}</textarea>
        </div>

        <div style="display:flex; gap:16px; margin-top:24px; justify-content:flex-end;">
          <button type="button" id="btn-enviar-contato" style="flex:1; padding:8px 16px; border:none; background:var(--cor-primary); color:white; border-radius:4px; font-size:14px; cursor:pointer;">Enviar</button>
          <button type="button" onclick="document.getElementById('modal-contato-coordenacao-overlay').remove()" style="flex:1; padding:8px 16px; border:1px solid var(--cor-borda); border-radius:4px; font-size:14px; background:#0043ff; color:#ffffff; cursor:pointer;">Cancelar</button>
        </div>

        <p id="contato-status" style="margin:16px 0 0; color:var(--cor-texto-secundario); font-size:12px; text-align:center;">Enviado para a coordenação do curso. <strong>Prazo de resposta: 3 a 5 dias úteis.</strong></p>
      </div>
    `;
    document.body.insertAdjacentElement('beforeEnd', modal);

    // Enviar mensagem: grava aviso para os superusuários
    document.getElementById('btn-enviar-contato').addEventListener('click', async () => {
      const assuntoFinal = document.getElementById('contato-assunto-input').value.trim();
      const mensagemFinal = document.getElementById('contato-mensagem-input').value.trim();
      const statusEl = document.getElementById('contato-status');
      const btnEnviar = document.getElementById('btn-enviar-contato');

      if (!assuntoFinal || !mensagemFinal) {
        statusEl.innerHTML = '<span style="color:var(--vermelho)">Preencha o assunto e a mensagem antes de enviar.</span>';
        return;
      }

      btnEnviar.disabled = true;
      btnEnviar.textContent = 'Enviando…';

      try {
        const { data: resultado, error } = await supabaseClient
          .rpc('enviar_mensagem_coordenacao', {
            p_assunto: assuntoFinal,
            p_mensagem: mensagemFinal,
            p_curso_id: cursoId || null
          });

        if (error) throw error;
        if (resultado && resultado.sucesso === false) {
          throw new Error(resultado.erro || 'Não foi possível enviar a mensagem');
        }

        statusEl.innerHTML = '<span style="color:var(--verde); font-weight:600;">Mensagem enviada com sucesso, a equipe em breve entrará em contato!</span>';
        // Tentar enviar email para o superusuario cadastrado
        EnviarEmailCoordenacao(assuntoFinal, mensagemFinal, cursoId || null).then(() => {
          setTimeout(() => modal.remove(), 2000);
        }).catch(err => {
          console.error('Erro ao enviar email:', err);
          setTimeout(() => modal.remove(), 2000);
        });
      } catch (err) {
        console.error('Erro ao enviar mensagem:', err);
        statusEl.innerHTML = '<span style="color:var(--vermelho)">Erro ao enviar: ' + escaparHTML(err.message || 'tente novamente') + '</span>';
        btnEnviar.disabled = false;
        btnEnviar.textContent = 'Enviar';
      }
    });
  } else {
    window.location.href = 'login.html';
  }
}

async function EnviarEmailCoordenacao(assunto, mensagem, cursoId) {
  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;

    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('email, nome')
      .eq('id', user.id)
      .single();

    if (!profile?.email) {
      console.log('[EMAIL] Usuário logado sem email cadastrado');
      return;
    }

    // Buscar disciplina pelo curso_id se fornecido
    let DisciplinaInfo = null;
    if (cursoId) {
      const { data: disciplina } = await supabaseClient
        .from('disciplinas')
        .select('nome, codigo, periodo')
        .eq('curso_id', cursoId)
        .single();
      DisciplinaInfo = disciplina;
    }

    // Chamar edge function enviar-alerta-matricula com tipo contato_coordenacao
    const { error } = await supabaseClient.functions.invoke('enviar-alerta-matricula', {
      body: {
        tipo: 'contato_coordenacao',
        disciplina_nome: DisciplinaInfo?.nome || 'Contato geral',
        disciplina_codigo: DisciplinaInfo?.codigo || '',
        periodo: DisciplinaInfo?.periodo || '',
        dias_restantes: '',
        acao_url: window.location.href,
        remetente_nome: profile.nome,
        remetente_email: profile.email,
        remetente_matricula: user.user_metadata?.matricula || '',
        mensagem: mensagem,
        assunto: assunto
      }
    });

    if (error) throw error;
    console.log('[EMAIL] Solicitação de envio de email para coordinacao enviada');
  } catch (err) {
    console.error('Erro ao solicitar email ao coordinador:', err);
  }
}

function baixarComprovante(matriculaId) {
  // TODO: Implementar geração de PDF
  alert('Geração de comprovante em PDF será implementada em breve.');
}