"use client";
import { NextPathStep } from "@/components/learning/LearningPaths";
import Link from "next/link";
import { Fade } from "@/components/layout/Fade";
import { useEffect, useMemo, useState } from "react";
import { useT, type Bi } from "@/hooks/useT";
import { MODULES, moduleById } from "@/data/modules";
import { COURSE_QUESTIONS } from "@/data/questions/bank";
import { QuestionCard } from "@/components/assessment/QuestionCard";
import { useProgress } from "@/store/progress";
import { useMastery, MASTERY_LABEL } from "@/labs/knowledge-map/KnowledgeMap";
import { mulberry32, hashSeed } from "@/lib/random/rng";
import { runSearch, euclidHeuristic, type SearchGraph } from "@/lib/algorithms/search";
import { Callout } from "@/components/learning/Section";
import { CONCEPTS, DEPENDENCIES } from "@/data/knowledge";

/* ---------------- Background: an A* agent genuinely searching a random graph ---------------- */

function makeGraph(seed: number): { graph: SearchGraph; start: string; goal: string } {
  const rng = mulberry32(seed);
  const nodes = Array.from({ length: 22 }, (_, i) => ({ id: `n${i}`, x: 40 + rng() * 920, y: 30 + rng() * 440 }));
  const edges: SearchGraph["edges"] = [];
  const seen = new Set<string>();
  for (const a of nodes) {
    const near = nodes
      .filter((b) => b !== a)
      .map((b) => ({ b, d: Math.hypot(a.x - b.x, a.y - b.y) }))
      .sort((p, q) => p.d - q.d)
      .slice(0, 3);
    for (const { b, d } of near) {
      const k = [a.id, b.id].sort().join("-");
      if (seen.has(k)) continue;
      seen.add(k);
      edges.push({ from: a.id, to: b.id, cost: Math.round(d) });
    }
  }
  const start = nodes.reduce((m, n) => (n.x < m.x ? n : m)).id;
  const goal = nodes.reduce((m, n) => (n.x > m.x ? n : m)).id;
  return { graph: { nodes, edges }, start, goal };
}

function AgentBackground() {
  const [seed, setSeed] = useState(1);
  const { graph, start, goal } = useMemo(() => makeGraph(seed), [seed]);
  const frames = useMemo(() => runSearch({ graph, start, goal, algorithm: "astar", heuristic: euclidHeuristic(graph, goal), mode: "graph" }), [graph, start, goal]);
  const [i, setI] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setI(frames.length - 1);
      return;
    }
    const id = setInterval(() => {
      setI((x) => {
        if (x >= frames.length + 6) {
          setSeed((s) => s + 1);
          return 0;
        }
        return x + 1;
      });
    }, 650);
    return () => clearInterval(id);
  }, [frames.length]);
  const f = frames[Math.min(i, frames.length - 1)];
  const st = f.state;
  const pos = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));
  const solution = new Set(st.solution ?? []);
  const cur = st.current?.node ?? start;
  return (
    <svg viewBox="0 0 1000 500" className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.35]" aria-hidden preserveAspectRatio="xMidYMid slice">
      {graph.edges.map((e) => {
        const a = pos[e.from],
          b = pos[e.to];
        const onPath = solution.has(e.from) && solution.has(e.to);
        return <line key={e.from + e.to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={onPath ? "var(--solution)" : "var(--border)"} strokeWidth={onPath ? 2 : 1} />;
      })}
      {graph.nodes.map((n) => {
        const explored = n.id in st.explored;
        const inFrontier = st.frontier.some((x) => x.node === n.id);
        const fill = solution.has(n.id) ? "var(--solution)" : n.id === cur ? "var(--current)" : explored ? "var(--explored)" : inFrontier ? "var(--frontier)" : "var(--unvisited)";
        return <circle key={n.id} cx={n.x} cy={n.y} r={n.id === goal || n.id === start ? 7 : 5} fill={fill} style={{ transition: "fill 400ms" }} />;
      })}
      <circle cx={pos[cur].x} cy={pos[cur].y} r={12} fill="none" stroke="var(--current)" strokeWidth={1.5} style={{ transition: "cx 500ms ease, cy 500ms ease" }} />
    </svg>
  );
}

