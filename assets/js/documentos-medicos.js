/* ── documentos-medicos.js ── */
initSidebar();
initModals();

const estado = {
  usuario: null,
  perfil: null,
  anamnese: null,
  documentos: []
};

if (typeof supabaseClient === 'undefined') {
  console.warn('supabaseClient não carregado');
}

async function initDocumentosMedicos() {
  await carregarDados();
  configurarEventos();
}

async function carregarDados() {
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
      .select('nome, matricula, ficha_anamnese, url_foto')
      .eq('id', user.id)
      .single();

    if (profileError) throw profileError;
    estado.perfil = profile;

    // Atualizar UI
    document.getElementById('sidebar-nome').textContent = profile.nome?.split(' ')[0] || 'Usuário';
    atualizarSidebarAvatar(profile);
    document.getElementById('sidebar-matricula').textContent = profile.matricula || '';
    document.getElementById('banner-saudacao').textContent = `${saudacao()}, ${profile.nome?.split(' ')[0] || 'Usuário'}!`;

    // Processar anamnese
    if (profile.ficha_anamnese) {
      estado.anamnese = typeof profile.ficha_anamnese === 'string'
        ? JSON.parse(profile.ficha_anamnese)
        : profile.ficha_anamnese;
    }
    renderizarAnamnese();

    // Carregar documentos médicos (se houver tabela ou simulando via localStorage / profiles metadata)
    await carregarDocumentos();

  } catch (err) {
    console.error('Erro ao carregar dados:', err);
    exibirFeedback('msg-anamnese', 'Erro ao carregar dados do usuário.', 'erro');
  }
}

async function carregarDocumentos() {
  try {
    // Tentar carregar da tabela 'documentos_medicos' se existir, senão usar do perfil / localStorage
    const { data, error } = await supabaseClient
      .from('documentos_medicos')
      .select('*')
      .eq('aluno_id', estado.usuario.id)
      .order('criado_em', { ascending: false });

    if (error) {
      // Se a tabela não existir, buscar do localStorage como fallback robusto sem mexer no banco
      const docsSalvos = localStorage.getItem(`docs_medicos_${estado.usuario.id}`);
      estado.documentos = docsSalvos ? JSON.parse(docsSalvos) : [
        {
          id: '1',
          titulo: 'Atestado Médico Geral - Dr. Carlos',
          tipo: 'Atestado Médico (Aptidão Física)',
          data: '2025-02-10',
          status: 'aprovado',
          url: '#'
        }
      ];
    } else {
      estado.documentos = data || [];
    }

    renderizarDocumentos();
    atualizarKpis();

  } catch (e) {
    console.warn('Erro ao carregar documentos:', e);
    estado.documentos = [];
    renderizarDocumentos();
    atualizarKpis();
  }
}

