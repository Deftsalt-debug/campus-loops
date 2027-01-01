import { companionLegs, type CompanionPlan } from '../core/companion'
import { isPlaceIdentifier } from '../core/identifiers'
import { isLivePlaceId } from '../core/livePlaces'
import { DEFAULT_CONFIG } from '../core/planner/config'
import { isPlanIdentifier } from '../core/share'
import type { KeyValueStore } from './calibrationLog'

export interface WalkSession {
  plan: CompanionPlan
  startName: string
  startedAtMs: number
  /** The walker can advance to the next stop or request extra time here. */
  adjustSec: number
  legFloor?: number
  finishedAtMs?: number
  datasetVersion?: string
}

export const WALK_KEY = 'campus-loops:walk-session'
const MAX_RAW_LENGTH = 128 * 1024
const STALE_AFTER_SEC = 3 * 3600
const maxDuration = DEFAULT_CONFIG.maxDurationMin * 60

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const label = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 1000
const number = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

/** Listing titles from a live provider can be embedded in the generated name. */
export function savedTitle(plan: CompanionPlan) {
  return plan.visits.some(visit => isLivePlaceId(visit.placeId))
    ? 'Campus walk with a Google Maps stop'
    : plan.name.slice(0, 240)
}

function timerPlan(plan: CompanionPlan): CompanionPlan {
  return {
    id: plan.id, startNodeId: plan.startNodeId, name: savedTitle(plan), totalSec: plan.totalSec,
    availableSec: plan.availableSec, bufferSec: plan.bufferSec,
    visits: plan.visits.map(({ name, placeId, dwellSec, arriveOffsetSec }, i) => ({
      placeId, dwellSec, arriveOffsetSec, name: isLivePlaceId(placeId) ? 'Stop ' + (i + 1) : name,
    })),
  }
}

function decodePlan(value: unknown): CompanionPlan | null {
  if (!record(value)) return null
  const {id,startNodeId,name,availableSec,bufferSec,totalSec,visits}=value
  if ((startNodeId !== undefined && !label(startNodeId)) || !label(id) || !isPlanIdentifier(id) || !label(name) ||
      !number(availableSec) || availableSec <= 0 || availableSec > maxDuration ||
      !number(totalSec) || totalSec <= 0 || totalSec > availableSec ||
      !number(bufferSec) || bufferSec < 0 || bufferSec > totalSec ||
      !Array.isArray(visits) || visits.length > DEFAULT_CONFIG.maxStops) return null
  const stops: CompanionPlan['visits'] = []
  let cursor = 0
  for (const visit of visits) {
    if (!record(visit)) return null
    const { placeId, name, arriveOffsetSec, dwellSec } = visit
    if (!label(placeId) || !isPlaceIdentifier(placeId) || !label(name) ||
        !number(arriveOffsetSec) || arriveOffsetSec < cursor ||
        !number(dwellSec) || dwellSec < 0) return null
    cursor = arriveOffsetSec + dwellSec
    if (cursor > totalSec - bufferSec + 1e-6) return null
    stops.push({name,placeId,arriveOffsetSec,dwellSec})
  }
  return timerPlan({id,startNodeId,name,availableSec,bufferSec,totalSec,visits:stops})
}

/** Validate every field used to build legs, including older full-plan snapshots. */
export function restoreSession(raw: string | null, now: number): WalkSession | null {
  if (!raw || raw.length > MAX_RAW_LENGTH || !Number.isFinite(now)) return null
  let data: unknown
  try { data = JSON.parse(raw) } catch { return null }
  if (!record(data)) return null
  const plan = decodePlan(data.plan)
  const {startName,startedAtMs,adjustSec,legFloor,finishedAtMs,datasetVersion}=data
  if (!plan || !label(startName) || !number(startedAtMs) || !Number.isSafeInteger(startedAtMs) ||
      startedAtMs < 0 || startedAtMs > now ||
      (now - startedAtMs)/1000 > plan.totalSec + STALE_AFTER_SEC ||
      !number(adjustSec) || adjustSec < -STALE_AFTER_SEC || adjustSec > plan.totalSec ||
      (datasetVersion !== undefined && !label(datasetVersion))) return null
  if (finishedAtMs !== undefined && (!number(finishedAtMs) || !Number.isSafeInteger(finishedAtMs) ||
      finishedAtMs < startedAtMs || finishedAtMs > now)) return null
  if (legFloor !== undefined && (!number(legFloor) || !Number.isInteger(legFloor) ||
      legFloor < 0 || legFloor >= companionLegs(plan,startName).length)) return null
  return {plan,startName,startedAtMs,adjustSec,legFloor,finishedAtMs,datasetVersion}
}

function tab(): KeyValueStore | null {
  try { return globalThis.sessionStorage ?? null } catch { return null }
}

export function readWalk(store: KeyValueStore | null = tab(), now = Date.now()) {
  try {
    const raw = store?.getItem(WALK_KEY) ?? null
    const session = restoreSession(raw,now)
    return {session, unavailable: !store, ignored: !!raw && !session}
  } catch {return {session:null, unavailable:true, ignored:false}}
}

export function writeWalk(session: WalkSession | null, store: KeyValueStore | null = tab()) {
  if (!store) return false
  try {
    if (session) {
      const {plan,startName,startedAtMs,adjustSec,legFloor,finishedAtMs,datasetVersion} = session
      store.setItem(WALK_KEY, JSON.stringify({
        plan:timerPlan(plan),startName,startedAtMs,adjustSec,legFloor,finishedAtMs,datasetVersion,
      }))
    } else store.removeItem(WALK_KEY)
    return true
  } catch {return false}
}
