import postgres from "postgres";
import { randomUUID } from "node:crypto";
import { check, required } from "./validation.js";

let pool;
function database() {
  return (pool ??= postgres(process.env.DATABASE_URL, {
    prepare: false,
    max: 2,
    idle_timeout: 15,
    connect_timeout: 10,
    ssl: {
      rejectUnauthorized: true,
      ca: process.env.SUPABASE_DB_CA?.replaceAll("\\n", "\n"),
    },
  }));
}

export async function workspace(
  identity,
  operation,
  newCompany,
  allowOnboarding = false,
) {
  return database().begin(async (sql) => {
    // Transaction-local settings prevent context leaking through the pooler.
    await sql`set local role buildguard_api`;
    await sql`select set_config('buildguard.actor', ${identity.id}, true)`;
    await sql`select set_config('buildguard.tenant', '', true)`;
    await sql`select pg_advisory_xact_lock(hashtextextended(${identity.id}, 4835))`;
    let [member] =
      await sql`select * from buildguard.members where user_id = ${identity.id}`;
    if (!member) {
      check(
        !identity.app_metadata?.buildguard_member,
        "Your workspace membership is unavailable.",
        403,
      );
      const requested =
        newCompany ?? identity.user_metadata?.buildguard_company;
      if (!requested && allowOnboarding) return operation(sql, null);
      check(requested, "Create a workspace first.", 403);
      const name = required(requested);
      const company = randomUUID();
      await sql`select set_config('buildguard.tenant', ${company}, true)`;
      await sql`insert into buildguard.companies (id,name) values (${company},${name})`;
      [member] =
        await sql`insert into buildguard.members (user_id,company,login,role)
        values (${identity.id},${company},${identity.email},'Owner') returning *`;
    }
    await sql`select set_config('buildguard.tenant', ${member.company}, true)`;
    const [company] =
      await sql`select name from buildguard.companies where id = ${member.company}`;
    return operation(sql, {
      id: identity.id,
      company: member.company,
      role: member.role,
      login: member.login,
      name: company.name,
    });
  });
}
