import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALLOWED_ORIGIN = "https://murgabadri.github.io";
const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const allowedTypes = new Set(["plots", "houses", "flats", "villas", "commercial", "rentals", "farm_lands", "agricultural_lands"]);
const allowedLocations = new Set(["Chengalpattu", "Chennai", "Kanchipuram", "Oragadam", "Tindivanam"]);
const allowedTimelines = new Set(["Immediately", "Within 1 month", "Within 3 months", "Within 6 months", "More than 6 months", "Just exploring"]);
const allowedChannels = new Set(["website", "facebook_lead", "instagram_lead", "youtube", "referral", "whatsapp", "partner", "other"]);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "Origin not allowed" }, 403);

  try {
    const raw = await req.text();
    if (raw.length > 15000) return json({ error: "Request too large" }, 413);
    const body = JSON.parse(raw);

    // Quietly discard honeypot submissions without exposing filtering rules.
    if (typeof body.website_url === "string" && body.website_url.trim()) {
      return json({ success: true, message: "Your requirement has been received." });
    }

    const full_name = String(body.full_name || "").trim().slice(0, 100);
    const phone = String(body.phone || "").trim().slice(0, 25);
    const email = String(body.email || "").trim().slice(0, 160) || null;
    const property_types = Array.isArray(body.property_types)
      ? body.property_types.filter((v: unknown) => typeof v === "string" && allowedTypes.has(v)).slice(0, 8)
      : [];
    const locations = Array.isArray(body.locations)
      ? body.locations.filter((v: unknown) => typeof v === "string" && allowedLocations.has(v)).slice(0, 10)
      : [];
    const budget_min = body.budget_min === "" || body.budget_min == null ? null : Number(body.budget_min);
    const budget_max = body.budget_max === "" || body.budget_max == null ? null : Number(body.budget_max);
    const area_min = body.area_min === "" || body.area_min == null ? null : Number(body.area_min);
    const area_max = body.area_max === "" || body.area_max == null ? null : Number(body.area_max);
    const purchase_timeline = allowedTimelines.has(body.purchase_timeline) ? body.purchase_timeline : null;
    const source_channel = allowedChannels.has(body.source_channel) ? body.source_channel : "website";
    const consent = body.consent === true;
    const notes = String(body.notes || "").trim().slice(0, 1500) || null;

    if (full_name.length < 2) return json({ error: "Please enter your name." }, 400);
    if (!/^\+?[0-9][0-9 ()-]{7,22}$/.test(phone)) return json({ error: "Please enter a valid phone number." }, 400);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Please enter a valid email address." }, 400);
    if (!consent) return json({ error: "Please provide consent for AB Promoters to contact you." }, 400);
    for (const n of [budget_min, budget_max, area_min, area_max]) {
      if (n !== null && (!Number.isFinite(n) || n < 0)) return json({ error: "Budget and area must be valid positive numbers." }, 400);
    }
    if (budget_min !== null && budget_max !== null && budget_max < budget_min) return json({ error: "Maximum budget must be greater than minimum budget." }, 400);
    if (area_min !== null && area_max !== null && area_max < area_min) return json({ error: "Maximum area must be greater than minimum area." }, 400);

    const { data: buyer, error: buyerError } = await supabase.from("buyer_requirements").insert({
      full_name, phone, email, property_types, locations, budget_min, budget_max,
      area_min, area_max, area_unit: String(body.area_unit || "sq.ft").slice(0, 20),
      purchase_timeline, funding_type: String(body.funding_type || "").slice(0, 80) || null,
      notes, source_channel, consent_at: new Date().toISOString(),
      consent_scope: "AB Promoters may contact me about property enquiries",
    }).select("id").single();

    if (buyerError) {
      console.error("buyer insert failed", buyerError.message);
      return json({ error: "We could not save your enquiry. Please try again." }, 500);
    }

    const { error: consentError } = await supabase.from("buyer_consent").insert({
      buyer_requirement_id: buyer.id,
      consent_type: "property_enquiry_follow_up",
      consent_given: true,
      consent_text: "I agree that AB Promoters and Developers may contact me about property enquiries using the details I provided.",
      captured_via: source_channel,
    });
    if (consentError) {
      await supabase.from("buyer_requirements").delete().eq("id", buyer.id);
      console.error("buyer consent insert failed", consentError.message);
      return json({ error: "We could not save your consent record. Please try again." }, 500);
    }

    return json({ success: true, message: "Your property requirement has been received. AB Promoters will contact you.", reference: buyer.id });
  } catch (error) {
    console.error("buyer intake error", error);
    return json({ error: "Invalid request. Please check your details and try again." }, 400);
  }
});
