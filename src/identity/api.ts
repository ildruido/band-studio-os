// Rules and messages for the band identity form. DOM-free so they are unit-tested; the calls
// themselves go through getPlatform().identity() (src/platform/capabilities/identity.ts).
import { t } from "../i18n";

/** The longest side of a reference image after the phone shrinks it. */
export const MAX_EDGE = 1600;
/** The same limits the server enforces (server/src/modules/identity.ts). */
export const LIMITS = { name: 80, genres: 8, genre: 40, never: 12, neverItem: 100 };

/** "punk, Garage ,," -> ["punk", "Garage"] */
export function splitList(text: string, separator: RegExp): string[] {
  return text
    .split(separator)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The size an image shrinks to: the longest side at most MAX_EDGE, never enlarged. */
export function shrinkSize(width: number, height: number, max = MAX_EDGE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

const fill = (s: string, n: number) => s.replace("{n}", String(n));

/** The first rule the typed identity breaks, as a message, or null when it can be saved. */
export function checkIdentity(i: {
  name: string;
  genres: string[];
  never: string[];
}): string | null {
  if (!i.name.trim()) return t("identity.err.name");
  if (i.name.trim().length > LIMITS.name) return fill(t("identity.err.nameLong"), LIMITS.name);
  if (i.genres.length > LIMITS.genres || i.genres.some((g) => g.length > LIMITS.genre))
    return fill(t("identity.err.genres"), LIMITS.genres).replace("{m}", String(LIMITS.genre));
  if (i.never.length > LIMITS.never || i.never.some((g) => g.length > LIMITS.neverItem))
    return fill(t("identity.err.never"), LIMITS.never).replace("{m}", String(LIMITS.neverItem));
  return null;
}

/** Why a save failed, from the server's status and error code. */
export function saveMessage(status: number, code: string): string {
  if (status === 0) return t("identity.err.offline");
  if (code === "invalid_name") return t("identity.err.name");
  if (code === "invalid_genres")
    return fill(t("identity.err.genres"), LIMITS.genres).replace("{m}", String(LIMITS.genre));
  if (code === "invalid_never")
    return fill(t("identity.err.never"), LIMITS.never).replace("{m}", String(LIMITS.neverItem));
  return t("identity.err.save");
}

/** Why an image upload failed. */
export function uploadMessage(status: number, code?: string): string {
  if (status === 0) return t("identity.err.offline");
  if (code === "rights_required") return t("identity.err.rights");
  if (status === 415) return t("identity.err.type");
  if (status === 413) return t("identity.err.tooLarge");
  if (status === 409) return t("identity.err.limit");
  return t("identity.err.upload");
}

/** Why removing an image failed (not the upload messages: "couldn't add" would be the wrong thing to say). */
export function removeMessage(status: number): string {
  if (status === 0) return t("identity.err.offline");
  if (status === 404) return t("identity.err.removeGone");
  return t("identity.err.remove");
}
