import { NextRequest, NextResponse } from "next/server";
import { COOKIE, readSession } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path === "/login" || path.startsWith("/api/auth/")) return NextResponse.next();
  const session = await readSession(req.cookies.get(COOKIE)?.value);
  if (!session) {
    if (path.startsWith("/api/")) return NextResponse.json({error: "Sign in required."}, {status: 401, headers: {"Cache-Control": "no-store"}});
    return NextResponse.redirect(new URL("/login", req.url));
  }
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
export const config = {matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]};
