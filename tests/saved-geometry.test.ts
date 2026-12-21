import { describe, expect, it } from 'vitest'
import { projectCampus, campusExtent, pathNetwork } from '../src/ui/savedGeometry'
import { fixture } from './helpers'
import type { LatLng } from '../src/core/types'

describe('saved path projection', () => {
  it('keeps north up, longitude to the right, and bends in the drawing area', () => {
    const points: LatLng[] = [
      [13.35, 74.8],
      [13.36, 74.79],
      [13.355, 74.792],
    ]
    const camera = projectCampus(points, 320, 510, 145, 190)
    const [se, nw] = points.map(camera.at)
    expect(se.y).toBeGreaterThan(nw.y)
    expect(se.x).toBeGreaterThan(nw.x)
    for (const { x, y } of points.map(camera.at)) {
      expect(x).toBeGreaterThanOrEqual(42)
      expect(x).toBeLessThanOrEqual(278)
      expect(y).toBeGreaterThan(144)
      expect(y).toBeLessThan(321)
    }
    expect(camera.path(points)).toMatch(/^M[^L]+L[^L]+L[^L]+$/)
  })
  it('centres a single venue and copes with zero sized panels', () => {
    const pos: LatLng = [13.35, 74.79]
    expect(projectCampus([pos], 320, 518, 145, 245).at(pos)).toEqual({ x: 160, y: 209 })
    expect(projectCampus([], 0, 0, 0, 0).path([pos])).not.toMatch(/NaN|Infinity/)
  })
  it('draws each usable segment once and excludes disallowed paths', () => {
    const dataset = fixture()
    const edge = { ...dataset.edges[0], allowed: true }
    expect(
      pathNetwork([edge, { ...edge, id: 'another' }, { ...edge, segmentId: 'forbidden', allowed: false }]),
    ).toEqual([edge.geometry])
    expect(campusExtent(dataset).length).toBeGreaterThan(0)
  })
})
