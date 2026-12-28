"use client";
import { useEffect, useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { EXPLORE_METHODS, exploreRow, exploreSummary, slipperyTruth, type ExploreKey, type ExploreRow } from "@/lib/algorithms/rl";

const f3 = (x: number) => x.toFixed(3);
export const EXPLORE_SEEDS = [5, 10, 20] as const;
const NAMES: Record<ExploreKey, [string, string]> = {
  counted: ["counted, q₀ = 0", "计数模型，q₀ = 0"],
  optimistic: ["counted, q₀ = 1", "计数模型，q₀ = 1"],
  bonus05: ["bonus β = 0.05", "加成 β = 0.05"],
  bonus10: ["bonus β = 0.1", "加成 β = 0.1"],
};

/** Optimistic starting values against a count-based bonus, one seed at a time so the page stays responsive. */
export function ExploreBlock() {
  const { t } = useT();
  const truth = useMemo(() => slipperyTruth(), []);
  const [rows, setRows] = useState<ExploreRow[]>([]);
  const [want, setWant] = useState<number>(EXPLORE_SEEDS[0]);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (rows.length >= want) return;
    const id = setTimeout(() => setRows((r) => (r.length < want ? [...r, exploreRow(r.length + 1)] : r)), 0);
    return () => clearTimeout(id);
  }, [rows, want]);
  const first = rows.length >= EXPLORE_SEEDS[0] ? exploreSummary(truth, rows.slice(0, EXPLORE_SEEDS[0])) : null;
  const answer = first ? EXPLORE_METHODS.reduce((b, m, i) => (first[m.key].best > first[EXPLORE_METHODS[b].key].best ? i : b), 0) : 0;
  return (
    <div className="space-y-2 border-t border-line pt-3" data-dyna-explore>
      <h3 className="font-medium">{t("Optimism or a bonus for rarely tried moves?", "乐观初始值，还是给很少尝试的动作加成？")}</h3>
      <p className="text-sm">
        {t(
          "Another common way to make an agent explore is a count-based bonus (exploration bonus): each planning update adds β/√n to the reward, where n is how often the move has really been tried, so rarely tried moves look better and the agent goes back to them. Here it is compared with starting every move at 1, for the counted model with everything else as above. Besides the learned start value, the table gives the true value of the greedy policy each run ends with, from policy evaluation on the real world: that measures how good the learned behaviour is, whatever the values say.",
          "让智能体探索的另一种常见做法是基于次数的加成（exploration bonus）：每次规划更新都在奖励上加 β/√n，其中 n 是该动作真正被尝试的次数，于是很少尝试的动作看起来更好，智能体会回去尝试。这里把它与让每个动作从 1 开始作比较，都用计数模型，其余设置与上面相同。除了学到的起点值，表格还给出每次运行最终的贪婪策略的真实值，由在真实世界上做策略评估得到：它衡量学到的行为有多好，不管那些值怎么说。",
        )}
      </p>
      {!first ? (
        <p className="font-mono text-xs text-muted" data-dyna-explore-running>
          {t(`Running seed ${rows.length + 1} of ${EXPLORE_SEEDS[0]}…`, `正在运行第 ${rows.length + 1} 个种子，共 ${EXPLORE_SEEDS[0]} 个……`)}
        </p>
      ) : (
        <Predict
          question={{ en: "On seeds 1–5, which run ends with the best possible greedy policy most often?", zh: "在种子 1–5 上，哪种运行最常以最好的贪婪策略结束？" }}
          options={EXPLORE_METHODS.map((m) => ({ en: NAMES[m.key][0], zh: NAMES[m.key][1] }))}
          answer={answer}
          explanation={{
            en: `${NAMES[EXPLORE_METHODS[answer].key][0]}: ${first[EXPLORE_METHODS[answer].key].best} of 5, against ${EXPLORE_METHODS.filter((_, i) => i !== answer).map((m) => `${first[m.key].best} for ${NAMES[m.key][0]}`).join(", ")}. The bonus is added only to moves the model has seen, so it cannot draw the agent to a move it has never made, and it is part of every planning update, so the values it learns include it.`,
            zh: `${NAMES[EXPLORE_METHODS[answer].key][1]}：5 个中有 ${first[EXPLORE_METHODS[answer].key].best} 个，而${EXPLORE_METHODS.filter((_, i) => i !== answer).map((m) => `${NAMES[m.key][1]}为 ${first[m.key].best} 个`).join("，")}。加成只加在模型见过的动作上，所以无法把智能体引向从未做过的动作；它又是每次规划更新的一部分，所以学到的值里包含了它。`,
          }}
          onReveal={() => setRevealed(true)}
        />
      )}
      {revealed && (
        <>
          <label className="flex min-w-0 max-w-full items-center gap-2 text-sm">
            {t("Seeds", "种子数")}
            <select className={`${selectClass} max-w-full`} value={want} onChange={(e) => setWant(Number(e.target.value))}>
              {EXPLORE_SEEDS.map((n) => (
                <option key={n} value={n}>
                  {t(`1–${n}`, `1–${n}`)}
                </option>
              ))}
            </select>
          </label>
          <ExploreTable truth={truth} rows={rows.slice(0, want)} want={want} />
        </>
      )}
    </div>
  );
}

