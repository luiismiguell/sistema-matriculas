/* ── gestao-cursos.js ── */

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

let cursos = [];
let cursosFiltrados = [];
let coordenadores = [];
let paginaAtual = 1;
const ITENS_POR_PAGINA = 10;

function formatarStatus(s) { return s === 'ativo' ? 'Ativo' : 'Inativo'; }
function classeStatus(s) { return s === 'ativo' ? 'badge--verde' : 'badge--vermelho'; }
function formatarModalidade(m) {
  const map = { presencial: 'Presencial', ead: 'EAD', hibrido: 'Híbrido' };
  return map[m] || m;
}
function formatarTurno(t) {
  const map = { matutino: 'Matutino', noturno: 'Noturno', integral: 'Integral' };
  return map[t] || t;
}

async function carregarCursos() {
  const { data, error } = await supabaseClient.from('cursos').select('*').order('nome');
  if (error) {
    console.error('Erro ao carregar cursos:', error);
    return [];
  }
  return data || [];
}

async function carregarCoordenadores() {
  const { data, error } = await supabaseClient
    .from('profiles')
    .select('id, nome, email, role')
    .in('role', ['professor', 'admin', 'superusuario'])
    .order('nome');
  if (error) {
    console.error('Erro ao carregar coordenadores:', error);
    coordenadores = [];
  } else {
    coordenadores = (data || []).map(p => ({ auth_id: p.id, nome_completo: p.nome || p.email }));
  }
  const select = document.getElementById('curso-coordenador');
  if (select) {
    select.innerHTML = '<option value="">Nenhum</option>' + coordenadores.map(c => `<option value="${c.auth_id}">${escaparHTML(c.nome_completo)}</option>`).join('');
  }
}

function getNomeCoordenador(id) {
  if (!id) return '—';
  const c = coordenadores.find(x => x.auth_id === id);
  return c ? c.nome_completo : '—';
}

async function carregarVagasDisciplinas(cursoId) {
  const campo = document.getElementById('campo-vagas-disciplinas');
  const lista = document.getElementById('lista-vagas-disciplinas');
  if (!campo || !lista) return;
  lista.innerHTML = '';
  if (!cursoId) {
    campo.classList.remove('oculto');
    lista.innerHTML = '<p class="vagas-disciplinas__vazio">Salve o curso para configurar as vagas das disciplinas.</p>';
    return;
  }
  const { data, error } = await supabaseClient
    .from('disciplinas')
    .select('id, codigo, nome, vagas_totais, vagas_disponiveis')
    .eq('curso_id', cursoId)
    .order('nome');
  campo.classList.remove('oculto');
  if (error) {
    console.error('Erro ao carregar disciplinas do curso:', error);
    lista.innerHTML = '<p class="vagas-disciplinas__vazio">Erro ao carregar as disciplinas do curso.</p>';
    return;
  }
  if (!data || data.length === 0) {
    lista.innerHTML = '<p class="vagas-disciplinas__vazio">Este curso ainda não possui disciplinas. Crie-as em "Gestão de Disciplinas" e elas aparecerão aqui para edição de vagas.</p>';
    return;
  }
  lista.innerHTML = data.map(d => `
    <div class="vagas-disciplina">
      <div class="vagas-disciplina__info">
        <span class="badge badge--azul">${escaparHTML(d.codigo)}</span>
        <span class="vagas-disciplina__nome" title="${escaparHTML(d.nome)}">${escaparHTML(d.nome)}</span>
      </div>
      <label class="vagas-disciplina__campo">
        Vagas
        <input class="campo__input vagas-disciplina__input" type="number" min="0"
          value="${d.vagas_totais ?? 0}"
          data-disciplina-id="${d.id}"
          data-total-atual="${d.vagas_totais ?? 0}"
          data-disp-atual="${d.vagas_disponiveis ?? 0}" />
      </label>
    </div>
  `).join('');
}

