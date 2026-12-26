/**
 * Research-methods questions for the meta-reasoning sandbox: power, pre-registration, peeking against sequential tests,
 * Holm's correction and the winner's curse. Original questions, NOT official UBC examination questions, and not part
 * of the course modules: they sit under the meta-reasoning lab, which is not counted towards course mastery.
 * Every numerical answer is checked against the lab's own statistics code in src/tests/questions.test.ts.
 */
import { B, type Question } from "./types";

export const METHODS_QUESTIONS: Question[] = [
  {
    id: "meta-reasoning-1",
    module: "meta-reasoning",
    kind: "numeric",
    tags: ["calculation"],
    tolerance: 0.001,
    prompt: B(
      "A new controller is compared with the old one on the same 180 instances. It solves 6 instances the old one fails, and fails 1 instance the old one solves; on the rest they agree. What is the two-sided sign-test p-value?",
      "在同样的 180 个实例上比较新旧两个控制器。新控制器解出了 6 个旧控制器失败的实例，又在 1 个旧控制器解出的实例上失败；其余实例两者一致。双侧符号检验（sign test）的 p 值是多少？",
    ),
    answer: 0.125,
    why: B(
      "Only the 7 instances where they disagree carry information. If neither controller is better, each disagreement is a fair coin, so the count of rescues is Binomial(7, 1/2). P(X ≥ 6) = (C(7,6) + C(7,7)) / 2⁷ = (7 + 1) / 128 = 0.0625. Two-sided doubles it: p = 0.125.",
      "只有两者不一致的 7 个实例带有信息。如果两个控制器一样好，每次不一致都是一次公平的抛硬币，所以挽救的次数服从 Binomial(7, 1/2)。P(X ≥ 6) = (C(7,6) + C(7,7)) / 2⁷ = (7 + 1) / 128 = 0.0625。双侧要乘以 2：p = 0.125。",
    ),
    whyNot: B(
      "0.0625 is the one-sided value. Dividing by 180 treats the 173 ties as evidence; ties say nothing about which controller is better. 6/7 ≈ 0.86 is the share of rescues, not a probability under the null.",
      "0.0625 是单侧的值。除以 180 是把 173 个平局也当作证据；平局并不说明哪个控制器更好。6/7 ≈ 0.86 是挽救所占的比例，不是零假设下的概率。",
    ),
    assumption: B("Instances are independent and, under the null hypothesis, each disagreement is equally likely to go either way.", "实例相互独立；在零假设下，每次不一致向两边倾斜的可能性相同。"),
    misconception: B("A 6-to-1 split is overwhelming evidence. With only 7 informative instances, a split this lopsided happens by chance one time in eight.", "6 比 1 的比分是压倒性的证据。只有 7 个有信息的实例时，这样一边倒的比分凭偶然每 8 次就会出现 1 次。"),
  },
  {
    id: "meta-reasoning-2",
    module: "meta-reasoning",
    kind: "numeric",
    tags: ["calculation", "assumption"],
    prompt: B(
      "A pilot on 30 instances finds that a solver setting changes the log of the read count by −0.1 on average, with standard deviation 0.2. Using the normal approximation n = ((1.96 + 0.84) × σ / δ)², how many instances does a two-sided 5% test need for 80% power, rounded up?",
      "在 30 个实例上的预实验发现，某个求解器设置使读取次数的对数平均变化 −0.1，标准差 0.2。用正态近似 n = ((1.96 + 0.84) × σ / δ)²，双侧 5% 检验要达到 80% 功效（power）需要多少个实例（向上取整）？",
    ),
    answer: 32,
    why: B(
      "1.96 is the two-sided 5% critical value and 0.84 the normal quantile for 80% power. (1.96 + 0.84) × 0.2 / 0.1 = 2.8 × 2 = 5.6, and 5.6² = 31.36, so 32 instances. This is the calculation the planning lab runs on the robot with 4 balls, where the pilot asked for 25.",
      "1.96 是双侧 5% 的临界值，0.84 是 80% 功效对应的正态分位数。(1.96 + 0.84) × 0.2 / 0.1 = 2.8 × 2 = 5.6，5.6² = 31.36，所以需要 32 个实例。规划实验室在 4 个球的机器人上做的就是这个计算，那里的预实验要求 25 个。",
    ),
    whyNot: B(
      "31 rounds down and falls just short of 80% power. 16 forgets to square. 30 copies the pilot's size, which was not chosen for power at all.",
      "31 是向下取整，功效略低于 80%。16 忘了平方。30 照搬了预实验的规模，而那个规模根本不是按功效选的。",
    ),
    assumption: B("The pilot's mean and spread are close to the truth, and the mean log ratio is roughly normal over that many instances.", "预实验的均值和离散程度接近真实值，并且在这么多实例上对数比率的均值近似正态。"),
    misconception: B("A sample size is a matter of taste. It follows from the effect you want to detect, its noise, the error rate and the power you accept.", "样本量是个人喜好。它由想要检测的效果、效果的噪声、可接受的错误率和功效决定。"),
  },
  {
    id: "meta-reasoning-3",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "calculation"],
    prompt: B(
      "Everything else fixed, the true effect turns out to be half the size the pilot suggested. How does the number of instances needed for the same power change?",
      "其他条件不变，真实效果只有预实验所示的一半。要达到同样的功效，所需实例数如何变化？",
    ),
    options: [B("It doubles", "翻倍"), B("It quadruples", "变为 4 倍"), B("It grows by √2", "乘以 √2"), B("It stays the same", "不变")],
    answer: 1,
    why: B(
      "n is proportional to (σ / δ)². Halving δ doubles σ / δ, and squaring makes that a factor of 4. In the planning lab the pilot asked for 25 instances; the same formula with half the effect asks for 99.",
      "n 与 (σ / δ)² 成正比。δ 减半使 σ / δ 翻倍，平方后就是 4 倍。在规划实验室里，预实验要求 25 个实例；同一公式在效果减半时要求 99 个。",
    ),
    whyNot: B(
      "Doubling forgets the square: the standard error shrinks only with √n. √2 inverts the relationship. 'Unchanged' would mean the test's power does not depend on the effect size.",
      "翻倍忘了平方：标准误只随 √n 缩小。√2 把关系弄反了。“不变”意味着检验的功效与效果大小无关。",
    ),
    assumption: B("The noise σ and the error rates stay the same; only the effect size changes.", "噪声 σ 和错误率不变，只有效果大小改变。"),
    misconception: B("A small effect needs only a little more data. Detecting it costs quadratically more.", "小效果只需要多一点数据。检测它的代价是平方级增长的。"),
  },
  {
    id: "meta-reasoning-4",
    module: "meta-reasoning",
    kind: "tf",
    tags: ["concept", "failure"],
    prompt: B(
      "True or false: checking a fixed-size sign test after every new instance, and stopping the first time p < 0.05, leaves the false-alarm rate where the single test at the planned size has it.",
      "判断：每加入一个新实例就检查一次固定样本量的符号检验，第一次 p < 0.05 就停止，这样的误报率与在计划样本量上只做一次检验时相同。",
    ),
    answer: false,
    why: B(
      "Each look is another chance for noise alone to cross the line, and you stop on the first crossing, so the false alarms add up. In the meta lab's simulation with no real effect, peeking more than doubled the false-alarm rate of the single test (about 2% to about 5%). A sequential test such as Wald's SPRT is built for repeated looks: its thresholds are set so that the error rates hold however often you check.",
      "每看一次，单凭噪声就多一次越线的机会，而你在第一次越线时就停下，所以误报会累积。在元推理实验室没有真实效果的模拟中，偷看（peeking）使单次检验的误报率翻了一倍多（约 2% 升到约 5%）。像 Wald 的 SPRT 这样的序贯检验（sequential test）就是为反复查看设计的：它的阈值使错误率无论查看多少次都成立。",
    ),
    whyNot: B(
      "'True' treats each look as if it were the only one. The 5% guarantee of a p-value holds for one test at a sample size fixed in advance.",
      "“正确”把每次查看都当作唯一的一次。p 值的 5% 保证只对事先固定样本量的一次检验成立。",
    ),
    assumption: B("There is no real effect, so every rejection is a false alarm.", "没有真实效果，所以每次拒绝都是误报。"),
    misconception: B("Looking at data cannot change it, so looking cannot hurt. The data do not change, but the stopping rule does, and the error rate belongs to the rule.", "看数据不会改变数据，所以看一看无害。数据没变，但停止规则变了，而错误率属于规则。"),
  },
  {
    id: "meta-reasoning-5",
    module: "meta-reasoning",
    kind: "numeric",
    tags: ["calculation", "tracing"],
    prompt: B(
      "Three pre-registered tests give p = 0.01, 0.04 and 0.03. Using Holm's step-down correction at a family-wise level of 0.05, how many hypotheses are rejected?",
      "三个预注册检验给出 p = 0.01、0.04 和 0.03。在族错误率 0.05 下使用 Holm 逐步校正，拒绝了几个假设？",
    ),
    answer: 1,
    why: B(
      "Sort the p-values: 0.01, 0.03, 0.04. Compare the smallest with 0.05 / 3 ≈ 0.0167: 0.01 is below it, so reject. Compare the next with 0.05 / 2 = 0.025: 0.03 is above it, so stop and keep this and every later hypothesis. One rejection. Equivalently, the Holm-adjusted p-values are 0.03, 0.06 and 0.06.",
      "把 p 值排序：0.01、0.03、0.04。最小的与 0.05 / 3 ≈ 0.0167 比较：0.01 更小，拒绝。下一个与 0.05 / 2 = 0.025 比较：0.03 更大，于是停止，保留它及其后所有假设。拒绝 1 个。等价地，Holm 调整后的 p 值为 0.03、0.06 和 0.06。",
    ),
    whyNot: B(
      "3 ignores the multiple testing: each p is below 0.05 on its own. 0 applies too strict a threshold to the smallest p (0.01 < 0.0167 already passes). 2 forgets that Holm stops at the first failure.",
      "3 忽略了多重检验：每个 p 单独看都低于 0.05。0 错把更严格的阈值用在了第一个检验上（0.01 < 0.0167 已经通过）。2 忘了 Holm 在第一次失败时就停止。",
    ),
    assumption: B("Holm controls the chance of any false rejection among the three, under any dependence between the tests.", "无论检验之间如何相关，Holm 都控制三者中出现任何一个错误拒绝的概率。"),
    misconception: B("Each test is judged on its own, so running more tests is free. With three tests at 5% each, the chance of at least one false alarm can approach 15%.", "每个检验单独判断，所以多做检验没有代价。三个各 5% 的检验，至少一次误报的概率可接近 15%。"),
  },
  {
    id: "meta-reasoning-6",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "failure"],
    prompt: B(
      "You run 14 restart settings on the same 20 formulas and keep the one with the fewest reads. On fresh formulas its advantage over the default shrinks. What is the most likely reason?",
      "你在同样的 20 个公式上运行 14 种重启设置，保留读取最少的那个。在新公式上，它相对默认的优势缩小了。最可能的原因是什么？",
    ),
    options: [
      B("The winner was picked partly for noise that happened to favour it on those 20 formulas (the winner's curse)", "选出的赢家部分是因为噪声恰好在那 20 个公式上偏向它（赢家诅咒，winner's curse）"),
      B("Fresh formulas are always harder than the ones used for tuning", "新公式总是比调参用的更难"),
      B("The solver remembers the training formulas and solves them faster", "求解器记住了训练公式，所以解得更快"),
      B("Fourteen settings are too few to find the best one", "14 种设置太少，找不到最好的"),
    ],
    answer: 0,
    why: B(
      "Each setting's measured reads are its true cost plus noise. Taking the minimum of 14 noisy measurements favours settings whose noise was lucky, so the winner's measured advantage overstates its true one. New formulas draw new noise, and the estimate regresses towards the truth. In the planning lab the batch winner ranked 8th on held-out formulas.",
      "每个设置测得的读取次数是真实代价加噪声。从 14 个有噪声的测量中取最小值，会偏向噪声运气好的设置，所以赢家测得的优势夸大了它的真实优势。新公式带来新的噪声，估计值向真实值回归。在规划实验室里，批次赢家在留出公式上排第 8。",
    ),
    whyNot: B(
      "The fresh formulas come from the same generator, so they are not harder on average. A CDCL solver keeps nothing between runs. More settings would make the curse worse, not better: the more candidates, the luckier the best-looking one tends to be.",
      "新公式来自同一个生成器，平均来说并不更难。CDCL 求解器在两次运行之间什么也不保留。更多设置会让诅咒更严重而不是更轻：候选越多，看起来最好的那个往往越幸运。",
    ),
    assumption: B("The training and fresh formulas come from the same distribution.", "训练公式和新公式来自同一分布。"),
    misconception: B("The best measured result is an unbiased estimate of the best option. Selection on noisy estimates biases the winner's estimate upwards; only data not used for choosing can measure it fairly.", "测得的最好结果是对最佳选项的无偏估计。在有噪声的估计上做选择会使赢家的估计偏高；只有没用于选择的数据才能公平地衡量它。"),
  },
  {
    id: "meta-reasoning-7",
    module: "meta-reasoning",
    kind: "tf",
    tags: ["concept", "assumption"],
    prompt: B(
      "True or false: a pre-registered test that comes out non-significant (p = 0.125 from 6 rescues and 1 loss) shows that the new controller has no effect.",
      "判断：一次预注册检验结果不显著（6 次挽救、1 次损失，p = 0.125），这表明新控制器没有效果。",
    ),
    answer: false,
    why: B(
      "Absence of evidence is not evidence of absence when the test was weak. With rescue and loss rates like those, a test on 180 instances has only about 32% power, so it misses a real effect two times in three. The meta lab's power calculation asked for about 420 instances, and on 420 fresh ones the same rule won 14 to 3.",
      "当检验很弱时，没有证据不等于没有效果的证据。在那样的挽救率和损失率下，180 个实例的检验只有约 32% 的功效，三次里有两次会漏掉真实效果。元推理实验室的功效计算要求约 420 个实例，在 420 个新实例上，同一规则以 14 比 3 获胜。",
    ),
    whyNot: B(
      "'True' reads p > 0.05 as proof of the null. A p-value measures how surprising the data would be if there were no effect; it says nothing on its own about how likely the effect is to be zero.",
      "“正确”把 p > 0.05 当成零假设的证明。p 值衡量的是如果没有效果，数据会有多出人意料；它本身并不说明效果为零的可能性有多大。",
    ),
    assumption: B("The test's power against the effect size of interest is known; here it was low.", "已知检验对所关心的效果大小的功效；这里它很低。"),
    misconception: B("Pre-registration makes any result conclusive. It protects against flexible analysis, not against a sample too small to answer the question.", "预注册让任何结果都具有决定性。它防止的是灵活的分析，而不是防止样本太小、回答不了问题。"),
  },
  {
    id: "meta-reasoning-8",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "failure"],
    prompt: B(
      "A registered report. Locked plan: paired sign test on 420 instances, two-sided, α = 0.05. Outcome: 6 wins and 0 losses after 184 instances; the authors stopped when p first fell below 0.05. What does the report flag?",
      "一份注册报告。锁定的计划：420 个实例上的配对符号检验，双侧，α = 0.05。结果：184 个实例后胜 6 负 0；作者在 p 第一次低于 0.05 时停了下来。报告标出了什么问题？",
    ),
    options: [
      B("The planned sample was not reached: stopping at the first p < 0.05 is peeking", "没有达到计划样本量：在 p 第一次低于 0.05 时停止就是偷看"),
      B("The test was switched", "换了检验"),
      B("The outcome goes against the hypothesis", "结果与假设相反"),
      B("Nothing: p = 0.031 is below 0.05", "没有问题：p = 0.031 低于 0.05"),
    ],
    answer: 0,
    why: B(
      "The plan fixed 420 instances, and only 184 were used. On its own the outcome would count as support (6 to 0 gives p = 2/64 ≈ 0.031), but the stopping rule was 'whenever p < 0.05', which is not the rule the 5% was computed for. In the meta lab's simulation, peeking like this more than doubled the false-alarm rate of the single test.",
      "计划固定了 420 个实例，实际只用了 184 个。单看结果会算作支持（6 比 0 给出 p = 2/64 ≈ 0.031），但停止规则是“只要 p < 0.05 就停”，而 5% 并不是按这个规则算出来的。在元推理实验室的模拟中，这样偷看使单次检验的误报率翻了一倍多。",
    ),
    whyNot: B(
      "The test is the planned sign test, so it was not switched. 6 wins to 0 losses points the planned way. 'Nothing' reads the p-value without the stopping rule that produced it.",
      "检验就是计划中的符号检验，并没有换。胜 6 负 0 指向计划的方向。“没有问题”只看 p 值，却不看产生它的停止规则。",
    ),
    assumption: B("The 5% error rate of a fixed-size test holds only if the size is fixed before the data are seen.", "固定样本量检验的 5% 错误率，只有在看到数据之前就固定样本量时才成立。"),
    misconception: B("A p-value below 0.05 means the same thing however the data were collected. The stopping rule is part of the test.", "p 值低于 0.05 的含义与数据怎么收集无关。停止规则是检验的一部分。"),
  },
  {
    id: "meta-reasoning-9",
    module: "meta-reasoning",
    kind: "tf",
    tags: ["concept", "assumption"],
    prompt: B(
      "True or false: locked plan, the 95% interval of the geometric-mean ratio on 25 instances (support if it lies below 1). Outcome on 30 instances: ratio × 0.97, interval 0.90–1.04. The report shows that the new setting has no effect.",
      "判断：锁定的计划是 25 个实例上几何平均比率的 95% 区间（低于 1 即为支持）。30 个实例上的结果：比率 × 0.97，区间 0.90–1.04。报告表明新设置没有效果。",
    ),
    answer: false,
    why: B(
      "The interval contains 1, so the report is inconclusive, not 'no effect'. It also contains savings of up to 10%, so an effect of the size the plan hoped for is still possible. The sample was reached (30 of 25) and the test was the planned one; the data simply do not decide.",
      "区间包含 1，所以报告是“不确定”，而不是“没有效果”。区间也包含最多 10% 的节省，所以计划所期望大小的效果仍然可能存在。样本量已达到（25 个中用了 30 个），检验也是计划中的那个；只是数据没有给出结论。",
    ),
    whyNot: B("'True' turns an interval that includes 1 into proof that the ratio is 1. Only an interval narrowly around 1 could show that any effect is small.", "“正确”把包含 1 的区间当成比率等于 1 的证明。只有紧紧围绕 1 的窄区间，才能表明任何效果都很小。"),
    assumption: B("The interval describes the values of the ratio the data are compatible with.", "区间描述的是与数据相容的比率取值。"),
    misconception: B("Not significant means no effect. It means the data are compatible both with no effect and with the effect you hoped for.", "不显著就是没有效果。它的意思是数据既与没有效果相容，也与你期望的效果相容。"),
  },
  {
    id: "meta-reasoning-10",
    module: "meta-reasoning",
    kind: "numeric",
    tags: ["calculation", "tracing"],
    prompt: B(
      "Locked plan: a sequential sign test (SPRT) for a win share p₁ = 6/7 against 1/2, α = 0.05, β = 0.2, at most 420 instances. Each win adds ln(2p₁) ≈ 0.539 to the log-likelihood ratio, each loss adds ln(2(1 − p₁)) ≈ −1.253, ties add nothing; stop for an effect at ln(0.8 / 0.05) ≈ 2.773. The recorded looks are 0 + + 0 + + + + + (one per instance). At which look should the study have stopped?",
      "锁定的计划：序贯符号检验（SPRT），胜率 p₁ = 6/7 对 1/2，α = 0.05，β = 0.2，至多 420 个实例。每次胜使对数似然比加 ln(2p₁) ≈ 0.539，每次负加 ln(2(1 − p₁)) ≈ −1.253，平局不变；达到 ln(0.8 / 0.05) ≈ 2.773 时因有效果而停止。记录的查看依次为 0 + + 0 + + + + +（每个实例一次）。研究应在第几次查看时停止？",
    ),
    answer: 8,
    why: B(
      "With no losses, the ratio grows by 0.539 per win: 5 wins give 2.695, still below 2.773, and the 6th win gives 3.234, above it. The wins come at looks 2, 3, 5, 6, 7 and 8, so the 6th win, and the stop, is at look 8. The study recorded 9 looks, one more than the plan allowed, and the report flags that.",
      "没有负的情况下，每次胜使比值增加 0.539：5 次胜为 2.695，仍低于 2.773；第 6 次胜为 3.234，超过了它。胜出现在第 2、3、5、6、7、8 次查看，所以第 6 次胜，也就是停止点，在第 8 次查看。研究记录了 9 次查看，比计划多了一次，报告会标出这一点。",
    ),
    whyNot: B("6 counts wins instead of looks: ties are looks too. 9 is where the study stopped, not where the plan said. 5 stops one win too early, at 2.695.", "6 数的是胜的次数而不是查看次数：平局也是查看。9 是研究停下的地方，而不是计划规定的地方。5 早了一次胜，在 2.695 处。"),
    assumption: B("The bounds guarantee the planned error rates only if the study stops the first time a bound is crossed.", "只有在第一次越过边界时就停止，边界才能保证计划的错误率。"),
    misconception: B("A sequential test lets you look and stop whenever you like. It lets you look after every instance, but the stopping points are fixed by the bounds.", "序贯检验允许你随时查看、随时停止。它允许每个实例后都查看，但停止点由边界固定。"),
  },
  {
    id: "meta-reasoning-11",
    module: "meta-reasoning",
    kind: "numeric",
    tags: ["calculation"],
    tolerance: 0.005,
    prompt: B(
      "A ratio test on 25 instances (95% interval, two-sided) has a per-instance SD of the log cost ratio of 0.169. Its sensitivity is the smallest saving it detects with 80% power: the ratio r with ln r = −(1.96 + 0.84) × 0.169 / √25. What is r, to two decimals?",
      "一个在 25 个实例上的比率检验（95% 区间，双侧），每个实例对数代价比的标准差为 0.169。它的灵敏度（sensitivity）是以 80% 功效能检测到的最小节省：满足 ln r = −(1.96 + 0.84) × 0.169 / √25 的比率 r。r 是多少（保留两位小数）？",
    ),
    answer: 0.91,
    why: B(
      "(1.96 + 0.84) × 0.169 / 5 = 0.0946, and e^−0.0946 = 0.910. The test has 80% power for savings to ×0.91 or below (9% or more); a true saving of 5% would usually be missed, so an inconclusive result from this test cannot rule it out.",
      "(1.96 + 0.84) × 0.169 / 5 = 0.0946，e^−0.0946 = 0.910。这个检验对节省到 ×0.91 或以下（9% 或更多）有 80% 功效；真实节省 5% 通常会被漏掉，所以这个检验得出“不确定”时不能排除它。",
    ),
    whyNot: B(
      "0.94 uses 1.96 alone, which gives a 50% chance of detection, not 80%. 0.62 forgets to divide by √25. 0.98 divides by 25 instead of its square root.",
      "0.94 只用了 1.96，这对应 50% 的检出概率，而不是 80%。0.62 忘了除以 √25。0.98 除以 25 而不是它的平方根。",
    ),
    assumption: B("The SD measured in the pilot is the true spread, and the log ratios are close to normal.", "预实验测得的标准差就是真实离散，且对数比率接近正态。"),
    misconception: B("An inconclusive test shows there is no effect. It only shows there is no effect at least as large as its sensitivity, with 80% assurance.", "检验不确定就说明没有效果。它只说明（以 80% 的把握）没有至少与其灵敏度一样大的效果。"),
  },
  {
    id: "meta-reasoning-12",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "failure"],
    prompt: B(
      "Six disjoint pilots of 30 instances on the towers measured SDs of the log ratio from 0.166 to 0.360. The test (non-inferiority, 10% margin, true mean log ratio about 0.034) was planned from the pilot with SD 0.166, which asked for 59 instances. What is the most likely consequence?",
      "积木塔上六个互不重叠、各 30 个实例的预实验，测得对数比率的标准差从 0.166 到 0.360。检验（非劣效，界值 10%，真实对数比率均值约 0.034）是根据标准差 0.166 的那个预实验计划的，要求 59 个实例。最可能的后果是什么？",
    ),
    options: [
      B("The test is underpowered: with a spread near 0.3, 59 instances give it roughly a one-in-three chance instead of 80%", "检验功效不足：离散接近 0.3 时，59 个实例只有大约三分之一的机会，而不是 80%"),
      B("Nothing: power depends on the mean, not on the spread", "没有影响：功效取决于均值，而不是离散"),
      B("The test is wasteful: a low pilot SD makes the plan too large", "检验浪费：预实验标准差偏低会让计划过大"),
      B("The margin adjusts itself to the spread, so the plan stays valid", "界值会随离散自动调整，所以计划仍然有效"),
    ],
    answer: 0,
    why: B(
      "Power is Φ((ln 1.1 − 0.034) / (σ / √59) − 1.96). With σ = 0.166 it is about 0.81; with σ = 0.3 it falls to about 0.35. A pilot that happens to see little spread plans too small a test; in the lab the fixed 59-instance test came out unclear, and re-estimating the spread halfway pushed it to 200 instances, where it passed.",
      "功效为 Φ((ln 1.1 − 0.034) / (σ / √59) − 1.96)。σ = 0.166 时约为 0.81；σ = 0.3 时降到约 0.35。恰好看到较小离散的预实验会计划出过小的检验；在实验室里，固定的 59 个实例检验结果不明确，而中途重估离散把它推到 200 个实例，在那里通过了。",
    ),
    whyNot: B(
      "The spread sets the standard error, so it enters power as directly as the mean does. A low SD shrinks the plan, not enlarges it. The margin is fixed in advance and never moves with the data.",
      "离散决定标准误，所以它和均值一样直接影响功效。偏低的标准差会让计划变小，而不是变大。界值是事先固定的，从不随数据移动。",
    ),
    assumption: B("The true spread is near the middle of the six pilots, not at the lowest one.", "真实离散接近六个预实验的中间，而不是最低的那个。"),
    misconception: B("A power calculation is exact once the pilot is run. Its inputs are estimates from 30 instances, and the planned size inherits their noise.", "预实验做完后，功效计算就是精确的。它的输入是 30 个实例的估计，计划的规模继承了它们的噪声。"),
  },
  {
    id: "meta-reasoning-13",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "failure"],
    prompt: B(
      "In 1,500 synthetic studies with no true difference, each non-inferiority test (10% margin) was sized for 80% power from its own 30-instance pilot. Among the studies that ran a test, only 70.9% passed. What is the main reason the plans fell short of 80%?",
      "在 1,500 次没有真实差异的合成研究中，每个非劣效检验（界值 10%）都根据它自己的 30 实例预实验按 80% 功效确定规模。在进行了检验的研究中，只有 70.9% 通过。计划达不到 80% 的主要原因是什么？",
    ),
    options: [
      B("The pilot's mean and SD are noisy estimates, and a pilot that happened to look good planned a test too small for the truth", "预实验的均值和标准差是有噪声的估计，碰巧看起来好的预实验计划出的检验对真实情况来说太小"),
      B("The normal approximation behind the power formula is badly wrong at these sizes", "功效公式背后的正态近似在这些规模下严重错误"),
      B("The tests were stopped early, which is a form of peeking", "检验被提前停止，这是一种偷看"),
      B("A 10% margin is too wide for any test to reach 80% power", "10% 的界值太宽，任何检验都达不到 80% 功效"),
    ],
    answer: 0,
    why: B(
      "Power is computed as if the pilot's estimates were the truth. When the pilot's mean happens to sit further from the margin, or its SD happens to be small, the formula asks for few instances, and those tests are underpowered for the real effect; the opposite errors only make tests bigger, which cannot push power above 100%. On the same seeds, 60- and 90-instance pilots lifted the pass rate to 75.0% and 77.2%.",
      "功效的计算把预实验的估计当作真值。当预实验的均值碰巧离界值更远，或标准差碰巧偏小时，公式只要求很少的实例，这些检验对真实效果来说功效不足；相反方向的误差只会让检验更大，而功效不可能超过 100%。在相同种子上，60 和 90 实例的预实验把通过率提高到 75.0% 和 77.2%。",
    ),
    whyNot: B(
      "The approximation is close at 30 or more instances, and the same formula reaches 80% when it is given the true mean and SD. Every test ran to its planned size, so nothing was stopped early. The margin is not too wide: a wider margin makes non-inferiority easier to show, not harder.",
      "在 30 个或更多实例时近似是接近的，而且给定真实均值和标准差时同一公式能达到 80%。每个检验都运行到计划规模，所以没有提前停止。界值并不太宽：更宽的界值让非劣效更容易显示，而不是更难。",
    ),
    assumption: B("The pilot comes from the same distribution as the test instances, and its size is the only thing that changes.", "预实验与检验实例来自同一分布，只有它的规模改变。"),
    misconception: B("A test sized for 80% power has an 80% chance of passing. That holds only if the effect and spread it was sized from are the true ones.", "按 80% 功效确定规模的检验有 80% 的机会通过。只有当用来确定规模的效果和离散是真实值时才成立。"),
  },
  {
    id: "meta-reasoning-14",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "failure"],
    prompt: B(
      "A 180-seed pilot shows 6 rescues and 1 loss. An exact sign test sized from it for 80% power needs 420 seeds, and at those rates it has 81% power. Now take the 6-and-1 rates as the truth, draw a fresh 180-seed pilot, size the test from that pilot the same way, run it, and repeat 1,000 times. About how often does the test pass?",
      "一个 180 种子的预实验显示挽救 6 个、丢 1 个。由它按 80% 功效确定规模的精确符号检验需要 420 个种子，在这些比率下功效为 81%。现在把 6 和 1 的比率当作真值，抽一个新的 180 种子预实验，用同样方式由它确定检验规模，运行，并重复 1,000 次。检验大约多久通过一次？",
    ),
    options: [
      B("About 61% of the time", "约 61% 的时候"),
      B("About 81% of the time, as planned", "约 81% 的时候，与计划一致"),
      B("About 95% of the time, because pilots that overestimate the effect are rare", "约 95% 的时候，因为高估效应的预实验很少"),
      B("About 5% of the time, the false-alarm rate", "约 5% 的时候，即误报率"),
    ],
    answer: 0,
    why: B(
      "With only 7 disagreements in the pilot, its rescue and loss rates are very noisy. A fresh pilot that happens to show 8 rescues and no loss asks for a small test, which is underpowered for the true rates; one with 4 and 2 asks for a huge one or shows no edge (9.1% of pilots plan no test at all). Power is capped at 100%, so the oversized tests cannot make up for the undersized ones: the simulation passes 60.8% of the time. The lab's notebook calculator shows the same number as achieved power.",
      "预实验中只有 7 次分歧，挽救和丢失的比率噪声很大。碰巧显示 8 次挽救、0 次丢失的新预实验只要求很小的检验，对真实比率来说功效不足；显示 4 和 2 的预实验要求巨大的检验或显示不出优势（9.1% 的预实验根本没有计划检验）。功效以 100% 为上限，所以过大的检验弥补不了过小的检验：模拟通过 60.8%。实验笔记本的计算器把同一数字显示为实际功效 (achieved power)。",
    ),
    whyNot: B(
      "81% is the power if the pilot measured the rates exactly, which a 7-disagreement pilot cannot do. 95% would need the noisy pilots to err only toward larger tests. 5% is the false-alarm rate when there is no effect at all, but here the effect is real by construction.",
      "81% 是预实验精确测得比率时的功效，而只有 7 次分歧的预实验做不到。95% 要求有噪声的预实验只朝更大的检验出错。5% 是完全没有效应时的误报率，而这里的效应按构造是真实的。",
    ),
    assumption: B("The pilot and the test seeds come from the same distribution, and the pilot's rates are the truth.", "预实验和检验种子来自同一分布，且预实验的比率就是真值。"),
    misconception: B("The planned power of a test is its chance of passing. It is that chance only if the effect it was sized from is exact; with a noisy pilot the achieved power is lower.", "检验的计划功效就是它通过的机会。只有当用来确定规模的效应是精确的时才如此；预实验有噪声时，实际功效更低。"),
  },
  {
    id: "meta-reasoning-15",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "calculation"],
    prompt: B(
      "A replication is planned from 600 seeds of evidence (20 rescues, 4 losses). Sized for 80% power it needs 470 seeds, but counting the evidence's own noise it achieves only 73.9%. The lab re-sizes it for higher planned powers and simulates each. Which is the first plan whose achieved power reaches 80%?",
      "一次复现由 600 个种子的证据（挽救 20、丢 4）规划。按 80% 功效确定规模需要 470 个种子，但计入证据自身的噪声后实际功效只有 73.9%。实验室按更高的计划功效重新确定规模并逐一模拟。实际功效首先达到 80% 的是哪个计划？",
    ),
    options: [
      B("Sized for 85% power (520 seeds)", "按 85% 功效确定规模（520 个种子）"),
      B("Sized for 90% power (600 seeds)", "按 90% 功效确定规模（600 个种子）"),
      B("The 470-seed test, rerun on new seeds until it passes", "470 个种子的检验，在新种子上重跑直到通过"),
      B("None: no planned power up to 95% gets there", "没有：直到 95% 的计划功效都达不到"),
    ],
    answer: 1,
    why: B(
      "Planning for 90% asks for 600 seeds, and from evidence of the same size that plan passes 83.9% of the time; 85% (520 seeds) reaches only 78.0%. Aiming above 80% pays for the evidence's noise: some samples of the evidence overstate the effect and plan too small a test, and a larger planned size leaves room for them.",
      "按 90% 计划需要 600 个种子，在同样规模的证据下该计划有 83.9% 的时候通过；85%（520 个种子）只达到 78.0%。瞄准高于 80% 是为证据的噪声付费：有些证据样本高估效应，计划出过小的检验，更大的计划规模为它们留出余地。",
    ),
    whyNot: B(
      "85% falls short at 78.0%. Rerunning until a test passes is peeking: it inflates the false-alarm rate and is not a plan with a power at all. Planning for 95% (720 seeds) achieves 88.5%, so 'none' is wrong here, although it is right for the 180-seed pilot with 6 rescues and 1 loss, where 9% of pilots plan no test.",
      "85% 只有 78.0%，不够。重跑直到通过是偷看：它抬高误报率，根本不是一个有功效的计划。按 95% 计划（720 个种子）实际功效为 88.5%，所以这里“没有”是错的；不过对挽救 6、丢 1 的 180 种子预实验来说它是对的，那里 9% 的预实验不计划检验。",
    ),
    assumption: B("The evidence's rates are the truth, and a fresh sample of the same size is drawn for each simulated plan.", "证据的比率就是真值，每个模拟计划都抽取同样规模的新样本。"),
    misconception: B("Sizing for 80% power gives an 80% chance of success. With an estimated effect one must aim higher to achieve it.", "按 80% 功效确定规模就有 80% 的成功机会。效应是估计出来的时候，必须瞄得更高才能实现。"),
  },
  {
    id: "meta-reasoning-16",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "counterexample"],
    prompt: B(
      "A replication was locked in advance: 600 fresh seeds, a two-sided exact sign test, support only if p < 0.05, no extra seeds. It finds 16 rescues and 6 losses, p ≈ 0.052. Pooling it with the two earlier pre-registered tests gives 36 rescues and 10 losses, p < 0.001. What should the report say?",
      "一次复现事先锁定：600 个新种子，双侧精确符号检验，只有 p < 0.05 才算支持，不加种子。它得到挽救 16、丢 6，p ≈ 0.052。把它与前两次预注册检验合并得到挽救 36、丢 10，p < 0.001。报告应该怎么写？",
    ),
    options: [
      B("The replication failed by its decision rule; the direction held, and the pooled count is a description, not a test", "按决策规则复现失败；方向保持，合并计数只是描述，不是检验"),
      B("The replication succeeded, because the pooled test is far below 0.05", "复现成功，因为合并检验远低于 0.05"),
      B("The effect is now shown to be absent", "现在已证明效应不存在"),
      B("Add 100 more seeds and test again, since p is so close to 0.05", "既然 p 这么接近 0.05，就再加 100 个种子重新检验"),
    ],
    answer: 0,
    why: B(
      "The plan fixed the test, the seeds and the threshold before the data, so the verdict is whatever that test shows: p ≈ 0.052 is not below 0.05, and the replication failed. Its rescue share (16 of 22, about 0.73) still favours the rule, so the report states the direction and the size honestly; the pooled 36 against 10 is a summary nobody registered and includes the result being replicated.",
      "计划在看到数据之前就固定了检验、种子和阈值，所以结论就是那个检验给出的：p ≈ 0.052 不低于 0.05，复现失败。它的挽救比例（22 次中 16 次，约 0.73）仍然偏向规则，所以报告如实写出方向和大小；合并的 36 对 10 是没人注册过的汇总，而且包含了正被复现的结果。",
    ),
    whyNot: B(
      "Calling it a success swaps in a test chosen after seeing the result, and the pool contains the very result under test. A p just above 0.05 does not show the effect is absent: 16 against 6 leans the other way. Adding seeds after a near miss is optional stopping: it inflates the false-alarm rate, and the plan ruled it out.",
      "称之为成功是在看到结果之后换了一个检验，而且合并中正包含被检验的结果。p 略高于 0.05 并不说明效应不存在：16 对 6 恰恰偏向另一边。差一点之后再加种子是可选停止 (optional stopping)：它抬高误报率，而计划已经排除了它。",
    ),
    assumption: B("The decision rule was locked before the replication's seeds were run, and the sign test counts only instances where exactly one of the two solves.", "决策规则在运行复现的种子之前就已锁定，符号检验只计两者恰有一个解出的实例。"),
    misconception: B("A near miss can be rescued by pooling, re-testing or more data. A pre-registered verdict stands; what changes is how one describes the evidence.", "差一点可以靠合并、重新检验或更多数据来挽救。预注册的结论不变；能改变的只是如何描述证据。"),
  },  {
    id: "meta-reasoning-17",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "assumption"],
    prompt: B(
      "After a fixed replication narrowly failed, a sequential replication was locked: Wald's test with alternative 0.741, α = 0.05, β = 0.2, capped at 37 disagreements. It stops for an effect after 8 disagreements, all rescues, on 152 seeds. Which reading is right?",
      "一次固定复现差一点失败之后，锁定了一次序贯复现：备择假设 0.741、α = 0.05、β = 0.2 的 Wald 检验，上限 37 次分歧。它在 8 次分歧（全是挽救）、152 个种子之后因效应而停止。哪种解读是对的？",
    ),
    options: [
      B("It passes its locked rule, but 8 of 8 overstates the effect, and testing again after a failure raises the overall false-alarm rate", "它通过了锁定的规则，但 8 比 8 高估了效应，而且失败后再检验会抬高总体误报率"),
      B("The rule wins every disagreement: its true rescue share is 1", "规则赢下每一次分歧：它真实的挽救比例是 1"),
      B("It does not count: a sequential test must use all 37 disagreements", "它不算数：序贯检验必须用完全部 37 次分歧"),
      B("It cancels the failed fixed replication, so the rule has replicated cleanly", "它抵消了失败的固定复现，所以规则已经干净地复现了"),
    ],
    answer: 0,
    why: B(
      "Wald's test may stop at the first bound crossed: after 8 rescues the log likelihood ratio is 8 × ln(2 × 0.741) ≈ 3.14, above ln(0.8 / 0.05) ≈ 2.77, so by its plan the replication supports the effect. But a sequential test stops on runs where the evidence happens to be strong, so the share at the stop is biased upward. And a second test run because the first failed is one more chance for a false alarm: two tries at about 2.5% and 3.9% one-way give roughly 6%.",
      "Wald 检验可以在第一次越过界值时停止：8 次挽救后对数似然比为 8 × ln(2 × 0.741) ≈ 3.14，高于 ln(0.8 / 0.05) ≈ 2.77，所以按计划复现支持这个效应。但序贯检验恰好在证据偶然很强的运行上停止，所以停止时的比例偏高。而且因第一次失败而运行的第二次检验又多了一次误报机会：单方向约 2.5% 和 3.9% 的两次尝试合起来约 6%。",
    ),
    whyNot: B(
      "Eight disagreements cannot pin a share at 1: the exact 95% interval for 8 of 8 starts at about 0.63 (0.025^(1/8)). Stopping early at a bound is exactly what the plan allowed; using all 37 would change the test. A later pass does not erase an earlier failure: both stay in the record, which is now mixed.",
      "八次分歧不能把比例定在 1：8 比 8 的精确 95% 区间从约 0.63（0.025^(1/8)）开始。在界值处提前停止正是计划所允许的；用完全部 37 次会改变检验。后来的通过不能抹去先前的失败：两者都留在记录中，记录现在是好坏参半。",
    ),
    assumption: B("The stopping rule, alternative and cap were locked before the run, and only disagreements enter the test.", "停止规则、备择假设和上限在运行之前已锁定，只有分歧进入检验。"),
    misconception: B("A sequential pass reports the effect's size, or wipes out an earlier failed replication.", "序贯检验的通过报告了效应的大小，或者抹去了先前失败的复现。"),
  },
  {
    id: "meta-reasoning-18",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "assumption"],
    prompt: B(
      "A rule's second planned try (α = 2.5%) was sized for 80% power from a pilot on seeds already used in an earlier test (56 rescues against 4 losses). On 270 fresh seeds it rescued 11 and lost 3, p ≈ 0.057, so it failed. A later estimation curve on other fresh seeds read 54 against 7 at the same budget. Which reading is right?",
      "一条规则的第二次计划尝试（α = 2.5%）按 80% 功效确定规模，所依据的预实验用的是先前检验已用过的种子（挽救 56、损失 4）。在 270 个新种子上它挽救 11、丢 3，p ≈ 0.057，所以不通过。之后在另一批新种子上的估计曲线在同一预算下读到 54 对 7。哪种解读是对的？",
    ),
    options: [
      B("The try failed by its locked rule and stays failed; the miss is weak evidence against an effect, and asking again needs a new planned budget sized from a fresh estimate", "这次尝试按锁定的规则不通过，并且结论不变；这次差一点只是反对效应的弱证据，再问一次需要一份由新估计确定规模的新计划预算"),
      B("The curve's 54 against 7 overturns the failure, so the try passed", "曲线的 54 对 7 推翻了这次失败，所以尝试通过了"),
      B("p ≈ 0.057 shows the edge ends before this budget", "p ≈ 0.057 表明优势在这个预算之前就结束了"),
      B("The plan was underpowered, so adding fresh seeds until p < 0.025 is allowed", "计划功效不足，所以可以加新种子直到 p < 0.025"),
    ],
    answer: 0,
    why: B(
      "A pre-registered verdict is read only against its own rule: 11 against 3 gives p ≈ 0.057, above 0.025, so the try fails. The plan rested on a pilot that had already been looked at (its share 0.93, shrunk to 0.88), and the try's share came in lower (11 of 14 is 0.79), so it had less power than planned. A failure from such a test is weak evidence against an effect, not evidence of none. The curve is an estimate on other seeds: it can size a new test, but it cannot change this one.",
      "预注册的结论只按它自身的规则来读：11 对 3 给出 p ≈ 0.057，高于 0.025，所以尝试不通过。计划依赖的预实验已经被看过（其比例 0.93，收缩为 0.88），而尝试的比例更低（14 中 11 为 0.79），所以它的功效低于计划。这样一次检验的失败只是反对效应的弱证据，而不是没有效应的证据。曲线是在别的种子上的估计：它可以用来确定新检验的规模，但不能改变这一次。",
    ),
    whyNot: B(
      "A later estimate on different seeds is not part of the locked test, so it cannot turn a failure into a pass. A p-value above α does not show the effect is absent; with 14 disagreements the interval for the share runs from about 0.52 to 0.92. Adding seeds after seeing p is optional stopping, which raises the false-alarm rate the budget was meant to hold at 2.5%.",
      "在不同种子上的后续估计不属于锁定的检验，所以它不能把失败变成通过。p 值高于 α 并不表明效应不存在；只有 14 次分歧时，比例的区间约从 0.52 到 0.92。看到 p 之后再加种子是可选停止 (optional stopping)，它会抬高预算本想控制在 2.5% 的误报率。",
    ),
    assumption: B("The try's size, α and decision rule were locked before its seeds were run, and the estimation curve used seeds the test never saw.", "尝试的规模、α 和决策规则在运行其种子之前已锁定，估计曲线用的是检验从未见过的种子。"),
    misconception: B("A narrow miss means the effect is absent, or can be repaired by later data.", "差一点没通过意味着效应不存在，或者可以用之后的数据补救。"),
  },
  {
    id: "meta-reasoning-19",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "comparison"],
    prompt: B(
      "Two estimation curves were measured on different fresh seeds, each counting the instances where a rule beats the prior's first choice and where it loses. At budget 250 the original rule reads 49 against 8 (share 0.86, 95% interval 0.75–0.93) on one set of 1,000 seeds, and the improved rule reads 62 against 5 (share 0.93, 0.84–0.97) on another. The improved rule is higher at every budget. What does this comparison show?",
      "两条估计曲线是在不同的新种子上测得的，各自统计规则胜过先验第一选择的实例和输给它的实例。在预算 250 下，原规则在一批 1,000 个种子上为 49 对 8（比例 0.86，95% 区间 0.75–0.93），改进规则在另一批上为 62 对 5（比例 0.93，0.84–0.97）。改进规则在每个预算下都更高。这一比较说明了什么？",
    ),
    options: [
      B("Two estimates side by side: suggestive, not a test of one rule against the other; a paired comparison would run both rules on the same seeds and test the instances where they choose differently", "并排的两个估计：有提示性，但不是一条规则对另一条的检验；配对比较应在同一批种子上运行两条规则，并检验它们选择不同的实例"),
      B("The improved rule is better at 250, since its share is higher and each curve used 1,000 seeds", "改进规则在 250 下更好，因为它的比例更高，而且每条曲线都用了 1,000 个种子"),
      B("The two rules are equally good, since their intervals overlap", "两条规则一样好，因为它们的区间重叠"),
      B("A sign test on 62 against 49 compares the two rules directly", "对 62 对 49 做符号检验可以直接比较两条规则"),
    ],
    answer: 0,
    why: B(
      "Each share is a rule against the prior, on its own seeds, so neither curve measures one rule against the other. The seeds differ, so the towers differ too; and only the disagreements count, which are 57 and 67 instances, not 1,000. The intervals overlap, so the gap (0.86 against 0.93) could be noise. A paired comparison puts both rules on the same seeds and tests the instances where only one rule's choice solves, as try 3 did for the variant against the rule (30 against 7).",
      "每个比例都是某条规则在它自己的种子上对先验的结果，所以两条曲线都没有测量一条规则对另一条。种子不同，积木塔也就不同；而且只有分歧才计数，分别是 57 和 67 个实例，而不是 1,000 个。区间重叠，所以差距（0.86 对 0.93）可能是噪声。配对比较把两条规则放在同一批种子上，并检验只有一条规则的选择能解出的实例，就像第 3 次尝试对变体与原规则所做的那样（30 对 7）。",
    ),
    whyNot: B(
      "A higher share on other seeds is not a win on the same instances, and the effective sample is the disagreements, not the seeds. Overlapping intervals do not show that two values are equal: they only fail to show a difference. 62 and 49 are rescues against the prior from different towers, not instances where one rule beat the other, so a sign test on them has no meaning.",
      "在别的种子上比例更高，并不等于在同样的实例上获胜，而有效样本是分歧数而不是种子数。区间重叠并不表明两个值相等：它只是没能显示出差异。62 和 49 是在不同积木塔上对先验的挽救，而不是一条规则胜过另一条的实例，所以对它们做符号检验没有意义。",
    ),
    assumption: B("Each curve's rows share their seeds across budgets, but the two curves share none, and each counts disagreements with the prior only.", "每条曲线的各行在不同预算下共享种子，但两条曲线之间不共享任何种子，而且各自只统计与先验的分歧。"),
    misconception: B("Two estimates measured separately can be compared like a paired test, or overlapping intervals mean no difference.", "分别测得的两个估计可以像配对检验那样比较，或者区间重叠就意味着没有差异。"),
  },
  {
    id: "meta-reasoning-20",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "assumption"],
    prompt: B(
      "After seeing a curve's share fall with the budget, you split it by h_FF(start) into nine cells and pick the one where losses grow most: at h_FF = 7 the rule goes from 3 against 3 at budget 250 to 1 against 10 at 375 (a sign test on 1 against 10 gives p ≈ 0.012). Inside that cell the prior's choice often finishes only with 250 to 375 work. What does this look support?",
      "看到一条曲线的比例随预算下降之后，你按 h_FF(start) 把它分成九格，并挑出损失增长最多的那一格：在 h_FF = 7 处，规则从预算 250 下的 3 对 3 变为 375 下的 1 对 10（对 1 对 10 做符号检验得 p ≈ 0.012）。在这一格里，先验的选择常常要用 250 到 375 的工作量才能解完。这一观察支持什么？",
    ),
    options: [
      B("A hypothesis about why the share falls, to be tested on fresh seeds with a plan fixed before they are run", "关于比例为何下降的一个假设，需要在新种子上、用运行前就固定的计划来检验"),
      B("A tested result at α = 5%, since p ≈ 0.012 is below 0.05", "一个在 α = 5% 下检验过的结果，因为 p ≈ 0.012 低于 0.05"),
      B("That deferring to the prior at h_FF = 7 raises the rule's share at every budget", "在 h_FF = 7 处听从先验会在每个预算下提高规则的比例"),
      B("Nothing, since a cell chosen after the fact carries no information", "什么也不支持，因为事后选出的格不含任何信息"),
    ],
    answer: 0,
    why: B(
      "The cell was picked because it looked most extreme among nine, after the curve was seen, so its p-value is not a test: with nine cells to choose from, one that looks this extreme is far more likely than p suggests. The look still points to a mechanism worth checking (a slow first choice that finishes only with more budget), and a plan fixed before fresh seeds are run can test it. The mechanism also predicts a cost: at 250, where the prior's choice has not finished, deferring to it would give up rescues (on the original curve's seeds, 3 against 9).",
      "这一格是在看到曲线之后、因为它在九格中看起来最极端而被挑出的，所以它的 p 值不是检验：从九格中挑选，出现这样极端的一格远比 p 所暗示的更可能。这一观察仍然指向一个值得检验的机制（第一选择很慢，要更多预算才能解完），而在运行新种子之前固定的计划可以检验它。这个机制还预示了代价：在 250 下，先验的选择还没解完，听从它会放弃挽救（在原规则曲线的种子上为 3 对 9）。",
    ),
    whyNot: B(
      "A p-value from a subgroup chosen for looking extreme does not hold its stated error rate. The mechanism itself says deferring helps only where more budget lets the prior's choice finish, and hurts at 250. A post-hoc look is weak evidence, not none: it is how hypotheses are found, as long as they are then tested on data that played no part in choosing them.",
      "从因看起来极端而选出的子组计算的 p 值，达不到它所声称的错误率。机制本身表明，听从先验只在更多预算让先验的选择得以解完时才有帮助，在 250 下反而有害。事后观察是弱证据，而不是没有证据：假设正是这样被发现的，只要之后在没有参与挑选的数据上检验它们。",
    ),
    assumption: B("The cell, and the reading of what happens inside it, were chosen after the curve was seen; the fresh seeds of a later test played no part in that choice.", "这一格以及对格内情况的解读，是在看到曲线之后选的；之后检验的新种子没有参与这一选择。"),
    misconception: B("A subgroup picked after seeing the data can be tested with the same data, or tells you nothing at all.", "看到数据后挑出的子组可以用同样的数据检验，或者完全不能说明任何东西。"),
  },
  {
    id: "meta-reasoning-21",
    module: "meta-reasoning",
    kind: "mcq",
    tags: ["concept", "assumption"],
    prompt: B(
      "On one set of 2,000 fresh towers, the budget-aware rule beats the improved rule 11 against 3 at budget 325, 12 against 2 at 350 and 12 against 2 at 375. Someone adds these up to 35 against 7 and runs a sign test, getting p < 0.0001. Why is that p-value not a fair summary?",
      "在同一组 2,000 座新积木塔上，随预算规则在预算 325 下以 11 对 3、350 下以 12 对 2、375 下以 12 对 2 胜过改进规则。有人把它们加起来得到 35 对 7，并做符号检验，得到 p < 0.0001。为什么这个 p 值不是公平的总结？",
    ),
    options: [
      B("The three budgets reuse the same towers, so mostly the same wins are counted up to three times", "三个预算重复使用同一批积木塔，所以大多是同样的胜利被计了最多三次"),
      B("A sign test cannot be used on counts above 30", "符号检验不能用于大于 30 的计数"),
      B("The budgets differ, so the wins cannot be compared at all", "预算不同，所以这些胜利根本无法比较"),
      B("Adding counts is fine; the only problem is that 325 was never tested on its own", "把计数相加没有问题；唯一的问题是 325 从未被单独检验"),
    ],
    answer: 0,
    why: B(
      "A sign test treats every win and loss as an independent tower. Here each budget is scored on the same 2,000 towers, and a tower the three-way rule rescues at 325 is usually rescued again at 350 and 375 (the two rules choose differently on the same 34 towers at every budget). Summing counts many towers two or three times, so the summed test acts as if it had about three times the evidence. A fair summary keeps the budgets apart, or tests each on its own fresh seeds.",
      "符号检验把每一次胜负都当作一座独立的积木塔。这里每个预算都在同样 2,000 座塔上评分，三向规则在 325 下挽救的一座塔，通常在 350 和 375 下也会被再次挽救（两条规则在每个预算下都在同样 34 座塔上选择不同）。相加会把许多塔计两次或三次，所以合计的检验好像拥有约三倍的证据。公平的总结是把各预算分开，或者在各自的新种子上分别检验。",
    ),
    whyNot: B(
      "The exact sign test works for any number of disagreements. Results at different budgets can be compared side by side, and that is what the table does. Testing 325 on its own is a separate question; even if it were tested, adding the three budgets' counts would still double count towers.",
      "精确符号检验适用于任意数量的分歧。不同预算下的结果可以并排比较，表格正是这样做的。单独检验 325 是另一个问题；即使检验过，把三个预算的计数相加仍会重复计算积木塔。",
    ),
    assumption: B("The three rows are scored on the same towers, so a tower's outcome at one budget is strongly tied to its outcome at the next.", "三行在同一批积木塔上评分，所以一座塔在一个预算下的结果与它在下一个预算下的结果紧密相关。"),
    misconception: B("Counts from several analyses of the same data can be pooled as if they were new data.", "对同一数据做的几次分析所得的计数，可以当作新数据合并。"),
  },
];
