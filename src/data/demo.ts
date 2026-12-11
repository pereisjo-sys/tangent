import type { Card, Course, ExamAttempt, PlanTask, Question, Review, StudyLog, Topic, Material, Deadline, ExamItem } from '@/lib/types';
import { addDays, seeded, today } from '@/lib/util';
import { newSrs, schedule } from '@/lib/srs';
import { generateContent } from '@/lib/generate';
import { DEMO_NOTES, DEMO_NOTES_2 } from './demoNotes';
import type { DataState } from '@/store/data';

/**
 * Demo course: Microeconomics. All content is illustrative and labelled as demo data in the UI.
 * History (reviews, exam attempts, study time) is generated deterministically relative to today.
 */
const C = 'demo-micro';
const T = (k: string) => `demo-${k}`;

// [id, topic, difficulty, prompt, options (first is correct), explanation]
const MCQ: [string, string, 1 | 2 | 3, string, string[], string][] = [
  ['sd1', 'sd', 1, 'A technology improvement lowers the cost of producing smartphones. With demand unchanged, what happens in the market?', ['Supply shifts right, so the equilibrium price falls and quantity rises', 'Demand shifts right, so price and quantity both rise', 'Supply shifts left, so the price rises', 'Quantity demanded falls along the demand curve'], 'Lower costs shift the supply curve right. At the old price there is now a surplus, so the price falls until quantity demanded matches the larger quantity supplied.'],
  ['sd2', 'sd', 1, 'Which of these shifts the demand curve for coffee to the left?', ['A fall in consumers’ incomes, if coffee is a normal good', 'A fall in the price of coffee', 'A rise in the price of tea, a substitute', 'Better harvesting technology for coffee beans'], 'A fall in income reduces demand for normal goods at every price. A change in the good’s own price is a movement along the curve, and technology shifts supply.'],
  ['sd3', 'sd', 2, 'Price elasticity of demand is −2 at the current price. A 5% price increase leads to roughly what change in quantity demanded?', ['A 10% fall', 'A 2.5% fall', 'A 5% fall', 'A 10% rise'], 'Elasticity is the percentage change in quantity divided by the percentage change in price, so %ΔQ = −2 × 5% = −10%. Demand is elastic, so revenue falls too.'],
  ['sd4', 'sd', 2, 'A binding price ceiling set below the equilibrium price creates:', ['A shortage', 'A surplus', 'No change in the market', 'A higher quantity traded'], 'At a price below equilibrium, quantity demanded exceeds quantity supplied. Trade is limited to the quantity suppliers are willing to sell.'],
  ['sd5', 'sd', 3, 'Demand is Qd = 100 − 2P and supply is Qs = 20 + 3P. What is the equilibrium price?', ['16', '12', '20', '8'], 'Set Qd = Qs: 100 − 2P = 20 + 3P, so 80 = 5P and P = 16. Quantity is 68.'],
  ['ct1', 'ct', 1, 'Along a single indifference curve, a consumer’s:', ['Total utility is constant', 'Total spending is constant', 'Marginal utility is constant', 'Income changes'], 'An indifference curve joins bundles that give the same utility. Spending can differ across the bundles on it.'],
  ['ct2', 'ct', 1, 'The budget line shifts outward in parallel when:', ['Income rises and prices stay the same', 'The price of one good falls', 'Both prices rise', 'Income falls'], 'A parallel shift keeps the price ratio, and so the slope, unchanged. Only a change in income does that.'],
  ['ct3', 'ct', 2, 'At an interior utility-maximizing bundle, which condition holds?', ['MRS equals the price ratio Px/Py', 'Marginal utilities of both goods are equal', 'Prices of the two goods are equal', 'MRS equals 1'], 'The consumer trades goods at the rate the market allows. At the optimum the indifference curve is tangent to the budget line, so MRS = Px/Py.'],
  ['ct4', 'ct', 2, 'When the price of a normal good rises, the substitution effect and income effect on quantity demanded:', ['Both reduce quantity demanded', 'Substitution reduces it, income raises it', 'Substitution raises it, income reduces it', 'Both raise it'], 'The good is relatively more expensive (substitution) and real income is lower (income). For a normal good both push consumption down.'],
  ['ct5', 'ct', 3, 'U = x·y, income is 120, Px = 2 and Py = 4. How many units of x does the consumer buy?', ['30', '15', '60', '20'], 'With equal Cobb-Douglas exponents the consumer spends half of income on each good: 60 on x at price 2 gives 30 units.'],
  ['pt1', 'pt', 1, 'In the short run, a firm’s fixed costs:', ['Do not change with output', 'Rise with output', 'Fall with output', 'Are always zero'], 'Fixed costs belong to inputs that cannot be changed in the short run, so they are the same at every output level.'],
  ['pt2', 'pt', 1, 'Marginal cost is the:', ['Extra cost of producing one more unit', 'Average cost of all units produced', 'Cost of fixed inputs only', 'Revenue from the last unit'], 'Marginal cost is the change in total cost divided by the change in output.'],
  ['pt3', 'pt', 2, 'A competitive firm maximizes profit by producing where:', ['Price equals marginal cost (with MC rising)', 'Price equals average total cost', 'Marginal cost equals average total cost', 'Price equals average variable cost'], 'Marginal revenue equals price for a price taker. Profit is maximized where MR = MC on the rising part of the MC curve.'],
  ['pt4', 'pt', 2, 'If doubling all inputs more than doubles output, the technology shows:', ['Increasing returns to scale', 'Decreasing returns to scale', 'Constant returns to scale', 'Diminishing marginal product'], 'Returns to scale compare the proportional change in output to a proportional change in all inputs.'],
  ['pt5', 'pt', 3, 'A competitive firm faces P = 20 and MC = 2q. What quantity maximizes profit?', ['10', '20', '40', '5'], 'Set P = MC: 20 = 2q, so q = 10.'],
  ['ms1', 'ms', 1, 'Which statement describes a firm in perfect competition?', ['It takes the market price as given', 'It faces a downward-sloping demand curve', 'It sets its own price above marginal cost', 'It is protected by barriers to entry'], 'Many small sellers of identical products cannot influence the price, so each faces a horizontal demand curve.'],
  ['ms2', 'ms', 1, 'A profit-maximizing monopolist chooses the output where:', ['MR = MC, then charges the price on the demand curve', 'P = MC', 'P = ATC', 'MR = P'], 'The monopolist equates marginal revenue and marginal cost, then reads the price off the demand curve at that quantity.'],
  ['ms3', 'ms', 2, 'Compared with perfect competition, a single-price monopoly typically produces:', ['Less output at a higher price', 'More output at a lower price', 'The same output at a higher price', 'More output at a higher price'], 'Marginal revenue lies below demand, so the monopolist restricts output and charges more than marginal cost. This creates deadweight loss.'],
  ['ms4', 'ms', 2, 'In the long run, free entry in monopolistic competition drives economic profit to:', ['Zero', 'Positive', 'Negative', 'The monopoly level'], 'Profits attract entrants, which shifts each firm’s demand curve inward until price equals average total cost.'],
  ['ms5', 'ms', 3, 'Inverse demand is P = 100 − Q and a monopolist’s MC = 20. What quantity maximizes profit?', ['40', '80', '20', '60'], 'Revenue is 100Q − Q², so MR = 100 − 2Q. Setting MR = MC gives 100 − 2Q = 20 and Q = 40.'],
  ['gt1', 'gt', 1, 'A dominant strategy is one that:', ['Gives the best payoff whatever the other player does', 'Is hidden from the other player', 'Always maximizes total payoff for both players', 'Mixes randomly between actions'], 'It is the best reply to every choice by the opponent, so the player does not need to predict that choice.'],
  ['gt2', 'gt', 1, 'In a one-shot prisoner’s dilemma, the Nash equilibrium is:', ['Both players defect', 'Both players cooperate', 'One cooperates and one defects', 'A mixed strategy'], 'Defecting is a dominant strategy for each player, so both defect even though both would do better by cooperating.'],
  ['gt3', 'gt', 2, 'A Nash equilibrium requires that:', ['Each strategy is a best response to the others’ strategies', 'Players cooperate', 'The outcome is Pareto efficient', 'Every player has a dominant strategy'], 'No player can gain by changing their own strategy while the others keep theirs fixed.'],
  ['gt4', 'gt', 2, 'Backward induction is mainly used to solve:', ['Sequential-move games', 'Simultaneous-move games only', 'Zero-sum games only', 'Games with no payoffs'], 'It starts at the last decision, finds the best action there, and works back to the first move.'],
  ['gt5', 'gt', 3, 'Payoffs (row, column): Up/Left 3,3; Up/Right 0,5; Down/Left 5,0; Down/Right 1,1. Which cell is the Nash equilibrium?', ['Down/Right', 'Up/Left', 'Up/Right', 'There is no pure-strategy equilibrium'], 'Down gives the row player more whatever the column does (5>3, 1>0) and Right gives the column player more (5>3, 1>0). Both have dominant strategies, so the equilibrium is Down/Right.'],
  ['ex1', 'ex', 1, 'A negative externality is a cost that:', ['Falls on people outside the transaction', 'Buyers include in the price they pay', 'Firms always include in their costs', 'Is zero in competitive markets'], 'The decision-maker does not bear it, so it is missing from the market price.'],
  ['ex2', 'ex', 1, 'With a negative externality in production, the market quantity is:', ['Higher than the socially efficient quantity', 'Lower than the socially efficient quantity', 'Equal to the socially efficient quantity', 'Undefined'], 'Private marginal cost is below social marginal cost, so firms produce more than is socially efficient.'],
  ['ex3', 'ex', 2, 'A Pigouvian tax equal to marginal external damage:', ['Makes the producer bear the external cost', 'Only raises government revenue', 'Eliminates the market', 'Shifts the demand curve outward'], 'The tax raises private cost to social cost, so the market quantity moves to the efficient level.'],
  ['ex4', 'ex', 2, 'The Coase theorem says private bargaining can reach an efficient outcome when:', ['Property rights are clear and transaction costs are low', 'The government sets the tax rate', 'Many parties face high bargaining costs', 'Only positive externalities exist'], 'With clear rights and cheap bargaining the parties can negotiate to the efficient result whoever holds the rights.'],
  ['ex5', 'ex', 3, 'Private MC = 10 + Q, marginal external cost = 4 and demand is P = 30 − Q. What is the socially optimal quantity?', ['8', '10', '6', '12'], 'Social MC = 14 + Q. Setting it equal to demand: 14 + Q = 30 − Q, so Q = 8. The market would produce 10.'],
  ['we1', 'we', 1, 'Consumer surplus is:', ['Willingness to pay minus the price paid', 'Price minus marginal cost', 'Total revenue', 'The producer’s gain from trade'], 'It measures the benefit buyers receive above what they pay.'],
  ['we2', 'we', 1, 'Total surplus equals:', ['Consumer surplus plus producer surplus', 'Consumer surplus minus producer surplus', 'Revenue minus cost', 'Price times quantity'], 'Total surplus is the sum of the gains from trade to buyers and sellers.'],
  ['we3', 'we', 2, 'A per-unit tax creates deadweight loss because it:', ['Prevents trades that would benefit both buyers and sellers', 'Raises the price of every good', 'Transfers surplus to the government', 'Increases total surplus'], 'Some trades that had positive net benefit no longer happen. The lost gains go to nobody.'],
  ['we4', 'we', 2, 'An allocation is Pareto efficient if:', ['No one can be made better off without making someone else worse off', 'Everyone receives the same amount', 'Total utility is zero', 'The government has allocated it'], 'Pareto efficiency says nothing about fairness. An unequal allocation can be Pareto efficient.'],
  ['we5', 'we', 3, 'Demand is P = 20 − Q and supply is P = 4 + Q. What is consumer surplus at equilibrium?', ['32', '64', '16', '48'], 'Equilibrium is Q = 8, P = 12. Consumer surplus is the triangle ½ × (20 − 12) × 8 = 32.'],];

