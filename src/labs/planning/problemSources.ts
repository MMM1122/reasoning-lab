import type { SatSource } from "@/lib/simulation/planJobs";
import type { Bi } from "@/hooks/useT";

/** Problems shared by the SAT and merge-and-shrink panels: hand-written presets and small schema domains. */
export const PROBLEM_SOURCES: Record<string, SatSource> = {
  sussman: { preset: "sussman" },
  delivery: { preset: "delivery" },
  key: { preset: "key" },
  robot: { preset: "robot" },
  blocks4: { cfg: { domain: "blocks", blocks: 4, balls: 2, locations: 5, trucks: 1, packages: 1 } },
  gripper2: { cfg: { domain: "gripper", blocks: 3, balls: 2, locations: 5, trucks: 1, packages: 1 } },
  gripper3: { cfg: { domain: "gripper", blocks: 3, balls: 3, locations: 5, trucks: 1, packages: 1 } },
  road: { cfg: { domain: "road", blocks: 3, balls: 2, locations: 5, trucks: 1, packages: 2 } },
};

export const PROBLEM_LABELS: Record<string, Bi> = {
  sussman: { en: "Sussman anomaly (3 blocks)", zh: "Sussman 异常（3 块积木）" },
  delivery: { en: "Package Delivery", zh: "包裹配送" },
  key: { en: "Key and Door", zh: "钥匙与门" },
  robot: { en: "Robot Navigation", zh: "机器人导航" },
  blocks4: { en: "Reverse a tower of 4 blocks", zh: "翻转 4 块积木的塔" },
  gripper2: { en: "Two-handed robot, 2 balls", zh: "双手机器人，2 个球" },
  gripper3: { en: "Two-handed robot, 3 balls", zh: "双手机器人，3 个球" },
  road: { en: "Road delivery, 5 places, 1 truck, 2 packages", zh: "道路配送，5 个地点、1 辆卡车、2 个包裹" },
};
