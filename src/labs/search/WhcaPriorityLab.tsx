"use client";
import { useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { WHCA_VARIANT_WINDOWS, type WhcaVariantRow } from "@/lib/algorithms/whca";
import { MAPF_DENSITIES, MAPF_INSTANCES } from "@/lib/algorithms/mapf";

/** whcaVariantRows(di, k) for every density and agent count (4 d.p.); recomputed by a unit test. */
export const WHCA_VARIANT_RECORDED: WhcaVariantRow[] = [
  { density: 0, agents: 2, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 47, boxed: 0, timeout: 3, ratio: 1.0158 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0292 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0268 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0234 }] },
  { density: 0, agents: 2, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0179 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.018 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0208 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0234 }] },
  { density: 0, agents: 2, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0122 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0153 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0122 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0208 }] },
  { density: 0, agents: 4, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 46, boxed: 0, timeout: 4, ratio: 1.0229 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.049 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0424 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0468 }] },
  { density: 0, agents: 4, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0264 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0257 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0434 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0425 }] },
  { density: 0, agents: 4, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0231 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0187 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.031 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0318 }] },
  { density: 0, agents: 6, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 43, boxed: 0, timeout: 7, ratio: 1.0435 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0729 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0633 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0646 }] },
  { density: 0, agents: 6, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.036 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0431 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0588 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0571 }] },
  { density: 0, agents: 6, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0315 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0348 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0483 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0511 }] },
  { density: 0, agents: 8, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 40, boxed: 0, timeout: 10, ratio: 1.0973 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.1638 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.1235 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.1359 }] },
  { density: 0, agents: 8, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0856 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0919 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.1087 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.1284 }] },
  { density: 0, agents: 8, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0809 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0695 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0976 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.1014 }] },
  { density: 0.1, agents: 2, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 47, boxed: 0, timeout: 3, ratio: 1.0099 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.0347 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 0, timeout: 1, ratio: 1.0238 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0379 }] },
  { density: 0.1, agents: 2, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.0095 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0238 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0272 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0272 }] },
  { density: 0.1, agents: 2, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0093 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0093 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.02 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.02 }] },
  { density: 0.1, agents: 4, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.0171 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.0349 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0343 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0443 }] },
  { density: 0.1, agents: 4, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0138 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0426 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0314 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0429 }] },
  { density: 0.1, agents: 4, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0098 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0194 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0207 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0194 }] },
  { density: 0.1, agents: 6, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 37, boxed: 1, timeout: 12, ratio: 1.0403 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.1149 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 1, timeout: 0, ratio: 1.0765 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.086 }] },
  { density: 0.1, agents: 6, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 47, boxed: 1, timeout: 2, ratio: 1.0473 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 1, timeout: 0, ratio: 1.0795 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 1, timeout: 0, ratio: 1.0607 }, { rotate: true, yieldGoal: true, solved: 49, boxed: 1, timeout: 0, ratio: 1.0806 }] },
  { density: 0.1, agents: 6, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 49, boxed: 1, timeout: 0, ratio: 1.0321 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 1, timeout: 0, ratio: 1.0431 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 1, timeout: 0, ratio: 1.0497 }, { rotate: true, yieldGoal: true, solved: 49, boxed: 1, timeout: 0, ratio: 1.0555 }] },
  { density: 0.1, agents: 8, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 23, boxed: 4, timeout: 23, ratio: 1.0538 }, { rotate: true, yieldGoal: false, solved: 45, boxed: 3, timeout: 2, ratio: 1.1632 }, { rotate: false, yieldGoal: true, solved: 44, boxed: 3, timeout: 3, ratio: 1.1145 }, { rotate: true, yieldGoal: true, solved: 46, boxed: 3, timeout: 1, ratio: 1.1194 }] },
  { density: 0.1, agents: 8, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 44, boxed: 2, timeout: 4, ratio: 1.066 }, { rotate: true, yieldGoal: false, solved: 46, boxed: 2, timeout: 2, ratio: 1.0966 }, { rotate: false, yieldGoal: true, solved: 46, boxed: 3, timeout: 1, ratio: 1.0924 }, { rotate: true, yieldGoal: true, solved: 48, boxed: 1, timeout: 1, ratio: 1.115 }] },
  { density: 0.1, agents: 8, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 47, boxed: 0, timeout: 3, ratio: 1.0487 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 1, timeout: 0, ratio: 1.0784 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0887 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0817 }] },
  { density: 0.2, agents: 2, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.0153 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.0122 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 0, timeout: 1, ratio: 1.0153 }, { rotate: true, yieldGoal: true, solved: 49, boxed: 0, timeout: 1, ratio: 1.0122 }] },
  { density: 0.2, agents: 2, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.0099 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.0031 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 0, timeout: 1, ratio: 1.0099 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0235 }] },
  { density: 0.2, agents: 2, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0097 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0197 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0185 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0197 }] },
  { density: 0.2, agents: 4, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 41, boxed: 1, timeout: 8, ratio: 1.0427 }, { rotate: true, yieldGoal: false, solved: 48, boxed: 1, timeout: 1, ratio: 1.0886 }, { rotate: false, yieldGoal: true, solved: 45, boxed: 1, timeout: 4, ratio: 1.0621 }, { rotate: true, yieldGoal: true, solved: 49, boxed: 1, timeout: 0, ratio: 1.0955 }] },
  { density: 0.2, agents: 4, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 46, boxed: 0, timeout: 4, ratio: 1.0438 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0815 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 0, timeout: 1, ratio: 1.0709 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0777 }] },
  { density: 0.2, agents: 4, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 47, boxed: 0, timeout: 3, ratio: 1.0324 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.095 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0541 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0496 }] },
  { density: 0.2, agents: 6, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 30, boxed: 2, timeout: 18, ratio: 1.0412 }, { rotate: true, yieldGoal: false, solved: 45, boxed: 2, timeout: 3, ratio: 1.1064 }, { rotate: false, yieldGoal: true, solved: 43, boxed: 2, timeout: 5, ratio: 1.0767 }, { rotate: true, yieldGoal: true, solved: 46, boxed: 2, timeout: 2, ratio: 1.0987 }] },
  { density: 0.2, agents: 6, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 35, boxed: 1, timeout: 14, ratio: 1.0334 }, { rotate: true, yieldGoal: false, solved: 46, boxed: 3, timeout: 1, ratio: 1.0843 }, { rotate: false, yieldGoal: true, solved: 47, boxed: 1, timeout: 2, ratio: 1.0822 }, { rotate: true, yieldGoal: true, solved: 47, boxed: 2, timeout: 1, ratio: 1.0692 }] },
  { density: 0.2, agents: 6, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 39, boxed: 0, timeout: 11, ratio: 1.0381 }, { rotate: true, yieldGoal: false, solved: 48, boxed: 1, timeout: 1, ratio: 1.1106 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 0, timeout: 1, ratio: 1.0884 }, { rotate: true, yieldGoal: true, solved: 49, boxed: 0, timeout: 1, ratio: 1.0872 }] },
  { density: 0.2, agents: 8, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 21, boxed: 4, timeout: 25, ratio: 1.1185 }, { rotate: true, yieldGoal: false, solved: 33, boxed: 12, timeout: 5, ratio: 1.2 }, { rotate: false, yieldGoal: true, solved: 37, boxed: 7, timeout: 6, ratio: 1.1511 }, { rotate: true, yieldGoal: true, solved: 36, boxed: 10, timeout: 4, ratio: 1.1763 }] },
  { density: 0.2, agents: 8, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 31, boxed: 2, timeout: 17, ratio: 1.0986 }, { rotate: true, yieldGoal: false, solved: 40, boxed: 6, timeout: 4, ratio: 1.1573 }, { rotate: false, yieldGoal: true, solved: 40, boxed: 6, timeout: 4, ratio: 1.1214 }, { rotate: true, yieldGoal: true, solved: 39, boxed: 8, timeout: 3, ratio: 1.1378 }] },
  { density: 0.2, agents: 8, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 36, boxed: 2, timeout: 12, ratio: 1.0814 }, { rotate: true, yieldGoal: false, solved: 43, boxed: 5, timeout: 2, ratio: 1.1736 }, { rotate: false, yieldGoal: true, solved: 42, boxed: 6, timeout: 2, ratio: 1.1448 }, { rotate: true, yieldGoal: true, solved: 44, boxed: 4, timeout: 2, ratio: 1.1536 }] },
  { density: 0.3, agents: 2, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 48, boxed: 0, timeout: 2, ratio: 1.0119 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 0, timeout: 1, ratio: 1.0279 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0114 }, { rotate: true, yieldGoal: true, solved: 49, boxed: 0, timeout: 1, ratio: 1.0161 }] },
  { density: 0.3, agents: 2, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 48, boxed: 0, timeout: 2, ratio: 1.0119 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0185 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0114 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0099 }] },
  { density: 0.3, agents: 2, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 48, boxed: 0, timeout: 2, ratio: 1.0119 }, { rotate: true, yieldGoal: false, solved: 50, boxed: 0, timeout: 0, ratio: 1.0205 }, { rotate: false, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0187 }, { rotate: true, yieldGoal: true, solved: 50, boxed: 0, timeout: 0, ratio: 1.0164 }] },
  { density: 0.3, agents: 4, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 40, boxed: 1, timeout: 9, ratio: 1.0352 }, { rotate: true, yieldGoal: false, solved: 48, boxed: 1, timeout: 1, ratio: 1.1286 }, { rotate: false, yieldGoal: true, solved: 48, boxed: 1, timeout: 1, ratio: 1.0837 }, { rotate: true, yieldGoal: true, solved: 48, boxed: 1, timeout: 1, ratio: 1.1053 }] },
  { density: 0.3, agents: 4, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 43, boxed: 1, timeout: 6, ratio: 1.0488 }, { rotate: true, yieldGoal: false, solved: 48, boxed: 2, timeout: 0, ratio: 1.1029 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 1, timeout: 0, ratio: 1.0864 }, { rotate: true, yieldGoal: true, solved: 48, boxed: 2, timeout: 0, ratio: 1.0864 }] },
  { density: 0.3, agents: 4, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 44, boxed: 1, timeout: 5, ratio: 1.0354 }, { rotate: true, yieldGoal: false, solved: 49, boxed: 1, timeout: 0, ratio: 1.11 }, { rotate: false, yieldGoal: true, solved: 49, boxed: 1, timeout: 0, ratio: 1.0838 }, { rotate: true, yieldGoal: true, solved: 49, boxed: 1, timeout: 0, ratio: 1.0959 }] },
  { density: 0.3, agents: 6, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 23, boxed: 4, timeout: 23, ratio: 1.077 }, { rotate: true, yieldGoal: false, solved: 30, boxed: 14, timeout: 6, ratio: 1.1753 }, { rotate: false, yieldGoal: true, solved: 32, boxed: 8, timeout: 10, ratio: 1.1259 }, { rotate: true, yieldGoal: true, solved: 33, boxed: 12, timeout: 5, ratio: 1.1467 }] },
  { density: 0.3, agents: 6, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 28, boxed: 3, timeout: 19, ratio: 1.1014 }, { rotate: true, yieldGoal: false, solved: 37, boxed: 9, timeout: 4, ratio: 1.1902 }, { rotate: false, yieldGoal: true, solved: 42, boxed: 4, timeout: 4, ratio: 1.1634 }, { rotate: true, yieldGoal: true, solved: 39, boxed: 7, timeout: 4, ratio: 1.1461 }] },
  { density: 0.3, agents: 6, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 32, boxed: 3, timeout: 15, ratio: 1.0998 }, { rotate: true, yieldGoal: false, solved: 39, boxed: 9, timeout: 2, ratio: 1.195 }, { rotate: false, yieldGoal: true, solved: 42, boxed: 7, timeout: 1, ratio: 1.1678 }, { rotate: true, yieldGoal: true, solved: 43, boxed: 6, timeout: 1, ratio: 1.1666 }] },
  { density: 0.3, agents: 8, w: 2, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 4, boxed: 12, timeout: 34, ratio: 1.0278 }, { rotate: true, yieldGoal: false, solved: 15, boxed: 30, timeout: 5, ratio: 1.245 }, { rotate: false, yieldGoal: true, solved: 18, boxed: 19, timeout: 13, ratio: 1.1364 }, { rotate: true, yieldGoal: true, solved: 20, boxed: 26, timeout: 4, ratio: 1.1602 }] },
  { density: 0.3, agents: 8, w: 4, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 9, boxed: 9, timeout: 32, ratio: 1.066 }, { rotate: true, yieldGoal: false, solved: 22, boxed: 24, timeout: 4, ratio: 1.3456 }, { rotate: false, yieldGoal: true, solved: 25, boxed: 19, timeout: 6, ratio: 1.1672 }, { rotate: true, yieldGoal: true, solved: 28, boxed: 19, timeout: 3, ratio: 1.1815 }] },
  { density: 0.3, agents: 8, w: 8, instances: 50, variants: [{ rotate: false, yieldGoal: false, solved: 13, boxed: 5, timeout: 32, ratio: 1.114 }, { rotate: true, yieldGoal: false, solved: 26, boxed: 20, timeout: 4, ratio: 1.429 }, { rotate: false, yieldGoal: true, solved: 33, boxed: 15, timeout: 2, ratio: 1.2024 }, { rotate: true, yieldGoal: true, solved: 32, boxed: 16, timeout: 2, ratio: 1.1807 }] },
];

