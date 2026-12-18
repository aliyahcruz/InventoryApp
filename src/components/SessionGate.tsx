"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
export default function SessionGate({children}: {children: React.ReactNode}) {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (pathname === "/login") return;
    let cancelled = false;
    let expiryTimer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const res = await fetch("/api/auth/session", {cache: "no-store"});
        if (cancelled) return;
        if (!res.ok) {window.location.replace("/login");return;}
        const data = await res.json();
        if (cancelled) return;
        const remaining = Number(data.expiresAt) - Date.now();
        if (!Number.isFinite(remaining) || remaining <= 0) {window.location.replace("/login");return;}
        setReady(true);
        clearTimeout(expiryTimer);
        expiryTimer = setTimeout(() => window.location.replace("/login"), remaining);
      } catch {if (!cancelled) window.location.replace("/login");}
    }
    void check();
    window.addEventListener("focus", check);
    return () => {cancelled=true;clearTimeout(expiryTimer);window.removeEventListener("focus",check);};
  }, [pathname]);
  if (pathname === "/login") return <>{children}</>;
  return ready ? <>{children}</> : <main className="container">Checking sign-in…</main>;
}
