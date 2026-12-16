export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);
export function sd(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / (xs.length - 1));
}
/** 95% normal-approximation confidence half-width of the mean. */
export const ci95 = (xs: number[]) => (xs.length < 2 ? 0 : (1.96 * sd(xs)) / Math.sqrt(xs.length));
export function toCSV(rows: Record<string, string | number | boolean>[]): string {
  if (!rows.length) return "";
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n");
}
export const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
