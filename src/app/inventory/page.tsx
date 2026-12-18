"use client";

import { useEffect, useMemo, useState } from "react";
import { productStock, singleProductId, prices, numeric } from "@/lib/inventoryValues";
import Nav from "@/components/Nav";
import { downloadCsv } from "@/lib/exportCsv";

function productLabel(product: any) {
  const f = product?.fields || {};

  return (
    f["Product Name"] ||
    [f["Generic Name"], f["Brand Name"], f["Strength"], f["Dosage Form"]].filter(Boolean).join(" ") ||
    product?.id ||
    ""
  );
}

function linkedProductName(productValue: any, productMap: Record<string, string>) {
  if (!productValue) return "";
  if (Array.isArray(productValue)) {
    return productValue.map((id) => productMap[id] || id).join(", ");
  }
  return productMap[productValue] || String(productValue);
}

export default function InventoryPage() {
  const [records, setRecords] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const productMap = useMemo(() => {
    const map: Record<string, string> = {};
    products.forEach((p) => {
      map[p.id] = productLabel(p);
    });
    return map;
  }, [products]);

  // Compute from the complete inventory, not the filtered table or search results.
  const stock = useMemo(() => productStock(records, products).byProduct, [records, products]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [inventoryRes, productsRes] = await Promise.all([
        fetch("/api/inventory"),
        fetch("/api/products"),
      ]);

      const inventoryData = await inventoryRes.json();
      const productsData = await productsRes.json();

      if (!inventoryRes.ok) throw new Error(inventoryData.error || "Failed to load inventory");
      if (!productsRes.ok) throw new Error(productsData.error || "Failed to load products");

      setRecords(inventoryData.records || []);
      setProducts(productsData.records || []);
    } catch (err: any) {
      setError(err.message || "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();

    const positiveQuantityRecords = records.filter(
      (r) => (numeric(r.fields["Current Quantity"]) ?? 0) > 0
    );

    const matching = !q
      ? [...positiveQuantityRecords]
      : positiveQuantityRecords.filter((r) => {
          const productName = linkedProductName(r.fields["Product"], productMap);
          const searchable = JSON.stringify({ ...r.fields, productName }).toLowerCase();
          return searchable.includes(q);
        });

    return matching.sort((a, b) => {
      const productA = linkedProductName(a.fields["Product"], productMap);
      const productB = linkedProductName(b.fields["Product"], productMap);

      return productA.localeCompare(productB, undefined, {
        sensitivity: "base",
        numeric: true,
      });
    });
  }, [records, query, productMap]);

  function exportInventory() {
    const rows = filtered.map((r) => {
      const current = (numeric(r.fields["Current Quantity"]) ?? 0);
      const group = stock.get(singleProductId(r.fields) || "");
      const min = group?.minimum;
      const low = group?.needsReorder;
      const productName = linkedProductName(r.fields["Product"], productMap);

      return [
        r.fields["NDC"] || "",
        productName,
        current,
        group?.current ?? "",
        min ?? "",
        low ? "Needs reorder" : "",
        ...prices(r.fields, products).map(v => v === null ? "" : v.toFixed(2)),
      ];
    });

    downloadCsv(
      `inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      ["NDC", "Product", "NDC On Hand", "Product On Hand", "Product Minimum", "Reorder", "Price Each GPO", "Price Each 340B", "Total Value GPO", "Total Value 340B"],
      rows
    );
  }

  return (
    <main className="container wide-table-page">
      <Nav />
      <h1>Inventory</h1>
      <p>Reorder flags use the combined on-hand quantity across all NDCs linked to the product.</p>

      <div className="card">
        <div className="row">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search NDC, product, location..." />
          <button onClick={load} disabled={loading}>{loading ? "Loading..." : "Refresh"}</button>
          <button type="button" className="secondary" onClick={exportInventory} disabled={filtered.length === 0}>Export CSV</button>
        </div>
      </div>

      {error && <div className="card error">{error}</div>}

      <div className="table-scroll"><table className="compact-inventory-table">
        <thead>
          <tr>
            <th>NDC</th>
            <th>Product</th>
            <th>NDC On Hand</th>
            <th>Product On Hand</th>
            <th>Product Minimum</th>
            <th>Reorder</th>
            <th>Price Each GPO</th><th>Price Each 340B</th><th>Total Value GPO</th><th>Total Value 340B</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((r) => {
            const current = (numeric(r.fields["Current Quantity"]) ?? 0);
            const group = stock.get(singleProductId(r.fields) || "");
            const min = group?.minimum;
            const low = group?.needsReorder;
            const productName = linkedProductName(r.fields["Product"], productMap);

            return (
              <tr key={r.id} className={low ? "low" : ""}>
                <td>{r.fields["NDC"]}</td>
                <td>{productName}</td>
                <td>{current}</td>
                <td>{group?.current ?? "—"}</td>
                <td>{min ?? ""}</td>
                <td>{low ? "⚠ Needs reorder" : ""}</td>
                {prices(r.fields, products).map((v, i) => <td key={i}>{v === null ? "—" : v.toLocaleString("en-US", {style:"currency",currency:"USD"})}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </main>
  );
}