async function salvarVagasDisciplinas() {
  const lista = document.getElementById('lista-vagas-disciplinas');
  if (!lista) return;
  const inputs = [...lista.querySelectorAll('input[data-disciplina-id]')];
  for (const input of inputs) {
    const novoTotal = parseInt(input.value, 10);
    if (isNaN(novoTotal) || novoTotal < 0) continue;
    const totalAtual = parseInt(input.dataset.totalAtual, 10);
    const dispAtual = parseInt(input.dataset.dispAtual, 10);
    if (novoTotal === totalAtual) continue;
    const novaDisp = Math.max(0, (dispAtual || 0) + (novoTotal - totalAtual));
    const { error } = await supabaseClient
      .from('disciplinas')
      .update({ vagas_totais: novoTotal, vagas_disponiveis: novaDisp })
      .eq('id', input.dataset.disciplinaId);
    if (error) {
      console.error('Erro ao atualizar vagas da disciplina:', error);
      exibirFeedback('msg-gestao-cursos', 'Erro ao atualizar vagas de uma disciplina: ' + error.message, 'erro');
    }
  }
}

function renderizarTabela() {
  const corpo = document.getElementById('tabela-cursos');
  if (!corpo) return;
  
  const inicio = (paginaAtual - 1) * ITENS_POR_PAGINA;
  const fim = inicio + ITENS_POR_PAGINA;
  const pagina = cursosFiltrados.slice(inicio, fim);
  
  corpo.innerHTML = pagina.map(c => `<tr>
    <td><span class="badge badge--azul">${escaparHTML(c.codigo)}</span></td>
    <td>${escaparHTML(c.nome)}</td>
    <td>${escaparHTML(c.categoria)}</td>
    <td>${formatarModalidade(c.modalidade)}</td>
    <td>${formatarTurno(c.turno)}</td>
    <td>${c.duracao_semestres || 2} sem</td>
    <td>${c.carga_horaria_total ? c.carga_horaria_total + 'h' : '—'}</td>
    <td>${getNomeCoordenador(c.coordenador_id)}</td>
    <td><span class="badge ${classeStatus(c.status)}">${formatarStatus(c.status)}</span></td>
    <td>
      ${c.edital_url ? `<a href="${c.edital_url}" target="_blank" class="btn-acao btn-acao--edital" title="Ver Edital"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg></a>` : ''}
      <button class="btn-acao btn-acao--editar" data-id="${c.id}" title="Editar"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.21 2.21 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></button>
      <button class="btn-acao btn-acao--duplicar" data-id="${c.id}" title="Duplicar"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>
      <button class="btn-acao btn-acao--excluir" data-id="${c.id}" title="Excluir"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
    </td>
  </tr>`).join('');

  document.querySelectorAll('.btn-acao--editar').forEach(btn => {
    btn.addEventListener('click', () => abrirModal(btn.dataset.id));
  });
  document.querySelectorAll('.btn-acao--duplicar').forEach(btn => {
    btn.addEventListener('click', () => duplicarCurso(btn.dataset.id));
  });
  document.querySelectorAll('.btn-acao--excluir').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('Excluir este curso?')) return;
      const { error } = await supabaseClient.from('cursos').delete().eq('id', btn.dataset.id);
      if (!error) {
        cursos = cursos.filter(c => c.id !== btn.dataset.id);
        aplicarFiltros();
      }
    });
  });

  renderizarPaginacao();
}

