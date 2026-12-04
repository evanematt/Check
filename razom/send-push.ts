// Supabase Edge Function «send-push».
// Надсилає натівку (заголовок + текст) на всі телефони другої людини.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // Хто надсилає: перевіряємо токен входу.
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u, error: ue } = await admin.auth.getUser(token);
  if (ue || !u?.user) return json({ error: "unauthorized" }, 401);

  let title = "", body = "";
  try {
    const b = await req.json();
    title = String(b.title || "").trim().slice(0, 80);
    body = String(b.body || "").trim().slice(0, 300);
  } catch { /* порожнє тіло */ }
  if (!title) return json({ error: "title" }, 400);

  webpush.setVapidDetails(
    Deno.env.get("VAPID_SUBJECT") || "mailto:razom@example.com",
    Deno.env.get("VAPID_PUBLIC_KEY")!,
    Deno.env.get("VAPID_PRIVATE_KEY")!,
  );

  const { data: subs, error } = await admin.from("push_subs").select("endpoint, sub").neq("user_id", u.user.id);
  if (error) return json({ error: error.message }, 500);

  const payload = JSON.stringify({ title, body });
  let sent = 0;
  for (const s of subs || []) {
    try {
      await webpush.sendNotification(s.sub, payload, { TTL: 60 * 60 * 24 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from("push_subs").delete().eq("endpoint", s.endpoint);
    }
  }
  return json({ sent, devices: (subs || []).length });
});
