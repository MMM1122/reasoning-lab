import { WINDOW_START, WINDOW_SIZE, WINDOW_COUNT, FIXED_RULE_TEST, GROWTH_TEST, GROWTH_TRAINS, FITTED_LOOK_TEST, BOTTOM_LOOK_TEST, LOWTAIL_PLANNED, LOWTAIL_TEST, SIZE10_PLANNED, SIZE7_TEST, SIZE10_TEST, DEFER_LOOK_TEST, SIZE_TEST, SIZE_LOOK_TEST, THREEWAY325_TEST, AWARE_TEST, THREEWAY2_TEST, THREEWAY_TEST, IMPROVED4_TEST, IMPROVED3_TEST, IMPROVED_CURVE_TEST, ESTIMATE_TEST, IMPROVED2_TEST, IMPROVED_TEST, CURVE_TEST, TRY3_TEST, TRY2_TEST, FIFTH_TEST, SEQUENTIAL_START, REPLICATION_TEST, POWERED_TEST } from "@/lib/algorithms/portfolio";

/** What a range of seeds was used for: fitting (training), an exploratory look or estimate, or a planned test. */
export type LedgerKind = "train" | "look" | "test";
export interface LedgerEntry {
  id: string;
  seeds: [number, number];
  /** the tower sizes the range was used on (a seed gives a different tower on each size) */
  blocks: number[];
  kind: LedgerKind;
  label: { en: string; zh: string };
}

const ALL = [7, 8, 9, 10];
const L = (en: string, zh: string) => ({ en, zh });
/** The last seed the sequential replication looked at before it stopped (8 rescues in a row). */
export const SEQUENTIAL_STOP = 1532;

/**
 * Every range of tower seeds the selection study used, in the order the ranges were first used. The test across domains (gripper and road)
 * ran on other domains, so it is not in this ledger.
 */