function renderizarPaginacao() {
  const totalPaginas = Math.ceil(cursosFiltrados.length / ITENS_POR_PAGINA);
  const container = document.getElementById('paginacao-cursos');
  if (!container) return;
  
  if (totalPaginas <= 1) {
    container.innerHTML = '';
    return;
  }
  
  let html = '';
  html += `<button class="btn btn--outline btn--sm" ${paginaAtual === 1 ? 'disabled' : ''} data-pagina="${paginaAtual - 1}">‹ Anterior</button>`;
  html += `<span class="paginacao-info">Página ${paginaAtual} de ${totalPaginas} (${cursosFiltrados.length} cursos)</span>`;
  html += `<button class="btn btn--outline btn--sm" ${paginaAtual === totalPaginas ? 'disabled' : ''} data-pagina="${paginaAtual + 1}">Próxima ›</button>`;
  container.innerHTML = html;
  
  container.querySelectorAll('[data-pagina]').forEach(btn => {
    btn.addEventListener('click', () => {
      paginaAtual = parseInt(btn.dataset.pagina);
      renderizarTabela();
    });
  });
}

function aplicarFiltros() {
  const termo = document.getElementById('busca-curso')?.value.toLowerCase() || '';
  const status = document.getElementById('filtro-status')?.value || '';
  const categoria = document.getElementById('filtro-categoria')?.value || '';
  const modalidade = document.getElementById('filtro-modalidade')?.value || '';
  const turno = document.getElementById('filtro-turno')?.value || '';
  
  cursosFiltrados = cursos.filter(c => {
    const matchTermo = !termo || c.nome.toLowerCase().includes(termo) || c.codigo.toLowerCase().includes(termo);
    const matchStatus = !status || c.status === status;
    const matchCategoria = !categoria || c.categoria === categoria;
    const matchModalidade = !modalidade || c.modalidade === modalidade;
    const matchTurno = !turno || c.turno === turno;
    return matchTermo && matchStatus && matchCategoria && matchModalidade && matchTurno;
  });
  
  paginaAtual = 1;
  renderizarTabela();
}

function exportarCSV() {
  if (cursosFiltrados.length === 0) {
    exibirFeedback('msg-gestao-cursos', 'Nenhum dado para exportar', 'aviso');
    return;
  }
  const headers = ['Código', 'Nome', 'Categoria', 'Modalidade', 'Turno', 'Duração (sem)', 'Carga Horária (h)', 'Coordenador', 'Status', 'Edital'];
  const rows = cursosFiltrados.map(c => [
    c.codigo,
    c.nome,
    c.categoria,
    formatarModalidade(c.modalidade),
    formatarTurno(c.turno),
    c.duracao_semestres,
    c.carga_horaria_total || '',
    getNomeCoordenador(c.coordenador_id),
    formatarStatus(c.status),
    c.edital_url || ''
  ]);
  const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `cursos_${new Date().toISOString().slice(0,10)}.csv`;
  link.click();
}

async function duplicarCurso(id) {
  const original = cursos.find(c => c.id === id);
  if (!original) return;
  
  const novoNome = `${original.nome} (Cópia)`;
  const payload = {
    codigo: gerarCodigoCurso(novoNome),
    nome: novoNome,
    categoria: original.categoria,
    modalidade: original.modalidade,
    turno: original.turno,
    carga_horaria_total: original.carga_horaria_total,
    coordenador_id: original.coordenador_id,
    descricao_breve: original.descricao_breve,
    pre_requisitos: original.pre_requisitos,
    duracao_semestres: original.duracao_semestres,
    status: 'inativo',
    edital_url: null
  };
  
  const { error } = await supabaseClient.from('cursos').insert(payload);
  if (!error) {
    cursos = await carregarCursos();
    aplicarFiltros();
    exibirFeedback('msg-gestao-cursos', 'Curso duplicado com sucesso', 'sucesso');
  } else {
    exibirFeedback('msg-gestao-cursos', 'Erro ao duplicar: ' + error.message, 'erro');
  }
}

