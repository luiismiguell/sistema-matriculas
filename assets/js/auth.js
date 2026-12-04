/* ── auth.js ──
   Autenticação: login, cadastro, recuperação de senha, redefinição, callback OAuth/email
   Integra validações brasileiras (CPF, RG, CEP, idade) via validacoes.js
*/

import { validarCPF, formatarCPF, validarRG, formatarRG, validarDataNascimento, buscarCEP, formatarCEP, validarTelefone, formatarTelefone, gerarMatricula, validarFormularioCadastro } from './validacoes.js';

/* ── Força da senha (reutilizável) ── */
function initForcaSenha(inputId, barraId, containerId) {
  const input = document.getElementById(inputId);
  const barra = document.getElementById(barraId);
  const container = document.getElementById(containerId) || document.querySelector('.forca-senha');
  if (!input || !barra || !container) return;
  input.addEventListener('input', () => {
    const v = input.value;
    let p = 0;
    if (v.length >= 8) p++;
    if (/[A-Z]/.test(v)) p++;
    if (/[0-9]/.test(v)) p++;
    if (/[^A-Za-z0-9]/.test(v)) p++;
    barra.style.width = ['0%', '25%', '50%', '75%', '100%'][p];
    barra.style.background = ['transparent', '#ef4444', '#f59e0b', '#3b82f6', '#10b981'][p];
    container.setAttribute('aria-valuenow', p * 25);
  });
}

/* ── Carregar cursos no select ── */
async function carregarCursosNoSelect() {
  const select = document.getElementById('cad-curso');
  if (!select) return;
  try {
    const { data: cursos, error } = await supabaseClient
      .from('cursos')
      .select('id, nome, codigo')
      .eq('status', 'ativo')
      .order('nome');
    if (error) throw error;
    if (cursos && cursos.length > 0) {
      select.innerHTML = '<option value="">Selecione seu curso</option>' +
        cursos.map(c => `<option value="${c.id}">${escaparHTML(c.nome)} (${escaparHTML(c.codigo)})</option>`).join('');
    }
  } catch (err) {
    console.error('Erro ao carregar cursos:', err);
  }
}