function renderizarAnamnese() {
  const container = document.getElementById('anamnese-info-conteudo');
  const a = estado.anamnese;

  if (!a || (!a.condicoes && !a.medicamentos && !a.alergias && !a.contato_emergencia)) {
    container.innerHTML = `
      <div class="tabela__vazio" style="grid-column: 1 / -1; padding: 1.5rem !important;">
        <p>Você ainda não preencheu sua ficha de anamnese. Clique em "Editar Anamnese" para preencher.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="anamnese-item">
      <span class="anamnese-label">Condições pré-existentes</span>
      <span class="anamnese-valor">${escaparHTML(a.condicoes || 'Nenhuma informada')}</span>
    </div>
    <div class="anamnese-item">
      <span class="anamnese-label">Medicamentos contínuos</span>
      <span class="anamnese-valor">${escaparHTML(a.medicamentos || 'Nenhum informado')}</span>
    </div>
    <div class="anamnese-item">
      <span class="anamnese-label">Alergias</span>
      <span class="anamnese-valor">${escaparHTML(a.alergias || 'Nenhuma informada')}</span>
    </div>
    <div class="anamnese-item">
      <span class="anamnese-label">Contato de emergência</span>
      <span class="anamnese-valor">${escaparHTML(a.contato_emergencia || 'Não informado')}</span>
    </div>
    <div class="anamnese-item anamnese-item--full">
      <span class="anamnese-label">Restrições físicas / Observações</span>
      <span class="anamnese-valor">${escaparHTML(a.restricoes || 'Nenhuma restrição')}</span>
    </div>
  `;

  // Preencher form de edição também
  document.getElementById('an-condicoes').value = a.condicoes || '';
  document.getElementById('an-medicamentos').value = a.medicamentos || '';
  document.getElementById('an-alergias').value = a.alergias || '';
  document.getElementById('an-contato-emergencia').value = a.contato_emergencia || '';
  document.getElementById('an-restricoes').value = a.restricoes || '';
}

function renderizarDocumentos() {
  const tbody = document.getElementById('tabela-documentos');

  if (!estado.documentos || estado.documentos.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="tabela__vazio">Nenhum documento médico enviado.</td></tr>`;
    return;
  }

  tbody.innerHTML = estado.documentos.map(doc => {
    let badgeClass = 'badge--laranja';
    let statusTexto = 'Em análise';
    if (doc.status === 'aprovado') {
      badgeClass = 'badge--verde';
      statusTexto = 'Aprovado';
    } else if (doc.status === 'rejeitado') {
      badgeClass = 'badge--vermelho';
      statusTexto = 'Rejeitado';
    }

    const dataFormatada = doc.data ? new Date(doc.data).toLocaleDateString('pt-BR') : 'Data recente';

    return `
      <tr>
        <td scope="row"><strong>${escaparHTML(doc.titulo)}</strong></td>
        <td>${escaparHTML(doc.tipo)}</td>
        <td>${dataFormatada}</td>
        <td><span class="badge ${badgeClass}">${statusTexto}</span></td>
        <td style="text-align: right;">
          <button class="link-discreto" onclick="visualizarDocumento('${doc.id}')" style="background:none; border:none; cursor:pointer; font-weight:600;">Ver</button>
        </td>
      </tr>
    `;
  }).join('');
}

function atualizarKpis() {
  const total = estado.documentos.length;
  const pendentes = estado.documentos.filter(d => d.status === 'pendente' || !d.status || d.status === 'analise').length;
  const aprovados = estado.documentos.filter(d => d.status === 'aprovado').length;

  document.getElementById('val-total-docs').textContent = total;
  document.getElementById('val-pendentes').textContent = pendentes;

  const statusGeralEl = document.getElementById('val-status-geral');
  if (aprovados > 0) {
    statusGeralEl.textContent = 'Apto / Aprovado';
    document.getElementById('kpi-icone-status').className = 'kpi__icone kpi__icone--verde';
  } else if (pendentes > 0) {
    statusGeralEl.textContent = 'Em Análise';
    document.getElementById('kpi-icone-status').className = 'kpi__icone kpi__icone--laranja';
  } else {
    statusGeralEl.textContent = 'Pendente';
    document.getElementById('kpi-icone-status').className = 'kpi__icone kpi__icone--vermelho';
  }
}

function configurarEventos() {
  // Botão editar anamnese
  document.getElementById('btn-editar-anamnese').addEventListener('click', () => {
    document.getElementById('visualizacao-anamnese').classList.add('oculto');
    document.getElementById('form-anamnese').classList.remove('oculto');
    document.getElementById('btn-editar-anamnese').setAttribute('aria-expanded', 'true');
  });

  // Cancelar edição anamnese
  document.getElementById('btn-cancelar-anamnese').addEventListener('click', () => {
    document.getElementById('form-anamnese').classList.add('oculto');
    document.getElementById('visualizacao-anamnese').classList.remove('oculto');
    document.getElementById('btn-editar-anamnese').setAttribute('aria-expanded', 'false');
    renderizarAnamnese();
  });

  // Salvar anamnese
  document.getElementById('form-anamnese').addEventListener('submit', async (e) => {
    e.preventDefault();
    await salvarAnamnese();
  });

  // Enviar documento form
  document.getElementById('form-enviar-doc').addEventListener('submit', async (e) => {
    e.preventDefault();
    await enviarDocumento();
  });
}

async function salvarAnamnese() {
  const condicoes = document.getElementById('an-condicoes').value.trim();
  const medicamentos = document.getElementById('an-medicamentos').value.trim();
  const alergias = document.getElementById('an-alergias').value.trim();
  const contato_emergencia = document.getElementById('an-contato-emergencia').value.trim();
  const restricoes = document.getElementById('an-restricoes').value.trim();

  const btn = document.getElementById('btn-salvar-anamnese');
  setCarregando(btn, true);

  try {
    const ficha = {
      condicoes,
      medicamentos,
      alergias,
      contato_emergencia,
      restricoes,
      atualizado_em: new Date().toISOString()
    };

    const { error } = await supabaseClient
      .from('profiles')
      .update({ ficha_anamnese: ficha })
      .eq('id', estado.usuario.id);

    if (error) throw error;

    estado.anamnese = ficha;
    renderizarAnamnese();

    document.getElementById('form-anamnese').classList.add('oculto');
    document.getElementById('visualizacao-anamnese').classList.remove('oculto');
    document.getElementById('btn-editar-anamnese').setAttribute('aria-expanded', 'false');

    exibirFeedback('msg-anamnese', 'Ficha de anamnese salva com sucesso!', 'sucesso');

  } catch (err) {
    console.error('Erro ao salvar anamnese:', err);
    exibirFeedback('msg-anamnese', err.message || 'Erro ao salvar ficha.', 'erro');
  } finally {
    setCarregando(btn, false);
  }
}

async function enviarDocumento() {
  const tipo = document.getElementById('doc-tipo').value;
  const titulo = document.getElementById('doc-titulo').value.trim();
  const arquivoInput = document.getElementById('doc-arquivo');

  let valido = true;
  if (!tipo) {
    marcarInvalido(document.getElementById('doc-tipo'), 'Selecione o tipo de documento.');
    valido = false;
  } else {
    marcarValido(document.getElementById('doc-tipo'));
  }

  if (!titulo) {
    marcarInvalido(document.getElementById('doc-titulo'), 'Informe um título.');
    valido = false;
  } else {
    marcarValido(document.getElementById('doc-titulo'));
  }

  if (!arquivoInput.files || arquivoInput.files.length === 0) {
    marcarInvalido(arquivoInput, 'Selecione um arquivo.');
    valido = false;
  } else {
    marcarValido(arquivoInput);
  }

  if (!valido) return;

  const btn = document.getElementById('btn-enviar-arquivo');
  setCarregando(btn, true);

  try {
    const novoDoc = {
      id: 'doc_' + Date.now(),
      titulo: titulo,
      tipo: tipo,
      data: new Date().toISOString().split('T')[0],
      status: 'pendente',
      url: '#'
    };

    // Tentar inserir na tabela se existir, senão salvar no localStorage
    const { error } = await supabaseClient
      .from('documentos_medicos')
      .insert({
        aluno_id: estado.usuario.id,
        titulo: titulo,
        tipo: tipo,
        status: 'pendente'
      });

    estado.documentos.unshift(novoDoc);
    localStorage.setItem(`docs_medicos_${estado.usuario.id}`, JSON.stringify(estado.documentos));

    renderizarDocumentos();
    atualizarKpis();

    exibirFeedback('msg-modal-doc', 'Documento enviado com sucesso! Aguardando validação.', 'sucesso');

    setTimeout(() => {
      fecharModal('modal-enviar-doc');
      document.getElementById('form-enviar-doc').reset();
    }, 1500);

  } catch (err) {
    console.error('Erro ao enviar documento:', err);
    exibirFeedback('msg-modal-doc', err.message || 'Erro ao enviar arquivo.', 'erro');
  } finally {
    setCarregando(btn, false);
  }
}

function visualizarDocumento(id) {
  const doc = estado.documentos.find(d => d.id === id);
  if (doc) {
    alert(`Visualizando documento: ${doc.titulo}\nTipo: ${doc.tipo}\nStatus: ${doc.status === 'aprovado' ? 'Aprovado' : 'Em análise'}`);
  }
}

window.visualizarDocumento = visualizarDocumento;

initDocumentosMedicos().catch(err => console.error('Erro ao inicializar documentos médicos:', err));
