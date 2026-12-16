// Runs flyer rendering in a worker thread so the request path never waits on it.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { renderFlyerPack, type FlyerFiles } from "./render.js";
import type { GigText } from "./layout.js";

type Job = { gig: GigText; art: Uint8Array };

if (!isMainThread && parentPort) {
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
      workerData: { gig, art } satisfies Job,
      execArgv: ts ? ["--import", "tsx"] : [],
    });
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
    worker.once("exit", (code) => code !== 0 && reject(new Error(`flyer worker exited ${code}`)));
  });
}
