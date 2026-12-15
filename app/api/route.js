import { NextResponse } from "next/server";
import { after } from "next/server";
import { gunzipSync } from "node:zlib";
import {
  authAction,
  adminClient,
  email,
  password,
  sessionClient,
} from "../../lib/auth.js";
import { workspace } from "../../lib/db.js";
import { check } from "../../lib/validation.js";
import {
  cleanDocuments,
  createProject,
  editProject,
  snapshot,
} from "../../lib/projects.js";
import { analystContext, answerQuestion } from "../../lib/analyst.js";
import { roles } from "../../model.js";

export const runtime = "nodejs";
export const maxDuration = 60;
const reply = (value, status = 200) =>
  NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

export async function POST(req) {
  try {
    const origin = req.headers.get("origin");
    // Vercel forwards the actual public deployment host to Next.js.
    const host = req.headers.get("host");
    const url = new URL(req.url);
    check(
      !origin ||
        origin === url.origin ||
        (host && origin === `${url.protocol}//${host}`) ||
        (host && process.env.VERCEL && origin === `https://${host}`),
      "Invalid request origin.",
      403,
    );
    const type = req.headers.get("content-type");
    check(
      ["application/json", "application/gzip"].includes(type),
      "Unsupported request format.",
      415,
    );
    const bytes = Buffer.from(await req.arrayBuffer());
    check(bytes.length <= 4_000_000, "This import is too large.", 413);
    let body;
    try {
      body = JSON.parse(
        type === "application/gzip"
          ? gunzipSync(bytes, { maxOutputLength: 12_500_000 })
          : bytes,
      );
    } catch {
      return reply({ error: "Invalid request or import is too large." }, 400);
    }
    check(body && typeof body.action === "string", "Invalid operation.");
    const auth = await sessionClient();
    if (["login", "register", "resend"].includes(body.action))
      return reply(await authAction(auth, body, req));
    if (body.action === "logout") {
      await auth.auth.signOut({ scope: "local" });
      return reply({ signedOut: true });
    }
    const {
      data: { user: identity },
      error: authError,
    } = await auth.auth.getUser();
    if (
      authError &&
      (authError.status >= 500 || authError.name === "AuthRetryableFetchError")
    ) {
      return reply(
        { error: "Authentication is temporarily unavailable. Try again." },
        503,
      );
    }
    if (!identity) return reply({ signedOut: true });
    if (body.action === "ask") {
      const context = await workspace(identity, (sql, user) =>
        analystContext(sql, user, body),
      );
      return reply(await answerQuestion(context));
    }
    if (body.action === "member") {
      check(
        Object.hasOwn(roles, body.role) && body.role !== "Owner",
        "Invalid team role.",
      );
      const owner = await workspace(identity, (_sql, user) => {
        check(user.role === "Owner", "Only owners can add team members.", 403);
        return user;
      });
      const { error } = await adminClient().auth.admin.createUser({
        email: email(body.login),
        password: password(body.password),
        email_confirm: true,
        app_metadata: {
          buildguard_member: { company: owner.company, role: body.role },
        },
      });
      check(
        !error,
        "Could not create the team account. Use an email that has not been registered in this Supabase project.",
      );
    }
    const result = await workspace(
      identity,
      async (sql, user) => {
        if (!user) return { needsCompany: true };
        let selected = body.project;
        if (body.action === "create")
          selected = await createProject(sql, user, body);
        else if (
          ["save", "delete", "uploadStart", "uploadFinish"].includes(
            body.action,
          )
        ) {
          const updated = await editProject(sql, user, body);
          if (updated.upload) return updated;
          selected = updated.selected;
        } else
          check(
            ["state", "member", "createWorkspace"].includes(body.action),
            "Unknown operation",
          );
        return snapshot(sql, user, selected);
      },
      body.action === "createWorkspace" ? body.company : undefined,
      true,
    );
    if (
      result.user &&
      ["state", "delete", "uploadStart"].includes(body.action)
    ) {
      after(async () => {
        try {
          await workspace(identity, cleanDocuments);
        } catch {
          console.warn("BuildGuard storage cleanup could not run.");
        }
      });
    }
    return reply(result);
  } catch (error) {
    if (error.status) return reply({ error: error.message }, error.status);
    if (error.code === "23505")
      return reply({ error: "A project with that name already exists." }, 409);
    console.error("BuildGuard API error", error.code || error.name);
    return reply(
      {
        error:
          "BuildGuard could not complete the request. Check the deployment configuration or try again.",
      },
      500,
    );
  }
}
