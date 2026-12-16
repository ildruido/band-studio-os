// Throwaway BS-001 bake-off runner. Node 20+. UNTESTED against live APIs (no keys in the build sandbox).
// Usage: OPENAI_API_KEY=.. FAL_KEY=.. GEMINI_API_KEY=.. node spikes/bs-001/run.mjs
// Writes images to spikes/bs-001/out/<provider>/<brief>.png and results.json (latency, billed cost where reported).
import fs from "node:fs";
import path from "node:path";
const briefs = JSON.parse(fs.readFileSync(new URL("./briefs.json", import.meta.url)));
// Art only: code places all text (architecture handoff, design choice 1), so we ask for no lettering.
const prompt = (b) =>
  `Background art for a gig poster for the ${b.genre} band. Mood: ${b.vibe}. Raw, authentic, made by humans in a scene, never corporate. Grit level ${b.grit} out of 5. Avoid: ${b.never.join(", ")}. No text, no letters, no logos. Portrait 4:5.`;
const providers = {
  async openai(b) {
    const r = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-image-1",
        prompt: prompt(b),
        size: "1024x1536",
        quality: "medium",
      }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(j));
    return { png: Buffer.from(j.data[0].b64_json, "base64"), usage: j.usage };
  },
  async fal_flux(b) {
    const r = await fetch("https://fal.run/fal-ai/flux-pro/v1.1", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Key ${process.env.FAL_KEY}` },
      body: JSON.stringify({ prompt: prompt(b), image_size: "portrait_4_3", output_format: "png" }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(j));
    const img = await fetch(j.images[0].url);
    return { png: Buffer.from(await img.arrayBuffer()) };
  },
  async gemini(b) {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-generate-001:predict?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt: prompt(b) }],
          parameters: { sampleCount: 1, aspectRatio: "3:4" },
        }),
      },
    );
    const j = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(j));
    return { png: Buffer.from(j.predictions[0].bytesBase64Encoded, "base64") };
  },
};
const keyFor = { openai: "OPENAI_API_KEY", fal_flux: "FAL_KEY", gemini: "GEMINI_API_KEY" };
const results = [];
for (const [name, fn] of Object.entries(providers)) {
  if (!process.env[keyFor[name]]) {
    console.log(`skip ${name}: no ${keyFor[name]}`);
    continue;
  }
  for (const b of briefs) {
    const t = Date.now();
    try {
      const { png, usage } = await fn(b);
      const dir = path.join("spikes/bs-001/out", name);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${b.id}.png`), png);
      results.push({ provider: name, brief: b.id, seconds: (Date.now() - t) / 1000, usage });
    } catch (e) {
      results.push({ provider: name, brief: b.id, error: String(e).slice(0, 300) });
    }
  }
}
fs.mkdirSync("spikes/bs-001/out", { recursive: true });
fs.writeFileSync("spikes/bs-001/out/results.json", JSON.stringify(results, null, 1));
console.log(results);
