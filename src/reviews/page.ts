// The page a bandmate lands on from a review link: no sign-in, no account. DOM calls only.
import { t, type Key } from "../i18n";
import { decide, openReview, saveName, savedName, type ReviewAsset } from "./api";
import "./reviews.css";

const REASONS: Key[] = ["rev.page.r1", "rev.page.r2", "rev.page.r3", "rev.page.r4"];

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

export async function mountReviewPage(token: string): Promise<void> {
  const main = document.querySelector<HTMLElement>("main") ?? document.body;
  main.replaceChildren();
  document.title = t("rev.page.title");
  const section = document.createElement("section");
  section.id = "review-page";
  main.append(section);
  const say = (tag: "h1" | "p", text: string, cls = "") =>
    section.append(el(tag, { textContent: text, className: cls }));

  let name = savedName();
  const r = await openReview(token, undefined, name || undefined);
  if (!r.ok) {
    const key: Record<string, Key> = {
      gone: "rev.page.gone",
      busy: "rev.page.busy",
      offline: "rev.page.offline",
    };
    say("p", t(key[r.reason]!), "review-gone");
    return;
  }
  const { gig, assets } = r;
  const mine = { ...r.mine };
  if (r.band)
    say(
      "p",
      t("rev.page.from").replace("{band}", () => r.band),
      "lede",
    );
  say("h1", `${gig.venue}, ${gig.city}`);
  say("p", `${gig.date} ${gig.time}`);
  if (!assets.length) return void say("p", t("rev.page.soon"), "review-soon");

  const list = el("div", { className: "rv-assets" });
  const gate = el("form", { className: "rv-name" });

  const askName = () => {
    list.hidden = true;
    gate.hidden = false;
    input.value = name;
  };
  const input = el("input", {
    type: "text",
    id: "rv-name",
    maxLength: 40,
    autocomplete: "given-name",
  });
  const err = el("p", { role: "alert", className: "gig-error" });
  gate.append(
    el("label", { htmlFor: "rv-name" }, t("rev.page.name")),
    el("p", { className: "hint" }, t("rev.page.nameWhy")),
    input,
    err,
    el("button", { type: "submit" }, t("rev.page.nameGo")),
  );
  gate.onsubmit = (e) => {
    e.preventDefault();
    const v = input.value.replace(/\s+/g, " ").trim();
    // eslint-disable-next-line no-control-regex
    if (!v || v.length > 40 || /[\u0000-\u001f\u007f<>]/.test(v)) {
      err.textContent = t("rev.page.nameBad");
      return;
    }
    name = v;
    saveName(v);
    gate.hidden = true;
    list.hidden = false;
    // Answers given earlier under this name come back, so a second phone starts where they left off.
    changing.clear();
    for (const k of Object.keys(mine)) delete mine[k]; // the last name's answers are not this one's
    draw();
    void openReview(token, undefined, v).then((o) => {
      if (o.ok && name === v) Object.assign(mine, o.mine);
      draw();
    });
  };

  // Assets where "Change my answer" is open: the saved answer stays until a new one is sent.
  const changing = new Set<string>();
  let busy = false;
  const send = async (
    a: ReviewAsset,
    decision: "approve" | "veto",
    reason: string,
    note: HTMLElement,
  ) => {
    if (busy) return;
    busy = true;
    list.querySelectorAll("button").forEach((x) => (x.disabled = true));
    const res = await decide({ token, reviewer: name, assetId: a.id, decision, reason });
    busy = false;
    list.querySelectorAll("button").forEach((x) => (x.disabled = false));
    if (res === "saved") {
      mine[a.id] = decision;
      changing.delete(a.id);
      return draw();
    }
    if (res === "gone") return void location.reload(); // shows the "does not work" page
    note.textContent = t("rev.page.saveFail");
  };

  const card = (a: ReviewAsset) => {
    const box = el("article", { className: "rv-asset" }, el("h2", {}, a.label));
    const note = el("p", { role: "alert", className: "gig-error" });
    const done = mine[a.id];
    if (done) {
      box.append(
        el(
          "p",
          { className: `rv-said rv-${done}` },
          t(done === "approve" ? "rev.page.saidOk" : "rev.page.saidNo"),
        ),
      );
      if (!changing.has(a.id)) {
        const change = el("button", { type: "button", className: "link" }, t("rev.page.change"));
        change.onclick = () => {
          changing.add(a.id);
          draw();
        };
        box.append(change);
        return box;
      }
      // Open for a new answer; leaving it as is keeps the saved one.
      const keep = el("button", { type: "button", className: "link" }, t("rev.page.keep"));
      keep.onclick = () => {
        changing.delete(a.id);
        draw();
      };
      box.append(keep);
    }
    const ok = el("button", { type: "button", className: "rv-ok" }, t("rev.page.ok"));
    const no = el("button", { type: "button", className: "rv-no" }, t("rev.page.no"));
    ok.onclick = () => void send(a, "approve", "", note);
    // The sheet opens under the asset, so the asset stays in view while the reason is chosen.
    const sheet = el("div", { className: "rv-sheet", hidden: true });
    no.onclick = () => {
      sheet.hidden = !sheet.hidden;
    };
    const chips = REASONS.map((k) => {
      const b = el("button", { type: "button", className: "rv-chip" }, t(k));
      b.onclick = () => void send(a, "veto", t(k), note);
      return b;
    });
    const words = el("input", { type: "text", maxLength: 140, className: "rv-words" });
    words.setAttribute("aria-label", t("rev.page.otherWords"));
    words.placeholder = t("rev.page.otherWords");
    const sendNo = el("button", { type: "button", className: "rv-send" }, t("rev.page.sendNo"));
    sendNo.onclick = () => void send(a, "veto", words.value, note);
    sheet.append(el("p", {}, t("rev.page.why")), ...chips, words, sendNo);
    box.append(el("div", { className: "rv-buttons" }, ok, no), sheet, note);
    return box;
  };

  const draw = () => {
    list.replaceChildren();
    const notYou = el("button", { type: "button", className: "link" }, t("rev.page.notYou"));
    notYou.onclick = askName;
    list.append(
      el(
        "p",
        {},
        t("rev.page.hi").replace("{name}", () => name),
        " ",
        notYou,
      ),
      el("p", { className: "hint" }, t("rev.page.noHelp")),
      ...assets.map(card),
    );
  };
  section.append(gate, list);
  if (name) {
    gate.hidden = true;
    draw();
  } else {
    list.hidden = true;
  }
}
