import "./style.css";
import { getLang, initialLang, loadLang, saveLang, setLang, t, type Lang } from "./i18n";
import { startPlatform } from "./platform";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

setLang(initialLang(loadLang(), navigator.languages));

// The language switch: saves the choice on this device and reloads, so every screen redraws in it.
const switcher = $("lang-switch");
switcher.setAttribute("role", "group");
switcher.setAttribute("aria-label", t("lang.label"));
for (const lang of ["en", "it"] as const satisfies readonly Lang[]) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = t(`lang.${lang}`);
  b.lang = lang;
  b.setAttribute("aria-pressed", String(getLang() === lang));
  b.onclick = () => {
    if (getLang() === lang) return;
    saveLang(lang);
    location.reload();
  };
  switcher.append(b);
}

// Picks the platform for this build (the artifact runtime or the web server) and, on the web,
// shows the sign-in screen first. Everything the app needs from its host goes through getPlatform().
await startPlatform();
$("version").textContent = `v${__APP_VERSION__}`;
$("status").textContent = t("app.ready");

// Feature modules the app added (`pack add <module>`, e.g. `ai`) each put a file in src/modules/
// that exports mount(root); they are mounted here in name order. With none, this is the whole page.
type Module = { mount(root: HTMLElement): void | Promise<void> };
const modules = import.meta.glob<Module>("./modules/*.ts", { eager: true });
const root = document.querySelector<HTMLElement>("main") ?? document.body;
for (const name of Object.keys(modules).sort()) await modules[name]!.mount(root);
