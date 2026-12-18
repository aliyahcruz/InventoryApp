"use client";
import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(verify: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(verify ? "/api/auth/verify" : "/api/auth/send", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({email, token: code}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to sign in.");
      if (verify) window.location.replace("/");
      else {setSent(true); setMessage("Check your email for the verification code.");}
    } catch (e: any) {setMessage(e.message || "Unable to sign in.");}
    finally {setBusy(false);}
  }
  return (
    <main className="container" style={{maxWidth: 500, paddingTop: 60}}>
      <h1>Inventory sign-in</h1>
      <p>Verify your UMMS email address for 24-hour access.</p>
      <form className="card" onSubmit={e => {e.preventDefault(); void submit(sent);}}>
        <label htmlFor="email">UMMS email address</label>
        <input id="email" type="email" placeholder="name@umm.edu" autoComplete="email" required value={email} disabled={sent || busy} onChange={e => setEmail(e.target.value)}/>
        {sent && <><label htmlFor="code">Verification code</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g,""))}/></>}
        <div className="row" style={{marginTop: 16}}>
          <button disabled={busy} type="submit">{busy ? "Please wait…" : sent ? "Verify and sign in" : "Send code"}</button>
          {sent && <><button type="button" className="secondary" disabled={busy} onClick={() => void submit(false)}>Resend code</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => {setSent(false);setCode("");setMessage("");}}>Change email</button></>}
        </div>
        {message && <p role="status">{message}</p>}
      </form>
    </main>
  );
}
