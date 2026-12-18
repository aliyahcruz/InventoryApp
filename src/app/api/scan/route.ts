import { requireSession } from "@/lib/authServer";
import { NextRequest, NextResponse } from "next/server";
import { createRecord, findBarcodeMappingByRawScan, listRecords, tableNames, updateRecord } from "@/lib/airtable";
import { productStock, singleProductId } from "@/lib/inventoryValues";
import { extractNdc, normalizeNdc } from "@/lib/ndc";

export async function POST(req: NextRequest) {
  const denied = await requireSession(true);
  if (denied) return denied;
  try {
    const body = await req.json();

    const rawScanValue = String(body.rawScanValue || body.barcode || "");
    const userProvidedNdc = normalizeNdc(String(body.ndc || ""));
    const barcodeMapping = rawScanValue ? await findBarcodeMappingByRawScan(rawScanValue) : null;
    const mappedNdcCandidate = barcodeMapping ? normalizeNdc(String(barcodeMapping.fields["Corrected NDC"] || "")) : "";
    const mappedNdc = mappedNdcCandidate;
    const extractedNdc = extractNdc(rawScanValue);
    const ndc = mappedNdc || userProvidedNdc || extractedNdc;

    const action = body.action === "Add" ? "Add" : "Remove";
    const quantity = Math.max(1, Number(body.quantity || 1));
    const scannedBy = String(body.scannedBy || process.env.DEFAULT_SCANNED_BY || "Inventory User");
    const notes = String(body.notes || "");
    const location = String(body.location || "Pharmacy");

    if (!rawScanValue) {
      return NextResponse.json({ error: "Raw Scan Value is required." }, { status: 400 });
    }

    if (!ndc) {
      await createRecord(tableNames.unknownScans, {
        "Raw Scan Value": rawScanValue,
        "NDC": ndc || "",
        "Action": action,
        "Quantity": quantity,
        "Scanned By": scannedBy,
        "Notes": notes || "Could not determine an NDC from raw scan value.",
        "Location": location,
        "Resolved": false,
      });

      return NextResponse.json({
        success: false,
        unknownScan: true,
        message: "An NDC was not provided. Raw scan was logged for review.",
        rawScanValue,
        ndc: ndc || "",
      });
    }

    const inventory = await listRecords(tableNames.inventory);
    const inventoryRecord = inventory.find(record => String(record.fields["NDC"] || "").replace(/\D/g, "") === ndc);

    if (!inventoryRecord) {
      await createRecord(tableNames.unknownScans, {
        "Raw Scan Value": rawScanValue,
        "NDC": ndc,
        "Action": action,
        "Quantity": quantity,
        "Scanned By": scannedBy,
        "Notes": notes || "NDC not found in Inventory.",
        "Location": location,
        "Resolved": false,
      });

      return NextResponse.json({
        success: false,
        unknownScan: true,
        message: "NDC was not found in Inventory. It was logged in Unknown Scans for review.",
        rawScanValue,
        ndc,
      });
    }

    const previousQuantity = Number(inventoryRecord.fields["Current Quantity"] || 0);
    const quantityChange = action === "Add" ? quantity : -quantity;
    const newQuantity = previousQuantity + quantityChange;
    // Read product thresholds before changing inventory, so a failed lookup
    // does not leave an unapplied or misleading scan result.
    const products = await listRecords(tableNames.products);
    const projectedInventory = inventory.map(record => record.id === inventoryRecord.id
      ? { ...record, fields: { ...record.fields, "Current Quantity": newQuantity } }
      : record);
    const stock = productStock(projectedInventory, products).byProduct.get(singleProductId(inventoryRecord.fields) || "");
    const minimumQuantity = stock?.minimum ?? null;
    const productCurrentQuantity = stock?.current ?? null;
    const barcodeLookupCount = Number(inventoryRecord.fields["Barcode Lookup Count"] || 0) + 1;

    await updateRecord(tableNames.inventory, inventoryRecord.id, {
      "Current Quantity": newQuantity,
      "Barcode Lookup Count": barcodeLookupCount,
    });

    // Field-safe Scan Log: this does not require linked fields like "Inventory Item" or "Product".
    await createRecord(tableNames.scanLog, {
        "Scan Type": "Medication",
      "Raw Scan Value": rawScanValue,
      "NDC": ndc,
      "Action": action,
      "Quantity Change": quantityChange,
      "Previous Quantity": previousQuantity,
      "New Quantity": newQuantity,
      "Scanned By": scannedBy,
      "Notes": notes,
      "Location": location,
    });

    const lowStock = stock?.needsReorder ?? false;

    return NextResponse.json({
      success: true,
      message: "Inventory updated successfully.",
      rawScanValue,
      ndc,
      previousQuantity,
      newQuantity,
      minimumQuantity,
      productCurrentQuantity,
      lowStock,
      usedBarcodeMapping: !!mappedNdc,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Scan failed." }, { status: 500 });
  }
}
