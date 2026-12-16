// The page a bandmate lands on from a review link: no sign-in, no account. DOM calls only.
import { t, type Key } from "../i18n";
import { openReview } from "./api";
import "./reviews.css";

export async function mountReviewPage(token: string): Promise<void> {
  const main = document.querySelector<HTMLElement>("main") ?? document.body;
  main.replaceChildren();
  document.title = t("rev.page.title");
  const section = document.createElement("section");
  section.id = "review-page";
  const say = (tag: "h1" | "p", text: string, cls = "") => {
    const n = document.createElement(tag);
    n.textContent = text;
    if (cls) n.className = cls;
    section.append(n);
  };
  main.append(section);
  const r = await openReview(token);
  if (!r.ok) {
    const key: Record<string, Key> = {
      gone: "rev.page.gone",
      busy: "rev.page.busy",
      offline: "rev.page.offline",
    };
    say("p", t(key[r.reason]!), "review-gone");
    return;
  }
  if (r.band)
    say(
      "p",
      t("rev.page.from").replace("{band}", () => r.band),
      "lede",
    );
  say("h1", `${r.gig.venue}, ${r.gig.city}`);
  say("p", `${r.gig.date} ${r.gig.time}`);
  say("p", t("rev.page.soon"), "review-soon");
}
