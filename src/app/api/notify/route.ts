import { NextResponse } from "next/server";
import nodemailer from "nodemailer";

import { getFirebaseAdminAuth, getFirebaseAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";

interface NotifyRequestBody {
  userId: string;
  subject: string;
  body: string;
  htmlBody?: string;
}

function getTransport(): nodemailer.Transporter | null {
  const host = process.env.EMAIL_HOST;
  const port = process.env.EMAIL_PORT ? Number.parseInt(process.env.EMAIL_PORT, 10) : 587;
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });
}

// NEXORA-FIX: U2 — POST endpoint using Nodemailer with env vars EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS and rate limiting
export async function POST(request: Request): Promise<NextResponse> {
  let body: NotifyRequestBody;
  try {
    body = (await request.json()) as NotifyRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.userId || typeof body.userId !== "string") {
    return NextResponse.json({ error: "userId is required." }, { status: 400 });
  }

  if (!body.subject || typeof body.subject !== "string") {
    return NextResponse.json({ error: "subject is required." }, { status: 400 });
  }

  if (!body.body || typeof body.body !== "string") {
    return NextResponse.json({ error: "body is required." }, { status: 400 });
  }

  // Verify authorization using Firebase Admin
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Server Firebase Admin is not configured." },
      { status: 503 }
    );
  }

  const authorization = request.headers.get("authorization");
  if (!authorization || !authorization.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Missing Authorization bearer token." }, { status: 401 });
  }

  const token = authorization.slice("Bearer ".length).trim();
  if (!token) {
    return NextResponse.json({ error: "Empty bearer token." }, { status: 401 });
  }

  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    if (decoded.uid !== body.userId) {
      return NextResponse.json({ error: "Token does not match userId." }, { status: 403 });
    }

    const userEmail = decoded.email ?? "";
    if (!userEmail) {
      return NextResponse.json({ success: true, notified: false });
    }

    // Rate Limiting (max 10 emails per user per day)
    const today = new Date().toISOString().split("T")[0];
    const db = getFirebaseAdminDb();
    const rateLimitRef = db.doc(`users/${body.userId}/email_log/${today}`);
    
    await db.runTransaction(async (transaction) => {
      const doc = await transaction.get(rateLimitRef);
      const count = doc.exists ? (doc.data()?.count as number) || 0 : 0;
      
      if (count >= 10) {
        throw new Error("RATE_LIMIT_EXCEEDED");
      }
      
      transaction.set(rateLimitRef, { count: count + 1 }, { merge: true });
    });

    const transporter = getTransport();
    if (transporter) {
      await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: userEmail,
        subject: body.subject,
        text: body.body,
        html: body.htmlBody || `<p>${body.body}</p>`,
      });
    }

    return NextResponse.json({ success: true, notified: !!transporter });
  } catch (err) {
    if (err instanceof Error && err.message === "RATE_LIMIT_EXCEEDED") {
      // Return 429 when explicitly rate-limited, UI should handle this gracefully
      return NextResponse.json({ error: "Daily email limit reached." }, { status: 429 });
    }
    // Never break UI on general email failure — always return 200
    return NextResponse.json({ success: true, notified: false });
  }
}
