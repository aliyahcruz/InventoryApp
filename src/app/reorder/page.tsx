"use client";

import { useEffect, useState } from "react";
import type { ProductStock } from "@/lib/inventoryValues";
import Nav from "@/components/Nav";
import { downloadCsv } from "@/lib/exportCsv";

const headers = ["NDCs", "Product", "340B?", "ADM?", "Total On Hand", "Minimum", "Maximum", "Suggested Order"];

export default function ReorderPage() {
  const [records, setRecords] = useState<ProductStock[]>([]);
  const [unlinkedCount, setUnlinkedCount] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError("");
    setRecords([]);
    setUnlinkedCount(0);
    try {
      const res = await fetch("/api/reorder", {cache: "no-store"});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load reorder page");
      setRecords(data.records || []);
      setUnlinkedCount(data.unlinkedCount || 0);
    } catch (err: any) {
      setError(err.message || "Failed to load reorder page");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function exportReorder() {
    downloadCsv(
      `reorder-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      records.map(r => [
        r.ndcs.join(", "), r.productName, r.value340B, r.adm,
        r.current, r.minimum, r.maximum, r.suggestedOrder,
      ])
    );
  }

  return (
    <main className="container wide-table-page">
      <Nav />
      <h1>Reorder</h1>
      <p>One row per product. Total On Hand combines inventory across all linked NDCs. Products at or below their minimum are shown; the suggested order brings the combined stock up to the maximum.</p>
      <div className="card">
        <div className="row">
          <button type="button" onClick={load} disabled={loading}>{loading ? "Loading..." : "Refresh"}</button>
          <button type="button" className="secondary" onClick={exportReorder} disabled={loading || records.length === 0}>Export CSV</button>
        </div>
      </div>
      {error && <div className="card error">{error}</div>}
      {unlinkedCount > 0 && <div className="card warning">{unlinkedCount} inventory record(s) have missing or ambiguous Product links and cannot be included. Correct the Product links in Airtable before ordering.</div>}
      <div className="table-scroll"><table className="compact-reorder-table product-reorder-table">
        <thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {records.map(r => (
            <tr key={r.productId} className="low">
              <td>{r.ndcs.join(", ")}</td>
              <td>{r.productName}</td>
              <td>{r.value340B}</td>
              <td>{r.adm}</td>
              <td>{r.current}</td>
              <td>{r.minimum ?? "—"}</td>
              <td>{r.maximum ?? "—"}</td>
              <td>{r.suggestedOrder === null ? "—" : <strong>{r.suggestedOrder}</strong>}</td>
            </tr>
          ))}
          {!loading && !error && records.length === 0 && <tr><td colSpan={headers.length}>No products currently meet the reorder threshold.</td></tr>}
        </tbody>
      </table></div>
      <p>NDCs with zero stock are hidden in the list when another linked NDC has stock. A blank suggested order means the product maximum is missing or below the minimum. Review before ordering.</p>
    </main>
  );
}
