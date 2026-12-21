import type { Dataset, Edge, LatLng } from '../core/types'
import { coordinateBounds } from './mapGeometry'

// A local, north-up projection for the campus extract. Fit the walk or the
// selected venue inside the space between the search box and the route card.
export function projectCampus(
  points: LatLng[],
  width: number,
  height: number,
  insetTop: number,
  insetBottom: number,
) {
  const [[west, south], [east, north]] = coordinateBounds(points) ?? [
    [0, 0],
    [0, 0],
  ]
  const midLat = (north + south) / 2
  const midLon = (east + west) / 2
  const lonFactor = Math.cos((midLat * Math.PI) / 180)
  const space = Math.max(1, height - insetTop - insetBottom)
  const scale = Math.min(
    Math.max(1, width - 86) / Math.max((east - west) * lonFactor, 0.001),
    space / Math.max(north - south, 0.001),
  )
  const at = ([lat, lon]: LatLng) => ({
    x: width / 2 + (lon - midLon) * scale * lonFactor,
    y: insetTop + space / 2 - (lat - midLat) * scale,
  })
  const path = (line: LatLng[]) =>
    line
      .map((pos, n) => {
        const { x, y } = at(pos)
        return (n ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
      })
      .join('')
  return { at, path, pixelsPerMetre: scale / 111195 }
}

export function pathNetwork(edges: Edge[]) {
  const lines = new Map<string, LatLng[]>()
  for (const edge of edges) {
    if (edge.allowed && !lines.has(edge.segmentId)) lines.set(edge.segmentId, edge.geometry)
  }
  return [...lines.values()]
}

export function campusExtent(dataset: Dataset): LatLng[] {
  const starts = new Set(dataset.starts.map((s) => s.nodeId))
  return dataset.nodes.filter((n) => starts.has(n.id)).map((n) => [n.lat, n.lng])
}
