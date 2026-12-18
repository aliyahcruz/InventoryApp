import { requireSession } from "@/lib/authServer";
export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { listRecords, tableNames } from "@/lib/airtable";

import { medicationRecords } from "@/lib/inventoryValues";

export async function GET() {
  const denied = await requireSession(false);
  if (denied) return denied;
  try {
    const [inventory, products] = await Promise.all([listRecords(tableNames.inventory), listRecords(tableNames.products)]);
    const records = medicationRecords(inventory, products);

    records.sort((a: any, b: any) =>
      String(a.fields["NDC"] || "").localeCompare(String(b.fields["NDC"] || ""))
    );

    return NextResponse.json({ records });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to load inventory." }, { status: 500 });
  }
}
