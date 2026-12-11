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
export function needsReorder(fields: Fields, products: {id:string;fields:Fields}[] = []): boolean {
  const min = minimum(fields, products);
  return min !== null && min > 0 && (numeric(fields['Current Quantity']) ?? 0) <= min;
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
export function reorderRecords<T extends {fields: Fields}>(records: T[], products: Product[]): T[] {
  const stocked = new Set<string>();
  for (const r of records) {
    if ((numeric(r.fields['Current Quantity']) ?? 0) > 0) {
      for (const id of linkedIds(r.fields)) stocked.add(id);
    }
  }
  return records.filter(r => needsReorder(r.fields, products) &&
    ((numeric(r.fields['Current Quantity']) ?? 0) !== 0 || !linkedIds(r.fields).some(id => stocked.has(id))));
}

export function medicationRecords<T extends {fields: Fields}>(records: T[], products: Product[]): T[] {
  const pumpIds = new Set(products.filter(p => p.fields["Pump?"] === true).map(p => p.id));
  return records.filter(r => !linkedIds(r.fields).some(id => pumpIds.has(id)));
}
