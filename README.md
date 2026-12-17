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
| `/planning` | Planning | STRIPS Blocks World editor, forward BFS, greedy, regression (backward) and A* planning with the planning-graph heuristic h_max or the GraphPlan mutex level; GraphPlan (action and fact mutexes, layer explorer, backward extraction with memoised nogoods, parallel plans); partial-order planning (causal links, threats, promotion/demotion, plan graph and every valid linearization) as a contrast, and a lifted version over schemas (codesignation by unification, separation constraints, variables grounded only at the end); a live relaxed planning graph, plan playback, manual planner showing plan-length penalties and dead ends; typed action schemas for larger domains (Blocks World up to 10 blocks, a two-handed robot with up to 12 balls, trucks on a road ring) with untyped, typed and reachability-based grounding counts, and planning either over the reachable ground actions or lifted (schemas matched against each state, lifted h_max for A*) |
| `/bayesian` | Bayesian Universe | Network editor with cycle rejection, CPT editing, enumeration, variable elimination (factors shown), rejection sampling, likelihood weighting, Gibbs sampling with convergence charts, d-separation, base-rate visualisation with 1,000 individuals |
| `/decision` | Decision Theory | Decision tables, expected value / utility, risk attitudes, certainty equivalents, decision trees, EVPI, sensitivity analysis |
| `/mdp` | Markov Decision Processes | Gridworld editor, value iteration, policy evaluation, policy iteration, Bellman update detail, convergence curves |
| `/reinforcement` | Reinforcement Learning | Greedy / ε-greedy / UCB bandits with regret; tabular Q-learning with learning curves and comparison against value iteration |
| `/multi-agent` | Multi-Agent Systems | Payoff matrix editor with best responses, dominant strategies, pure Nash equilibria, Pareto efficiency; mixed-strategy equilibria by support enumeration with the indifference derivation; minimax and alpha-beta trees; repeated Prisoner's Dilemma tournament |
| `/meta-reasoning` | Meta-Reasoning Lab | Exploratory sandbox: fixed, locally adaptive and meta-reasoning agents on identical seeded worlds; batch runs over ≥ 30 seeds with CSV export; one- and two-factor parameter sweeps (line charts and meta − fixed heatmaps) |
| `/exam` | Exam Laboratory | 94 original questions (29 of them step-by-step algorithm traces and calculations); topic, mixed, timed, "When does this algorithm fail?", adaptive (weakest areas first, with the reason for each pick), spaced review, incorrect-question notebook; learner-written questions whose answer can be computed from a saved experiment (a number, the row that is best on a column for multiple choice, or a threshold comparison for true/false), with a link back to reopen it; after a wrong answer, the learning-path experiment that revisits the idea, opened on the matching preset; progress panel with export/import/reset |
| `/notebook` | Experiment Notebook | Saved experiments with research fields; reopen in the originating lab; read-only share links (the experiment, and optionally a question linked to it, encoded after the # so nothing is uploaded) that another browser can open and copy; learner-written practice questions that join the Exam Lab and its spaced review; JSON import/export, CSV and Markdown export |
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
- Exam Lab (94 questions, ≥ 6 per assessed module, 14 "When does it fail?" questions), Leitner spaced repetition, confidence calibration, misconception tracking; questions learners write themselves (practised and reviewed like the built-in ones, but not counted as demonstrated mastery); Knowledge Map; Notebook with reopen; progress with Seen / Understood / Practiced / Demonstrated mastery, export, import and reset.
- Guided learning paths (search, constraints, uncertainty, sequential decisions, representation, games, research): each step is a visit, a saved or exported experiment, practice, or demonstrated mastery, and is ticked only from what progress has recorded. The home page shows the next step, or the experiment to revisit when recent answers were wrong (confident mistakes weigh double; a question stops counting once answered correctly).
- Learner-written questions can be linked to a saved notebook experiment. Numeric answers come from its result rows (mean, sum, min, max, first or last of a column, optionally filtered) or from a number in its results text; multiple-choice answers name the row with the lowest or highest value of a column (ties are refused); true/false answers compare a combined column with a threshold. The search lab now saves one result row per algorithm so comparisons can be used this way. the Exam Lab shows where the answer comes from, warns if the stored answer no longer matches, and reopens the experiment in its lab.
- Action schemas with typed parameters and reachability-based grounding (the relaxed fixpoint computed over schemas), with static-predicate detection and per-schema counts; a lifted forward planner (BFS, greedy, A* with lifted h_max) that never grounds the domain and reports how many ground actions it actually built; the forward planners use a binary-heap frontier so larger problems stay responsive.
- Remedies open the lab on the preset the missed question is about (`?preset=` for the search, constraints, Bayesian, MDP and planning labs), chosen by keywords; the "Revisit" list links to the preset most of the missed questions point to.
- Share links: a notebook entry (and a learner question linked to it) is encoded as base64url JSON in the URL fragment, validated on open (module, field types, result rows, question structure, size limit) and shown read-only until the recipient adds a copy, which re-links the question to the new entry.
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
- Lifted GraphPlan: GraphPlan still builds its graph over ground actions.
- Share links carry the data in the URL; very large experiments make long links (no compression).
- Mixed equilibria for games larger than a few actions per player (support enumeration is exponential; the lab's games are 2×2 and 3×3).
- Syncing progress between devices (by design: no backend).

### Known limitations
- Progress and notebook entries live in one browser's LocalStorage; use the JSON exports to back them up.
- The meta-reasoning controller is a hand-written heuristic; its results are specific to the generated environments and should not be generalised.

### Tests
164 Vitest tests covering the acceptance criteria: BFS minimum-edge paths, UCS optimality, A*/UCS agreement, inadmissible heuristics producing suboptimal paths, AC-3 pruning, valid CSP assignments, unsatisfiable CSP detection, Bayesian normalisation and hand-calculated posteriors, cycle rejection, expected utility, value-iteration convergence, Q-learning terminal update, Nash equilibria vs best responses, equivalent meta-reasoning environments with overhead accounting, playback determinism, reopening saved configurations, and numeric verification of question answers against the algorithms. Further unit tests check the samplers against exact inference, min-conflicts on 8-Queens and on an unsatisfiable map, mixed equilibria, regression plan lengths, A* with h_max (plans as short as BFS, h_max ≤ optimal length, unreachable goals give h = ∞), parameter sweeps (one- and two-factor) that match individual batch runs, adaptive question selection, the 29 tracing questions (each answer recomputed by the algorithm it describes), learner-written questions (validation, editing round trips, import checks, exclusion from mastery), partial-order planning (Sussman anomaly ordering, unordered independent steps, every linearization valid, never shorter than BFS, failure on unsolvable problems), sweeps over environment size and wall density, worker jobs that split batches and sweeps without changing their results, GraphPlan (mutex definitions, the Sussman mutex level of 3 against h_max = 2, every serialisation of each parallel plan valid, a failed extraction before success in Package Delivery, unsolvable problems detected after the graph levels off, the mutex level lying between h_max and the true remaining cost, A* with it returning shortest plans), keyboard mappings, learning-path step completion from progress evidence, answers computed from linked experiments (column reductions, filters, numbers in result text, validation of imported links), action-schema grounding (parsing and substitution, the Package Delivery schemas reproducing the hand-written ground actions and plan, reachability never dropping an action applicable in a really reachable state, static Road facts pruning Drive, typed and untyped counts, fact layers, plan lengths over grounded domains, the answer to the grounding question, lifted successors equal to the applicable ground actions in every reachable state, lifted h_max equal to ground h_max, lifted plans as short as grounded ones while building fewer actions), suggestions from mistakes (every question has a remedy in its module, keyword routing, ranking with confident errors weighted and corrected answers forgotten), multiple-choice and true/false answers from saved rows (ties refused, comparison operators, option matching, sources kept only on the kind they answer), the heap's ordering, remedy presets that exist in their labs and links that carry them, share links (round trips with non-ASCII text, question re-linking, rejection of damaged, oversized or malformed payloads), lifted POP (unification with types and ≠, late grounding, threat detection by unification, separation when ordering cannot help, every grounded linearization of the Sussman plan valid, valid plans on four schema domains never shorter than BFS, failure without a truck), and that search, CSP, AC-3, min-conflicts, agent and meta-controller messages leave no untranslated English in Chinese mode.

78 Playwright end-to-end tests check that every route renders without errors, simulation playback (play, step back, reset), save → notebook → reopen with the same configuration, language and theme persistence, exam answers recorded in progress across reloads, no horizontal overflow on a phone viewport, the mobile navigation drawer, editing the search graph (costs, new nodes and edges, deletion) and checking that UCS's answer follows, and the Bayesian network editor rejecting a cycle, accepting a valid edge and updating the posterior when evidence changes, both kinds of meta-reasoning sweep (checking that they run in a Web Worker), adaptive practice putting a confidently wrong answer first, editing the search graph, search grid and Bayesian network with the keyboard alone, writing a question in the notebook and answering it in the Exam Lab, the partial-order plan for the Sussman anomaly, GraphPlan's layer explorer showing why the Sussman goals need three steps, a question answered from a linked Bayes experiment and reopened from the Exam Lab, learning paths ticking a step after a visit (on the map and on the home page), schema grounding pruning Drive to the roads and planning over the result, grounded and lifted, a multiple-choice question answered from a saved search comparison, a wrong answer pointing to the experiment to revisit on the card, the map and the home page, a remedy opening the search lab on the misleading-heuristic preset, a share link opened in a fresh browser context and copied into its notebook (and a damaged link loading nothing), and lifted POP separating a variable instead of binding it. 32 of them run axe-core on all 16 routes in both themes and require zero WCAG 2 A/AA violations (contrast, labels, names, keyboard-reachable scroll regions). TypeScript, ESLint and the production build pass.

### Recommended next improvements
1. Lifted GraphPlan (a planning graph over partially instantiated actions) to complete the lifted planning family.
2. Compress share links (for example with the browser's CompressionStream) so large meta-reasoning batches fit in a link.
3. Let the learner pick which preset a remedy opens when keywords disagree, and remember that choice for similar questions.
