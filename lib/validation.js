import { randomUUID } from "node:crypto";
import { analyze, schemas } from "../model.js";
export function check(ok, message = "Access denied", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function required(value) {
  check(
    typeof value === "string" && value.trim() && value.length <= 1000,
    "Enter a valid name or value.",
  );
  return value.trim();
}
export function record(section, row) {
  const result = { id: randomUUID() };
  for (const [field, type] of Object.entries(schemas[section])) {
    const v = row[field];
    if (Array.isArray(type)) {
      check(type.includes(v), "Invalid " + field);
      result[field] = v;
    } else if (["percent", "days", "qty", "money"].includes(type)) {
      const positive = type === "qty" || field === "rate";
      check(
        typeof v === "number" &&
          Number.isFinite(v) &&
          v >= 0 &&
          v <= 1e12 &&
          (!positive || v > 0) &&
          (type !== "percent" || v <= 100) &&
          (type !== "days" || Number.isInteger(v)),
        "Check " + field + " in " + section,
      );
      result[field] = v;
    } else {
      result[field] = type === "optional" && !v ? "" : required(v);
      if (type === "date")
        check(
          /^\d{4}-\d\d-\d\d$/.test(v) &&
            Number.isFinite(Date.parse(v)) &&
            new Date(v).toISOString().startsWith(v),
          "Check " + field + " date",
        );
    }
  }
  return result;
}
export function validate(data) {
  for (const [key, field] of Object.entries({
    BOQ: "material",
    Vendors: "vendor",
    Budget: "code",
    Orders: "reference",
    Bills: "reference",
    Schedule: "activity",
  })) {
    check(
      new Set(data[key].map((r) => r[field].toLowerCase())).size ===
        data[key].length,
      "Duplicate " + field + " in " + key,
    );
  }
  for (const row of [
    ...data.Quotes,
    ...data.Orders,
    ...data.Inventory,
    ...data.Requests,
  ])
    check(
      data.BOQ.some((m) => m.material === row.material),
      "Material missing from BOQ or still in use.",
    );
  for (const row of [...data.Quotes, ...data.Orders, ...data.Bills])
    check(
      data.Vendors.some((v) => v.vendor === row.vendor),
      "Vendor missing or still in use.",
    );
  for (const row of data.Bills)
    check(
      data.Budget.some((b) => b.code === row.code),
      "Bill needs an existing budget code.",
    );
  for (const t of data.Schedule)
    check(t.finish >= t.start, "Finish must follow start.");
  for (const t of data.Inventory)
    if (t.order)
      check(
        t.movement === "Receipt" &&
          data.Orders.some(
            (o) =>
              o.reference === t.order &&
              o.material === t.material &&
              o.status === "Open",
          ),
        "Use a matching open PO for receipts.",
      );
  const analysis = analyze(data);
  check(
    analysis.orders.every((o) => o.outstanding >= 0),
    "Receipt exceeds order balance.",
  );
  check(
    analysis.materials.every((m) => m.stock >= 0 && m.issued >= 0),
    "Insufficient stock or issued quantity.",
  );
}
