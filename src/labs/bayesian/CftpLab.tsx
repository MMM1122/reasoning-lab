"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { cftp, CFTP_SAMPLES, CFTP_SEED, CFTP_SIZES, SAMPLERS, type SamplerId, type SamplerRow } from "@/lib/algorithms/cftp";

/** samplerRow for every sampler; recomputed by a unit test. */
export const CFTP_RECORDED: SamplerRow[] = [
  { sampler: "direct", cells: [{ n: 8, tv: 0.0125, steps: 0, ends: 0.2545, exact: 0 }, { n: 16, tv: 0.0245, steps: 0, ends: 0.1233, exact: 0 }] },
  { sampler: "cftp", cells: [{ n: 8, tv: 0.0225, steps: 315.9, ends: 0.2498, exact: 0 }, { n: 16, tv: 0.0303, steps: 1364.8, ends: 0.1213, exact: 0 }] },
  { sampler: "coalescence", cells: [{ n: 8, tv: 0.75, steps: 111.5, ends: 1, exact: 0.75 }, { n: 16, tv: 0.875, steps: 473.3, ends: 1, exact: 0.875 }] },
  { sampler: "fixedN", cells: [{ n: 8, tv: 0.4815, steps: 8, ends: 0.386, exact: 0.4815 }, { n: 16, tv: 0.6132, steps: 16, ends: 0.2693, exact: 0.6074 }] },
  { sampler: "fixedN2", cells: [{ n: 8, tv: 0.0533, steps: 64, ends: 0.237, exact: 0.0524 }, { n: 16, tv: 0.0615, steps: 256, ends: 0.1175, exact: 0.0536 }] },
];

const W = 560,
  H = 150,
  PAD = 28;

