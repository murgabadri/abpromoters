import { createClient } from "npm:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUBLIC_KEY = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
const ORIGIN = "https://murgabadri.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  if (req.headers.get("origin") && req.headers.get("origin") !== ORIGIN) return reply({ error: "Origin not allowed" }, 403);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return reply({ error: "Sign in required." }, 401);

  try {
    const userClient = createClient(URL, PUBLIC_KEY, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return reply({ error: "Invalid session." }, 401);

    const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: staff, error: staffError } = await admin.from("intelligence_staff")
      .select("role,is_active").eq("user_id", userData.user.id).maybeSingle();
    if (staffError || !staff?.is_active || staff.role !== "admin") return reply({ error: "Only an intelligence administrator can invite staff." }, 403);

    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const displayName = String(body.display_name || "").trim().slice(0, 100);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: "Enter a valid staff email address." }, 400);

    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { display_name: displayName },
      redirectTo: "https://murgabadri.github.io/abpromoters/intelligence.html",
    });
    if (inviteError || !invited.user) {
      return reply({ error: inviteError?.message || "Unable to invite this email. If the user already exists, ask the administrator to add the existing Auth user ID to intelligence_staff." }, 400);
    }
    const { error: insertError } = await admin.from("intelligence_staff").upsert({
      user_id: invited.user.id, display_name: displayName || email, role: "staff", is_active: true,
    });
    if (insertError) return reply({ error: "The invitation was sent but staff access could not be registered. Contact the administrator." }, 500);
    return reply({ success: true, message: "Invitation sent and staff access enabled." });
  } catch (e) {
    console.error("staff invite error", e);
    return reply({ error: "Unable to process the staff invitation." }, 400);
  }
});
