// Edge Function: cria (ou redefine a senha de) um usuário de motorista.
//
// Por que existe: criar usuário no Supabase Auth exige a service_role key,
// que NUNCA pode ir para o frontend. Esta função roda no servidor do
// Supabase, confere se quem chamou é ADM e só então cria o usuário.
//
// Deploy:  supabase functions deploy create-driver-user
// (as variáveis SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY
//  já existem automaticamente no ambiente das Edge Functions)
//
// Login do motorista: o ADM escolhe um "usuário" (ex.: joao.silva) e o
// sistema mapeia para o e-mail interno joao.silva@checklist.local no
// Supabase Auth. O motorista nunca precisa saber disso: ele digita só
// o usuário e a senha na tela de login.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  // 1) Identifica quem chamou, pelo JWT enviado pelo frontend
  const authHeader = req.headers.get("Authorization") ?? "";
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: { user }, error: userError } = await caller.auth.getUser();
  if (userError || !user) return json({ error: "Não autenticado." }, 401);

  const admin = createClient(url, serviceKey);

  // 2) Só ADM pode criar usuário de motorista
  const { data: profile } = await admin
    .from("profiles").select("role").eq("id", user.id).single();
  if (!profile || profile.role !== "admin") {
    return json({ error: "Apenas o ADM pode criar usuários." }, 403);
  }

  const body = await req.json().catch(() => ({}));
  const action = body.action ?? "create";
  const name = String(body.name ?? "").trim();
  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const phone = body.phone ? String(body.phone) : null;

  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    return json({ error: "Usuário inválido: use letras minúsculas, números, ponto, hífen ou underline (3 a 30 caracteres)." }, 400);
  }
  if (password.length < 6) {
    return json({ error: "A senha precisa ter pelo menos 6 caracteres." }, 400);
  }
  const email = `${username}@checklist.local`;

  // Redefinir senha de um motorista existente
  if (action === "reset_password") {
    const { data: driver } = await admin
      .from("drivers").select("id, auth_user_id").eq("username", username).single();
    if (!driver?.auth_user_id) return json({ error: "Motorista não encontrado." }, 404);
    const { error } = await admin.auth.admin.updateUserById(driver.auth_user_id, { password });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, message: "Senha redefinida." });
  }

  if (!name) return json({ error: "Informe o nome do motorista." }, 400);

  // 3) Cria o usuário no Auth (e-mail já confirmado)
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name, username, role: "driver" },
  });
  if (createError) {
    const msg = createError.message.toLowerCase().includes("already")
      ? "Já existe um usuário com esse login."
      : createError.message;
    return json({ error: msg }, 400);
  }

  // 4) Cadastro do motorista + perfil de acesso
  const { data: driver, error: driverError } = await admin
    .from("drivers")
    .insert({ name, username, email, phone, auth_user_id: created.user.id })
    .select().single();
  if (driverError) {
    await admin.auth.admin.deleteUser(created.user.id);
    return json({ error: driverError.message }, 400);
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: created.user.id,
    role: "driver",
    name,
    username,
    driver_id: driver.id,
  });
  if (profileError) {
    await admin.from("drivers").delete().eq("id", driver.id);
    await admin.auth.admin.deleteUser(created.user.id);
    return json({ error: profileError.message }, 400);
  }

  return json({ ok: true, driver });
});
