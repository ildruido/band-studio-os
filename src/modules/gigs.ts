// BS-011: the driver types a gig once; the list shows saved gigs, and a gig can be edited until
// its pack is generated. DOM calls only (no innerHTML); the server is the judge of what is valid.
import { fieldMessage, listGigs, saveGig, type FieldError, type Gig } from "../gigs/api";
import { t, type Key } from "../i18n";
import { showExportPanel } from "../export/panel";
import { showReviewPanel } from "../reviews/panel";
import { registerDraft, takeDraft } from "../web/draft";
import "./gigs.css";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

/** The ticket link as a tappable link that opens in a new tab; only http(s) is ever linked. */
function ticketLink(g: Gig): (Node | string)[] {
  if (!/^https?:\/\//i.test(g.ticketUrl)) return [];
  const a = el(
    "a",
    { href: g.ticketUrl, target: "_blank", rel: "noopener noreferrer" },
    t("gig.tickets"),
  );
  return [" · ", a];
}

export async function mount(root: HTMLElement): Promise<void> {
  const section = el("section", { id: "gigs" });
  root.append(section);

  async function showList(notice = ""): Promise<void> {
    section.replaceChildren();
    const gigs = await listGigs();
    section.append(el("h2", {}, t("gig.title")));
    if (notice) section.append(el("p", { className: "gig-notice", role: "status" }, notice));
    if (!gigs) {
      section.append(el("p", { className: "gig-error", role: "alert" }, t("gig.err.load")));
      return;
    }
    const add = el("button", { type: "button", id: "gig-add" }, t("gig.new"));
    add.onclick = () => showForm();
    section.append(add);
    if (!gigs.length) section.append(el("p", { className: "gig-empty" }, t("gig.none")));
    const list = el("ul", { className: "gig-list" });
    for (const g of gigs) {
      const edit = el("button", { type: "button" }, g.locked ? t("gig.locked") : t("gig.edit"));
      edit.disabled = g.locked;
      edit.onclick = () => showForm(g);
      const share = el("button", { type: "button", className: "gig-share" }, t("rev.share"));
      share.onclick = () => void showReviewPanel(section, g.id, g.venue, () => void showList());
      const exp = el("button", { type: "button", className: "gig-export" }, t("exp.share"));
      exp.onclick = () => void showExportPanel(section, g.id, g.venue, () => void showList());
      list.append(
        el(
          "li",
          {},
          el("strong", {}, `${g.venue}, ${g.city}`),
          el("span", {}, ` · ${g.date} ${g.time}`),
          ...ticketLink(g),
          " ",
          edit,
          " ",
          share,
          " ",
          exp,
        ),
      );
    }
    section.append(list);
  }

  // The typed values of the open gig form, so a language switch can bring them back.
  let openForm: (() => { id?: string; values: Record<string, string> } | null) | null = null;
  registerDraft("gig", () => openForm?.() ?? null);

  function showForm(gig?: Gig, kept?: Record<string, string>): void {
    section.replaceChildren(el("h2", {}, t(gig ? "gig.formEdit" : "gig.formNew")));
    const input = (name: string, label: Key, type = "text", value = "") => {
      const i = el("input", { type, name, value });
      i.setAttribute("autocomplete", "off");
      return { i, label: el("label", { className: "gig-field" }, t(label), i) };
    };
    const venue = input("venue", "gig.venue", "text", gig?.venue);
    const city = input("city", "gig.city", "text", gig?.city);
    const date = input("date", "gig.date", "date", gig?.date);
    const time = input("time", "gig.time", "time", gig?.time);
    const url = input("ticketUrl", "gig.ticketUrl", "url", gig?.ticketUrl);
    const price = input("ticketPrice", "gig.ticketPrice", "text", gig?.ticketPrice);
    const acts = el("textarea", {
      name: "supportActs",
      rows: 3,
      value: gig?.supportActs.join("\n") ?? "",
    });
    const message = input("message", "gig.message", "text", gig?.message);
    const errors = el("div", { className: "gig-error", role: "alert" });
    const save = el("button", { type: "submit" }, t("gig.save"));
    const cancel = el("button", { type: "button" }, t("gig.cancel"));
    cancel.onclick = () => void showList();
    const form = el(
      "form",
      { id: "gig-form", noValidate: true },
      venue.label,
      city.label,
      date.label,
      time.label,
      url.label,
      price.label,
      el("p", { className: "gig-hint" }, t("gig.ticketHint")),
      el("label", { className: "gig-field" }, t("gig.supportActs"), acts),
      message.label,
      errors,
      el("div", { className: "gig-actions" }, save, cancel),
    );
    const inputs: Record<string, HTMLInputElement | HTMLTextAreaElement> = {
      venue: venue.i,
      city: city.i,
      date: date.i,
      time: time.i,
      ticketUrl: url.i,
      ticketPrice: price.i,
      supportActs: acts,
      message: message.i,
      ticket: url.i,
    };
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      save.disabled = true;
      for (const i of Object.values(inputs)) i.removeAttribute("aria-invalid");
      errors.replaceChildren();
      const r = await saveGig(
        {
          venue: venue.i.value,
          city: city.i.value,
          date: date.i.value,
          time: time.i.value,
          ticketUrl: url.i.value,
          ticketPrice: price.i.value,
          supportActs: acts.value.split("\n"),
          message: message.i.value,
        },
        gig?.id,
      );
      if (r.ok) return void showList(t("gig.saved"));
      save.disabled = false;
      const list = el("ul");
      errors.append(el("p", {}, r.message), list);
      for (const e of r.fields as FieldError[]) {
        list.append(el("li", {}, fieldMessage(e)));
        inputs[e.field]?.setAttribute("aria-invalid", "true");
      }
      inputs[(r.fields[0]?.field as string) ?? ""]?.focus();
    };
    openForm = () =>
      form.isConnected
        ? {
            id: gig?.id,
            values: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, v.value])),
          }
        : null;
    for (const [k, v] of Object.entries(kept ?? {})) if (inputs[k]) inputs[k].value = v;
    section.append(form);
    venue.i.focus();
  }

  await showList();
  const kept = takeDraft<{ id?: string; values: Record<string, string> }>("gig");
  if (kept) {
    const gigs = kept.id ? await listGigs() : null;
    const gig = kept.id ? gigs?.find((g) => g.id === kept.id && !g.locked) : undefined;
    if (!kept.id || gig) showForm(gig, kept.values);
  }
}