/* ── LOGIN E MAGIC LINK ── */
const formLogin = document.getElementById('form-login');
if (formLogin) {
  formLogin.addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('login-email');
    const senha = document.getElementById('login-senha');
    const btn = document.getElementById('btn-login');
    const ok = validarCampo(email, 'Informe seu e-mail.') &
      validarEmail(email) &
      validarCampo(senha, 'Informe sua senha.');
    if (!ok) {
      const primeiroInvalido = formLogin.querySelector('[aria-invalid="true"]');
      if (primeiroInvalido) primeiroInvalido.focus();
      return;
    }
    setCarregando(btn, true);
    try {
      const { error } = await supabaseClient.auth.signInWithPassword({
        email: email.value.trim(),
        password: senha.value
      });
      if (error) throw error;
      const { data: { user } } = await supabaseClient.auth.getUser();
      if (user) {
        const { data: profile } = await supabaseClient.from('profiles').select('role').eq('id', user.id).single();
        const role = user.user_metadata?.role || profile?.role || 'aluno';
        if (role === 'superusuario') window.location.href = 'dashboard-superusuario.html';
        else if (role === 'funcionario') window.location.href = 'dashboard-funcionario.html';
        else if (role === 'professor') window.location.href = 'dashboard-professor.html';
        else window.location.href = 'dashboard-aluno.html';
      }
    } catch (err) {
      exibirFeedback('msg-login', err.message || 'Erro ao realizar login.', 'erro');
    } finally {
      setCarregando(btn, false);
    }
  });

  // Botão Magic Link (login sem senha)
  const btnMagic = document.getElementById('btn-magic-link');
  btnMagic?.addEventListener('click', async () => {
    const email = document.getElementById('login-email');
    if (!validarCampo(email, 'Informe seu e-mail.') || !validarEmail(email)) {
      marcarInvalido(email, 'Informe um e-mail válido para receber o link');
      return;
    }

    setCarregando(btnMagic, true);
    try {
      const { error } = await supabaseClient.auth.signInWithOtp({
        email: email.value.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/pages/auth-callback.html`
        }
      });
      if (error) throw error;
      exibirFeedback('msg-login', 'Link mágico enviado! Verifique sua caixa de entrada e clique no link para entrar.', 'sucesso');
    } catch (err) {
      exibirFeedback('msg-login', err.message || 'Erro ao enviar link mágico.', 'erro');
    } finally {
      setCarregando(btnMagic, false);
    }
  });
}

/* ── RECUPERAR SENHA (solicitar link) ── */
const formRecuperar = document.getElementById('form-recuperar');
if (formRecuperar) {
  formRecuperar.addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('recuperar-email');
    const btn = document.getElementById('btn-recuperar');
    if (!validarCampo(email, 'Informe seu e-mail.') | !validarEmail(email)) {
      if (!validarEmail(email)) marcarInvalido(email, 'E-mail inválido');
      return;
    }
    setCarregando(btn, true);
    try {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email.value.trim(), {
        redirectTo: `${window.location.origin}/pages/redefinir-senha.html`
      });
      if (error) throw error;
      exibirFeedback('msg-recuperar', 'Link de redefinição enviado! Verifique seu e-mail (incluindo spam).', 'sucesso');
      formRecuperar.reset();
    } catch (err) {
      exibirFeedback('msg-recuperar', err.message || 'Erro ao enviar link.', 'erro');
    } finally {
      setCarregando(btn, false);
    }
  });
}

/* ── REDEFINIR SENHA (com token da URL) ── */
const formReset = document.getElementById('form-reset');
if (formReset) {
  initForcaSenha('reset-senha', 'barra-forca-reset', 'forca-senha-reset');
  formReset.addEventListener('submit', async e => {
    e.preventDefault();
    const senha = document.getElementById('reset-senha');
    const confirmar = document.getElementById('reset-confirmar');
    const btn = document.getElementById('btn-reset');

    let ok = true;
    if (!validarCampo(senha, 'Crie uma nova senha.')) ok = false;
    else if (senha.value.length < 8) { marcarInvalido(senha, 'Mínimo 8 caracteres.'); ok = false; }
    else marcarValido(senha);

    if (senha.value !== confirmar.value) { marcarInvalido(confirmar, 'As senhas não coincidem.'); ok = false; }
    else marcarValido(confirmar);

    if (!ok) return;

    setCarregando(btn, true);
    try {
      const { error } = await supabaseClient.auth.updateUser({ password: senha.value });
      if (error) throw error;
      exibirFeedback('msg-reset', 'Senha alterada com sucesso! Redirecionando...', 'sucesso');
      setTimeout(() => window.location.href = 'login.html', 1500);
    } catch (err) {
      exibirFeedback('msg-reset', err.message || 'Erro ao alterar senha.', 'erro');
    } finally {
      setCarregando(btn, false);
    }
  });
}

/* ── CALLBACK DE AUTENTICAÇÃO (verificação email / reset senha / OAuth) ── */
async function processarCallback() {
  const msg = document.getElementById('msg-callback');
  const sub = document.getElementById('callback-sub');
  const btnLogin = document.getElementById('btn-login-callback');
  const btnDash = document.getElementById('btn-dashboard-callback');

  try {
    const { data: { session }, error } = await supabaseClient.auth.getSession();
    if (error) throw error;

    if (session) {
      const { data: profile } = await supabaseClient.from('profiles').select('role, nome').eq('id', session.user.id).single();
      const role = session.user.user_metadata?.role || profile?.role || 'aluno';
      const nome = profile?.nome || session.user.email?.split('@')[0] || 'Usuário';

      if (window.location.pathname.includes('auth-callback')) {
        msg.textContent = `Bem-vindo, ${nome}! Acesso confirmado.`;
        msg.className = 'feedback sucesso';
        sub.textContent = 'Redirecionando para seu painel...';
        btnDash.style.display = 'inline-flex';
        btnDash.onclick = () => {
          if (role === 'superusuario') window.location.href = 'dashboard-superusuario.html';
          else if (role === 'funcionario') window.location.href = 'dashboard-funcionario.html';
          else if (role === 'professor') window.location.href = 'dashboard-professor.html';
          else window.location.href = 'dashboard-aluno.html';
        };
        setTimeout(() => btnDash.click(), 2000);
      }
    } else {
      throw new Error('Sessão não estabelecida');
    }
  } catch (err) {
    msg.textContent = `Erro: ${err.message}. Tente fazer login novamente.`;
    msg.className = 'feedback erro';
    sub.textContent = 'Não foi possível validar automaticamente.';
    btnLogin.style.display = 'inline-flex';
  }
}

/* ── CADASTRO SIMPLIFICADO (apenas nome, email, senha) ── */
const formCadastro = document.getElementById('form-cadastro');
if (formCadastro) {
  initForcaSenha('cad-senha', 'barra-forca', 'forca-senha');

  formCadastro.addEventListener('submit', async e => {
    e.preventDefault();
    const nome      = document.getElementById('cad-nome');
    const email     = document.getElementById('cad-email');
    const senha     = document.getElementById('cad-senha');
    const confirmar = document.getElementById('cad-confirmar');
    const btn       = document.getElementById('btn-cadastro');

    let ok = validarCampo(nome,  'Informe seu nome.') &
             validarCampo(email, 'Informe seu e-mail.') &
             validarEmail(email) &
             validarCampo(senha, 'Crie uma senha.');

    if (senha.value.length < 8) {
      marcarInvalido(senha, 'Mínimo 8 caracteres.');
      ok = false;
    } else {
      marcarValido(senha);
    }
    if (senha.value !== confirmar.value) {
      marcarInvalido(confirmar, 'As senhas não coincidem.');
      ok = false;
    } else {
      marcarValido(confirmar);
    }
    if (!ok) {
      const primeiroInvalido = formCadastro.querySelector('[aria-invalid="true"]');
      if (primeiroInvalido) primeiroInvalido.focus();
      return;
    }

    setCarregando(btn, true);
    try {
      const { error } = await supabaseClient.auth.signUp({
        email: email.value.trim(),
        password: senha.value,
        options: {
          data: {
            nome: nome.value.trim(),
            role: 'aluno',
            matricula: 'MAT-' + Math.floor(Math.random() * 90000 + 10000)
          }
        }
      });
      if (error) throw error;
      exibirFeedback('msg-cadastro', 'Cadastro concluído! Verifique seu e-mail para confirmação.', 'sucesso');
      formCadastro.reset();
      const barraForca = document.getElementById('barra-forca');
      if (barraForca) barraForca.style.width = '0';
      const forcaContainer = document.querySelector('.forca-senha');
      if (forcaContainer) forcaContainer.setAttribute('aria-valuenow', 0);
    } catch (err) {
      exibirFeedback('msg-cadastro', err.message || 'Erro ao criar conta.', 'erro');
    } finally {
      setCarregando(btn, false);
    }
  });
}

/* Inicializações por página */
if (document.getElementById('cad-curso')) carregarCursosNoSelect();
if (document.getElementById('callback-titulo')) processarCallback();