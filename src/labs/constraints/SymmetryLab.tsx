"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { Slider } from "@/components/simulation/StatePanel";
import { selectClass } from "@/components/simulation/Controls";
import { coloursUsed, countColourings, countQueens, distinctQueens, fallingFactorial, SYM_MAPS } from "@/lib/algorithms/symmetry";

/** symTable(): [key, size (n or colours), solutions, nodes, solutions with breaking, nodes with breaking, distinct]; recomputed by a unit test. */
export const SYM_RECORDED: [string, number, number, number, number, number, number][] = [
  ["queens4", 4, 2, 16, 1, 8, 1],
  ["queens5", 5, 10, 53, 5, 27, 2],
  ["queens6", 6, 4, 152, 2, 76, 1],
  ["queens7", 7, 40, 551, 20, 276, 6],
  ["queens8", 8, 92, 2056, 46, 1028, 12],
  ["queens9", 9, 352, 8393, 176, 4197, 46],
  ["queens10", 10, 724, 35538, 362, 17769, 92],
  ["australia", 3, 18, 51, 3, 9, 3],
  ["australia", 4, 768, 1144, 32, 49, 32],
  ["cycle6", 3, 66, 159, 11, 27, 11],
  ["cycle6", 4, 732, 1216, 31, 54, 31],
  ["wheel", 3, 0, 27, 0, 5, 0],
  ["wheel", 4, 120, 304, 5, 14, 5],
];

const COLOURS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];

function MiniBoard({ cols, label }: { cols: number[]; label: string }) {
  const n = cols.length;
  const s = 9;
  return (
    <figure className="flex flex-col items-center gap-0.5">
      <svg width={n * s} height={n * s} role="img" aria-label={label}>
        {cols.map((_, r) =>
          cols.map((__, c) => <rect key={`${r}-${c}`} x={c * s} y={r * s} width={s} height={s} fill={(r + c) % 2 ? "var(--surface)" : "var(--bg)"} stroke="var(--border)" strokeWidth={0.3} />),
        )}
        {cols.map((c, r) => (
          <circle key={r} cx={c * s + s / 2} cy={r * s + s / 2} r={s / 3} fill="var(--accent)" />
        ))}
      </svg>
      <figcaption className="font-mono text-[10px] text-muted">{label}</figcaption>
    </figure>
  );
}

