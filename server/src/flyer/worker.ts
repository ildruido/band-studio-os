// Runs flyer rendering in a worker thread so the request path never waits on it.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { renderFlyerPack, type FlyerFiles } from "./render.js";
import type { GigText } from "./layout.js";

type Job = { kind: "flyer-pack"; gig: GigText; art: Uint8Array };
const TIMEOUT_MS = 60_000;

if (!isMainThread && parentPort && (workerData as Job | null)?.kind === "flyer-pack") {
  const { gig, art } = workerData as Job;
  renderFlyerPack(gig, Buffer.from(art)).then(
    (files) => parentPort!.postMessage({ ok: true, files }),
    (err: unknown) => parentPort!.postMessage({ ok: false, error: String(err) }),
  );
}

/** Renders the whole pack off the main thread. The worker exits when it is done. */
export function renderFlyerPackInWorker(gig: GigText, art: Buffer): Promise<FlyerFiles> {
  return new Promise((resolve, reject) => {
    const ts = import.meta.url.endsWith(".ts");
    const worker = new Worker(new URL(import.meta.url), {
      workerData: { kind: "flyer-pack", gig, art } satisfies Job,
      execArgv: ts ? ["--import", "tsx"] : [],
    });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(new Error("flyer render timed out"));
    }, TIMEOUT_MS);
    worker.once("message", (m: { ok: boolean; files?: FlyerFiles; error?: string }) =>
      m.ok && m.files
        ? resolve({
            feed: Buffer.from(m.files.feed),
            story: Buffer.from(m.files.story),
            a4: Buffer.from(m.files.a4),
            a3: Buffer.from(m.files.a3),
          })
        : reject(new Error(m.error ?? "flyer render failed")),
    );
    worker.once("error", reject);
    worker.once("exit", () => clearTimeout(timer));
    worker.once("exit", (code) => code !== 0 && reject(new Error(`flyer worker exited ${code}`)));
  });
}
