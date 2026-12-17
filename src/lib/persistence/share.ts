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

/** Decode and validate a share string. Returns null for anything malformed, oversized or from an unknown module. */
export function decodeShare(s: string, validModules: string[]): SharePayload | null {
  if (!s || s.length > MAX_SHARE_CHARS || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  let data: unknown;
  try {
    data = JSON.parse(fromBase64Url(s));
  } catch {
    return null;
  }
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

/** The fragment that carries a payload, e.g. for `${origin}/notebook${shareFragment(p)}`. */
export const shareFragment = (p: SharePayload) => `#share=${encodeShare(p)}`;

/** The share string in a location hash, if any. */
export function shareFromHash(hash: string): string | null {
  const m = /^#?share=([A-Za-z0-9_-]+)$/.exec(hash);
  return m ? m[1] : null;
}