/** Count solutions with and without symmetry breaking, on n-queens or a colouring problem. */
export function SymmetryExplorer({ initialProblem = "queens", initialN = 8, initialBreak = false, initialColours = 3 }: { initialProblem?: string; initialN?: number; initialBreak?: boolean; initialColours?: number }) {
  const { t } = useT();
  const [problem, setProblem] = useState(initialProblem);
  const [n, setN] = useState(initialN);
  const [k, setK] = useState(initialColours);
  const [broken, setBroken] = useState(initialBreak);
  const queens = problem === "queens";
  const map = SYM_MAPS.find((m) => m.key === problem) ?? SYM_MAPS[0];
  const q = useMemo(() => (queens ? { run: countQueens(n, broken), distinct: distinctQueens(n) } : null), [queens, n, broken]);
  const col = useMemo(() => (queens ? null : { run: countColourings(map, k, broken, 2000), plain: broken ? countColourings(map, k, false) : null }), [queens, map, k, broken]);
  const recovered = col && broken ? col.run.found.reduce((a, c) => a + fallingFactorial(k, coloursUsed(c)), 0) : null;
  const attr = q ? `queens|${n}|${broken ? "break" : "plain"}|${q.run.solutions}|${q.run.nodes}|${q.distinct.boards.length}` : `map|${map.key}|${k}|${broken ? "break" : "plain"}|${col!.run.solutions}|${col!.run.nodes}|${recovered ?? "-"}`;
  return (
    <div className="space-y-2 border border-line p-3" data-sym={attr}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("problem", "问题")}</span>
          <select className={selectClass} value={problem} onChange={(e) => setProblem(e.target.value)}>
            <option value="queens">{t("n-queens", "n 皇后")}</option>
            {SYM_MAPS.map((m) => (
              <option key={m.key} value={m.key}>
                {t(`colouring: ${m.en}`, `着色：${m.zh}`)}
              </option>
            ))}
          </select>
        </label>
        {queens ? (
          <div className="w-36">
            <Slider label={t("board size n", "棋盘大小 n")} value={n} min={4} max={10} onChange={setN} />
          </div>
        ) : (
          <div className="w-36">
            <Slider label={t("colours k", "颜色数 k")} value={k} min={2} max={5} onChange={setK} />
          </div>
        )}
        <label className="flex items-center gap-1.5 font-mono">
          <input type="checkbox" checked={broken} onChange={(e) => setBroken(e.target.checked)} />
          {queens ? t("break the mirror symmetry", "打破镜像对称") : t("break colour renaming (value precedence)", "打破颜色重命名（值优先，value precedence）")}
        </label>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {queens
          ? broken
            ? t(`extra constraint: row 1's queen in the left half${n % 2 ? `, or in the middle column with row 2's queen in the left half` : ""}`, `额外约束：第 1 行的皇后在左半边${n % 2 ? "，或在中间列且第 2 行的皇后在左半边" : ""}`)
            : t("one queen per row, columns tried left to right, every solution counted", "每行一个皇后，从左到右尝试各列，统计每个解")
          : broken
            ? t(`regions coloured in the order ${map.regions.join(", ")}; a region may use a new colour only if every lower-numbered colour is already in use`, `按 ${map.regions.join("、")} 的顺序着色；只有所有编号更小的颜色都已用过，一个区域才能用新颜色`)
            : t(`regions coloured in the order ${map.regions.join(", ")}, every colour tried, every solution counted`, `按 ${map.regions.join("、")} 的顺序着色，尝试每种颜色，统计每个解`)}
      </p>
      {q && (
        <>
          <table className="font-mono text-xs">
            <tbody>
              <tr>
                <td className="pr-4 text-muted">{t("solutions found", "找到的解")}</td>
                <td>{q.run.solutions}</td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-4 text-muted">{t("queens placed during the search", "搜索中放置的皇后")}</td>
                <td>{q.run.nodes}</td>
              </tr>
              {broken && (
                <tr className="border-t border-line">
                  <td className="pr-4 text-muted">{t("all solutions (each found one and its mirror image)", "全部解（每个找到的解及其镜像）")}</td>
                  <td>{2 * q.run.solutions}</td>
                </tr>
              )}
              <tr className="border-t border-line">
                <td className="pr-4 text-muted">{t("distinct up to rotation and reflection", "旋转与反射意义下不同的解")}</td>
                <td>{q.distinct.boards.length}</td>
              </tr>
            </tbody>
          </table>
          <div className="flex flex-wrap gap-2">
            {q.distinct.boards.slice(0, 12).map((b, i) => (
              <MiniBoard key={i} cols={b} label={t(`${q.distinct.groupSizes[i]} images`, `${q.distinct.groupSizes[i]} 个像`)} />
            ))}
          </div>
          {q.distinct.boards.length > 12 && <p className="font-mono text-[11px] text-muted">{t(`… and ${q.distinct.boards.length - 12} more`, `……还有 ${q.distinct.boards.length - 12} 个`)}</p>}
          <p className="text-sm">
            {t(
              `Each board above stands for its whole family; the number under it is how many different boards its rotations and reflections give, and ${q.distinct.groupSizes.join(" + ")} = ${q.distinct.groupSizes.reduce((a, b) => a + b, 0)}, the total number of solutions. ${broken ? `Keeping only the left half of row 1 finds exactly half the solutions, ${q.run.solutions}, with ${q.run.nodes} queens placed instead of the ${countQueens(n, false).nodes} of the plain search: no solution is its own mirror image, so every mirror pair loses exactly one member.` : "Breaking the mirror symmetry would search each mirror pair once."}`,
              `上面每个棋盘代表它的整个家族；下面的数是它的旋转和反射给出的不同棋盘数，${q.distinct.groupSizes.join(" + ")} = ${q.distinct.groupSizes.reduce((a, b) => a + b, 0)}，正是解的总数。${broken ? `只保留第 1 行的左半边，正好找到一半的解，即 ${q.run.solutions} 个，放置了 ${q.run.nodes} 个皇后，而普通搜索放置 ${countQueens(n, false).nodes} 个：没有解是自己的镜像，所以每对镜像正好去掉一个。` : "打破镜像对称后，每对镜像只会搜索一次。"}`,
            )}
          </p>
        </>
      )}
      {col && (
        <>
          <table className="font-mono text-xs">
            <tbody>
              <tr>
                <td className="pr-4 text-muted">{t("colourings found", "找到的着色")}</td>
                <td>{col.run.solutions}</td>
              </tr>
              <tr className="border-t border-line">
                <td className="pr-4 text-muted">{t("regions coloured during the search", "搜索中着色的区域")}</td>
                <td>{col.run.nodes}</td>
              </tr>
              {recovered !== null && (
                <tr className="border-t border-line">
                  <td className="pr-4 text-muted">{t("all colourings, recovered by renaming", "通过重命名恢复的全部着色")}</td>
                  <td>{recovered}</td>
                </tr>
              )}
            </tbody>
          </table>
          {broken && col.run.found.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {col.run.found.slice(0, 12).map((c, i) => (
                <div key={i} className="flex gap-0.5" aria-label={c.map((x, j) => `${map.regions[j]} ${x + 1}`).join(", ")}>
                  {c.map((x, j) => (
                    <span key={j} className="inline-block h-3 w-3 rounded-sm" style={{ background: COLOURS[x] }} title={map.regions[j]} />
                  ))}
                </div>
              ))}
            </div>
          )}
          <p className="text-sm">
            {broken
              ? col.run.solutions
                ? t(
                    `Value precedence keeps one colouring from each family of renamings: ${col.run.solutions} of them, found with ${col.run.nodes} regions coloured against ${col.plain!.nodes} without it. A colouring that uses j colours stands for k!/(k − j)! colourings, one per way of choosing which real colours play the roles of 1 to j, and adding these up gives back all ${recovered}.`,
                    `值优先从每个重命名家族中保留一个着色：共 ${col.run.solutions} 个，着色 ${col.run.nodes} 个区域，而不用它时为 ${col.plain!.nodes} 个。用了 j 种颜色的着色代表 k!/(k − j)! 个着色，每种对应一种选择哪些真实颜色扮演 1 到 j 的方式，把它们加起来就得到全部 ${recovered} 个。`,
                  )
                : t(
                    `There is no colouring with ${k} colours, and value precedence proves it with ${col.run.nodes} regions coloured instead of ${col.plain!.nodes}: the plain search fails once for every renaming of the same dead ends.`,
                    `用 ${k} 种颜色没有着色，值优先只着色 ${col.run.nodes} 个区域就证明了这一点，而普通搜索要 ${col.plain!.nodes} 个：普通搜索对同样的死路的每种重命名都失败一次。`,
                  )
              : t(
                  `Renaming the colours of any colouring gives another one, so the plain search finds every colouring as many times as there are renamings that change it, and fails on the same dead ends just as often.`,
                  `对任何着色重命名颜色都会得到另一个着色，所以普通搜索会把每个着色找到与改变它的重命名一样多的次数，并同样多次地在相同的死路上失败。`,
                )}
          </p>
        </>
      )}
    </div>
  );
}

