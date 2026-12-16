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

export type OpenResult =
  | { ok: true; band: string; gig: { venue: string; city: string; date: string; time: string } }
  | { ok: false; reason: "gone" | "busy" | "offline" };

/** What a bandmate sees for a token. Unknown, expired and revoked are all "gone". */
export async function openReview(token: string, f: Fetch = fetch): Promise<OpenResult> {
  try {
    const r = await json(f, "POST", "/api/reviews/open", { token });
    if (r.ok) return { ok: true, ...(await r.json()) };
    return { ok: false, reason: r.status === 410 ? "gone" : r.status === 429 ? "busy" : "offline" };
  } catch {
    return { ok: false, reason: "offline" };
  }
}
