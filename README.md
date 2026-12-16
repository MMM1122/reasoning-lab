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
| `/constraints` | Constraint Satisfaction | Backtracking, forward checking, AC-3, MRV, degree, LCV on map colouring, N-Queens and course scheduling; constraint toggles; "Constraints as Computational Resources" |
| `/logic` | Logic | Expression parser, expression trees, truth tables, satisfiability, validity, equivalence, entailment, Horn-clause forward chaining with justifications |
| `/planning` | Planning | STRIPS Blocks World editor, forward BFS and greedy planning, plan playback, manual planner showing plan-length penalties and dead ends |
| `/bayesian` | Bayesian Universe | Network editor with cycle rejection, CPT editing, enumeration, variable elimination (factors shown), rejection sampling, d-separation, base-rate visualisation with 1,000 individuals |
| `/decision` | Decision Theory | Decision tables, expected value / utility, risk attitudes, certainty equivalents, decision trees, EVPI, sensitivity analysis |
| `/mdp` | Markov Decision Processes | Gridworld editor, value iteration, policy evaluation, policy iteration, Bellman update detail, convergence curves |
| `/reinforcement` | Reinforcement Learning | Greedy / ε-greedy / UCB bandits with regret; tabular Q-learning with learning curves and comparison against value iteration |
| `/multi-agent` | Multi-Agent Systems | Payoff matrix editor with best responses, dominant strategies, pure Nash equilibria, Pareto efficiency; minimax and alpha-beta trees; repeated Prisoner's Dilemma tournament |
| `/meta-reasoning` | Meta-Reasoning Lab | Exploratory sandbox: fixed, locally adaptive and meta-reasoning agents on identical seeded worlds; batch runs over ≥ 30 seeds with CSV export |
| `/exam` | Exam Laboratory | 62 original questions; topic, mixed, timed, "When does this algorithm fail?", spaced review, incorrect-question notebook; progress panel with export/import/reset |
| `/notebook` | Experiment Notebook | Saved experiments with research fields; reopen in the originating lab; JSON import/export, CSV and Markdown export |
| `/knowledge-map` | Knowledge Map | Dependency view and conceptual-relationship view with per-concept progress |
| `/resources` | Resources | Verified references and course alignment table |

Every module page follows the same structure: Motivation, Representation, Mathematical Foundations, Interactive Experiment, Algorithm Explorer, Predict Before Running, Failure Analysis, Practice, Research Extension.

## Technology

- Next.js 16 (App Router, fully static export of every route), React 19, TypeScript
- Tailwind CSS 4 (design tokens in `src/app/globals.css`; dark and light themes)
- SVG for all visualisations, KaTeX for mathematics, Recharts for experimental results
- Zustand with LocalStorage persistence (settings, progress, notebook)
- Vitest for algorithm tests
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
```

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
- Exam Lab (62 questions, ≥ 4 per assessed module, 11 "When does it fail?" questions), Leitner spaced repetition, confidence calibration, misconception tracking; Knowledge Map; Notebook with reopen; progress with Seen / Understood / Practiced / Demonstrated mastery, export, import and reset.
- Five dismissible, non-blocking easter eggs.

### Simplified
- Transitions use CSS rather than Framer Motion; no animation library is bundled.
- Some lab-generated explanation strings (agent decision rules, meta-controller reasons, CSP/AC-3 frame explanations) are English in both languages; all page content and controls are bilingual.
- Exact Bayesian inference is limited to 8 binary variables with at most 3 parents each; joint tables are shown for up to 6 variables.
- The Blocks World editor supports 2–4 blocks; other planning domains are presets.
- Mastery is evidence-based but simple (≥ 3 correct latest answers and ≥ 80% accuracy in a module).

### Not implemented (optional)
- Stochastic local search for CSPs, regression planning, likelihood weighting / Gibbs sampling.
- Mixed-strategy equilibrium computation (the lab explains when no pure equilibrium exists).
- Syncing progress between devices (by design: no backend).

### Known limitations
- Progress and notebook entries live in one browser's LocalStorage; use the JSON exports to back them up.
- The meta-reasoning controller is a hand-written heuristic; its results are specific to the generated environments and should not be generalised.

### Tests
54 Vitest tests covering the acceptance criteria: BFS minimum-edge paths, UCS optimality, A*/UCS agreement, inadmissible heuristics producing suboptimal paths, AC-3 pruning, valid CSP assignments, unsatisfiable CSP detection, Bayesian normalisation and hand-calculated posteriors, cycle rejection, expected utility, value-iteration convergence, Q-learning terminal update, Nash equilibria vs best responses, equivalent meta-reasoning environments with overhead accounting, playback determinism, reopening saved configurations, and numeric verification of question answers against the algorithms. TypeScript, ESLint and the production build pass.

### Recommended next improvements
1. Translate algorithm-generated trace strings.
2. Add likelihood weighting and Gibbs sampling to the Bayesian lab.
3. Add regression planning and planning-graph heuristics.
4. Add end-to-end browser tests (Playwright) for the main interactions.
5. Expand the question bank with more algorithm-tracing items per module.
