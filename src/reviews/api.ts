// Review-link calls for the web app (docs/API.md "Reviews"). DOM-free so they are unit-tested.
type Fetch = typeof fetch;

export interface ReviewLink {
  id: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  status: "active" | "expired" | "revoked";
}
export interface ReviewDecision {
  reviewer: string;
  assetId: string;
  assetLabel: string;
  decision: "approve" | "veto";
  reason: string;
  decidedAt: string;
}

/** The address a bandmate opens. The token sits after `#`, so it is never sent in a page request. */
export const reviewUrl = (origin: string, token: string) => `${origin}/#/review/${token}`;

const json = (f: Fetch, method: string, url: string, body?: unknown) =>
  f(url, {
    method,
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export async function listReviews(
  campaignId: string,
  f: Fetch = fetch,
): Promise<{ links: ReviewLink[]; decisions: ReviewDecision[] } | null> {
  try {
    const r = await json(f, "GET", `/api/reviews/campaigns/${campaignId}`);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** Makes a link; the token comes back this once. */
export async function createLink(
  campaignId: string,
  f: Fetch = fetch,
): Promise<(ReviewLink & { token: string }) | null> {
  try {
    const r = await json(f, "POST", `/api/reviews/campaigns/${campaignId}/links`);
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

export async function revokeLink(id: string, f: Fetch = fetch): Promise<boolean> {
  try {
    return (await json(f, "POST", `/api/reviews/links/${id}/revoke`)).ok;
  } catch {
    return false;
  }
}

export interface ReviewAsset {
  id: string;
  kind: string;
  label: string;
}
export type OpenResult =
  | {
      ok: true;
      band: string;
      gig: { venue: string; city: string; date: string; time: string };
      assets: ReviewAsset[];
      mine: Record<string, "approve" | "veto">;
    }
  | { ok: false; reason: "gone" | "busy" | "offline" };

/** What a bandmate sees for a token (and their own earlier answers, if they gave a name). */
export async function openReview(
  token: string,
  f: Fetch = fetch,
  reviewer?: string,
): Promise<OpenResult> {
  try {
    const r = await json(f, "POST", "/api/reviews/open", { token, reviewer });
    if (r.ok) {
      const d = await r.json();
      return { ok: true, ...d, assets: d.assets ?? [], mine: d.mine ?? {} };
    }
    return { ok: false, reason: r.status === 410 ? "gone" : r.status === 429 ? "busy" : "offline" };
  } catch {
    return { ok: false, reason: "offline" };
  }
}

export type DecideResult = "saved" | "gone" | "busy" | "failed";

/** Saves one answer. The reason is optional and only kept for a veto (D-061). */
export async function decide(
  a: {
    token: string;
    reviewer: string;
    assetId: string;
    decision: "approve" | "veto";
    reason?: string;
  },
  f: Fetch = fetch,
): Promise<DecideResult> {
  try {
    const r = await json(f, "POST", "/api/reviews/decide", a);
    if (r.ok) return "saved";
    return r.status === 410 ? "gone" : r.status === 429 ? "busy" : "failed";
  } catch {
    return "failed";
  }
}

const NAME_KEY = "bso.reviewer";
/** The first name is asked once and remembered on this phone. Blocked storage just means asking again. */
export const savedName = (): string => {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
};
export const saveName = (n: string): void => {
  try {
    localStorage.setItem(NAME_KEY, n);
  } catch {
    /* ask again next time */
  }
};
