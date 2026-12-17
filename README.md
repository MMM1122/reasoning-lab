# The Reasoning Lab

**An interactive laboratory for the foundations of artificial intelligence.**

The Reasoning Lab is an educational website for learning the material of UBC AI 322 (Foundations of Artificial Intelligence) by manipulating algorithms rather than reading about them. Every laboratory runs real algorithms in the browser: you edit the environment, step through execution, inspect the internal state, predict outcomes before they are revealed, and save experiments to a local research notebook.

> This is an independent learning resource. Practice questions are original and are **not** official UBC examination questions. Topic alignment with the official course description is documented in `src/data/course-alignment.json` and on the `/resources` page; specific coverage of any offering is pending the instructor's syllabus.

## Laboratories

| Route | Laboratory | What runs |
| --- | --- | --- |
| `/` | Home | Agent architecture diagram, progress, daily challenge, live A* search in the background |
| `/agents` | Intelligent Agents | Simple reflex, model-based, goal-based and utility-based agents in an editable grid; observability, stochasticity and dynamics toggles |
| `/search` | Search | BFS, DFS, UCS, Greedy, A* on an editable graph and grid; tree vs graph search; A* reopening; heuristic admissibility/consistency checks; side-by-side comparison; 7 presets |
| `/constraints` | Constraint Satisfaction | Backtracking, forward checking, AC-3, MRV, degree, LCV on map colouring, N-Queens and course scheduling; min-conflicts local search with random walk; constraint toggles; "Constraints as Computational Resources" |
| `/logic` | Logic | Expression parser, expression trees, truth tables, satisfiability, validity, equivalence, entailment, Horn-clause forward chaining with justifications |
| `/planning` | Planning | STRIPS Blocks World editor, forward BFS, greedy, regression (backward) and A* planning with the planning-graph heuristic h_max or the GraphPlan mutex level; GraphPlan (action and fact mutexes, layer explorer, backward extraction with memoised nogoods, parallel plans); partial-order planning (causal links, threats, promotion/demotion, plan graph and every valid linearization) as a contrast, and a lifted version over schemas (codesignation by unification, separation constraints, variables grounded only at the end); lifted GraphPlan (action layers matched from schemas, checked layer by layer against ground GraphPlan, with both costs); a live relaxed planning graph, plan playback, manual planner showing plan-length penalties and dead ends; typed action schemas for larger domains (Blocks World up to 10 blocks, a two-handed robot with up to 12 balls, trucks on a road ring) with untyped, typed and reachability-based grounding counts, and planning either over the reachable ground actions or lifted (schemas matched against each state, lifted h_max or the lifted GraphPlan level for A*, and h_FF for greedy or A* search, with a choice of how h_FF picks achievers), with h_max, the GraphPlan level and both h_FF variants compared at the initial state, each with its unifications and mutex checks; weighted A* (f = g + w·h) with a check of the w × optimal bound against plain A*; an accuracy table that measures h_max, the GraphPlan level, h⁺ (shortest relaxed plan), the landmark count, uniform and optimal (LP) landmark cost partitioning and the landmark hitting set, h_add and both h_FF variants against the true remaining cost, along an optimal plan or on seeded random-walk states (scatter of h against h*), and saves to the notebook (per state, or one row per heuristic for learner questions); landmarks of the relaxation marked on the relaxed planning graph; A* with the optimal landmark cost partitioning (ground-first); an "explain this state" view showing each goal's layer and h_add cost, both relaxed plans, a shortest relaxed plan, and the landmarks with their cost shares and hitting set; all schema planning runs in a background Web Worker with live progress and a Stop button |
| `/bayesian` | Bayesian Universe | Network editor with cycle rejection, CPT editing, enumeration, variable elimination (factors shown), rejection sampling, likelihood weighting, Gibbs sampling with convergence charts, d-separation, base-rate visualisation with 1,000 individuals |
| `/decision` | Decision Theory | Decision tables, expected value / utility, risk attitudes, certainty equivalents, decision trees, EVPI, sensitivity analysis |
| `/mdp` | Markov Decision Processes | Gridworld editor, value iteration, policy evaluation, policy iteration, Bellman update detail, convergence curves |
| `/reinforcement` | Reinforcement Learning | Greedy / ε-greedy / UCB bandits with regret; tabular Q-learning with learning curves and comparison against value iteration |
| `/multi-agent` | Multi-Agent Systems | Payoff matrix editor with best responses, dominant strategies, pure Nash equilibria, Pareto efficiency; mixed-strategy equilibria by support enumeration with the indifference derivation; minimax and alpha-beta trees; repeated Prisoner's Dilemma tournament |
| `/meta-reasoning` | Meta-Reasoning Lab | Exploratory sandbox: fixed, locally adaptive and meta-reasoning agents on identical seeded worlds; batch runs over ≥ 30 seeds with CSV export; one- and two-factor parameter sweeps (line charts and meta − fixed heatmaps) |
| `/exam` | Exam Laboratory | 99 original questions (30 of them step-by-step algorithm traces and calculations); topic, mixed, timed, "When does this algorithm fail?", adaptive (weakest areas first, with the reason for each pick), spaced review, incorrect-question notebook; learner-written questions whose answer can be computed from a saved experiment (a number, the row that is best on a column for multiple choice, or a threshold comparison for true/false), with a link back to reopen it; after a wrong answer, the learning-path experiment that revisits the idea, opened on the matching preset, which the learner can change (the choice is remembered, and used for similar questions when the keywords cannot decide); progress panel with export/import/reset |
| `/notebook` | Experiment Notebook | Saved experiments with research fields; reopen in the originating lab; read-only share links (the experiment, and optionally a question linked to it, encoded after the # so nothing is uploaded, and compressed when that makes the link shorter; up to 40 experiments, with their linked questions, can go in one link; a recipient can try a shared question in place, without anything being recorded) that another browser can open and copy; learner-written practice questions that join the Exam Lab and its spaced review; JSON import/export, CSV and Markdown export |
| `/knowledge-map` | Knowledge Map | Dependency view and conceptual-relationship view with per-concept progress; seven guided learning paths that string experiments, practice and mastery checks across labs and tick each step from recorded evidence; a "Revisit after mistakes" list ranks experiments by recently missed questions |
| `/resources` | Resources | Verified references and course alignment table |

Every module page follows the same structure: Motivation, Representation, Mathematical Foundations, Interactive Experiment, Algorithm Explorer, Predict Before Running, Failure Analysis, Practice, Research Extension.

## Technology

- Next.js 16 (App Router, fully static export of every route), React 19, TypeScript
- Tailwind CSS 4 (design tokens in `src/app/globals.css`; dark and light themes)
- SVG for all visualisations, KaTeX for mathematics, Recharts for experimental results
- Zustand with LocalStorage persistence (settings, progress, notebook)
- Motion for small transitions (toasts, prediction reveals, view switches); reduced-motion settings are respected
- Vitest for algorithm tests, Playwright for end-to-end browser tests
- No backend, no database, no authentication, no paid APIs. All randomness is seeded (`src/lib/random/rng.ts`, mulberry32) so experiments are reproducible.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

Quality checks:

```bash
npm test           # Vitest: algorithm and content tests
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint (eslint-config-next)
npm run build      # production build
npm run e2e        # Playwright end-to-end tests against the production build (run after npm run build)
```

The end-to-end tests start `next start` on port 3100. If Chromium is not installed, run `npx playwright install chromium` first, or set `PW_CHROMIUM_PATH` to an existing Chromium binary.

## Deploying to Vercel

1. Push the repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Keep the detected framework preset (**Next.js**), build command `next build` and the default output settings. No environment variables are needed.
4. Deploy. Every route is prerendered as static content, so the site can also be served from any static host that supports Next.js output.

Command line alternative: `npx vercel` (preview) and `npx vercel --prod`.

## Architecture

```text
src/
├── app/                  routes (each page.tsx renders a client lab component)
├── components/
│   ├── layout/           shell, navigation, providers, toasts, easter eggs
│   ├── home/             homepage
│   ├── learning/         section structure, callouts, predict-before-running
│   ├── mathematics/      KaTeX equation + symbol tables
│   ├── simulation/       playback controls, pseudocode, state panels
│   └── assessment/       question cards and practice blocks
├── labs/<module>/        interactive laboratories and module pages
├── lib/
│   ├── algorithms/       pure, UI-independent algorithm implementations
│   ├── simulation/       SimulationFrame / SimulationEngine types
│   ├── statistics/       means, confidence intervals, CSV
│   ├── random/           seeded RNG
│   └── persistence/      downloads
├── data/                 modules, presets, question bank, knowledge graph, course-alignment.json
├── hooks/                useT (i18n), usePlayer (frame playback), useLab (save/export/progress)
├── store/                settings, progress, notebook, easter eggs, toasts
└── tests/                Vitest suites
```

Algorithms never depend on React. Each algorithm returns immutable frames (`SimulationFrame<T>`: step, state, active pseudocode line, explanation, metrics). The UI only replays frames with `usePlayer`, which provides play, pause, step forward, step backward, run to end, reset and speed. Nothing on screen is a pre-animated path: every highlighted node, value and policy arrow comes from an algorithm run.

## Bilingual interface

The header toggles English and Simplified Chinese. Chinese text keeps English technical terms in parentheses, e.g. 可采纳启发式 (admissible heuristic). Strings live next to the components that use them (`t(en, zh)`).

## Content standards

Callouts label every claim as (A) established textbook knowledge, (B) explanation derived from it, (C) educational example, or (D) speculative research extension. The Meta-Reasoning Lab is labelled as an exploratory sandbox throughout and is designed so that meta-reasoning can perform worse than the fixed strategy when evaluation or switching overhead is high.

## References

1. D. L. Poole and A. K. Mackworth, *Artificial Intelligence: Foundations of Computational Agents*, 3rd ed., Cambridge University Press, 2023. https://artint.info/3e/html/ArtInt3e.html
2. AISpace2 interactive notebooks. https://aispace2.github.io/AISpace2/index.html
3. CPSC 322 — Introduction to AI (D. Poole, September–December 2020). https://www.cs.ubc.ca/~poole/cs322/2020/
4. UBC Vancouver Academic Calendar, AI_V course descriptions. https://vancouver.calendar.ubc.ca/course-descriptions/subject/aiv

Links were checked on 16 December 2026. All explanations, examples and questions on this site are original.

## Implementation report

### Completed
- All 16 routes, navigation in four categories, dark and light themes, English / Simplified Chinese toggle, responsive layout with a mobile drawer.
- Shared simulation framework (immutable frames, playback controls, pseudocode highlighting, save to notebook, JSON export) used by the search, CSP, MDP, logic, planning, agent and meta-reasoning labs.
- Flagship labs (Search, CSP, Bayesian Universe, MDP) with editors, presets, algorithm explorers, predictions, failure analysis and practice.
- Compact but complete labs for Agents, Logic, Planning, Decision Theory, Reinforcement Learning and Multi-Agent Systems.
- Meta-reasoning sandbox with three agents, explicit overhead accounting, global/local attention view, batch experiments (30–200 seeds), confidence intervals, paired comparison, CSV export and research prompts.
- Exam Lab (99 questions, ≥ 6 per assessed module, 19 "When does it fail?" questions), Leitner spaced repetition, confidence calibration, misconception tracking; questions learners write themselves (practised and reviewed like the built-in ones, but not counted as demonstrated mastery); Knowledge Map; Notebook with reopen; progress with Seen / Understood / Practiced / Demonstrated mastery, export, import and reset.
- Guided learning paths (search, constraints, uncertainty, sequential decisions, representation, games, research): each step is a visit, a saved or exported experiment, practice, or demonstrated mastery, and is ticked only from what progress has recorded. The home page shows the next step, or the experiment to revisit when recent answers were wrong (confident mistakes weigh double; a question stops counting once answered correctly).
- Learner-written questions can be linked to a saved notebook experiment. Numeric answers come from its result rows (mean, sum, min, max, first or last of a column, optionally filtered) or from a number in its results text; multiple-choice answers name the row with the lowest or highest value of a column (ties are refused); true/false answers compare a combined column with a threshold. The search lab now saves one result row per algorithm so comparisons can be used this way. the Exam Lab shows where the answer comes from, warns if the stored answer no longer matches, and reopens the experiment in its lab.
- Action schemas with typed parameters and reachability-based grounding (the relaxed fixpoint computed over schemas), with static-predicate detection and per-schema counts; a lifted forward planner (BFS, greedy, A* with lifted h_max) that never grounds the domain and reports how many ground actions it actually built; the forward planners use a binary-heap frontier so larger problems stay responsive.
- Remedies open the lab on the preset the missed question is about (`?preset=` for the search, constraints, Bayesian, MDP and planning labs), chosen by keywords; the "Revisit" list links to the preset most of the missed questions point to. The learner can pick another preset (or the lab's default) under the card. A choice for a question always wins for that question; a choice made where the keywords tie or match nothing also becomes the step's default for other such questions. Choices are stored locally (`rl-remedy-prefs`), exported and imported with progress, and cleared by the progress reset.
- Share links: a notebook entry (and a learner question linked to it), or a selection of up to 40 entries with all their linked questions ("Share several…"), is encoded as base64url JSON in the URL fragment, compressed with raw DEFLATE (the browser's CompressionStream, `z.` prefix) whenever that is shorter; links made before compression still open, and a compressed link is refused if it would inflate past 4 MB, validated on open (module, field types, result rows, question structure, size limit) and shown read-only until the recipient adds a copy, which re-links the question to the new entry.
- Semi-naive matching: reachability grounding, lifted h_max and lifted GraphPlan can match only the substitutions that use at least one fact new to the layer (precondition i is the first to use a new row; earlier preconditions use old rows only), with results identical to re-matching everything. The schema panel shows both grounding counts, and the lifted GraphPlan panel shows both per layer; a layer that adds no facts costs nothing.
- The FF heuristic, ground and lifted: a relaxed plan extracted backwards from each subgoal's first achiever, offered for greedy best-first and A* search. It is not admissible: reversing a tower of 4 blocks gives h_FF = 5 for a 4-move problem, and A* with h_FF returns 12 actions where 11 suffice on a 6-location road network; both are tests, and the first is question planning-15.
- A second achiever rule for h_FF, closer to the FF planner: among the actions that first achieved a subgoal, prefer one that also achieves other open subgoals at that layer, then the easiest (smallest sum of precondition levels), then the smallest name, so ground and lifted agree. It removes every overestimate along the optimal plan for towers of 4 and 5 blocks (tower of 4: h_FF 4 instead of 5), but on the 6-location road network it still overestimates 6 of 12 states and A* with it returns 14 actions instead of 12 (question planning-16). The planner lets the learner pick the rule.
- Heuristic accuracy along an optimal plan: A* with h_max finds a shortest plan, each state's true remaining cost h* is read off it (every suffix of a shortest plan is shortest), and h_max, the GraphPlan level and both h_FF variants are evaluated at every state. The panel shows overestimates, the worst one, exact hits and the mean absolute error per heuristic, a step chart, and the per-state table, which saves to the notebook as result rows (so learner questions can be linked to it).
- h⁺ and the true h_add: `src/lib/algorithms/relaxedHeuristics.ts` computes h_add by its cost equations (the relaxed planning graph's h_add, previously the sum of the goals' layers, now uses it) and h⁺ by A* over relaxed fact sets guided by h_max, restricted to relevant facts, with a cap (capped states show as —). Along the road network's optimal plan h⁺ equals h* at every state while h_FF overestimates, so the error there comes from greedy extraction, not from the relaxation.
- Weighted A* for every A* strategy (ground and lifted): a w slider from 1 to 5; each weighted run is repeated with w = 1 in the worker, and the panel checks the bound (only claimed for the admissible heuristics). On road 6/2/3, w = 3 keeps the 11-action plan with 159 expansions instead of 814; on road 8/2/3, w = 5 expands more than w = 3 (339 vs 186) and returns 16 actions (question planning-17).
- Landmarks of the delete relaxation (`src/lib/algorithms/landmarks.ts`): a fact is a landmark iff removing every action that adds it makes the goals unreachable even with deletes ignored. The relaxed planning graph marks them (◆, dashed amber) with their achievers; the landmark count (not admissible: 7 for the 4-move tower) and the smallest hitting set of the landmarks' achiever sets (admissible, ≤ h⁺; 4 on the tower) join the accuracy table. On the road network only the goals are landmarks, so both stay weak there.
- Landmark cost partitioning: each action's cost 1 is shared among the landmarks it can achieve, uniformly or by a small simplex LP (`src/lib/algorithms/lp.ts`, Bland's rule), maximising the sum; uniform ≤ optimal ≤ hitting set ≤ h⁺, rounded up. On the tower of 4 the uniform split gives 3.5 → 4 and the optimal 4. A* with the optimal partitioning is a planner strategy (ground-first only, because the landmark test removes ground actions); it returns shortest plans, expands 6 states instead of 12 on Package Delivery but more than h_max on road 6/2/3.
- Explain this state: clicking a state number in the accuracy table computes, in its own worker, everything behind that row's values; a test checks every number against the row.
- Live progress for background plan searches: every 50 expansions the planner reports the expansions used of the cap, the frontier size and the f (or depth, or h) being expanded; the panel shows a bar.
- The accuracy panel also saves one row per heuristic (name, admissible, overestimates, worst overestimate, exact, mean error), so a learner question can name the best or worst heuristic with the existing argbest source; question planning-18 is the built-in example (h_add's +8 on the tower of 4).
- Accuracy on sampled states: distinct states from seeded random walks (lifted successors), each solved by A* with h_max in the worker with live progress; dead ends, unsolved states and repeats are counted separately.
- Schema planning, the GraphPlan level at the start state and the accuracy measurement run in a Web Worker (one per panel, terminated by Stop or by a new job), so long searches no longer freeze the page; without workers they fall back to the main thread with the old limits.
- Mutex checks are counted (pairs of preconditions, actions and facts tested while building a planning graph), so the GraphPlan level's cost shows next to its unifications; those tests grow with the square of the layer size, so above 300 reachable ground actions the level at the start state is computed in the background worker (or on request, and its A* disabled, where there is no worker).
- Lifted A* with the GraphPlan level: the mutex level computed from a planning graph built from schemas (equal to the ground mutex level), offered in both the ground and lifted modes of the schema panel.
- Lifted GraphPlan: each action layer is built by matching the schemas against the fact layer, so no grounding pass runs first; mutexes, level-off and extraction are unchanged. The panel checks every layer (facts, actions and both kinds of mutex) against ground GraphPlan over the reachable actions, and shows unifications per layer next to the ground version's grounding cost and per-layer scans, both when re-matching every schema at every layer and when matching only new facts.
- Lifted partial-order planning: steps carry variables, causal links bind them by unification, possible threats are resolved by demotion, promotion or separation (≠ constraints), and variables nothing forced are grounded at the end by a small CSP; the panel shows each step as added and as bound, every refinement, and the explored count against the ground planner.
- Five dismissible, non-blocking easter eggs.
- Keyboard controls for the search graph, search grid and Bayesian network editors (Enter applies the tool, arrow keys move, Delete removes, + / − change edge costs, a "free spot" button adds nodes).

- Algorithm-generated explanations (search, CSP, AC-3, min-conflicts, agent decisions, logic errors, meta-controller reasons) are translated in Chinese mode, with English terms kept visible.
- Optional extensions: likelihood weighting and Gibbs sampling, min-conflicts local search, mixed-strategy Nash equilibria, regression planning, relaxed planning graph with h_max/h_add and A* planning, one- and two-factor parameter sweeps in the meta-reasoning lab, including the environment generator (grid size, wall density), run in a Web Worker with progress and cancel; partial-order planning; GraphPlan.
- Motion transitions for toasts, prediction reveals and view switches.

### Simplified
- Motion is used only for small, non-essential transitions; algorithm animation is driven by the simulation player, not by animation timelines.
- Exact Bayesian inference is limited to 8 binary variables with at most 3 parents each; joint tables are shown for up to 6 variables.
- The Blocks World editor supports 2–4 blocks; other planning domains are presets.
- Mastery is evidence-based but simple (≥ 3 correct latest answers and ≥ 80% accuracy in a module).

### Not implemented (optional)
- h⁺ is exact but exponential; its search stops at 20,000 relaxed states per state. With the default "first found" rule, ground and lifted h_FF can still differ (both valid relaxed plans).
- Plan searches in the worker report no progress until they finish (the Stop button ends them); only the sampled-accuracy job reports progress.
- Share links carry the data in the URL; compression helps most with repetitive result rows, and a link past 400,000 characters is still refused (the share box warns before you copy it). One link carries at most 40 experiments.
- Mixed equilibria for games larger than a few actions per player (support enumeration is exponential; the lab's games are 2×2 and 3×3).
- Syncing progress between devices (by design: no backend).

### Known limitations
- Progress and notebook entries live in one browser's LocalStorage; use the JSON exports to back them up.
- The meta-reasoning controller is a hand-written heuristic; its results are specific to the generated environments and should not be generalised.

### Tests
311 Vitest tests covering the acceptance criteria: BFS minimum-edge paths, UCS optimality, A*/UCS agreement, inadmissible heuristics producing suboptimal paths, AC-3 pruning, valid CSP assignments, unsatisfiable CSP detection, Bayesian normalisation and hand-calculated posteriors, cycle rejection, expected utility, value-iteration convergence, Q-learning terminal update, Nash equilibria vs best responses, equivalent meta-reasoning environments with overhead accounting, playback determinism, reopening saved configurations, and numeric verification of question answers against the algorithms. Further unit tests check the samplers against exact inference, min-conflicts on 8-Queens and on an unsatisfiable map, mixed equilibria, regression plan lengths, A* with h_max (plans as short as BFS, h_max ≤ optimal length, unreachable goals give h = ∞), parameter sweeps (one- and two-factor) that match individual batch runs, adaptive question selection, the 30 tracing questions (each answer recomputed by the algorithm it describes), learner-written questions (validation, editing round trips, import checks, exclusion from mastery), partial-order planning (Sussman anomaly ordering, unordered independent steps, every linearization valid, never shorter than BFS, failure on unsolvable problems), sweeps over environment size and wall density, worker jobs that split batches and sweeps without changing their results, GraphPlan (mutex definitions, the Sussman mutex level of 3 against h_max = 2, every serialisation of each parallel plan valid, a failed extraction before success in Package Delivery, unsolvable problems detected after the graph levels off, the mutex level lying between h_max and the true remaining cost, A* with it returning shortest plans), keyboard mappings, learning-path step completion from progress evidence, answers computed from linked experiments (column reductions, filters, numbers in result text, validation of imported links), action-schema grounding (parsing and substitution, the Package Delivery schemas reproducing the hand-written ground actions and plan, reachability never dropping an action applicable in a really reachable state, static Road facts pruning Drive, typed and untyped counts, fact layers, plan lengths over grounded domains, the answer to the grounding question, lifted successors equal to the applicable ground actions in every reachable state, lifted h_max equal to ground h_max, lifted plans as short as grounded ones while building fewer actions), suggestions from mistakes (every question has a remedy in its module, keyword routing, ranking with confident errors weighted and corrected answers forgotten), multiple-choice and true/false answers from saved rows (ties refused, comparison operators, option matching, sources kept only on the kind they answer), the heap's ordering, remedy presets that exist in their labs and links that carry them, share links (round trips with non-ASCII text, question re-linking, rejection of damaged, oversized or malformed payloads), compressed share links (round trips, shorter than plain for a 90-row batch, plain links still accepted, the same validation after inflating, damaged and garbage data refused, a decompression bomb stopped by the size limit), remedy choices (ties and no-match detected, question choices beating step defaults, step defaults only where keywords cannot decide, stale choices ignored, review links following the choice, imported choices sanitised, every preset labelled in both languages), lifted GraphPlan (the same graph, layer by layer, and the same plan length as ground GraphPlan on six schema domains, plans that reach the goal, the A0 matches of the Sussman question, work accounting, unsolvable goals), semi-naive matching (identical grounding, layers, lifted h_max and lifted planning graphs with no more unifications, a schema without preconditions and a join of one predicate with itself found once, zero work on layers that add no facts), the lifted GraphPlan level (equal to the ground mutex level on random-walk states, never below lifted h_max, lifted A* with it as short as BFS and expanding no more than with h_max), share links holding several experiments (round trips, re-linked questions, size and item validation), the FF heuristic (relaxed plans that reach the goal from random-walk states, never below h_max, zero exactly at the goal, the tower-of-4 overestimate, A* with it returning a longer plan than with h_max, valid plans from greedy and A* search both ways), the "serves most subgoals" achiever rule (valid relaxed plans, ground and lifted equal, the tower-of-4 value of 4, no overestimates along optimal plans for towers of 4 and 5, still overestimating and longer under A* on the road network), heuristic accuracy (h* read off the optimal plan, h_max and the GraphPlan level never above it, summaries, the level left out on request), h_add and h⁺ (a hand-calculated fork where h_add double counts, irrelevant actions ignored, unreachable goals, the cap, the tower of 4 with h_add 12 and h⁺ 4, h_max ≤ h⁺ ≤ h* and h⁺ ≤ h_FF, h_add along optimal plans), sampled accuracy (reproducible per seed, sorted by h*, progress, admissible heuristics never above h*, repeats counted), landmarks (the Sussman landmarks and achievers, every landmark achieved by the optimal plan, goals always landmarks, hitting set ≤ h⁺ and ≤ the count on random walks, the tower and road values, unreachable goals, minimum hitting sets by hand, planning-18's numbers), live search progress (every 50 expansions, ground and lifted), the simplex solver on hand-solved LPs (including the fractional hitting set of a triangle, 1.5) and unbounded problems, cost partitions (uniform ≤ optimal ≤ hitting set, the tower's 3.5 and 4, every action within its budget), A* with landmarks returning shortest plans on five domains and its expansions against h_max, the ground-only refusal, explanations agreeing with every value of their accuracy rows, weighted A* (valid plans within w × optimal at four weights, ground and lifted, the road numbers quoted in planning-17, the weight ignored by non-A* strategies), worker jobs (the same plans as direct calls, ground and lifted optimal lengths equal, the level and accuracy jobs, a truncated search reported without ground truth), mutex checks (equal for the lifted and ground graphs, spent only by the level heuristic), lifted POP (unification with types and ≠, late grounding, threat detection by unification, separation when ordering cannot help, every grounded linearization of the Sussman plan valid, valid plans on four schema domains never shorter than BFS, failure without a truck), and that search, CSP, AC-3, min-conflicts, agent and meta-controller messages leave no untranslated English in Chinese mode.

89 Playwright end-to-end tests check that every route renders without errors, simulation playback (play, step back, reset), save → notebook → reopen with the same configuration, language and theme persistence, exam answers recorded in progress across reloads, no horizontal overflow on a phone viewport, the mobile navigation drawer, editing the search graph (costs, new nodes and edges, deletion) and checking that UCS's answer follows, and the Bayesian network editor rejecting a cycle, accepting a valid edge and updating the posterior when evidence changes, both kinds of meta-reasoning sweep (checking that they run in a Web Worker), adaptive practice putting a confidently wrong answer first, editing the search graph, search grid and Bayesian network with the keyboard alone, writing a question in the notebook and answering it in the Exam Lab, the partial-order plan for the Sussman anomaly, GraphPlan's layer explorer showing why the Sussman goals need three steps, a question answered from a linked Bayes experiment and reopened from the Exam Lab, learning paths ticking a step after a visit (on the map and on the home page), schema grounding pruning Drive to the roads and planning over the result, grounded and lifted (including lifted A* with the GraphPlan level), a multiple-choice question answered from a saved search comparison, a wrong answer pointing to the experiment to revisit on the card, the map and the home page, a remedy opening the search lab on the misleading-heuristic preset, a share link opened in a fresh browser context and copied into its notebook (and a damaged link loading nothing), lifted POP separating a variable instead of binding it, choosing a different remedy preset and finding it remembered after a reload and on the home page, lifted GraphPlan matching the ground graph on two domains, two experiments shared in one link, added one at a time and then all at once in another browser, a shared question tried out in place without being recorded, the heuristics compared on a tower of 4 with both h_FF relaxed plans, the accuracy table flagging h_FF's overestimates and saving its rows to the notebook, and a large lifted search running in the background worker while the page stays usable, then stopped, followed by A* with the "serves most" rule, weighted A* with w = 3 checked against plain A*, and accuracy measured on ten sampled gripper states with h_max, the GraphPlan level and h⁺ never above h* and the rows saved to the notebook, landmarks marked on the relaxed planning graph, the per-heuristic summary saved and a learner question whose linked answer names h_add, the live progress bar of a background search, and A* with landmarks (refused in lifted mode with the reason) followed by the explanation of the tower's first state (h_add = 2 + 4 + 6 = 12, seven landmarks). 32 of them run axe-core on all 16 routes in both themes and require zero WCAG 2 A/AA violations (contrast, labels, names, keyboard-reachable scroll regions). TypeScript, ESLint and the production build pass.

### Recommended next improvements
1. LM-cut (landmarks from cuts in the justification graph), a stronger admissible landmark heuristic, as a planner strategy and an accuracy column, compared with the partitioning used now.
2. Lifted landmarks: run the landmark test on the lifted relaxed exploration (banning substitutions instead of ground actions) so the landmark planner works without grounding.
3. A heuristic "league table" experiment: every admissible heuristic as A*'s guide on the same seeded instances, with expansions, time and plan length, exported as CSV and saved to the notebook.
