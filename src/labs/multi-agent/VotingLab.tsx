"use client";
import { useMemo, useState } from "react";
import { useT } from "@/hooks/useT";
import { Predict } from "@/components/learning/Predict";
import { selectClass } from "@/components/simulation/Controls";
import { bordaScores, bordaWinner, condorcetLoser, condorcetWinner, instantRunoff, majorityCycle, pairwise, parseProfile, pluralityScores, pluralityWinner, RANDOM_PROFILES, RANDOM_VOTERS, randomTable, runoffWinner, VOTE_PRESETS, voters, type RandomRow } from "@/lib/algorithms/voting";

type PresetId = (typeof VOTE_PRESETS)[number]["id"] | "custom";
const presetText = (id: PresetId) => (VOTE_PRESETS.find((p) => p.id === id) ?? VOTE_PRESETS[0]).text;
const scoreLine = (s: Record<string, number>) =>
  Object.keys(s)
    .sort()
    .map((c) => `${c} ${s[c]}`)
    .join(", ");
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : "–");

/** Ballots in, four voting methods out. */
export function VoteExplorer({ initial = "disagree" }: { initial?: PresetId }) {
  const { t } = useT();
  const [preset, setPreset] = useState<PresetId>(initial);
  const [text, setText] = useState(presetText(initial));
  const parsed = useMemo(() => {
    try {
      return { p: parseProfile(text), error: null };
    } catch (e) {
      return { p: null, error: (e as Error).message };
    }
  }, [text]);
  const p = parsed.p;
  const res = p && {
    plurality: pluralityWinner(p),
    borda: bordaWinner(p),
    runoff: runoffWinner(p),
    condorcet: condorcetWinner(p),
    loser: condorcetLoser(p),
    cycle: majorityCycle(p),
    rounds: instantRunoff(p),
    pw: pairwise(p),
  };
  const presetName = (id: PresetId) => (id === "disagree" ? t("four methods, four winners", "四种方法，四个赢家") : id === "cycle" ? t("a majority cycle", "多数循环") : id === "loser" ? t("plurality elects the Condorcet loser", "相对多数选出孔多塞输家") : t("edited", "已编辑"));
  return (
    <div className="space-y-2 border border-line p-3" data-vote={res ? `${preset}|${res.plurality}|${res.borda}|${res.runoff}|${res.condorcet ?? "-"}|${res.cycle ? res.cycle.join(">") : "-"}` : "error"}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex flex-col gap-0.5">
          <span className="font-mono text-muted">{t("example", "示例")}</span>
          <select
            className={selectClass}
            value={preset}
            onChange={(e) => {
              const id = e.target.value as PresetId;
              setPreset(id);
              if (id !== "custom") setText(presetText(id));
            }}
          >
            {(["disagree", "cycle", "loser", "custom"] as PresetId[]).map((id) => (
              <option key={id} value={id}>
                {presetName(id)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <textarea
        aria-label={t("ballots", "选票")}
        className="h-24 w-full border border-line bg-surface p-2 font-mono text-xs"
        wrap="off"
        spellCheck={false}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setPreset("custom");
        }}
      />
      <p className="font-mono text-[11px] text-muted">{t("one line per group of identical ballots: count, then candidates from most to least preferred; ties go to the earlier letter", "每行是一组相同的选票：先写票数，再按从最喜欢到最不喜欢列出候选人；平局时字母靠前者胜")}</p>
      {parsed.error && <p className="font-mono text-xs text-err">{t(`Cannot read the ballots: ${parsed.error}`, `无法读取选票：${parsed.error}`)}</p>}
      {p && res && (
        <>
          <ul className="space-y-1 font-mono text-xs">
            <li>
              <span className="text-muted">{t("plurality (first choices)", "相对多数（plurality，只看第一选择）")}:</span> {scoreLine(pluralityScores(p))} → <span className="text-accent">{res.plurality}</span>
            </li>
            <li>
              <span className="text-muted">{t(`Borda (${p.candidates.length - 1} points for first, …, 0 for last)`, `博尔达计数（Borda，第一名 ${p.candidates.length - 1} 分……最后一名 0 分）`)}:</span> {scoreLine(bordaScores(p))} → <span className="text-accent">{res.borda}</span>
            </li>
            <li>
              <span className="text-muted">{t("instant runoff", "即时决选（instant runoff）")}:</span>{" "}
              {res.rounds.map((r, i) => (
                <span key={i}>
                  {i > 0 ? "; " : ""}
                  {scoreLine(r.counts)}
                  {r.eliminated ? t(`, drop ${r.eliminated}`, `，淘汰 ${r.eliminated}`) : ""}
                </span>
              ))}{" "}
              → <span className="text-accent">{res.runoff}</span>
            </li>
            <li>
              <span className="text-muted">{t("Condorcet winner (beats everyone head to head)", "孔多塞赢家（Condorcet winner，一对一胜过所有人）")}:</span>{" "}
              <span className="text-accent">{res.condorcet ?? (res.cycle ? t(`none: ${res.cycle.join(" beats ")} beats ${res.cycle[0]}`, `无：${res.cycle.join(" 胜 ")} 胜 ${res.cycle[0]}`) : t("none", "无"))}</span>
              {res.loser && <span className="text-muted">{t(`; Condorcet loser: ${res.loser}`, `；孔多塞输家：${res.loser}`)}</span>}
            </li>
          </ul>
          <div className="overflow-x-auto">
            <table className="font-mono text-xs">
              <thead>
                <tr className="text-muted">
                  <th className="pr-3 text-left font-normal">{t("prefer row to column", "偏好行胜于列")}</th>
                  {p.candidates.map((c) => (
                    <th key={c} className="pr-3 font-normal">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.candidates.map((a) => (
                  <tr key={a} className="border-t border-line">
                    <td className="pr-3">{a}</td>
                    {p.candidates.map((b) => (
                      <td key={b} className={`pr-3 text-center ${a === b ? "text-muted" : res.pw[a][b] > res.pw[b][a] ? "text-solution" : res.pw[a][b] < res.pw[b][a] ? "text-muted" : ""}`}>
                        {a === b ? "–" : res.pw[a][b]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm">
            {t(
              `${voters(p)} voters. Each method is a reasonable way to add up the same ballots, and they ${new Set([res.plurality, res.borda, res.runoff, res.condorcet]).size === 1 ? "all agree here" : "do not all agree here"}. Plurality ignores everything but first choices; Borda uses the whole ranking but can be swung by where a candidate sits low on ballots; instant runoff transfers the votes of eliminated candidates; the Condorcet criterion asks who wins every head-to-head majority, and the majority relation need not be transitive.`,
              `共 ${voters(p)} 名投票者。每种方法都是汇总同一批选票的合理方式，而它们在这里${new Set([res.plurality, res.borda, res.runoff, res.condorcet]).size === 1 ? "全都一致" : "并不全都一致"}。相对多数只看第一选择；博尔达计数用到整个排序，但会被候选人在选票低处的位置左右；即时决选把被淘汰候选人的票转给下一选择；孔多塞准则问的是谁赢得每一场一对一的多数对决，而多数关系不一定是传递的。`,
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** How often methods agree on random elections. */
export function VoteTable({ rows = randomTable() }: { rows?: RandomRow[] }) {
  const { t } = useT();
  const r3 = rows[0];
  const r5 = rows[rows.length - 1];
  return (
    <div className="space-y-2" data-vote-table={rows.map((r) => `${r.m}:${r.condorcet}/${r.plurality}/${r.borda}/${r.runoff}/${r.allAgree}/${r.allDiffer}`).join(";")}>
      <div className="overflow-x-auto">
        <table className="font-mono text-xs">
          <thead>
            <tr className="text-left align-bottom text-muted">
              <th className="pr-3 font-normal">{t("candidates", "候选人数")}</th>
              <th className="pr-3 font-normal">{t("Condorcet winner exists", "存在孔多塞赢家")}</th>
              <th className="pr-3 font-normal">{t("elected by: plurality / Borda / runoff", "被选中：相对多数 / 博尔达 / 决选")}</th>
              <th className="font-normal">{t("all three agree / all differ", "三者一致 / 全不同")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.m} className="border-t border-line">
                <td className="pr-3">{r.m}</td>
                <td className="pr-3">{pct(r.condorcet, RANDOM_PROFILES)}</td>
                <td className="pr-3">
                  {pct(r.plurality, r.condorcet)} / {pct(r.borda, r.condorcet)} / {pct(r.runoff, r.condorcet)}
                </td>
                <td>
                  {pct(r.allAgree, RANDOM_PROFILES)} / {pct(r.allDiffer, RANDOM_PROFILES)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="font-mono text-[11px] text-muted">
        {t(`${RANDOM_PROFILES} seeded elections per row, each of ${RANDOM_VOTERS} voters ranking the candidates uniformly at random ("impartial culture"); "elected by" counts only elections that have a Condorcet winner`, `每行 ${RANDOM_PROFILES} 次带种子的选举，每次 ${RANDOM_VOTERS} 名投票者均匀随机地给候选人排序（“公正文化”，impartial culture）；“被选中”只统计存在孔多塞赢家的选举`)}
      </p>
      <p className="text-sm">
        {t(
          `With 3 candidates a Condorcet winner exists in ${pct(r3.condorcet, RANDOM_PROFILES)} of these elections, so the other ${pct(RANDOM_PROFILES - r3.condorcet, RANDOM_PROFILES)} have a majority cycle; with 5 candidates it drops to ${pct(r5.condorcet, RANDOM_PROFILES)}. When there is one, plurality misses it most often and instant runoff least. Arrow's theorem says no ranked method for three or more candidates can satisfy a short list of reasonable conditions at once (unanimity, independence of irrelevant alternatives, no dictator), so every method here gives something up. Random ballots are a pessimistic model: real electorates with shared structure (for example, opinions along one left–right axis) have Condorcet winners far more often.`,
          `3 个候选人时，这些选举中有 ${pct(r3.condorcet, RANDOM_PROFILES)} 存在孔多塞赢家，其余 ${pct(RANDOM_PROFILES - r3.condorcet, RANDOM_PROFILES)} 出现多数循环；5 个候选人时降到 ${pct(r5.condorcet, RANDOM_PROFILES)}。在存在孔多塞赢家时，相对多数最常错过它，即时决选最少。阿罗定理（Arrow's theorem）指出，对三个或更多候选人，没有任何排序投票方法能同时满足一小组合理条件（一致性、无关选项独立性、非独裁），所以这里的每种方法都放弃了某些东西。随机选票是一个悲观的模型：具有共同结构的真实选民（例如观点沿一条左右轴分布）出现孔多塞赢家的频率要高得多。`,
        )}
      </p>
    </div>
  );
}

/** Voting: aggregating preferences in the Multi-Agent Lab. */
export function VotingLab() {
  const { t } = useT();
  const [revealed, setRevealed] = useState(false);
  const rows = useMemo(() => randomTable(), []);
  const share = rows[0].condorcet / RANDOM_PROFILES;
  return (
    <div className="space-y-3" data-voting-lab>
      <h3 className="font-medium">{t("Voting: turning many rankings into one choice", "投票：把许多排序变成一个选择")}</h3>
      <p className="text-sm">
        {t(
          "When agents must make one joint choice from their individual preferences, a voting rule (a social choice function) maps a profile of ranked ballots to a winner. Different rules embody different ideas of what the group wants, and on the same ballots they can elect different candidates. Edit the ballots below or pick an example.",
          "当多个智能体必须根据各自的偏好做出一个共同选择时，投票规则（社会选择函数，social choice function）把一组排序选票映射为一个赢家。不同的规则体现了对“群体想要什么”的不同理解，在同一批选票上它们可能选出不同的候选人。可以编辑下面的选票或选一个示例。",
        )}
      </p>
      <VoteExplorer />
      <Predict
        question={{
          en: `Three candidates, ${RANDOM_VOTERS} voters, and every voter ranks the candidates uniformly at random. In what share of such elections is there a Condorcet winner?`,
          zh: `三个候选人、${RANDOM_VOTERS} 名投票者，每名投票者均匀随机地给候选人排序。在这样的选举中，有多大比例存在孔多塞赢家？`,
        }}
        options={[
          { en: "Always: majorities are transitive", zh: "总是存在：多数关系是传递的" },
          { en: "About 90%", zh: "约 90%" },
          { en: "About 70%", zh: "约 70%" },
          { en: "About half", zh: "约一半" },
        ]}
        answer={share > 0.85 && share < 0.95 ? 1 : share >= 0.65 && share <= 0.75 ? 2 : 3}
        explanation={{
          en: `${pct(rows[0].condorcet, RANDOM_PROFILES)} of ${RANDOM_PROFILES} seeded elections. Each voter's ranking is transitive, but the majority relation built from them need not be: in the rest, A beats B, B beats C and C beats A. As the number of voters grows the share for three candidates approaches about 91%, and it falls as candidates are added.`,
          zh: `${RANDOM_PROFILES} 次带种子选举中的 ${pct(rows[0].condorcet, RANDOM_PROFILES)}。每名投票者的排序是传递的，但由它们构成的多数关系不一定是：其余的选举里 A 胜 B、B 胜 C、C 又胜 A。随着投票者增多，三个候选人时的比例趋近约 91%，候选人越多比例越低。`,
        }}
        onReveal={() => setRevealed(true)}
      />
      {revealed && <VoteTable rows={rows} />}
    </div>
  );
}
