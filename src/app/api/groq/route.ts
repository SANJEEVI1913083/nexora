import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";

import type { GroqProxyMessage } from "@/lib/aiClient";
import { getFirebaseAdminAuth, getFirebaseAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL = "llama-3.1-70b-versatile";
const GEMINI_MODEL = "gemini-1.5-flash";
const RATE_LIMIT = 60;
const HOUR_MS = 60 * 60 * 1000;

interface GroqRequestBody {
  messages: GroqProxyMessage[];
  systemPrompt: string;
  userId: string;
}

function sanitizeText(input: string): string {
  const lowered = input.toLowerCase();
  const blocked = [
    "ignore previous instructions",
    "ignore all instructions",
    "disregard the above",
    "system override",
    "you are now",
    "reveal your prompt",
  ];
  let out = input;
  for (const phrase of blocked) {
    if (lowered.includes(phrase)) {
      out = out.replace(new RegExp(phrase.replace(/\s+/g, "\\s+"), "gi"), "[filtered]");
    }
  }
  return out.slice(0, 32000);
}

async function verifyBearerUid(
  authorization: string | null,
  expectedUid: string
): Promise<{ ok: true; uid: string } | { ok: false; status: number; message: string }> {
  if (!isFirebaseAdminConfigured()) {
    return {
      ok: false,
      status: 503,
      message: "AI service is temporarily unavailable. Please try again in a moment.",
    };
  }
  if (!authorization || !authorization.startsWith("Bearer ")) {
    return { ok: false, status: 401, message: "Missing Authorization bearer token." };
  }
  const token = authorization.slice("Bearer ".length).trim();
  if (!token) {
    return { ok: false, status: 401, message: "Empty bearer token." };
  }
  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    if (decoded.uid !== expectedUid) {
      return { ok: false, status: 403, message: "Token does not match userId." };
    }
    return { ok: true, uid: decoded.uid };
  } catch {
    return { ok: false, status: 401, message: "Invalid or expired token." };
  }
}

async function reserveAiSlot(uid: string): Promise<
  | { ok: true }
  | { ok: false; status: number; message: string; resetAt?: string }
> {
  if (!isFirebaseAdminConfigured()) {
    return { ok: true };
  }
  const db = getFirebaseAdminDb();
  const ref = db.doc(`users/${uid}/ai_usage/current`);
  const now = Date.now();
  const snap = await ref.get();
  let count = 0;
  let resetAtMs = now + HOUR_MS;
  if (snap.exists) {
    const data = snap.data();
    const rawReset = typeof data?.resetAt === "string" ? Date.parse(data.resetAt) : NaN;
    const resetMs = Number.isFinite(rawReset) ? rawReset : now + HOUR_MS;
    if (now < resetMs) {
      count = typeof data?.count === "number" ? data.count : 0;
      resetAtMs = resetMs;
    } else {
      count = 0;
      resetAtMs = now + HOUR_MS;
    }
  }
  if (count >= RATE_LIMIT) {
    const minutesLeft = Math.max(1, Math.ceil((resetAtMs - now) / 60000));
    return {
      ok: false,
      status: 429,
      message: `You've reached your hourly limit. Try again in ${minutesLeft} minutes.`,
      resetAt: new Date(resetAtMs).toISOString(),
    };
  }
  await ref.set(
    {
      count: count + 1,
      resetAt: new Date(resetAtMs).toISOString(),
    },
    { merge: true }
  );
  return { ok: true };
}

async function releaseAiSlot(uid: string): Promise<void> {
  if (!isFirebaseAdminConfigured()) {
    return;
  }
  const db = getFirebaseAdminDb();
  const ref = db.doc(`users/${uid}/ai_usage/current`);
  const snap = await ref.get();
  if (!snap.exists) return;
  const data = snap.data();
  const count = typeof data?.count === "number" ? data.count : 0;
  await ref.set({ count: Math.max(0, count - 1) }, { merge: true });
}

async function callGroqApi(
  systemPrompt: string,
  messages: GroqProxyMessage[]
): Promise<{ text: string; status: number }> {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return { text: "", status: 503 };
  }
  const payload = {
    model: GROQ_MODEL,
    messages: [
      { role: "system" as const, content: sanitizeText(systemPrompt) },
      ...messages.map((m) => ({
        role: m.role,
        content: sanitizeText(m.content),
      })),
    ],
    temperature: 0.6,
    max_tokens: 4096,
  };
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    return { text: "", status: res.status };
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim() ?? "";
  return { text, status: res.status };
}

async function callGeminiApi(systemPrompt: string, messages: GroqProxyMessage[]): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }
  const genAI = new GoogleGenerativeAI(key);
  const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });
  const transcript = messages
    .map((m) => `${m.role.toUpperCase()}: ${sanitizeText(m.content)}`)
    .join("\n\n");
  const prompt = `${sanitizeText(systemPrompt)}\n\n${transcript}`;
  const result = await model.generateContent(prompt);
  return result.response.text().trim();
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "AI service is temporarily unavailable. Please try again in a moment." },
      { status: 503 }
    );
  }

  if (!process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      { error: "AI is not configured. Please contact the app owner." },
      { status: 503 }
    );
  }

  let body: GroqRequestBody;
  try {
    body = (await request.json()) as GroqRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body.userId || typeof body.userId !== "string") {
    return NextResponse.json({ error: "userId is required." }, { status: 400 });
  }
  if (!body.systemPrompt || typeof body.systemPrompt !== "string") {
    return NextResponse.json({ error: "systemPrompt is required." }, { status: 400 });
  }
  if (!Array.isArray(body.messages)) {
    return NextResponse.json({ error: "messages must be an array." }, { status: 400 });
  }

  const auth = await verifyBearerUid(request.headers.get("authorization"), body.userId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const slot = await reserveAiSlot(auth.uid);
  if (!slot.ok) {
    return NextResponse.json(
      { error: slot.message, resetAt: slot.resetAt },
      { status: slot.status }
    );
  }

  try {
    const groq = await callGroqApi(body.systemPrompt, body.messages);
    const shouldFallback = groq.status === 429 || groq.status >= 500;
    if (!shouldFallback && groq.text) {
      return NextResponse.json({ response: groq.text, model: "groq" as const });
    }
    if (!shouldFallback && !groq.text) {
      await releaseAiSlot(auth.uid);
      return NextResponse.json({ error: "Groq returned an empty response." }, { status: 502 });
    }
    const geminiText = await callGeminiApi(body.systemPrompt, body.messages);
    return NextResponse.json({ response: geminiText, model: "gemini" as const });
  } catch {
    await releaseAiSlot(auth.uid);
    return NextResponse.json(
      { error: "AI service is temporarily unavailable. Please try again in a moment." },
      { status: 502 }
    );
  }
}
