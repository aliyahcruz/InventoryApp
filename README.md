# Inventory NDC Scanner

Next.js + Airtable inventory scanner for medication inventory.

## Features

- Camera barcode scanning
- Physical USB/Bluetooth scanner mode
- Physical scanner fills barcode without pressing Enter
- Clickable physical scanner input field
- Editable Detected NDC field before submitting
- Extracts suggested 11-digit NDC from raw barcode scans
- Handles common extra trailing check digit
- Preserves Raw Scan Value for audit trail
- Tracks Inventory by NDC
- Supports Products table linked to Inventory
- Logs all known scans in Scan Log
- Logs unknown NDCs in Unknown Scans
- Resolves Unknown Scans into Inventory
- Low-stock warnings and Reorder page

## Vercel Environment Variables

```env
AIRTABLE_API_KEY=
AIRTABLE_BASE_ID=
AIRTABLE_PRODUCTS_TABLE=Products
AIRTABLE_INVENTORY_TABLE=Inventory
AIRTABLE_SCAN_LOG_TABLE=Scan Log
AIRTABLE_UNKNOWN_SCANS_TABLE=Unknown Scans
AIRTABLE_LOW_STOCK_ALERTS_TABLE=Low Stock Alerts
DEFAULT_SCANNED_BY=Inventory User
```

`AIRTABLE_LOW_STOCK_ALERTS_TABLE` is optional.

## Airtable Tables

### Products
- Product Name — Single line text, primary
- Generic Name — Single line text
- Brand Name — Single line text
- Strength — Single line text
- Dosage Form — Single select or text
- Product Minimum Quantity — Number
- Product Maximum Quantity — Number
- Active — Checkbox

### Inventory
- NDC — Single line text, primary, 11 digits only
- Product — Linked record to Products
- Current Quantity — Number
- Product Minimum Quantity — Lookup from Product
- Needs Reorder — Formula
- Barcode Lookup Count — Number
- Location — Single select
- Active — Checkbox
- Last Updated — Last modified time

The legacy Inventory Needs Reorder formula compares single NDCs and is no longer used by the website. See v29 below for product-level logic.

### Scan Log
- Scan ID — Autonumber, primary
- Inventory Item — Linked record to Inventory
- Product — Linked record to Products
- Raw Scan Value — Long text
- NDC — Single line text
- Action — Single select: Add, Remove
- Quantity Change — Number
- Previous Quantity — Number
- New Quantity — Number
- Scanned By — Single line text
- Notes — Long text
- Scanned At — Created time

### Unknown Scans
- Unknown Scan ID — Autonumber, primary
- Raw Scan Value — Long text
- NDC — Single line text
- Action — Single select: Add, Remove
- Quantity — Number
- Scanned By — Single line text
- Notes — Long text
- Resolved — Checkbox
- Resolved By — Single line text
- Resolution Notes — Long text
- Resolved Product — Linked record to Products
- Resolved Inventory Item — Linked record to Inventory
- Scan Date — Created time

### Low Stock Alerts optional
- Alert ID — Autonumber, primary
- Inventory Item — Linked record to Inventory
- Product — Linked record to Products
- NDC — Single line text
- Current Quantity — Number
- Minimum Quantity — Number
- Resolved — Checkbox
- Alert Date — Created time


## v4 Airtable parameter fix

This version removes Airtable API query parameters that can cause:

```text
INVALID_REQUEST_UNKNOWN: Invalid request: parameter validation failed
```

Inventory, Products, and Unknown Scans are loaded with simple pageSize requests, then sorted/filtered inside the app.


## v5 Airtable no-query-params fix

This version removes all Airtable list query parameters including:

- pageSize
- maxRecords
- filterByFormula
- sort

Airtable list requests now use only the table URL. The app filters and sorts records after retrieval.
This is intended to resolve:

```text
INVALID_REQUEST_UNKNOWN: Invalid request: parameter validation failed
```


## v6 Duplicate NDC and Product Name Fix

This version fixes two issues:

1. Unknown Scan resolution no longer creates duplicate Inventory records for the same NDC.
   - It first checks Inventory for an existing NDC.
   - If found, it links the Unknown Scan to the existing Inventory record.
   - If not found, it creates one new Inventory record.

2. Inventory and Reorder pages now display the Product Name instead of Airtable linked record IDs.
   - The app loads Products separately.
   - It maps linked Product record IDs to their Product Name.


## v7 Unknown Scans resolved-link field fix

This version removes required writes to these optional Unknown Scans fields:

- Resolved Product
- Resolved Inventory Item

The app now only requires:

- Resolved
- Resolved By
- Resolution Notes

