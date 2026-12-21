import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { LatLng } from '../core/types'
import { placeCoordinate, type mapRoutes } from './mapGeometry'
import { campusExtent, pathNetwork, projectCampus } from './savedGeometry'
import type { RouteMapProps, StopIndex } from './RouteMap'
import './SavedMap.css'

interface Props
  extends Pick<
    RouteMapProps,
    | 'dataset'
    | 'selectedId'
    | 'focus'
    | 'campusKey'
    | 'visiblePlaceIds'
    | 'selectedPlaceId'
    | 'onSelectPlace'
    | 'onFocusStop'
  > {
  routes: ReturnType<typeof mapRoutes>
  retry: () => void
  reason?: string
}

type Pin = {
  at: LatLng
  key: string
  name: string
  label: string
  accessibleName: string
  selected: boolean
  action: () => void
  kind: string
}

// No styles, fonts or tiles are fetched for this view. It stays available if
// the map service, WebGL, or the optional map chunk fails after the app loads.
export function SavedMap({
  dataset,
  routes,
  selectedId,
  focus,
  campusKey = 0,
  visiblePlaceIds,
  selectedPlaceId,
  onSelectPlace,
  onFocusStop,
  retry,
  reason,
}: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [view, resize] = useState({ width: 500, height: 500 })
  useLayoutEffect(() => {
    const container = root.current!
    const measure = () => resize({ width: container.clientWidth, height: container.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  const route = useMemo(() => routes.find((r) => r.id === selectedId), [routes, selectedId])
  const walk = route?.geometry
  const [home, setHome] = useState({ campusKey, selectedId, campus: false })
  // The campus button widens the view until a different route is picked.
  if (home.campusKey !== campusKey || home.selectedId !== selectedId) {
    setHome({ campusKey, selectedId, campus: home.campusKey !== campusKey })
  }
  const places = useMemo(
    () =>
      dataset.places.flatMap((place) => {
        const at = placeCoordinate(dataset, place)
        return at ? [{ place, at }] : []
      }),
    [dataset],
  )
  const chosen = places.find(({ place }) => place.id === selectedPlaceId)
  const overview = !walk || home.campus || !!chosen
  const { width, height } = view
  const top = Math.min(143, height * 0.32)
  const bottom = Math.min(195, height * 0.39)
  const projection = useMemo(() => {
    if (chosen) {
      // Keep the search result above the place card, including on short phones.
      const cardSpace = Math.min(350, Math.max(0, height - top - 45))
      return projectCampus([chosen.at], width, height, top, cardSpace)
    }
    const extent = !overview && walk ? walk.path : [...campusExtent(dataset), ...places.map((p) => p.at)]
    return projectCampus(
      extent.length ? extent : [[dataset.location.lat, dataset.location.lng]],
      width,
      height,
      top,
      bottom,
    )
  }, [dataset, places, chosen, overview, walk, width, height, top, bottom])
  const paths = useMemo(() => pathNetwork(dataset.edges).map(projection.path).join(''), [dataset.edges, projection])
  const pins: Pin[] = []
  if (walk && route && !chosen) {
    const add = (at: LatLng, index: StopIndex, name: string, label: string, accessibleName: string) => {
      const selected = focus?.planId === route.id && focus.index === index
      pins.push({
        at,
        name,
        label,
        accessibleName,
        selected,
        key: route.id + '-' + index,
        kind: 'stop',
        action: () => onFocusStop(selected ? null : { planId: route.id, index, reveal: false }),
      })
    }
    const start = dataset.starts.find((s) => {
      const node = dataset.nodes.find((n) => n.id === s.nodeId)
      return node && node.lat === walk.start[0] && node.lng === walk.start[1]
    })
    const first = start?.name ?? 'Start'
    add(walk.start, 'start', first, 'S', 'Start at ' + first)
    let number = 0
    walk.stops.forEach((stop, index) => {
      if (stop.passBy) add(stop.at, index, stop.name, '·', 'Pass by ' + stop.name)
      else {
        number += 1
        add(stop.at, index, stop.name, String(number), 'Stop ' + number + ', ' + stop.name)
      }
    })
  }
  if (onSelectPlace)
    for (const { place, at } of places) {
      if (place.id !== chosen?.place.id && visiblePlaceIds && !visiblePlaceIds.includes(place.id)) continue
      pins.push({
        at,
        name: place.name,
        accessibleName: 'Show details for ' + place.name,
        key: place.id,
        kind: place.category,
        label: '',
        selected: place.id === chosen?.place.id,
        action: () => onSelectPlace(place.id),
      })
    }

  // Only show names with room. Nearby places remain available through search.
  const occupied: { x: number; y: number }[] = []
  const labels: { x: number; y: number; w: number }[] = []
  const candidates = pins
    .sort((a, b) => Number(b.selected) - Number(a.selected))
    .map((pin) => ({ pin, ...projection.at(pin.at) }))
  const visible = candidates.filter(({ x, y, pin }) => {
    if (!pin.selected && (x < 23 || x > width - 23 || y < top - 3 || y > height - bottom + 3)) return false
    if (occupied.some((p) => Math.abs(p.x - x) < 44 && Math.abs(p.y - y) < 44)) return false
    occupied.push({ x, y })
    return true
  })
  const labelAt = (name: string, x: number, y: number) => {
    const w = Math.min(204, name.length * 7 + 13)
    const reserve = (left: number, centre: number, clearance: number) => {
      if (labels.some((p) => Math.abs(p.y - centre) < 25 && p.x < left + w && p.x + p.w > left)) return false
      if (occupied.some((p) => Math.abs(p.y - centre) < clearance && p.x + 18 > left && p.x - 18 < left + w)) return false
      labels.push({ x: left, y: centre, w })
      return true
    }
    for (const left of [x + 20, x - 20 - w]) {
      if (left < 6 || left + w > width - 6) continue
      if (reserve(left, y, 29)) return { left: left - x + 22, width: w }
    }
    for (const centre of [y - 34, y + 34]) {
      const left = Math.max(6, Math.min(x - w / 2, width - w - 6))
      if (centre < top - 10 || centre > height - bottom + 15) continue
      if (reserve(left, centre, 26)) return { left: left - x + 22, top: centre - y + 22, width: w }
    }
    return null
  }
  const line = walk ? projection.path(walk.path) : undefined
  const metres = [500, 200, 100, 50, 20, 10, 5].find((n) => n * projection.pixelsPerMetre <= 92)

  return (
    <div className="saved-map" ref={root} role="region" aria-label="Saved campus paths">
      <svg
        aria-hidden="true"
        width={width}
        height={height}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={paths} stroke="#b2c6b6" strokeWidth="6" />
        <path d={paths} stroke="#fffffa" strokeWidth="3.8" />
        {walk && (
          <>
            <path d={line} stroke="#fff" strokeWidth="10" />
            <path className="saved-walk" d={line} stroke="#096b55" strokeWidth="5.5" />
          </>
        )}
        {candidates.map(({ x, y, pin }) => (
          <circle
            key={pin.key}
            cx={x}
            cy={y}
            r="4"
            fill={pin.kind === 'stop' ? '#0b5e4c' : '#516c5d'}
            stroke="white"
          />
        ))}
      </svg>
      {visible.map(({ pin, x, y }) => {
        const style = !overview && pin.kind !== 'stop' && width < 500 ? null : labelAt(pin.name, x, y)
        return (
          <button
            key={pin.key}
            type="button"
            className={'saved-pin is-' + pin.kind}
            style={{ left: x, top: y }}
            aria-pressed={pin.selected}
            aria-label={pin.accessibleName}
            title={pin.name}
            onClick={pin.action}
          >
            <b>{pin.label}</b>
            {style && <span style={style}>{pin.name}</span>}
          </button>
        )
      })}
      {walk && home.campus && !chosen && (
        <button
          type="button"
          className="map-btn map-refit"
          onClick={() => setHome({ ...home, campus: false })}
          aria-label="Fit saved walk"
        >
          Fit
        </button>
      )}
      <div className="saved-status">
        <div>
          <p role="status">
            <strong>{route && !walk ? 'Route unavailable' : 'Saved paths'}</strong>
            <span className="sr-only">The street map is unavailable.</span>
          </p>
          <a target="_blank" rel="noreferrer" href="https://www.openstreetmap.org/copyright">
            © OpenStreetMap contributors
          </a>
        </div>
        {metres && (
          <span className="saved-scale" style={{ width: metres * projection.pixelsPerMetre }}>
            {metres} m
          </span>
        )}
        <button type="button" className="btn small" onClick={retry} title={reason ?? 'Load the street map again'}>
          Retry map
        </button>
      </div>
    </div>
  )
}
