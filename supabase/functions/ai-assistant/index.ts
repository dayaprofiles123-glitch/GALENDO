import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const providerUrl = Deno.env.get("AI_PROVIDER_URL");
    const providerKey = Deno.env.get("AI_PROVIDER_API_KEY");
    const model = Deno.env.get("AI_MODEL");

    if (!authHeader || !supabaseUrl || !anonKey) {
      return Response.json({ error: "Authentication service is not configured." }, { status: 503, headers: corsHeaders });
    }

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return Response.json({ error: "Sign in required." }, { status: 401, headers: corsHeaders });

    const { data: isAdmin, error: adminError } = await supabase.rpc("is_hub_admin");
    if (adminError || isAdmin !== true) return Response.json({ error: "Admin access required." }, { status: 403, headers: corsHeaders });

    if (!providerUrl || !providerKey || !model) {
      return Response.json({ error: "AI provider is not configured yet. Add provider secrets to the Edge Function." }, { status: 503, headers: corsHeaders });
    }

    const body = await req.json();
    const messages = Array.isArray(body?.messages) ? body.messages : [];
    if (messages.length < 1 || messages.length > 20) {
      return Response.json({ error: "Send between 1 and 20 messages." }, { status: 400, headers: corsHeaders });
    }
    const cleanMessages = messages.map((m: { role?: string; content?: string }) => {
      const role = m.role === "assistant" ? "assistant" : "user";
      const content = typeof m.content === "string" ? m.content.slice(0, 12000) : "";
      return { role, content };
    }).filter((m: { content: string }) => m.content.trim().length > 0);

    const upstream = await fetch(providerUrl, {
      method: "POST",
      headers: { "Authorization": "Bearer " + providerKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: "You are the GALENDO Development Hub assistant. Help plan, explain, review, and organize software projects. Do not claim to deploy code, access private repositories, or change accounts unless an authorized tool actually did so. Ask for confirmation before destructive actions." },
          ...cleanMessages,
        ],
        temperature: 0.3,
      }),
    });

    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return Response.json({ error: "AI provider request failed.", provider_status: upstream.status }, { status: 502, headers: corsHeaders });
    }
    const reply = result?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return Response.json({ error: "AI provider returned an unsupported response format." }, { status: 502, headers: corsHeaders });
    }
    return Response.json({ reply }, { headers: corsHeaders });
  } catch (_error) {
    return Response.json({ error: "Unexpected server error." }, { status: 500, headers: corsHeaders });
  }
});
