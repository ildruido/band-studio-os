// Sign-in calls for the web app (docs/API.md "Auth"). DOM-free so the messages are unit-tested.
import { t } from "../i18n";

export interface Session {
  userId: string;
  email: string;
}

export type AuthResult = { ok: true; session: Session } | { ok: false; message: string };

/** Who can get in, as the server runs (SIGN_IN_MODE, docs/API.md). */
export type SignInMode = "invite" | "open" | "none";

type Fetch = typeof fetch;

/**
 * The server's sign-in mode, from /api/health. A server too old to say runs invite-only sign-in;
 * a server that can't be reached is treated the same, so the page never skips sign-in by mistake.
 */
export async function signInMode(f: Fetch = fetch): Promise<SignInMode> {
  try {
    const res = await f("/api/health", { credentials: "same-origin" });
    const mode = ((await res.json()) as { signIn?: unknown }).signIn;
    return mode === "open" || mode === "none" ? mode : "invite";
  } catch {
    return "invite";
  }
}

const post = (f: Fetch, url: string, body?: unknown) =>
  f(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

/** Player-facing text for a failed sign-in or sign-up (`open`: sign-up needs no invite). */
export function authMessage(kind: "login" | "signup", status: number, open = false): string {
  if (status === 429 && kind === "signup" && open) return t("auth.err.tooManyAccounts");
  if (status === 429) return t("auth.err.tooManyAttempts");
  if (status === 401) return t("auth.err.wrongLogin");
  if (status === 403 && kind === "login") return t("auth.err.disabled");
  if (status === 400 && kind === "signup" && open) {
    return t("auth.err.signupOpen");
  }
  if (status === 400 && kind === "signup") {
    return t("auth.err.signupInvite");
  }
  if (status === 400) return t("auth.err.enterBoth");
  return t("auth.err.generic");
}

function toSession(v: unknown): Session | null {
  const o = v as { userId?: unknown; email?: unknown } | null;
  return o && typeof o.userId === "string" && typeof o.email === "string"
    ? { userId: o.userId, email: o.email }
    : null;
}

/** Who is signed in, or null. A network failure also reads as signed out. */
export async function currentSession(f: Fetch = fetch): Promise<Session | null> {
  try {
    const res = await f("/api/auth/me", { credentials: "same-origin" });
    return res.ok ? toSession(await res.json()) : null;
  } catch {
    return null;
  }
}

async function submit(
  f: Fetch,
  kind: "login" | "signup",
  url: string,
  body: unknown,
  open = false,
): Promise<AuthResult> {
  try {
    const res = await post(f, url, body);
    if (!res.ok) return { ok: false, message: authMessage(kind, res.status, open) };
    const session = toSession(await res.json());
    return session ? { ok: true, session } : { ok: false, message: authMessage(kind, 500) };
  } catch {
    return {
      ok: false,
      message: t("auth.err.offline"),
    };
  }
}

export const login = (email: string, password: string, f: Fetch = fetch) =>
  submit(f, "login", "/api/auth/login", { email, password });

export const signup = (invite: string, email: string, password: string, f: Fetch = fetch) =>
  submit(f, "signup", "/api/auth/signup", { invite, email, password });

/** Open sign-up (SIGN_IN_MODE=open): an account with no invite. */
export const openSignup = (email: string, password: string, f: Fetch = fetch) =>
  submit(f, "signup", "/api/auth/signup", { email, password }, true);

export async function logout(f: Fetch = fetch): Promise<void> {
  await post(f, "/api/auth/logout").catch(() => undefined);
}

/** Player-facing text for a failed password change. */
export function changePasswordMessage(status: number): string {
  if (status === 403) return t("auth.err.wrongCurrent");
  if (status === 429) return t("auth.err.tooManyAttempts");
  if (status === 400) return t("auth.err.enterPasswords");
  if (status === 401) return t("auth.err.signedOut");
  return t("auth.err.changeFailed");
}

/** Changes the password; this device stays signed in, every other device is signed out. */
export async function changePassword(
  current: string,
  password: string,
  f: Fetch = fetch,
): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    const res = await post(f, "/api/auth/change-password", { current, password });
    return res.ok ? { ok: true } : { ok: false, message: changePasswordMessage(res.status) };
  } catch {
    return {
      ok: false,
      message: t("auth.err.offline"),
    };
  }
}
