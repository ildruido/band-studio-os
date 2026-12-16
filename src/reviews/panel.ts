// The driver's side of a review link: make one, copy it, turn it off, see who answered.
import { t } from "../i18n";
import {
  createLink,
  listReviews,
  reviewUrl,
  revokeLink,
  type ReviewDecision,
  type ReviewLink,
} from "./api";
import "./reviews.css";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

const when = (iso: string) => new Date(iso).toLocaleString();

export function answerLine(d: ReviewDecision): string {
  const vals: Record<string, string> = {
    name: d.reviewer,
    asset: d.assetLabel || d.assetId,
    reason: d.reason,
    when: when(d.decidedAt),
  };
  // One pass, so a name containing "{asset}" or "$&" is shown as typed.
  const key =
    d.decision === "approve" ? "rev.approved" : d.reason ? "rev.vetoedReason" : "rev.vetoed";
  return t(key).replace(/\{(name|asset|when|reason)\}/g, (_, k: string) => vals[k]!);
}

const statusText = (l: ReviewLink) =>
  l.status === "active"
    ? t("rev.active").replace("{date}", () => new Date(l.expiresAt).toLocaleDateString())
    : t(l.status === "expired" ? "rev.expired" : "rev.revoked");

/** Fills `section` with the review panel for one gig; `back` returns to the gig list. */
export async function showReviewPanel(
  section: HTMLElement,
  campaignId: string,
  title: string,
  back: () => void,
  fresh?: { url: string },
  notice = "",
): Promise<void> {
  section.replaceChildren(el("h2", {}, `${t("rev.title")}: ${title}`));
  const backBtn = el("button", { type: "button" }, t("rev.back"));
  backBtn.onclick = back;
  section.append(el("p", {}, t("rev.intro")));
  const create = el("button", { type: "button", id: "rev-create" }, t("rev.create"));
  create.onclick = async () => {
    create.disabled = true;
    const l = await createLink(campaignId);
    if (!l) {
      create.disabled = false;
      return void showReviewPanel(
        section,
        campaignId,
        title,
        back,
        undefined,
        t("rev.err.generic"),
      );
    }
    void showReviewPanel(section, campaignId, title, back, {
      url: reviewUrl(location.origin, l.token),
    });
  };
  section.append(create);
  if (notice) section.append(el("p", { role: "status", className: "gig-notice" }, notice));

  if (fresh) {
    const field = el("input", { type: "text", readOnly: true, value: fresh.url, id: "rev-url" });
    field.className = "rev-link";
    field.setAttribute("aria-label", t("rev.created"));
    const copy = el("button", { type: "button", id: "rev-copy" }, t("rev.copy"));
    const msg = el("span", { role: "status" });
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(fresh.url);
        msg.textContent = t("rev.copied");
      } catch {
        field.select();
        msg.textContent = t("rev.copyManual");
      }
    };
    section.append(el("p", {}, el("strong", {}, t("rev.created"))), field, copy, msg);
  }

  const data = await listReviews(campaignId);
  if (!data) {
    section.append(el("p", { className: "gig-error", role: "alert" }, t("rev.err.load")));
  } else {
    const list = el("ul", { className: "rev-links" });
    if (!data.links.length) section.append(el("p", {}, t("rev.none")));
    for (const l of data.links) {
      const row = el("li", {}, statusText(l), " ");
      if (l.status === "active") {
        const off = el("button", { type: "button", className: "rev-revoke" }, t("rev.revoke"));
        off.onclick = async () => {
          off.disabled = true;
          const ok = await revokeLink(l.id);
          void showReviewPanel(
            section,
            campaignId,
            title,
            back,
            undefined,
            ok ? t("rev.revokeDone") : t("rev.err.generic"),
          );
        };
        row.append(off);
      }
      list.append(row);
    }
    section.append(list, el("h3", {}, t("rev.answers")));
    if (!data.decisions.length) section.append(el("p", {}, t("rev.noAnswers")));
    else
      section.append(
        el(
          "ul",
          { className: "rev-links" },
          ...data.decisions.map((d) => el("li", {}, answerLine(d))),
        ),
      );
  }
  section.append(el("div", { className: "gig-actions" }, backBtn));
}