/* ---------------- Agent architecture diagram ---------------- */

const ARCH: { id: string; label: Bi; modules: string[]; note: Bi }[] = [
  { id: "environment", label: { en: "Environment", zh: "环境" }, modules: ["agents", "mdp"], note: { en: "What the agent acts in: observable or not, deterministic or not, static or not.", zh: "智能体所处的世界：是否可观测、是否确定、是否静态。" } },
  { id: "perception", label: { en: "Perception", zh: "感知" }, modules: ["agents", "bayesian"], note: { en: "Percepts are partial and noisy; probability turns them into evidence.", zh: "感知是部分且有噪声的；概率把它们变成证据。" } },
  { id: "representation", label: { en: "Internal Representation", zh: "内部表示" }, modules: ["logic", "constraints", "bayesian"], note: { en: "States, facts, constraints and beliefs: the form knowledge takes inside the agent.", zh: "状态、事实、约束与信念：知识在智能体内部的形式。" } },
  { id: "reasoning", label: { en: "Reasoning", zh: "推理" }, modules: ["search", "planning", "bayesian", "logic"], note: { en: "Deriving what follows: search, planning, inference.", zh: "推出结论：搜索、规划、推断。" } },
  { id: "decision", label: { en: "Decision", zh: "决策" }, modules: ["decision", "mdp", "multi-agent"], note: { en: "Choosing among actions by expected utility, now or over time, alone or with others.", zh: "按期望效用在动作中选择：当下或长期、单独或与他人一起。" } },
  { id: "action", label: { en: "Action", zh: "行动" }, modules: ["agents", "planning"], note: { en: "Actions change the environment, closing the loop.", zh: "行动改变环境，闭合循环。" } },
];
const SIDE: { id: string; label: Bi; modules: string[]; note: Bi }[] = [
  { id: "learning", label: { en: "Feedback → Learning", zh: "反馈 → 学习" }, modules: ["reinforcement"], note: { en: "Rewards from the environment improve future decisions without a known model.", zh: "来自环境的奖励在没有已知模型时改进未来决策。" } },
  { id: "meta", label: { en: "Meta-Reasoning → Strategy Evaluation", zh: "元推理 → 策略评估" }, modules: ["meta-reasoning"], note: { en: "Watching the reasoning process itself: is this strategy still worth its cost?", zh: "观察推理过程本身：这个策略是否仍值得其代价？" } },
];

