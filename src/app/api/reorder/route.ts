import { NextResponse } from "next/server";
import { listRecords, tableNames } from "@/lib/airtable";
import { reorderRecords, medicationRecords } from "@/lib/inventoryValues";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const [records, products] = await Promise.all([listRecords(tableNames.inventory), listRecords(tableNames.products)]);
    return NextResponse.json({records: reorderRecords(medicationRecords(records, products), products)});
  } catch (error: any) {
    return NextResponse.json({error: error.message || "Failed to load reorder records."}, {status:500});
  }
}
