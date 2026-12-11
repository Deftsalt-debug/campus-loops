import type { Plan } from '../core/types'
import { km, mins, rupees } from './format'
import { planHighlights } from './planHighlights'
import './PlanComparison.css'

interface Props { plans: Plan[]; selectedId: string | null; onSelect: (id: string) => void }

function TimeBudget({ plan }: { plan: Plan }) {
  const spare = Math.max(0, plan.availableSec - plan.totalSec)
  const parts = [
    { label: 'Walk', seconds: plan.walkingSec },
    { label: 'Stops', seconds: plan.dwellSec },
    { label: 'Buffer', seconds: plan.bufferSec },
    { label: 'Spare', seconds: spare },
  ]
  return <>
    <span className="time-scale" aria-hidden="true">
      {parts.map(p => <span key={p.label} style={{ flexGrow: p.seconds }} />)}
    </span>
    <span className="time-legend">
      {parts.map(p => (
        <span key={p.label}>
          {p.label} <b>{p.label === 'Spare' ? Math.floor(spare / 60) : Math.round(p.seconds / 60)} min</b>
        </span>
      ))}
    </span>
  </>
}

export function PlanComparison({ plans, selectedId, onSelect }: Props) {
  if (plans.length < 2) return null
  const highlights = planHighlights(plans)
  return (
    <div className="plan-comparison">
      <p className="hint">Each line covers your available time. Spare minutes are left after the return buffer. Prices are estimates per person.</p>
      <div className="comparison-scroll" role="group" aria-label="Walk comparison">
        {plans.map((plan, index) => (
          <button key={plan.id} type="button" className="comparison-choice" aria-pressed={selectedId === plan.id} onClick={() => onSelect(plan.id)}>
            <span className="comparison-title">
              <strong>{index + 1}. {plan.name}</strong>
              <span>{selectedId === plan.id ? '✓ Selected' : 'Select walk'}</span>
            </span>
            {highlights.get(plan.id)?.length ? <strong className="plan-highlight">{highlights.get(plan.id)?.join(' · ')}</strong> : null}
            <span>{mins(plan.totalSec)} · {km(plan.distanceM)} · {rupees(plan.spendLowInr, plan.spendHighInr)}</span>
            <TimeBudget plan={plan} />
            <span className="hint">{plan.outAndBack ? 'Mostly retraced' : 'Less retracing'} · {Math.round(plan.retraceRatio * 100)}% retraced</span>
          </button>
        ))}
      </div>
    </div>
  )
}
