import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function getSupabasePublishableKey(): string {
  const raw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "";
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const preferred = parsed.default;
    if (typeof preferred === "string" && preferred) return preferred;
    const first = Object.values(parsed).find((value) => typeof value === "string" && value);
    if (typeof first === "string") return first;
  } catch {
    // Fall back to the legacy key during Supabase's API-key migration.
  }
  return Deno.env.get("SUPABASE_ANON_KEY") || "";
}

function json(body: unknown, status = 200, origin = "") {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Vary": "Origin",
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    },
  });
}

Deno.serve(async (req: Request) => {
  const configuredOrigin = Deno.env.get("HUB_APP_ORIGIN") || "";
  const requestOrigin = req.headers.get("Origin") || "";
  if (!configuredOrigin) return json({ error: "HUB_APP_ORIGIN must be configured on the server." }, 503);
  const originAllowed = Boolean(requestOrigin) && requestOrigin === configuredOrigin;
  const corsOrigin = originAllowed ? configuredOrigin : "";
  if (!originAllowed) return json({ error: "Origin is not allowed." }, 403);
  if (req.method === "OPTIONS") return json({ ok: true }, 200, corsOrigin);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405, corsOrigin);

  try {
    const authHeader = req.headers.get("Authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = getSupabasePublishableKey();
    const provider = (Deno.env.get("AI_PROVIDER") || "openai").toLowerCase();
    const providerKey = Deno.env.get("AI_PROVIDER_API_KEY");
    const model = Deno.env.get("AI_MODEL");

    if (!authHeader || !supabaseUrl || !anonKey) {
      return json({ error: "Authentication service is not configured." }, 503, corsOrigin);
    }

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return json({ error: "Sign in required." }, 401, corsOrigin);

    const { data: isAdmin, error: adminError } = await supabase.rpc("is_hub_admin_mfa");
    if (adminError || isAdmin !== true) return json({ error: "Admin access required." }, 403, corsOrigin);

    if (!["openai", "anthropic"].includes(provider) || !providerKey || !model) {
      return json({ error: "Choose OpenAI or Anthropic and configure its server-side key and model." }, 503, corsOrigin);
    }

    let body: { messages?: unknown };
    try {
      body = await req.json();
    } catch {
      return json({ error: "Request body must be valid JSON." }, 400, corsOrigin);
    }
    if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 20) {
      return json({ error: "Send between 1 and 20 messages." }, 400, corsOrigin);
    }

    const cleanMessages = [];
    for (const item of body.messages) {
      if (!item || typeof item !== "object") continue;
      const message = item as { role?: unknown; content?: unknown };
      if (message.role !== "user" && message.role !== "assistant") continue;
      if (typeof message.content !== "string") continue;
      const content = message.content.trim().slice(0, 8000);
      if (content) cleanMessages.push({ role: message.role, content });
    }
    if (!cleanMessages.length) return json({ error: "No valid messages were supplied." }, 400, corsOrigin);
    const inputChars = cleanMessages.reduce((total, item) => total + item.content.length, 0);
    const { data: quotaAllowed, error: quotaError } = await supabase.rpc("consume_hub_ai_quota", { p_input_chars: inputChars });
    if (quotaError) return json({ error: "AI usage control is not ready. Apply the latest database migration first." }, 503, corsOrigin);
    if (quotaAllowed !== true) return json({ error: "Daily AI safety limit reached (30 requests or 100,000 input characters). Try again tomorrow." }, 429, corsOrigin);

    const systemPrompt = "You are the GALENDO Development Hub assistant. Help plan, explain, review, and organize software projects. Do not claim to deploy code, access private repositories, or change accounts unless an authorized tool actually did so. Ask for confirmation before destructive actions.";
    const endpoint = provider === "anthropic"
      ? "https://api.anthropic.com/v1/messages"
      : "https://api.openai.com/v1/chat/completions";
    const requestHeaders: Record<string, string> = provider === "anthropic"
      ? { "x-api-key": providerKey, "anthropic-version": "2023-06-01", "Content-Type": "application/json" }
      : { "Authorization": "Bearer " + providerKey, "Content-Type": "application/json" };
    const requestBody = provider === "anthropic"
      ? { model, max_tokens: 1400, system: systemPrompt, messages: cleanMessages, temperature: 0.3 }
      : { model, messages: [{ role: "system", content: systemPrompt }, ...cleanMessages], temperature: 0.3 };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    let upstream: Response;
    try {
      upstream = await fetch(endpoint, {
        method: "POST",
        headers: requestHeaders,
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return json({ error: "AI provider request failed.", provider_status: upstream.status }, 502, corsOrigin);
    const reply = provider === "anthropic"
      ? (Array.isArray(result?.content) ? result.content.filter((part: any) => part?.type === "text").map((part: any) => part.text).join("\n") : "")
      : result?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return json({ error: "AI provider returned an unsupported response format." }, 502, corsOrigin);
    }
    return json({ reply: reply.slice(0, 16000) }, 200, corsOrigin);
  } catch (error) {
    const message = error instanceof Error && error.name === "AbortError" ? "AI provider request timed out." : "Unexpected server error.";
    return json({ error: message }, 500, corsOrigin);
  }
});
