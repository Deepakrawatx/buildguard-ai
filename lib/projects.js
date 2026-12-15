import { randomUUID } from "node:crypto";
import { can, approver, empty, schemas } from "../model.js";
import { adminClient } from "./auth.js";
import { check, record, required, validate } from "./validation.js";

export const bucket = "buildguard-cloud-documents";
const uuid = (value) =>
  typeof value === "string" &&
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
const projectId = (value) =>
  Number.isSafeInteger(value) && value > 0 && value <= 2147483647;
const storage = () => adminClient().storage.from(bucket);

export async function findProject(sql, user, id, lock = false) {
  check(projectId(id), "Project unavailable", 404);
  const [project] = lock
    ? await sql`select * from buildguard.projects where company=${user.company} and id=${id} for update`
    : await sql`select * from buildguard.projects where company=${user.company} and id=${id}`;
  check(project, "Project unavailable", 404);
  return project;
}

async function audit(sql, user, id, event) {
  await sql`insert into buildguard.history (company,project,actor,event)
    values (${user.company},${id},${user.login},${event})`;
}

export async function createProject(sql, user, body) {
  check(approver(user.role), "Insufficient permissions", 403);
  const data = empty();
  if (body.data) {
    for (const key of Object.keys(data)) {
      const rows = body.data[key] ?? [];
      check(Array.isArray(rows), "Invalid records in " + key);
      data[key] = rows.map((row) => record(key, row));
    }
  }
  validate(data);
  const [{ id }] =
    await sql`insert into buildguard.projects (company,name,content)
    values (${user.company},${required(body.name)},${sql.json(data)}) returning id`;
  await audit(
    sql,
    user,
    id,
    body.data ? "Imported project" : "Created project",
  );
  return id;
}

export async function editProject(sql, user, body) {
  const id = body.project;
  const section = body.section;
  check(
    section === "Documents" || Object.hasOwn(schemas, section),
    "Unknown module",
  );
  check(can(user.role, section), "Insufficient permissions", 403);
  const project = await findProject(sql, user, id, true);
  check(
    project.revision === body.revision,
    "Project changed. Refresh before saving.",
    409,
  );

  if (section === "Documents") {
    const result = await editDocument(sql, user, body);
    if (body.action === "uploadStart") return result;
    await audit(sql, user, id, result.event);
  } else {
    check(["save", "delete"].includes(body.action), "Unknown operation");
    const data = project.content;
    const rows = data[section];
    const index = rows.findIndex((row) => row.id === body.id);
    const old = rows[index];
    if (body.id) check(old, "Record unavailable");
    if (old?.status && !approver(user.role)) {
      check(
        old.status === "Pending",
        "Only a manager can change approved records.",
      );
    }
    if (body.action === "delete") {
      check(old, "Record unavailable");
      rows.splice(index, 1);
    } else {
      check(body.row && typeof body.row === "object", "Enter record details.");
      const row = record(section, body.row);
      if (row.status && !approver(user.role)) {
        check(row.status === "Pending", "Submit for approval first.");
      }
      if (old) {
        row.id = old.id;
        rows[index] = row;
      } else rows.push(row);
    }
    validate(data);
    await sql`update buildguard.projects set content=${sql.json(data)} where company=${user.company} and id=${id}`;
    const verb =
      body.action === "delete" ? "Removed" : old ? "Updated" : "Added";
    const row = body.action === "delete" ? old : body.row;
    const label =
      row.material ||
      row.reference ||
      row.activity ||
      row.code ||
      row.vendor ||
      "entry";
    await audit(
      sql,
      user,
      id,
      `${verb} ${section} · ${label}${row.status ? " · " + row.status : ""}`,
    );
  }
  await sql`update buildguard.projects set revision=revision+1 where company=${user.company} and id=${id}`;
  return { selected: id };
}

