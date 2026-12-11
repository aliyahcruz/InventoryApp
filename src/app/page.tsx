"use client";

import { useEffect, useState, useRef } from "react";
import Nav from "@/components/Nav";
import Scanner from "@/components/Scanner";

import { extractNdc, normalizeNdc } from "@/lib/ndc";

type ScanResponse = {
  success?: boolean;
  unknownScan?: boolean;
  message?: string;
  rawScanValue?: string;
  ndc?: string;
  productName?: string;
  previousQuantity?: number;
  newQuantity?: number;
  minimumQuantity?: number;
  lowStock?: boolean;
  recognizedScan?: boolean;
};

export default function HomePage() {
  const [mode,setMode]=useState<"Medication"|"Pump">("Medication");
  const pumpMode = mode === "Pump";
  const modeRef = useRef(mode);
  const busyRef = useRef(false);
  const scanVersion = useRef(0);
  const [rawScanValue, setRawScanValue] = useState("");
  const [detectedNdc, setDetectedNdc] = useState("");
  const [action, setAction] = useState<"Remove" | "Add">("Remove");
  const [quantity, setQuantity] = useState("1");
  const [scannedBy, setScannedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [location, setLocation] = useState("Pharmacy");
  const [result, setResult] = useState<ScanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [flash, setFlash] = useState(false);

  useEffect(() => {
    const suggested = extractNdc(rawScanValue);
    setDetectedNdc(suggested);
  }, [rawScanValue]);

  async function onScan(value: string) {
    if (busyRef.current) return;
    const version = ++scanVersion.current;
    const isPump = modeRef.current === "Pump";
    const suggested = extractNdc(value);

    setRawScanValue(value);
    setDetectedNdc(suggested);
    setResult({
      recognizedScan: false,
      message: "Barcode read. Review or edit the detected NDC, action, and quantity, then submit.",
      rawScanValue: value,
      ndc: suggested,
    });

    setFlash(true);
    setTimeout(() => setFlash(false), 500);

    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.frequency.value = 880;
      gain.gain.value = 0.04;
      oscillator.start();
      oscillator.stop(ctx.currentTime + 0.08);
    } catch {}

    if (isPump) {
      setResult({ recognizedScan: true, message: "Pump barcode read. Review the details and submit the movement.", rawScanValue: value, ndc: suggested, productName: "Infusion Pump" });
      return;
    }
    // Look up the scan without changing inventory so the user can see
    // whether the barcode/NDC is already recognized before submitting.
    try {
      const lookupRes = await fetch("/api/cycle-count/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawScanValue: value }),
      });

      const lookup = await lookupRes.json();

      if (version !== scanVersion.current) return;
      if (lookupRes.ok && lookup.found) {
        setDetectedNdc(lookup.ndc || suggested);
        setResult({
          recognizedScan: true,
          message: "Barcode recognized. Review the scan details below, then submit the inventory change.",
          rawScanValue: value,
          ndc: lookup.ndc || suggested,
          productName: lookup.productName || "",
        });
      } else {
        setResult({
          recognizedScan: false,
          message: "Barcode read. Review or edit the detected NDC, action, and quantity, then submit.",
          rawScanValue: value,
          ndc: lookup.ndc || suggested,
        });
      }
    } catch {
      // Keep the initial red status card if lookup is unavailable.
    }
  }

  async function submitScan() {
    if (busyRef.current) return;
    busyRef.current = true;
    ++scanVersion.current;
    setLoading(true);
    setResult(null);

    try {
      const ndc = normalizeNdc(detectedNdc);

      const res = await fetch(pumpMode ? "/api/pumps" : "/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pumpMode ? { rawScanValue, ndc, scannedBy, notes, location } : { rawScanValue, ndc, action, quantity: Number(quantity), scannedBy, notes, location }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Scan failed");
      setResult(data);

      // Clear Scan Details after a successful submission so the page is ready
      // for the next item while leaving the completed result visible above.
      setRawScanValue("");
      setDetectedNdc("");
      setAction("Remove");
      setQuantity("1");
      setScannedBy("");
      setNotes("");
      setLocation("Pharmacy");
    } catch (error: any) {
      setResult({ success: false, message: error.message || "Scan failed" });
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  function switchMode(next: "Medication" | "Pump") {
    if (busyRef.current) return;
    ++scanVersion.current;
    modeRef.current = next;
    setMode(next); setRawScanValue(""); setDetectedNdc(""); setResult(null);
    setAction("Remove"); setQuantity("1"); setScannedBy(""); setNotes(""); setLocation("Pharmacy");
  }
  const normalizedDetectedNdc = normalizeNdc(detectedNdc);

  return (
    <main className="container">
      <Nav />
      <h1>Inventory NDC Scanner</h1>

      <div className="row"><button disabled={loading||mode==="Medication"} onClick={()=>switchMode("Medication")}>Medication scan</button><button disabled={loading||mode==="Pump"} onClick={()=>switchMode("Pump")}>Pump movement</button></div>
      
      <Scanner key={mode} onScan={onScan} />
      {result && (
        <div className={`card ${
          result.success
            ? "success"
            : result.recognizedScan
              ? "warning"
              : result.unknownScan
                ? "error"
                : result.lowStock
                  ? "warning"
                  : "error"
        }`}>
          <h2>{
            result.success
              ? "Scan Complete"
              : result.unknownScan
                ? "Unknown NDC Logged"
                : "Scan Status"
          }</h2>
          <p>{result.message}</p>
          {result.rawScanValue && <p><strong>Raw Scan:</strong> {result.rawScanValue}</p>}
          {result.ndc && <p><strong>NDC Used:</strong> {result.ndc}</p>}
          {result.productName && <p><strong>Product:</strong> {result.productName}</p>}
          {typeof result.previousQuantity === "number" && <p><strong>Previous Quantity:</strong> {result.previousQuantity}</p>}
          {typeof result.newQuantity === "number" && <p><strong>New Quantity:</strong> {result.newQuantity}</p>}
          {result.lowStock && (
            <p><strong>⚠ Low stock:</strong> current quantity is at or below minimum quantity ({result.minimumQuantity}).</p>
          )}
        </div>
      )}


      <div className={`card ${flash ? "scan-flash success" : ""}`}>
        <h2>Scan Details</h2>

        <label>Raw Scan Value</label>
        <input value={rawScanValue} disabled={loading} onChange={(e) => { ++scanVersion.current; setRawScanValue(e.target.value); setResult(null); }} placeholder="Scan or type barcode value" />

        <label>Detected NDC editable</label>
        <input
          value={detectedNdc}
          disabled={loading} onChange={(e) => { ++scanVersion.current; setDetectedNdc(e.target.value); }}
          placeholder="Review or correct NDC"
        />

        {!pumpMode && <div className="row">
          <div style={{ flex: 1 }}>
            <label>Action</label>
            <select value={action} onChange={(e) => setAction(e.target.value as "Remove" | "Add")}>
              <option>Remove</option>
              <option>Add</option>
            </select>
          </div>

          <div style={{ flex: 1 }}>
            <label>Quantity</label>
            <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Quantity" />
          </div>
        </div>}

        <label>Scanned By</label>
        <input value={scannedBy} onChange={(e) => setScannedBy(e.target.value)} placeholder="Name" />

        <label>Location</label>
        <select value={location} onChange={(e) => setLocation(e.target.value)}>
          <option value="Pharmacy">Pharmacy</option>
          <option value="Patient">Patient</option>
          <option value="PM">PM</option>
          <option value="Suite">Suite</option>
          <option value="Returned to Vendor">Returned to Vendor</option>
          <option value="On-Call Bag">On-Call Bag</option>
        </select>

        <label>Notes</label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />

        <button disabled={loading || !rawScanValue.trim() || (pumpMode ? !scannedBy.trim() : (!normalizedDetectedNdc || !quantity || Number(quantity) < 1))} onClick={submitScan}>
          {loading ? "Submitting..." : pumpMode ? "Submit Pump Movement" : "Submit Inventory Change"}
        </button>
      </div>

    </main>
  );
}