If you want resolved links in Airtable later, you may add them manually:
- Resolved Product — Linked record to Products
- Resolved Inventory Item — Linked record to Inventory

But they are no longer required for the app to work.


## v8 Unknown Quantity + Scan Log Field Fix

This version fixes:

1. Unknown Scan resolution now applies the unknown scan quantity to Inventory.
   - Add 5 unknown item → new Inventory Current Quantity = 5.
   - If the NDC already exists, Add/Remove quantity is applied to the existing Current Quantity.

2. Scan Log no longer requires the linked field "Inventory Item".
   - This prevents Airtable errors if your Scan Log table does not have that field.
   - Required Scan Log fields are:
     - Raw Scan Value
     - NDC
     - Action
     - Quantity Change
     - Previous Quantity
     - New Quantity
     - Scanned By
     - Notes
     - Scanned At optional Created Time


## v9 Inventory Value Tab

This version adds an Inventory Value tab.

Add these fields to the Products table:

| Field Name | Airtable Field Type |
|---|---|
| Price Each GPO | Currency |
| Price Each 340B | Currency |
| Difference GPO/340B | Formula or Currency |
| Midtown 340B | Currency |

Recommended formula for Difference GPO/340B:

```text
{Price Each GPO} - {Price Each 340B}
```

The Inventory Value page calculates:

- Current Quantity × Price Each GPO
- Current Quantity × Price Each 340B
- Current Quantity × Difference GPO/340B
- Current Quantity × Midtown 340B

Blank cost fields show as — and are excluded from totals.


## v10 Barcode Mapping / Learned NDC Corrections

Create a new Airtable table named `Barcode Mappings` with these fields:

| Field Name | Airtable Field Type | Notes |
|---|---|---|
| Raw Scan Value | Single line text | Primary field; stores the exact scanner output |
| Corrected NDC | Single line text | 11-digit NDC, including leading zeroes |
| Product | Linked record → Products | Product selected when resolving the unknown scan |
| Active | Checkbox | Checked for mappings the app should use |
| Date Added | Created time | Optional |

Recommended environment variable:

```text
AIRTABLE_BARCODE_MAPPINGS_TABLE=Barcode Mappings
```

New scan behavior:

1. Capture the exact Raw Scan Value.
2. Check Barcode Mappings for an exact Raw Scan Value match.
3. If a mapping exists, use Corrected NDC automatically.
4. If no mapping exists, fall back to the normal NDC extraction logic.
5. When an Unknown Scan is resolved, the app creates or updates the mapping automatically.

This prevents the same barcode from repeatedly appearing as unknown after you have corrected it once.


## v11 changes

### Detected NDC
The editable Detected NDC / Corrected NDC is no longer restricted to exactly 11 digits.
The scanner still provides an 11-digit best-effort suggestion when possible, but a user-confirmed value of another length can be submitted, stored in Inventory, and saved in Barcode Mappings.

NDC fields in Airtable should remain **Single line text** so leading zeros are preserved.

### Products table additions
This version reads these additional Products fields exactly as named:

- `340B?`
- `ADM?`
- `Pump?`

Recommended Airtable types:

| Field | Type |
|---|---|
| 340B? | Checkbox (or existing field type if already populated) |
| ADM? | Checkbox (or existing field type if already populated) |
| Pump? | Checkbox |

The Reorder tab now shows `340B?` and `ADM?`.

The new **Pumps** tab shows only Product records where `Pump?` is checked.


## v12 changes

- Removed the Inventory Value tab from site navigation.
- Removed the Inventory Value page and API route.
- Products pricing fields remain unchanged in Airtable.
- Pumps, Reorder, Barcode Mappings, flexible corrected NDC behavior, Inventory, Scan, and Unknown Scans remain unchanged.


## v13 changes

- Scan Details Quantity can now be temporarily cleared while editing instead of automatically reverting to 1.
- Quantity must still be a positive number before Submit Inventory Change can be submitted.
- After a successful inventory submission, all Scan Details fields reset for the next scan.
- The completed scan/status card remains visible above Scan Details.
- Scan Details has been moved to the bottom of the Scan page, beneath the scan result/status area.
- Inventory records are sorted alphabetically by the displayed Product name.


## v14 Cycle Count

This version preserves all v13 changes and adds a new **Cycle Count** tab.

### Cycle Count workflow

1. Scan a product with the camera or physical scanner.
2. The app uses Barcode Mappings first, then the normal NDC extraction logic.
3. If the NDC exists in Inventory, the page displays:
   - Product
   - NDC
   - Location
   - Current Inventory Quantity
