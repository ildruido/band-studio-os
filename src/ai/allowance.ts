// The driver's AI allowance (docs/API.md "Events and AI allowance"). DOM-free so it is unit-tested.
// Any screen that needs AI asks here first and shows `blockedMessage` instead of a failed call.
import { getLang, t } from "../i18n";

type Fetch = typeof fetch;

export interface Allowance {
  blocked: boolean;
  reason: "band_allowance" | "global_cap" | null;
  usedEur: number;
  limitEur: number;
  remainingEur: number;
  resetsOn: string;
}

export async function loadAllowance(f: Fetch = fetch): Promise<Allowance | null> {
  try {
    const r = await f("/api/events/allowance", { credentials: "same-origin" });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** A plain sentence saying which limit stopped the driver, or null when AI is available. */
export function blockedMessage(a: Allowance | null): string | null {
  if (!a?.blocked) return null;
  if (a.reason === "global_cap") return t("ai.blocked.global");
  const date = new Date(`${a.resetsOn}T00:00:00Z`).toLocaleDateString(
    getLang() === "it" ? "it-IT" : "en-GB",
    { day: "numeric", month: "long", timeZone: "UTC" },
  );
  return t("ai.blocked.band").replace("{date}", date);
}
