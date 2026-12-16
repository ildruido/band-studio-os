// Throwaway BS-006 image run (needs OPENAI_API_KEY; mirrors BS-001's adapter). UNTESTED against the live API.
// Usage: OPENAI_API_KEY=.. node spikes/bs-006/run.mjs   -> out/<id>.png; then score with scoring.md
import fs from "node:fs";
if (!process.env.OPENAI_API_KEY) {
  console.log("no OPENAI_API_KEY: nothing generated");
  process.exit(0);
}
const cases = JSON.parse(fs.readFileSync(new URL("./out/prompts.json", import.meta.url)));
for (const c of cases) {
  const r = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-image-1",
      prompt: c.prompt,
      size: "1024x1536",
      quality: "medium",
    }),
  });
  const j = await r.json();
  if (!r.ok) {
    console.log(c.id, "FAILED", JSON.stringify(j).slice(0, 200));
    continue;
  }
  fs.writeFileSync(
    new URL(`./out/${c.id}.png`, import.meta.url),
    Buffer.from(j.data[0].b64_json, "base64"),
  );
  console.log(c.id, "ok", JSON.stringify(j.usage ?? {}));
}