const OPEN: [string, string, 1 | 2 | 3, string, string, string[]][] = [
  ['o1', 'sd', 2, 'Explain why a binding price ceiling on rental housing can reduce the quality and quantity of housing available over time.', 'A binding price ceiling holds the rent below equilibrium, so quantity demanded exceeds quantity supplied and a shortage appears. Landlords earn less per unit, so they have weaker incentives to maintain buildings or build new ones. Over time supply becomes more elastic, so the shortage grows. Non-price rationing such as waiting lists replaces the price mechanism.', ['shortage', 'equilibrium', 'quantity', 'supply', 'incentive', 'elastic', 'rationing']],
  ['o2', 'ct', 2, 'Use income and substitution effects to explain why the demand curve for a normal good slopes downward.', 'When the price of a good falls, it becomes cheaper relative to other goods, so the consumer substitutes towards it (substitution effect). The lower price also raises real income, and for a normal good higher income increases consumption (income effect). Both effects increase quantity demanded, so the demand curve slopes downward.', ['substitution', 'income', 'effect', 'relative', 'price', 'normal', 'quantity']],
  ['o3', 'pt', 2, 'Why does a competitive firm’s short-run supply curve correspond to its marginal cost curve above average variable cost?', 'A price-taking firm maximizes profit where price equals marginal cost. For any price above minimum average variable cost, the firm produces the quantity where P = MC, so the MC curve traces out quantity supplied. Below minimum AVC the firm shuts down because revenue does not cover variable costs.', ['price', 'marginal', 'cost', 'average', 'variable', 'shut', 'profit']],
  ['o4', 'ms', 3, 'Compare the long-run outcomes of perfect competition and monopoly in terms of price, output and welfare.', 'In perfect competition free entry drives economic profit to zero, price equals marginal cost and minimum average total cost, and total surplus is maximized. A monopolist sets output where marginal revenue equals marginal cost and charges a price above marginal cost. Output is lower, price is higher and there is a deadweight loss. Barriers to entry allow the monopolist to keep positive profit in the long run.', ['marginal', 'revenue', 'cost', 'deadweight', 'loss', 'entry', 'profit', 'surplus']],
  ['o5', 'gt', 3, 'Explain why the outcome of a one-shot prisoner’s dilemma is inefficient, and how repeated interaction can change it.', 'Each player has a dominant strategy to defect, so the Nash equilibrium is mutual defection, even though mutual cooperation gives both players higher payoffs. The equilibrium is therefore not Pareto efficient. When the game is repeated indefinitely, players can use strategies such as tit-for-tat that punish defection, which can sustain cooperation if players value future payoffs enough.', ['dominant', 'strategy', 'nash', 'equilibrium', 'pareto', 'repeated', 'cooperation']],
  ['o6', 'ex', 2, 'Explain how a Pigouvian tax can correct a negative externality.', 'With a negative externality, the private marginal cost is lower than the social marginal cost, so the market overproduces. A per-unit tax equal to the marginal external damage raises the private cost to the social cost. Producers then choose the socially efficient quantity, and the deadweight loss disappears.', ['private', 'social', 'marginal', 'cost', 'tax', 'efficient', 'quantity']],
  ['o7', 'we', 2, 'What is deadweight loss, and why does a per-unit tax create it?', 'Deadweight loss is the reduction in total surplus when the quantity traded differs from the efficient quantity. A per-unit tax drives a wedge between the price buyers pay and the price sellers receive, so some trades with value above cost no longer happen. The surplus from those trades is lost to everyone, including the government.', ['surplus', 'efficient', 'quantity', 'wedge', 'trades', 'buyers', 'sellers']],
];