4. Select:
   - `✓ Everything OK` when the physical count matches Inventory.
   - `✕ Edit Needed` when the physical count differs.
5. If Edit Needed is selected, enter:
   - Corrected Quantity
   - Notes
   - Corrected By
6. `Submit Correction` updates `Inventory -> Current Quantity`.

### New Airtable table required

Create a table named exactly:

`Cycle Count Log`

Recommended fields:

| Field | Type |
|---|---|
| Cycle Count ID | Autonumber, primary |
| Raw Scan Value | Single line text or Long text |
| NDC | Single line text |
| Status | Single select with `OK` and `Corrected` |
| Previous Quantity | Number |
| Corrected Quantity | Number |
| Notes | Long text |
| Corrected By | Single line text |
| Counted At | Created time (optional) |

The app writes to the Cycle Count Log for both verified counts and corrected counts.

Recommended Vercel environment variable:

`AIRTABLE_CYCLE_COUNT_LOG_TABLE=Cycle Count Log`

If omitted, the code defaults to a table named `Cycle Count Log`.

### Important behavior

Cycle Count scanning itself does **not** change inventory.
Only `Submit Correction` changes `Inventory -> Current Quantity`.
`✓ Everything OK` records the completed cycle count without changing quantity.


## v15 changes

- Inventory page now has an `Export CSV` button.
- Reorder page now has an `Export CSV` button.
- CSV exports include the currently displayed Inventory/Reorder data and open directly in Excel.
- Notes entered in Scan Details are displayed as `Scan Notes` on the Unknown Scans tab when that scan is logged as unknown.
- When a barcode is scanned on the Scan tab, the app performs a read-only lookup before inventory is changed:
  - recognized barcode/NDC: Scan Status is yellow and displays the linked Product
  - unrecognized barcode/NDC: Scan Status is red and continues to show the barcode-read message, Raw Scan, and NDC Used
- Submitting the inventory change continues to use the existing v14 inventory workflow.


## v16 build fix

- Fixed Inventory Export CSV function scope so it can access `filtered` and `productMap`.
- Fixed Reorder Export CSV function scope so it can access `records` and `productsById`.
- All v15 features remain included.


## v17 changes
- Inventory website hides records with Current Quantity of 0 (records remain in Airtable).
- Scan Details now includes Location dropdown: Pharmacy, Patient, PM, Suite, Returned to Vendor, On-Call Bag.
- Scan Log writes the selected Location. Add a `Location` field to Scan Log (recommended: Single select with those six options).
- Unknown Scans also receives Location when an unknown scan is submitted; add the same Location field there if you want this retained.
- Pumps now uses Inventory joined to Products where Pump? is checked and quantity is above zero.
- Pumps shows two tables: Pharmacy; and Patient / Suite / On-Call Bag.
- PM and Returned to Vendor are excluded from both Pumps tables.

## v18
Shared reorder logic reads numeric or lookup minimums, falling back to linked Products if missing. Positive minimums trigger reorder at or below threshold, including zero stock. Inventory still hides nonpositive stock. Four price/value columns and CSV fields use Inventory pricing; missing prices stay blank.

## v19
- Preserve existing minimum threshold; suppress zero-quantity reorder rows when another NDC linked to the same Product has positive quantity. All-zero products retain qualifying NDC rows.
- Inventory pricing and CSV now read Price Each GPO and Price Each 340B from linked Products, not Inventory.
- Reorder and its CSV include Maximum from Products.Product Maximum Quantity.
- Missing prices or maximum remain blank in exports; no new environment variables.

## v20 layout update
- Removed Location from Inventory and Reorder tables and CSV exports.
- Wider compact responsive tables; horizontal scrolling on narrow screens.
- No changes to reorder logic, pricing, or other location workflows.

## v22 combined Scan Log (supersedes v21 Pump Log setup)
Use existing Scan Log with these additional fields: Scan Type (single select Medication, Pump), Pump ID (single line text), Pump Product (link to Products, single record), Scanned At (created time, include time). Add Move to existing Action options. Keep Scan ID as autonumber. Pump movements use existing NDC, Raw Scan Value, Scanned By, Location and Notes fields; quantity fields are omitted. Medication scans and resolved unknown scans automatically write Medication. Historical blank Scan Type records remain untouched and are excluded from the pump dashboard. Pumps displays latest Pump entry per exact Pump ID, using Scanned At and Scan ID as tie breaker. No history table is displayed. No inventory changes are made by pump movements. Existing v21 Pump Log entries are not automatically migrated; retain that table and register current locations in v22, or migrate history separately. No new environment variables required. Set up Airtable fields before deployment.

