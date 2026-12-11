// extract → rank → explain → recommendation_log
// ponytail: rule-based extract/explain when OPENAI_API_KEY missing; swap URL later.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type RankRow = {
  menu_item_id: string;
  restaurant_id: string;
  restaurant_name?: string;
  name: string;
  description: string;
  image_url: string;
  price: number;
  category: string;
  tags: string[];
  final_score: number;
  reasons: Record<string, number>;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "missing auth" }, 401);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();
    if (userErr || !user) return json({ error: "unauthorized" }, 401);

    const body = await req.json();
    const message = String(body.message ?? "").trim();
    const sessionId = body.session_id as string | undefined;
    if (!message) return json({ error: "message required" }, 400);

    // ensure public.users row exists
    await supabase.from("users").upsert({
      id: user.id,
      email: user.email,
      name: user.user_metadata?.full_name ?? user.email?.split("@")[0],
    });

    await supabase.from("chat_messages").insert({
      user_id: user.id,
      role: "user",
      content: message,
      type: "text",
      session_id: sessionId ?? null,
    });

    // ── extract ─────────────────────────────────────────────
    const extracted = await extract(message);

    for (const tag of extracted.tags) {
      await supabase.rpc("upsert_taste_tag", {
        p_tag: tag,
        p_weight: 1,
        p_parent: null,
      });
    }
    for (const mem of extracted.memory) {
      await supabase.rpc("write_memory", {
        p_type: mem.type,
        p_value: mem.value,
        p_source: "chat",
        p_expires_at: mem.expires_at ?? null,
      });
    }

    // ── rank ────────────────────────────────────────────────
    const { data: ranked, error: rankErr } = await supabase.rpc(
      "rank_menu_items",
      { p_user_id: user.id, p_limit: 5 },
    );
    if (rankErr) throw rankErr;
    const rows = (ranked ?? []) as RankRow[];

    // ── explain ─────────────────────────────────────────────
    const top = rows[0] ?? null;
    const reply = await explain(message, top, rows.slice(0, 3));

    // ── recommendation_log ──────────────────────────────────
    const logIds: string[] = [];
    for (const row of rows.slice(0, 3)) {
      const { data: logRow } = await supabase
        .from("recommendation_log")
        .insert({
          user_id: user.id,
          menu_item_id: row.menu_item_id,
          final_score: row.final_score,
        })
        .select("id")
        .single();
      if (logRow?.id) logIds.push(logRow.id);
    }

    const food = top
      ? {
          id: top.menu_item_id,
          name: top.name,
          description: top.description,
          image_url: top.image_url,
          price: Number(top.price),
          category: top.category,
          tags: top.tags ?? [],
          restaurant_id: top.restaurant_id,
          restaurant_name: top.restaurant_name ?? "Otlobly",
          score: Number(top.final_score),
        }
      : null;

    await supabase.from("chat_messages").insert({
      user_id: user.id,
      role: "assistant",
      content: reply,
      type: food ? "food_card" : "text",
      session_id: sessionId ?? null,
      payload: food ? { food } : null,
    });

    return json({
      message: reply,
      food,
      candidates: rows.slice(0, 3).map((r) => ({
        id: r.menu_item_id,
        name: r.name,
        score: r.final_score,
        reasons: r.reasons,
      })),
      log_ids: logIds,
    });
  } catch (e) {
    console.error(e);
    return json({ error: String(e) }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

type Extracted = {
  tags: string[];
  memory: { type: string; value: string; expires_at?: string | null }[];
};

async function extract(message: string): Promise<Extracted> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (apiKey) {
    try {
      return await llmExtract(message, apiKey);
    } catch (e) {
      console.error("llm extract failed, rules fallback", e);
    }
  }
  return ruleExtract(message);
}

function ruleExtract(message: string): Extracted {
  const lower = message.toLowerCase();
  const tags: string[] = [];
  const memory: Extracted["memory"] = [];

  const tagWords = [
    "spicy",
    "vegetarian",
    "vegan",
    "burger",
    "beef",
    "chicken",
    "healthy",
    "comfort",
    "korean",
    "egyptian",
    "premium",
    "budget",
    "light",
    "grill",
  ];
  for (const t of tagWords) {
    if (lower.includes(t)) tags.push(t);
  }

  // avoid X
  const avoid = lower.match(
    /(?:no|don't|dont|avoid|allergic to|hate)\s+([a-z]+)/,
  );
  if (avoid?.[1]) {
    memory.push({ type: "avoid", value: avoid[1], expires_at: null });
  }

  const budget = lower.match(/(?:under|below|max|budget)\s*\$?\s*(\d+)/);
  if (budget?.[1]) {
    memory.push({ type: "budget", value: budget[1] });
  }

  if (lower.includes("hungry") || lower.includes("starving")) {
    memory.push({
      type: "hungry",
      value: "true",
      expires_at: new Date(Date.now() + 4 * 3600_000).toISOString(),
    });
  }

  if (tags.length === 0 && !/another|else|no|different/.test(lower)) {
    tags.push("comfort");
  }

  return { tags, memory };
}

function llmConfig() {
  // ponytail: OpenRouter free tier; swap OPENAI_MODEL secret if rate-limited
  return {
    base: Deno.env.get("OPENAI_BASE_URL") ?? "https://openrouter.ai/api/v1",
    // gemma-it: natural chat, no reasoning dump (nemotron-nano leaked CoT)
    model: Deno.env.get("OPENAI_MODEL") ?? "google/gemma-4-26b-a4b-it:free",
    headers: {
      Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`,
      "Content-Type": "application/json",
      "HTTP-Referer": Deno.env.get("OPENROUTER_REFERER") ?? "https://otlobly.app",
      "X-Title": Deno.env.get("OPENROUTER_TITLE") ?? "Otlobly",
    } as Record<string, string>,
  };
}

function parseJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.replace(/```json\n?|\n?```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end < start) return {};
  return JSON.parse(cleaned.slice(start, end + 1));
}

async function llmExtract(message: string, _apiKey: string): Promise<Extracted> {
  const { base, model, headers } = llmConfig();
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      temperature: 0,
      max_tokens: 200,
      messages: [
        {
          role: "system",
          content:
            'You extract food ordering intent. Reply with ONLY valid JSON, no markdown: {"tags":["spicy"],"memory":[{"type":"budget|avoid|hungry|with_friends|adventurous_hint","value":"string"}]}. tags = taste keywords (spicy, burger, vegetarian…). Empty arrays ok.',
        },
        { role: "user", content: message },
      ],
    }),
  });
  if (!res.ok) throw new Error(`llm extract ${res.status} ${await res.text()}`);
  const data = await res.json();
  const raw = String(data.choices?.[0]?.message?.content ?? "{}");
  const parsed = parseJsonObject(raw);
  const tags = parsed.tags;
  const memory = parsed.memory;
  return {
    tags: Array.isArray(tags) ? tags.map(String) : [],
    memory: Array.isArray(memory)
      ? memory.map((m) => {
        const row = m as { type: string; value: string };
        return { type: String(row.type), value: String(row.value) };
      })
      : [],
  };
}

async function explain(
  message: string,
  top: RankRow | null,
  topN: RankRow[],
): Promise<string> {
  if (!top) {
    return "I couldn't find a match right now. Tell me a cuisine, mood, or budget and I'll try again.";
  }

  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (apiKey) {
    try {
      return await llmExplain(message, top, topN, apiKey);
    } catch (e) {
      console.error("llm explain failed, template fallback", e);
    }
  }

  const why = Object.entries(top.reasons ?? {})
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 2)
    .map(([k]) => k)
    .join(" + ");
  return `How about **${top.name}** ($${Number(top.price).toFixed(2)})? Picked for ${why || "your taste"}.`;
}

async function llmExplain(
  message: string,
  top: RankRow,
  topN: RankRow[],
  _apiKey: string,
): Promise<string> {
  const { base, model, headers } = llmConfig();
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      temperature: 0.7,
      max_tokens: 120,
      messages: [
        {
          role: "system",
          content:
            "You are Otlobly (اطلبلي), a food ordering assistant. Reply ONLY with the customer-facing message. Never restate instructions. 1-2 short casual sentences. Name the dish and price, one why. Plain text only.",
        },
        {
          role: "user",
          content:
            `Customer said: "${message}"\nRecommend: ${top.name} ($${Number(top.price).toFixed(2)}) — ${top.description}\nTags: ${(top.tags ?? []).join(", ")}\nAlso ranked: ${topN.map((r) => r.name).join(", ")}`,
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`llm explain ${res.status} ${await res.text()}`);
  const data = await res.json();
  let text = String(data.choices?.[0]?.message?.content ?? "").trim();
  // strip accidental instruction-echo / CoT
  if (/we need to|as zo|instructions|system prompt/i.test(text) && text.includes(top.name)) {
    const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    text = lines.find((l) => l.includes(top.name) && l.length < 280) ?? text;
  }
  if (!text || /we need to respond|must not use/i.test(text)) {
    text = `I'd go with ${top.name} at $${Number(top.price).toFixed(2)} — fits what you asked for.`;
  }
  return text;
}
