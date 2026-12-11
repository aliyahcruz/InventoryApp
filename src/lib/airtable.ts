type AirtableRecord<T = Record<string, any>> = {
  id: string;
  fields: T;
};

const apiKey = process.env.AIRTABLE_API_KEY;
const baseId = process.env.AIRTABLE_BASE_ID;

export const tableNames = {
  products: process.env.AIRTABLE_PRODUCTS_TABLE || "Products",
  inventory: process.env.AIRTABLE_INVENTORY_TABLE || "Inventory",
  scanLog: process.env.AIRTABLE_SCAN_LOG_TABLE || "Scan Log",
  unknownScans: process.env.AIRTABLE_UNKNOWN_SCANS_TABLE || "Unknown Scans",
  lowStockAlerts: process.env.AIRTABLE_LOW_STOCK_ALERTS_TABLE || "",
  barcodeMappings: process.env.AIRTABLE_BARCODE_MAPPINGS_TABLE || "Barcode Mappings",
  cycleCountLog: process.env.AIRTABLE_CYCLE_COUNT_LOG_TABLE || "Cycle Count Log",
  pumpLog: process.env.AIRTABLE_PUMP_LOG_TABLE || "Pump Log",
};

function assertConfig() {
  if (!apiKey || !baseId) {
    throw new Error("Missing AIRTABLE_API_KEY or AIRTABLE_BASE_ID.");
  }
}

function tableUrl(tableName: string): string {
  assertConfig();
  return `https://api.airtable.com/v0/${baseId}/${encodeURIComponent(tableName)}`;
}

async function airtableFetch<T>(url: string, init?: RequestInit): Promise<T> {
  assertConfig();

  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    throw new Error(`Airtable request failed: ${JSON.stringify(data)}`);
  }

  return data as T;
}

export async function listRecords<T = Record<string, any>>(
  tableName: string
): Promise<AirtableRecord<T>[]> {
  const base = tableUrl(tableName);
  const records: AirtableRecord<T>[] = [];
  let offset: string | undefined;

  do {
    const url = new URL(base);
    if (offset) url.searchParams.set("offset", offset);

    const data = await airtableFetch<{ records: AirtableRecord<T>[]; offset?: string }>(url.toString());
    records.push(...(data.records || []));
    offset = data.offset;
  } while (offset);

  return records;
}

export async function createRecord<T = Record<string, any>>(
  tableName: string,
  fields: Record<string, any>
): Promise<AirtableRecord<T>> {
  const data = await airtableFetch<{ records: AirtableRecord<T>[] }>(tableUrl(tableName), {
    method: "POST",
    body: JSON.stringify({ records: [{ fields }] }),
  });

  return data.records[0];
}

export async function updateRecord<T = Record<string, any>>(
  tableName: string,
  id: string,
  fields: Record<string, any>
): Promise<AirtableRecord<T>> {
  const data = await airtableFetch<{ records: AirtableRecord<T>[] }>(tableUrl(tableName), {
    method: "PATCH",
    body: JSON.stringify({ records: [{ id, fields }] }),
  });

  return data.records[0];
}

export async function findInventoryByNdc(ndc: string) {
  const records = await listRecords(tableNames.inventory);
  return records.find((record: any) => String(record.fields["NDC"] || "").replace(/\D/g, "") === ndc) || null;
}

export async function findUnknownScanById(id: string) {
  const records = await listRecords(tableNames.unknownScans);
  return records.find((record: any) => record.id === id) || null;
}

export async function getMinimumQuantity(inventoryRecord: AirtableRecord): Promise<number> {
  const raw = inventoryRecord.fields["Product Minimum Quantity"];
  if (Array.isArray(raw)) return Number(raw[0] || 0);
  return Number(raw || 0);
}


export async function findBarcodeMappingByRawScan(rawScanValue: string) {
  const target = String(rawScanValue || "").trim();
  if (!target) return null;
  const records = await listRecords(tableNames.barcodeMappings);
  return records.find((record: any) =>
    String(record.fields["Raw Scan Value"] || "").trim() === target &&
    record.fields["Active"] !== false
  ) || null;
}