const CARDS: [string, string, string][] = [
  ['sd', 'What is the law of demand?', 'Other things equal, the quantity demanded of a good falls when its price rises.'],
  ['sd', 'What shifts the supply curve?', 'Input prices, technology, expectations, the number of sellers and prices of related goods in production.'],
  ['sd', 'Define price elasticity of demand.', 'The percentage change in quantity demanded divided by the percentage change in price.'],
  ['sd', 'What does a binding price floor create?', 'A surplus: quantity supplied exceeds quantity demanded at the floor price.'],
  ['ct', 'What does an indifference curve show?', 'All bundles of goods that give the consumer the same level of utility.'],
  ['ct', 'What is the marginal rate of substitution?', 'The rate at which a consumer is willing to give up one good for another while staying equally well off. It is the slope of the indifference curve.'],
  ['ct', 'Condition for an interior consumer optimum?', 'MRS = Px / Py: the indifference curve is tangent to the budget line.'],
  ['ct', 'What is a Giffen good?', 'An inferior good whose income effect is so strong that quantity demanded rises when its price rises.'],
  ['pt', 'Define marginal product of labour.', 'The extra output produced by one more unit of labour, holding other inputs fixed.'],
  ['pt', 'Why does marginal cost eventually rise?', 'Because of diminishing marginal returns to the variable input in the short run.'],
  ['pt', 'Where does MC cross ATC?', 'At the minimum point of average total cost.'],
  ['pt', 'What are economies of scale?', 'Long-run average cost falls as output increases.'],
  ['ms', 'Profit-maximizing rule for any firm?', 'Produce where marginal revenue equals marginal cost (MR = MC).'],
  ['ms', 'Why is a monopolist’s MR below price?', 'To sell one more unit it must lower the price on all units, so revenue rises by less than the price.'],
  ['ms', 'Long-run profit in monopolistic competition?', 'Zero economic profit, because free entry shifts each firm’s demand until P = ATC.'],
  ['ms', 'What is the Lerner index?', '(P − MC) / P, a measure of market power. It equals −1 / elasticity of demand at the monopoly optimum.'],
  ['gt', 'Define Nash equilibrium.', 'A set of strategies where no player can gain by changing their own strategy, given the others’ strategies.'],
  ['gt', 'What is a dominant strategy?', 'A strategy that gives a higher payoff than any other, whatever the other players do.'],
  ['gt', 'What is backward induction?', 'Solving a sequential game by starting from the last decision and working back to the first.'],
  ['gt', 'What is a credible threat?', 'A threat the player would actually want to carry out when the time comes (it is part of a subgame-perfect equilibrium).'],
  ['ex', 'Define a negative externality.', 'A cost imposed on third parties who are not part of the transaction.'],
  ['ex', 'What does the Coase theorem state?', 'With clear property rights and low transaction costs, private bargaining leads to an efficient outcome regardless of who holds the rights.'],
  ['ex', 'What makes a good a public good?', 'It is non-rival and non-excludable.'],
  ['ex', 'What is the tragedy of the commons?', 'Overuse of a rival but non-excludable resource because no user bears the full cost of their use.'],
  ['we', 'Define consumer surplus.', 'The difference between what buyers are willing to pay and what they actually pay, summed over all units.'],
  ['we', 'What is Pareto efficiency?', 'An allocation where no one can be made better off without making someone else worse off.'],
  ['we', 'Who bears the burden of a tax?', 'The more inelastic side of the market bears more of the tax, regardless of who pays it legally.'],
  ['we', 'First welfare theorem?', 'Under perfect competition with no market failures, the market equilibrium is Pareto efficient.'],
];

