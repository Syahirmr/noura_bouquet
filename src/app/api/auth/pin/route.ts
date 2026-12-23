import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE,
  signSessionToken,
  verifyPinConstantTime,
} from "@/lib/auth";

const pinSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, "PIN harus 6 digit angka."),
});

export async function POST(request: NextRequest) {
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

  const isMatch = await verifyPinConstantTime(parsed.data.pin, expectedPin);
  if (!isMatch) {
    return NextResponse.json(
      { error: "PIN salah. Silakan coba lagi." },
      { status: 401 },
    );
  }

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
