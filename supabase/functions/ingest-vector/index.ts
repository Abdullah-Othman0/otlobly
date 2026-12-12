// One-shot taste_vector_base for a menu_item. Call when vendor adds a dish.
// Body: { menu_item_id } or { name, tags?, description? } → returns vector.
// ponytail: rule vector from tags; LLM only if OPENAI_API_KEY set.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const service = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY")!,
    );
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const body = await req.json();
    let name = String(body.name ?? "");
    let tags: string[] = Array.isArray(body.tags) ? body.tags.map(String) : [];
    let description = String(body.description ?? "");
    const menuItemId = body.menu_item_id as string | undefined;

    if (menuItemId) {
      const { data, error } = await userClient
        .from("menu_items")
        .select("name, tags, description")
        .eq("id", menuItemId)
        .single();
      if (error) throw error;
      name = data.name;
      tags = data.tags ?? [];
      description = data.description ?? "";
    }

    if (!name) {
      return new Response(JSON.stringify({ error: "name or menu_item_id required" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const vector = await buildVector(name, tags, description);

    if (menuItemId) {
      await service
        .from("menu_items")
        .update({ taste_vector_base: vector })
        .eq("id", menuItemId);
    }

    return new Response(JSON.stringify({ taste_vector_base: vector }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});

async function buildVector(
  name: string,
  tags: string[],
  description: string,
): Promise<Record<string, number>> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (apiKey) {
    try {
      return await llmVector(name, tags, description, apiKey);
    } catch (_) {
      /* fall through */
    }
  }
  const v: Record<string, number> = {};
  for (const t of tags) v[t.toLowerCase()] = 1;
  for (const w of `${name} ${description}`.toLowerCase().split(/\W+/)) {
    if (w.length > 3 && !v[w]) v[w] = 0.4;
  }
  return v;
}

async function llmVector(
  name: string,
  tags: string[],
  description: string,
  apiKey: string,
): Promise<Record<string, number>> {
  const base = Deno.env.get("OPENAI_BASE_URL") ?? "https://openrouter.ai/api/v1";
  const model = Deno.env.get("OPENAI_MODEL") ?? "google/gemma-4-26b-a4b-it:free";
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": Deno.env.get("OPENROUTER_REFERER") ?? "https://otlobly.app",
      "X-Title": Deno.env.get("OPENROUTER_TITLE") ?? "Otlobly",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 200,
      messages: [
        {
          role: "system",
          content:
            'Return ONLY JSON object of taste dimensions to weights 0-1, e.g. {"spicy":0.9,"comfort":0.5}. Max 12 keys. No markdown.',
        },
        {
          role: "user",
          content: JSON.stringify({ name, tags, description }),
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`llm ${res.status}`);
  const data = await res.json();
  const raw = String(data.choices?.[0]?.message?.content ?? "{}");
  const cleaned = raw.replace(/```json\n?|\n?```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0) return {};
  return JSON.parse(cleaned.slice(start, end + 1));
}
