"use client";
import { useState } from "react";
export default function SignOut() {
  const [busy,setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/logout", {method: "POST"});
      if (!res.ok) throw new Error();
      window.location.replace("/login");
    } catch {window.alert("Unable to sign out. Please try again.");setBusy(false);}
  }
  return <button type="button" className="secondary" disabled={busy} onClick={signOut}>Sign out</button>;
}
