import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { COOKIE, readSession } from "./session";

export function provider() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !url.startsWith("https://")) throw new Error("Authentication is not configured.");
  return createClient(url, key, {auth: {autoRefreshToken: false, persistSession: false, detectSessionInUrl: false}});
}
export function sameOrigin() {
  const configured = process.env.APP_ORIGIN;
  try {
    if (!configured) return false;
    return headers().get("origin") === new URL(configured).origin;
  } catch { return false; }
}
export async function currentSession() {
  return readSession(cookies().get(COOKIE)?.value);
}
export async function requireSession(write = false) {
  if (write && !sameOrigin()) return NextResponse.json({error: "Request origin is not allowed."}, {status: 403});
  if (!await currentSession()) return NextResponse.json({error: "Sign in with your @umm.edu email."}, {status: 401, headers: {"Cache-Control": "no-store"}});
  return null;
}
export const cookieOptions = {httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/"};
