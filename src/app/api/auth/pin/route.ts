import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE,
  signSessionToken,
} from "@/lib/auth";

const pinSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, "PIN harus 6 digit angka."),
});

const RATE_LIMIT_MAX_FAILURES = 8;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const failedAttemptsByIp = new Map<string, number[]>();

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function pruneAndGetAttempts(ip: string, now: number): number[] {
  const cutoff = now - RATE_LIMIT_WINDOW_MS;
  if (failedAttemptsByIp.size > 200) {
    for (const [key, timestamps] of failedAttemptsByIp.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) {
        failedAttemptsByIp.delete(key);
      } else {
        failedAttemptsByIp.set(key, recent);
      }
    }
  }
  const existing = failedAttemptsByIp.get(ip);
  if (!existing) return [];
  const recent = existing.filter((ts) => ts > cutoff);
  if (recent.length === 0) {
    failedAttemptsByIp.delete(ip);
  } else if (recent.length !== existing.length) {
    failedAttemptsByIp.set(ip, recent);
  }
  return recent;
}

function comparePinConstantTime(inputPin: string, expectedPin: string): boolean {
  const inputDigest = createHash("sha256").update(inputPin, "utf8").digest();
  const expectedDigest = createHash("sha256")
    .update(expectedPin, "utf8")
    .digest();
  return timingSafeEqual(inputDigest, expectedDigest);
}

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const now = Date.now();
  const recentFailures = pruneAndGetAttempts(clientIp, now);

  if (recentFailures.length >= RATE_LIMIT_MAX_FAILURES) {
    const oldestInWindow = recentFailures[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldestInWindow + RATE_LIMIT_WINDOW_MS - now) / 1000),
    );
    const retryMinutes = Math.max(1, Math.ceil(retryAfterSec / 60));
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan PIN salah. Tunggu sekitar ${retryMinutes} menit lalu coba lagi.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 },
    );
  }

  const parsed = pinSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "PIN harus 6 digit angka." },
      { status: 400 },
    );
  }

  const expectedPin = process.env.APP_PIN;
  const sessionSecret = process.env.SESSION_SECRET;
  if (!expectedPin || !sessionSecret) {
    return NextResponse.json(
      { error: "Konfigurasi autentikasi server belum lengkap." },
      { status: 500 },
    );
  }

  const isMatch = comparePinConstantTime(parsed.data.pin, expectedPin);
  if (!isMatch) {
    failedAttemptsByIp.set(clientIp, [...recentFailures, now]);
    return NextResponse.json(
      { error: "PIN salah. Silakan coba lagi." },
      { status: 401 },
    );
  }

  failedAttemptsByIp.delete(clientIp);

  const token = await signSessionToken();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === "production",
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });

  return response;
}
