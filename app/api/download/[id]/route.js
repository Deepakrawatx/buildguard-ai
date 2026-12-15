import { NextResponse } from "next/server";
import { sessionClient } from "../../../../lib/auth.js";
import { workspace } from "../../../../lib/db.js";
import { download } from "../../../../lib/projects.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET(_request, { params }) {
  try {
    const { id } = await params;
    const auth = await sessionClient();
    const {
      data: { user },
    } = await auth.auth.getUser();
    if (!user)
      return new Response("Sign in to download this file.", {
        status: 401,
        headers,
      });
    const url = await workspace(user, (sql, member) =>
      download(sql, member, id),
    );
    return NextResponse.redirect(url, { headers });
  } catch (error) {
    return new Response(
      error.status ? error.message : "Could not open document.",
      { status: error.status || 500, headers },
    );
  }
}
