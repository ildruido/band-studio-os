// Builds the export archive in a worker thread, off the request path. Marking is the LAST step on
// each file (D-062): the signer is built once, every AI file is marked, and the marked bytes go
// into a store-only zip, so nothing re-encodes them afterwards.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { loadSigner, markFile, type AssetAiFlag, type MarkMime } from "../marking.js";
import { makeZip, type ZipEntry } from "./zip.js";

export interface BundleJob {
  kind: "export-bundle";
  /** Top folder inside the archive. */
  folder: string;
  files: { path: string; mime: MarkMime; data: Uint8Array; flag: AssetAiFlag }[];
  texts: { path: string; text: string }[];
}
const TIMEOUT_MS = 120_000;

/** A Buffer over the same bytes: no copy. */
const view = (d: Uint8Array) => Buffer.from(d.buffer, d.byteOffset, d.byteLength);

export async function buildBundle(
  job: BundleJob,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Buffer> {
  const signer = job.files.some((f) => f.flag.aiGenerated) ? await loadSigner(env) : null;
  const entries: ZipEntry[] = [];
  // One file at a time: the peak memory matters more than speed on a small instance.
  for (const f of job.files) {
    const marked = f.flag.aiGenerated
      ? await markFile(view(f.data), f.mime, f.flag, signer!)
      : view(f.data);
    entries.push({ name: `${job.folder}/${f.path}`, data: marked });
  }
  for (const t of job.texts)
    entries.push({ name: `${job.folder}/${t.path}`, data: Buffer.from(t.text, "utf8") });
  return makeZip(entries);
}

if (!isMainThread && parentPort && (workerData as BundleJob | null)?.kind === "export-bundle") {
  buildBundle(workerData as BundleJob).then(
    (zip) => {
      // Hand the bytes over instead of copying them, when they own their whole buffer.
      const own = zip.byteOffset === 0 && zip.buffer.byteLength === zip.length;
      const out = own ? zip : Uint8Array.from(zip);
      parentPort!.postMessage({ ok: true, zip: out }, [out.buffer as ArrayBuffer]);
    },
    (err: unknown) => parentPort!.postMessage({ ok: false, error: String(err) }),
  );
}

export function buildBundleInWorker(job: BundleJob): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const ts = import.meta.url.endsWith(".ts");
    const worker = new Worker(new URL(import.meta.url), {
      workerData: job,
      execArgv: ts ? ["--import", "tsx"] : [],
    });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(new Error("export timed out"));
    }, TIMEOUT_MS);
    worker.once("message", (m: { ok: boolean; zip?: Uint8Array; error?: string }) =>
      m.ok && m.zip ? resolve(view(m.zip)) : reject(new Error(m.error ?? "export failed")),
    );
    worker.once("error", reject);
    worker.once("exit", () => clearTimeout(timer));
    worker.once("exit", (code) => code !== 0 && reject(new Error(`export worker exited ${code}`)));
  });
}
