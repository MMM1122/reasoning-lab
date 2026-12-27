"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { usePlayer } from "@/hooks/usePlayer";
import { SimControls, buttonClass, btnActive, selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { download } from "@/lib/persistence/download";
import {
  DEFAULT_FOG,
  restoreFog,
  MODES,
  STAGES,
  runFog,
  fitTransition,
  pairedFog,
  type Mode,
  type FogConfig,
  type Reason,
} from "@/lib/algorithms/fog";
import { FogGuide } from "./FogGuide";

export type FogSave = { kind: "fog"; config: FogConfig; mode: Mode; batch?: boolean };
type Frame = ReturnType<typeof runFog>["frames"][number];
const pct = (n: number) => (100 * n).toFixed(1) + "%";
const money = (n: number) => n.toFixed(2);
const cap = "font-mono text-[11px] tracking-wider uppercase text-muted";
const reasons: Record<Reason, [string, string]> = {
  cue: ["Follow this cue. Discard all previous reports.", "只跟随当前信号，每轮清空记忆。"],
  filter: ["Update the belief and take the more probable route.", "更新信念，直接走更可能畅通的一侧。"],
  duplicate: ["Source ID matches the beacon. Skip the duplicate.", "来源编号与信标相同，跳过重复证据。"],
  "no-calls": ["No scans left. Act on the filtered belief.", "复核次数已用完，直接按信念行动。"],
  "no-budget": ["No room for a search node. Use the filtered belief.", "预算不够展开一个节点，直接按信念行动。"],
  certain: ["Low error risk and no conflict. Save the search budget.", "出错风险低，线索也没有冲突，保留搜索预算。"],
  conflict: ["The beacon contradicts the forecast. Compare both plans.", "信标与预测冲突，展开两种方案。"],
  uncertain: ["Error risk reached the threshold. Compare both plans.", "出错风险达到阈值，展开两种方案。"],
  scheduled: ["Plan whenever a search and a scan are affordable.", "只要有搜索预算和复核额度，就展开规划。"],
};

function Track({ frames, index, jump }: { frames: Frame[]; index: number; jump: (i: number) => void }) {
  const { t } = useT();
  const x = (i: number) => 48 + 58 * i;
  const y = (p: number) => 121 - 96 * p;
  const past = frames.slice(0, index + 1);
  const line = past.map((f, i) => [x(i), y(f.posterior)].join(",")).join(" ");
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap justify-between gap-1">
        <span className={cap}>{t("Belief history · P(north clear)", "信念轨迹 · 北线畅通概率")}</span>
        <span className="font-mono text-xs text-accent">
          {t("Junction", "路口")} {index + 1} / {STAGES}
        </span>
      </div>
      <svg
        viewBox="0 0 490 153"
        role="img"
        className="w-full"
        aria-label={t("North probability after the beacon and after verification", "收到信标后与复核后的北线畅通概率")}
      >
        <rect x={x(index) - 20} y="10" width="40" height="126" rx="4" fill="var(--accent)" opacity=".07" />
        {[0, 0.5, 1].map((p) => (
          <g key={p}>
            <path
              d={"M30 " + y(p) + "H480"}
              stroke={p === 0.5 ? "var(--muted)" : "var(--border)"}
              strokeDasharray={p === 0.5 ? "4 5" : undefined}
            />
            <text x="1" y={y(p) + 4} fontSize="12" fill="var(--muted)">
              {p === 1 ? "N" : p === 0 ? "S" : "½"}
            </text>
          </g>
        ))}
        {frames.map((_, i) => (
          <line key={i} x1={x(i)} x2={x(i)} y1="19" y2="128" stroke="var(--border)" strokeDasharray="2 4" />
        ))}
        <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="2" />
        {past.map((f, i) => (
          <g key={i}>
            <path
              d={"M" + x(i) + " " + y(f.b) + "V" + y(f.posterior)}
              stroke="var(--warning)"
              strokeWidth="2"
              strokeDasharray="3 2"
            />
            <circle cx={x(i)} cy={y(f.b)} r="7" stroke="var(--warning)" fill="none" strokeWidth="1.5" />
            <circle cx={x(i)} cy={y(f.posterior)} r="4" fill="var(--accent)" />
            <text x={x(i)} y="148" fontSize="13" textAnchor="middle" fill="var(--text)">
              {f.route}
              {f.request ? "*" : ""}
            </text>
          </g>
        ))}
      </svg>
      <div className="grid grid-cols-8 gap-1 py-2">
        {frames.map((_, i) => (
          <button
            key={i}
            className={(index === i ? btnActive : buttonClass) + " min-h-8 !px-0"}
            aria-pressed={index === i}
            aria-label={t("Crossing ", "路口 ") + (i + 1)}
            onClick={() => jump(i)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 text-xs">
        <span className="text-warn">○ {t("After beacon", "信标后")}</span>
        <span className="text-accent">● {t("Final belief", "最终信念")}</span>
        <span>* {t("Scout called", "调用侦察工具")}</span>
      </div>
    </div>
  );
}

function Trace({ f, c }: { f: Frame; c: FogConfig }) {
  const { t } = useT();
  const error = Math.min(f.b, 1 - f.b);
  return (
    <div className="space-y-3 text-sm">
      <div className="grid grid-cols-3 gap-2">
        {[
          [t("Forecast", "预测"), f.prior],
          [t("Beacon", "信标") + " " + f.cue, f.b],
          [t("Scout", "侦察") + " " + (f.report ?? "—"), f.posterior],
        ].map(([name, p]) => (
          <div key={name} className="min-w-0">
            <div className="text-xs text-muted">{name}</div>
            <div className="font-mono text-base text-fg sm:text-lg">{pct(Number(p))}</div>
            <div className="mt-1 h-1 bg-surface-2">
              <div className="h-full bg-accent" style={{ width: pct(Number(p)) }} />
            </div>
          </div>
        ))}
      </div>
      <div className="border-l-2 border-accent pl-3">
        <div className={cap}>
          {t("Error risk", "误判概率")} {pct(error)} · {t("Depth", "前瞻")} {f.depth}
        </div>
        <div>{t(...reasons[f.reason])}</div>
        {f.tree && (
          <div className="mt-1 font-mono text-xs text-muted">
            {t("Expected loss", "预计损失")} · {t("skip", "跳过")} {money(f.tree.skip)} / {t("scan", "复核")}{" "}
            {money(f.tree.scan)}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
        <span className="font-mono text-xs text-muted">{f.report ? "scout() → " + f.report : t("No call", "未调用")}</span>
        <strong>
          {t("Route", "路线")} {f.initial !== f.route ? f.initial + " → " : ""}
          {f.route}
        </strong>
      </div>
      {f.report && c.source === "echo" && (
        <div className="text-warn">
          {t(
            "Both reports came from the same beacon. The agent counted it twice.",
            "两份报告来自同一信标，智能体把一条证据算了两遍。",
          )}
        </div>
      )}
      <div className="text-xs text-muted">
        {t("Monitor", "监控")} {f.monitor} + {t("nodes", "节点")} {f.tree?.expanded ?? 0} · {t("Work left", "剩余预算")}{" "}
        {f.budget} · {t("Calls left", "剩余复核")} {f.left}
      </div>
    </div>
  );
}

export function FogLab({ saved }: { saved: FogSave | null }) {
  const { t } = useT();
  const lab = useLab("agents");
  const [c, set] = useState<FogConfig>(() => restoreFog(saved?.config));
  const [mode, choose] = useState<Mode>(saved && MODES.includes(saved.mode) ? saved.mode : "adaptive");
  const [audit, reveal] = useState(false);
  const [batch, compare] = useState(saved?.batch ?? false);
  const run = useMemo(() => runFog(c, mode), [c, mode]);
  const rows = useMemo(() => (batch ? pairedFog(c) : []), [batch, c]);
  const { rate, flips } = fitTransition(c);
  const player = usePlayer(STAGES, { initialSpeed: 1, resetKey: c });
  const f = run.frames[player.index];
  const names: Record<Mode, string> = {
    cue: t("Cue only", "仅看信标"),
    filter: t("Bayes filter", "贝叶斯滤波"),
    plan: t("Always plan", "固定规划"),
    adaptive: t("Adaptive", "自适应"),
  };
  function edit(p: Partial<FogConfig>) {
    set({ ...c, ...p });
    reveal(false);
  }
  function preset(p: Partial<FogConfig>) {
    set({ ...DEFAULT_FOG, ...p });
    choose("adaptive");
    reveal(false);
  }
  const settings = { kind: "fog", config: c, mode, batch };
  const summary = names[mode] + " · " + t("Seed ", "种子 ") + c.seed + " · " + t("Loss ", "损失 ") + money(run.loss);
  function exportRows() {
    const all = rows.flat();
    const csv = [Object.keys(all[0]).join(","), ...all.map((r) => Object.values(r).join(","))].join("\n");
    download("fog-" + c.seed + ".csv", csv, "text/csv;charset=utf-8");
  }
  return (
    <>
      <p>
        {t(
          "Eight junctions in fog. At each, one of two routes is clear. A beacon suggests north (N) or south (S). A scout can check it for a fee. A wrong turn costs 10, but delays are reported only after the trip. When is a second opinion worth buying?",
          "雾中有八个路口，每次只有北线 N 或南线 S 畅通。信标给出方向，侦察工具可以付费复核。选错一次损失 10，行程结束才知道实际延误。什么时候值得多问一次？",
        )}
      </p>
      <div className="my-3 flex flex-wrap items-center gap-2">
        <span className={cap}>{t("Try a case", "情境")}</span>
        <button className={buttonClass} onClick={() => preset({})}>
          {t("A useful check", "复核纠错")}
        </button>
        <button className={buttonClass} onClick={() => preset({ seed: 7 })}>
          {t("A misleading check", "复核误导")}
        </button>
        <button className={buttonClass} onClick={() => preset({ source: "echo" })}>
          {t("Same source twice", "同源回声")}
        </button>
        <button className={buttonClass} onClick={() => preset({ drift: 0.4, model: "static" })}>
          {t("Stale memory", "记忆过时")}
        </button>
      </div>
      <div className="border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
          <div className="flex flex-wrap gap-1">
            {MODES.map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                className={mode === m ? btnActive : buttonClass}
                onClick={() => {
                  player.pause();
                  choose(m);
                  reveal(false);
                }}
              >
                {names[m]}
              </button>
            ))}
          </div>
          <span className={cap}>
            {t("Seed", "种子")} {c.seed}
          </span>
        </div>
        <div className="grid gap-5 p-4 xl:grid-cols-[1.25fr_1fr]">
          <Track
            frames={run.frames}
            index={player.index}
            jump={(i) => {
              player.pause();
              player.setIndex(i);
            }}
          />
          <Trace f={f} c={c} />
        </div>
        <SimControls
          player={player}
          onRandomize={() => edit({ seed: 1 + Math.floor(Math.random() * 9999) })}
          onSave={() => lab.save("Fog · " + names[mode], settings, summary, rows.flat())}
          onExport={() => lab.exportJSON("fog-" + c.seed, { ...settings, run, paired: rows.flat() })}
        />
        <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <Slider
            label={t("Search budget", "搜索总预算")}
            min={0}
            max={100}
            value={c.budget}
            onChange={(budget) => edit({ budget })}
          />
          <Slider
            label={t("Horizon", "前瞻路口数")}
            min={1}
            max={3}
            value={c.horizon}
            onChange={(horizon) => edit({ horizon })}
          />
          <Slider
            label={t("Risk threshold", "误判阈值")}
            min={0}
            max={0.5}
            step={0.01}
            value={c.threshold}
            format={pct}
            onChange={(threshold) => edit({ threshold })}
          />
          <Slider label={t("Scan limit", "复核上限")} min={0} max={8} value={c.calls} onChange={(calls) => edit({ calls })} />
        </div>
        <details className="border-t border-line p-4 text-sm">
          <summary className="cursor-pointer text-accent">
            {t("World model, source identity & prices", "世界模型、信息来源与成本")}
          </summary>
          <div className="my-4 grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1">
              {t("Transition model", "状态转移模型")}
              <select
                className={selectClass}
                value={c.model}
                onChange={(e) => edit({ model: e.target.value as FogConfig["model"] })}
              >
                <option value="known">{t("Known flip rate", "已知切换概率")}</option>
                <option value="fitted">{t("Fit from 20 past transitions", "从 20 次历史转移估计")}</option>
                <option value="static">{t("Assume no change", "误设环境静止")}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              {t("Scout source", "侦察信息来源")}
              <select
                className={selectClass}
                value={c.source}
                onChange={(e) => edit({ source: e.target.value as FogConfig["source"] })}
              >
                <option value="fresh">{t("Independent sensor given weather", "给定天气后独立的传感器")}</option>
                <option value="echo">{t("Copy beacon, trust as independent", "转述信标，误当独立来源")}</option>
                <option value="dedup">{t("Copy beacon, reject by source ID", "转述信标，按来源去重")}</option>
              </select>
            </label>
            <Slider
              label={t("Actual flip rate", "实际切换概率")}
              min={0}
              max={0.5}
              step={0.05}
              value={c.drift}
              format={pct}
              onChange={(drift) => edit({ drift })}
            />
            <Slider
              label={t("Beacon accuracy", "信标准确率")}
              min={0.5}
              max={0.95}
              step={0.05}
              value={c.sensor}
              format={pct}
              onChange={(sensor) => edit({ sensor })}
            />
            <Slider
              label={t("Assumed scan accuracy", "假定复核准确率")}
              min={0.5}
              max={0.99}
              step={0.01}
              value={c.accuracy}
              format={pct}
              onChange={(accuracy) => edit({ accuracy })}
            />
            <Slider
              label={t("Fee per scan", "每次复核成本")}
              min={0}
              max={5}
              step={0.1}
              value={c.fee}
              onChange={(fee) => edit({ fee })}
            />
            <Slider
              label={t("Cost per work unit", "每单位计算成本")}
              min={0}
              max={0.5}
              step={0.01}
              value={c.price}
              onChange={(price) => edit({ price })}
            />
            <Slider label={t("World seed", "环境种子")} min={1} max={9999} value={c.seed} onChange={(seed) => edit({ seed })} />
          </div>
          <div>
            {t("Agent flip estimate", "智能体估计的切换率")} {pct(rate)}{" "}
            {c.model === "fitted" && " = (" + flips + " + 1) / (20 + 2)"} ·{" "}
            {t(
              "One fixed, separate training history. Only the independent sensor uses the specified scan accuracy in the world.",
              "拟合使用单独的固定训练历史。仅在独立来源下，工具的实际准确率才等于设定值。",
            )}
          </div>
        </details>
      </div>
      <details className="my-3 border-l-2 border-accent-2 bg-surface/60 px-4 py-3 text-sm">
        <summary className="cursor-pointer">
          {t("Trace the calculation at junction ", "展开本轮计算 · 路口 ")}
          {player.index + 1}
        </summary>
        <p>
          {mode === "cue"
            ? t("Reset the north prior to ½.", "北线先验重置为 ½。")
            : t(
                "Predict north from the previous belief and the assumed flip probability.",
                "由上轮信念与假设的切换概率预测北线。",
              )}
        </p>
        {mode !== "cue" && (
          <div className="font-mono">
            {pct(f.before)} × (1 − {pct(rate)}) + (1 − {pct(f.before)}) × {pct(rate)} ≈ {pct(f.prior)}
          </div>
        )}
        <p>
          {t(
            "Multiply each prior by the likelihood of this beacon, then divide the north weight by the sum.",
            "两侧先验分别乘以出现当前信标的似然，再用北线权重除以总权重。",
          )}
        </p>
        <div className="font-mono">
          {f.jointN.toFixed(4)} / ({f.jointN.toFixed(4)} + {f.jointS.toFixed(4)}) ≈ {pct(f.b)}
        </div>
        <p>
          {t(
            "A scan repeats this update with scout accuracy. The planner averages future losses over both reports and both next beacons. It can reserve a call for later. Only the first decision is executed.",
            "复核会用侦察准确率再更新一次。规划器按概率加权两种侦察结果与下一轮信标下的损失，也可以为后续路口保留复核额度。每轮只执行当前决策。",
          )}
        </p>
        {f.tree && (
          <div>
            {t("Expected saving from a scan, net of fee", "扣除复核费后的预计节省")} = {money(f.tree.skip)} −{" "}
            {money(f.tree.scan)} ≈ {money(f.tree.skip - f.tree.scan)}
          </div>
        )}
        <p>
          {t(
            "The outer controller pays separately for monitoring and search. The inner tree omits future compute cost. Its estimate can be wrong when the budget runs out or sources overlap.",
            "外层控制器另付监控和搜索成本。内部搜索树未预测未来算力成本。预算耗尽或信息同源时，估计可能失准。",
          )}
        </p>
      </details>
      <div className="flex flex-wrap gap-2">
        <button aria-expanded={audit} className={buttonClass} onClick={() => reveal(!audit)}>
          {audit ? t("Hide audit", "收起复盘") : t("Reveal all eight outcomes", "揭晓八轮结果")}
        </button>
        <button aria-expanded={batch} className={btnActive} onClick={() => compare(!batch)}>
          {batch ? t("Hide comparison", "收起对照") : t("Compare 30 paired seeds", "对比 30 组成对实验")}
        </button>
      </div>
      {audit && (
        <div className="my-4 text-sm">
          <div className="grid grid-cols-4 gap-1 md:grid-cols-8">
            {run.frames.map((r, i) => (
              <button
                className={(i === player.index ? btnActive : buttonClass) + " !px-1"}
                key={i}
                onClick={() => {
                  player.pause();
                  player.setIndex(i);
                }}
              >
                <span className="block">
                  {i + 1} · {r.route} / {r.clear}
                </span>
                <span className={r.route === r.clear ? "text-accent" : "text-err"}>
                  {r.route === r.clear ? "✓" : "×"} {money(r.loss)}
                </span>
              </button>
            ))}
          </div>
          <p>
            {t(
              "Chosen / clear · loss per junction. Delays never feed back into the policy.",
              "所选路线 / 实际畅通路线 · 每轮损失。智能体决策时看不到延误结果。",
            )}
          </p>
          <div className="font-mono">
            {t("Total", "总损失")} = {run.misses} × 10 + {run.calls} × {c.fee} + {run.work} × {c.price} = {money(run.loss)}
          </div>
        </div>
      )}
      {batch && (
        <div className="my-4 text-sm">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t("Policy comparison", "策略对照")}>
            <table className="w-full whitespace-nowrap text-right font-mono text-xs">
              <caption className="py-2 text-left text-muted">
                {t("Means per trip · seeds ", "每程均值 · 种子 ")}
                {c.seed}–{c.seed + 29}
              </caption>
              <thead>
                <tr>
                  {[
                    t("Policy", "策略"),
                    t("Errors", "误判"),
                    t("Calls", "调用"),
                    t("Work", "计算量"),
                    "Brier",
                    t("Total loss ↓", "总损失 ↓"),
                  ].map((n) => (
                    <th key={n} className="p-2 first:text-left">
                      {n}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MODES.map((m, i) => (
                  <tr className={"border-t border-line " + (mode === m ? "bg-surface-2" : "")} key={m}>
                    <th className="p-2 text-left">{names[m]}</th>
                    {(["misses", "callsUsed", "work", "brier", "loss"] as const).map((k) => (
                      <td key={k} className="p-2 last:text-accent">
                        {(rows.reduce((s, r) => s + r[i][k], 0) / rows.length).toFixed(k === "brier" ? 3 : 2)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {t(
              "Brier is the mean squared error of the final north probability against 0 or 1. Lower is better. Each policy gets identical weather and potential reports. These are descriptive comparisons on synthetic trips.",
              "Brier 是最终北线概率与实际标签 0 或 1 的均方误差，越小越好。四种策略共享天气与潜在报告。这里仅比较模拟样本，不做显著性推断。",
            )}
          </p>
          <button className={buttonClass} onClick={exportRows}>
            {t("Download 120 runs · CSV", "下载 120 次运行 · CSV")}
          </button>
        </div>
      )}
      <FogGuide />
    </>
  );
}
