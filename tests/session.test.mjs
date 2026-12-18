import { test } from "node:test";
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { allowedEmail, createSession, readSession, SESSION_SECONDS } from "../src/lib/session.ts";

process.env.SESSION_SECRET = "a".repeat(64);
const now = 1_800_000_000;
test("only exact UMMS email domain accepted", () => {
  assert.equal(allowedEmail("  Test@UMM.EDU "), "test@umm.edu");
  for (const email of ["test@gmail.com", "test@umm.edu.evil.com", "test@fakeumm.edu", "test@x.umm.edu","@umm.edu","a@b@umm.edu","test @umm.edu",null]) assert.equal(allowedEmail(email),null);
});
test("session expires exactly 24h after verification", async () => {
  const token = await createSession("test@umm.edu","uid",now);
  assert.ok(await readSession(token,now));
  assert.ok(await readSession(token,now+SESSION_SECONDS-1));
  assert.equal(await readSession(token,now+SESSION_SECONDS),null);
  assert.equal(await readSession(token,now-1),null);
});
test("tampering and missing cookies fail closed", async () => {
  const token = await createSession("test@umm.edu","uid",now);
  const p = token.split(".");
  p[1] = p[1].slice(0,-1)+(p[1].endsWith("a")?"b":"a");
  assert.equal(await readSession(p.join("."),now),null);
  assert.equal(await readSession(undefined,now),null);
  await assert.rejects(createSession("test@gmail.com","uid",now));
});
test("reject a signed token with outside domain or extended expiration", async () => {
  const key = new TextEncoder().encode(process.env.SESSION_SECRET);
  for (const [email, seconds] of [["test@gmail.com",SESSION_SECONDS], ["test@umm.edu",SESSION_SECONDS+1]]) {
    const token = await new SignJWT({email}).setProtectedHeader({alg:"HS256"}).setIssuer("umm-inventory").setAudience("umm-inventory-web").setSubject("uid").setIssuedAt(now).setExpirationTime(now+seconds).sign(key);
    assert.equal(await readSession(token, now),null);
  }
});
test("missing secret fails closed", async () => {
  const token = await createSession("test@umm.edu","uid",now);
  delete process.env.SESSION_SECRET;
  assert.equal(await readSession(token,now),null);
  process.env.SESSION_SECRET = "a".repeat(64);
});
