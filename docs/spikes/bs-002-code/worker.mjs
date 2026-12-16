/* eslint-disable -- throwaway spike code */
import { Worker, isMainThread, parentPort, workerData } from "worker_threads";
import { makeArt, png, pdfA } from "./compose.mjs";
if (isMainThread) {
  const mode = process.argv[2];
  let max = 0,
    last = performance.now();
  const iv = setInterval(() => {
    const n = performance.now();
    max = Math.max(max, n - last - 10);
    last = n;
  }, 10);
  const t0 = performance.now();
  const job = async () => {
    const art = await makeArt(2048);
    for (let i = 0; i < 5; i++) {
      await png(1080, 1350, art);
      await png(1080, 1920, art);
      await pdfA(210, 297, art);
      await pdfA(297, 420, art);
    }
  };
  if (mode === "worker") {
    await new Promise((res, rej) => {
      const w = new Worker(new URL(import.meta.url));
      w.on("message", res);
      w.on("error", rej);
    });
  } else await job();
  clearInterval(iv);
  console.log(
    mode,
    "20 renders total",
    Math.round(performance.now() - t0) + "ms",
    "worst main-loop stall",
    Math.round(max) + "ms",
    "maxRSS",
    Math.round(process.resourceUsage().maxRSS / 1024) + "MB",
  );
} else {
  const art = await makeArt(2048);
  for (let i = 0; i < 5; i++) {
    await png(1080, 1350, art);
    await png(1080, 1920, art);
    await pdfA(210, 297, art);
    await pdfA(297, 420, art);
  }
  parentPort.postMessage("done");
}
