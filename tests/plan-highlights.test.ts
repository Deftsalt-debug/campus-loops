
import { it, expect } from 'vitest'
import { planHighlights } from '../src/ui/planHighlights'

it('keeps shared winners and ignores sub-minute noise', () => {
  const first = { id: 'a', totalSec: 1800, spendHighInr: 90, distanceM: 800 }
  const result = planHighlights([first, { ...first, id: 'b', totalSec: 1801, distanceM: 650 },
    { ...first, id: 'c', spendHighInr: 100 }])
  expect(result.get('a')).toEqual(['Lowest upper estimate'])
  expect(result.get('b')).toEqual(['Least walking', 'Lowest upper estimate'])
  expect(result.get('c')).toEqual([])
})
it('does not recommend a cost if any estimate is unavailable', () => {
  const a = { id: 'a', totalSec: 1200, spendHighInr: 100, distanceM: 500 }
  expect(planHighlights([a, { ...a, id: 'b', spendHighInr: NaN }]).get('a')).toEqual([])
})
