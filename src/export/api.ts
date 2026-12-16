// Export calls for the web app (docs/API.md "Exports"). DOM-free so they are unit-tested.
type Fetch = typeof fetch;

export interface ExportItem {
  id: string;
  label: string;
  kind: string;
  format: string;
  hasFile: boolean;
  status: "approved" | "vetoed" | "not_reviewed";
  approvedBy: string[];
  vetoes: { reviewer: string; reason: string }[];
}
export interface ExportSummary {
  assets: number;
  shippable: number;
  approved: number;
  vetoed: number;
  notReviewed: number;
  needsWarning: boolean;
  items: ExportItem[];
}

export async function loadExportSummary(
  campaignId: string,
  f: Fetch = fetch,
): Promise<ExportSummary | null> {
  try {
    const r = await f(`/api/exports/campaigns/${campaignId}`, { credentials: "same-origin" });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

/** The address that downloads the folder. The page navigates to it, so the phone saves the file. */
export const downloadUrl = (campaignId: string, lang: "en" | "it") =>
  `/api/exports/campaigns/${encodeURIComponent(campaignId)}/download?lang=${lang}`;