export function buildDemo(): Omit<DataState, 'hydrated'> {
  const t0 = today();
  const r = seeded(7);
  const now = Date.now();
  const day = 864e5;

  const courses: Course[] = [
    { id: C, name: 'Microeconomics', code: 'EC1101', examDate: addDays(t0, 26), demo: true, createdAt: now - 20 * day,
      objectives: ['Analyse markets with supply and demand', 'Solve consumer and producer optimization problems', 'Compare market structures and their welfare effects', 'Apply basic game theory to strategic situations'] },
    { id: 'demo-stats', name: 'Statistics I', code: 'ST1201', examDate: addDays(t0, 47), demo: true, createdAt: now - 10 * day,
      objectives: ['Compute and interpret descriptive statistics', 'Use probability distributions', 'Construct confidence intervals and run hypothesis tests'] },
  ];
  const tp = (id: string, name: string, chapter: string, confidence: number, difficulty: 1 | 2 | 3, order: number, prerequisites: string[], courseId = C): Topic =>
    ({ id: T(id), courseId, name, chapter, confidence, difficulty, order, prerequisites: prerequisites.map(T) });
  const topics: Topic[] = [
    tp('sd', 'Supply and demand', 'Ch. 2–4', 4, 1, 0, []),
    tp('ct', 'Consumer theory', 'Ch. 5–6', 3, 2, 1, ['sd']),
    tp('pt', 'Producer theory', 'Ch. 7–8', 3, 2, 2, ['sd']),
    tp('ms', 'Market structures', 'Ch. 9–12', 2, 3, 3, ['pt', 'ct']),
    tp('gt', 'Game theory', 'Ch. 13', 1, 3, 4, ['ms']),
    tp('ex', 'Externalities', 'Ch. 16', 3, 2, 5, ['we']),
    tp('we', 'Welfare economics', 'Ch. 15', 2, 2, 6, ['sd', 'pt']),
    tp('ds', 'Descriptive statistics', 'Ch. 1–2', 4, 1, 0, [], 'demo-stats'),
    tp('pr', 'Probability', 'Ch. 3–4', 3, 2, 1, ['ds'], 'demo-stats'),
    tp('dist', 'Distributions', 'Ch. 5–6', 2, 2, 2, ['pr'], 'demo-stats'),
    tp('ci', 'Confidence intervals', 'Ch. 8', 2, 3, 3, ['dist'], 'demo-stats'),
    tp('ht', 'Hypothesis testing', 'Ch. 9', 1, 3, 4, ['ci'], 'demo-stats'),
  ];

  const materials: Material[] = [
    { id: 'demo-mat-1', courseId: C, title: 'Lecture notes: markets, consumers and firms', kind: 'notes', text: DEMO_NOTES, createdAt: now - 18 * day },
    { id: 'demo-mat-2', courseId: C, title: 'Lecture notes: market power, strategy and welfare', kind: 'notes', text: DEMO_NOTES_2, createdAt: now - 9 * day },
  ];
  materials.forEach((m) => (m.generated = generateContent(m.text)));

  const questions: Question[] = [
    ...MCQ.map(([id, t, d, prompt, options, explanation]) => ({
      id: 'demo-q-' + id, courseId: C, topicId: T(t), type: 'mcq' as const, difficulty: d, prompt, options, answerIndex: 0, explanation, source: 'demo' as const, createdAt: now - 20 * day,
    })),
    ...OPEN.map(([id, t, d, prompt, modelAnswer, keywords]) => ({
      id: 'demo-q-' + id, courseId: C, topicId: T(t), type: 'open' as const, difficulty: d, prompt, modelAnswer, keywords,
      explanation: 'Compare your answer with the model answer. A full answer defines the terms, explains the mechanism and states the result.', source: 'demo' as const, createdAt: now - 20 * day,
    })),
  ];

  // Flashcards with review history over the last 16 days.
  const strength: Record<string, number> = { sd: 0.9, ct: 0.75, pt: 0.7, ms: 0.45, gt: 0.35, ex: 0.7, we: 0.55 };
  const cards: Card[] = [];
  const reviews: Review[] = [];
  CARDS.forEach(([t, front, back], i) => {
    const created = addDays(t0, -16 + (i % 5));
    let srs = newSrs(created);
    const id = 'demo-card-' + i;
    for (let d = -16; d < 0; d++) {
      const date = addDays(t0, d);
      if (date < created || srs.due > date) continue;
      const roll = r();
      const p = strength[t] + d * 0.004;
      const rating = (roll < p * 0.25 ? 4 : roll < p ? 3 : roll < p + 0.12 ? 2 : 1) as 1 | 2 | 3 | 4;
      const [y, m, dd] = date.split('-').map(Number);
      const at = new Date(y, m - 1, dd, 18, Math.floor(r() * 50));
      const next = schedule(srs, rating, at);
      reviews.push({ id: `demo-rev-${i}-${d}`, cardId: id, courseId: C, topicId: T(t), rating, ts: at.getTime(), prevInterval: srs.interval, newInterval: next.interval });
      srs = next;
    }
    cards.push({ id, courseId: C, topicId: T(t), front, back, source: 'demo', createdAt: now - 16 * day, srs });
  });

  // Two finished practice exams.
  const attempts: ExamAttempt[] = [];
  [[-12, 0.62], [-4, 0.72]].forEach(([offset, base], k) => {
    const pick = questions.filter((q) => q.type === 'mcq').filter((_, i) => (i + k) % 3 === 0).slice(0, 10);
    const items: ExamItem[] = pick.map((q) => {
      const tk = (q.topicId || '').replace('demo-', '');
      const ok = r() < (strength[tk] ?? 0.6) * (base as number) * 1.25;
      const choice = ok ? 0 : 1 + Math.floor(r() * 3);
      return { questionId: q.id, topicId: q.topicId, type: 'mcq', order: [0, 1, 2, 3], choice, correct: ok, score: ok ? 1 : 0 };
    });
    const ts = now + (offset as number) * day;
    attempts.push({ id: 'demo-exam-' + k, courseId: C, createdAt: ts - 30 * 60000, startedAt: ts - 30 * 60000, finishedAt: ts, timed: k === 1, minutes: k === 1 ? 30 : undefined, difficulty: 'mixed', items, status: 'finished' });
  });

  // Study sessions in the last 14 days.
  const logs: StudyLog[] = [];
  const done: PlanTask[] = [];
  const order = ['sd', 'ct', 'pt', 'ms', 'we', 'ms', 'gt', 'ex', 'ct', 'ms', 'gt', 'we'];
  for (let d = -14; d <= -1; d++) {
    if (r() < 0.22) continue;
    const date = addDays(t0, d);
    const n = 1 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const tk = order[(d + 14 + i) % order.length];
      const minutes = [25, 30, 45, 50][Math.floor(r() * 4)];
      const [y, m, dd] = date.split('-').map(Number);
      const ts = new Date(y, m - 1, dd, 10 + i * 4, 0).getTime();
      if (r() < 0.5) logs.push({ id: `demo-log-${d}-${i}`, ts, minutes, courseId: C, topicId: T(tk), kind: 'focus', note: 'Focus session' });
      else {
        const id = `demo-task-${d}-${i}`;
        done.push({ id, courseId: C, topicId: T(tk), date, minutes, kind: d < -9 ? 'learn' : 'recall', reason: d < -9 ? { code: 'new' } : { code: 'gap', value: Math.round(strength[tk] * 80) / 100 }, done: true, doneAt: ts, pinned: false, missed: false });
        logs.push({ id: 'task-' + id, ts, minutes, courseId: C, topicId: T(tk), kind: 'task' });
      }
    }
  }

  const deadlines: Deadline[] = [
    { id: 'demo-dl-1', courseId: C, title: 'Problem set 4: market structures', date: addDays(t0, 5) },
    { id: 'demo-dl-2', courseId: C, title: 'Seminar: game theory cases', date: addDays(t0, 12) },
    { id: 'demo-dl-3', courseId: 'demo-stats', title: 'Lab report 2', date: addDays(t0, 9) },
  ];

  return {
    courses, topics, deadlines, materials, cards, reviews, questions, attempts,
    tasks: done, availability: { hours: [2, 2.5, 2, 2.5, 1.5, 1, 0], blocked: [addDays(t0, 3)] }, logs, threads: [],
  };
}

export const isDemoId = (id: string) => id.startsWith('demo-');
