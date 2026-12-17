/**
 * A deterministic work counter for heuristics: the number of actions examined (one per action per pass over the
 * action list). It stands in for computation time in experiments that must be reproducible, because wall-clock
 * time differs between machines and runs. Single-threaded code only: callers read the difference before and after.
 */
export const work = { actionChecks: 0 };
