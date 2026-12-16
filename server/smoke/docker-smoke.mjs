// BS-054: runs INSIDE the production image (see docker-smoke.sh). Node only, no test runner.
// Mode "no-c2pa": the native C2PA library is hidden; startup-time imports must still work.
// Mode "full": a flyer renders with the bundled fonts and a marked PNG verifies.
import { pathToFileURL } from "node:url";

const mode = process.argv[2];
const app = (p) => import(pathToFileURL(`/app/dist/src/${p}`).href);
const ok = (msg) => console.warn(`ok  ${msg}`);
const fail = (msg) => {
  console.error(`FAIL ${msg}`);
  process.exit(1);
};

if (mode === "no-c2pa") {
  // What the server loads at start-up: every module, the export worker, the marking code.
  await app("modules/exports.js");
  await app("export/worker.js");
  const { loadSigner } = await app("marking.js");
  ok("modules and export worker load without the native C2PA library");
  // Fail closed first, with the real reason, even though the library is missing.
  await loadSigner({ NODE_ENV: "production" }).then(
    () => fail("loadSigner worked without a certificate"),
    (e) =>
      /certificate/.test(e.message)
        ? ok("no certificate: refuses with a clear message")
        : fail(e.message),
  );
  // With a certificate the library is needed: the error must be a plain failure, not a crash.
  await loadSigner({
    NODE_ENV: "production",
    C2PA_CERT_CHAIN_PEM: "x",
    C2PA_PRIVATE_KEY_PEM: "x",
  }).then(
    () => fail("signed without the library"),
    () => ok("signing without the library fails with an error (no crash)"),
  );
} else if (mode === "full") {
  const { renderFlyerPackInWorker, fixtureArt, canRender } = await app("flyer/index.js");
  const { loadSigner, markFile, checkMarks, aiFlagFor } = await app("marking.js");
  if (!canRender("Città è già à ’", 700)) fail("bundled font is missing glyphs");
  ok("bundled fonts load");
  const files = await renderFlyerPackInWorker(
    { band: "Smoke Test", title: "Docker night", date: "Sat 20 Dec", venue: "Via Roma 1" },
    fixtureArt(1024),
  );
  const png = (b) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  const pdf = (b) => b.subarray(0, 5).toString() === "%PDF-";
  if (!png(files.feed) || !png(files.story) || !pdf(files.a4) || !pdf(files.a3))
    fail("flyer files are not PNG/PDF");
  if (files.feed.length < 20_000)
    fail(`feed PNG is suspiciously small (${files.feed.length} bytes)`);
  ok(`flyer renders in a worker thread (feed ${files.feed.length} B, a4 ${files.a4.length} B)`);
  // Production mode: the certificate comes from the environment, as on Render.
  const signer = await loadSigner(process.env);
  const flag = aiFlagFor("composed", "smoke");
  const marked = await markFile(files.feed, "image/png", flag, signer);
  const c = await checkMarks(marked, "image/png", "compositeWithTrainedAlgorithmicMedia");
  if (!c.xmp || !c.c2pa || c.c2paState !== "Valid")
    fail(`marks did not verify: ${JSON.stringify(c)}`);
  ok(`marked PNG verifies (XMP + C2PA, state ${c.c2paState})`);
} else fail("usage: docker-smoke.mjs no-c2pa|full");
