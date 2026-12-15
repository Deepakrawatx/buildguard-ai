import * as XLSX from "xlsx/xlsx.mjs";
import { empty, schemas } from "./model.js";
const clean = (s) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const aliases = {
  material: ["item", "description", "material description", "item description"],
  required: ["quantity", "qty", "required qty", "required quantity", "boq qty"],
  unit: ["uom"],
  vendor: ["supplier", "vendor name"],
  rate: ["unit rate mt", "unit rate", "price", "quoted rate"],
  activity: ["work package", "task"],
  planned: ["planned progress", "plan progress"],
  actual: ["actual progress", "completed"],
  approved: ["planned cost", "budget", "budgeted cost"],
  projected: ["actual projected", "actual cost", "projected cost"],
  quantity: ["ordered qty", "po qty", "available qty", "stock", "qty"],
  code: ["package", "cost code", "cost head"],
  reference: ["po no", "po number"],
  days: ["delivery days", "lead time"],
  terms: ["payment terms"],
  delivery: ["delivery date"],
  start: ["start date"],
  finish: ["end date"],
};
export function readWorkbook(buffer) {
  const wb = XLSX.read(buffer, { cellDates: false });
  const data = empty();
  const names = {
    BOQ: ["bill of quantities"],
    Orders: ["purchase orders", "purchase order", "po"],
    Quotes: ["vendor quotes", "quotations"],
    Inventory: ["stock"],
    Budget: ["cost control"],
    Schedule: ["programme"],
  };
  for (const [key, fields] of Object.entries(schemas)) {
    const sheet = wb.SheetNames.find((n) =>
      [clean(key), ...(names[key] || [])].includes(clean(n)),
    );
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], {
      header: 1,
      defval: "",
    });
    const start = rows.findIndex(
      (row) =>
        row.filter((x) => x !== "").length > 1 ||
        (key === "Vendors" && clean(row[0]) === "vendor"),
    );
    if (start < 0) continue;
    const header = rows[start].map(clean);
    for (const cells of rows.slice(start + 1)) {
      if (!cells.some((v) => v !== "")) continue;
      const row = {};
      for (const [name, type] of Object.entries(fields)) {
        let i = header.indexOf(name);
        if (i < 0) i = header.findIndex((h) => aliases[name]?.includes(h));
        let v = cells[i] ?? "";
        if (type === "date" && typeof v === "number") {
          const { y, m, d } = XLSX.SSF.parse_date_code(v, {
            date1904: wb.Workbook?.WBProps?.date1904,
          });
          v = [y, String(m).padStart(2, "0"), String(d).padStart(2, "0")].join(
            "-",
          );
        }
        if (["percent", "money", "qty", "days"].includes(type) && v !== "") {
          const cell =
            wb.Sheets[sheet][
              XLSX.utils.encode_cell({ r: rows.indexOf(cells), c: i })
            ];
          v =
            Number(String(v).replace(/[₹,%\s]/g, "")) *
            (type === "percent" &&
            Number(v) <= 1 &&
            cell?.w?.includes("%") &&
            typeof cells[i] === "number"
              ? 100
              : 1);
        }
        row[name] = v;
      }
      if (key === "Inventory") {
        const sourceUnit = cells[header.indexOf("unit")];
        const material = data.BOQ.find((m) => m.material === row.material);
        if (
          sourceUnit &&
          material &&
          clean(sourceUnit) !== clean(material.unit)
        )
          throw Error("Inventory unit mismatch for " + row.material);
        if (row.quantity === 0) continue;
        row.movement ||= "Opening";
        row.date ||= new Date().toISOString().slice(0, 10);
      }
      if (key === "BOQ") row.code ||= row.activity || row.material;
      if (key === "Orders") {
        row.status ||= "Open";
        if (!row.rate && header.includes("po value"))
          row.rate = Number(cells[header.indexOf("po value")]) / row.quantity;
      }
      data[key].push(row);
    }
  }
  if (!data.BOQ.length)
    throw Error("Include a BOQ sheet with material, unit, quantity and rate.");
  for (const row of [...data.Orders, ...data.Quotes, ...data.Bills])
    if (!data.Vendors.some((v) => v.vendor === row.vendor))
      data.Vendors.push({ vendor: row.vendor });
  return data;
}
export function exportWorkbook(p) {
  const wb = XLSX.utils.book_new();
  for (const [key, fields] of Object.entries(schemas)) {
    const cols = Object.keys(fields);
    const rows = [cols, ...p.data[key].map((r) => cols.map((c) => r[c]))];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), key);
  }
  XLSX.writeFile(wb, p.name + ".xlsx");
}
