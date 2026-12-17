"use client";
import { useEffect, useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { useLab } from "@/hooks/useLab";
import { planCost, simulatePlan, satisfiesGoal, type AchieverRule } from "@/lib/algorithms/planning";
import { formatSchemaHead, liftedHmax, liftedMutexLevel, liftedRelaxedPlan, groundReachable, type Domain } from "@/lib/algorithms/schemas";
import { boundHolds, buildSchemaDomain, groundOnly, isWeighted, type PlanRun, type SchemaConfig, type SchemaMode, type SchemaStrategy } from "@/lib/simulation/planJobs";
import { CANCELLED, usePlanJobs } from "@/hooks/usePlanJobs";
import { HeuristicAccuracyPanel } from "./HeuristicAccuracyPanel";
import { Metric, Panel, Slider } from "@/components/simulation/StatePanel";
import { btnActive, buttonClass, selectClass } from "@/components/simulation/Controls";

type DomainId = SchemaConfig["domain"];
type Strategy = SchemaStrategy;
type Mode = SchemaMode;
const CAPS: Record<Mode, Record<Strategy, number>> = {
  ground: { bfs: 20000, ucs: 20000, greedy: 20000, "astar-hmax": 2000, "astar-hlevel": 200, "greedy-hff": 5000, "astar-hff": 2000, "astar-hlm": 1000, "astar-lmcut": 2000, "astar-pdb": 2000, "astar-pdbg": 2000, "astar-mas": 2000 },
  lifted: { bfs: 10000, ucs: 0, greedy: 10000, "astar-hmax": 500, "astar-hlevel": 120, "greedy-hff": 2000, "astar-hff": 500, "astar-hlm": 500, "astar-lmcut": 1000, "astar-pdb": 0, "astar-pdbg": 0, "astar-mas": 0 },
};

interface RunResult extends PlanRun {
  key: string;
  strategy: Strategy;
  mode: Mode;
  ffRule: AchieverRule;
  weight: number;
  valid: boolean;
}

type Config = SchemaConfig;
const build = buildSchemaDomain;
const isFF = (s: Strategy) => s === "astar-hff" || s === "greedy-hff";

export function SchemaPanel() {
  const { t } = useT();
  const lab = useLab("planning");
  const [cfg, setCfg] = useState<Config>({ domain: "road", blocks: 6, balls: 4, locations: 8, trucks: 2, packages: 3 });
  const [strategy, setStrategy] = useState<Strategy>("greedy");
  const [mode, setMode] = useState<Mode>("ground");
  const [ffRule, setFfRule] = useState<AchieverRule>("first");
  const [weight, setWeight] = useState(1);
  const [runStrategy, setRunStrategy] = useState<Strategy>("greedy");
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const jobs = usePlanJobs();
  const running = jobs.busy === "plan";
  const set = (patch: Partial<Config>) => setCfg((c) => ({ ...c, ...patch }));

  const domain = useMemo(() => build(cfg), [cfg]);
  const g = useMemo(() => groundReachable(domain), [domain]);
  const semiAttempts = useMemo(() => groundReachable(domain, "semi-naive").matchAttempts, [domain]);
  const key = JSON.stringify(cfg);
  const costs = cfg.domain === "road" && !!cfg.costs;
  const shown = result && result.key === key ? result : null;
  const totals = g.perSchema.reduce((acc, s) => ({ untyped: acc.untyped + s.untyped, naive: acc.naive + s.naive, reachable: acc.reachable + s.reachable }), { untyped: 0, naive: 0, reachable: 0 });
  const objectCount = new Set(Object.values(domain.objects).flat()).size;
  // With a worker the page stays responsive, so the slow GraphPlan level is only refused when there is none.
  const levelTooBig = !jobs.supported && g.actions.length > AUTO_LEVEL_LIMIT;

  const run = () => {
    setError(null);
    setRunStrategy(strategy);
    const w = isWeighted(strategy) ? weight : 1;
    const job = { kind: "plan" as const, cfg, mode, strategy, cap: CAPS[mode][strategy], ffRule, weight: w };
    jobs.run(job).then(
      (r) => {
        if (r.kind !== "plan") return;
        const res = r.run;
        let valid = false;
        if (res.plan) {
          try {
            valid = satisfiesGoal(new Set(simulatePlan(domain.init, res.plan).at(-1)), domain.goal);
          } catch {
            valid = false;
          }
        }
        setResult({ key, strategy, mode, ffRule, weight: w, ...res, valid });
      },
      (e: Error) => {
        if (e.message !== CANCELLED) setError(e.message);
      },
    );
  };

  const strategyLabel: Record<Strategy, string> = {
    greedy: t("Greedy goal-count", "贪心目标计数"),
    bfs: t("Forward BFS", "前向 BFS"),
    ucs: t("Uniform-cost search (cheapest plan, no heuristic)", "一致代价搜索（最便宜规划，无启发式）"),
    "astar-hmax": t("Forward A* with h_max", "前向 A*（h_max）"),
    "astar-hlevel": t("Forward A* with the GraphPlan level", "前向 A*（GraphPlan 层数）"),
    "greedy-hff": t("Greedy best-first with h_FF", "贪心最佳优先（h_FF）"),
    "astar-hff": t("Forward A* with h_FF (not admissible)", "前向 A*（h_FF，不可采纳）"),
    "astar-hlm": t("Forward A* with landmarks (optimal cost partitioning)", "前向 A*（地标，最优代价划分）"),
    "astar-lmcut": t("Forward A* with LM-cut", "前向 A*（LM-cut）"),
    "astar-pdb": t("Forward A* with pattern databases (abstraction)", "前向 A*（模式数据库，抽象）"),
    "astar-pdbg": t("Forward A* with grown pattern databases", "前向 A*（扩展后的模式数据库）"),
    "astar-mas": t("Forward A* with merge-and-shrink (500 abstract states)", "前向 A*（合并与收缩，500 个抽象状态）"),
  };

  const save = () => {
    const summary = t(
      `${domain.name}: ${objectCount} objects; ground actions untyped ${totals.untyped}, typed ${totals.naive}, reachable ${totals.reachable}; ${g.facts.length} reachable facts in ${g.layers} relaxed layers.`,
      `${domain.name}：${objectCount} 个对象；基动作 无类型 ${totals.untyped}、有类型 ${totals.naive}、可达 ${totals.reachable}；${g.layers} 个松弛层中 ${g.facts.length} 个可达事实。`,
    ) + (shown ? ` ${strategyLabel[shown.strategy]}${isFF(shown.strategy) ? ` [${shown.ffRule} achiever]` : ""}${shown.weight !== 1 ? ` [w = ${shown.weight}]` : ""} (${shown.mode}): ${shown.plan ? `${shown.plan.length} actions` : "no plan"}, ${shown.expanded} expanded.` : "");
    lab.save(`Planning · schemas · ${domain.name}`, { ...cfg, strategy, ffRule, weight: isWeighted(strategy) ? weight : 1 }, summary, g.perSchema.map((s) => ({ schema: s.schema, untyped: s.untyped, typed: s.naive, reachable: s.reachable })));
  };

  return (
    <Panel title={t("Larger domains · action schemas and reachability-based grounding", "更大的领域 · 动作模式 (action schemas) 与基于可达性的实例化 (grounding)")}>
      <p className="mb-2 max-w-3xl text-[13px] text-muted">
        {t(
          "The presets above list every ground action by hand. Real planners describe a domain with a few schemas whose parameters range over typed objects, then ground them. Naive grounding tries every type-correct substitution. Reachability grounding starts from the initial state and keeps only substitutions whose preconditions can all become true when delete lists are ignored: the same fixpoint as the relaxed planning graph, computed over schemas. It never drops an action that a really reachable state could apply.",
          "上面的预设逐一手写所有基动作 (ground actions)。真实的规划器用少量模式描述领域，模式的参数取值于有类型的对象，然后再实例化。朴素实例化尝试每个类型正确的代换。基于可达性的实例化从初始状态出发，只保留在忽略删除表时前提条件能全部成立的代换：与松弛规划图相同的不动点，只是在模式层面计算。它不会丢掉任何在真正可达状态中可执行的动作。",
        )}
      </p>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="flex max-w-full flex-col gap-1 font-mono text-[11px] text-muted">
          {t("Domain", "领域")}
          <select className={`${selectClass} max-w-full`} value={cfg.domain} onChange={(e) => set({ domain: e.target.value as DomainId })} aria-label={t("Schema domain", "模式领域")}>
            <option value="road">{t("Road delivery (trucks on a ring of roads)", "道路配送（环形道路上的卡车）")}</option>
            <option value="blocks">{t("Blocks World (reverse a tower)", "积木世界（翻转一座塔）")}</option>
            <option value="gripper">{t("Two-handed robot (carry balls between rooms)", "双手机器人（在房间之间搬球）")}</option>
          </select>
        </label>
        {cfg.domain === "blocks" && <Slider label={t("blocks", "积木数")} value={cfg.blocks} min={3} max={10} onChange={(v) => set({ blocks: v })} />}
        {cfg.domain === "gripper" && <Slider label={t("balls", "球数")} value={cfg.balls} min={2} max={12} onChange={(v) => set({ balls: v })} />}
        {cfg.domain === "road" && (
          <>
            <Slider label={t("locations", "地点")} value={cfg.locations} min={4} max={16} onChange={(v) => set({ locations: v })} />
            <Slider label={t("trucks", "卡车")} value={cfg.trucks} min={1} max={4} onChange={(v) => set({ trucks: v })} />
            <Slider label={t("packages", "包裹")} value={cfg.packages} min={1} max={8} onChange={(v) => set({ packages: v })} />
            <label className="flex items-center gap-1 self-center font-mono text-[11px] text-muted">
              <input
                type="checkbox"
                checked={!!cfg.costs}
                onChange={(e) => set({ costs: e.target.checked })}
              />
              {t("Drive costs the road length (1–5)", "Drive 的代价为道路长度（1–5）")}
            </label>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="space-y-2 text-[13px]">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("Schemas", "动作模式")}</div>
          <ul className="list-none space-y-1.5 pl-0 font-mono text-[11.5px]" aria-label={t("Action schemas", "动作模式")}>
            {domain.schemas.map((s) => (
              <li key={s.name} className="border border-line px-2 py-1">
                <div className="text-accent">{formatSchemaHead(s)}</div>
                <div>
                  <span className="text-muted">pre </span>
                  {s.pre.join(", ")}
                </div>
                <div>
                  <span className="text-muted">add </span>
                  {s.add.join(", ") || "∅"}
                  <span className="text-muted"> · del </span>
                  {s.del.join(", ") || "∅"}
                </div>
                {s.distinct && <div className="text-muted">{t("parameters of the same type bind different objects", "同类型参数绑定不同对象")}</div>}
              </li>
            ))}
          </ul>
          <p className="font-mono text-[11px] text-muted">
            {t("Objects: ", "对象：")}
            {Object.entries(domain.objects)
              .map(([ty, objs]) => `${ty} = {${objs.join(", ")}}`)
              .join("; ")}
          </p>
          <p className="font-mono text-[11px] text-muted">
            {t("Static predicates (never added or deleted): ", "静态谓词（从不被添加或删除）：")}
            {g.staticPredicates.length ? g.staticPredicates.join(", ") : t("none", "无")}
          </p>
        </div>

        <div className="space-y-2 text-[13px]">
          <div className="flex flex-wrap gap-2">
            <Metric label={t("objects", "对象")} value={objectCount} />
            <Metric label={t("reachable facts", "可达事实")} value={g.facts.length} />
            <Metric label={t("relaxed layers", "松弛层")} value={g.layers} />
            <Metric label={t("match attempts", "匹配尝试")} value={g.matchAttempts.toLocaleString()} />
            <Metric label={t("new facts only", "只匹配新事实")} value={semiAttempts.toLocaleString()} tone="accent" />
          </div>
          <table className="w-full border-collapse font-mono text-[12px]" data-grounding-table>
            <caption className="mb-1 text-left text-[11px] text-muted">{t("Ground actions per schema", "每个模式的基动作数")}</caption>
            <thead>
              <tr className="text-left text-muted">
                <th className="border-b border-line py-1 font-normal">{t("schema", "模式")}</th>
                <th className="border-b border-line py-1 pl-2 text-right font-normal">{t("untyped", "无类型")}</th>
                <th className="border-b border-line py-1 pl-2 text-right font-normal">{t("typed", "有类型")}</th>
                <th className="border-b border-line py-1 pl-2 text-right font-normal">{t("reachable", "可达")}</th>
                <th className="border-b border-line py-1 pl-2 font-normal">{t("kept", "保留")}</th>
              </tr>
            </thead>
            <tbody>
              {[...g.perSchema, { schema: t("total", "合计"), ...totals }].map((s, i) => {
                const frac = s.naive ? s.reachable / s.naive : 0;
                return (
                  <tr key={s.schema} className={i === g.perSchema.length ? "font-semibold" : ""}>
                    <td className="py-0.5">{s.schema}</td>
                    <td className="py-0.5 pl-2 text-right text-muted">{s.untyped.toLocaleString()}</td>
                    <td className="py-0.5 pl-2 text-right">{s.naive.toLocaleString()}</td>
                    <td className="py-0.5 pl-2 text-right text-accent">{s.reachable.toLocaleString()}</td>
                    <td className="whitespace-nowrap py-0.5 pl-2">
                      <span className="inline-block h-1.5 w-10 bg-line sm:w-20 align-middle" aria-hidden>
                        <span className="block h-1.5 bg-accent" style={{ width: `${Math.round(frac * 100)}%` }} />
                      </span>{" "}
                      <span className="text-muted">{Math.round(frac * 100)}%</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-xs text-muted" role="status">
            {totals.reachable < totals.naive
              ? t(
                  `Reachability removed ${totals.naive - totals.reachable} of ${totals.naive} typed ground actions: their preconditions can never all hold, usually because a static fact such as a missing road rules them out.`,
                  `可达性分析删去了 ${totals.naive} 个有类型基动作中的 ${totals.naive - totals.reachable} 个：它们的前提条件永远不可能同时成立，通常是因为某个静态事实（例如不存在的道路）排除了它们。`,
                )
              : t(
                  "Here every typed ground action is reachable in the relaxation: any block can eventually become clear and any ball can reach either room, so reachability removes nothing. Types still removed most of the untyped substitutions.",
                  "这里每个有类型的基动作在松弛中都可达：任何积木最终都能变为 clear，任何球都能到达任一房间，因此可达性没有删去任何动作。不过类型仍然删去了大部分无类型代换。",
                )}
          </p>
        </div>
      </div>

      {costs ? (
        <div className="mt-3 space-y-1 border-t border-line pt-3 text-xs" data-road-costs>
          <p className="max-w-3xl text-muted">
            {t(
              "With road lengths, a plan's cost is the sum of its actions' costs, and the cheapest plan can have more actions than the shortest. BFS still finds the fewest actions, so it is no longer optimal; uniform-cost search (A* with h = 0) and A* with h_max, landmarks or LM-cut, all computed from the costs, return a cheapest plan. The GraphPlan level counts steps, which stays admissible only because every action costs at least 1. The cost sits on the Drive schema as length(?x, ?y), a static function of its parameters, so lifted planning reads it when it instantiates an action; lifted A* with h_max then computes h_max from costs over the actions it instantiates for each state. The accuracy table below measures the cost-aware heuristics against the cheapest remaining cost; the step-counting ones (h⁺, the GraphPlan level, the landmark count and hitting set) are left out.",
              "有了道路长度后，规划的代价是其动作代价之和，最便宜的规划可能比最短的规划动作更多。BFS 仍然找动作最少的规划，因此不再最优；一致代价搜索（h = 0 的 A*）以及基于代价计算的 h_max、地标或 LM-cut 的 A* 都返回最便宜的规划。GraphPlan 层数计的是步数，只因为每个动作代价至少为 1 才仍然可采纳。代价写在 Drive 模式上，即其参数的静态函数 length(?x, ?y)，所以提升式规划在实例化动作时读取它；提升式 h_max 的 A* 则在为每个状态实例化的动作上按代价计算 h_max。下方的准确度表将考虑代价的启发式与最便宜的剩余代价比较；按步数计的启发式（h⁺、GraphPlan 层数、地标计数与命中集）不参与。",
            )}
          </p>
          <p className="font-mono text-[11px]" aria-label={t("Road lengths", "道路长度")}>
            {Object.entries(domain.functions?.length ?? {})
              .filter(([k]) => {
                const [x, y] = k.split(",");
                return Number(x.slice(1)) < Number(y.slice(1));
              })
              .map(([k, v]) => `${k.replace(",", "–")} ${v}`)
              .join(" · ")}
          </p>
        </div>
      ) : (
        <HeuristicsAtStart key={key} cfg={cfg} domain={domain} groundActions={g.actions.length} />
      )}
      <HeuristicAccuracyPanel key={`acc-${key}`} cfg={cfg} domainName={domain.name} groundActions={g.actions.length} />

      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
        <label className="flex max-w-full flex-col gap-1 font-mono text-[11px] text-muted">
          {t("Planner", "规划器")}
          <select className={`${selectClass} max-w-full`} value={strategy} onChange={(e) => setStrategy(e.target.value as Strategy)} aria-label={t("Schema planner", "模式规划器")}>
            {(Object.keys(strategyLabel) as Strategy[]).map((s) => (
              <option key={s} value={s} disabled={(s === "astar-hlevel" && levelTooBig) || (mode === "lifted" && groundOnly(s))}>
                {strategyLabel[s]} · {s === "astar-hlevel" && levelTooBig ? t(`too slow above ${AUTO_LEVEL_LIMIT} ground actions`, `超过 ${AUTO_LEVEL_LIMIT} 个基动作时太慢`) : mode === "lifted" && groundOnly(s) ? t("ground first only", "仅限先实例化") : t(`cap ${CAPS[mode][s].toLocaleString()} expansions`, `上限 ${CAPS[mode][s].toLocaleString()} 次扩展`)}
              </option>
            ))}
          </select>
        </label>
        {isWeighted(strategy) && (
          <div className="w-44">
            <Slider label={t("weight w (f = g + w·h)", "权重 w（f = g + w·h）")} value={weight} min={1} max={5} step={0.5} onChange={setWeight} format={(v) => v.toFixed(1)} />
          </div>
        )}
        {isFF(strategy) && (
          <label className="flex max-w-full flex-col gap-1 font-mono text-[11px] text-muted">
            {t("h_FF achiever choice", "h_FF 达成动作选择")}
            <select className={`${selectClass} max-w-full`} value={ffRule} onChange={(e) => setFfRule(e.target.value as AchieverRule)} aria-label={t("h_FF achiever choice", "h_FF 达成动作选择")}>
              <option value="first">{t("first found", "最先找到的")}</option>
              <option value="ff">{t("serves most subgoals, then easiest", "服务最多子目标，其次最容易")}</option>
            </select>
          </label>
        )}
        <div className="flex flex-col gap-1 font-mono text-[11px] text-muted">
          {t("Successor generation", "后继生成")}
          <div role="group" aria-label={t("Successor generation", "后继生成")} className="flex gap-1">
            {(["ground", "lifted"] as Mode[]).map((m) => (
              <button key={m} className={m === mode ? btnActive : buttonClass} aria-pressed={m === mode} onClick={() => setMode(m)}>
                {m === "ground" ? t("Ground first", "先实例化") : t("Lifted", "提升式 (lifted)")}
              </button>
            ))}
          </div>
        </div>
        <button className={buttonClass} onClick={run} disabled={running || (strategy === "astar-hlevel" && levelTooBig) || (mode === "lifted" && groundOnly(strategy))}>
          {running ? t("Planning…", "规划中…") : mode === "ground" ? t("▶ Ground and plan", "▶ 实例化并规划") : t("▶ Plan without grounding", "▶ 不实例化直接规划")}
        </button>
        {running && (
          <button className={buttonClass} onClick={jobs.cancel}>
            {t("■ Stop planning", "■ 停止规划")}
          </button>
        )}
        <button className={buttonClass} onClick={save}>
          {t("Save to notebook", "保存到笔记本")}
        </button>
      </div>
      {mode === "lifted" && groundOnly(strategy) && (
        <p className="mt-1 text-xs text-warn" data-ground-only>
          {strategy === "ucs"
            ? t("Uniform-cost search is offered over ground actions, where action costs live: switch to “Ground first”, or pick another planner.", "一致代价搜索只在基动作上提供（动作代价附在基动作上）：请切换到“先实例化”，或选择别的规划器。")
            : t("Pattern databases are tables computed once over the projected ground actions before the search starts: switch to “Ground first”, or pick another planner.", "模式数据库是在搜索开始前于投影后的基动作上一次性算好的表：请切换到“先实例化”，或选择别的规划器。")}
        </p>
      )}
      <p className="mt-1 font-mono text-[11px] text-muted" aria-live="polite">
        {running
          ? t(jobs.supported ? "Searching in a background worker: the page stays usable, and Stop ends the search." : "Searching on the main thread (this browser has no workers).", jobs.supported ? "正在后台 worker 中搜索：页面仍可使用，“停止”会结束搜索。" : "正在主线程中搜索（此浏览器不支持 worker）。")
          : error && <span className="text-err">{error}</span>}
        {running && jobs.progress?.search && (
          <span className="mt-1 flex items-center gap-2" data-search-progress>
            <progress className="h-1.5 w-40" max={jobs.progress.total} value={jobs.progress.done} aria-label={t("Expansions used of the cap", "已用扩展数 / 上限")} />
            {t(
              `${jobs.progress.done.toLocaleString()} of ${jobs.progress.total.toLocaleString()} expansions · frontier ${jobs.progress.search.frontier.toLocaleString()} · ${runStrategy === "bfs" ? "depth" : runStrategy === "greedy" || runStrategy === "greedy-hff" ? "h" : "f"} ${+jobs.progress.search.f.toFixed(2)} now`,
              `已扩展 ${jobs.progress.done.toLocaleString()} / ${jobs.progress.total.toLocaleString()} · 前沿 ${jobs.progress.search.frontier.toLocaleString()} · 当前${runStrategy === "bfs" ? "深度" : runStrategy === "greedy" || runStrategy === "greedy-hff" ? " h" : " f"} ${+jobs.progress.search.f.toFixed(2)}`,
            )}
          </span>
        )}
      </p>
      {mode === "lifted" && (strategy === "astar-hlm" || strategy === "astar-lmcut") && (
        <p className="mt-1 max-w-3xl text-xs text-muted" data-lifted-landmarks>
          {t(
            "Lifted landmarks: no grounding pass over the whole domain. At each state, lifted matching instantiates only the actions the delete relaxation can reach from that state, and the landmark test (or LM-cut) runs on that local set. The heuristic values, and so the expansions, are the same as ground-first; the price is rebuilding the local actions at every state, which pays only when most ground actions are never relevant.",
            "提升式地标：不对整个领域做实例化。在每个状态，提升式匹配只实例化删除松弛能从该状态到达的动作，再在这个局部集合上做地标测试（或 LM-cut）。启发式值以及扩展次数与先实例化相同；代价是每个状态都要重建局部动作，只有在大部分基动作都无关时才划算。",
          )}
        </p>
      )}
      {shown && (
        <div className="mt-2 space-y-2 text-[13px]" data-schema-result>
          <div className="flex flex-wrap gap-2">
            <Metric label={t("plan length", "规划长度")} value={shown.plan ? shown.plan.length : "—"} tone={shown.plan ? "accent" : "err"} />
            {costs && shown.plan && <Metric label={t("plan cost", "规划代价")} value={planCost(shown.plan)} tone="accent" />}
            <Metric label={t("expanded", "扩展")} value={shown.expanded.toLocaleString()} />
            <Metric label={t("generated", "生成")} value={shown.generated.toLocaleString()} />
            <Metric label={t("max frontier", "最大前沿")} value={shown.maxFrontier.toLocaleString()} />
            <Metric label={t("time (this device)", "耗时（本设备）")} value={`${Math.round(shown.ms)} ms`} />
            {shown.mode === "ground" ? (
              <Metric label={t("applicability tests", "可执行性检查")} value={shown.work.toLocaleString()} />
            ) : (
              <>
                <Metric label={t("successor unifications", "后继合一次数")} value={shown.work.toLocaleString()} />
                {shown.strategy === "astar-hmax" && <Metric label={t("h_max unifications", "h_max 合一次数")} value={shown.heuristicWork.toLocaleString()} />}
                {shown.strategy === "astar-hlevel" && (
                  <>
                    <Metric label={t("level unifications", "层数合一次数")} value={shown.heuristicWork.toLocaleString()} />
                    <Metric label={t("level mutex checks", "层数互斥检查")} value={shown.mutexChecks.toLocaleString()} tone="warn" />
                  </>
                )}
                {(shown.strategy === "astar-hff" || shown.strategy === "greedy-hff") && <Metric label={t("h_FF unifications", "h_FF 合一次数")} value={shown.heuristicWork.toLocaleString()} />}
                {(shown.strategy === "astar-hlm" || shown.strategy === "astar-lmcut") && <Metric label={t("unifications for each state's relaxed actions", "每个状态松弛动作的合一次数")} value={shown.heuristicWork.toLocaleString()} />}
                <Metric label={t("ground actions ever built", "实际构建的基动作")} value={`${shown.instantiated} / ${totals.reachable}`} tone="accent" />
              </>
            )}
          </div>
          {shown.weight !== 1 && <WeightedCheck shown={shown} />}
          {shown.plan ? (
            <>
              <p className={shown.valid ? "text-solution" : "text-err"}>
                {shown.valid ? t("Replayed from the initial state: every action was applicable and every goal holds at the end.", "已从初始状态重放：每个动作都可执行，结束时所有目标都成立。") : t("Replay failed: the plan does not reach the goal.", "重放失败：规划未达成目标。")}{" "}
                {shown.strategy === "greedy" && t("Greedy goal-count search does not promise the shortest plan.", "贪心目标计数搜索不保证最短规划。")}
                {shown.strategy === "greedy-hff" && t("Greedy search on h_FF is how the FF planner finds plans quickly; it does not promise the shortest one.", "以 h_FF 做贪心搜索正是 FF 规划器快速找到规划的方式；它不保证最短。")}
                {shown.strategy === "astar-hff" && t("h_FF can overestimate, so A* with it may return a longer plan than BFS or A* with h_max would.", "h_FF 可能高估，所以用它的 A* 可能返回比 BFS 或 h_max 的 A* 更长的规划。")}{" "}
                {isFF(shown.strategy) && (shown.ffRule === "ff" ? t("Achievers chosen by: serves most open subgoals, then easiest.", "达成动作选择：服务最多未完成子目标，其次最容易。") : t("Achievers chosen by: first found.", "达成动作选择：最先找到的。"))}
              </p>
              <details className="border border-line" open={shown.plan.length <= 12}>
                <summary className="cursor-pointer px-2 py-1 font-mono text-[11px] text-muted">{t(`Plan (${shown.plan.length} actions)`, `规划（${shown.plan.length} 个动作）`)}</summary>
                <ol className="max-h-56 list-decimal overflow-auto py-1 pl-8 font-mono text-[11.5px]" tabIndex={0} aria-label={t("Plan from schemas", "由模式得到的规划")}>
                  {shown.plan.map((a, i) => (
                    <li key={i}>{a.name}</li>
                  ))}
                </ol>
              </details>
            </>
          ) : (
            <p className="text-warn" data-schema-noplan>
              {shown.truncated
                ? t(`Stopped after ${CAPS[shown.mode][shown.strategy].toLocaleString()} expansions without a plan. The state space grows exponentially with the number of objects; try greedy search or a smaller instance.`, `扩展 ${CAPS[shown.mode][shown.strategy].toLocaleString()} 次后停止，未找到规划。状态空间随对象数指数增长；试试贪心搜索或更小的实例。`)
                : t("The search space was exhausted: no plan exists.", "搜索空间已穷尽：不存在规划。")}
            </p>
          )}
        </div>
      )}
      <p className="mt-3 text-xs text-muted">
        {t(
          "Ground first builds the reachable ground actions once, then tests each of them at every expanded state (applicability tests = expanded × ground actions). Lifted never builds that list: at each expansion it matches the schemas' preconditions against the facts of that one state, so only actions applicable right now are created, and A* computes h_max by the same relaxed fixpoint over schemas, or the GraphPlan level by building a planning graph from schemas. Both heuristics, and reachability grounding under “new facts only”, match semi-naively: at each layer they only try substitutions that use a fact new to that layer, which gives the same result as re-matching everything. Mutex bookkeeping is not counted in the unifications, which is why the GraphPlan level can cost fewer unifications than h_max and still take longer. The two counts measure different units (a whole action test against one precondition–fact unification), so compare them as orders of magnitude. In this browser implementation lifted search usually does far fewer checks but takes longer per state, because it parses and joins facts afresh each time; it pays off when grounding itself is too large to build.",
          "先实例化：一次性构建可达基动作，然后在每个被扩展的状态对每个基动作做检查（可执行性检查 = 扩展数 × 基动作数）。提升式从不构建该列表：每次扩展时把模式的前提条件与当前这一个状态的事实匹配，只创建此刻可执行的动作；A* 也用同样基于模式的松弛不动点计算 h_max，或从模式构建规划图来计算 GraphPlan 层数。这两种启发式以及“只匹配新事实”下的可达性实例化都采用半朴素 (semi-naive) 匹配：每一层只尝试至少用到一个本层新事实的代换，结果与全部重新匹配相同。互斥关系的维护不计入合一次数，所以 GraphPlan 层数可能比 h_max 合一更少却耗时更长。两种计数的单位不同（一次是整个动作的检查，一次是一个前提条件与一个事实的合一），因此请按数量级比较。在这个浏览器实现中，提升式搜索通常检查次数少得多，但每个状态耗时更长，因为它每次都要重新解析并连接事实；当实例化本身大到无法构建时，它才划算。",
        )}
      </p>
    </Panel>
  );
}

/** Weighted A*: compares the run with plain A* and checks the w × optimal bound where it is guaranteed. */
function WeightedCheck({ shown }: { shown: RunResult }) {
  const { t } = useT();
  const b = shown.baseline;
  if (!b) return null;
  const admissible = shown.strategy !== "astar-hff";
  const len = shown.plan ? planCost(shown.plan) : null;
  const holds = len !== null && b.plan !== null ? boundHolds(len, b.plan, shown.weight) : null;
  return (
    <div className="space-y-1 border border-line p-2" data-weighted-check>
      <div className="flex flex-wrap gap-2">
        <Metric label={t(`w = ${shown.weight}: plan / expanded`, `w = ${shown.weight}：规划 / 扩展`)} value={`${len ?? "—"} / ${shown.expanded.toLocaleString()}`} tone="accent" />
        <Metric label={t("w = 1: plan / expanded", "w = 1：规划 / 扩展")} value={`${b.plan ?? "—"} / ${b.expanded.toLocaleString()}`} />
      </div>
      <p className="text-xs">
        {b.plan === null
          ? t("Plain A* found no plan within the cap, so there is nothing to compare with.", "普通 A* 在上限内未找到规划，因此无从比较。")
          : admissible
            ? holds
              ? t(`Bound holds: ${len} ≤ ${shown.weight} × ${b.plan} = ${+(shown.weight * b.plan).toFixed(2)}. With an admissible h, weighted A* (with re-opening) never returns a plan more than w times longer than a shortest one; plain A*'s plan here is a shortest one.`, `界成立：${len} ≤ ${shown.weight} × ${b.plan} = ${+(shown.weight * b.plan).toFixed(2)}。h 可采纳时，（允许重新打开的）加权 A* 返回的规划长度不超过最短规划的 w 倍；这里普通 A* 的规划就是最短的。`)
              : t("Bound violated: with an admissible heuristic this contradicts the theorem, so it would mean a bug in the planner.", "界被违反：在可采纳启发式下这与定理矛盾，说明规划器有错误。")
            : t(`h_FF is not admissible, so w × (plain A*'s length) is not a guarantee here; plain A* with h_FF is not guaranteed shortest either.`, `h_FF 不可采纳，因此这里 w ×（普通 A* 的长度）不是保证；用 h_FF 的普通 A* 本身也不保证最短。`)}
      </p>
    </div>
  );
}

/** The relaxation heuristics from the initial state, each with the work it took. */
/** Without a worker, above this many reachable ground actions the GraphPlan level (quadratic mutex tests per layer) waits for a click. */
const AUTO_LEVEL_LIMIT = 300;

type LevelInfo = { level: number; work: number; mutex: number; ms?: number };

function HeuristicsAtStart({ cfg, domain, groundActions }: { cfg: SchemaConfig; domain: Domain; groundActions: number }) {
  const { t } = useT();
  const jobs = usePlanJobs();
  const [wantLevel, setWantLevel] = useState(groundActions <= AUTO_LEVEL_LIMIT);
  const [workerLevel, setWorkerLevel] = useState<LevelInfo | null>(null);
  const h = useMemo(() => {
    const hm = { n: 0 };
    const ff = { n: 0 };
    const ff2 = { n: 0 };
    const hmax = liftedHmax(domain, domain.init, hm);
    const rp = liftedRelaxedPlan(domain, domain.init, ff);
    const rpFF = liftedRelaxedPlan(domain, domain.init, ff2, undefined, undefined, "ff");
    return { hmax, rp, rpFF, work: { hmax: hm.n, ff: ff.n } };
  }, [domain]);
  // Small domains: compute the level right here. Larger ones: in a worker when there is one, otherwise on request.
  const inline = groundActions <= AUTO_LEVEL_LIMIT;
  const syncLevel = useMemo<LevelInfo | null>(() => {
    if (!inline && (jobs.supported || !wantLevel)) return null;
    const lv = { n: 0 };
    const mx = { n: 0 };
    const level = liftedMutexLevel(domain, domain.init, lv, undefined, undefined, 30, mx);
    return { level, work: lv.n, mutex: mx.n };
  }, [domain, inline, jobs.supported, wantLevel]);
  const { run, supported } = jobs;
  useEffect(() => {
    if (inline || !supported) return;
    run({ kind: "level", cfg }).then(
      (r) => r.kind === "level" && setWorkerLevel(r),
      () => undefined,
    );
  }, [cfg, inline, supported, run]);
  const lvl = syncLevel ?? workerLevel;
  const fmt = (x: number) => (Number.isFinite(x) ? x : "∞");
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3 text-[13px]" data-heuristics-at-start>
      <div className="font-mono text-[11px] uppercase tracking-wider text-muted">{t("Relaxation heuristics from the initial state (computed from schemas)", "初始状态下的松弛启发式（由模式计算）")}</div>
      <div className="flex flex-wrap gap-2">
        <Metric label="h_max" value={fmt(h.hmax)} />
        {lvl ? (
          <Metric label={t("GraphPlan level", "GraphPlan 层数")} value={fmt(lvl.level)} />
        ) : jobs.busy === "level" ? (
          <span className="flex items-center gap-2 font-mono text-[11px] text-muted" aria-live="polite">
            {t(`GraphPlan level: computing in the background (${groundActions} ground actions)…`, `GraphPlan 层数：后台计算中（${groundActions} 个基动作）…`)}
            <button className={buttonClass} onClick={jobs.cancel}>
              {t("■ Stop", "■ 停止")}
            </button>
          </span>
        ) : (
          <button className={buttonClass} onClick={() => (supported ? run({ kind: "level", cfg }).then((r) => r.kind === "level" && setWorkerLevel(r), () => undefined) : setWantLevel(true))}>
            {t(`Compute the GraphPlan level (${groundActions} ground actions: mutex tests grow with their square)`, `计算 GraphPlan 层数（${groundActions} 个基动作：互斥检查随其平方增长）`)}
          </button>
        )}
        <Metric label={t("h_FF · first found", "h_FF · 最先找到")} value={fmt(h.rp.h)} tone="accent" />
        <Metric label={t("h_FF · serves most", "h_FF · 服务最多")} value={fmt(h.rpFF.h)} tone="accent" />
        <Metric label={t("h_max unifications", "h_max 合一")} value={h.work.hmax.toLocaleString()} />
        {lvl && <Metric label={t("level unifications + mutex checks", "层数合一 + 互斥检查")} value={`${lvl.work.toLocaleString()} + ${lvl.mutex.toLocaleString()}`} />}
        <Metric label={t("h_FF unifications", "h_FF 合一")} value={h.work.ff.toLocaleString()} />
      </div>
      {Number.isFinite(h.rp.h) && h.rp.h > 0 && (
        <div className="grid gap-2 md:grid-cols-2">
          {(
            [
              ["first", h.rp, t("first found", "最先找到")],
              ["ff", h.rpFF, t("serves most subgoals, then easiest", "服务最多子目标，其次最容易")],
            ] as const
          ).map(([rule, rp, label]) => (
            <details key={rule} className="border border-line">
              <summary className="cursor-pointer px-2 py-1 font-mono text-[11px] text-muted">{t(`Relaxed plan, achievers ${label} (${rp.h} actions)`, `松弛规划，达成动作：${label}（${rp.h} 个动作）`)}</summary>
              <ol className="max-h-48 list-none overflow-auto px-2 py-1 pl-2 font-mono text-[11.5px]" tabIndex={0} aria-label={t(`Relaxed plan (${label})`, `松弛规划（${label}）`)}>
                {rp.actions.map((a, i) => (
                  <li key={a.name}>
                    <span className="text-muted">{t(`layer ${rp.layers[i]}`, `第 ${rp.layers[i]} 层`)}</span> {a.name}
                  </li>
                ))}
              </ol>
            </details>
          ))}
        </div>
      )}
      <p className="text-xs text-muted">
        {t(
          "h_max is the layer by which every goal has appeared, and the GraphPlan level also waits until no two goals are mutex: both never overestimate. h_FF counts the actions of one relaxed plan (delete lists ignored), extracted backwards from the goals. With “first found”, each subgoal gets the first action that achieved it; two achievers chosen for different subgoals may each have made the other unnecessary, so h_FF can overestimate: reverse a tower of 4 blocks to see 5 when 4 moves suffice. “Serves most” is closer to what the FF planner does: among the actions that first achieved a subgoal it prefers one that also achieves other open subgoals at that layer, then the one whose preconditions appear earliest, and crosses off every subgoal it adds. On the tower it gives 4. It is still not admissible (finding the shortest relaxed plan is NP-hard), and it is not better everywhere: use the accuracy table below to check. Each unification tries one precondition against one fact; each mutex check tests one pair of actions or facts.",
          "h_max 是所有目标都已出现的层；GraphPlan 层数还要等到任意两个目标都不互斥：二者都不会高估。h_FF 计算一个松弛规划（忽略删除表）中的动作数，该规划从目标往回提取。“最先找到”为每个子目标选取最先达成它的动作；为不同子目标选出的两个达成动作可能各自都让对方变得多余，所以 h_FF 可能高估：翻转 4 块积木的塔，它给出 5，而 4 步就够。“服务最多”更接近 FF 规划器的做法：在最先达成某子目标的动作中，优先选也能达成该层其他未完成子目标的动作，其次选前提条件出现最早的，并划掉它添加的所有子目标。在这座塔上它给出 4。它仍不可采纳（求最短松弛规划是 NP 难的），也并非处处更好：用下面的准确度表来检验。每次合一是把一个前提条件与一个事实比较；每次互斥检查测试一对动作或一对事实。",
        )}
      </p>
    </div>
  );
}
