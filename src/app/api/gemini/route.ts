import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextResponse } from "next/server";

import type { GroqProxyMessage } from "@/lib/aiClient";
import { getFirebaseAdminAuth, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";

const GEMINI_MODEL = "gemini-1.5-flash";

interface GeminiRequestBody {
  messages: GroqProxyMessage[];
  systemPrompt: string;
  userId: string;
}

function sanitizeText(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").slice(0, 32000);
}

async function verifyBearerUid(
  authorization: string | null,
  expectedUid: string
): Promise<{ ok: true; uid: string } | { ok: false; status: number; message: string }> {
  if (!isFirebaseAdminConfigured()) {
    return { ok: false, status: 503, message: "Server Firebase Admin is not configured." };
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

export async function POST(request: Request): Promise<NextResponse> {
  let body: GeminiRequestBody;
  try {
    body = (await request.json()) as GeminiRequestBody;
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

  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "GEMINI_API_KEY is not configured." }, { status: 500 });
  }

  try {
    const genAI = new GoogleGenerativeAI(key);
    const model = genAI.getGenerativeModel({ model: GEMINI_MODEL });
    const transcript = body.messages
      .map((m) => `${m.role.toUpperCase()}: ${sanitizeText(m.content)}`)
      .join("\n\n");
    const prompt = `${sanitizeText(body.systemPrompt)}\n\n${transcript}`;
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    return NextResponse.json({ response: text });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gemini request failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
