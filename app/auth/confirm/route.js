import { NextResponse } from "next/server";
import { appOrigin, sessionClient } from "../../../lib/auth.js";

export const dynamic = "force-dynamic";
export async function GET(req) {
  const code = new URL(req.url).searchParams.get("code");
  const origin = appOrigin(req);
  const auth = await sessionClient();
  const result = code && (await auth.auth.exchangeCodeForSession(code));
  const response = NextResponse.redirect(
    new URL(result && !result.error ? "/" : "/?confirmation=failed", origin),
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
