/* ── Rematrícula — Lógica de Página ── */

(async () => {
  if (typeof supabaseClient === 'undefined') {
    console.error('supabaseClient não carregado');
    return;
  }

  // ── Estado ──
  let user = null;
  let perfil = null;
  let disciplina = null;
  let periodoAlvo = null;
  let matriculaAlvo = null; // matrícula existente no período alvo

  // ── Utilidades ──
  const $ = id => document.getElementById(id);

  function setValor(id, texto) {
    const el = $(id);
    if (el) el.textContent = texto ?? '—';
  }

  function getPeriodoAtual() {
    const now = new Date();
    return `${now.getFullYear()}.${now.getMonth() < 6 ? 1 : 2}`;
  }

  function proximoPeriodoDe(periodo) {
    if (!periodo || !periodo.match(/^\d{4}\.[12]$/)) return null;
    const [ano, sem] = periodo.split('.').map(Number);
    return sem === 1 ? `${ano}.2` : `${ano + 1}.1`;
  }

  function mostrarFeedback(msg, tipo = 'info') {
    const el = $('alerta-prazo');
    if (!el) return;
    el.innerHTML = msg;
    el.classList.remove('oculto');
    el.classList.add('ativo');
    el.style.borderLeftColor = tipo === 'erro' ? '#dc3545' : tipo === 'sucesso' ? '#28a745' : '#ffc107';
  }

  // ── Modais ──
  function abrirModal(id) {
    [ 'modal-confirmar-rematricula', 'modal-cancelar-matricula', 'modal-contato-coordenacao' ]
      .forEach(mid => $(mid)?.classList.add('oculto'));
    const m = $(id);
    if (m) {
      m.classList.remove('oculto');
      document.body.style.overflow = 'hidden';
    }
  }

  function fecharModais() {
    [ 'modal-confirmar-rematricula', 'modal-cancelar-matricula', 'modal-contato-coordenacao' ]
      .forEach(mid => $(mid)?.classList.add('oculto'));
    document.body.style.overflow = '';
  }

  window.fecharModalConfirmar = fecharModais;
  window.fecharModalCancelar = fecharModais;
  window.fecharModalContato = fecharModais;

  // Fechar modais clicando no overlay
  document.querySelectorAll('.modal-overlay').forEach(ov => {
    ov.addEventListener('click', e => {
      if (e.target === ov) fecharModais();
    });
  });

  // ── Carregar dados ──
  async function carregarDados() {
    const { data: { user: u }, error: authErr } = await supabaseClient.auth.getUser();
    if (authErr || !u) {
      window.location.href = 'login.html';
      return;
    }
    user = u;

    // Perfil do aluno
    const { data: p, error: pErr } = await supabaseClient
      .from('profiles')
      .select('id, nome, email, matricula, cpf, data_nascimento, telefone, curso_id, periodo_letivo')
      .eq('id', user.id)
      .maybeSingle();

    if (pErr || !p) {
      mostrarFeedback('Não foi possível carregar seu perfil. <a href="login.html">Faça login novamente</a>.', 'erro');
      return;
    }
    perfil = p;

    // Parâmetros da URL
    const urlParams = new URLSearchParams(window.location.search);
    const discId = urlParams.get('rematricula');
    periodoAlvo = urlParams.get('periodo');

    if (!discId) {
      mostrarFeedback('Nenhuma disciplina selecionada. <a href="dashboard-aluno.html">Voltar à página inicial</a>.', 'erro');
      return;
    }

    // Disciplina com curso
    const { data: d, error: dErr } = await supabaseClient
      .from('disciplinas')
      .select('id, codigo, nome, periodo, professor, horario, dias_semana, curso_id, vagas_disponiveis, curso (nome)')
      .eq('id', discId)
      .maybeSingle();

    if (dErr || !d) {
      mostrarFeedback('Disciplina não encontrada. <a href="dashboard-aluno.html">Voltar à página inicial</a>.', 'erro');
      return;
    }
    disciplina = d;

    // Período alvo: da URL ou calculado
    if (!periodoAlvo) periodoAlvo = proximoPeriodoDe(disciplina.periodo) || proximoPeriodoDe(getPeriodoAtual());

    // Matrícula existente no período alvo
    const { data: existente } = await supabaseClient
      .from('matriculas')
      .select('id, status, criado_em')
      .eq('aluno_id', user.id)
      .eq('disciplina_id', discId)
      .eq('periodo_letivo', periodoAlvo)
      .maybeSingle();
    matriculaAlvo = existente || null;

    renderizar();
  }

  // ── Renderizar ──
  function renderizar() {
    if (!perfil || !disciplina) return;

    // Banner
    setValor('banner-saudacao', `Olá, ${(perfil.nome || 'Aluno').split(' ')[0]}!`);
    setValor('banner-disciplina', disciplina.nome);

    // Dados da disciplina
    setValor('info-disciplina', disciplina.nome);
    setValor('info-codigo', disciplina.codigo);
    setValor('info-periodo-atual', disciplina.periodo || getPeriodoAtual());
    setValor('info-proximo-periodo', periodoAlvo);
    setValor('info-curso', disciplina.cursos?.nome || perfil.cursos?.nome || '—');
    setValor('info-professor', disciplina.professor || '—');
    setValor('info-horario', [disciplina.dias_semana, disciplina.horario].filter(Boolean).join(' · ') || '—');
    setValor('info-creditos', disciplina.vagas_disponiveis != null ? `${disciplina.vagas_disponiveis} vagas` : '—');

    // Dados do aluno
    setValor('dado-nome', perfil.nome);
    setValor('dado-matricula', perfil.matricula);
    setValor('dado-cpf', perfil.cpf);
    setValor('dado-email', perfil.email);
    setValor('dado-nascimento', perfil.data_nascimento
      ? new Date(perfil.data_nascimento + 'T00:00:00').toLocaleDateString('pt-BR') : '—');
    setValor('dado-telefone', perfil.telefone || '—');

    // Badge de status
    const container = $('status-badge-container');
    if (container) {
      let cls = 'badge--carregando', txt = 'Sem registro';
      if (matriculaAlvo?.status === 'confirmada') { cls = 'badge--ok'; txt = '✓ Rematrícula confirmada'; }
      else if (matriculaAlvo?.status === 'pendente') { cls = 'badge--alerta'; txt = '⏳ Aguardando aprovação'; }
      else if (matriculaAlvo?.status === 'rejeitada') { cls = 'badge--erro'; txt = '✗ Rejeitada'; }
      else if (matriculaAlvo?.status === 'cancelada') { cls = 'badge--alerta'; txt = 'Cancelada'; }
      container.innerHTML = `<span class="badge ${cls}">${txt}</span>`;
    }

    // Estado dos botões
    const btnConfirmar = $('btn-confirmar-rematricula');
    const btnCancelar = $('btn-cancelar-matricula');
    const jaRematriculado = matriculaAlvo && ['confirmada', 'pendente'].includes(matriculaAlvo.status);

    if (jaRematriculado) {
      btnConfirmar.disabled = true;
      btnConfirmar.querySelector('span').textContent = 'Rematrícula já registrada';
      btnCancelar.disabled = false;
    } else {
      btnConfirmar.disabled = false;
      btnConfirmar.querySelector('span').textContent = 'Confirmar Rematrícula';
      btnCancelar.disabled = false;
    }

    // Alerta de prazo
    mostrarFeedback(
      `Você está renovando a matrícula em <strong>${escapar(disciplina.nome)}</strong> para o período <strong>${periodoAlvo}</strong>.`,
      'info'
    );
  }

  function escapar(s) {
    return String(s ?? '').replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ── Confirmar rematrícula ──
  async function executarRematricula() {
    if (!user || !disciplina || !periodoAlvo) return;

    const btn = $('btn-executar-rematricula');
    btn.disabled = true;
    btn.querySelector('.btn__texto')?.classList.add('oculto');
    btn.querySelector('.btn__spinner')?.classList.remove('oculto');

    try {
      const { data: resultado, error } = await supabaseClient
        .rpc('confirmar_matricula_completa', {
          p_aluno_id: user.id,
          p_disciplina_id: disciplina.id,
          p_periodo_letivo: periodoAlvo
        });

      if (error) throw error;
      if (resultado && resultado.sucesso === false) {
        throw new Error(resultado.erro || 'Não foi possível confirmar a rematrícula');
      }

      fecharModais();
      mostrarFeedback(
        '<strong>✓ Rematrícula confirmada!</strong> Sua vaga foi reservada. Redirecionando…', 'sucesso'
      );

      const container = $('status-badge-container');
      if (container) container.innerHTML = '<span class="badge badge--ok">✓ Rematrícula confirmada</span>';

      setTimeout(() => { window.location.href = 'dashboard-aluno.html'; }, 2000);
    } catch (err) {
      console.error('Erro ao confirmar rematrícula:', err);
      mostrarFeedback('Erro: ' + escapar(err.message || 'tente novamente'), 'erro');
      fecharModais();
    } finally {
      btn.disabled = false;
      btn.querySelector('.btn__texto')?.classList.remove('oculto');
      btn.querySelector('.btn__spinner')?.classList.add('oculto');
    }
  }

  // ── Cancelar matrícula ──
  async function executarCancelamento() {
    if (!user || !disciplina) return;

    const motivo = $('cancel-motivo').value;
    const outro = $('cancel-outro')?.value?.trim();
    const motivoFinal = motivo === 'outro' ? (outro || 'Outro') : motivo;

    if (!motivo) {
      mostrarFeedback('Selecione o motivo do cancelamento.', 'erro');
      return;
    }

    const btn = $('btn-executar-cancelamento');
    btn.disabled = true;
    btn.querySelector('.btn__texto')?.classList.add('oculto');
    btn.querySelector('.btn__spinner')?.classList.remove('oculto');

    try {
      if (matriculaAlvo && ['confirmada', 'pendente'].includes(matriculaAlvo.status)) {
        // Cancelar matrícula existente no período alvo
        const { data: resultado, error } = await supabaseClient
          .rpc('cancelar_matricula_aluno', {
            p_matricula_id: matriculaAlvo.id,
            p_motivo: motivoFinal
          });
        if (error) throw error;
        if (resultado && resultado.sucesso === false) {
          throw new Error(resultado.erro || 'Não foi possível cancelar');
        }
      } else {
        // Sem matrícula no período alvo: registrar intenção para a coordenação
        const { data: resultado, error } = await supabaseClient
          .rpc('enviar_mensagem_coordenacao', {
            p_assunto: `Renúncia de rematrícula - ${disciplina.nome} (${disciplina.codigo})`,
            p_mensagem: `Prezados,\n\nInformo que não desejo realizar a rematrícula na disciplina ${disciplina.nome} (${disciplina.codigo}) para o período ${periodoAlvo}.\n\nMatrícula: ${perfil.matricula}\nNome: ${perfil.nome}\nCurso: ${disciplina.cursos?.nome || perfil.cursos?.nome || '—'}\n\nMotivo: ${motivoFinal}\n\nAtenciosamente,\n${perfil.nome}`,
            p_curso_id: disciplina.curso_id || null
          });
        if (error) throw error;
        if (resultado && resultado.sucesso === false) {
          throw new Error(resultado.erro || 'Não foi possível registrar o cancelamento');
        }
      }

      fecharModais();
      mostrarFeedback('<strong>✓ Solicitação registrada.</strong> A coordenação foi notificada. Redirecionando…', 'sucesso');
      setTimeout(() => { window.location.href = 'dashboard-aluno.html'; }, 2000);
    } catch (err) {
      console.error('Erro ao cancelar:', err);
      mostrarFeedback('Erro: ' + escapar(err.message || 'tente novamente'), 'erro');
      fecharModais();
    } finally {
      btn.disabled = false;
      btn.querySelector('.btn__texto')?.classList.remove('oculto');
      btn.querySelector('.btn__spinner')?.classList.add('oculto');
    }
  }

  // ── Contato com coordenação ──
  function abrirModalContato() {
    if (!perfil || !disciplina) return;

    const assunto = `Dúvida sobre rematrícula - ${disciplina.nome} - Período ${periodoAlvo}`;
    const mensagem = `Prezados,

Gostaria de entrar em contato referente à minha rematrícula na disciplina ${disciplina.nome} (código: ${disciplina.codigo}) do curso ${disciplina.cursos?.nome || perfil.cursos?.nome || '—'}.

Período atual: ${disciplina.periodo || getPeriodoAtual()}
Período da rematrícula: ${periodoAlvo}

Minha matrícula: ${perfil.matricula}
Nome: ${perfil.nome}
E-mail: ${perfil.email}

[Descreva sua dúvida aqui — opcional]

Atenciosamente,
${perfil.nome}`;

    const campoAssunto = $('contato-assunto');
    const campoMensagem = $('contato-mensagem');
    if (campoAssunto) campoAssunto.value = assunto;
    if (campoMensagem) campoMensagem.value = mensagem;

    $('contato-disciplina-id').value = disciplina.id;
    $('contato-curso-id').value = disciplina.curso_id || '';
    $('contato-periodo-atual').value = disciplina.periodo || getPeriodoAtual();
    $('contato-proximo-periodo').value = periodoAlvo;

    abrirModal('modal-contato-coordenacao');
  }

  async function enviarContato(e) {
    e.preventDefault();
    if (!perfil) return;

    const assunto = $('contato-assunto').value.trim();
    const mensagem = $('contato-mensagem').value.trim();
    const statusEl = $('contato-status');

    if (!assunto || !mensagem) {
      if (statusEl) statusEl.innerHTML = '<span style="color:#dc3545">Preencha o assunto e a mensagem.</span>';
      return;
    }

    const btnEnviar = $('form-contato-coordenacao').querySelector('.btn--primario');
    btnEnviar.disabled = true;

    try {
      // Criar aviso no painel do superusuario
      const { data: rpcResult, error: rpcError } = await supabaseClient
        .rpc('enviar_mensagem_coordenacao', {
          p_assunto: assunto,
          p_mensagem: mensagem,
          p_curso_id: disciplina?.curso_id || null
        });

      if (rpcError) throw rpcError;

      // Enviar email para os superusuarios
      const { error: fnError } = await supabaseClient.functions.invoke('enviar-alerta-matricula', {
        body: {
          tipo: 'contato_coordenacao',
          disciplina_nome: disciplina?.nome || 'Contato geral',
          disciplina_codigo: disciplina?.codigo || '',
          periodo: disciplina?.periodo || '',
          dias_restantes: '',
          acao_url: window.location.href,
          remetente_nome: perfil?.nome || 'Aluno',
          remetente_email: perfil?.email || '',
          remetente_matricula: user?.user_metadata?.matricula || '',
          mensagem: mensagem,
          assunto: assunto
        }
      });

      if (fnError) throw fnError;

      if (statusEl) {
        statusEl.innerHTML = '<span style="color:#28a745; font-weight:600;">✓ Mensagem enviada! A coordenação será notificada.</span>';
      }
      setTimeout(fecharModais, 1800);
    } catch (err) {
      console.error('Erro ao enviar mensagem:', err);
      if (statusEl) {
        statusEl.innerHTML = '<span style="color:#dc3545">Erro: ' + escapar(err.message) + '</span>';
      }
    } finally {
      btnEnviar.disabled = false;
    }
  }

  // ── Event listeners ──
  $('btn-confirmar-rematricula')?.addEventListener('click', () => {
    $('confirm-disciplina-nome').textContent = disciplina?.nome || '';
    abrirModal('modal-confirmar-rematricula');
  });
  $('btn-executar-rematricula')?.addEventListener('click', executarRematricula);

  $('btn-cancelar-matricula')?.addEventListener('click', () => {
    $('cancel-disciplina-nome').textContent = disciplina?.nome || '';
    abrirModal('modal-cancelar-matricula');
  });
  $('btn-executar-cancelamento')?.addEventListener('click', executarCancelamento);

  $('cancel-motivo')?.addEventListener('change', e => {
    const container = $('cancel-outro-container');
    if (container) container.style.display = e.target.value === 'outro' ? 'block' : 'none';
  });

  $('btn-contatar-coordenacao')?.addEventListener('click', abrirModalContato);
  $('form-contato-coordenacao')?.addEventListener('submit', enviarContato);

  // ── Inicializar ──
  await carregarDados();
})();
