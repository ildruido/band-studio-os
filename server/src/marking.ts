// BS-020: "made with AI" marking for exported files (D-046, D-062).
//
// Hard rule from spike BS-007: marking is the LAST step of export. Write XMP/IPTC first, sign C2PA
// last, save, and never re-encode, resize or convert the bytes afterwards.
import { execFileSync } from "node:child_process";
import { crc32 } from "node:zlib";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LocalSigner } from "@contentauth/c2pa-node";

// The native C2PA library loads on first use, so the server starts (and everything else works)
// even where it cannot load; only marking and checking need it (BS-054).
type C2pa = typeof import("@contentauth/c2pa-node");
let c2paLib: Promise<C2pa> | undefined;
const c2pa = () => (c2paLib ??= import("@contentauth/c2pa-node"));

export type MarkMime = "image/png" | "image/jpeg" | "application/pdf";

/** IPTC digital source types. `none` = a band photo with no AI step: carries no mark. */
export type AiSourceType =
  "trainedAlgorithmicMedia" | "compositeWithTrainedAlgorithmicMedia" | "none";

const IPTC = "http://cv.iptc.org/newscodes/digitalsourcetype/";
export const CREATOR_TOOL = "Band Studio OS";

/** The per-asset flag. Set by the worker when the asset is made; never editable by the user. */
export interface AssetAiFlag {
  aiGenerated: boolean;
  aiSourceType: AiSourceType;
  /** Image/text model provider id, e.g. "provider-x". */
  provider: string;
  /** ISO date (YYYY-MM-DD) the asset was made. */
  madeOn: string;
}

/** Flag for a freshly made asset. Anything touched by an image model is AI; a plain photo is not. */
export function aiFlagFor(
  kind: "art" | "composed" | "band_photo",
  provider: string,
  madeOn: Date = new Date(),
): AssetAiFlag {
  const aiSourceType: AiSourceType =
    kind === "art"
      ? "trainedAlgorithmicMedia"
      : kind === "composed"
        ? "compositeWithTrainedAlgorithmicMedia"
        : "none";
  return {
    aiGenerated: aiSourceType !== "none",
    aiSourceType,
    provider: kind === "band_photo" ? "" : provider,
    madeOn: madeOn.toISOString().slice(0, 10),
  };
}

const BOM = String.fromCharCode(0xfeff);

/** One place decides "made with AI". A flag that disagrees with itself is a bug: refuse it, so AI
 *  art can never leave unmarked or a photo be described as AI. */
export function isMarked(flag: AssetAiFlag): boolean {
  const marked = flag.aiSourceType !== "none";
  if (marked !== flag.aiGenerated) throw new Error("inconsistent AI flag");
  return marked;
}

function xmpPacket(sourceType: AiSourceType): string {
  return (
    `<?xpacket begin="${BOM}" id="W5M0MpCehiHzreSzNTczkc9d"?>` +
    `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
    `<rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" ` +
    `xmlns:xmp="http://ns.adobe.com/xap/1.0/">` +
    `<Iptc4xmpExt:DigitalSourceType>${IPTC}${sourceType}</Iptc4xmpExt:DigitalSourceType>` +
    `<xmp:CreatorTool>${CREATOR_TOOL}</xmp:CreatorTool>` +
    `</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`
  );
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Adds the XMP/IPTC mark by inserting one chunk or segment. Pixels are not touched. */
export function embedXmp(
  file: Buffer,
  mime: "image/png" | "image/jpeg",
  sourceType: AiSourceType,
): Buffer {
  const xmp = Buffer.from(xmpPacket(sourceType), "utf8");
  if (mime === "image/png") {
    if (!file.subarray(0, 8).equals(PNG_SIG)) throw new Error("not a PNG");
    const data = Buffer.concat([Buffer.from("XML:com.adobe.xmp\0\0\0\0\0", "latin1"), xmp]); // keyword, NUL, flags, lang, translated
    const type = Buffer.from("iTXt", "latin1");
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([type, data])));
    const at = 8 + 4 + 4 + file.readUInt32BE(8) + 4; // after IHDR
    return Buffer.concat([file.subarray(0, at), head, type, data, crc, file.subarray(at)]);
  }
  if (file[0] !== 0xff || file[1] !== 0xd8) throw new Error("not a JPEG");
  const body = Buffer.concat([Buffer.from("http://ns.adobe.com/xap/1.0/\0", "latin1"), xmp]);
  if (body.length + 2 > 0xffff) throw new Error("XMP too large");
  const seg = Buffer.alloc(4);
  seg[0] = 0xff;
  seg[1] = 0xe1;
  seg.writeUInt16BE(body.length + 2, 2);
  // JFIF requires its APP0 segment first, so the XMP segment goes right after it when present.
  let at = 2;
  if (file[2] === 0xff && file[3] === 0xe0) at = 4 + file.readUInt16BE(4);
  return Buffer.concat([file.subarray(0, at), seg, body, file.subarray(at)]);
}

