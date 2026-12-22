import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return respond({ error: "POST required" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) {
    return respond({ error: "Server configuration incomplete" }, 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return respond({ error: "Authentication required" }, 401);

  const authClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Invalid session" }, 401);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: { action?: string; target_participant_id?: string };
  try { body = await req.json(); } catch { return respond({ error: "Invalid JSON" }, 400); }

  const actorId = authData.user.id;
  let result;
  let error;

  switch (body.action) {
    case "status":
      ({ data: result, error } = await admin.rpc("chrisma_assignment_status", {
        p_actor_user_id: actorId,
      }));
      break;
    case "candidates":
      ({ data: result, error } = await admin.rpc("chrisma_assignment_candidates", {
        p_actor_user_id: actorId,
      }));
      break;
    case "choose":
      if (!body.target_participant_id) return respond({ error: "A target is required" }, 400);
      ({ data: result, error } = await admin.rpc("chrisma_choose_person", {
        p_actor_user_id: actorId,
        p_target_participant_id: body.target_participant_id,
      }));
      break;
    case "start":
      ({ data: result, error } = await admin.rpc("chrisma_start_assignments", {
        p_actor_user_id: actorId,
      }));
      break;
    default:
      return respond({ error: "Unknown action" }, 400);
  }

  if (error) {
    const message = error.message ?? "Request failed";
    const status = /not authorized|authentication|required|not registered/i.test(message) ? 403 : 400;
    return respond({ error: message }, status);
  }
  return respond({ data: result });
});
