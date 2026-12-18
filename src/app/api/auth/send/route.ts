import { NextRequest, NextResponse } from "next/server";
import { allowedEmail } from "@/lib/session";
import { provider, sameOrigin } from "@/lib/authServer";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (!sameOrigin()) return NextResponse.json({error: "Request origin is not allowed."}, {status: 403});
  try {
    const body = await req.json();
    const email = allowedEmail(body.email);
    if (!email) return NextResponse.json({error: "Enter an email ending in @umm.edu."}, {status: 400});
    const {error} = await provider().auth.signInWithOtp({email, options: {shouldCreateUser: true}});
    if (error) return NextResponse.json({error: "Unable to send the code. Wait a minute and try again."}, {status: error.status === 429 ? 429 : 400});
    return NextResponse.json({success: true});
  } catch { return NextResponse.json({error: "Unable to send a code. Check authentication configuration."}, {status: 503}); }
}