async function abrirModal(id = null) {
  const curso = id ? cursos.find(c => c.id === id) : null;
  document.getElementById('modal-titulo').textContent = curso ? 'Editar Curso' : 'Novo Curso';
  document.getElementById('curso-id').value = curso?.id || '';
  document.getElementById('curso-nome').value = curso?.nome || '';
  document.getElementById('curso-categoria').value = curso?.categoria || 'Graduação';
  document.getElementById('curso-duracao').value = curso?.duracao_semestres || 8;
  document.getElementById('curso-modalidade').value = curso?.modalidade || '';
  document.getElementById('curso-turno').value = curso?.turno || '';
  document.getElementById('curso-carga').value = curso?.carga_horaria_total || '';
  document.getElementById('curso-coordenador').value = curso?.coordenador_id || '';
  document.getElementById('curso-descricao').value = curso?.descricao_breve || '';
  document.getElementById('curso-pre-requisitos').value = curso?.pre_requisitos || '';
  const statusCheckbox = document.getElementById('curso-status');
  statusCheckbox.checked = curso?.status === 'ativo';
  atualizarToggleLabel(statusCheckbox);
  document.getElementById('curso-edital').value = '';
  document.getElementById('modal-overlay').classList.remove('oculto');
  carregarVagasDisciplinas(curso?.id || null);
}

function atualizarToggleLabel(checkbox) {
  const label = checkbox.parentElement?.querySelector('.toggle__label');
  if (label) {
    label.textContent = checkbox.checked ? 'Ativo' : 'Inativo';
  }
}

function gerarCodigoCurso(nome) {
  const limpo = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z]/g, '').toUpperCase();
  const prefixo = (limpo.substring(0, 3) || 'CUR').padEnd(3, 'X');
  const random = Math.floor(100 + Math.random() * 900);
  return `${prefixo}${random}`;
}

function fecharModal() {
  document.getElementById('modal-overlay').classList.add('oculto');
  document.getElementById('form-curso').reset();
}

document.getElementById('btn-novo-curso')?.addEventListener('click', () => abrirModal());
document.getElementById('modal-fechar')?.addEventListener('click', fecharModal);
document.getElementById('btn-cancelar')?.addEventListener('click', fecharModal);
document.getElementById('modal-overlay')?.addEventListener('click', e => {
  if (e.target === e.currentTarget) fecharModal();
});

document.getElementById('curso-status')?.addEventListener('change', (e) => {
  atualizarToggleLabel(e.target);
});

// Filtros
['busca-curso', 'filtro-status', 'filtro-categoria', 'filtro-modalidade', 'filtro-turno'].forEach(id => {
  document.getElementById(id)?.addEventListener('input', aplicarFiltros);
  document.getElementById(id)?.addEventListener('change', aplicarFiltros);
});

document.getElementById('btn-exportar-csv')?.addEventListener('click', exportarCSV);