async function editDocument(sql, user, body) {
  const { company, id: actor } = user;
  const project = body.project;
  if (body.action === "uploadStart") {
    check(
      Number.isInteger(body.bytes) && body.bytes > 0 && body.bytes <= 8388608,
      "Choose a file up to 8 MB.",
    );
    const name = required(body.name).replace(/[\u0000-\u001f\u007f/\\]/g, "_");
    check(Buffer.byteLength(name) <= 255, "Use a shorter filename.");
    const id = randomUUID();
    const path = `${company}/${project}/${id}`;
    const [{ pending }] =
      await sql`select count(*)::int as pending from buildguard.documents
      where company=${company} and owner_id=${actor} and status='pending'
        and created_at >= now() - interval '3 hours'`;
    check(pending < 20, "Too many unfinished uploads. Try again later.", 429);
    await sql`insert into buildguard.documents (id,company,project,owner_id,path,name,bytes)
      values (${id},${company},${project},${actor},${path},${name},${body.bytes})`;
    const { data, error } = await storage().createSignedUploadUrl(path, {
      upsert: false,
    });
    check(!error && data?.signedUrl, "Could not start document upload.", 502);
    return { upload: { id, url: data.signedUrl } };
  }
  check(uuid(body.id), "Document unavailable", 404);
  const [doc] = await sql`select * from buildguard.documents
    where company=${company} and project=${project} and id=${body.id} for update`;
  check(doc, "Document unavailable", 404);
  if (body.action === "delete") {
    check(doc.status === "ready", "Document unavailable", 404);
    await sql`update buildguard.documents set status='deleted',excerpt='' where id=${doc.id}`;
    return { event: "Removed document · " + doc.name };
  }
  check(
    body.action === "uploadFinish" &&
      doc.status === "pending" &&
      doc.owner_id === actor,
    "Upload unavailable",
    404,
  );
  const { data, error } = await storage().info(doc.path);
  check(
    !error && Number(data?.size ?? data?.metadata?.size) === doc.bytes,
    "The uploaded file is missing or incomplete. Select it and try again.",
  );
  const excerpt = String(body.excerpt || "")
    .replaceAll("\0", "")
    .slice(0, 30000);
  await sql`update buildguard.documents set status='ready',excerpt=${excerpt} where id=${doc.id}`;
  return { event: "Uploaded " + doc.name };
}

export async function cleanDocuments(sql, user) {
  // Wait for upload tokens to expire before deleting an object that could be replayed.
  const rows =
    await sql`select id,path from buildguard.documents where company=${user.company}
    and status in ('pending','deleted') and created_at < now() - interval '3 hours'
    order by created_at limit 10 for update skip locked`;
  if (!rows.length) return;
  const { error } = await storage().remove(rows.map((row) => row.path));
  if (!error)
    await sql`delete from buildguard.documents where company=${user.company}
    and id in ${sql(rows.map((row) => row.id))}`;
}

export async function download(sql, user, id) {
  check(uuid(id), "Document unavailable", 404);
  const [doc] = await sql`select path,name from buildguard.documents
    where company=${user.company} and id=${id} and status='ready'`;
  check(doc, "Document unavailable", 404);
  const { data, error } = await storage().createSignedUrl(doc.path, 30, {
    download: doc.name,
  });
  check(!error && data?.signedUrl, "Could not open this document.", 502);
  return data.signedUrl;
}

export async function snapshot(sql, user, selected) {
  const company = user.company;
  const projects = await sql`
    select p.id,p.name,p.revision,p.content as data,
      coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'bytes',d.bytes,
        'characters',length(d.excerpt)) order by d.created_at desc) from buildguard.documents d
        where d.company=p.company and d.project=p.id and d.status='ready'), '[]') as documents,
      coalesce((select jsonb_agg(to_jsonb(h) order by h.id desc) from
        (select id,actor,event, to_char(stamp at time zone 'UTC','YYYY-MM-DD HH24:MI:SS') as stamp
         from buildguard.history where company=p.company and project=p.id order by id desc limit 100) h), '[]') as history
    from buildguard.projects p where p.company=${company} order by p.id desc`;
  const members =
    await sql`select login,role from buildguard.members where company=${company} order by login`;
  return {
    user,
    projects,
    selected,
    members,
    provider: process.env.GEMINI_API_KEY
      ? "Gemini"
      : process.env.OPENAI_API_KEY
        ? "OpenAI"
        : null,
  };
}
