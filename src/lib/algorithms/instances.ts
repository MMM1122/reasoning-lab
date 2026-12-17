import { mulberry32, type RNG } from "@/lib/random/rng";
import { blocksDomain, gripperDomain, roadCosts, roadDeliveryDomain, type Domain } from "./schemas";

/**
 * Seeded random instances of the schema domains, so that heuristics can be compared on many problems of the same
 * size instead of one hand-picked one. The same seed always gives the same instance.
 */

const shuffle = <T,>(xs: T[], rng: RNG) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Random towers: shuffle the blocks, then cut the sequence at random points; each piece is a tower, bottom last. */
function towers(blocks: string[], rng: RNG): string[][] {
  const order = shuffle(blocks, rng);
  const out: string[][] = [[]];
  for (const b of order) {
    if (out.at(-1)!.length && rng() < 0.35) out.push([]);
    out.at(-1)!.push(b);
  }
  return out;
}

const towerFacts = (ts: string[][]) => ts.flatMap((t) => t.slice(0, -1).map((b, i) => `On(${b},${t[i + 1]})`));

export function randomBlocks(n: number, seed: number): Domain {
  const base = blocksDomain(n);
  const blocks = base.objects.block;
  const rng = mulberry32(seed * 7919 + n);
  for (let attempt = 0; ; attempt++) {
    const init = towers(blocks, rng);
    const goalTowers = towers(blocks, rng);
    const goal = towerFacts(goalTowers);
    const initFacts = [...towerFacts(init), ...init.map((t) => `Clear(${t[0]})`), ...init.map((t) => `OnTable(${t.at(-1)})`)];
    if (goal.length && (goal.some((g) => !initFacts.includes(g)) || attempt > 50)) return { ...base, name: `Blocks World · ${n} blocks · seed ${seed}`, init: initFacts, goal };
  }
}

export function randomGripper(n: number, seed: number): Domain {
  const base = gripperDomain(n);
  const rng = mulberry32(seed * 104729 + n);
  const rooms = base.objects.room;
  const balls = base.objects.ball;
  const pick = () => rooms[Math.floor(rng() * rooms.length)];
  const start = balls.map(() => pick());
  let goal = balls.map(() => pick());
  if (goal.every((g, i) => g === start[i])) goal = goal.map((g, i) => (i === 0 ? rooms.find((r) => r !== start[0])! : g));
  return {
    ...base,
    name: `Two-handed robot · ${n} balls · seed ${seed}`,
    init: [`Robot(${pick()})`, "Free(Left)", "Free(Right)", ...balls.map((b, i) => `Ball(${b},${start[i]})`)],
    goal: balls.map((b, i) => `Ball(${b},${goal[i]})`).filter((g, i) => goal[i] !== start[i] || rng() < 0.5),
  };
}

/** With `withCosts`, each road gets a seeded length from 1 to 5 (the same both ways), and Drive costs that length. */
export function randomRoad(locations: number, trucks: number, packages: number, seed: number, withCosts = false): Domain {
  const base = roadDeliveryDomain(locations, trucks, packages);
  const rng = mulberry32(seed * 15485863 + locations * 31 + trucks * 7 + packages);
  const locs = base.objects.loc;
  const at = () => locs[Math.floor(rng() * locs.length)];
  const roads = base.init.filter((f) => f.startsWith("Road("));
  const init = [...roads, ...base.objects.truck.map((t) => `TruckAt(${t},${at()})`)];
  const goal: string[] = [];
  for (const p of base.objects.pkg) {
    const from = at();
    let to = at();
    while (to === from && locs.length > 1) to = at();
    init.push(`PkgAt(${p},${from})`);
    goal.push(`PkgAt(${p},${to})`);
  }
  const out: Domain = { ...base, name: `Road delivery · ${locations}/${trucks}/${packages} · seed ${seed}${withCosts ? " · road lengths" : ""}`, init, goal };
  if (!withCosts) return out;
  // a separate stream, so the instance itself is the same with and without costs
  const lr = mulberry32(seed * 7907 + locations);
  const lengths: Record<string, number> = {};
  for (const r of roads) {
    const [x, y] = r.slice(5, -1).split(",");
    if (lengths[`${x},${y}`] === undefined) lengths[`${x},${y}`] = lengths[`${y},${x}`] = 1 + Math.floor(lr() * 5);
  }
  return { ...out, actionCosts: roadCosts(base.objects.truck, lengths) };
}
