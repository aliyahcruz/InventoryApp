import { NextRequest, NextResponse } from "next/server";
import { allowedEmail, COOKIE, createSession, SESSION_SECONDS } from "@/lib/session";
import { provider, sameOrigin, cookieOptions } from "@/lib/authServer";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (!sameOrigin()) return NextResponse.json({error: "Request origin is not allowed."}, {status: 403});
  try {
    const body = await req.json();
    const email = allowedEmail(body.email);
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!email || !/^\d{6}$/.test(token)) return NextResponse.json({error: "Enter your @umm.edu email and six-digit code."}, {status: 400});
    const {data, error} = await provider().auth.verifyOtp({email, token, type: "email"});
    if (error || !data.user || !data.session || !data.user.email_confirmed_at
        || allowedEmail(data.user.email) !== email) {
      return NextResponse.json({error: "Invalid or expired code. Request a new code if needed."}, {status: 401});
    }
    const session = await createSession(email, data.user.id);
    const response = NextResponse.json({success: true}, {headers: {"Cache-Control": "no-store"}});
    response.cookies.set(COOKIE, session, {...cookieOptions, maxAge: SESSION_SECONDS});
    return response;
  } catch { return NextResponse.json({error: "Unable to verify your code. Try again or contact the administrator."}, {status: 503}); }
}
