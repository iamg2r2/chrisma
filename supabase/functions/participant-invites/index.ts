import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
async function digest(value: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}
function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return hex(bytes).toUpperCase().match(/.{1,4}/g)!.join("-");
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  let body: { action?: string; invites?: { display_name: string }[]; code?: string; email?: string; password?: string };
  try { body = await req.json(); } catch { return reply({ error: "Invalid JSON" }, 400); }
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  if (body.action === "register") {
    const code = (body.code ?? "").trim().toUpperCase();
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    if (!/^[A-F0-9]{4}(-[A-F0-9]{4}){3}$/.test(code) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10) {
      return reply({ error: "Enter a valid invite code, email, and password (at least 10 characters)." }, 400);
    }
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password, email_confirm: false, user_metadata: { chrisma_invite_registration: true },
    });
    if (createError || !created.user) return reply({ error: createError?.message ?? "Could not create account." }, 400);
    const { error } = await admin.rpc("chrisma_claim_invite", {
      p_code_hash: await digest(code), p_auth_user_id: created.user.id,
    });
    if (error) {
      await admin.auth.admin.deleteUser(created.user.id);
      return reply({ error: "That invitation is invalid, expired, or already used." }, 400);
    }
    const { error: mailError } = await admin.auth.admin.generateLink({
      type: "signup", email, password, options: { redirectTo: Deno.env.get("APP_SITE_URL") ?? undefined },
    });
    // Supabase Auth confirmation delivery is configured in the project; account remains unverified until link/OTP completion.
    if (mailError) return reply({ registered: true, verification_required: true, message: "Account created. Request a verification email from the sign-in screen." });
    return reply({ registered: true, verification_required: true, message: "Check your email to verify your Chrisma account." });
  }

  if (body.action === "create_invites") {
    if (!token) return reply({ error: "Sign in as an operator first." }, 401);
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: authError } = await auth.auth.getUser(token);
    if (authError || !userData.user) return reply({ error: "Invalid session." }, 401);
    const names = body.invites ?? [];
    if (!Array.isArray(names) || names.length < 1 || names.length > 100) return reply({ error: "Provide 1–100 participant names." }, 400);
    const generated = names.map((item) => ({ display_name: (item.display_name ?? "").trim(), code: newCode() }));
    if (generated.some((item) => !item.display_name || item.display_name.length > 100)) return reply({ error: "Each name must be 1–100 characters." }, 400);
    const { error } = await admin.rpc("chrisma_create_invited_participants", {
      p_actor_user_id: userData.user.id,
      p_invites: await Promise.all(generated.map(async (item) => ({
        display_name: item.display_name, code_hash: await digest(item.code),
      }))),
    });
    if (error) return reply({ error: error.message }, 403);
    return reply({ invites: generated.map(({ display_name, code }) => ({ display_name, code })) });
  }
  return reply({ error: "Unknown action." }, 400);
});
