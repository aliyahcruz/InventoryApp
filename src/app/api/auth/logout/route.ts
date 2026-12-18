import { NextResponse } from "next/server";
import { COOKIE } from "@/lib/session";
import { cookieOptions, sameOrigin } from "@/lib/authServer";
export const dynamic = "force-dynamic";
export async function POST() {
  if (!sameOrigin()) return NextResponse.json({error: "Request origin is not allowed."}, {status: 403});
  const res = NextResponse.json({success: true});
  res.cookies.set(COOKIE, "", {...cookieOptions, maxAge: 0});
  return res;
}
