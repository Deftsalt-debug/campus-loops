import type { Plan } from '../core/types'

type Choice = Pick<Plan, 'id' | 'totalSec' | 'distanceM' | 'spendHighInr'>

// Only distinguish meaningful visible differences. A tie keeps every winner.
export function planHighlights(plans: Choice[]) {
  const labels = new Map(plans.map(p => [p.id, [] as string[]]))
  const awards: [string, (plan: Choice) => number][] = [
    ['Fastest', p => Math.round(p.totalSec / 60)],
    ['Least walking', p => Math.round(p.distanceM / 10)],
    ['Lowest upper estimate', p => p.spendHighInr],
  ]
  for (const [label, score] of awards) {
    const scores = plans.map(score)
    if (scores.some(n => !Number.isFinite(n)) || new Set(scores).size < 2) continue
    const best = Math.min(...scores)
    plans.forEach((p, i) => { if (scores[i] === best) labels.get(p.id)?.push(label) })
  }
  return labels
}
