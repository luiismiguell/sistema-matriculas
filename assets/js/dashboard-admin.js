/* ── dashboard-admin.js ── */
initSidebar();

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

async function carregarDados() {
  try {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) {
      window.location.href = 'login.html';
      return;
    }

    // Load user profile for sidebar avatar and role check
    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('nome, url_foto, role')
      .eq('id', user.id)
      .single();

    if (!profile || (profile.role !== 'admin' && profile.role !== 'superusuario')) {
      alert('Acesso restrito a administradores.');
      window.location.href = 'login.html';
      return;
    }

    if (profile) {
      document.getElementById('sidebar-nome').textContent = profile.nome || 'Admin';
      atualizarSidebarAvatar(profile);
      // Badge conforme o papel real (profiles.role)
      const badge = document.getElementById('sidebar-badge');
      if (badge) {
        badge.textContent = profile.role === 'superusuario' ? 'Super' : 'Admin';
        badge.className = profile.role === 'superusuario' ? 'sidebar__badge sidebar__badge--super' : 'sidebar__badge sidebar__badge--admin';
      }
    }

    const { data: cursos, error: cursosError } = await supabaseClient
      .from('cursos')
      .select('id, codigo, nome, duracao_semestres, status')
      .eq('status', 'ativo');

    if (cursosError) throw cursosError;

    document.getElementById('val-cursos').textContent = cursos.length;

    const { data: disciplinas, error: discError } = await supabaseClient
      .from('disciplinas')
      .select('vagas_disponiveis, vagas_totais')
      .eq('status', 'ativa');

    if (discError) throw discError;

    const totalVagas = disciplinas?.reduce((s, d) => s + d.vagas_totais, 0) || 0;
    const totalMatriculados = disciplinas?.reduce((s, d) => s + (d.vagas_totais - d.vagas_disponiveis), 0) || 0;
    const ocupMedia = totalVagas > 0 ? Math.round((totalMatriculados / totalVagas) * 100) : 0;

    document.getElementById('val-alunos').textContent = totalMatriculados;
    document.getElementById('val-ocupacao').textContent = ocupMedia + '%';

    const { count, error: discCountError } = await supabaseClient
      .from('disciplinas')
      .select('id', { count: 'exact' })
      .eq('status', 'ativa');

    document.getElementById('val-disciplinas').textContent = count || disciplinas?.length || 0;

    const corpo = document.getElementById('tabela-resumo');
    corpo.innerHTML = cursos.map(async c => {
      const { data: discCurs } = await supabaseClient
        .from('disciplinas')
        .select('vagas_disponiveis, vagas_totais')
        .eq('curso_id', c.id);

      const cVagas = discCurs?.reduce((s, d) => s + (d.vagas_totais || 0), 0) || 0;
      const cMat = discCurs?.reduce((s, d) => s + (d.vagas_totais - (d.vagas_disponiveis || 0)), 0) || 0;
      const pct = cVagas > 0 ? Math.round((cMat / cVagas) * 100) : 0;
      const cor = corOcupacao(pct);

      return `<tr>
        <td><span class="badge badge--azul">${escaparHTML(c.codigo)}</span></td>
        <td>${escaparHTML(c.nome)}</td>
        <td>${cVagas}</td>
        <td>${cMat}</td>
        <td>
          <div class="barra-mini-wrapper">
            <div class="barra-mini"><div class="barra-mini__fill" style="width:${pct}%;background:${cor}"></div></div>
            <span class="barra-mini__pct" style="color:${cor}">${pct}%</span>
          </div>
        </td>
      </tr>`;
    }).join('');

    const { data: avisos, error: avisosError } = await supabaseClient
      .from('avisos')
      .select('titulo, descricao')
      .eq('ativo', true)
      .limit(3);

    if (!avisosError && avisos && avisos.length > 0) {
      avisosContainer.innerHTML = avisos.map(a => `\
        <div class="aviso" role="status">
          <div class="aviso__icone">!</div>
          <div>
            <p class="aviso__titulo">${a.titulo}</p>
            <p class="aviso__texto">${a.descricao}</p>
          </div>
        </div>
      `).join('');
    } else {
      avisosContainer.innerHTML = avisosFallback;
    }

  } catch (err) {
    console.error(err);
  }
}

carregarDados();