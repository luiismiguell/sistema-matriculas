import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.16";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Envia email real via SMTP (Gmail). Requer secrets SMTP_USER e SMTP_PASS
// (a mesma conta Gmail configurada no Auth SMTP do dashboard).
// Se nao configurado, apenas registra no log (fallback).
async function sendEmailViaSmtp(
  to: string,
  subject: string,
  html: string,
  replyTo?: string
): Promise<{ sent: boolean; error?: string }> {
  const user = Deno.env.get("SMTP_USER");
  const pass = Deno.env.get("SMTP_PASS");
  if (!user || !pass) {
    console.log(`[EMAIL] SMTP_USER/SMTP_PASS nao configurados - email NAO enviado (apenas log). To: ${to}`);
    return { sent: false, error: "SMTP not configured" };
  }

  const host = Deno.env.get("SMTP_HOST") || "smtp.gmail.com";
  const port = Number(Deno.env.get("SMTP_PORT") || "465");

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    const from = Deno.env.get("EMAIL_FROM") || `Portal Vivência <${user}>`;
    await transporter.sendMail({ from, to, subject, html, replyTo });
    console.log(`[EMAIL] Email enviado com sucesso para ${to}`);
    return { sent: true };
  } catch (err) {
    console.error(`[EMAIL] Erro SMTP ao enviar para ${to}:`, err);
    return { sent: false, error: String(err) };
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get user from JWT
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Token de autenticação obrigatório" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const body = await req.json();
    const { tipo, disciplina_nome, disciplina_codigo, periodo, dias_restantes, acao_url, mensagem, assunto } = body;

    // Get requesting user profile - fonte única de verdade para remetente
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("email, nome, matricula")
      .eq("id", user.id)
      .single();

    if (profileError || !profile?.email) {
      return new Response(JSON.stringify({ error: "User email not found" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ===== CONTATO COM COORDENACAO: email vai para o(s) superusuario(s) =====
    if (tipo === "contato_coordenacao") {
      // Validar dados recebidos
      const { disciplina_nome, disciplina_codigo, periodo, mensagem, assunto } = body;
      if (!mensagem || !assunto) {
        return new Response(JSON.stringify({ error: "Mensagem e assunto são obrigatórios" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const { data: supers, error: supersError } = await supabase
        .from("profiles")
        .select("email, nome")
        .eq("role", "superusuario");

      if (supersError || !supers || supers.length === 0) {
        return new Response(JSON.stringify({ error: "Nenhum superusuario encontrado no sistema" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Fonte única de verdade: perfil autenticado (não confia no frontend)
      const remNome = profile.nome || "Aluno";
      const remEmail = profile.email;
      const remMatricula = profile.matricula || "";
      const msgAssunto = assunto || "Contato do aluno";
      const msgCorpo = mensagem || "(sem mensagem)";

      const subject = `Contato de aluno: ${msgAssunto}`;
      const html = `
        <h2 style="color:#1e3a8a;">Nova mensagem de aluno — Portal Vivência</h2>
        <table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px;">
          <tr><td style="padding:6px 12px 6px 0;font-weight:bold;">Aluno:</td><td>${remNome}</td></tr>
          ${remMatricula ? `<tr><td style="padding:6px 12px 6px 0;font-weight:bold;">Matrícula:</td><td>${remMatricula}</td></tr>` : ""}
          <tr><td style="padding:6px 12px 6px 0;font-weight:bold;">Email:</td><td>${remEmail}</td></tr>
          <tr><td style="padding:6px 12px 6px 0;font-weight:bold;">Assunto:</td><td>${msgAssunto}</td></tr>
        </table>
        <div style="margin:16px 0;padding:16px;background:#f3f4f6;border-left:4px solid #1e3a8a;border-radius:6px;font-family:Arial,sans-serif;font-size:14px;white-space:pre-wrap;">${msgCorpo}</div>
        <p style="font-family:Arial,sans-serif;font-size:13px;">Responda diretamente para <a href="mailto:${remEmail}">${remEmail}</a>.</p>
        <hr style="margin:24px 0;">
        <p style="color:#6b7280;font-size:12px;font-family:Arial,sans-serif;">Este é um e-mail automático do Portal Vivência. A mensagem também está disponível no dashboard do superusuário.</p>
      `;

      // Envia email real para cada superusuario (o aviso no dashboard ja foi criado pela RPC enviar_mensagem_coordenacao)
      const results: Array<{ email: string; sent: boolean; error?: string }> = [];
      for (const sup of supers) {
        if (!sup.email) continue;
        const result = await sendEmailViaSmtp(sup.email, subject, html, remEmail);
        results.push({ email: sup.email, ...result });
      }

      console.log(`[CONTATO] Solicitacao de ${remNome} processada. Resultados:`, JSON.stringify(results));

      return new Response(JSON.stringify({ success: true, message: "Contato processado", email_results: results }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ===== TIPOS EXISTENTES: alertas para o proprio aluno =====
    let subject = "";
    let html = "";

    switch (tipo) {
      case "matricula_pendente":
        subject = `Matrícula pendente: ${disciplina_nome} (${disciplina_codigo})`;
        html = `
          <h2>Olá, ${profile.nome}</h2>
          <p>Sua matrícula em <strong>${disciplina_nome}</strong> (${disciplina_codigo}) está <span style="color: #d97706;"><strong>pendente de aprovação</strong></span>.</p>
          <p>Período: ${periodo}</p>
          <p>A coordenação está analisando sua solicitação. Você será notificado assim que houver uma decisão.</p>
          <p><a href="${acao_url}" style="background: #1e3a8a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Ver detalhes</a></p>
          <hr style="margin: 24px 0;">
          <p style="color: #6b7280; font-size: 12px;">Este é um e-mail automático do Portal Vivência. Não responda a esta mensagem.</p>
        `;
        break;

      case "matricula_rejeitada":
        subject = `Matrícula rejeitada: ${disciplina_nome} (${disciplina_codigo})`;
        html = `
          <h2>Olá, ${profile.nome}</h2>
          <p>Sua matrícula em <strong>${disciplina_nome}</strong> (${disciplina_codigo}) foi <span style="color: #dc2626;"><strong>rejeitada</strong></span>.</p>
          <p>Período: ${periodo}</p>
          <p>Motivo: Consulte a coordenação do curso para mais detalhes.</p>
          <p><a href="${acao_url}" style="background: #dc2626; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Ver detalhes</a></p>
          <hr style="margin: 24px 0;">
          <p style="color: #6b7280; font-size: 12px;">Este é um e-mail automático do Portal Vivência. Não responda a esta mensagem.</p>
        `;
        break;

      case "rematricula_necessaria":
        subject = `Rematrícula necessária: ${disciplina_nome} (${disciplina_codigo})`;
        html = `
          <h2>Olá, ${profile.nome}</h2>
          <p>O período <strong>${periodo}</strong> está se encerrando e você precisa fazer a <strong>rematrícula</strong> para continuar cursando <strong>${disciplina_nome}</strong> (${disciplina_codigo}).</p>
          <p style="color: #d97706;"><strong>Prazo: ${dias_restantes} dias</strong></p>
          <p>Faça sua rematrícula agora para garantir sua vaga no próximo período.</p>
          <p><a href="${acao_url}" style="background: #1e3a8a; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Fazer rematrícula agora</a></p>
          <hr style="margin: 24px 0;">
          <p style="color: #6b7280; font-size: 12px;">Este é um e-mail automático do Portal Vivência. Não responda a esta mensagem.</p>
        `;
        break;

      default:
        return new Response(JSON.stringify({ error: "Invalid tipo" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Tenta envio real via SMTP; sem SMTP_USER/SMTP_PASS, apenas registra no log
    const emailResult = await sendEmailViaSmtp(profile.email, subject, html);

    // Store notification in database for in-app display
    const { error: notifError } = await supabase
      .from("avisos")
      .insert({
        titulo: subject,
        descricao: html.replace(/<[^>]*>/g, '').substring(0, 500),
        destinatario_role: "aluno",
        ativo: true,
      });

    if (notifError) {
      console.error("Error storing notification:", notifError);
    }

    return new Response(JSON.stringify({ success: true, message: "Alert sent", email_sent: emailResult.sent }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });

  } catch (err) {
    console.error("Error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});