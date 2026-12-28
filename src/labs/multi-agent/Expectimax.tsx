"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { buildTree, EXPECTIMAX_TREES, expectimaxReport, type ExpectimaxReport, type GameTreeNode, type TreeOpponent, type TreePlayer } from "@/lib/algorithms/games";

type TreeId = keyof typeof EXPECTIMAX_TREES;
const TREE_NAMES: Record<TreeId, { en: string; zh: string }> = {
  gamble: { en: "A gamble: one move has a bad leaf among good ones", zh: "一场赌博：某一步在好叶子中藏着一个坏叶子" },
  lab: { en: "The tree above (its default leaves)", zh: "上面的博弈树（默认叶子）" },
  deep: { en: "Three plies, branching 2", zh: "三层，分支数 2" },
};
const MOVE_NAMES = [
  { en: "left", zh: "左边" },
  { en: "middle", zh: "中间" },
  { en: "right", zh: "右边" },
];
export function moveName(i: number, n: number) {
  return n === 2 ? MOVE_NAMES[i === 0 ? 0 : 2] : MOVE_NAMES[i];
}
const fmt = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(2));
const leavesOf = (n: GameTreeNode): number[] => (n.children?.length ? n.children.flatMap(leavesOf) : [n.value!]);

/** Expectimax beside minimax: the same tree, an opponent that minimises against one that picks at random. */
export function Expectimax() {
  const { t, tb } = useT();
  const [id, setId] = useState<TreeId>("gamble");
  const [revealed, setRevealed] = useState(false);
  const tree = useMemo(() => buildTree([...EXPECTIMAX_TREES[id].leaves], EXPECTIMAX_TREES[id].branching), [id]);
  const rep = useMemo(() => expectimaxReport(tree), [tree]);
  const gamble = useMemo(() => expectimaxReport(buildTree([...EXPECTIMAX_TREES.gamble.leaves], 3)), []);
  return (
    <div className="space-y-3 border-t border-line pt-4" data-expectimax={id}>
      <h3 className="font-medium">{t("Expectimax: when the opponent is not trying to beat you", "期望极大（expectimax）：当对手并不想击败你时")}</h3>
      <p className="text-sm">
        {t(
          "Minimax assumes the opponent always picks the move that is worst for MAX. If the opponent instead moves at random (dice, a careless player, nature), its nodes become chance nodes: their value is the average of their children, weighted by the probabilities (uniform here). MAX levels still take the best child. The two rules can choose different moves, and each pays for its assumption when the opponent is the other kind. Alpha-beta pruning also stops working at chance nodes: one unseen child can still move an average anywhere, unless the leaf values are known to lie in a fixed range.",
          "极小极大（minimax）假定对手总是选对 MAX 最不利的一步。如果对手是随机走子（骰子、粗心的玩家、自然），它的节点就成了机会节点（chance node）：其价值是子节点按概率加权的平均（这里取均匀分布）。MAX 层仍取最好的子节点。两条规则可能选出不同的走法，而当对手是另一种类型时，各自都会为自己的假设付出代价。在机会节点上 alpha-beta 剪枝也不再奏效：只要还有一个子节点没看，平均值就仍可能变成任何数，除非已知叶子值落在固定范围内。",
        )}
      </p>
      <Predict
        question={{
          en: "The gamble tree: MAX picks one of three moves, then the opponent picks a leaf. Left leads to 3, 3, 4; middle to 1, 10, 10; right to 2, 2, 2. MAX chooses its move by expectimax (expecting a random opponent), but the opponent actually knows this and plays to minimise. What does MAX score?",
          zh: "赌博树：MAX 从三步中选一步，然后对手选一个叶子。左通向 3、3、4；中通向 1、10、10；右通向 2、2、2。MAX 用 expectimax 选择走法（以为对手是随机的），但对手其实知道这一点，并且要让 MAX 得分最低。MAX 得几分？",
        }}
        options={[
          { en: "3: it plays left, like minimax", zh: "3：它走左，与 minimax 相同" },
          { en: "7: the average of the middle move", zh: "7：中间一步的平均值" },
          { en: "1: it plays middle and the opponent picks the 1", zh: "1：它走中间，对手选了 1" },
        ]}
        answer={gamble.score.expectimax.adversary === 1 ? 2 : 0}
        explanation={{
          en: "1. Expectimax values the moves at 3.33, 7 and 2, so it plays middle; an opponent who minimises then picks the leaf worth 1. Minimax values them at 3, 1 and 2 and plays left, which guarantees 3 against any opponent. Against a random opponent the roles swap: expectimax expects 7, minimax only 3.33.",
          zh: "1。Expectimax 给三步的估值是 3.33、7 和 2，所以它走中间；要让它得分最低的对手于是选价值 1 的叶子。Minimax 的估值是 3、1 和 2，走左，无论对手如何都保证得 3。对手随机时角色互换：expectimax 期望得 7，minimax 只有 3.33。",
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && (
        <>
          <label className="flex min-w-0 max-w-full flex-col gap-0.5 font-mono text-xs text-muted">
            {t("Tree", "博弈树")}
            <select className={`${selectClass} max-w-full`} value={id} onChange={(e) => setId(e.target.value as TreeId)}>
              {(Object.keys(EXPECTIMAX_TREES) as TreeId[]).map((k) => (
                <option key={k} value={k}>
                  {tb(TREE_NAMES[k])}
                </option>
              ))}
            </select>
          </label>
          <ExpectimaxView tree={tree} rep={rep} />
        </>
      )}
    </div>
  );
}

/** Each root move's leaves and values under both opponent models, and what each kind of player scores against each kind of opponent. */
export function ExpectimaxView({ tree, rep }: { tree: GameTreeNode; rep: ExpectimaxReport }) {
  const { t, tb } = useT();
  const n = rep.moves.length;
  const players: TreePlayer[] = ["minimax", "expectimax"];
  const opponents: TreeOpponent[] = ["adversary", "random"];
  const pName = (p: TreePlayer) => (p === "minimax" ? t("minimax player", "minimax 玩家") : t("expectimax player", "expectimax 玩家"));
  const oName = (o: TreeOpponent) => (o === "adversary" ? t("against an adversary", "对手是对抗者") : t("against a random opponent", "对手随机"));
  const same = rep.minimaxMove === rep.expectimaxMove;
  return (
    <div className="space-y-3">
      <p id="expectimax-moves-cap" className="text-sm">
        {t("What each root move is worth if the opponent minimises (minimax) and if it picks at random (expectimax). The leaves are listed left to right.", "如果对手取最小（minimax）以及随机选择（expectimax）时，根节点每一步的价值。叶子按从左到右列出。")}
      </p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs" aria-describedby="expectimax-moves-cap" data-expectimax-moves={rep.moves.map((m) => `${fmt(m.minimax)}/${fmt(m.expectimax)}`).join("|")}>
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal">{t("move", "走法")}</th>
              <th className="pr-4 font-normal">{t("leaves", "叶子")}</th>
              <th className="pr-4 font-normal">{t("vs adversary", "对抗者")}</th>
              <th className="pr-4 font-normal">{t("vs random", "随机")}</th>
              <th className="font-normal">{t("chosen by", "谁会选")}</th>
            </tr>
          </thead>
          <tbody>
            {rep.moves.map((m, i) => (
              <tr key={i} className="border-t border-line">
                <td className="pr-4">{tb(moveName(i, n))}</td>
                <td className="whitespace-nowrap pr-4">{leavesOf(tree.children![i]).join(" ")}</td>
                <td className={`pr-4 ${i === rep.minimaxMove ? "text-solution" : ""}`}>{fmt(m.minimax)}</td>
                <td className={`pr-4 ${i === rep.expectimaxMove ? "text-solution" : ""}`}>{fmt(m.expectimax)}</td>
                <td className="whitespace-nowrap">{[i === rep.minimaxMove ? "minimax" : "", i === rep.expectimaxMove ? "expectimax" : ""].filter(Boolean).join(", ") || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p id="expectimax-score-cap" className="text-sm">
        {t("What MAX scores, by how it chooses its moves (rows) and how the opponent really plays (columns). The adversary knows MAX's strategy and minimises its score; against the random opponent the score is an expectation.", "MAX 的得分：行是它选择走法的方式，列是对手实际的走法。对抗者知道 MAX 的策略并让其得分最低；对手随机时得分是期望值。")}
      </p>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs" aria-describedby="expectimax-score-cap" data-expectimax-score={players.map((p) => opponents.map((o) => fmt(rep.score[p][o])).join(",")).join("|")}>
          <thead>
            <tr className="text-left text-muted">
              <th className="pr-4 font-normal" />
              {opponents.map((o) => (
                <th key={o} className="pr-4 font-normal">
                  {oName(o)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {players.map((p) => (
              <tr key={p} className="border-t border-line">
                <td className="whitespace-nowrap pr-4">{pName(p)}</td>
                {opponents.map((o) => {
                  const best = Math.max(...players.map((q) => rep.score[q][o]));
                  return (
                    <td key={o} className={`pr-4 ${rep.score[p][o] === best ? "text-solution" : ""}`}>
                      {fmt(rep.score[p][o])}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm" data-expectimax-note>
        {same
          ? t(
              `Here both rules pick the ${tb(moveName(rep.minimaxMove, n))} move, so the assumption about the opponent costs nothing; the rules differ only in what they expect to score.`,
              `这里两条规则都选${tb(moveName(rep.minimaxMove, n))}这一步，所以对对手的假设没有代价；两者只是对得分的预期不同。`,
            )
          : t(
              `Minimax plays ${tb(moveName(rep.minimaxMove, n))} and expectimax plays ${tb(moveName(rep.expectimaxMove, n))}. Each is best against the opponent it assumes (green), and loses ${fmt(rep.score.minimax.adversary - rep.score.expectimax.adversary)} or ${fmt(rep.score.expectimax.random - rep.score.minimax.random)} points against the other kind.`,
              `Minimax 走${tb(moveName(rep.minimaxMove, n))}，expectimax 走${tb(moveName(rep.expectimaxMove, n))}。各自在所假设的对手面前最好（绿色），面对另一种对手时分别少得 ${fmt(rep.score.minimax.adversary - rep.score.expectimax.adversary)} 分或 ${fmt(rep.score.expectimax.random - rep.score.minimax.random)} 分。`,
            )}
      </p>
    </div>
  );
}
