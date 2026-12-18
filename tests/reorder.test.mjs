// Run with Node 22.18+ or Node 24: node --test tests/reorder.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { productStock, reorderRecords, medicationRecords, prices } from "../src/lib/inventoryValues.ts";

const product = (id, min = 10, max = 30, extra = {}) => ({id, fields: {
  "Product Name": "Same product name", "Product Minimum Quantity": min, "Product Maximum Quantity": max, ...extra
}});
const row = (ndc, qty, id = "p", extra = {}) => ({id: ndc, fields: {
  NDC: ndc, Product: [id], "Current Quantity": qty, ...extra
}});
const p = product("p");

test("two NDCs individually below minimum but combined above minimum: no reorder", () => {
  const records = [row("001", 6), row("002", 7)];
  assert.deepEqual(reorderRecords(records, [p]).records, []);
  assert.equal(productStock(records, [p]).byProduct.get("p").current, 13);
});
test("combined quantity at minimum: one order for maximum minus total", () => {
  const records = [row("001", 4), row("002", 6), row("003", 0)];
  const result = reorderRecords(records, [p]).records;
  assert.equal(result.length, 1);
  assert.equal(result[0].current, 10);
  assert.equal(result[0].suggestedOrder, 20);
  assert.deepEqual(result[0].ndcs, ["001", "002"]);
});
test("one zero NDC cannot trigger reorder if combined stock is sufficient", () => {
  assert.equal(reorderRecords([row("001", 0), row("002", 11)], [p]).records.length, 0);
});
test("all NDCs out of stock: one order for maximum", () => {
  const result = reorderRecords([row("001", 0), row("002", undefined)], [p]).records;
  assert.equal(result.length, 1);
  assert.equal(result[0].suggestedOrder, 30);
  assert.deepEqual(result[0].ndcs, ["001", "002"]);
});
test("separate product IDs with the same name are not combined", () => {
  const result = reorderRecords([row("001", 5), row("002", 15, "q")], [p, product("q")]).records;
  assert.equal(result.length, 1);
  assert.equal(result[0].productId, "p");
  assert.equal(result[0].suggestedOrder, 25);
});
test("maximum is not the reorder trigger", () => {
  assert.equal(reorderRecords([row("001", 15)], [p]).records.length, 0);
});
test("missing or invalid maximum leaves suggestion blank; zero/blank minimum does not trigger", () => {
  assert.equal(reorderRecords([row("001", 3)], [product("p", 10, null)]).records[0].suggestedOrder, null);
  assert.equal(reorderRecords([row("001", 3)], [product("p", 10, 5)]).records[0].suggestedOrder, null);
  assert.equal(reorderRecords([row("001", 0)], [product("p", 0)]).records.length, 0);
  assert.equal(reorderRecords([row("001", 0)], [product("p", null)]).records.length, 0);
});
test("Products threshold takes priority over stale lookup; numeric lookup fallback supported", () => {
  const records = [row("001", 11, "p", {"Product Minimum Quantity": [20]})];
  assert.equal(reorderRecords(records, [p]).records.length, 0);
  assert.equal(reorderRecords(records, [product("p", null)]).records[0].minimum, 20);
});
test("pump products excluded, missing/ambiguous links reported, no new product rows synthesized", () => {
  const products = [p, product("pump", 10, 30, {"Pump?": true}), product("unused")];
  const records = [row("001", 0, "pump"), row("002", 0, "missing"),
    row("003", 2, "p", {Product: ["p", "unused"]}), row("004", 5)];
  const result = reorderRecords(medicationRecords(records, products), products);
  assert.equal(result.unlinkedCount, 2);
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].productId, "p");
});
test("scan warning changes when a sibling NDC is removed, not just the scanned NDC", () => {
  const records = [row("001", 3), row("002", 10)];
  assert.equal(productStock(records, [p]).byProduct.get("p").needsReorder, false);
  records[1].fields["Current Quantity"] = 7;
  assert.equal(productStock(records, [p]).byProduct.get("p").needsReorder, true);
});
test("Inventory pricing remains per NDC, reorder retains 340B and ADM", () => {
  const productWithPrices = product("p", 10, 30, {"Price Each GPO": 2, "Price Each 340B": 1.5, "340B?": true, "ADM?": true});
  const record = row("001", 3);
  assert.deepEqual(prices(record.fields, [productWithPrices]), [2, 1.5, 6, 4.5]);
  const result = reorderRecords([record], [productWithPrices]).records[0];
  assert.equal(result.value340B, "Yes");
  assert.equal(result.adm, "Yes");
});