/** One CFTP draw: the attempts from further and further back, with the two extreme copies drawn. */
export function CftpExplorer({ initialN = 8, initialSample = 0, initialAttempt = -1 }: { initialN?: number; initialSample?: number; initialAttempt?: number }) {
  const { t } = useT();
  const [n, setN] = useState(initialN);
  const [sample, setSample] = useState(initialSample);
  const [attempt, setAttempt] = useState(initialAttempt);
  const seed = CFTP_SEED + 100000 * n + sample + 1;
  const res = useMemo(() => cftp(n, seed), [n, seed]);
  const count = res.attempts.length;
  const a = attempt < 0 || attempt >= count ? count - 1 : attempt;
  const at = res.attempts[a];
  const x = (i: number) => PAD + ((W - 2 * PAD) * i) / at.T;
  const y = (s: number) => H - PAD - ((H - 2 * PAD) * s) / Math.max(1, n - 1);
  const path = (ps: number[]) => ps.map((s, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(s).toFixed(1)}`).join(" ");
  const meet = at.coalesced ? at.top.findIndex((s, i) => s === at.bottom[i]) : -1;
  return (
    <div className="space-y-3 border border-line p-3" data-cftp={`${n}|${seed}|${a + 1}/${count}|${at.T}|${at.coalesced}|${res.value}|${res.steps}`}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40">
          <Slider label={t("states n", "状态数 n")} value={n} min={3} max={16} onChange={(v) => (setN(v), setAttempt(-1))} format={(v) => `${v}`} />
        </div>
        <label className="flex flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("draw", "抽样")}</span>
          <select className={selectClass} value={sample} onChange={(e) => (setSample(Number(e.target.value)), setAttempt(-1))}>
            {Array.from({ length: 20 }, (_, k) => (
              <option key={k} value={k}>
                {t(`draw ${k + 1} (seed ${CFTP_SEED + 100000 * n + k + 1})`, `第 ${k + 1} 次（种子 ${CFTP_SEED + 100000 * n + k + 1}）`)}
              </option>
            ))}
          </select>
        </label>
        <div className="min-w-48 flex-1">
          <Slider label={t("attempt", "尝试")} value={a + 1} min={1} max={count} onChange={(v) => setAttempt(v - 1)} format={(v) => `${v} / ${count} (T = ${res.attempts[v - 1].T})`} />
        </div>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("coupled paths", "耦合的路径")}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[420px]" role="img" aria-label={t(`The copies started at the top and bottom states at time −${at.T}, run to time 0 with the same random numbers; they ${at.coalesced ? `agree at time 0 on state ${res.value}` : "still disagree at time 0"}.`, `从时刻 −${at.T} 的最高和最低状态出发、用相同随机数运行到时刻 0 的两个副本；它们${at.coalesced ? `在时刻 0 都处于状态 ${res.value}` : "在时刻 0 仍不一致"}。`)}>
          <line x1={PAD} x2={W - PAD} y1={H - PAD} y2={H - PAD} stroke="var(--border)" />
          <line x1={PAD} x2={PAD} y1={PAD} y2={H - PAD} stroke="var(--border)" />
          <text x={PAD} y={H - 8} fontSize={10} fill="var(--muted)">{`−${at.T}`}</text>
          <text x={W - PAD} y={H - 8} fontSize={10} fill="var(--muted)" textAnchor="end">
            0
          </text>
          <text x={4} y={y(n - 1) + 3} fontSize={10} fill="var(--muted)">
            {n - 1}
          </text>
          <text x={4} y={y(0) + 3} fontSize={10} fill="var(--muted)">
            0
          </text>
          <path d={path(at.top)} fill="none" stroke="var(--series-1)" strokeWidth={2} />
          <path d={path(at.bottom)} fill="none" stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 3" />
          {meet >= 0 && <circle cx={x(meet)} cy={y(at.top[meet])} r={4} fill="var(--solution)" />}
        </svg>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("solid: copy started at the top state; dashed: copy started at the bottom state; dot: where they meet", "实线：从最高状态出发的副本；虚线：从最低状态出发的副本；圆点：两者相遇处")}</p>
      <p className="text-sm">
        {t(
          `Attempt ${a + 1} starts both copies at time −${at.T}. ${at.coalesced ? `They meet ${at.T - meet} step${at.T - meet === 1 ? "" : "s"} before time 0 and stay together, so every starting state would end at ${res.value}: that is the exact draw.` : `At time 0 they are at ${at.top.at(-1)} and ${at.bottom.at(-1)}, so the draw is not determined yet and CFTP doubles T, reusing the same random numbers for the most recent ${at.T} steps.`} This draw needed ${count} attempt${count === 1 ? "" : "s"} and ${res.steps.toLocaleString("en")} chain updates.`,
          `第 ${a + 1} 次尝试让两个副本都从时刻 −${at.T} 出发。${at.coalesced ? `它们在时刻 0 之前 ${at.T - meet} 步相遇并从此一起移动，所以任何起始状态最终都会落在 ${res.value}：这就是精确的抽样。` : `在时刻 0 它们分别位于 ${at.top.at(-1)} 和 ${at.bottom.at(-1)}，所以抽样还没有确定，CFTP 把 T 加倍，并对最近的 ${at.T} 步重用同样的随机数。`}这次抽样用了 ${count} 次尝试、${res.steps.toLocaleString("en")} 次链更新。`,
        )}
      </p>
    </div>
  );
}

/** CFTP against forward runs. */
export function CftpTable({ rows = CFTP_RECORDED }: { rows?: SamplerRow[] }) {
  const { t } = useT();
  const name: Record<SamplerId, string> = {
    direct: t("direct uniform draws (reference)", "直接均匀抽样（参照）"),
    cftp: t("coupling from the past", "从过去耦合"),
    coalescence: t("forward until the copies meet", "向前运行直到副本相遇"),
    fixedN: t("forward n steps from the bottom", "从最低状态向前 n 步"),
    fixedN2: t("forward n² steps from the bottom", "从最低状态向前 n² 步"),
  };
  const get = (s: SamplerId) => rows.find((r) => r.sampler === s)!;
  return (
    <div className="space-y-2" data-cftp-table={rows.map((r) => `${r.sampler}:${r.cells.map((c) => c.exact).join("/")}`).join(" ")}>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("exact sampling table", "精确抽样表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="min-w-44 pr-3 font-normal">{t("sampler", "抽样方法")}</th>
              {CFTP_SIZES.map((n) => (
                <th key={n} className="min-w-44 pr-3 font-normal">
                  {t(`n = ${n}: exact distance · measured · at the ends · updates`, `n = ${n}：精确距离 · 实测 · 落在两端 · 更新次数`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {SAMPLERS.map((s) => (
              <tr key={s} className="border-t border-line">
                <td className="pr-3">{name[s]}</td>
                {get(s).cells.map((c) => (
                  <td key={c.n} className={`whitespace-nowrap pr-3 ${c.exact > 0.1 ? "text-err" : ""}`}>
                    {c.exact} · {c.tv} · {(100 * c.ends).toFixed(1)}% · {c.steps.toLocaleString("en")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `distances are total variation from the uniform stationary distribution; "exact" is the sampler's true output distribution (0 for exact samplers, 1 − 2/n for meeting forward, by propagating the distribution for fixed runs); "measured" uses ${CFTP_SAMPLES.toLocaleString("en")} seeded draws, so even an exact sampler shows about 0.01–0.03 of sampling noise; uniform puts ${(200 / CFTP_SIZES[0]).toFixed(1)}% or ${(200 / CFTP_SIZES[1]).toFixed(1)}% at the two ends`,
          `距离为到均匀平稳分布的总变差；“精确”是抽样方法真实的输出分布（精确抽样为 0，向前相遇为 1 − 2/n，固定步数运行通过推进分布得到）；“实测”使用 ${CFTP_SAMPLES.toLocaleString("en")} 次带种子抽样，所以即使精确抽样也有约 0.01–0.03 的抽样噪声；均匀分布在两端放 ${(200 / CFTP_SIZES[0]).toFixed(1)}% 或 ${(200 / CFTP_SIZES[1]).toFixed(1)}%`,
        )}
      </p>
      <p className="text-sm">
        {t(
          `Coupling from the past is exact: its measured distance (${get("cftp").cells[0].tv}, ${get("cftp").cells[1].tv}) is the same size as the sampling noise of direct uniform draws, and it decides by itself how long to run (${get("cftp").cells[1].steps.toLocaleString("en")} updates per draw on 16 states). Running forward until the two copies meet looks similar but always stops at an end, because ordered copies sharing their moves only get closer when one of them is held at an end: its output is never in the middle. A fixed forward run is biased by however far it is from mixing: n steps leave it far off (${get("fixedN").cells[1].exact}), and even n² steps leave a distance of ${get("fixedN2").cells[1].exact} that no number of draws will average away. The difference is that CFTP's stopping time looks only at the past, so it cannot bias which state is reported.`,
          `从过去耦合是精确的：它的实测距离（${get("cftp").cells[0].tv}、${get("cftp").cells[1].tv}）与直接均匀抽样的抽样噪声同样大小，而且它自己决定运行多久（16 个状态时每次抽样 ${get("cftp").cells[1].steps.toLocaleString("en")} 次更新）。向前运行直到两个副本相遇看起来很相似，却总是停在一端，因为共享移动的有序副本只有在其中一个被卡在端点时才会靠近：它的输出从不在中间。固定步数的向前运行偏差的大小取决于离混合还有多远：n 步时相差很远（${get("fixedN").cells[1].exact}），即使 n² 步也留下 ${get("fixedN2").cells[1].exact} 的距离，再多次抽样也平均不掉。差别在于 CFTP 的停止时刻只看过去，所以它不会使报告哪个状态产生偏差。`,
        )}
      </p>
    </div>
  );
}

