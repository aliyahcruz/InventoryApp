import { requireSession } from "@/lib/authServer";
import { NextRequest, NextResponse } from "next/server";
import { listRecords, createRecord, tableNames } from "@/lib/airtable";
export const dynamic = "force-dynamic";
const locations = ["Pharmacy", "Patient", "PM", "Suite", "Returned to Vendor", "On-Call Bag"];
export async function GET(req: NextRequest) {
  const denied = await requireSession(false);
  if (denied) return denied;
  try {
    const [logs, products] = await Promise.all([listRecords(tableNames.scanLog), listRecords(tableNames.products)]);
    const lookupId = req.nextUrl.searchParams.get("pumpId");
    const latest = new Map<string, any>();
    const timestamp = (r: any) => Date.parse(String(r.fields["Scanned At"] || r.createdTime || ""));
    for (const row of logs) {
      if (row.fields["Scan Type"] !== "Pump") continue;
      const key = String(row.fields["Pump ID"] || "");
      if (!key || (lookupId !== null && (key !== lookupId || !String(row.fields.NDC || "").trim()))) continue;
      const previous = latest.get(key);
      const time = timestamp(row);
      if (!Number.isFinite(time)) throw new Error("Scan Log requires a valid Scanned At created-time field.");
      if (!previous || time > timestamp(previous) || (time === timestamp(previous) && Number(row.fields["Scan ID"] || 0) > Number(previous.fields["Scan ID"] || 0))) latest.set(key, row);
    }
    if (lookupId !== null) return NextResponse.json({ serial: String(latest.get(lookupId)?.fields.NDC || "") });
    return NextResponse.json({ records: Array.from(latest.values()), products: products.filter(p => p.fields["Pump?"] === true) });
  } catch (e: any) { return NextResponse.json({error: e.message}, {status: 500}); }
}
export async function POST(req: NextRequest) {
  const denied = await requireSession(true);
  if (denied) return denied;
  try {
    const b = await req.json();
    const id = typeof b.rawScanValue === "string" ? b.rawScanValue : "";
    const location = String(b.location || ""), by = String(b.scannedBy || "").trim() || process.env.DEFAULT_SCANNED_BY || "Inventory User";
    if (!id.trim() || !locations.includes(location) ) return NextResponse.json({error:"Raw Scan Value and a valid location are required."},{status:400});
    const products = await listRecords(tableNames.products);
    const matches = products.filter(p => String(p.fields["Product Name"] || "").trim().toLowerCase() === "infusion pump");
    if (matches.length !== 1 || matches[0].fields["Pump?"] !== true) return NextResponse.json({error:"Products must contain exactly one Infusion Pump record with Pump? checked."},{status:400});
    const ndc = String(b.ndc || "");
    await createRecord(tableNames.scanLog, {"Pump ID":id,"Pump Product":[matches[0].id],"NDC":ndc,"Raw Scan Value":id,"Scan Type":"Pump","Action":"Move","Location":location,"Notes":String(b.notes || ""),"Scanned By":by});
    return NextResponse.json({success:true, message:"Pump movement recorded.", rawScanValue:id, ndc, productName:String(matches[0].fields["Product Name"])});
  } catch(e:any) { return NextResponse.json({error:e.message},{status:500}); }
}
