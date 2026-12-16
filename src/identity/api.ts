// The band identity calls (docs/API.md "Identity"). DOM-free so the rules are unit-tested.
import { t } from "../i18n";

export interface IdentityImage {
  id: string;
  credit: string;
  url: string;
}

export interface Identity {
  version: number;
  name: string;
  genres: string[];
  grit: number;
  never: string[];
  images: IdentityImage[];
  limits: { images: number; imageBytes: number };
}

export type IdentityInput = Pick<Identity, "name" | "genres" | "grit" | "never">;
export type Result<T> = { ok: true; value: T } | { ok: false; message: string };

type Fetch = typeof fetch;

/** The longest side of a reference image after the phone shrinks it. */
export const MAX_EDGE = 1600;

/** "punk, Garage ,," -> ["punk", "Garage"] */
export function splitList(text: string, separator: RegExp): string[] {
  return text
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The size an image shrinks to: the longest side at most MAX_EDGE, never enlarged. */
export function shrinkSize(width: number, height: number, max = MAX_EDGE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

const failed = (e: unknown): { ok: false; message: string } => ({
  ok: false,
  message: e instanceof TypeError ? t("identity.err.offline") : t("identity.err.save"),
});

export async function loadIdentity(f: Fetch = fetch): Promise<Identity | null> {
  try {
    const res = await f("/api/identity", { credentials: "same-origin" });
    return res.ok ? ((await res.json()) as Identity) : null;
  } catch {
    return null;
  }
}

export async function saveIdentity(
  input: IdentityInput,
  f: Fetch = fetch,
): Promise<Result<Identity>> {
  try {
    const res = await f("/api/identity", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.status === 400) return { ok: false, message: t("identity.err.name") };
    return res.ok ? { ok: true, value: (await res.json()) as Identity } : failed(null);
  } catch (e) {
    return failed(e);
  }
}

export function uploadMessage(status: number, code?: string): string {
  if (code === "rights_required") return t("identity.err.rights");
  if (status === 415) return t("identity.err.type");
  if (status === 413) return t("identity.err.tooLarge");
  if (status === 409) return t("identity.err.limit");
  return t("identity.err.upload");
}

export async function addImage(
  image: Blob,
  credit: string,
  rightsConfirmed: boolean,
  f: Fetch = fetch,
): Promise<Result<Identity>> {
  try {
    const res = await f("/api/identity/images", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": image.type || "application/octet-stream",
        "x-rights-confirmed": rightsConfirmed ? "yes" : "no",
        "x-credit": encodeURIComponent(credit.trim()),
      },
      body: image,
    });
    if (res.ok) return { ok: true, value: (await res.json()) as Identity };
    const code = ((await res.json().catch(() => null)) as { error?: { code?: string } } | null)
      ?.error?.code;
    return { ok: false, message: uploadMessage(res.status, code) };
  } catch (e) {
    return {
      ok: false,
      message: e instanceof TypeError ? t("identity.err.offline") : t("identity.err.upload"),
    };
  }
}

export async function removeImage(id: string, f: Fetch = fetch): Promise<Result<Identity>> {
  try {
    const res = await f(`/api/identity/images/${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    return res.ok ? { ok: true, value: (await res.json()) as Identity } : failed(null);
  } catch (e) {
    return failed(e);
  }
}
