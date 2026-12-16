/** Shared simulation types. Algorithms emit immutable frames; the UI only replays them. */
export interface SimulationFrame<T> {
  step: number;
  state: T;
  activeLine?: number;
  explanation: string;
  metrics: Record<string, number>;
}

export interface SimulationEngine<T, Config> {
  initialize(config: Config): T;
  next(state: T): T;
  isComplete(state: T): boolean;
}

/** Run an engine to completion (with a safety cap) and collect every state. */
export function runEngine<T, C>(engine: SimulationEngine<T, C>, config: C, maxSteps = 10000): T[] {
  const states: T[] = [engine.initialize(config)];
  let s = states[0];
  while (!engine.isComplete(s) && states.length < maxSteps) {
    s = engine.next(s);
    states.push(s);
  }
  return states;
}
