import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Roles permitidas para criação via esta função
const ALLOWED_ROLES_FOR_CREATION = ["aluno", "professor"] as const;
const ADMIN_ROLES = ["funcionario", "superusuario"] as const;

type UserRole = "aluno" | "professor" | "funcionario" | "superusuario";

function isValidRole(role: string): role is UserRole {
  return ["aluno", "professor", "funcionario", "superusuario"].includes(role);
}

function canCreateRole(requesterRole: UserRole, targetRole: UserRole): boolean {
  // Superusuario pode criar qualquer role
  if (requesterRole === "superusuario") return true;
  // Funcionario pode criar apenas aluno e professor
  if (requesterRole === "funcionario") return ["aluno", "professor"].includes(targetRole);
  // Aluno e professor não podem criar usuários
  return false;
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // Only allow POST
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Método não permitido" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Autenticação: exigir JWT válido
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Token de autenticação obrigatório" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const token = authHeader.replace("Bearer ", "");

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Validar token e obter usuário solicitante
    const { data: { user: requester }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !requester) {
      return new Response(JSON.stringify({ error: "Token inválido ou expirado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Buscar perfil do solicitante para verificar role
    const { data: requesterProfile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", requester.id)
      .single();

    if (profileError || !requesterProfile) {
      return new Response(JSON.stringify({ error: "Perfil do solicitante não encontrado" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const requesterRole = requesterProfile.role as UserRole;

    // Apenas roles administrativos podem criar usuários
    if (!ADMIN_ROLES.includes(requesterRole)) {
      return new Response(JSON.stringify({ error: "Acesso negado: apenas administradores podem criar usuários" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { email, password, nome, telefone, role } = await req.json();

    if (!email || !password || !nome || !role) {
      return new Response(JSON.stringify({ error: "Campos obrigatórios: email, password, nome, role" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!isValidRole(role)) {
      return new Response(JSON.stringify({ error: "Role inválida" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verificar se o solicitante pode criar o role solicitado
    const targetRole = role as UserRole;
    if (!canCreateRole(requesterRole, targetRole)) {
      return new Response(JSON.stringify({ error: `Seu papel (${requesterRole}) não permite criar usuários com role '${targetRole}'` }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    // Verificar se usuário já existe no Auth
    const { data: existingUsers } = await supabaseAdmin.auth.admin.listUsers();
    const existingUser = existingUsers.users.find(u => u.email === email);

    if (existingUser) {
      // Verificar se já tem perfil
      const { data: existingProfile } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("id", existingUser.id)
        .single();

      if (existingProfile) {
        return new Response(JSON.stringify({ error: "Usuário com este e-mail já existe" }), {
          status: 409,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      // Usuário existe no Auth mas não tem perfil - criar perfil
      const { error: profileError } = await supabaseAdmin
        .from("profiles")
        .insert({
          id: existingUser.id,
          nome,
          email,
          telefone: telefone || null,
          role: targetRole,
        });

      if (profileError) {
        return new Response(JSON.stringify({ error: profileError.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ user: existingUser, message: "Perfil criado para usuário existente" }), {
        status: 201,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1. Criar usuário no Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nome, telefone, role: targetRole },
    });

    if (authError) {
      return new Response(JSON.stringify({ error: authError.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = authData.user.id;

    // 2. Inserir perfil
    const { error: profileError } = await supabaseAdmin
      .from("profiles")
      .insert({
        id: userId,
        nome,
        email,
        telefone: telefone || null,
        role: targetRole,
      });

    if (profileError) {
      // Rollback: deletar usuário auth se falhar perfil
      await supabaseAdmin.auth.admin.deleteUser(userId);
      return new Response(JSON.stringify({ error: profileError.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ user: authData.user, message: "Usuário criado com sucesso" }), {
      status: 201,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || "Erro interno" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});