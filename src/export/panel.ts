// The driver's export page for one gig: see each asset's approval, then download the folder. A
// plain warning comes first when something is vetoed or not reviewed; it can be dismissed, and the
// export always works (D-057).
import { getLang, t, type Key } from "../i18n";
import { downloadUrl, fetchExport, loadExportSummary } from "./api";
import "./export.css";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

const STATUS: Record<string, Key> = {
  approved: "exp.status.approved",
  vetoed: "exp.status.vetoed",
  not_reviewed: "exp.status.notReviewed",
};

/** Fills `section` with the export page for one gig; `back` returns to the gig list. */
export async function showExportPanel(
  section: HTMLElement,
  campaignId: string,
  title: string,
  back: () => void,
): Promise<void> {
  section.replaceChildren(el("h2", {}, `${t("exp.title")}: ${title}`));
  const backBtn = el("button", { type: "button", id: "exp-back" }, t("exp.back"));
  backBtn.onclick = back;
  const s = await loadExportSummary(campaignId);
  if (!s) {
    section.append(
      el("p", { className: "gig-error", role: "alert" }, t("exp.err.load")),
      el("div", { className: "gig-actions" }, backBtn),
    );
    return;
  }
  if (!s.shippable) {
    section.append(
      el("p", { id: "exp-empty" }, t("exp.empty")),
      el("div", { className: "gig-actions" }, backBtn),
    );
    return;
  }

  const list = el("ul", { className: "exp-items" });
  for (const i of s.items) {
    list.append(
      el(
        "li",
        { className: `exp-item exp-${i.status}` },
        el("strong", {}, i.label || i.kind),
        ` · ${t(STATUS[i.status]!)}`,
        i.hasFile ? "" : ` · ${t("exp.noFile")}`,
      ),
    );
  }

  const go = el("a", { id: "exp-download", className: "exp-download" }, t("exp.download"));
  go.href = downloadUrl(campaignId, getLang());
  go.setAttribute("download", "");
  // Fetch the folder ourselves so a failure shows a plain message and the driver can tap again.
  const failed = el("p", { className: "gig-error", role: "alert", id: "exp-error", hidden: true });
  go.onclick = async (ev) => {
    ev.preventDefault();
    if (go.getAttribute("aria-busy") === "true") return; // one fetch at a time
    failed.hidden = true;
    go.setAttribute("aria-busy", "true");
    const file = await fetchExport(campaignId, getLang());
    go.removeAttribute("aria-busy");
    if (!file.ok) {
      failed.textContent = t("exp.err.download");
      failed.hidden = false;
      return;
    }
    const url = URL.createObjectURL(file.blob);
    const a = el("a", { href: url, download: file.filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const actions = el("div", { className: "gig-actions" });
  if (s.needsWarning) {
    // Hidden until the driver reads the warning; "Export anyway" (or Dismiss) reveals the download.
    go.hidden = true;
    const text = t("exp.warn")
      .replace("{vetoed}", String(s.vetoed))
      .replace("{notReviewed}", String(s.notReviewed));
    const anyway = el("button", { type: "button", id: "exp-anyway" }, t("exp.anyway"));
    const warn = el(
      "div",
      { className: "exp-warning", role: "alert", id: "exp-warning" },
      el("p", {}, text),
      anyway,
    );
    anyway.onclick = () => {
      warn.hidden = true;
      go.hidden = false;
      go.focus();
    };
    section.append(warn);
  }
  section.append(list, failed);
  actions.append(go, backBtn);
  section.append(actions);
}
