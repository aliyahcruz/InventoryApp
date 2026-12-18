import { SignJWT, jwtVerify } from "jose";

export const COOKIE = "umm_inventory_session";
export const SESSION_SECONDS = 24 * 60 * 60;
const issuer = "umm-inventory";
const audience = "umm-inventory-web";

export function allowedEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return /^[^\s@]+@umm\.edu$/.test(email) ? email : null;
}

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) throw new Error("SESSION_SECRET must be 32 random bytes in hex.");
  return new TextEncoder().encode(value);
}

export async function createSession(email: string, id: string, now = Math.floor(Date.now() / 1000)) {
  const verified = allowedEmail(email);
  if (!verified || !id) throw new Error("Not authorized");
  return new SignJWT({email: verified})
    .setProtectedHeader({alg: "HS256"})
    .setIssuer(issuer).setAudience(audience).setSubject(id)
    .setIssuedAt(now).setExpirationTime(now + SESSION_SECONDS)
    .sign(secret());
}

export async function readSession(token: string | undefined, now = Math.floor(Date.now() / 1000)) {
  if (!token) return null;
  try {
    const {payload} = await jwtVerify(token, secret(), {
      algorithms: ["HS256"], issuer, audience, currentDate: new Date(now * 1000),
    });
    const email = allowedEmail(payload.email);
    if (!email || !payload.sub || typeof payload.iat !== "number" || typeof payload.exp !== "number"
      || payload.iat > now || payload.exp !== payload.iat + SESSION_SECONDS || now >= payload.exp) return null;
    return {email, id: payload.sub, expiresAt: payload.exp * 1000};
  } catch { return null; }
}
