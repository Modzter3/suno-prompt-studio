import { NextRequest, NextResponse } from "next/server";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

type ChatBody = {
  tier?: string;
  messages?: { role: string; content: string }[];
};

export async function POST(req: NextRequest) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: "Missing OPENROUTER_API_KEY on the server." },
      { status: 500 }
    );
  }

  let body: ChatBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.messages?.length) {
    return NextResponse.json({ error: "messages[] is required" }, { status: 400 });
  }

  const tier = body.tier === "fast" ? "fast" : "main";
  const fastModel =
    process.env.OPENROUTER_MODEL_FAST ?? "google/gemini-2.0-flash-001";
  const mainModel =
    process.env.OPENROUTER_MODEL_MAIN ?? "anthropic/claude-sonnet-4.5";
  const model = tier === "fast" ? fastModel : mainModel;

  const referer = (() => {
    if (process.env.OPENROUTER_SITE_URL) return process.env.OPENROUTER_SITE_URL;
    const v = process.env.VERCEL_URL;
    if (v) return v.startsWith("http") ? v : `https://${v}`;
    return "http://localhost:3000";
  })();

  const upstream = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      "HTTP-Referer": referer,
      "X-Title": "Suno Prompt Studio",
    },
    body: JSON.stringify({
      model,
      messages: body.messages,
    }),
  });

  const data: unknown = await upstream.json().catch(() => ({}));

  if (!upstream.ok) {
    const errObj = data as { error?: { message?: string } | string };
    const msg =
      typeof errObj?.error === "object" && errObj.error?.message
        ? errObj.error.message
        : typeof errObj?.error === "string"
          ? errObj.error
          : JSON.stringify(data);
    return NextResponse.json({ error: msg }, { status: upstream.status });
  }

  const completion = data as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = completion?.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    return NextResponse.json(
      { error: "Model returned no text content" },
      { status: 502 }
    );
  }

  return NextResponse.json({ content });
}
