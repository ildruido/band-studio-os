// BS-017: what goes in the export folder. Pure functions (no database, no files), so the rules are
// unit-tested: approval status (D-057: shown, never blocking), file names, captions, the suggested
// posting schedule and the description file.
import { descriptionBlock, isMarked, type AssetAiFlag, type AiSourceType } from "../marking.js";

export type Lang = "en" | "it";
export type ApprovalStatus = "approved" | "vetoed" | "not_reviewed";

export interface Decision {
  reviewer: string;
  decision: "approve" | "veto";
  reason: string;
}

export interface ExportAsset {
  id: string;
  kind: string;
  label: string;
  /** feed, story, a4, a3 ... Empty when the asset has none. */
  format: string;
  mime: "image/png" | "image/jpeg" | "application/pdf";
  file: Buffer | null;
  caption: string;
  flag: AssetAiFlag;
  decisions: Decision[];
}

export interface ExportGig {
  band: string;
  venue: string;
  city: string;
  /** YYYY-MM-DD */
  date: string;
  time: string;
}

export interface Approval {
  status: ApprovalStatus;
  approvedBy: string[];
  vetoes: { reviewer: string; reason: string }[];
}

/** One veto outweighs any number of approvals; no answer at all is "not reviewed". Never blocks. */
export function approvalOf(decisions: Decision[]): Approval {
  const approvedBy = decisions.filter((d) => d.decision === "approve").map((d) => d.reviewer);
  const vetoes = decisions
    .filter((d) => d.decision === "veto")
    .map((d) => ({ reviewer: d.reviewer, reason: d.reason }));
  const status: ApprovalStatus = vetoes.length
    ? "vetoed"
    : approvedBy.length
      ? "approved"
      : "not_reviewed";
  return { status, approvedBy, vetoes };
}

/** What the driver sees before exporting: counts only, so the warning can be one plain line. */
export function summarize(assets: ExportAsset[]) {
  let approved = 0;
  let vetoed = 0;
  let notReviewed = 0;
  // Only files that ship count: an asset with no file is not in the folder, so it is not warned about.
  for (const a of assets.filter((x) => x.file)) {
    const s = approvalOf(a.decisions).status;
    if (s === "approved") approved++;
    else if (s === "vetoed") vetoed++;
    else notReviewed++;
  }
  return {
    assets: assets.length,
    shippable: assets.filter((a) => a.file).length,
    approved,
    vetoed,
    notReviewed,
    needsWarning: vetoed + notReviewed > 0,
  };
}

export const flagOf = (
  sourceType: AiSourceType,
  provider: string,
  madeOn: string | null,
  fallbackDay: string,
): AssetAiFlag => ({
  aiGenerated: sourceType !== "none",
  aiSourceType: sourceType,
  provider: sourceType === "none" ? "" : provider,
  madeOn: madeOn ?? fallbackDay,
});

const EXT = { "image/png": "png", "image/jpeg": "jpg", "application/pdf": "pdf" } as const;

/** Where each shippable asset goes in the folder: images/ for pictures, print/ for PDFs. */
export function planFiles(assets: ExportAsset[]): { asset: ExportAsset; path: string }[] {
  const out: { asset: ExportAsset; path: string }[] = [];
  const seen = new Map<string, number>();
  for (const a of assets) {
    if (!a.file) continue;
    const base = (a.format || a.kind).toLowerCase().replace(/[^a-z0-9]+/g, "-") || "asset";
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const dir = a.mime === "application/pdf" ? "print" : "images";
    out.push({
      asset: a,
      path: `${dir}/${String(out.length + 1).padStart(2, "0")}-${base}${n > 1 ? `-${n}` : ""}.${EXT[a.mime]}`,
    });
  }
  return out;
}

const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export interface Slot {
  date: string;
  time: string;
  note: "announce" | "reminder" | "last_call" | "day_of" | "print";
}

/**
 * A suggestion, never a rule (the driver posts by hand). Feed: announce 14 days ahead, remind 2
 * days ahead. Stories: 7, 3, then 1 day ahead and on the day. Print: put up 14 days ahead. A date
 * already past becomes today, so nothing is suggested in the past.
 */
export function suggestSlot(format: string, nth: number, gigDate: string, today: string): Slot {
  const pick = (days: number[], times: string, note: Slot["note"][]): Slot => {
    const i = Math.min(nth, days.length - 1);
    const d = addDays(gigDate, -days[i]!);
    return { date: d < today ? today : d, time: times, note: note[i]! };
  };
  if (format === "feed") return pick([14, 2], "18:00", ["announce", "reminder"]);
  if (format === "story")
    return pick([7, 3, 1, 0], "12:00", ["announce", "reminder", "last_call", "day_of"]);
  if (format === "a4" || format === "a3") return pick([14], "10:00", ["print"]);
  return pick([7], "18:00", ["announce"]);
}

