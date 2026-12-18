import { NextResponse } from "next/server";
import { currentSession } from "@/lib/authServer";
export const dynamic = "force-dynamic";
export async function GET() {
  const session = await currentSession();
  return NextResponse.json(session ? {expiresAt: session.expiresAt} : {error: "Sign-in required."},
    {status: session ? 200 : 401, headers: {"Cache-Control": "no-store"}});
}