/** Rotating priorities and yielding goals in windowed planning (the explorer above has both switches). */
export function WhcaPriorityLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const row = WHCA_VARIANT_RECORDED.find((r) => r.density === 0.3 && r.agents === 8 && r.w === 4)!;
  const [fixed, rot] = row.variants;
  const answer = rot.timeout >= 0.75 * fixed.timeout ? 0 : rot.boxed > fixed.boxed + 5 ? 1 : 2;
  return (
    <div className="mt-8 space-y-3 border border-line p-3" data-whca-priority-lab>
      <h3 className="font-medium">{t("Taking turns: rotating priorities and yielding goals", "轮流来：轮换优先级与让出目标")}</h3>
      <p className="text-sm">
        {t(
          "With a fixed order, agent 1 always plans first and never has to make room, and an agent resting on its goal waits there for free, so the timeouts above are often one agent parked in another's way for good. Two simple repairs: rotate the order so that each round a different agent plans first, or let agents that are resting on their goals plan after all the moving agents, so they step aside when a moving agent's window needs their cell. Use the priority and resting switches in the explorer above to watch either repair on the same instance.",
          "顺序固定时，智能体 1 总是先规划，从来不必让路；停在目标上的智能体在那里等待不花代价，所以上面的超时常常是一个智能体永远停在另一个智能体的路上。两个简单的补救：轮换顺序，让每一轮由不同的智能体先规划；或者让停在目标上的智能体排在所有移动中的智能体之后规划，这样当移动中的智能体的窗口需要它们的格子时，它们就会让开。用上面探索器中的优先顺序和停靠开关，可以在同一个实例上观察这两种补救。",
        )}
      </p>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "Rotating: round r starts with agent (r mod k) + 1 and continues in cyclic order, as Silver's cooperative pathfinding does between windows. Yielding: at the start of each round, agents already on their goals are moved to the end of the order (keeping their relative order). Everything else is the windowed planning above, on the same seeded instances.",
          "轮换：第 r 轮从智能体 (r mod k) + 1 开始，按循环顺序继续，就像 Silver 的协作寻路在窗口之间所做的那样。让路：每一轮开始时，已经在目标上的智能体被移到顺序末尾（保持它们之间的相对顺序）。其余都与上面的窗口化规划相同，实例也相同。",
        )}
      </p>
      <Predict
        question={{
          en: `With ${row.agents} agents at ${Math.round(100 * row.density)}% obstacles and W = ${row.w}, fixed priorities time out on ${fixed.timeout} of ${row.instances} instances and box an agent in on ${fixed.boxed}. What does rotating the priorities alone do?`,
          zh: `在障碍为 ${Math.round(100 * row.density)}% 的地图上有 ${row.agents} 个智能体、W = ${row.w} 时，固定优先级在 ${row.instances} 个实例中的 ${fixed.timeout} 个上超时，在 ${fixed.boxed} 个上困住智能体。单独轮换优先级会怎样？`,
        }}
        options={[
          { en: "Little changes: whoever plans first, the same agents block each other", zh: "变化不大：不管谁先规划，同样的智能体互相阻挡" },
          { en: "Most timeouts go, but many of those runs now fail by boxing an agent in", zh: "大多数超时消失了，但其中许多运行改为因困住智能体而失败" },
          { en: "Every run finishes", zh: "每次运行都能完成" },
        ]}
        answer={answer}
        explanation={{
          en: `Timeouts fall from ${fixed.timeout} to ${rot.timeout}, but boxed-in failures rise from ${fixed.boxed} to ${rot.boxed}, so ${rot.solved} runs finish instead of ${fixed.solved}. When a different agent plans first, a parked agent can be pushed off its goal, which breaks the permanent blockages; but in a crowded map the agent pushed out sometimes has nowhere to go within its window. The runs that finish also cost more, ${rot.ratio.toFixed(3)} times the optimum against ${fixed.ratio.toFixed(3)}, partly because they include harder instances and partly because agents are pushed off their goals and must come back.`,
          zh: `超时从 ${fixed.timeout} 个降到 ${rot.timeout} 个，但被困住的失败从 ${fixed.boxed} 个升到 ${rot.boxed} 个，所以完成的运行是 ${rot.solved} 个，而不是 ${fixed.solved} 个。当不同的智能体先规划时，停着的智能体可能被推离目标，这打破了永久的阻塞；但在拥挤的地图上，被推开的智能体有时在它的窗口内无处可去。完成的运行代价也更高，是最优的 ${rot.ratio.toFixed(3)} 倍，而固定顺序是 ${fixed.ratio.toFixed(3)} 倍，一部分是因为它们包含了更难的实例，一部分是因为智能体被推离目标后还得回来。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <WhcaPriorityTable />}
    </div>
  );
}

const variantLabel = (t: (en: string, zh: string) => string, rotate: boolean, yieldGoal: boolean) =>
  `${rotate ? t("rotating", "轮换") : t("fixed", "固定")}${yieldGoal ? t(" + yield", " + 让路") : ""}`;

/** The four variants for one density and window. */
export function WhcaPriorityTable({ rows = WHCA_VARIANT_RECORDED, initialDensity = 3, initialWindow = 4 }: { rows?: WhcaVariantRow[]; initialDensity?: number; initialWindow?: number }) {
  const { t } = useT();
  const [di, setDi] = useState(initialDensity);
  const [w, setW] = useState(initialWindow);
  const density = MAPF_DENSITIES[di];
  const shown = rows.filter((r) => r.density === density && r.w === w);
  const head = "pr-3 font-normal";
  const cell = "whitespace-nowrap pr-3";
  return (
    <div className="space-y-2" data-whca-priority-table={`${density}|${w}:${shown.map((r) => `${r.agents}/${r.variants.map((c) => `${c.boxed}+${c.timeout}`).join(",")}`).join(" ")}`}>
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("obstacles in the priority table", "优先级表中的障碍")}</span>
          <select className={`${selectClass} max-w-full self-start`} value={di} onChange={(e) => setDi(Number(e.target.value))}>
            {MAPF_DENSITIES.map((dd, i) => (
              <option key={dd} value={i}>
                {`${Math.round(100 * dd)}%`}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 max-w-full flex-col gap-0.5 text-xs">
          <span className="font-mono text-muted">{t("window in the priority table", "优先级表中的窗口")}</span>
          <select className={`${selectClass} max-w-full self-start`} value={w} onChange={(e) => setW(Number(e.target.value))}>
            {WHCA_VARIANT_WINDOWS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={t("Priority variants table", "优先级变体表")}>
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className={`${head} min-w-20`}>{t("agents", "智能体")}</th>
              <th className={`${head} min-w-28`}>{t("priorities", "优先级")}</th>
              <th className={head}>{t("solved", "成功")}</th>
              <th className={head}>{t("boxed in", "被困住")}</th>
              <th className={head}>{t("timed out", "超时")}</th>
              <th className={head}>{t("cost / optimal", "代价 / 最优")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.flatMap((r) =>
              r.variants.map((c, i) => (
                <tr key={`${r.agents}-${i}`} className={i === 0 ? "border-t border-line" : ""}>
                  <td className={cell}>{i === 0 ? r.agents : ""}</td>
                  <td className={cell}>{variantLabel(t, c.rotate, c.yieldGoal)}</td>
                  <td className={cell}>{`${c.solved}/${r.instances}`}</td>
                  <td className={cell}>{c.boxed}</td>
                  <td className={cell}>{c.timeout}</td>
                  <td className={cell}>{c.ratio.toFixed(3)}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          `${MAPF_INSTANCES} seeded instances per agent count. Cost / optimal: mean over the instances the variant finished and cardinal-first CBS solved, so the variants are averaged over different sets.`,
          `每个智能体数量有 ${MAPF_INSTANCES} 个带种子实例。代价 / 最优：在该变体完成且关键冲突优先 CBS 求解的实例上的平均，所以各变体是在不同的实例集合上取平均。`,
        )}
      </p>
      <p className="text-sm">
        {t(
          "On every row of the table, rotating, yielding, or both never failed more often than fixed priorities, and on crowded maps they removed most of the timeouts. Neither is a cure: many failures turn into boxed-in agents, and combining the two was sometimes slightly worse than the better of them alone. The finished plans also cost more than fixed priorities' on most rows. Windowed planning stays incomplete under all four; guaranteeing that every agent arrives needs either a complete planner such as conflict-based search or stronger conditions on the map and the agents (for example, a designated spot where each agent can always wait out of the way).",
          "在表的每一行上，轮换、让路或两者同时使用都从未比固定优先级失败得更多，而且在拥挤的地图上它们消除了大部分超时。但两者都不是万灵药：许多失败变成了智能体被困住，而两者合用有时略差于其中较好的那一个单独使用。完成的方案在多数行上也比固定优先级的代价更高。四种做法下窗口化规划都仍然不完备；要保证每个智能体都到达，需要完备的规划器（比如基于冲突的搜索），或者对地图和智能体有更强的条件（例如每个智能体都总有一个可以让开等待的指定位置）。",
        )}
      </p>
    </div>
  );
}