export function ExploreTable({ truth, rows, want }: { truth: number; rows: ExploreRow[]; want: number }) {
  const { t } = useT();
  const sum = exploreSummary(truth, rows);
  const above = (k: ExploreKey) => rows.filter((r) => r.cells[k].value > truth).length;
  const done = rows.length >= want;
  // runs whose learned start value is close but whose greedy policy is not the best
  const misleading = rows.reduce((n, r) => n + EXPLORE_METHODS.filter((m) => Math.abs(r.cells[m.key].value - truth) < 0.02 && Math.abs(r.cells[m.key].policyValue - truth) >= 0.001).length, 0);
  return (
    <div className="space-y-2">
      <div className="max-w-full overflow-x-auto">
        <table className="w-full max-w-2xl border border-line font-mono text-[11.5px]" data-dyna-explore-table={done ? EXPLORE_METHODS.map((m) => `${m.key}:${sum[m.key].close}|${sum[m.key].best}`).join(";") : "running"} data-seeds={rows.length}>
          <thead className="bg-surface text-muted">
            <tr>
              <th className="px-2 py-1 text-left font-normal">{t("seed", "种子")}</th>
              {EXPLORE_METHODS.map((m) => (
                <th key={m.key} className="px-2 py-1 text-right font-normal">
                  {t(NAMES[m.key][0], NAMES[m.key][1])}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.seed} className="border-t border-line">
                <td className="px-2 py-0.5">{r.seed}</td>
                {EXPLORE_METHODS.map((m) => {
                  const c = r.cells[m.key];
                  return (
                    <td key={m.key} className="whitespace-nowrap px-2 py-0.5 text-right">
                      <span className={Math.abs(c.value - truth) < 0.02 ? "text-accent" : ""}>{f3(c.value)}</span>
                      <span className="text-muted"> / </span>
                      <span className={Math.abs(c.policyValue - truth) < 0.001 ? "text-accent" : ""}>{f3(c.policyValue)}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="border-t border-line bg-surface/60">
              <td className="px-2 py-0.5 font-sans">{t("of", "共")} {rows.length}</td>
              {EXPLORE_METHODS.map((m) => (
                <td key={m.key} className="px-2 py-0.5 text-right">
                  {sum[m.key].close} / {sum[m.key].best}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-[12px] text-muted">
        {t(
          `Each cell: the learned start value / the true start value of the learned greedy policy. The best possible is ${f3(truth)}; learned values within 0.02 of it and policies within 0.001 of it are in the accent colour, and the last row counts both.`,
          `每格：学到的起点值 / 学到的贪婪策略的真实起点值。最好的可能值为 ${f3(truth)}；与之相差不到 0.02 的学到值、相差不到 0.001 的策略用强调色标出，最后一行统计这两项。`,
        )}
      </p>
      {!done && (
        <p className="font-mono text-xs text-muted">{t(`Running seed ${rows.length + 1} of ${want}…`, `正在运行第 ${rows.length + 1} 个种子，共 ${want} 个……`)}</p>
      )}
      {done && (
        <p className="text-sm" data-dyna-explore-note>
          {t(
            `On these ${rows.length} seeds the bonus's learned values are above the true ${f3(truth)} on ${above("bonus05")} (β = 0.05) and ${above("bonus10")} (β = 0.1) of them: the bonus is built into the values, so they stop being estimates of the real return. Starting at 1 inflates the values only until each move has been tried, which is why its learned values still land close.${misleading > 0 ? ` A learned value close to the truth does not mean the policy is best either: ${misleading} runs in the table have a close start value but end with a worse greedy policy, because the values of some other moves are still wrong and the greedy policy follows them.` : ""}`,
            `在这 ${rows.length} 个种子上，加成学到的值高于真实值 ${f3(truth)} 的有 ${above("bonus05")} 个（β = 0.05）和 ${above("bonus10")} 个（β = 0.1）：加成被算进了值里，所以它们不再是真实回报的估计。从 1 开始只在每个动作被尝试之前抬高值，所以它学到的值仍然接近真实值。${misleading > 0 ? `学到的值接近真实值也不等于策略最好：表中有 ${misleading} 次运行的起点值很接近，最终的贪婪策略却更差，因为另一些动作的值仍然不对，而贪婪策略跟着它们走。` : ""}`,
          )}
        </p>
      )}
    </div>
  );
}
