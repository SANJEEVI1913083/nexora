import { NextResponse } from "next/server";

import { getFirebaseAdminAuth, getFirebaseAdminDb, isFirebaseAdminConfigured } from "@/lib/firebaseAdmin";

const RATE_LIMIT = 60;
const HOUR_MS = 60 * 60 * 1000;

interface AiUsageBody {
  userId: string;
  action: "status" | "consume";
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
  let body: AiUsageBody;
  try {
    body = (await request.json()) as AiUsageBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body.userId || typeof body.userId !== "string") {
    return NextResponse.json({ error: "userId is required." }, { status: 400 });
  }
  if (body.action !== "status" && body.action !== "consume") {
    return NextResponse.json({ error: "action must be status or consume." }, { status: 400 });
  }

  const auth = await verifyBearerUid(request.headers.get("authorization"), body.userId);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({
      allowed: true,
      count: 0,
      resetAt: new Date(Date.now() + HOUR_MS).toISOString(),
      limit: RATE_LIMIT,
    });
  }

  const db = getFirebaseAdminDb();
  const ref = db.doc(`users/${auth.uid}/ai_usage/current`);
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

  if (body.action === "status") {
    const allowed = count < RATE_LIMIT;
    const minutesLeft = allowed ? 0 : Math.max(1, Math.ceil((resetAtMs - now) / 60000));
    return NextResponse.json({
      allowed,
      count,
      resetAt: new Date(resetAtMs).toISOString(),
      limit: RATE_LIMIT,
      minutesLeft,
    });
  }

  if (count >= RATE_LIMIT) {
    const minutesLeft = Math.max(1, Math.ceil((resetAtMs - now) / 60000));
    return NextResponse.json(
      {
        allowed: false,
        error: `You've reached your hourly limit. Try again in ${minutesLeft} minutes.`,
        count,
        resetAt: new Date(resetAtMs).toISOString(),
        limit: RATE_LIMIT,
      },
      { status: 429 }
    );
  }

  await ref.set(
    {
      count: count + 1,
      resetAt: new Date(resetAtMs).toISOString(),
    },
    { merge: true }
  );

  return NextResponse.json({
    allowed: true,
    count: count + 1,
    resetAt: new Date(resetAtMs).toISOString(),
    limit: RATE_LIMIT,
  });
}
