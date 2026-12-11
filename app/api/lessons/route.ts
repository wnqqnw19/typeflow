import { NextResponse } from "next/server";
import { localLesson } from "../../../lib/coach";
export async function POST(req: Request) {
  let b;
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const { topic, difficulty } = b ?? {};
  if (
    !["General", "Business", "Developer"].includes(topic) ||
    !["Beginner", "Intermediate", "Advanced"].includes(difficulty)
  )
    return NextResponse.json({ error: "Invalid settings" }, { status: 400 });
  const weak: string[] = Array.isArray(b.weak)
    ? b.weak
        .filter(
          (x: unknown) => typeof x === "string" && /^[a-zA-Z .,!?]$/.test(x),
        )
        .slice(0, 5)
    : [];
  const fallback = () =>
    NextResponse.json({
      text: localLesson(topic, difficulty, weak),
      source: "Built-in",
    });
  if (!process.env.OPENAI_API_KEY) return fallback();
  try {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "Write only a 45 to 70 word English typing passage using ASCII characters. Emphasize requested characters naturally.",
          },
          {
            role: "user",
            content: JSON.stringify({ topic, difficulty, weak }),
          },
        ],
        max_tokens: 250,
      }),
    });
    if (!r.ok) return fallback();
    const d = await r.json();
    const text = d.choices?.[0]?.message?.content?.trim().replace(/\s+/g, " ");
    return typeof text === "string" && text.length > 40 && text.length < 1500
      ? NextResponse.json({ text, source: "OpenAI" })
      : fallback();
  } catch {
    return fallback();
  }
}
