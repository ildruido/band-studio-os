// The band identity form (BS-010): name, genres, grit, "never like this" and up to five
// reference images. Shown once the driver is signed in. DOM calls only, no innerHTML.
import { t } from "../i18n";
import {
  MAX_EDGE,
  checkIdentity,
  saveMessage,
  shrinkSize,
  splitList,
  removeMessage,
  uploadMessage,
} from "../identity/api";
import { getPlatform } from "../platform";
import type { Identity } from "../platform/capabilities/identity";
import "../identity/identity.css";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
}

/** Shrinks a photo on the phone before it goes up: longest side 1600 px, JPEG. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = shrinkSize(bitmap.width, bitmap.height, MAX_EDGE);
  const canvas = el("canvas", { width, height });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // JPEG has no transparency: a see-through logo lands on white, not black
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("shrink"))), "image/jpeg", 0.85),
  );
}

export async function mount(root: HTMLElement): Promise<void> {
  const maybeApi = await getPlatform().identity();
  const identity = await maybeApi?.load();
  if (!maybeApi || !identity) return;
  const api = maybeApi; // not signed in (or no accounts): nothing to set up here
  let current: Identity = identity;

  const name = el("input", { type: "text", name: "band-name", maxLength: 80, required: true });
  const genres = el("input", { type: "text", name: "genres", autocomplete: "off" });
  const grit = el("input", { type: "range", name: "grit", min: "1", max: "5", step: "1" });
  const gritValue = el("output", { className: "identity-grit-value" });
  const never = el("textarea", { name: "never", rows: 4 });
  const saveMsg = el("p", { className: "identity-message", role: "status" });
  const save = el("button", { type: "submit" }, t("identity.save"));

  const gritLabel = () => {
    const n = Number(grit.value);
    const word =
      n === 1
        ? t("identity.grit1")
        : n === 5
          ? t("identity.grit5")
          : n === 3
            ? t("identity.grit3")
            : "";
    gritValue.textContent = word ? `${n} · ${word}` : String(n);
  };
  grit.addEventListener("input", gritLabel);

  const imageList = el("ul", { className: "identity-images" });
  const imageMsg = el("p", { className: "identity-message", role: "alert" });
  const rights = el("input", { type: "checkbox", name: "rights" });
  const credit = el("input", { type: "text", name: "credit", maxLength: 100, autocomplete: "off" });
  const file = el("input", {
    type: "file",
    accept: "image/jpeg,image/png,image/webp",
    hidden: true,
  });
  const add = el("button", { type: "button", id: "identity-add-image" }, t("identity.addImage"));
  const full = el("p", { className: "identity-help" }, t("identity.full"));

  const fill = (i: Identity) => {
    current = i;
    name.value = i.name;
    genres.value = i.genres.join(", ");
    grit.value = String(i.grit);
    never.value = i.never.join("\n");
    gritLabel();
    renderImages();
  };

  /** Reads the saved images again after the server said our list was out of date. */
  async function refreshImages() {
    const fresh = await api.load().catch(() => null);
    if (fresh) {
      current = { ...current, images: fresh.images, limits: fresh.limits };
      renderImages();
    }
  }

  function renderImages() {
    imageList.replaceChildren(
      ...current.images.map((img, index) => {
        const remove = el(
          "button",
          { type: "button", className: "link-button" },
          t("identity.remove"),
        );
        remove.addEventListener("click", async () => {
          remove.disabled = true;
          const r = await api.removeImage(img.id);
          if (r.ok) {
            current = r.value;
            renderImages();
          } else {
            imageMsg.textContent = removeMessage(r.status);
            remove.disabled = false;
            // Already gone (another tab or device): reload the list so the count is right.
            if (r.status === 404) await refreshImages();
          }
        });
        return el(
          "li",
          {},
          el("img", {
            src: img.url,
            alt: t("identity.imageAlt").replace("{n}", String(index + 1)),
            width: 72,
            height: 72,
          }),
          el("span", { className: "identity-credit" }, img.credit),
          remove,
        );
      }),
    );
    const isFull = current.images.length >= current.limits.images;
    add.hidden = isFull;
    full.hidden = !isFull;
  }

  add.addEventListener("click", () => {
    imageMsg.textContent = "";
    if (!rights.checked) {
      imageMsg.textContent = t("identity.err.rights");
      rights.focus();
      return;
    }
    file.click();
  });
  file.addEventListener("change", async () => {
    const picked = file.files?.[0];
    file.value = "";
    if (!picked) return;
    add.disabled = true;
    imageMsg.textContent = "";
    try {
      const small = await shrink(picked);
      const r = await api.addImage(small, credit.value, rights.checked);
      if (r.ok) {
        current = r.value;
        credit.value = "";
        rights.checked = false;
        renderImages();
      } else {
        imageMsg.textContent = uploadMessage(r.status, r.code);
        // At the limit: the list on screen was out of date, so show the real images.
        if (r.status === 409) await refreshImages();
      }
    } catch {
      imageMsg.textContent = t("identity.err.type");
    }
    add.disabled = false;
  });

  const form = el(
    "form",
    { className: "identity-card", id: "identity-form", noValidate: true },
    el("h2", {}, t("identity.title")),
    el("p", { className: "lede" }, t("identity.lede")),
    el("label", { className: "identity-field" }, t("identity.name"), name),
    el(
      "label",
      { className: "identity-field" },
      t("identity.genres"),
      genres,
      el("small", { className: "identity-help" }, t("identity.genresHelp")),
    ),
    el(
      "label",
      { className: "identity-field" },
      t("identity.grit"),
      el("span", { className: "identity-grit-row" }, grit, gritValue),
      el("small", { className: "identity-help" }, t("identity.gritHelp")),
    ),
    el(
      "label",
      { className: "identity-field" },
      t("identity.never"),
      never,
      el("small", { className: "identity-help" }, t("identity.neverHelp")),
    ),
    el(
      "fieldset",
      { className: "identity-field" },
      el("legend", {}, t("identity.images")),
      el("p", { className: "identity-help" }, t("identity.imagesHelp")),
      imageList,
      el("label", { className: "identity-check" }, rights, t("identity.rights")),
      el("label", { className: "identity-field" }, t("identity.credit"), credit),
      add,
      file,
      full,
      imageMsg,
    ),
    saveMsg,
    save,
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    saveMsg.textContent = "";
    const typed = {
      name: name.value,
      genres: splitList(genres.value, /[,\n]/),
      grit: Number(grit.value),
      never: splitList(never.value, /\n/),
    };
    const problem = checkIdentity(typed);
    if (problem) {
      saveMsg.textContent = problem;
      return;
    }
    save.disabled = true;
    const before = current.version;
    const r = await api.save(typed);
    save.disabled = false;
    if (!r.ok) {
      saveMsg.textContent = saveMessage(r.status, r.code);
      return;
    }
    fill(r.value);
    saveMsg.textContent = (
      r.value.version === before ? t("identity.unchanged") : t("identity.saved")
    ).replace("{n}", String(r.value.version));
  });

  fill(identity);
  root.append(el("section", { id: "identity" }, form));
}