document.getElementById('form-curso')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.querySelector('#form-curso button[type="submit"]');
  const id = document.getElementById('curso-id').value;
  const nome = document.getElementById('curso-nome').value.trim();
  const categoria = document.getElementById('curso-categoria').value.trim();
  const modalidade = document.getElementById('curso-modalidade').value;
  const turno = document.getElementById('curso-turno').value;
  const carga = parseInt(document.getElementById('curso-carga').value, 10) || null;
  const coordenador = document.getElementById('curso-coordenador').value || null;
  const descricao = document.getElementById('curso-descricao').value.trim();
  const preRequisitos = document.getElementById('curso-pre-requisitos').value.trim();
  const duracao = parseInt(document.getElementById('curso-duracao').value, 10);
  const status = document.getElementById('curso-status').checked ? 'ativo' : 'inativo';
  const editalFile = document.getElementById('curso-edital').files[0];

  if (!nome || !categoria || !modalidade || !turno) return;

  setCarregando(btn, true);
  let editalUrl = null;

  // Upload edital if provided
  if (editalFile) {
    const fileExt = editalFile.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const { data: uploadData, error: uploadError } = await supabaseClient.storage
      .from('editais')
      .upload(fileName, editalFile, { contentType: 'application/pdf' });
    
    if (uploadError) {
      setCarregando(btn, false);
      exibirFeedback('msg-gestao-cursos', 'Erro ao enviar edital: ' + uploadError.message, 'erro');
      return;
    }
    
    const { data: { publicUrl } } = supabaseClient.storage.from('editais').getPublicUrl(uploadData.path);
    editalUrl = publicUrl;
  }

  // Check for duplicate code on new course
  if (!id) {
    const codigoGerado = gerarCodigoCurso(nome);
    const { data: existente } = await supabaseClient.from('cursos').select('id').eq('codigo', codigoGerado).single();
    if (existente) {
      setCarregando(btn, false);
      exibirFeedback('msg-gestao-cursos', 'Código gerado já existe. Tente novamente.', 'erro');
      return;
    }
  }

  let error;
  if (id) {
    const cursoAtual = cursos.find(c => c.id === id);
    const payload = {
      codigo: cursoAtual?.codigo || gerarCodigoCurso(nome),
      nome,
      categoria,
      modalidade,
      turno,
      carga_horaria_total: carga,
      coordenador_id: coordenador,
      descricao_breve: descricao || null,
      pre_requisitos: preRequisitos || null,
      duracao_semestres: duracao,
      status,
      edital_url: editalUrl || cursoAtual?.edital_url || null
    };
    ({ error } = await supabaseClient.from('cursos').update(payload).eq('id', id));
  } else {
    const payload = {
      codigo: gerarCodigoCurso(nome),
      nome,
      categoria,
      modalidade,
      turno,
      carga_horaria_total: carga,
      coordenador_id: coordenador,
      descricao_breve: descricao || null,
      pre_requisitos: preRequisitos || null,
      duracao_semestres: duracao,
      status,
      edital_url: editalUrl
    };
    ({ error } = await supabaseClient.from('cursos').insert(payload));
  }
  setCarregando(btn, false);

  if (!error) {
    if (id) await salvarVagasDisciplinas();
    fecharModal();
    cursos = await carregarCursos();
    aplicarFiltros();
  } else {
    exibirFeedback('msg-gestao-cursos', error.message || 'Erro ao salvar curso', 'erro');
  }
});

if (typeof supabaseClient === 'undefined') {
  console.warn('supabaseClient não carregado');
}

async function initGestaoCursos() {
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
          { href: 'dashboard-superusuario.html', label: 'Painel Global', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'gestao-cursos.html', label: 'Cursos e Vagas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>', active: true },
          { href: 'reporte-matricula.html', label: 'BI e Relatórios', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>' },
          { href: 'perfil.html', label: 'Meu Perfil', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' },
          { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>' }
        ];

      } else if (profile.role === 'funcionario') {
        links = [
          { href: 'dashboard-funcionario.html', label: 'Início', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'gestao-cursos.html', label: 'Gestão de Cursos', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>', active: true },
          { href: 'gestao-disciplinas.html', label: 'Gestão de Disciplinas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>' },
          { href: 'reporte-matricula.html', label: 'Relatórios BI', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>' },
          { href: 'perfil.html', label: 'Meu Perfil', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>' }
        ];
      } else { // admin
        links = [
          { href: 'dashboard-admin.html', label: 'Painel', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>' },
          { href: 'gestao-cursos.html', label: 'Cursos e Carreiras', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>', active: true },
          { href: 'gestao-disciplinas.html', label: 'Disciplinas', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>' },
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

    await carregarCoordenadores();
    cursos = await carregarCursos();
    cursosFiltrados = [...cursos];
    
    // Populate categoria filter
    const categorias = [...new Set(cursos.map(c => c.categoria).filter(Boolean))].sort();
    const filtroCategoria = document.getElementById('filtro-categoria');
    if (filtroCategoria) {
      filtroCategoria.innerHTML = '<option value="">Todas</option>' + categorias.map(cat => `<option value="${escaparHTML(cat)}">${escaparHTML(cat)}</option>`).join('');
    }
    
    renderizarTabela();
  } catch (err) {
    console.error('Erro ao inicializar gestão de cursos:', err);
  }
}

initGestaoCursos().catch(err => console.error('Erro ao inicializar gestão de cursos:', err));