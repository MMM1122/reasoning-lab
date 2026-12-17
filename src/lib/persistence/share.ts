import type { Question } from "@/data/questions/types";
import { isLearnerQuestion } from "@/lib/assessment/learnerQuestions";

/**
 * Read-only share links without a backend. The experiment (and optionally a question linked to it) is encoded
 * as base64url JSON in the URL fragment: `/notebook#share=…`. Browsers never send the fragment to a server, so
 * the site stores nothing; but anyone who has the link can read what is in it.
 */

type Row = Record<string, string | number | boolean>;

export interface SharedEntry {
  name: string;
  module: string;
  configuration: unknown;
  results: string;
  resultRows?: Row[];
  researchQuestion: string;
  hypothesis: string;
  observations: string;
  interpretation: string;
  alternatives: string;
  nextExperiment: string;
}

export interface SharePayload {
  v: 1;
  entry: SharedEntry;
  /** a learner question whose experimentId pointed at this entry (it is re-linked on import) */
  question?: Question;
}

/** Links longer than this are refused when decoding: they would not be a single saved experiment. */
export const MAX_SHARE_CHARS = 400_000;

const TEXT_FIELDS = ["name", "results", "researchQuestion", "hypothesis", "observations", "interpretation", "alternatives", "nextExperiment"] as const;

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** Pick the shareable fields of a notebook entry (no ids or timestamps). */
export function toSharedEntry(e: Pick<SharedEntry, "name" | "module"> & Partial<SharedEntry>): SharedEntry {
  const out: SharedEntry = {
    name: e.name,
    module: e.module,
    configuration: e.configuration ?? null,
    results: e.results ?? "",
    researchQuestion: e.researchQuestion ?? "",
    hypothesis: e.hypothesis ?? "",
    observations: e.observations ?? "",
    interpretation: e.interpretation ?? "",
    alternatives: e.alternatives ?? "",
    nextExperiment: e.nextExperiment ?? "",
  };
  if (e.resultRows?.length) out.resultRows = e.resultRows;
  return out;
}

export function encodeShare(p: SharePayload): string {
  const q = p.question ? { ...p.question, experimentId: "shared" } : undefined;
  return toBase64Url(JSON.stringify(q ? { ...p, question: q } : p));
}

const isRow = (r: unknown): r is Row =>
  typeof r === "object" && r !== null && !Array.isArray(r) && Object.values(r).every((v) => typeof v === "string" || typeof v === "number" || typeof v === "boolean");

/** Decode and validate a plain (uncompressed) share string. Returns null for anything malformed, oversized or from an unknown module. */
export function decodeShare(s: string, validModules: string[]): SharePayload | null {
  if (!s || s.length > MAX_SHARE_CHARS || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    return validatePayload(JSON.parse(fromBase64Url(s)), validModules);
  } catch {
    return null;
  }
}

function validatePayload(data: unknown, validModules: string[]): SharePayload | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as { v?: unknown; entry?: Record<string, unknown>; question?: unknown };
  if (d.v !== 1 || typeof d.entry !== "object" || d.entry === null) return null;
  const e = d.entry;
  if (typeof e.module !== "string" || !validModules.includes(e.module)) return null;
  if (!TEXT_FIELDS.every((k) => typeof e[k] === "string")) return null;
  if (!(e.name as string).trim()) return null;
  if (e.resultRows !== undefined && !(Array.isArray(e.resultRows) && e.resultRows.every(isRow))) return null;
  const entry = toSharedEntry(e as unknown as SharedEntry);
  if (d.question === undefined) return { v: 1, entry };
  if (!isLearnerQuestion(d.question)) return null;
  return { v: 1, entry, question: d.question };
}

/** The fragment that carries a payload, uncompressed. */
export const shareFragment = (p: SharePayload) => `#share=${encodeShare(p)}`;

/** The share string in a location hash, if any (plain, or "z." + compressed). */
export function shareFromHash(hash: string): string | null {
  const m = /^#?share=((?:z\.)?[A-Za-z0-9_-]+)$/.exec(hash);
  return m ? m[1] : null;
}

/* ---------------- compression ---------------- */

/** A compressed link never inflates to more than this many bytes (guards against decompression bombs). */
export const MAX_INFLATED_BYTES = 4_000_000;

const canCompress = () => typeof CompressionStream === "function" && typeof DecompressionStream === "function";

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pump(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream("deflate-raw");
  const w = cs.writable.getWriter();
  void w.write(bytes as Uint8Array<ArrayBuffer>);
  void w.close();
  return (await pump(cs.readable, Infinity))!;
}

async function inflate(bytes: Uint8Array, limit: number): Promise<Uint8Array | null> {
  const ds = new DecompressionStream("deflate-raw");
  const w = ds.writable.getWriter();
  w.write(bytes as Uint8Array<ArrayBuffer>).catch(() => undefined);
  w.close().catch(() => undefined);
  try {
    return await pump(ds.readable, limit);
  } catch {
    return null;
  }
}

/**
 * Encode with raw DEFLATE when the browser supports it and it makes the link shorter ("z." prefix);
 * otherwise fall back to the plain encoding, which every version of the page can read.
 */
export async function encodeShareCompressed(p: SharePayload): Promise<string> {
  const plain = encodeShare(p);
  if (!canCompress()) return plain;
  const json = new TextDecoder().decode(base64UrlToBytes(plain));
  const z = `z.${bytesToBase64Url(await deflate(new TextEncoder().encode(json)))}`;
  return z.length < plain.length ? z : plain;
}

export const shareFragmentCompressed = async (p: SharePayload) => `#share=${await encodeShareCompressed(p)}`;

/** Decode either format. Compressed links are inflated with a size limit, then validated like plain ones. */
export async function decodeShareAny(s: string, validModules: string[]): Promise<SharePayload | null> {
  if (!s.startsWith("z.")) return decodeShare(s, validModules);
  const body = s.slice(2);
  if (!body || body.length > MAX_SHARE_CHARS || !/^[A-Za-z0-9_-]+$/.test(body) || !canCompress()) return null;
  try {
    const raw = await inflate(base64UrlToBytes(body), MAX_INFLATED_BYTES);
    if (!raw) return null;
    return validatePayload(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)), validModules);
  } catch {
    return null;
  }
}