export type Signer = ReturnType<typeof LocalSigner.newSigner>;

/** Production: a certificate chain and key from the environment. Until BS-042 delivers a real one,
 *  non-production runs sign with a throwaway test certificate (checkers show "untrusted"). */
export async function loadSigner(env: NodeJS.ProcessEnv = process.env): Promise<Signer> {
  const chain = env.C2PA_CERT_CHAIN_PEM;
  const key = env.C2PA_PRIVATE_KEY_PEM;
  // Fail closed: an unmarked export must never happen in production by accident.
  if (!(chain && key) && env.NODE_ENV === "production")
    throw new Error("C2PA signing certificate is not configured");
  const { LocalSigner } = await c2pa();
  const pem = chain && key ? { chain, key } : makeTestCertificate();
  return LocalSigner.newSigner(Buffer.from(pem.chain), Buffer.from(pem.key), "es256");
}

/** A throwaway chain for tests and local runs. Never used in production, never committed. */
export function makeTestCertificate(days = 30): { chain: string; key: string } {
  const dir = mkdtempSync(join(tmpdir(), "bso-c2pa-"));
  const run = (...a: string[]) => execFileSync("openssl", a, { cwd: dir, stdio: "pipe" });
  try {
    run("ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", "ca.key");
    run(
      "req",
      "-x509",
      "-new",
      "-key",
      "ca.key",
      "-sha256",
      "-days",
      String(days),
      "-subj",
      "/CN=Band Studio OS Test Root/O=Test",
      "-out",
      "ca.pem",
      "-addext",
      "basicConstraints=critical,CA:TRUE",
      "-addext",
      "keyUsage=critical,keyCertSign,cRLSign",
      "-addext",
      "subjectKeyIdentifier=hash",
    );
    run("ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", "k.tmp");
    run("pkcs8", "-topk8", "-nocrypt", "-in", "k.tmp", "-out", "leaf.key");
    run(
      "req",
      "-new",
      "-key",
      "leaf.key",
      "-subj",
      "/CN=Band Studio OS Test Signer/O=Test",
      "-out",
      "leaf.csr",
    );
    writeFileSync(
      join(dir, "ext"),
      "basicConstraints=CA:FALSE\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=emailProtection\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid\n",
    );
    run(
      "x509",
      "-req",
      "-in",
      "leaf.csr",
      "-CA",
      "ca.pem",
      "-CAkey",
      "ca.key",
      "-CAcreateserial",
      "-days",
      String(days),
      "-sha256",
      "-extfile",
      "ext",
      "-out",
      "leaf.pem",
    );
    return {
      chain:
        readFileSync(join(dir, "leaf.pem"), "utf8") + readFileSync(join(dir, "ca.pem"), "utf8"),
      key: readFileSync(join(dir, "leaf.key"), "utf8"),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Marks one exported file. Must be the final step: the returned bytes are what goes in the bundle.
 * `none` (a band photo with no AI) is returned untouched.
 */
export async function markFile(
  file: Buffer,
  mime: MarkMime,
  flag: AssetAiFlag,
  signer: Signer,
): Promise<Buffer> {
  if (!isMarked(flag)) return file;
  // XMP/IPTC first (images only: PDF XMP was not proven in BS-007, so a PDF carries C2PA only).
  const withXmp = mime === "application/pdf" ? file : embedXmp(file, mime, flag.aiSourceType);
  const { Builder } = await c2pa();
  const builder = await Builder.withJsonAsync({
    claim_generator_info: [{ name: CREATOR_TOOL, version: "0" }],
    assertions: [
      {
        label: "c2pa.actions.v2",
        data: {
          actions: [{ action: "c2pa.created", digitalSourceType: IPTC + flag.aiSourceType }],
        },
      },
    ],
  } as never);
  const dest = { buffer: null as Buffer | null };
  builder.sign(signer, { buffer: withXmp, mimeType: mime }, dest as never);
  if (!dest.buffer) throw new Error("signing produced no file");
  return dest.buffer;
}

export interface MarkCheck {
  xmp: boolean;
  c2pa: boolean;
  /** C2PA validation state; "Valid" or "Trusted" is expected, an untrusted test certificate gives a note. */
  c2paState: string | null;
}

/** Reads a marked file back (used by the CI test and by export self-checks). */
export async function checkMarks(
  file: Buffer,
  mime: MarkMime,
  sourceType: AiSourceType,
): Promise<MarkCheck> {
  const text = file.toString("latin1");
  const xmp = text.includes(`${IPTC}${sourceType}`) && text.includes("DigitalSourceType");
  try {
    const { Reader } = await c2pa();
    const reader = await Reader.fromAsset({ buffer: file, mimeType: mime });
    const store = reader?.json() as
      { validation_state?: string; manifests?: Record<string, unknown> } | undefined;
    const active = JSON.stringify(store?.manifests ?? {});
    return {
      xmp,
      c2pa: active.includes(`${IPTC}${sourceType}`),
      c2paState: store?.validation_state ?? null,
    };
  } catch {
    return { xmp, c2pa: false, c2paState: null };
  }
}

// ---- Export description (the text file in the bundle) ----

export const DRIVER_NOTE = "If this shows a realistic person or event, say so when you post.";

const DATE_EN = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const DATE_IT = new Intl.DateTimeFormat("it-IT", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** One line per asset. Photos with no AI step get no line (they carry no mark). */
export function descriptionLine(
  fileName: string,
  flag: AssetAiFlag,
  lang: "en" | "it" = "en",
): string | null {
  if (!isMarked(flag)) return null;
  const date = (lang === "it" ? DATE_IT : DATE_EN).format(new Date(`${flag.madeOn}T00:00:00Z`));
  const how =
    lang === "it"
      ? flag.aiSourceType === "compositeWithTrainedAlgorithmicMedia"
        ? `arte: ${flag.provider}, composto da Band Studio OS`
        : `arte: ${flag.provider}`
      : flag.aiSourceType === "compositeWithTrainedAlgorithmicMedia"
        ? `art: ${flag.provider}, composed by Band Studio OS`
        : `art: ${flag.provider}`;
  return `${fileName}: ${lang === "it" ? "Creato con l'IA" : "Made with AI"} (${how}), ${date}`;
}

/** The full block for the bundle's description file. */
export function descriptionBlock(
  assets: { fileName: string; flag: AssetAiFlag }[],
  lang: "en" | "it" = "en",
): string {
  const lines = assets
    .map((a) => descriptionLine(a.fileName, a.flag, lang))
    .filter((l): l is string => l !== null);
  if (lines.length === 0) return "";
  const note =
    lang === "it"
      ? "Se mostra una persona o un evento realistici, dichiaralo quando pubblichi."
      : DRIVER_NOTE;
  return [...lines, "", note].join("\n");
}
