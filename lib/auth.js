import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { check, required } from "./validation.js";

function url() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL;
}
export async function sessionClient() {
  const jar = await cookies();
  return createServerClient(
    url(),
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: {
        httpOnly: true,
        sameSite: "lax",
        secure:
          process.env.NODE_ENV === "production" &&
          (!process.env.APP_URL ||
            new URL(process.env.APP_URL).protocol === "https:"),
      },
      cookies: {
        getAll: () => jar.getAll(),
        setAll: (entries) =>
          entries.forEach(({ name, value, options }) =>
            jar.set(name, value, options),
          ),
      },
    },
  );
}
export function adminClient() {
  return createClient(url(), process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export function email(value) {
  const address = required(value).toLowerCase();
  check(
    address.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address),
    "Enter a valid email address.",
  );
  return address;
}
export function password(value) {
  check(
    typeof value === "string" && value.length >= 8 && value.length <= 72,
    "Use a password between 8 and 72 characters.",
  );
  return value;
}
export function appOrigin(req) {
  return process.env.APP_URL
    ? new URL(process.env.APP_URL).origin
    : new URL(req.url).origin;
}
export async function authAction(auth, body, req) {
  const address = email(body.login);
  if (body.action === "resend") {
    const { error } = await auth.auth.resend({
      type: "signup",
      email: address,
      options: { emailRedirectTo: appOrigin(req) + "/auth/confirm" },
    });
    check(
      !error,
      "Could not resend confirmation. Check the address and try again later.",
    );
    return { notice: "Check your inbox for the confirmation link." };
  }
  const secret = password(body.password);
  if (body.action === "login") {
    const { error } = await auth.auth.signInWithPassword({
      email: address,
      password: secret,
    });
    check(
      !error,
      error?.code === "email_not_confirmed"
        ? "Confirm your email before signing in."
        : "Check your email and password.",
      401,
    );
    return {};
  }
  const { data, error } = await auth.auth.signUp({
    email: address,
    password: secret,
    options: {
      data: { buildguard_company: required(body.company) },
      emailRedirectTo: appOrigin(req) + "/auth/confirm",
    },
  });
  check(
    !error,
    "Registration could not be completed. Check the email and password or try again later.",
  );
  return data.session
    ? {}
    : { notice: "Check your inbox to confirm your email, then sign in." };
}
