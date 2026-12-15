import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  LayoutDashboard,
  Building2,
  Boxes,
  ShoppingCart,
  Truck,
  Users,
  CalendarDays,
  Wallet,
  FileText,
  TriangleAlert,
  Sparkles,
  BookOpen,
  History,
  ClipboardList,
  Receipt,
  FileCheck,
  LogOut,
  Plus,
  ArrowUpRight,
  ArrowRight,
  Download,
  Upload,
  Pencil,
  Trash2,
  X,
  ShieldCheck,
  HardHat,
  ChartNoAxesCombined,
  PackageCheck,
} from "lucide-react";
import { schemas, roles, can, approver, analyze, money } from "./model.js";
import { readWorkbook, exportWorkbook } from "./workbook.js";
const nav = {
  Overview: LayoutDashboard,
  Portfolio: Building2,
  Risks: TriangleAlert,
  Analyst: Sparkles,
  BOQ: ClipboardList,
  Vendors: Users,
  Quotes: FileCheck,
  Requests: BookOpen,
  Orders: ShoppingCart,
  Inventory: Boxes,
  Schedule: CalendarDays,
  Budget: Wallet,
  Bills: Receipt,
  "Site diary": HardHat,
  Documents: FileText,
  Activity: History,
  Team: ShieldCheck,
};
const labels = {
  BOQ: "Bill of quantities",
  Orders: "Purchase orders",
  Quotes: "Vendor quotes",
  Requests: "Requisitions",
  Risks: "Risk center",
  Analyst: "Project analyst",
  Activity: "Activity log",
  code: "Cost code",
  days: "Lead days",
  terms: "Payment terms",
  rate: "Unit rate ₹",
  order: "PO reference",
  required: "Required qty",
  planned: "Planned %",
  actual: "Actual %",
  approved: "Approved ₹",
  projected: "Projected ₹",
  quantity: "Quantity",
  issued: "Net issued",
  gap: "Shortfall",
  estimate: "Gap cost",
  outstanding: "Open qty",
};
const label = (k) => labels[k] || k[0].toUpperCase() + k.slice(1);
const today = () => new Date().toLocaleDateString("sv-SE");
async function api(body) {
  let payload = JSON.stringify(body);
  let type = "application/json";
  if (
    body.action === "create" &&
    payload.length > 500_000 &&
    typeof CompressionStream !== "undefined"
  ) {
    payload = await new Response(
      new Blob([payload]).stream().pipeThrough(new CompressionStream("gzip")),
    ).blob();
    type = "application/gzip";
  }
  let res;
  try {
    res = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": type },
      body: payload,
    });
  } catch {
    throw Error(
      "Could not reach BuildGuard. Check your connection and try again.",
    );
  }
  if (res.status === 413)
    throw Error("This import exceeds the server upload limit.");
  if (!res.headers.get("content-type")?.includes("application/json")) {
    throw Error("The server could not complete the request. Try again.");
  }
  const result = await res.json();
  if (!res.ok || result.error)
    throw Error(result.error || "The request failed.");
  return result;
}
function Brand() {
  return (
    <strong className="brand">
      <Layers />
      BuildGuard <em>AI</em>
    </strong>
  );
}
function Field({ name, type = "text", value, choices, title }) {
  const numeric = ["qty", "money", "percent", "days"].includes(type);
  const options = choices || (Array.isArray(type) ? type : null);
  return (
    <label>
      {title || label(name)}
      {options ? (
        <select
          name={name}
          required={type !== "optional"}
          defaultValue={value ?? options[0]}
        >
          {options.map((v) => (
            <option key={v} value={v}>
              {v || "None"}
            </option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          type={
            numeric
              ? "number"
              : ["password", "date", "email"].includes(type)
                ? type
                : "text"
          }
          required={type !== "optional"}
          min={
            numeric
              ? name === "rate" || type === "qty"
                ? 0.000001
                : 0
              : undefined
          }
          max={type === "percent" ? 100 : undefined}
          step={type === "days" ? 1 : "any"}
          minLength={type === "password" ? 8 : undefined}
          defaultValue={value ?? (type === "date" ? today() : "")}
        />
      )}
    </label>
  );
}
const values = (e) => Object.fromEntries(new FormData(e.currentTarget));
function SignIn({ submit, busy, error, notice }) {
  const [newUser, toggle] = useState(!localStorage.getItem("bg-account"));
  return (
    <main className="auth">
      <section>
        <Brand />
        <div className="skyline">
          {[38, 54, 44, 86, 63, 75, 41, 54].map((h, i) => (
            <i key={i} style={{ height: h + "%" }} />
          ))}
        </div>
        <h1>
          Construction
          <br />
          project controls
        </h1>
        <p>From the first quantity estimate to the last site delivery.</p>
      </section>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit({ ...values(e), action: newUser ? "register" : "login" });
        }}
      >
        <h2>{newUser ? "Create your workspace" : "Welcome back"}</h2>
        {newUser && <Field name="company" title="Company name" />}
        <Field name="login" title="Email address" type="email" />
        <Field
          name="password"
          title="Password · 8 or more characters"
          type="password"
        />
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button disabled={busy} className="primary">
          {newUser ? "Create workspace" : "Sign in"}
          <ArrowRight />
        </button>
        {!newUser && (
          <button
            type="button"
            disabled={busy}
            onClick={(event) => {
              const form = event.currentTarget.form;
              if (form.elements.login.reportValidity())
                submit({ action: "resend", login: form.elements.login.value });
            }}
          >
            Resend confirmation email
          </button>
        )}
        <button type="button" onClick={() => toggle(!newUser)}>
          {newUser
            ? "Already have an account? Sign in"
            : "Create a new company"}
        </button>
      </form>
    </main>
  );
}
function Table({ rows, columns, actions, headings = {} }) {
  if (!rows.length) return <p className="empty">No records yet.</p>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {columns.map((k) => (
              <th key={k}>{headings[k] || label(k)}</th>
            ))}
            {actions && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id ?? i}>
              {columns.map((k) => (
                <td
                  key={k}
                  className={
                    ["gap", "variance", "lag"].includes(k) && r[k] > 0
                      ? "hot"
                      : ""
                  }
                >
                  {typeof r[k] === "number"
                    ? [
                        "rate",
                        "estimate",
                        "value",
                        "approved",
                        "projected",
                        "committed",
                        "forecast",
                        "variance",
                        "amount",
                        "billed",
                      ].includes(k)
                      ? money(r[k])
                      : r[k].toLocaleString("en-IN", {
                          maximumFractionDigits: 6,
                        })
                    : r[k] || "—"}
                </td>
              ))}
              {actions && (
                <td>
                  <div className="tools">{actions(r)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function RiskList({ risks, go }) {
  return risks.length ? (
    risks.map((r, i) => (
      <button className="risk" key={i} onClick={() => go(r.source)}>
        <span className={r.critical ? "red" : "yellow"}>
          <TriangleAlert />
        </span>
        <div>
          <strong>{r.title}</strong>
          <small>{r.detail}</small>
        </div>
        <ArrowUpRight />
      </button>
    ))
  ) : (
    <p className="empty">No alerts from the records entered.</p>
  );
}
function Overview({ a, go }) {
  const cards = [
    ["Approved budget", money(a.approved), Wallet, "Budget"],
    ["Forecast cost", money(a.forecast), ChartNoAxesCombined, "Budget"],
    ["Material gaps", a.gaps, Boxes, "BOQ"],
    [
      "Critical alerts",
      a.risks.filter((r) => r.critical).length,
      TriangleAlert,
      "Risks",
    ],
  ];
  return (
    <>
      <div className="cards">
        {cards.map(([title, value, Icon, key]) => (
          <button key={title} onClick={() => go(key)}>
            <span>
              <Icon />
              {title}
            </span>
            <b>{value}</b>
          </button>
        ))}
      </div>
      <div className="split">
        <section>
          <header>
            <h3>Material coverage</h3>
            <button onClick={() => go("BOQ")}>
              View BOQ <ArrowUpRight />
            </button>
          </header>
          <div className="legend">
            ● Stock & issued <span>● On order</span> <em>● Shortfall</em>
          </div>
          {a.materials.map((m) => (
            <div className="line" key={m.id}>
              <header>
                <strong>{m.material}</strong>
                <small>
                  {m.gap ? m.gap + " " + m.unit + " short" : "Covered"}
                </small>
              </header>
              <div className="track">
                <i
                  style={{
                    width: (100 * (m.stock + m.issued)) / m.required + "%",
                  }}
                />
                <i style={{ width: (100 * m.ordered) / m.required + "%" }} />
              </div>
            </div>
          ))}
          {!a.materials.length && (
            <button onClick={() => go("BOQ")}>
              Open bill of quantities <ArrowRight />
            </button>
          )}
        </section>
        <section>
          <header>
            <h3>Priority risks</h3>
            <button onClick={() => go("Risks")}>
              All {a.risks.length} <ArrowUpRight />
            </button>
          </header>
          <RiskList risks={a.risks.slice(0, 4)} go={go} />
        </section>
      </div>
      <section>
        <header>
          <h3>Work progress</h3>
          <button onClick={() => go("Schedule")}>
            Schedule <ArrowUpRight />
          </button>
        </header>
        <Table
          rows={a.schedule}
          columns={["activity", "start", "finish", "planned", "actual", "lag"]}
          headings={{ lag: "Behind (points)" }}
        />
      </section>
    </>
  );
}
function Analyst({ project, provider }) {
  const [question, set] = useState(""),
    [result, show] = useState(null),
    [pending, wait] = useState(false);
  async function ask(e) {
    e.preventDefault();
    wait(true);
    try {
      const r = await api({
        ...values(e),
        project: project.id,
        action: "ask",
        live: e.currentTarget.elements.live?.checked,
      });
      show(
        r.signedOut ? { answer: "Session expired. Refresh to sign in." } : r,
      );
    } catch (err) {
      show({ answer: err.message });
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <form onSubmit={ask}>
        <h3>Ask about {project.name}</h3>
        <div className="tools">
          {[
            "What needs attention?",
            "Which steel vendor ranks first?",
            "Where are we over budget?",
            "Show schedule delays",
          ].map((q) => (
            <button type="button" key={q} onClick={() => set(q)}>
              {q}
            </button>
          ))}
        </div>
        <textarea
          name="question"
          required
          value={question}
          onChange={(e) => set(e.target.value)}
          placeholder="Ask about inventory, vendors, costs or progress"
        />
        {provider ? (
          <>
            <label className="check">
              <input type="checkbox" name="live" />
              Send project context and selected excerpt to {provider}
            </label>
            <label>
              Document for live analysis
              <select name="document">
                <option value="">None</option>
                {project.documents
                  .filter((d) => d.characters)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </label>
          </>
        ) : (
          <small>Local rules</small>
        )}
        <button disabled={pending} className="primary">
          {pending ? "Analyzing…" : "Ask analyst"} <Sparkles />
        </button>
        {result && (
          <article>
            <strong>{result.mode}</strong>
            <p>{result.answer}</p>
          </article>
        )}
      </form>
    </section>
  );
}
async function documentExcerpt(file) {
  if (!file || !file.size || file.size > 8388608)
    throw Error("Select a file up to 8 MB.");
  let excerpt = "";
  if (/\.txt$/i.test(file.name)) excerpt = (await file.text()).slice(0, 30000);
  if (/\.pdf$/i.test(file.name)) {
    try {
      const pdf = await import("/pdf.mjs");
      pdf.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
      const doc = await pdf.getDocument({
        data: await file.arrayBuffer(),
        isEvalSupported: false,
      }).promise;
      for (
        let n = 1;
        n <= doc.numPages && n <= 30 && excerpt.length < 30000;
        n++
      ) {
        const page = await doc.getPage(n);
        excerpt +=
          (await page.getTextContent()).items
            .map((item) => item.str)
            .join(" ") + "\n";
      }
      await doc.destroy();
    } catch {
      excerpt = "";
    }
  }
  return excerpt.slice(0, 30000);
}
function App() {
  const [state, setState] = useState(null),
    [page, setPage] = useState("Overview"),
    [modal, edit] = useState(null),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [notice, setNotice] = useState(
      new URLSearchParams(location.search).get("confirmation") === "failed"
        ? "Confirmation could not finish. Sign in if you already confirmed, or resend the email."
        : "",
    ),
    [filter, search] = useState("");
  const project =
    state?.projects?.find((p) => p.id === state.selected) ||
    state?.projects?.[0];
  const role = state?.user?.role;
  function go(key) {
    setPage(key);
    search("");
    warn("");
    edit(null);
    window.scrollTo(0, 0);
  }
  async function submit(input) {
    wait(true);
    warn("");
    setNotice("");
    try {
      const b = typeof input === "function" ? await input() : input;
      let result = await api({
        project: project?.id,
        revision: project?.revision,
        ...b,
      });
      if (result.notice) {
        setNotice(result.notice);
        return;
      }
      if (["login", "register"].includes(b.action)) {
        localStorage.setItem("bg-account", "yes");
        result = await api({ action: "state" });
      }
      setState(result);
      edit(null);
      if (
        result.signedOut ||
        ["create", "register", "login"].includes(b.action)
      )
        go("Overview");
      else if (b.section) go(b.section);
    } catch (err) {
      warn(err.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    submit({ action: "state" });
  }, []);
  if (!state)
    return error ? (
      <main className="body">
        <p role="alert">{error}</p>
        <button onClick={() => submit({ action: "state" })}>Retry</button>
      </main>
    ) : (
      <p>Opening BuildGuard…</p>
    );
  if (state.signedOut) return <SignIn {...{ submit, error, busy, notice }} />;
  if (state.needsCompany)
    return (
      <main className="body">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit({ ...values(e), action: "createWorkspace" });
          }}
        >
          <Brand />
          <h1>Create your workspace</h1>
          <Field name="company" title="Company name" />
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            Create workspace
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => submit({ action: "logout" })}
          >
            Sign out
          </button>
        </form>
      </main>
    );
  const data = project?.data,
    a = data && analyze(data);
  const writable = can(role, page);
  const manage = approver(role);
  const change = (section, row = {}) => {
    warn("");
    edit({ section, row });
  };
  function pick(id) {
    setState({ ...state, selected: Number(id) });
    go("Overview");
  }
  function load(sample) {
    submit(async () => {
      const buffer = await (await fetch("/sample")).arrayBuffer();
      const imported = readWorkbook(buffer);
      imported.BOQ[0].code = "Structural Steel";
      imported.BOQ[3].code = "Electrical Package";
      return { action: "create", name: sample, data: imported };
    });
  }
  function dialog() {
    const { section, row } = modal;
    const fields = schemas[section];
    const create = section === "Project";
    const member = section === "Team";
    const upload = section === "Documents";
    async function save(e) {
      e.preventDefault();
      const form = values(e);
      submit(async () => {
        if (member) return { action: "member", ...form };
        if (create)
          return {
            action: "create",
            name: form.name,
            data: form.file.size
              ? readWorkbook(await form.file.arrayBuffer())
              : undefined,
          };
        if (upload) {
          const file = form.file;
          const excerpt = await documentExcerpt(file);
          const { upload: ticket } = await api({
            action: "uploadStart",
            section,
            project: project.id,
            revision: project.revision,
            name: file.name,
            bytes: file.size,
          });
          if (!ticket) throw Error("Session expired. Refresh to sign in.");
          const uploaded = await fetch(ticket.url, {
            method: "PUT",
            headers: {
              "Content-Type": "application/octet-stream",
              "x-upsert": "false",
            },
            body: file,
          });
          if (!uploaded.ok) throw Error("Upload failed. Please try again.");
          return { action: "uploadFinish", section, id: ticket.id, excerpt };
        }
        for (const [field, type] of Object.entries(fields))
          if (["money", "days", "qty", "percent"].includes(type))
            form[field] = Number(form[field]);
        return { action: "save", section, id: row.id, row: form };
      });
    }
    const missing =
      fields &&
      ((Object.values(fields).includes("material") &&
        !data.BOQ.length &&
        "BOQ") ||
        (Object.values(fields).includes("vendor") &&
          !data.Vendors.length &&
          "Vendors") ||
        (section === "Bills" && !data.Budget.length && "Budget"));
    return (
      <div className="back">
        <form className="dialog" onSubmit={save}>
          <header>
            <h2>
              {row.id ? "Edit" : "Add"} {label(section)}
            </h2>
            <button
              disabled={busy}
              type="button"
              aria-label="Close"
              onClick={() => {
                edit(null);
                warn("");
              }}
            >
              <X />
            </button>
          </header>
          {missing ? (
            <button type="button" onClick={() => go(missing)}>
              Add a record in {label(missing)} first <ArrowRight />
            </button>
          ) : (
            <>
              {create ? (
                <>
                  <Field name="name" title="Project name" />
                  <label>
                    Import Excel workbook (optional)
                    <input name="file" type="file" accept=".xlsx,.xls" />
                  </label>
                  <a download="Horizon Heights.xlsx" href="/sample">
                    Download example workbook
                  </a>
                </>
              ) : member ? (
                <>
                  <Field name="login" title="Email address" type="email" />
                  <Field name="password" type="password" />
                  <Field name="role" choices={Object.keys(roles).slice(1)} />
                  <small>
                    Use a new email for this account. All roles can view company
                    projects. The role controls editing and approvals.
                  </small>
                </>
              ) : upload ? (
                <label>
                  Supporting file · up to 8 MB
                  <input required type="file" name="file" />
                </label>
              ) : (
                <div className="fields">
                  {Object.entries(fields).map(([key, type]) => {
                    let choices;
                    if (type === "material")
                      choices = data.BOQ.map((b) => b.material);
                    if (type === "vendor")
                      choices = data.Vendors.map((v) => v.vendor);
                    if (key === "status" && !manage) choices = ["Pending"];
                    if (key === "code" && section === "Bills")
                      choices = data.Budget.map((b) => b.code);
                    if (key === "order")
                      choices = [
                        "",
                        ...a.orders
                          .filter((o) => o.status === "Open")
                          .map((o) => o.reference),
                      ];
                    return (
                      <Field
                        key={key}
                        name={key}
                        type={type}
                        choices={choices}
                        value={row[key]}
                      />
                    );
                  })}
                </div>
              )}
              <button className="primary" disabled={busy}>
                {busy ? "Saving…" : "Save"}
              </button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </form>
      </div>
    );
  }
  function actions(r) {
    const locked = r.status && !manage && r.status !== "Pending";
    return (
      <>
        {page === "Quotes" && can(role, "Orders") && (
          <button
            onClick={() =>
              change("Orders", {
                material: r.material,
                vendor: r.vendor,
                rate: r.rate,
                quantity:
                  a.materials.find((m) => m.material === r.material).gap || "",
              })
            }
          >
            Create PO
          </button>
        )}
        {page === "Orders" && r.outstanding > 0 && can(role, "Inventory") && (
          <button
            onClick={() =>
              change("Inventory", {
                movement: "Receipt",
                order: r.reference,
                material: r.material,
                quantity: r.outstanding,
              })
            }
          >
            <PackageCheck />
            Receive
          </button>
        )}
        {page === "Documents" && (
          <a href={"/api/download/" + r.id} download={r.name}>
            Download
          </a>
        )}
        {writable && !locked && (
          <>
            {r.status === "Pending" && manage && (
              <button
                onClick={() =>
                  submit({
                    action: "save",
                    section: page,
                    id: r.id,
                    row: {
                      ...r,
                      status: page === "Orders" ? "Open" : "Approved",
                    },
                  })
                }
              >
                Approve
              </button>
            )}
            {page !== "Documents" && (
              <button title="Edit" onClick={() => change(page, r)}>
                <Pencil />
              </button>
            )}
            <button
              title="Delete"
              onClick={() =>
                confirm("Delete this record?") &&
                submit({ action: "delete", section: page, id: r.id })
              }
            >
              <Trash2 />
            </button>
          </>
        )}
      </>
    );
  }
  function content() {
    if (page === "Team")
      return (
        <section>
          <Table rows={state.members} columns={["login", "role"]} />
        </section>
      );
    if (page === "Portfolio" || !project)
      return (
        <section>
          <h3>Company projects</h3>
          {state.projects.map((p) => {
            const stats = analyze(p.data);
            return (
              <button className="risk" key={p.id} onClick={() => pick(p.id)}>
                <Building2 />
                <div>
                  {p.name}
                  <small>
                    {stats.gaps} gaps · {stats.risks.length} risks ·{" "}
                    {money(stats.forecast)} forecast
                  </small>
                </div>
                <ArrowRight />
              </button>
            );
          })}
          {!project && (
            <p>
              {manage
                ? "Create a project, import a workbook or explore the sample site."
                : "Ask your manager to create a project."}
            </p>
          )}
          {manage && (
            <div className="tools">
              <button className="primary" onClick={() => change("Project")}>
                <Plus />
                New project
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  load(
                    "Horizon Heights" +
                      (state.projects.length
                        ? " " + (state.projects.length + 1)
                        : ""),
                  )
                }
              >
                Load sample project
              </button>
            </div>
          )}
        </section>
      );
    if (page === "Overview") return <Overview a={a} go={go} />;
    if (page === "Analyst")
      return <Analyst project={project} provider={state.provider} />;
    if (page === "Risks")
      return (
        <section>
          <RiskList risks={a.risks} go={go} />
        </section>
      );
    if (page === "Activity")
      return (
        <section>
          <Table
            rows={project.history}
            columns={["stamp", "actor", "event"]}
            headings={{ stamp: "Time (UTC)" }}
          />
        </section>
      );
    let rows = data[page] || project.documents,
      cols = schemas[page]
        ? Object.keys(schemas[page])
        : ["name", "bytes", "characters"];
    const headings = {};
    let note = "";
    if (page === "BOQ") {
      rows = a.materials;
      cols.push("stock", "issued", "ordered", "gap");
      note =
        "Use the same cost code as the budget to link PO commitments. Each material has one unit and one BOQ row.";
    }
    if (page === "Orders") {
      rows = a.orders;
      cols.push("received", "outstanding", "value");
      note =
        "Open orders count toward coverage. Use Receive to transfer deliveries into stock.";
    }
    if (page === "Quotes") {
      rows = a.materials.flatMap((m) => m.ranked);
      cols.push("score", "estimate");
      note =
        "Ranked per material by price (50%), delivery (35%) and terms (15%). Gap cost excludes extra freight.";
    }
    if (page === "Inventory")
      note =
        "Use Issue for stock consumed on site and Return for unused material. Link a receipt to its PO to reduce the open balance.";
    if (page === "Budget") {
      rows = a.budget.map((b) => ({ ...b, billed: b.actual }));
      cols.push("committed", "billed", "forecast", "variance");
      const unmatched = a.orders.filter(
        (o) =>
          o.status === "Open" &&
          !rows.some(
            (b) =>
              b.code === data.BOQ.find((m) => m.material === o.material).code,
          ),
      );
      note =
        "Forecast uses the highest of projection, approved bills and open PO totals per code. " +
        unmatched.length +
        " open orders have no matching budget code.";
    }
    if (page === "Documents")
      note =
        "Text excerpts are available for readable PDFs and TXT files. Zero characters means the attachment is stored without an excerpt.";
    return (
      <section>
        {note && <p>{note}</p>}
        <input
          className="search"
          placeholder="Search records"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
        <Table
          rows={rows.filter((r) =>
            cols.some((k) =>
              String(r[k]).toLowerCase().includes(filter.toLowerCase()),
            ),
          )}
          columns={cols}
          headings={headings}
          actions={actions}
        />
      </section>
    );
  }
  return (
    <div className="shell">
      <aside>
        <Brand />
        <nav>
          {Object.entries(nav).map(([key, Icon]) => (
            <button
              key={key}
              className={page === key ? "active" : ""}
              onClick={() => go(key)}
            >
              <Icon />
              {label(key)}
              {key === "Risks" && a?.risks.length > 0 && (
                <b>{a.risks.length}</b>
              )}
            </button>
          ))}
        </nav>
        <button disabled={busy} onClick={() => submit({ action: "logout" })}>
          <LogOut />
          Sign out
        </button>
      </aside>
      <main>
        <header className="top">
          <strong>{state.user.name}</strong>
          <span>
            {state.user.login} · {role}
          </span>
        </header>
        <div className="body">
          <header className="heading">
            <div>
              {project && (
                <select
                  aria-label="Active project"
                  value={project.id}
                  onChange={(e) => pick(e.target.value)}
                >
                  {state.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
              <h1>
                {project || page === "Team"
                  ? label(page)
                  : "Start your first project"}
              </h1>
            </div>
            <div className="tools">
              {page === "Team" && role === "Owner" && (
                <button className="primary" onClick={() => change("Team")}>
                  <Plus />
                  Add member
                </button>
              )}
              {project && page === "Overview" && (
                <>
                  <button onClick={() => exportWorkbook(project)}>
                    <Download />
                    Export Excel
                  </button>
                  {manage && (
                    <button onClick={() => change("Project")}>
                      <Upload />
                      Import Excel
                    </button>
                  )}
                  <button className="primary" onClick={() => go("Analyst")}>
                    <Sparkles />
                    Ask analyst
                  </button>
                </>
              )}
              {project &&
                writable &&
                (schemas[page] || page === "Documents") && (
                  <button className="primary" onClick={() => change(page)}>
                    <Plus />
                    {page === "Documents" ? "Upload file" : "Add record"}
                  </button>
                )}
            </div>
          </header>
          {!!error && !modal && <p role="alert">{error}</p>}
          {content()}
        </div>
      </main>
      {modal && dialog()}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
