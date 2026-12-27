"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { attackingPairs, conflictsAt } from "@/lib/algorithms/localSearch";
import { isTabu, tabuSearch, TABU_BUDGET, TABU_SEEDS, TABU_SIZES, TABU_TENURES } from "@/lib/algorithms/tabu";

/** tabuTable(): seeds of TABU_SEEDS solved within TABU_BUDGET scans on 8- and 16-queens, and mean scans when solved (1 d.p.); recomputed by a unit test. */
export const TABU_RECORDED: { method: string; solved: [number, number]; meanScans: [number, number] }[] = [
  { method: "hill", solved: [7, 2], meanScans: [3.9, 8.0] },
  { method: "restarts", solved: [50, 38], meanScans: [30.8, 118.9] },
  { method: "tabu0", solved: [15, 6], meanScans: [5.1, 10.3] },
  { method: "tabu1", solved: [27, 18], meanScans: [8.2, 13.2] },
  { method: "tabu2", solved: [36, 22], meanScans: [9.7, 14.5] },
  { method: "tabu5", solved: [47, 49], meanScans: [12.2, 24.1] },
  { method: "tabu10", solved: [50, 50], meanScans: [12.3, 25.1] },
  { method: "tabu20", solved: [50, 50], meanScans: [12.2, 22.0] },
];

const N = 8;
const rec = (m: string) => TABU_RECORDED.find((r) => r.method === m)!;

