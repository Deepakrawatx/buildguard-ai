export const schemas = {
  BOQ: {
    material: "text",
    unit: "text",
    required: "qty",
    rate: "money",
    code: "text",
    activity: "optional",
  },
  Vendors: { vendor: "text", contact: "optional", notes: "optional" },
  Quotes: {
    material: "material",
    vendor: "vendor",
    rate: "money",
    days: "days",
    terms: "text",
    freight: "optional",
  },
  Requests: {
    material: "material",
    quantity: "qty",
    needed: "date",
    reason: "text",
    status: ["Pending", "Approved", "Declined"],
  },
  Orders: {
    reference: "text",
    material: "material",
    vendor: "vendor",
    quantity: "qty",
    rate: "money",
    delivery: "date",
    status: ["Pending", "Open", "Cancelled"],
  },
  Inventory: {
    material: "material",
    movement: ["Opening", "Receipt", "Issue", "Return"],
    quantity: "qty",
    order: "optional",
    date: "date",
    notes: "optional",
  },
  Schedule: {
    activity: "text",
    start: "date",
    finish: "date",
    planned: "percent",
    actual: "percent",
  },
  Budget: { code: "text", approved: "money", projected: "money" },
  Bills: {
    reference: "text",
    vendor: "vendor",
    code: "text",
    amount: "money",
    status: ["Pending", "Approved", "Paid", "Declined"],
  },
  "Site diary": {
    date: "date",
    activity: "text",
    progress: "text",
    blockers: "optional",
  },
};
export const roles = {
  Owner: ["*"],
  Manager: Object.keys(schemas).concat("Documents"),
  Procurement: ["Vendors", "Quotes", "Requests", "Orders"],
  Engineer: ["Schedule", "Inventory", "Site diary", "Documents"],
  Finance: ["Budget", "Bills", "Documents"],
  Viewer: [],
};
export const can = (role, section) =>
  role === "Owner" || roles[role].includes(section);
export const approver = (role) => ["Owner", "Manager"].includes(role);
export const empty = () =>
  Object.fromEntries(Object.keys(schemas).map((k) => [k, []]));