/** Coupling from the past. */
export function CftpLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const co = CFTP_RECORDED.find((r) => r.sampler === "coalescence")!.cells[0];
  return (
    <div className="space-y-3 border-t border-line pt-4" data-cftp-lab>
      <h3 className="font-medium">{t("Coupling from the past: exact samples without knowing the mixing time", "从过去耦合（coupling from the past）：不知道混合时间也能精确抽样")}</h3>
      <p className="text-sm">
        {t(
          "MCMC runs a chain for a while and hopes it has mixed. Coupling from the past removes the guess. Imagine the chain had been running forever: its state at time 0 is an exact stationary draw. Start copies of the chain in every state at time −T and drive them all with the same random numbers. If they have all merged by time 0, the state at time 0 does not depend on where the chain was at −T, so it is that exact draw. If not, go further back to −2T, keeping the random numbers already chosen for the recent past. For an order-preserving chain it is enough to follow the copies from the top and bottom states, since all others stay between them.",
          "MCMC 让链运行一段时间并希望它已经混合。从过去耦合去掉了这种猜测。设想链从无穷久以前就在运行：它在时刻 0 的状态就是精确的平稳抽样。在时刻 −T 从每个状态各启动一个链的副本，并用同样的随机数驱动它们。如果到时刻 0 它们都已合并，时刻 0 的状态就与链在 −T 时处于哪里无关，所以它就是那个精确抽样。否则就退到更早的 −2T，同时保留已经为最近过去选定的随机数。对保持顺序的链，只需跟踪从最高和最低状态出发的两个副本，因为其他副本都夹在它们之间。",
        )}
      </p>
      <p className="text-sm">
        {t(
          "The chain here is a lazy walk on states 0 to n − 1: with a random number u, it moves down if u < 1/4, up if u ≥ 3/4, and otherwise stays; a move off an end becomes a stay. Its stationary distribution is uniform.",
          "这里的链是状态 0 到 n − 1 上的懒惰游走：取随机数 u，u < 1/4 时向下，u ≥ 3/4 时向上，否则不动；越过端点的移动变成不动。它的平稳分布是均匀的。",
        )}
      </p>
      <CftpExplorer />
      <Predict
        question={{
          en: `A shortcut: start the top and bottom copies at time 0 and run forward with shared random numbers until they first meet, then report that state. On ${co.n} states, how often is the report one of the two end states? (A uniform draw would give ${(200 / co.n).toFixed(0)}%.)`,
          zh: `一条捷径：在时刻 0 启动最高和最低两个副本，用共享随机数向前运行到它们第一次相遇，然后报告那个状态。在 ${co.n} 个状态上，报告是两端状态之一的频率是多少？（均匀抽样为 ${(200 / co.n).toFixed(0)}%。）`,
        }}
        options={[
          { en: `About ${(200 / co.n).toFixed(0)}%: it is just as exact`, zh: `大约 ${(200 / co.n).toFixed(0)}%：它同样精确` },
          { en: "Somewhat more, about 40%", zh: "多一些，大约 40%" },
          { en: "Every time", zh: "每一次" },
        ]}
        answer={co.ends === 1 ? 2 : co.ends > 0.35 ? 1 : 0}
        explanation={{
          en: `Every one of ${CFTP_SAMPLES.toLocaleString("en")} draws (${(100 * co.ends).toFixed(0)}%). The two copies use the same moves, so the gap between them changes only when one is at an end and its move is blocked; they can first meet only there. Stopping at the first meeting picks a time that depends on where the copies are, which is exactly what CFTP avoids by stopping on a condition about the past.`,
          zh: `${CFTP_SAMPLES.toLocaleString("en")} 次抽样每一次都是（${(100 * co.ends).toFixed(0)}%）。两个副本使用同样的移动，所以它们之间的差距只有在其中一个处于端点、移动被挡住时才会改变；它们只可能在那里第一次相遇。在第一次相遇时停止，选择的时刻取决于副本所在的位置，而 CFTP 正是通过依据过去的条件来停止，避免了这一点。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <CftpTable />}
    </div>
  );
}
