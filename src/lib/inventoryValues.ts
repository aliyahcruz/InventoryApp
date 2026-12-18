type Fields = Record<string, any>;
export function numeric(value: unknown): number | null {
  if (Array.isArray(value)) {
    for (const item of value) { const n = numeric(item); if (n !== null) return n; }
    return null;
  }
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const text = String(value).replace(/[$,]/g, '').trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}
function field(fields: Fields, name: string): unknown {
  const key = Object.keys(fields).find(k => k.trim().toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : fields[key];
}
export function minimum(fields: Fields, products: {id:string; fields:Fields}[] = []): number | null {
  const direct = numeric(field(fields, 'Product Minimum Quantity')) ?? numeric(field(fields, 'Minimum Quantity'));
  if (direct !== null) return direct;
  const ids = Array.isArray(fields.Product) ? fields.Product : [fields.Product];
  for (const id of ids) {
    const p = products.find(p => p.id === id);
    if (p) {
      const n = numeric(field(p.fields, 'Product Minimum Quantity')) ?? numeric(field(p.fields, 'Minimum Quantity'));
      if (n !== null) return n;
    }
  }
  return null;
}
type Product = {id:string; fields:Fields};
function linkedIds(fields: Fields): string[] {
  return (Array.isArray(fields.Product) ? fields.Product : [fields.Product]).filter((id): id is string => typeof id === 'string' && !!id);
}
function productField(fields: Fields, products: Product[], name: string): number | null {
  for (const id of linkedIds(fields)) {
    const product = products.find(p => p.id === id);
    if (product) {
      const value = numeric(field(product.fields, name));
      if (value !== null) return value;
    }
  }
  return null;
}
export function maximum(fields: Fields, products: Product[]): number | null {
  return productField(fields, products, 'Product Maximum Quantity');
}
export function prices(fields: Fields, products: Product[]): (number|null)[] {
  const gpo = productField(fields, products, 'Price Each GPO');
  const b = productField(fields, products, 'Price Each 340B');
  const qty = numeric(fields['Current Quantity']) ?? 0;
  return [gpo, b, gpo === null ? null : qty*gpo, b === null ? null : qty*b];
}
export type ProductStock = {
  productId: string;
  productName: string;
  ndcs: string[];
  current: number;
  minimum: number | null;
  maximum: number | null;
  needsReorder: boolean;
  suggestedOrder: number | null;
  value340B: string;
  adm: string;
};

// Every Inventory record must link to exactly one Product. Never group by
// display name or NDC (different strengths may have similar names).
export function singleProductId(fields: Fields): string | undefined {
  const ids = linkedIds(fields);
  return ids.length === 1 ? ids[0] : undefined;
}

function display(value: unknown): string {
  if (value === true) return "Yes";
  if (value === false) return "No";
  if (Array.isArray(value)) return value.join(", ");
  return value == null ? "" : String(value);
}

export function productStock(records: {fields: Fields}[], products: Product[]) {
  const allProducts = new Map(products.map(p => [p.id, p]));
  const groups = new Map<string, Fields[]>();
  let unlinkedCount = 0;
  for (const record of records) {
    const id = singleProductId(record.fields);
    const product = id ? allProducts.get(id) : undefined;
    if (!id || !product) {
      unlinkedCount++;
      continue;
    }
    if (product.fields["Pump?"] === true) continue;
    const group = groups.get(id);
    if (group) group.push(record.fields);
    else groups.set(id, [record.fields]);
  }

  const byProduct = new Map<string, ProductStock>();
  groups.forEach((rows, id) => {
    const p = allProducts.get(id)!;
    const current = rows.reduce((sum, f) => sum + (numeric(f["Current Quantity"]) ?? 0), 0);
    // Use the product's minimum first. Older bases may only expose the lookup.
    const min = numeric(field(p.fields, "Product Minimum Quantity"))
      ?? numeric(field(p.fields, "Minimum Quantity"))
      ?? rows.map(f => minimum(f)).find(n => n !== null)
      ?? null;
    const max = numeric(field(p.fields, "Product Maximum Quantity"));
    const low = min !== null && min > 0 && current <= min;
    // Keep the prior display rule: hide zero-stock NDCs when any have stock.
    // All rows, including zero-stock rows, are included in the total above.
    const stocked = rows.filter(f => (numeric(f["Current Quantity"]) ?? 0) > 0);
    const ndcs = Array.from(new Set((stocked.length ? stocked : rows)
      .map(f => String(f["NDC"] ?? "").trim()).filter(Boolean))).sort();
    byProduct.set(id, {
      productId: id,
      productName: String(p.fields["Product Name"] ||
        [p.fields["Generic Name"], p.fields["Brand Name"], p.fields["Strength"], p.fields["Dosage Form"]].filter(Boolean).join(" ") || id),
      ndcs,
      current,
      minimum: min,
      maximum: max,
      needsReorder: low,
      suggestedOrder: low && max !== null && min !== null && max >= min
        ? Math.max(0, max - current) : null,
      value340B: display(p.fields["340B?"]),
      adm: display(p.fields["ADM?"]),
    });
  });
  return { byProduct, unlinkedCount };
}

export function reorderRecords(records: {fields: Fields}[], products: Product[]) {
  const { byProduct, unlinkedCount } = productStock(records, products);
  const reorder = Array.from(byProduct.values())
    .filter(p => p.needsReorder)
    .sort((a, b) => a.productName.localeCompare(b.productName, undefined, { sensitivity: "base", numeric: true })
      || a.productId.localeCompare(b.productId));
  return { records: reorder, unlinkedCount };
}

export function medicationRecords<T extends {fields: Fields}>(records: T[], products: Product[]): T[] {
  const pumpIds = new Set(products.filter(p => p.fields["Pump?"] === true).map(p => p.id));
  return records.filter(r => !linkedIds(r.fields).some(id => pumpIds.has(id)));
}