export const round = (n) => Math.round(n * 1e6) / 1e6;
export const money = (n) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const sum = (rows, fn) => round(rows.reduce((v, r) => v + fn(r), 0));
export function analyze(data) {
  const risks = [];
  const orders = data.Orders.map((o) => {
    const received = sum(
      data.Inventory.filter((t) => t.order === o.reference),
      (t) => t.quantity,
    );
    const outstanding = o.status === "Open" ? round(o.quantity - received) : 0;
    return { ...o, received, outstanding, value: round(o.quantity * o.rate) };
  });
  const materials = data.BOQ.map((b) => {
    const moves = data.Inventory.filter((t) => t.material === b.material);
    const issued = sum(moves, (t) =>
      t.movement === "Issue"
        ? t.quantity
        : t.movement === "Return"
          ? -t.quantity
          : 0,
    );
    const stock = round(
      sum(moves, (t) =>
        ["Receipt", "Opening"].includes(t.movement) ? t.quantity : 0,
      ) - issued,
    );
    const ordered = sum(
      orders.filter((o) => o.material === b.material),
      (o) => o.outstanding,
    );
    const gap = Math.max(0, round(b.required - issued - stock - ordered));
    const quotes = data.Quotes.filter((q) => q.material === b.material);
    const minRate = Math.min(...quotes.map((q) => q.rate)),
      maxDays = Math.max(1, ...quotes.map((q) => q.days));
    const ranked = quotes
      .map((q) => {
        const payment = /advance/i.test(q.terms)
          ? 50
          : /30 days/i.test(q.terms)
            ? 100
            : 70;
        return {
          ...q,
          score: Math.round(
            (50 * minRate) / q.rate +
              35 * (1 - (0.6 * q.days) / maxDays) +
              0.15 * payment,
          ),
          estimate: round(gap * q.rate),
        };
      })
      .sort((a, b) => b.score - a.score || a.rate - b.rate);
    const best = ranked[0];
    const task = data.Schedule.find((t) => t.activity === b.activity);
    if (gap)
      risks.push({
        source: "BOQ",
        critical: gap / b.required >= 0.25,
        title: gap + " " + b.unit + " short · " + b.material,
        detail: [
          b.activity,
          task && task.actual + "% complete",
          stock + " in stock",
          ordered + " on order",
          best
            ? "Review " + best.vendor + " · " + best.days + " days"
            : "Request vendor quotes",
        ]
          .filter(Boolean)
          .join(" · "),
      });
    return { ...b, stock, issued, ordered, gap, ranked };
  });
  const schedule = data.Schedule.map((t) => {
    const lag = round(t.planned - t.actual);
    if (lag > 0)
      risks.push({
        source: "Schedule",
        critical: lag >= 8,
        title: t.activity + " · " + lag + " points behind",
        detail: t.actual + "% complete against " + t.planned + "% planned",
      });
    return { ...t, lag };
  });
  const budget = data.Budget.map((b) => {
    const committed = sum(
      orders.filter(
        (o) =>
          o.status === "Open" &&
          data.BOQ.find((m) => m.material === o.material)?.code === b.code,
      ),
      (o) => o.value,
    );
    const actual = sum(
      data.Bills.filter(
        (x) => x.code === b.code && ["Approved", "Paid"].includes(x.status),
      ),
      (x) => x.amount,
    );
    const forecast = Math.max(b.projected, actual, committed);
    const variance = round(forecast - b.approved);
    if (variance > 0)
      risks.push({
        source: "Budget",
        critical: variance >= 0.08 * b.approved,
        title: b.code + " · " + money(variance) + " over budget",
        detail:
          money(forecast) +
          " forecast against " +
          money(b.approved) +
          " approved",
      });
    return { ...b, committed, actual, forecast, variance };
  });
  const approved = sum(budget, (b) => b.approved),
    forecast = sum(budget, (b) => b.forecast);
  return {
    orders,
    materials,
    schedule,
    budget,
    approved,
    forecast,
    risks: risks.sort((a, b) => Number(b.critical) - Number(a.critical)),
    gaps: materials.filter((m) => m.gap).length,
  };
}
export function localAnswer(a, q) {
  const match = a.materials.find((m) =>
    m.material
      .toLowerCase()
      .split(/\s+/)
      .some((word) => word.length > 2 && q.toLowerCase().includes(word)),
  );
  if (/vendor|supplier|quote/i.test(q)) {
    return (
      a.materials
        .filter((m) => !match || match === m)
        .flatMap((m) =>
          m.ranked
            .slice(0, 1)
            .map(
              (v) =>
                m.material +
                " · " +
                v.vendor +
                " scores " +
                v.score +
                "/100, " +
                money(v.rate) +
                " per " +
                m.unit +
                ", " +
                v.days +
                " days, " +
                v.terms +
                ". Source · Quotes",
            ),
        )
        .join("\n") || "No matching quotations."
    );
  }
  if (match)
    return (
      match.material +
      " needs " +
      match.required +
      " " +
      match.unit +
      ". In stock " +
      match.stock +
      ", issued " +
      match.issued +
      ", on order " +
      match.ordered +
      ", uncovered " +
      match.gap +
      ". Source · BOQ, Inventory and Orders."
    );
  const source = /budget|cost/i.test(q)
    ? "Budget"
    : /schedule|delay|behind/i.test(q)
      ? "Schedule"
      : /material|short|stock/i.test(q)
        ? "BOQ"
        : "";
  return (
    a.risks
      .filter((r) => !source || source === r.source)
      .slice(0, 8)
      .map((r) => r.title + ". " + r.detail + " [" + r.source + "]")
      .join("\n\n") || "No matching alerts in the current records."
  );
}