/** All problems side by side. */
export function SymmetryTable() {
  const { t } = useT();
  const name = (key: string, size: number) => {
    if (key.startsWith("queens")) return t(`${size}-queens`, `${size} 皇后`);
    const m = SYM_MAPS.find((x) => x.key === key)!;
    return t(`${m.en}, ${size} colours`, `${m.zh}，${size} 种颜色`);
  };
  const q8 = SYM_RECORDED.find((r) => r[0] === "queens8")!;
  const au4 = SYM_RECORDED.find((r) => r[0] === "australia" && r[1] === 4)!;
  const wheel3 = SYM_RECORDED.find((r) => r[0] === "wheel" && r[1] === 3)!;
  return (
    <div className="space-y-2" data-sym-table={SYM_RECORDED.map((r) => `${r[0]}${r[1]}:${r[2]}/${r[3]}/${r[4]}/${r[5]}/${r[6]}`).join(" ")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-36 pr-3 font-normal">{t("problem", "问题")}</th>
              <th className="pr-3 font-normal">{t("solutions", "解")}</th>
              <th className="pr-3 font-normal">{t("nodes", "节点")}</th>
              <th className="pr-3 font-normal">{t("solutions, broken", "解（打破对称）")}</th>
              <th className="pr-3 font-normal">{t("nodes, broken", "节点（打破对称）")}</th>
              <th className="font-normal">{t("distinct", "不同的解")}</th>
            </tr>
          </thead>
          <tbody>
            {SYM_RECORDED.map((r) => (
              <tr key={`${r[0]}${r[1]}`} className="border-t border-line">
                <td className="pr-3">{name(r[0], r[1])}</td>
                <td className="pr-3">{r[2]}</td>
                <td className="pr-3">{r[3]}</td>
                <td className="pr-3">{r[4]}</td>
                <td className="pr-3">{r[5]}</td>
                <td>{r[6]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("queens: broken = the mirror symmetry only, distinct = up to all 8 rotations and reflections; colouring: broken = value precedence, which already leaves one colouring per family of renamings", "皇后：打破对称 = 只打破镜像对称，不同的解 = 在全部 8 种旋转与反射意义下；着色：打破对称 = 值优先，它已经让每个重命名家族只剩一个着色")}</p>
      <p className="text-sm">
        {t(
          `Breaking the mirror symmetry halves both the solutions and the work on every board size (8-queens: ${q8[4]} solutions with ${q8[5]} queens placed against ${q8[2]} and ${q8[3]}), but the 8 symmetries of the square would allow up to an 8-fold saving, and ${q8[6]} families remain. Colour renaming is a bigger symmetry: with 4 colours Australia has ${au4[2]} colourings but only ${au4[4]} families, found with ${au4[5]} regions coloured instead of ${au4[3]}. The saving is largest when there is no solution: for the hub and ring with 3 colours, the plain search colours ${wheel3[3]} regions before giving up, value precedence ${wheel3[5]}. Symmetry breaking keeps the search sound only because every family keeps at least one member; a constraint that removed a whole family would silently lose solutions.`,
          `打破镜像对称在每个棋盘大小上都把解和工作量减半（8 皇后：${q8[4]} 个解，放置 ${q8[5]} 个皇后，对比 ${q8[2]} 和 ${q8[3]}），但正方形的 8 种对称最多可以省 8 倍，而且还剩 ${q8[6]} 个家族。颜色重命名是更大的对称：用 4 种颜色，澳大利亚有 ${au4[2]} 个着色，但只有 ${au4[4]} 个家族，着色 ${au4[5]} 个区域就找到了，而不是 ${au4[3]} 个。没有解时节省最多：中心加环用 3 种颜色，普通搜索在放弃前着色 ${wheel3[3]} 个区域，值优先只要 ${wheel3[5]} 个。打破对称之所以不丢解，只是因为每个家族至少保留一个成员；一个去掉整个家族的约束会悄悄丢掉解。`,
        )}
      </p>
    </div>
  );
}

/** Symmetry breaking in CSPs. */
export function SymmetryLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const d8 = useMemo(() => distinctQueens(8), []);
  const fours = d8.groupSizes.filter((g) => g === 4).length;
  return (
    <div className="space-y-3" data-sym-lab>
      <p className="text-sm">
        {t(
          "Many problems look the same after a relabelling: an n-queens solution reflected left to right, or rotated a quarter turn, is again a solution, and in map colouring any renaming of the colours turns one colouring into another. A plain backtracking search does not know this and explores every member of each symmetric family separately, including every copy of every dead end. Symmetry breaking adds constraints that every family can satisfy with at least one member, such as \"the first queen is in the left half\" or \"use colours in order: colour 2 only after colour 1 has appeared\", so the search sees fewer copies and the full count can still be recovered.",
          "许多问题在重新标记后看起来完全一样：n 皇后的一个解左右翻转或旋转四分之一圈后仍是解，在地图着色中，对颜色的任何重命名都把一个着色变成另一个。普通的回溯搜索不知道这一点，会分别探索每个对称家族的每个成员，包括每条死路的每个副本。打破对称（symmetry breaking）加入的约束让每个家族至少有一个成员能满足，例如“第一个皇后在左半边”或“按顺序使用颜色：颜色 1 出现过之后才能用颜色 2”，这样搜索看到的副本更少，而全部解的数目仍能恢复。",
        )}
      </p>
      <SymmetryExplorer />
      <Predict
        question={{
          en: "8-queens has 92 solutions, and the square has 8 symmetries (4 rotations, each with or without a reflection). How many solutions are left once boards that are rotations or reflections of each other count as one?",
          zh: "8 皇后有 92 个解，正方形有 8 种对称（4 种旋转，每种可带或不带反射）。把彼此旋转或反射得到的棋盘算作一个之后，还剩多少个解？",
        }}
        options={[
          { en: "11 or 12: 92 ÷ 8 = 11.5, so the families cannot all be the same size", zh: "11 或 12：92 ÷ 8 = 11.5，所以家族不可能一样大" },
          { en: "12", zh: "12" },
          { en: "23: 92 ÷ 4", zh: "23：92 ÷ 4" },
        ]}
        answer={d8.boards.length === 12 ? 1 : 0}
        explanation={{
          en: `12. ${d8.boards.length - fours} families have 8 different boards, but ${fours === 1 ? "one solution looks the same after a half turn, so its family has only 4" : `${fours} have only 4`}: ${d8.boards.length - fours} × 8 + ${fours} × 4 = 92. Counting families by dividing by the number of symmetries only works when no solution is mapped to itself.`,
          zh: `12。${d8.boards.length - fours} 个家族各有 8 个不同的棋盘，但${fours === 1 ? "有一个解旋转半圈后不变，所以它的家族只有 4 个" : `${fours} 个家族只有 4 个`}：${d8.boards.length - fours} × 8 + ${fours} × 4 = 92。用对称数去除来数家族，只有在没有解被映射到自身时才行。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <SymmetryTable />}
    </div>
  );
}
