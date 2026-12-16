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

/** The address that downloads the folder. The page fetches it (`fetchExport`); the link itself is the fallback when scripts are off. */
export const downloadUrl = (campaignId: string, lang: "en" | "it") =>
  `/api/exports/campaigns/${encodeURIComponent(campaignId)}/download?lang=${lang}`;

export type ExportFile = { ok: true; blob: Blob; filename: string } | { ok: false };

/** The file name the server suggests, or a safe fallback. */
export function filenameFrom(disposition: string | null): string {
  const m = /filename="([^"\\/]+)"/.exec(disposition ?? "");
  return m?.[1] ?? "band-export.zip";
}

/**
 * Fetches the folder so a failure (server error, lost signal) can be told to the driver in their
 * own language instead of showing the browser's error page (BS-053).
 */
export async function fetchExport(
  campaignId: string,
  lang: "en" | "it",
  f: Fetch = fetch,
): Promise<ExportFile> {
  try {
    const r = await f(downloadUrl(campaignId, lang), { credentials: "same-origin" });
    if (!r.ok) return { ok: false };
    return {
      ok: true,
      blob: await r.blob(),
      filename: filenameFrom(r.headers.get("content-disposition")),
    };
  } catch {
    return { ok: false };
  }
}
