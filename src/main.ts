import "./style.css";
import { initialLang, loadLang, setLang, t } from "./i18n";
import { langSwitch } from "./web/lang-switch";
import { startPlatform } from "./platform";
import { reviewFromHash } from "./web/route";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

setLang(initialLang(loadLang(), navigator.languages));

$("lang-switch").replaceWith(langSwitch());

// Picks the platform for this build (the artifact runtime or the web server) and, on the web,
// shows the sign-in screen first. Everything the app needs from its host goes through getPlatform().
// A bandmate's review link (`#/review/<token>`) opens with no sign-in and no driver screens.
// Pasting a review link into a tab that already has the app open changes only the hash: reload.
const reviewToken = reviewFromHash(location.hash);
addEventListener("hashchange", () => {
  if (reviewFromHash(location.hash) !== reviewToken) location.reload();
});
if (reviewToken) {
  const { mountReviewPage } = await import("./reviews/page");
  await mountReviewPage(reviewToken);
} else await runApp();

async function runApp(): Promise<void> {
  await startPlatform();
  $("version").textContent = `v${__APP_VERSION__}`;
  $("status").textContent = t("app.ready");

  // Feature modules the app added (`pack add <module>`, e.g. `ai`) each put a file in src/modules/
  // that exports mount(root); they are mounted here in name order. With none, this is the whole page.
  type Module = { mount(root: HTMLElement): void | Promise<void> };
  const modules = import.meta.glob<Module>("./modules/*.ts", { eager: true });
  const root = document.querySelector<HTMLElement>("main") ?? document.body;
  for (const name of Object.keys(modules).sort()) await modules[name]!.mount(root);
}
