// Gig calls for the web app (docs/API.md "Campaigns"). DOM-free so the messages are unit-tested.
import { t, type Key } from "../i18n";

export interface Gig {
  id: string;
  venue: string;
  city: string;
  date: string;
  time: string;
  ticketUrl: string;
  ticketPrice: string;
  supportActs: string[];
  message: string;
  locked: boolean;
}
export type GigForm = Omit<Gig, "id" | "locked">;

export interface FieldError {
  field: string;
  code: "missing" | "invalid" | "too_long" | "past";
}

export type SaveResult =
  { ok: true; gig: Gig } | { ok: false; message: string; fields: FieldError[] };

type Fetch = typeof fetch;

const LABELS: Record<string, Key> = {
  venue: "gig.venue",
  city: "gig.city",
  date: "gig.date",
  time: "gig.time",
  ticketUrl: "gig.ticketUrl",
  ticketPrice: "gig.ticketPrice",
  message: "gig.message",
};

/** The sentence for one problem, naming the field in the current language. */
export function fieldMessage(e: FieldError): string {
  if (e.field === "ticket") return t("gig.err.ticket");
  if (e.field === "supportActs") return t("gig.err.supportActs");
  const label = LABELS[e.field];
  const text = t(`gig.err.${e.code}` as Key);
  return text.replace("{field}", label ? t(label) : e.field);
}

const send = (f: Fetch, method: string, url: string, body?: unknown) =>
  f(url, {
    method,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export async function listGigs(f: Fetch = fetch): Promise<Gig[] | null> {
  try {
    const r = await f("/api/campaigns", { credentials: "same-origin" });
    if (!r.ok) return null;
    return ((await r.json()) as { campaigns: Gig[] }).campaigns;
  } catch {
    return null;
  }
}

/** Creates a gig (no `id`) or edits one. A failure carries the text to show and the bad fields. */
export async function saveGig(form: GigForm, id?: string, f: Fetch = fetch): Promise<SaveResult> {
  let res: Response;
  try {
    res = await send(f, id ? "PUT" : "POST", id ? `/api/campaigns/${id}` : "/api/campaigns", form);
  } catch {
    return { ok: false, message: t("gig.err.generic"), fields: [] };
  }
  if (res.ok) return { ok: true, gig: (await res.json()) as Gig };
  const err = (
    (await res.json().catch(() => null)) as {
      error?: { code?: string; fields?: FieldError[] };
    } | null
  )?.error;
  if (res.status === 400 && err?.fields?.length)
    return { ok: false, message: t("gig.fix"), fields: err.fields };
  if (res.status === 409) return { ok: false, message: t("gig.err.locked"), fields: [] };
  if (res.status === 401) return { ok: false, message: t("gig.err.signedOut"), fields: [] };
  return { ok: false, message: t("gig.err.generic"), fields: [] };
}
