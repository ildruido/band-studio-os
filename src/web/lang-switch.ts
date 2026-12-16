// The English / Italiano switch (BS-019). Saves the choice on this device and reloads, so every
// screen redraws in it. Used on the sign-in screen and at the top of the app.
import { getLang, saveLang, t, type Lang } from "../i18n";
import { saveDrafts } from "./draft";

export function langSwitch(): HTMLElement {
  const box = document.createElement("div");
  box.id = "lang-switch";
  box.className = "lang-switch";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", t("lang.label"));
  for (const lang of ["en", "it"] as const satisfies readonly Lang[]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = t(`lang.${lang}`);
    b.lang = lang;
    b.setAttribute("aria-pressed", String(getLang() === lang));
    b.onclick = () => {
      // Always save the choice: a second tab that still shows the old language must be able to
      // set it again, even though its own page already looks right.
      saveLang(lang);
      if (getLang() === lang) return;
      saveDrafts(); // an unfinished form comes back after the reload
      location.reload();
    };
    box.append(b);
  }
  return box;
}