const TXT = {
  en: {
    status: {
      approved: "Approved",
      vetoed: "NOT APPROVED: vetoed",
      not_reviewed: "NOT APPROVED: not reviewed yet",
    },
    note: {
      announce: "announce",
      reminder: "reminder",
      last_call: "last call",
      day_of: "on the day",
      print: "print and put up",
    },
    title: "Band Studio OS export",
    gig: "Gig",
    file: "File",
    format: "Format",
    kind: "Kind",
    approval: "Approval",
    by: "by",
    caption: "Caption",
    schedule: "Suggested post",
    ai: "Made with AI",
    yes: "yes",
    no: "no",
    none: "(none)",
    missing: "No file yet: not in this folder",
    intro:
      "You exported this folder yourself. Assets marked NOT APPROVED were vetoed or not reviewed by your bandmates; you decide what to post.",
    capsHead: "Captions",
    schedHead: "Suggested posting schedule (a suggestion: post when it suits you)",
    at: "at",
  },
  it: {
    status: {
      approved: "Approvato",
      vetoed: "NON APPROVATO: bocciato",
      not_reviewed: "NON APPROVATO: non ancora visto",
    },
    note: {
      announce: "annuncio",
      reminder: "promemoria",
      last_call: "ultimo richiamo",
      day_of: "il giorno stesso",
      print: "stampa e affiggi",
    },
    title: "Esportazione Band Studio OS",
    gig: "Concerto",
    file: "File",
    format: "Formato",
    kind: "Tipo",
    approval: "Approvazione",
    by: "da",
    caption: "Didascalia",
    schedule: "Pubblicazione suggerita",
    ai: "Creato con l'IA",
    yes: "sì",
    no: "no",
    none: "(nessuna)",
    missing: "Nessun file ancora: non è in questa cartella",
    intro:
      "Hai esportato tu questa cartella. Le risorse NON APPROVATE sono state bocciate o non ancora viste dai tuoi compagni; decidi tu cosa pubblicare.",
    capsHead: "Didascalie",
    schedHead: "Calendario di pubblicazione suggerito (è un suggerimento: pubblica quando vuoi)",
    at: "alle",
  },
} as const;

/** A file name that is safe on every system, for the archive name. */
export function slug(s: string): string {
  const out = s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return out || "gig";
}

export interface BundleTexts {
  captions: string;
  schedule: string;
  description: string;
}

export function buildTexts(
  gig: ExportGig,
  assets: ExportAsset[],
  lang: Lang,
  today: string,
): BundleTexts {
  const L = TXT[lang];
  const plan = planFiles(assets);
  const pathOf = new Map(plan.map((p) => [p.asset.id, p.path]));
  const header = `${L.title}\n${L.gig}: ${gig.band} - ${gig.venue}, ${gig.city} - ${gig.date} ${gig.time}\n`;

  // Slots count per format in file order, so the first story is the earliest.
  const nth = new Map<string, number>();
  const slotOf = new Map<string, Slot>();
  for (const { asset } of plan) {
    const f = asset.format;
    const n = nth.get(f) ?? 0;
    nth.set(f, n + 1);
    slotOf.set(asset.id, suggestSlot(f, n, gig.date, today));
  }
  const slotText = (a: ExportAsset) => {
    const s = slotOf.get(a.id);
    return s ? `${s.date} ${L.at} ${s.time} (${L.note[s.note]})` : L.none;
  };

  const captions =
    `${header}\n${L.capsHead}\n\n` +
    plan
      .filter(({ asset }) => asset.caption.trim() !== "")
      .map(({ asset, path }) => `${path}\n${asset.caption.trim()}\n`)
      .join("\n");

  const schedule =
    `${header}\n${L.schedHead}\n\n` +
    [...plan]
      .map(({ asset, path }) => ({ path, asset, slot: slotOf.get(asset.id)! }))
      .sort((x, y) => (x.slot.date + x.slot.time).localeCompare(y.slot.date + y.slot.time))
      .map((s) => `${s.slot.date} ${L.at} ${s.slot.time}  ${s.path}  (${L.note[s.slot.note]})`)
      .join("\n") +
    "\n";

  const blocks = assets.map((a) => {
    const ap = approvalOf(a.decisions);
    const who =
      ap.status === "approved"
        ? ` ${L.by} ${ap.approvedBy.join(", ")}`
        : ap.status === "vetoed"
          ? ` ${L.by} ${ap.vetoes.map((v) => (v.reason ? `${v.reviewer} (${v.reason})` : v.reviewer)).join(", ")}`
          : "";
    return [
      `${L.file}: ${pathOf.get(a.id) ?? L.missing}`,
      `${L.kind}: ${a.label || a.kind}`,
      `${L.format}: ${a.format || a.mime}`,
      `${L.approval}: ${L.status[ap.status]}${who}`,
      `${L.caption}: ${a.caption.trim() || L.none}`,
      `${L.schedule}: ${slotText(a)}`,
      `${L.ai}: ${isMarked(a.flag) ? L.yes : L.no}`,
    ].join("\n");
  });

  // Last: the AI-marking lines from BS-020, one per shipped AI file, plus the driver note.
  const ai = descriptionBlock(
    plan.map(({ asset, path }) => ({ fileName: path, flag: asset.flag })),
    lang,
  );
  const description =
    `${header}\n${L.intro}\n\n` + blocks.join("\n\n") + (ai ? `\n\n${ai}\n` : "\n");
  return { captions, schedule, description };
}
