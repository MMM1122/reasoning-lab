/**
 * Labs can be opened on a specific preset with `?preset=<id>` (used by remedies after a wrong answer).
 * Returns the id only if the lab knows it; unknown ids are ignored so a stale link still opens the lab.
 */
export function readPresetParam(valid: readonly string[]): string | null {
  if (typeof window === "undefined") return null;
  const id = new URLSearchParams(window.location.search).get("preset");
  return id && valid.includes(id) ? id : null;
}

/** Insert `?preset=id` into an href that may carry a #fragment. */
export function withPreset(href: string, preset: string | null | undefined): string {
  if (!preset) return href;
  const [path, frag] = href.split("#");
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}preset=${encodeURIComponent(preset)}${frag !== undefined ? `#${frag}` : ""}`;
}
