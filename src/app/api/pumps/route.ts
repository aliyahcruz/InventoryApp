import { NextRequest, NextResponse } from "next/server";
import { listRecords, createRecord, tableNames } from "@/lib/airtable";
export const dynamic = "force-dynamic";
const locations = ["Pharmacy", "Patient", "PM", "Suite", "Returned to Vendor", "On-Call Bag"];
export async function GET() {
  try {
    const [logs, products] = await Promise.all([listRecords(tableNames.scanLog), listRecords(tableNames.products)]);
    const latest = new Map<string, any>();
    const timestamp = (r: any) => Date.parse(String(r.fields["Scanned At"] || r.createdTime || ""));
    for (const row of logs) {
      if (row.fields["Scan Type"] !== "Pump") continue;
      const key = String(row.fields["Pump ID"] || "").trim();
      if (!key) continue;
      const previous = latest.get(key);
      const time = timestamp(row);
      if (!Number.isFinite(time)) throw new Error("Scan Log requires a valid Scanned At created-time field.");
      if (!previous || time > timestamp(previous) || (time === timestamp(previous) && Number(row.fields["Scan ID"] || 0) > Number(previous.fields["Scan ID"] || 0))) latest.set(key, row);
    }
    return NextResponse.json({ records: Array.from(latest.values()), products: products.filter(p => p.fields["Pump?"] === true) });
  } catch (e: any) { return NextResponse.json({error: e.message}, {status: 500}); }
}
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const id = String(b.pumpId || "").trim(), productId = String(b.productId || ""), location = String(b.location || ""), by = String(b.recordedBy || "").trim();
    if (!id || !productId || !locations.includes(location) || !by) return NextResponse.json({error:"Pump ID, product, location and recorded by are required."},{status:400});
    const products = await listRecords(tableNames.products);
    if (!products.some(p => p.id === productId && p.fields["Pump?"] === true)) return NextResponse.json({error:"Select a valid pump product."},{status:400});
    await createRecord(tableNames.scanLog, {"Pump ID":id,"Product":[productId],"NDC":String(b.ndc || "").trim(),"Raw Scan Value":id,"Scan Type":"Pump","Action":"Move","Location":location,"Notes":String(b.notes || ""),"Scanned By":by});
    return NextResponse.json({success:true});
  } catch(e:any) { return NextResponse.json({error:e.message},{status:500}); }
}
