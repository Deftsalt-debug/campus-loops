import { describe, it, expect } from 'vitest'
import { plan, preparePlanner, rebuildPlan } from '../src/core/planner/plan'
import { initialForm, toRequest } from '../src/ui/planningState'
import { fixture, ist } from './helpers'

describe('route reuse across an editing session', () => {
  it('preserves stateless results across cost, access, time, place and budget changes', () => {
    const dataset = fixture()
    const interactive = preparePlanner(dataset)
    const base = toRequest(initialForm(dataset))
    const edits = [
      {}, {budgetInr:0}, {requiredPlaceIds:[dataset.places[0].id]}, {backBy:'10:02'},
      {rain:true}, {rain:true, avoidSteps:true}, {pace:'relaxed' as const},
      {startId:dataset.starts.at(-1)!.id}, {durationMin:30, bufferMin:15},
      {dwellOverridesMin:{[dataset.places[0].id]:5}}, {},
    ]
    for (const patch of edits) {
      for (const time of ['10:00', '10:01', '17:45', '23:00']) {
        const at = ist('2026-10-05',time)
        const request = {...base,...patch}
        const result = interactive(request,at)
        expect(result).toEqual(plan(dataset,request,at))
        for (const choice of result.plans) {
          expect(interactive(request,at,choice.id)).toEqual(rebuildPlan(dataset,request,at,choice.id))
        }
      }
    }
  })

  it('does not share graph state between two versions or expose a cached plan to mutation',()=>{
    const dataset=fixture()
    const request=toRequest(initialForm(dataset))
    const at=ist('2026-10-05','10:00')
    const original=preparePlanner(dataset)
    const closed=fixture()
    closed.edges.forEach(edge=>{edge.allowed=false})
    const plan1=original(request,at)
    expect(plan1.plans.length).toBeGreaterThan(0)
    plan1.plans[0].edgeIds.length=0
    expect(preparePlanner(closed)(request,at).plans).toEqual([])
    expect(original(request,at)).toEqual(plan(dataset,request,at))
  })
})