## v23
Inventory and reorder APIs exclude records linked to Products with Pump? checked; exports inherit this filtering. Pumps page displays current locations only, with a v23 marker to verify deployment. Register individual assets through Pumps; no automatic migration from inventory or old Pump Log, because product NDC and quantity cannot identify individual assets. Pump timestamps use Scanned At or Airtable createdTime. No schema changes beyond v22.

## v24
Pumps page is a read-only two-table dashboard. Register or move pumps using Pump movement on the Scan tab. Combined Scan Log and existing Airtable schema unchanged.

### v25
Pump Movement uses the same Scan Details form as Medication Scan, without Action or Quantity. The server automatically links the unique Products record named Infusion Pump (Pump? checked). Pump ID equals Raw Scan Value; no separate entry. The scanner trims surrounding whitespace as in previous versions. Pump movements write only to Scan Log. Detected NDC is a best-effort editable suggestion, not the pump identifier. Pumps dashboard remains two read-only tables. No new Airtable fields.

## v26
Pump submission no longer requires Scanned By or a numeric NDC. Blank staff names use DEFAULT_SCANNED_BY or Inventory User, matching medication defaults.

### v27 — computed Product lookup compatibility
Keep Scan Log.Product as its existing lookup. Add Pump Product as a single linked record to Products (no lookups). Pump writes and dashboard reads use Pump Product. Medication and unknown-resolution Scan Log writes omit the computed Product field. Existing Inventory and Barcode Mappings Product links are unchanged. Existing medication lookup values depend on the Inventory link being populated; this revision does not add or change that link. Existing pump history without Pump Product needs backfill or a new movement. Check inventory quantities before retrying any failed medication scan because inventory updates precede logging.

## v29 — Product-level reorder (supersedes v18–v20 reorder logic)

- Each Inventory record must link to exactly one Products record through Inventory.Product. Link all interchangeable NDCs for the same product to the **same** Products record. Different strengths or formulations should remain separate products.
- The website totals Current Quantity across every Inventory record linked to that product, including zero-quantity records. It uses the Products record ID rather than the product's display name.
- Products with a positive Product Minimum Quantity trigger reorder when the combined total is at or below that minimum. A missing or zero minimum does not trigger reorder, as in prior versions. The maximum is the restocking target, not the reorder threshold.
- The Reorder tab and CSV contain one row per qualifying product, including Total On Hand, Minimum, Maximum, and Suggested Order = max(0, Product Maximum Quantity - Total On Hand). If the maximum is missing or below the minimum, the suggested amount is blank.
- If any linked NDC has positive stock, zero-stock NDCs are omitted from the displayed NDC list. If all are zero, all associated NDCs display on one product row. Inventory continues to hide nonpositive NDC rows.
- Inventory still displays quantities and price extensions per NDC, and now also displays the repeated Product On Hand total and product-level reorder flag. Do not sum repeated Product On Hand values in the Inventory export; use the Reorder export for one row per product.
- Scan success warnings use the combined projected product quantity after the change. Pump tracking and saved serial numbers are preserved.
- Pump products remain excluded. Missing/ambiguous Product links are excluded from aggregation and reported on Reorder. Products with no Inventory records at all are not added to the reorder list; retain zero-quantity Inventory rows for products that should continue to be monitored.
- The old Airtable Inventory Needs Reorder formula may still display per-NDC results in Airtable itself. It is ignored by the website and does not have to be changed for deployment. If you use Airtable automations based on that old formula, update those separately.
- Example: product minimum 10/max 30; NDC A has 4, NDC B has 6: one suggestion for 20 units. If A has 6 and B has 7, no reorder.
- No additional Airtable fields, writes, environment variables, or dependencies are introduced. Suggested order is informational and does not place an order.
- Run logic regression tests locally with Node 22.18+ or Node 24: `node --test tests/reorder.test.mjs`. Deploy by unzipping this package and uploading its contents at the root of the existing repository (package.json must be at the root). Keep your Vercel environment variables. Do not commit credentials.

## v30 — Inventory display
Removed the Product On Hand column from Inventory and its CSV. Product-level reorder calculations and the Reorder tab remain unchanged. The Inventory reorder warning still uses the combined on-hand quantity. No new Airtable fields or environment variables are required for v30.

## v30-OTP optional authenticated package
Same v30 Inventory column removal and product-level reorder functionality. Passwordless email-code sign-in with verified @umm.edu addresses and fixed 24-hour app session. See [setup/OTP-SETUP.md](setup/OTP-SETUP.md) for exact Supabase and Vercel steps. The included setup/restrict-umm-signups.sql adds a Supabase signup domain hook. All Airtable calls are protected; no Airtable schema changes.