/** Tabu search against hill climbing and random restarts on n-queens. */
export function TabuLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const restarts16 = rec("restarts").solved[1];
  const tabu16 = rec("tabu10").solved[1];
  return (
    <div className="space-y-3" data-tabu-lab>
      <p className="text-sm">
        {t(
          "Hill climbing stops at the first board where no move lowers the cost. Allowing sideways and uphill moves gets it off that board, but on its own that only creates a new trap: from the next board the best move is usually straight back, and the search goes round in a cycle. Tabu search adds a short memory. After a queen leaves a row, moving it back to that row is tabu (forbidden) for the next few steps, the tabu tenure. At every step the search scans all n(n − 1) single-queen moves and takes the best one that is not tabu, even if it makes the board worse. One exception, called aspiration: a tabu move is allowed if it would reach a cost lower than any seen so far. Ties go to the lowest column, then the lowest row, so nothing here is random except the starting board.",
          "爬山法在第一个没有任何移动能降低代价的棋盘上停下。允许平移和上坡移动能离开那个棋盘，但单靠这一点只会造出新的陷阱：从下一个棋盘看，最好的移动通常就是退回去，搜索于是陷入循环。禁忌搜索（tabu search）加上一段短期记忆：一个皇后离开某一行之后，在接下来的几步里禁止（tabu，禁忌）把它移回那一行，这几步称为禁忌期（tabu tenure）。每一步搜索扫描全部 n(n − 1) 个单皇后移动，取不被禁止的最好的那个，即使它让棋盘变差。有一个例外，称为特赦（aspiration）：如果一个被禁止的移动会达到比以往任何时候都低的代价，就允许它。同分时取最小的列，再取最小的行，所以除了起始棋盘之外这里没有任何随机性。",
        )}
      </p>
      <TabuExplorer />
      <Predict
        question={{
          en: `16-queens, ${TABU_SEEDS} random boards, at most ${TABU_BUDGET} scans of the neighbourhood each. Random-restart hill climbing starts a fresh random board whenever it gets stuck. How does it compare with tabu search with tenure 10?`,
          zh: `16 皇后，${TABU_SEEDS} 个随机棋盘，每个最多扫描邻域 ${TABU_BUDGET} 次。随机重启爬山法每次卡住就换一个新的随机棋盘。它与禁忌期为 10 的禁忌搜索相比如何？`,
        }}
        options={[
          { en: "Random restarts solve more boards", zh: "随机重启解出的棋盘更多" },
          { en: "About the same", zh: "差不多" },
          { en: "Tabu search solves more boards", zh: "禁忌搜索解出的棋盘更多" },
        ]}
        answer={tabu16 > restarts16 + 3 ? 2 : restarts16 > tabu16 + 3 ? 0 : 1}
        explanation={{
          en: `Tabu search solves ${tabu16} of ${TABU_SEEDS}, random restarts ${restarts16}. Each restart throws away a board with only a few attacking pairs left and pays for a new climb from a random one, about ${Math.round(rec("restarts").meanScans[1])} scans per solved board on average against ${Math.round(rec("tabu10").meanScans[1])} for tabu search. Tabu search keeps the nearly solved board and walks off the local minimum, using the tabu list to stop itself walking straight back.`,
          zh: `禁忌搜索解出 ${TABU_SEEDS} 个中的 ${tabu16} 个，随机重启解出 ${restarts16} 个。每次重启都丢掉一个只剩少数攻击对的棋盘，再从随机棋盘重新爬一次，平均每个解出的棋盘约要 ${Math.round(rec("restarts").meanScans[1])} 次扫描，禁忌搜索只要 ${Math.round(rec("tabu10").meanScans[1])} 次。禁忌搜索保留几乎解出的棋盘，从局部极小走开，并用禁忌表阻止自己直接走回去。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <TabuTable />}
    </div>
  );
}

/** One tabu-search run on 8-queens, stepped scan by scan, with the tabu list drawn on the board. */
export function TabuExplorer({ initialSeed = 1, initialTenure = 0, initialStep = 0 }: { initialSeed?: number; initialTenure?: number; initialStep?: number }) {
  const { t } = useT();
  const [seed, setSeed] = useState(initialSeed);
  const [tenure, setTenure] = useState(initialTenure);
  const [at, setAt] = useState(initialStep);
  const run = useMemo(() => tabuSearch(N, seed, tenure, 60), [seed, tenure]);
  const last = run.steps.length;
  const k = Math.min(at, last);
  const rows = run.boards[k];
  const cost = attackingPairs(rows);
  const move = k > 0 ? run.steps[k - 1] : null;
  // the tabu list that the next scan (step k + 1) will respect: entries made at steps ≤ k that are still in force
  const nextStep = k + 1;
  const tabuNext = run.steps.slice(0, k).flatMap((s) => (tenure > 0 && nextStep <= s.step + tenure ? [{ col: s.col, row: s.from, until: s.step + tenure }] : []));
  const best = k > 0 ? run.steps[k - 1].best : cost;
  const repeated = run.repeatAt !== null && k >= run.repeatAt;
  const solved = cost === 0;
  const status = solved ? "solved" : k === last && run.solvedAt === null && last < 60 ? "stuck" : "running";
  return (
    <div className="space-y-2 border border-line p-3" data-tabu={`${seed}|${tenure}|${k}/${last}|${cost}|${best}|${run.solvedAt ?? "-"}|${run.repeatAt ?? "-"}|${tabuNext.map((e) => `${e.col + 1}:${e.row + 1}`).join(",")}`}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <div className="w-36">
          <Slider label={t("seed", "种子")} value={seed} min={1} max={TABU_SEEDS} onChange={(v) => { setSeed(v); setAt(0); }} />
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("tabu tenure", "禁忌期")}</span>
          <select className={selectClass} value={tenure} onChange={(e) => { setTenure(Number(e.target.value)); setAt(0); }}>
            {TABU_TENURES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <div className="w-48">
          <Slider label={t("step", "步")} value={k} min={0} max={last} onChange={setAt} />
        </div>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div className="inline-grid shrink-0 gap-px bg-line p-px" style={{ gridTemplateColumns: `repeat(${N}, 1.75rem)` }} role="img" aria-label={t(`8-queens board after step ${k}: queens in rows ${rows.map((r) => r + 1).join(", ")} of columns 1 to 8; ${tabuNext.length} squares are tabu`, `第 ${k} 步后的 8 皇后棋盘：第 1 到 8 列的皇后分别在第 ${rows.map((r) => r + 1).join("、")} 行；${tabuNext.length} 个格子被禁忌`)}>
          {Array.from({ length: N }, (_, r) =>
            Array.from({ length: N }, (_, c) => {
              const q = rows[c] === r;
              const attacked = q && conflictsAt(rows, c, r) > 0;
              const tabu = isTabu(tabuNext, nextStep, c, r);
              const moved = move && move.col === c && move.to === r;
              const left = move && move.col === c && move.from === r;
              return (
                <div key={`${r}-${c}`} className={`flex h-7 w-7 items-center justify-center font-mono text-sm ${(r + c) % 2 ? "bg-surface-2" : "bg-surface"} ${moved ? "outline outline-2 -outline-offset-2 outline-[var(--accent)]" : left ? "outline outline-1 -outline-offset-2 outline-dashed outline-[var(--muted)]" : ""}`}>
                  {q ? <span className={`text-lg leading-none ${attacked ? "text-[var(--error)]" : "text-accent"}`}>♛</span> : tabu ? <span className="text-warn">✕</span> : null}
                </div>
              );
            }),
          )}
        </div>
        <div className="min-w-48 flex-1 space-y-1 font-mono text-xs">
          <p>
            {t("attacking pairs", "攻击对数")}: {cost} · {t("best so far", "迄今最好")}: {best}
          </p>
          <p className="text-muted">{t("tabu for the next step (column: row)", "下一步的禁忌（列：行）")}</p>
          <p>{tabuNext.length ? tabuNext.map((e) => t(`${e.col + 1}: ${e.row + 1} until step ${e.until}`, `${e.col + 1}：${e.row + 1}，到第 ${e.until} 步`)).join(" · ") : t("none", "无")}</p>
          <p className="text-muted">{t("last moves (column: from → to, change)", "最近的移动（列：原行 → 新行，变化）")}</p>
          <ol className="list-inside list-decimal" start={Math.max(1, k - 5)}>
            {run.steps.slice(Math.max(0, k - 6), k).map((s) => (
              <li key={s.step} className={s.delta > 0 ? "text-warn" : ""}>
                {s.col + 1}: {s.from + 1} → {s.to + 1}, {s.delta > 0 ? `+${s.delta}` : s.delta < 0 ? `−${-s.delta}` : "0"}
                {s.aspiration ? t(" (aspiration)", "（特赦）") : ""}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <p className="text-sm">
        {k === 0
          ? t(
              `Seed ${seed} starts with ${cost} attacking pairs. Move the step slider to follow the search; with tenure ${tenure} ${run.solvedAt !== null ? `it solves the board in ${run.solvedAt} steps` : run.repeatAt !== null ? `it first returns to an earlier board at step ${run.repeatAt} and does not solve the board in ${last} steps` : `it does not solve the board in ${last} steps`}.`,
              `种子 ${seed} 开始时有 ${cost} 个攻击对。拖动步数滑块跟踪搜索；禁忌期为 ${tenure} 时，${run.solvedAt !== null ? `它在 ${run.solvedAt} 步内解出棋盘` : run.repeatAt !== null ? `它在第 ${run.repeatAt} 步第一次回到先前的棋盘，${last} 步内没有解出` : `${last} 步内没有解出`}。`,
            )
          : t(
              `Step ${k}: the queen in column ${move!.col + 1} moves from row ${move!.from + 1} to row ${move!.to + 1}, ${move!.delta < 0 ? `removing ${-move!.delta} attacking ${move!.delta === -1 ? "pair" : "pairs"}` : move!.delta === 0 ? "a sideways move that keeps the cost" : `an uphill move that adds ${move!.delta}, because no allowed move is better`}${move!.blocked ? `; ${move!.blocked} improving ${move!.blocked === 1 ? "move was" : "moves were"} tabu` : ""}${move!.aspiration ? "; the move was tabu but beats the best cost so far, so aspiration allows it" : ""}. ${solved ? "No queen is attacked: solved." : repeated ? `The board at step ${run.repeatAt} repeats an earlier one: without enough memory the search is going round in a cycle.` : ""} ${status === "stuck" ? "Every move is tabu, so the search stops." : ""}`,
              `第 ${k} 步：第 ${move!.col + 1} 列的皇后从第 ${move!.from + 1} 行移到第 ${move!.to + 1} 行，${move!.delta < 0 ? `减少 ${-move!.delta} 个攻击对` : move!.delta === 0 ? "这是保持代价不变的平移" : `这是增加 ${move!.delta} 的上坡移动，因为没有更好的允许移动`}${move!.blocked ? `；有 ${move!.blocked} 个改进移动被禁忌` : ""}${move!.aspiration ? "；这个移动本被禁忌，但优于迄今最好的代价，所以特赦允许它" : ""}。${solved ? "没有皇后受到攻击：已解出。" : repeated ? `第 ${run.repeatAt} 步的棋盘重复了先前的棋盘：记忆不够时搜索在兜圈子。` : ""}${status === "stuck" ? "每个移动都被禁忌，搜索停止。" : ""}`,
            )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "♛ in red is attacked, in green safe; ✕ marks a square the queen of that column may not return to on the next step; the solid outline is where the last move went and the dashed one where it came from. Runs here stop after 60 steps.",
          "红色 ♛ 受到攻击，绿色 ♛ 安全；✕ 表示该列的皇后在下一步不得移回的格子；实线框是上一步移到的位置，虚线框是它离开的位置。这里的运行最多 60 步。",
        )}
      </p>
    </div>
  );
}

const methodName = (m: string, t: (en: string, zh: string) => string) =>
  m === "hill" ? t("hill climbing (stops when stuck)", "爬山法（卡住即停）") : m === "restarts" ? t("random-restart hill climbing", "随机重启爬山法") : t(`tabu search, tenure ${m.slice(4)}`, `禁忌搜索，禁忌期 ${m.slice(4)}`);

/** The recorded comparison over TABU_SEEDS boards for each size. */
export function TabuTable() {
  const { t } = useT();
  return (
    <div className="space-y-2" data-tabu-table={TABU_RECORDED.map((r) => `${r.method}:${r.solved.join("/")}`).join(" ")}>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `boards solved of ${TABU_SEEDS} random starting boards (the same boards for every method) within ${TABU_BUDGET} scans of all n(n − 1) moves, and the mean scans over the boards solved`,
          `在 ${TABU_SEEDS} 个随机起始棋盘（每种方法用同样的棋盘）上，${TABU_BUDGET} 次扫描（每次扫描全部 n(n − 1) 个移动）内解出的棋盘数，以及解出的棋盘的平均扫描次数`,
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="min-w-max font-mono text-xs">
          <thead>
            <tr className="text-left text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("method", "方法")}</th>
              {TABU_SIZES.map((n) => (
                <th key={`s${n}`} className="pr-3 font-normal">
                  {t(`${n}-queens solved`, `${n} 皇后解出`)}
                </th>
              ))}
              {TABU_SIZES.map((n) => (
                <th key={`m${n}`} className="pr-3 font-normal">
                  {t(`${n}-queens mean scans`, `${n} 皇后平均扫描`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {TABU_RECORDED.map((r) => (
              <tr key={r.method} className="border-t border-line">
                <td className="pr-3">{methodName(r.method, t)}</td>
                {r.solved.map((v, i) => (
                  <td key={`s${i}`} className="pr-3">
                    {v}
                  </td>
                ))}
                {r.meanScans.map((v, i) => (
                  <td key={`m${i}`} className="pr-3">
                    {v.toFixed(1)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm">
        {t(
          "Memory, not the willingness to go uphill, does the work. Tenure 0 accepts sideways and uphill moves yet solves only 15 of the 8-queens boards, barely more than plain hill climbing's 7, because it keeps undoing its own last move. A tenure of 1 or 2 breaks the shortest cycles but not longer ones; from about 5 the search solves almost every board, and 10 or 20 solve all of them on both sizes, in fewer scans than random restarts need. Too long a tenure would eventually forbid most moves and could hide the way to a solution; on boards this small, 20 tabu squares out of 56 or 240 moves is still harmless. The comparison counts scans, which cost the same for every method here; it says nothing about larger boards, where min-conflicts, which looks at one queen per step, is far cheaper per step.",
          "起作用的是记忆，而不是愿意上坡。禁忌期 0 接受平移和上坡移动，但 8 皇后只解出 15 个，比普通爬山法的 7 个多不了多少，因为它不断撤销自己的上一步。禁忌期 1 或 2 打破最短的循环，但打不破更长的；从 5 左右起几乎每个棋盘都能解出，10 或 20 在两种规模上全部解出，所需扫描次数少于随机重启。禁忌期太长最终会禁止大部分移动，可能挡住通向解的路；在这么小的棋盘上，56 或 240 个移动中禁掉 20 个还无妨。这个比较按扫描次数计，这里每种方法一次扫描的代价相同；它不说明更大棋盘的情况，在那里每步只看一个皇后的最少冲突（min-conflicts）每步便宜得多。",
        )}
      </p>
    </div>
  );
}