export const SEED_LEDGER: LedgerEntry[] = [
  { id: "train", seeds: [1, 180], blocks: ALL, kind: "train", label: L("rule and prior fitted (each size)", "拟合规则和先验（每个尺寸）") },
  { id: "prereg", seeds: [181, 360], blocks: [8], kind: "test", label: L("first pre-registered test", "第一次预注册检验") },
  { id: "powered", seeds: POWERED_TEST, blocks: [8], kind: "test", label: L("powered test", "有功效计算的检验") },
  { id: "replication", seeds: REPLICATION_TEST, blocks: [8], kind: "test", label: L("replication", "重复检验") },
  { id: "sequential", seeds: [SEQUENTIAL_START, SEQUENTIAL_STOP], blocks: [8], kind: "test", label: L("sequential replication", "序贯重复检验") },
  { id: "fifth", seeds: FIFTH_TEST, blocks: [8], kind: "test", label: L("fifth try", "第五次尝试") },
  { id: "try2", seeds: TRY2_TEST, blocks: [8], kind: "test", label: L("try 2 at 300", "300 下的尝试 2") },
  { id: "try3", seeds: TRY3_TEST, blocks: [8], kind: "test", label: L("try 3, threshold 6.5", "尝试 3，阈值 6.5") },
  { id: "curve", seeds: CURVE_TEST, blocks: [8], kind: "look", label: L("estimation curve", "估计曲线") },
  { id: "improved", seeds: IMPROVED_TEST, blocks: [8], kind: "test", label: L("improved rule vs prior", "改进规则对先验") },
  { id: "improved2", seeds: IMPROVED2_TEST, blocks: [8], kind: "test", label: L("improved rule at 300", "300 下的改进规则") },
  { id: "estimate", seeds: ESTIMATE_TEST, blocks: [8], kind: "look", label: L("2,000-seed estimate", "2,000 种子估计") },
  { id: "improvedcurve", seeds: IMPROVED_CURVE_TEST, blocks: [8], kind: "look", label: L("improved rule's curve", "改进规则的曲线") },
  { id: "improved3", seeds: IMPROVED3_TEST, blocks: [8], kind: "test", label: L("new try at 300", "300 下的新尝试") },
  { id: "improved4", seeds: IMPROVED4_TEST, blocks: [8], kind: "test", label: L("try 2 at 350", "350 下的尝试 2") },
  { id: "threeway", seeds: THREEWAY_TEST, blocks: [8], kind: "test", label: L("three-way rule", "三向规则") },
  { id: "threeway2", seeds: THREEWAY2_TEST, blocks: [8], kind: "test", label: L("three-way rule at 375", "375 下的三向规则") },
  { id: "aware", seeds: AWARE_TEST, blocks: [8], kind: "look", label: L("budget-aware estimate", "考虑预算的估计") },
  { id: "threeway325", seeds: THREEWAY325_TEST, blocks: [8], kind: "test", label: L("three-way rule at 325", "325 下的三向规则") },
  { id: "sizelook", seeds: SIZE_LOOK_TEST, blocks: [9], kind: "look", label: L("9-block look", "9 块观察") },
  { id: "size450", seeds: SIZE_TEST, blocks: [9], kind: "test", label: L("9-block test", "9 块检验") },
  { id: "deferlook", seeds: DEFER_LOOK_TEST, blocks: [9], kind: "look", label: L("wider-deferral pilot", "更宽让步的预实验") },
  { id: "size10look", seeds: SIZE10_TEST, blocks: [10], kind: "look", label: L("10-block look", "10 块观察") },
  { id: "size7look", seeds: SIZE7_TEST, blocks: [7], kind: "look", label: L("7-block look", "7 块观察") },
  { id: "size10", seeds: SIZE10_PLANNED, blocks: [10], kind: "test", label: L("10-block test", "10 块检验") },
  { id: "lowtaillook", seeds: LOWTAIL_TEST, blocks: [7], kind: "look", label: L("7-block low-end pilot", "7 块低端预实验") },
  { id: "lowtail7", seeds: LOWTAIL_PLANNED, blocks: [7], kind: "test", label: L("7-block low-end test", "7 块低端检验") },
  { id: "bottom", seeds: BOTTOM_LOOK_TEST, blocks: ALL, kind: "look", label: L("bottom-fifth look", "最低五分之一观察") },
  { id: "fitted", seeds: FITTED_LOOK_TEST, blocks: ALL, kind: "look", label: L("fitted-set look", "拟合集合观察") },
  { id: "growthtrain", seeds: [181, Math.max(...GROWTH_TRAINS)], blocks: [10], kind: "train", label: L("larger training sets", "更大的训练集") },
  { id: "growth", seeds: GROWTH_TEST, blocks: [10], kind: "look", label: L("fitted set by training size", "按训练规模拟合的集合") },
  { id: "fixedrule", seeds: FIXED_RULE_TEST, blocks: [10], kind: "look", label: L("fitted set, rule held fixed", "固定规则下拟合的集合") },
  { id: "windows", seeds: [WINDOW_START, WINDOW_START + WINDOW_SIZE * WINDOW_COUNT - 1], blocks: [10], kind: "look", label: L("six windows of 500", "六个 500 座的窗口") },
];

export interface LedgerClash {
  id: string;
  earlier: string;
  blocks: number[];
}
/** Every planned test whose seeds overlap a range used earlier on a shared tower size (empty when every test was on fresh seeds). */
export function ledgerClashes(ledger: LedgerEntry[] = SEED_LEDGER): LedgerClash[] {
  const out: LedgerClash[] = [];
  ledger.forEach((x, i) => {
    if (x.kind !== "test") return;
    for (const y of ledger.slice(0, i)) {
      const shared = x.blocks.filter((b) => y.blocks.includes(b));
      if (shared.length && x.seeds[0] <= y.seeds[1] && y.seeds[0] <= x.seeds[1]) out.push({ id: x.id, earlier: y.id, blocks: shared });
    }
  });
  return out;
}

/** Seeds used on each size, by kind (a seed counted once per size even where ranges overlap). */
export function ledgerTotals(ledger: LedgerEntry[] = SEED_LEDGER): { blocks: number; train: number; look: number; test: number; last: number }[] {
  return ALL.map((blocks) => {
    const on = ledger.filter((x) => x.blocks.includes(blocks));
    const count = (k: LedgerKind) => {
      const seen = new Set<number>();
      for (const x of on.filter((y) => y.kind === k)) for (let s = x.seeds[0]; s <= x.seeds[1]; s++) seen.add(s);
      return seen.size;
    };
    return { blocks, train: count("train"), look: count("look"), test: count("test"), last: Math.max(...on.map((x) => x.seeds[1])) };
  });
}
