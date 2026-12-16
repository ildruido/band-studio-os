// Throwaway BS-006: identity + gig -> image prompt. Pure functions, no network.
// Two styles: "naive" (what BS-001 does: grit as a bare number) and "translated"
// (grit, references and never-list turned into concrete visual words).
const GRIT = {
  1: "soft and clean: gentle light, smooth tones, tidy composition, no visible damage or grain",
  2: "mostly polished with a little warmth: light film grain, slightly imperfect edges",
  3: "balanced: visible grain, some hand-made texture, a few rough edges",
  4: "rough and worn: heavy grain, photocopy and xerox texture, uneven ink, scuffed edges",
  5: "brutal and raw: harsh flash, torn and taped paper, smeared ink, high contrast, deliberately ugly-beautiful",
};
const join = (a) => a.join(", ");
export function compile(identity, gig, style = "translated") {
  const { genre, grit, vibe, never = [], references, colours } = identity;
  const parts = [`Background art for a gig poster for a ${genre} band.`];
  if (style === "naive") parts.push(`Mood: ${vibe}. Grit level ${grit} out of 5.`);
  else {
    parts.push(`Look and mood: ${vibe}.`);
    parts.push(`Texture and finish: ${GRIT[grit]}.`);
  }
  if (colours?.length) parts.push(`Palette: ${join(colours)}.`);
  if (references) parts.push(`In the spirit of (described, no names): ${references}.`);
  if (gig?.scene) parts.push(`Scene for this gig: ${gig.scene}.`);
  if (never.length) parts.push(`Avoid: ${join(never)}.`);
  parts.push("No text, no letters, no logos. Portrait 4:5.");
  return parts.join(" ");
}
