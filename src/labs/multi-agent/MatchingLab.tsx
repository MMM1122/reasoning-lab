"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { Slider } from "@/components/simulation/StatePanel";
import { bestMisreports, blockingPairs, deferredAcceptance, flip, MATCH_BATCH_RECORDED, MATCH_PRESETS, parseMatching, proposerRankSum, receiverRankSum, stableMatchings, type MatchInstance } from "@/lib/algorithms/matching";

type PresetId = (typeof MATCH_PRESETS)[number]["id"] | "custom";
const presetText = (id: PresetId) => (MATCH_PRESETS.find((p) => p.id === id) ?? MATCH_PRESETS[0]).text;
const pairs = (m: MatchInstance, match: number[]) => match.map((j, i) => `${m.proposers[i]}–${m.receivers[j]}`).join(", ");

/** Edit the preferences, choose who proposes, and step through deferred acceptance. */
export function MatchExplorer({ initial = "cycle", initialSide = "first", initialStep }: { initial?: PresetId; initialSide?: "first" | "second"; initialStep?: number }) {
  const { t } = useT();
  const [preset, setPreset] = useState<PresetId>(initial);
  const [text, setText] = useState(presetText(initial));
  const [side, setSide] = useState<"first" | "second">(initialSide);
  const [step, setStep] = useState(initialStep ?? Number.MAX_SAFE_INTEGER);
  const parsed = useMemo(() => {
    try {
      return { m: parseMatching(text), error: null };
    } catch (e) {
      return { m: null, error: (e as Error).message };
    }
  }, [text]);
  const presetName = (id: PresetId) => (id === "cycle" ? t("three stable matchings", "三个稳定匹配") : id === "lie" ? t("a receiver gains by lying", "接受方说谎可获益") : id === "random" ? t("random, five a side", "随机，每边五人") : t("edited", "已编辑"));
  const base = parsed.m;
  // the proposing side's view of the instance
  const m = base && (side === "first" ? base : flip(base));
  const run = useMemo(() => (m ? deferredAcceptance(m) : null), [m]);
  const stable = useMemo(() => (base ? stableMatchings(base) : []), [base]);
  const at = run ? Math.min(step, run.proposals.length) : 0;
  const cur = run && at > 0 ? run.proposals[at - 1] : null;
  // the result in the first side's terms: match[i] = second-side index of first-side name i
  const final = base && run ? (side === "first" ? run.match : base.proposers.map((_, i) => run.match.indexOf(i))) : null;
  const blocking = base && final ? blockingPairs(base, final) : [];
  const done = run && at === run.proposals.length;
  return (
    <div className="space-y-2 border border-line p-3" data-match={base && final ? `${preset}|${side}|${final.join("")}|${run!.proposals.length}|${at}|${stable.length}` : "error"}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("preferences", "偏好")}</span>
          <select className={selectClass} value={preset} onChange={(e) => (setPreset(e.target.value as PresetId), setText(presetText(e.target.value as PresetId)), setStep(Number.MAX_SAFE_INTEGER))}>
            {MATCH_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {presetName(p.id)}
              </option>
            ))}
            {preset === "custom" && <option value="custom">{presetName("custom")}</option>}
          </select>
        </label>
        {base && (
          <label className="flex flex-col gap-0.5">
            <span className="font-mono text-muted">{t("who proposes", "谁来求配")}</span>
            <select className={selectClass} value={side} onChange={(e) => (setSide(e.target.value as "first" | "second"), setStep(Number.MAX_SAFE_INTEGER))}>
              <option value="first">{base.proposers.join(", ")}</option>
              <option value="second">{base.receivers.join(", ")}</option>
            </select>
          </label>
        )}
        {run && (
          <div className="w-52">
            <Slider label={t("after proposal", "执行到第几次求配后")} value={at} min={0} max={run.proposals.length} onChange={setStep} />
          </div>
        )}
      </div>
      <textarea
        aria-label={t("preference lists", "偏好列表")}
        className="h-28 w-full border border-line bg-surface p-2 font-mono text-xs"
        wrap="off"
        value={text}
        onChange={(e) => (setText(e.target.value), setPreset("custom"), setStep(Number.MAX_SAFE_INTEGER))}
      />
      <p className="font-mono text-[11px] text-muted">{t("one line per name: name, a colon, then the other side best first; both sides the same size", "每个名字一行：名字、冒号，然后按从好到差列出另一边；两边人数相同")}</p>
      {parsed.error && <p className="font-mono text-xs text-err">{t(`Cannot read the lists: ${parsed.error}`, `无法读取列表：${parsed.error}`)}</p>}
      {m && run && base && final && (
        <>
          <p className="text-sm">
            {!cur
              ? t(`Everyone is free. ${m.proposers.join(", ")} will propose.`, `所有人都未配对。由 ${m.proposers.join(", ")} 求配。`)
              : cur.outcome === "accept"
                ? t(`${m.proposers[cur.proposer]} proposes to ${m.receivers[cur.receiver]}, who holds no one yet: held.`, `${m.proposers[cur.proposer]} 向 ${m.receivers[cur.receiver]} 求配，对方尚未暂留任何人：暂留。`)
                : cur.outcome === "replace"
                  ? t(`${m.proposers[cur.proposer]} proposes to ${m.receivers[cur.receiver]}, who prefers them to ${m.proposers[cur.displaced!]}: ${m.proposers[cur.displaced!]} is released and free again.`, `${m.proposers[cur.proposer]} 向 ${m.receivers[cur.receiver]} 求配，对方更喜欢求配者而不是 ${m.proposers[cur.displaced!]}：${m.proposers[cur.displaced!]} 被放开，重新未配对。`)
                  : t(`${m.proposers[cur.proposer]} proposes to ${m.receivers[cur.receiver]}, who prefers the one already held: rejected.`, `${m.proposers[cur.proposer]} 向 ${m.receivers[cur.receiver]} 求配，对方更喜欢已暂留的人：被拒绝。`)}
          </p>
          <p className="font-mono text-xs">
            {t("held", "暂留")}: {(cur ? cur.held : m.proposers.map(() => -1)).map((j, i) => `${m.proposers[i]}–${j < 0 ? "·" : m.receivers[j]}`).join(", ")}
          </p>
          {done && (
            <p className="text-sm">
              {t(
                `Nobody is free after ${run.proposals.length} proposals: ${pairs(base, final)}. Blocking pairs: ${blocking.length}, so the matching is stable. Total rank (1 = first choice): ${base.proposers.join(", ")} together ${proposerRankSum(base, final)}; ${base.receivers.join(", ")} together ${receiverRankSum(base, final)}.`,
                `${run.proposals.length} 次求配后没有人未配对：${pairs(base, final)}。阻塞对（blocking pair）：${blocking.length} 个，所以这个匹配是稳定的。名次总和（1 = 第一选择）：${base.proposers.join("、")} 合计 ${proposerRankSum(base, final)}；${base.receivers.join("、")} 合计 ${receiverRankSum(base, final)}。`,
              )}
            </p>
          )}
          {done && (
            <div className="font-mono text-xs">
              <p className="text-muted">{t(`all ${stable.length} stable matchings, found by checking every matching for blocking pairs`, `全部 ${stable.length} 个稳定匹配，通过检查每个匹配有无阻塞对得到`)}</p>
              <ul className="list-none">
                {stable.map((s) => (
                  <li key={s.join()} className={s.join() === final.join() ? "text-accent" : ""}>
                    {pairs(base, s)} · {t("ranks", "名次")} {proposerRankSum(base, s)} / {receiverRankSum(base, s)}
                    {s.join() === final.join() ? t(" ← found", " ← 本次结果") : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Proposer- against receiver-optimal matchings and misreports, on the presets and on random batches. */
export function MatchTable() {
  const { t } = useT();
  const rows = useMemo(
    () =>
      MATCH_PRESETS.map((p) => {
        const m = parseMatching(p.text);
        const a = deferredAcceptance(m).match;
        const r = deferredAcceptance(flip(m)).match;
        const b = m.proposers.map((_, i) => r.indexOf(i));
        const lie = bestMisreports(m, "receiver").filter((x) => x.bestRank < x.honestRank);
        return { id: p.id, m, a, b, stable: stableMatchings(m).length, lie };
      }),
    [],
  );
  const name = (id: string) => (id === "cycle" ? t("three stable", "三个稳定") : id === "lie" ? t("lying pays", "说谎有利") : t("random", "随机"));
  return (
    <div className="space-y-2" data-match-table={rows.map((x) => `${x.id}:${x.stable}/${proposerRankSum(x.m, x.a)}-${receiverRankSum(x.m, x.a)}/${proposerRankSum(x.m, x.b)}-${receiverRankSum(x.m, x.b)}/${x.lie.length}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("preferences", "偏好")}</th>
              <th className="pr-3 font-normal">{t("stable", "稳定匹配")}</th>
              <th className="pr-3 font-normal">{t("first side proposes", "第一边求配")}</th>
              <th className="pr-3 font-normal">{t("second side proposes", "第二边求配")}</th>
              <th className="font-normal">{t("receiver lie that pays", "有利的接受方谎报")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, m, a, b, stable, lie }) => (
              <tr key={id} className="border-t border-line align-top">
                <td className="pr-3">{name(id)}</td>
                <td className="pr-3">{stable}</td>
                <td className="pr-3">
                  {proposerRankSum(m, a)} / {receiverRankSum(m, a)}
                </td>
                <td className="pr-3">
                  {proposerRankSum(m, b)} / {receiverRankSum(m, b)}
                </td>
                <td>
                  {lie.length
                    ? lie.map((x) => t(`${m.receivers[x.who]}: rank ${x.honestRank} → ${x.bestRank} by reporting ${x.report.map((i) => m.proposers[i]).join(" ")}`, `${m.receivers[x.who]}：报告 ${x.report.map((i) => m.proposers[i]).join(" ")}，名次 ${x.honestRank} → ${x.bestRank}`)).join("; ")
                    : t("none", "无")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(
          "ranks = total rank of the first side / of the second side (1 = first choice, lower is better); lie = a receiver's complete ranking, other than its true one, that gets it a better partner (by its true list) when the first side proposes",
          "名次 = 第一边 / 第二边的名次总和（1 = 第一选择，越低越好）；谎报 = 某个接受方报告一个不同于真实偏好的完整排序，在第一边求配时（按其真实偏好）得到更好的伙伴",
        )}
      </p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs" data-match-batch={MATCH_BATCH_RECORDED.map((r) => `${r.n}:${r.single}/${r.meanStable}/${r.receiverGain}/${r.proposerGain}`).join(";")}>
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("a side", "每边")}</th>
              <th className="pr-3 font-normal">{t("one stable matching", "只有一个稳定匹配")}</th>
              <th className="pr-3 font-normal">{t("mean stable", "平均稳定匹配数")}</th>
              <th className="pr-3 font-normal">{t("some receiver gains", "有接受方获益")}</th>
              <th className="font-normal">{t("some proposer gains", "有求配方获益")}</th>
            </tr>
          </thead>
          <tbody>
            {MATCH_BATCH_RECORDED.map((r) => (
              <tr key={r.n} className="border-t border-line">
                <td className="pr-3">{r.n}</td>
                <td className="pr-3">
                  {r.single} / {r.instances}
                </td>
                <td className="pr-3">{r.meanStable.toFixed(2)}</td>
                <td className="pr-3">{r.receiverGain}</td>
                <td>{r.proposerGain}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">{t("200 random instances per size (seeds 1–200), uniformly random complete lists; gains checked by trying every complete ranking for every person", "每种规模 200 个随机实例（种子 1–200），完整列表均匀随机；获益通过对每个人尝试每一种完整排序来检验")}</p>
      <p className="text-sm">
        {t(
          "Whoever proposes gets the best stable matching for their side and the receivers get the worst: in the three-way cycle the proposers all get their first choice and the receivers their last, and swapping roles reverses it exactly. Proposers can never do better by lying (no proposer gains in any of the 600 random instances, as theory says), so for them deferred acceptance is strategy-proof. Receivers sometimes can: in the second preset X moves C below B and ends up with its first choice A, because rejecting C sets off a chain of proposals that brings A to it. With complete rankings such lies pay rarely (20 of 200 instances with five a side); a receiver allowed to leave names off its list has more room. No stable mechanism is strategy-proof for both sides, which is a theorem rather than a flaw of this one.",
          "谁求配，谁就得到对己方最好的稳定匹配，接受方则得到最差的：在三方循环中，求配者都得到第一选择，接受方都得到最后选择，交换角色后恰好反过来。求配者说谎永远不会更好（600 个随机实例中没有一个求配者获益，与理论一致），所以对他们来说延迟接受是防策略的（strategy-proof）。接受方有时可以：在第二个预设中，X 把 C 排到 B 后面，最终得到第一选择 A，因为拒绝 C 引发了一连串求配，把 A 带到它面前。在完整排序下，这种谎言很少有利（每边五人时 200 个实例中有 20 个）；允许把名字从列表中删去的接受方有更大的空间。没有任何稳定机制对两边都防策略，这是一条定理，而不是这个机制的缺陷。",
        )}
      </p>
    </div>
  );
}

/** Stable matching by deferred acceptance. */
export function MatchingLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-3" data-match-lab>
      <h3 className="font-medium">{t("Stable matching: deferred acceptance", "稳定匹配：延迟接受")}</h3>
      <p className="text-sm">
        {t(
          "Two groups of the same size, such as students and supervisors, each rank everyone on the other side. A matching pairs them up; it is unstable if some pair would both rather be with each other than with their partners (a blocking pair), because they could leave together. Deferred acceptance (Gale and Shapley) finds a stable matching: every free proposer proposes to the best receiver it has not yet tried; a receiver holds the best proposal it has had so far and rejects the others. Holding is not final, so a receiver can trade up later, and a released proposer moves down its list. Each proposer proposes to each receiver at most once, so it ends after at most n² proposals.",
          "两组人数相同的人，例如学生和导师，各自对另一边的每个人排序。匹配把他们两两配对；如果有一对人都更愿意彼此在一起而不是和各自的伙伴在一起（阻塞对，blocking pair），匹配就不稳定，因为他们可以一起离开。延迟接受（deferred acceptance，Gale 与 Shapley）能找到稳定匹配：每个未配对的求配者向还没试过的最好的接受方求配；接受方暂留目前收到的最好的求配，拒绝其余的。暂留不是最终决定，所以接受方之后可以换更好的，被放开的求配者沿自己的列表往下走。每个求配者向每个接受方最多求配一次，所以最多 n² 次求配后结束。",
        )}
      </p>
      <MatchExplorer />
      <Predict
        question={{
          en: "In the first preset each of A, B, C ranks a different receiver first, and each of X, Y, Z ranks a different proposer first, in a cycle. When A, B and C propose, how do X, Y and Z end up?",
          zh: "在第一个预设中，A、B、C 各自把不同的接受方排第一，X、Y、Z 也各自把不同的求配者排第一，形成一个循环。当 A、B、C 求配时，X、Y、Z 的结果如何？",
        }}
        options={[
          { en: "Each gets their first choice", zh: "每人都得到第一选择" },
          { en: "Each gets their second choice", zh: "每人都得到第二选择" },
          { en: "Each gets their last choice", zh: "每人都得到最后选择" },
          { en: "It depends on which proposer goes first", zh: "取决于哪个求配者先开始" },
        ]}
        answer={2}
        explanation={{
          en: "Each gets their last choice. Every proposer's first choice is a different receiver, so the three first proposals are all held and nobody is ever rejected: A–X, B–Y, C–Z after 3 proposals, and that is the last name on each receiver's list. The matching is still stable, because each proposer already has its favourite. Two other stable matchings exist, one of them giving every receiver its first choice, which is what the receivers get when they propose. The order of proposals does not matter: deferred acceptance always returns the proposer-optimal stable matching.",
          zh: "每人都得到最后选择。每个求配者的第一选择都是不同的接受方，所以前三次求配都被暂留，没有人被拒绝：3 次求配后得到 A–X、B–Y、C–Z，而这正是每个接受方列表上的最后一名。这个匹配仍然稳定，因为每个求配者已经得到了最爱。另外还有两个稳定匹配，其中一个让每个接受方都得到第一选择，这正是接受方求配时得到的结果。求配的顺序无关紧要：延迟接受总是返回对求配者最优的稳定匹配。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <MatchTable />}
    </div>
  );
}