function Architecture() {
  const { tb, t } = useT();
  const [sel, setSel] = useState("reasoning");
  const all = [...ARCH, ...SIDE];
  const s = all.find((x) => x.id === sel)!;
  const node = (x: (typeof all)[number], cls = "") => (
    <button key={x.id} onClick={() => setSel(x.id)} className={`w-full border px-3 py-1.5 text-left font-mono text-[12.5px] transition-colors ${sel === x.id ? "border-accent bg-accent/10 text-accent" : "border-line bg-surface text-fg hover:border-accent-2"} ${cls}`} aria-pressed={sel === x.id}>
      {tb(x.label)}
    </button>
  );
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
      <div className="relative">
        <div className="space-y-0">
          {ARCH.map((x, i) => (
            <div key={x.id}>
              {node(x)}
              <div className="py-0.5 text-center font-mono text-[11px] text-muted">{i < ARCH.length - 1 ? "↓" : t("↺ back to Environment", "↺ 回到环境")}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 space-y-1.5 border-t border-line pt-2">{SIDE.map((x) => node(x, "border-dashed"))}</div>
      </div>
      <Fade k={sel} className="border border-line bg-surface p-4">
        <div className="font-mono text-[10px] uppercase tracking-widest text-muted">{t("component", "组件")}</div>
        <div className="font-serif text-xl text-fg">{tb(s.label)}</div>
        <p className="mt-1 text-sm text-fg/90">{tb(s.note)}</p>
        <div className="mt-3 font-mono text-[10px] uppercase tracking-widest text-muted">{t("laboratories", "实验室")}</div>
        <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {s.modules.map((m) => {
            const mod = moduleById(m)!;
            return (
              <Link key={m} href={mod.href} className="block border border-line p-2 hover:border-accent">
                <div className="font-mono text-[12.5px] text-accent">{tb(mod.title)} →</div>
                <div className="text-xs text-muted">{tb(mod.blurb)}</div>
              </Link>
            );
          })}
        </div>
      </Fade>
    </div>
  );
}

/* ---------------- Daily content ---------------- */

const FEATURED: { href: string; title: Bi; desc: Bi }[] = [
  { href: "/search", title: { en: "Misleading Heuristic", zh: "误导性启发式" }, desc: { en: "Watch greedy best-first search commit to a beautiful-looking wrong path, then compare with A* on the same graph.", zh: "观察贪心最佳优先搜索如何坚定地走上看似漂亮的错误路径，再在同一张图上与 A* 比较。" } },
  { href: "/bayesian", title: { en: "Explaining Away", zh: "解释消除" }, desc: { en: "Observe the alarm, then learn there was an earthquake. Why does P(Burglary) drop?", zh: "观察到警报，然后得知发生了地震。为什么 P(Burglary) 下降？" } },
  { href: "/mdp", title: { en: "Discount Factor Sensitivity", zh: "折扣因子敏感性" }, desc: { en: "Slide γ and watch the optimal policy flip from the small near reward to the large distant one.", zh: "拖动 γ，观察最优策略如何从近处的小奖励翻转到远处的大奖励。" } },
  { href: "/constraints", title: { en: "Constraints as Computational Resources", zh: "约束作为计算资源" }, desc: { en: "Add constraints and count how the space of candidate solutions collapses.", zh: "添加约束，统计候选解空间如何坍缩。" } },
  { href: "/meta-reasoning", title: { en: "When Should an Agent Change Its Mind?", zh: "智能体何时应改变主意？" }, desc: { en: "Three agents, identical worlds, 30+ seeds. Does monitoring pay for itself?", zh: "三个智能体，相同世界，30+ 个种子。监控能否收回其成本？" } },
  { href: "/reinforcement", title: { en: "Exploration vs Exploitation", zh: "探索与利用" }, desc: { en: "Greedy, ε-greedy and UCB on the same bandit: who regrets least?", zh: "在同一老虎机上比较贪心、ε-贪心与 UCB：谁的遗憾最小？" } },
];

const RESEARCH_QUESTIONS: Bi[] = [
  { en: "How can an agent recognize that its current search direction may be fundamentally wrong?", zh: "智能体如何意识到当前搜索方向可能根本错了？" },
  { en: "When is a cheap but inadmissible heuristic preferable to an expensive admissible one?", zh: "什么时候廉价但不可采纳的启发式优于昂贵但可采纳的启发式？" },
  { en: "Can an agent learn which constraints to add so that a problem becomes tractable?", zh: "智能体能否学会添加哪些约束使问题变得可解？" },
  { en: "How should an agent decide how much computation an observation deserves?", zh: "智能体应如何决定一个观测值得多少计算？" },
  { en: "What is the right discount factor for an agent whose lifetime is unknown?", zh: "对于寿命未知的智能体，合适的折扣因子是多少？" },
  { en: "Does knowing the structure of a Bayesian network help an agent decide what to observe next?", zh: "了解贝叶斯网络的结构能否帮助智能体决定下一步观察什么？" },
  { en: "When does cooperation emerge between self-interested learning agents?", zh: "自利的学习智能体之间何时会产生合作？" },
];

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function HomePage() {
  const { t, tb } = useT();
  const lastVisited = useProgress((s) => s.lastVisited);
  const questions = useProgress((s) => s.questions);
  const mastery = useMastery();
  // date-dependent content is chosen after mount so server and client markup agree
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => setDay(todayKey()), []);
  const h = day ? hashSeed(day) : 0;
  const featured = FEATURED[h % FEATURED.length];
  const rq = RESEARCH_QUESTIONS[(h >>> 3) % RESEARCH_QUESTIONS.length];
  const challenge = COURSE_QUESTIONS[(h >>> 5) % COURSE_QUESTIONS.length];
  const last = lastVisited ? moduleById(lastVisited) : null;
  const assessed = MODULES.filter((m) => m.assessed);
  const attempted = Object.values(questions).reduce((a, q) => a + q.attempts, 0);
  const correct = Object.values(questions).reduce((a, q) => a + q.correct, 0);
  const due = Object.values(questions).filter((q) => q.due <= Date.now()).length;

  return (
    <div className="-mx-4 -mt-6 sm:-mx-8">
      <section className="relative overflow-hidden border-b border-line px-4 py-16 sm:px-8 md:py-24">
        <AgentBackground />
        <div className="relative max-w-3xl">
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.25em] text-accent-2">{t("An interactive laboratory for UBC AI 322 · Foundations of Artificial Intelligence", "UBC AI 322 · 人工智能基础 的交互式实验室")}</div>
          <h1 className="font-serif text-4xl leading-tight text-fg md:text-5xl">{t("How does intelligence emerge from computation?", "智能如何从计算中涌现？")}</h1>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-fg/85">{t("Explore how intelligent systems represent knowledge, reason under uncertainty, make decisions, learn from experience, and reconsider their own strategies.", "探索智能系统如何表示知识、在不确定性下推理、做出决策、从经验中学习，并重新审视自己的策略。")}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href={last?.href ?? "/agents"} className="border border-accent bg-accent/10 px-4 py-2 font-mono text-sm text-accent hover:bg-accent/20">
              {last ? t(`Continue: ${last.title.en} →`, `继续：${last.title.zh} →`) : t("Start with Intelligent Agents →", "从智能体开始 →")}
            </Link>
            <Link href="/search" className="border border-line px-4 py-2 font-mono text-sm text-fg hover:border-accent">
              {t("Open the Search Laboratory", "打开搜索实验室")}
            </Link>
          </div>
          <p className="mt-4 font-mono text-[10.5px] text-muted">{t("Background: a real A* search on a randomly generated graph (amber = expanding, blue = frontier, green = explored / solution).", "背景：在随机生成的图上真实运行的 A* 搜索（琥珀 = 正在扩展，蓝 = 前沿，绿 = 已探索/解）。")}</p>
        </div>
      </section>

      <div className="space-y-12 px-4 py-10 sm:px-8">
        <section>
          <h2 className="mb-1 font-serif text-2xl">{t("The architecture of an intelligent agent", "智能体的架构")}</h2>
          <p className="mb-4 text-sm text-muted">{t("Each component of the loop is studied in one or more laboratories. Select a component.", "循环的每个组件都在一个或多个实验室中研究。选择一个组件。")}</p>
          <Architecture />
        </section>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Card title={t("Continue learning", "继续学习")}>
            {last ? (
              <Link href={last.href} className="block hover:text-accent">
                <div className="font-mono text-accent">{tb(last.title)} →</div>
                <div className="text-xs text-muted">{tb(last.blurb)}</div>
              </Link>
            ) : (
              <p className="text-sm text-muted">{t("You haven't opened a laboratory yet. Intelligent Agents is a natural first stop; Search is the most complete.", "你还没有打开任何实验室。智能体是自然的起点；搜索实验室最完整。")}</p>
            )}
          </Card>
          <Card title={t("Featured experiment", "精选实验")}>
            {day ? (
              <Link href={featured.href} className="block hover:text-accent">
                <div className="font-mono text-accent">{tb(featured.title)} →</div>
                <div className="text-xs text-muted">{tb(featured.desc)}</div>
              </Link>
            ) : (
              <div className="h-10" />
            )}
          </Card>
          <Card title={t("Next step on a learning path", "学习路径的下一步")}>
            <NextPathStep />
          </Card>
          <Card title={t("Course knowledge map", "课程知识图谱")}>
            <Link href="/knowledge-map" className="block hover:text-accent">
              <div className="font-mono text-accent">{t(`${CONCEPTS.length} concepts, ${DEPENDENCIES.length} prerequisite links →`, `${CONCEPTS.length} 个概念、${DEPENDENCIES.length} 条先修关系 →`)}</div>
              <div className="text-xs text-muted">{t("See how state representation, probability and utility flow into search, Bayesian networks, MDPs and learning.", "看看状态表示、概率与效用如何流向搜索、贝叶斯网络、MDP 与学习。")}</div>
            </Link>
          </Card>
        </section>

        <section>
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-2xl">{t("Learning progress", "学习进度")}</h2>
            <div className="font-mono text-xs text-muted">
              {t("questions answered", "已答题")} {attempted} · {t("accuracy", "准确率")} {attempted ? `${Math.round((correct / attempted) * 100)}%` : "—"} · {t("due for review", "待复习")} {due} ·{" "}
              <Link href="/exam#progress" className="text-accent underline">
                {t("progress details & export", "进度详情与导出")}
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {assessed.map((m) => {
              const lvl = mastery(m.id);
              const idx = ["none", "seen", "understood", "practiced", "mastered"].indexOf(lvl);
              return (
                <Link key={m.id} href={m.href} className="border border-line bg-surface p-2 hover:border-accent">
                  <div className="truncate font-mono text-[12px]">{tb(m.title)}</div>
                  <div className="mt-1 flex gap-0.5" aria-label={tb(MASTERY_LABEL[lvl])}>
                    {[1, 2, 3, 4].map((k) => (
                      <span key={k} className={`h-1.5 flex-1 ${k <= idx ? "bg-accent" : "bg-line"}`} />
                    ))}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-muted">{tb(MASTERY_LABEL[lvl])}</div>
                </Link>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted">{t("Seen → Understood (ran an experiment) → Practiced (answered questions) → Demonstrated mastery (≥ 3 correct, ≥ 80% accuracy). Time spent is never counted as mastery.", "已浏览 → 已理解（运行实验）→ 已练习（答题）→ 已掌握（≥ 3 题答对且准确率 ≥ 80%）。花费的时间从不计为掌握。")}</p>
        </section>

        <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <h2 className="mb-2 font-serif text-2xl">{t("Daily challenge", "每日挑战")}</h2>
            {day ? <QuestionCard key={challenge.id} q={challenge} /> : <div className="h-40 border border-line" />}
          </div>
          <div>
            <h2 className="mb-2 font-serif text-2xl">{t("Research question of the day", "今日研究问题")}</h2>
            <div className="border border-line bg-surface p-4">
              <p className="font-serif text-lg leading-snug text-fg">{day ? tb(rq) : ""}</p>
              <p className="mt-3 text-xs text-muted">{t("An open question for reflection, not settled course content. Try framing it as a testable hypothesis in your Experiment Notebook.", "供思考的开放问题，并非定论性的课程内容。试着在实验笔记本中把它表述为可检验的假设。")}</p>
              <Link href="/notebook" className="mt-2 inline-block font-mono text-xs text-accent underline">
                {t("Open the notebook →", "打开笔记本 →")}
              </Link>
            </div>
          </div>
        </section>

        <Callout kind="note" title={t("About this site", "关于本站")}>{t("This is an independent learning resource. Practice questions are original and are not official UBC examination questions; topic coverage for the current AI 322 offering is pending instructor syllabus confirmation (see Resources).", "这是一个独立的学习资源。练习题为原创，并非 UBC 官方考题；当前 AI 322 开课的主题覆盖范围有待教师教学大纲确认（参见资源页）。")}</Callout>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-line bg-surface p-4">
      <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-muted">{title}</div>
      {children}
    </div>
  );
}
