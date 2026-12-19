import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { liveIdsIn } from '../core/livePlaces'
import { preparePlanner } from '../core/planner/plan'
import { encodeShare, walkUrl } from '../core/share'
import { toIst } from '../core/time/clock'
import type { Dataset, PlanResult } from '../core/types'
import { fromIstInput } from './format'
import { useGoogle } from './google/useGoogle'
import { useLiveStops } from './google/useLiveStops'
import { inputErrors, toRequest, type FormState } from './planningState'

export type SharedSelection = { planId: string; note: string | null; blocked?: boolean }

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    const t = setInterval(refresh, intervalMs)
    // Mobile browsers suspend timers in the background. Recheck deadlines as
    // soon as someone returns to the app, rather than showing a stale walk.
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(t)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs])
  return {
    now,
    refresh: () => {
      const at = new Date()
      setNow(at)
      return at
    },
  }
}

/** Places named by a generated plan ID such as "g:a.b"; curated walks name none. */
const planStops = (planId: string | undefined) =>
  planId && (planId.startsWith('g:') || planId.startsWith('l:')) ? planId.slice(2).split('.') : []

/** Keep the route, departure clock, provider and share link on one settled form. */
export function usePlanning(
  baseDataset: Dataset | null,
  form: FormState | null,
  shared: SharedSelection | null,
  selectedId: string | null,
) {
  const google = useGoogle(baseDataset)
  const { now: realNow, refresh: refreshTime } = useNow(30_000)
  // ---- Plan (deferred so typing and tapping stay instant) ----
  const deferredForm = useDeferredValue(form)
  const pending = form !== deferredForm

  // Google Maps places a walk relies on load first; both the current and the
  // deferred form count, so a stop is never missing while planning catches up.
  const neededLive = useMemo(
    () =>
      liveIdsIn([
        ...(form?.required ?? []),
        ...Object.keys(form?.dwellOverridesMin ?? {}),
        ...(deferredForm?.required ?? []),
        ...Object.keys(deferredForm?.dwellOverridesMin ?? {}),
        ...planStops(shared?.planId),
      ]),
    [form, deferredForm, shared],
  )
  const live = useLiveStops(baseDataset, google, neededLive)
  const dataset = live.dataset
  const liveBlocked = live.loading || live.errors.length > 0
  // Stable unless the preview time or the 30-second clock changes, so hovering doesn't re-plan.
  const previewAt = deferredForm?.previewAt ?? ''
  const previewNow = useMemo(() => (previewAt ? fromIstInput(previewAt) : null), [previewAt])
  const now = previewNow ?? realNow
  const planner = useMemo(() => (dataset ? preparePlanner(dataset) : null), [dataset])
  const result: PlanResult | null = useMemo(() => {
    if (!planner || !deferredForm || shared?.blocked || liveBlocked) return null
    if (Object.values(inputErrors(deferredForm)).some(Boolean)) return null
    const request = toRequest(deferredForm)
    return planner(request, now, shared?.planId || null)
  }, [planner, deferredForm, shared, now, liveBlocked])

  const plans = useMemo(() => result?.plans ?? [], [result])
  // The card a person taps answers immediately; the map and itinerary follow in
  // a deferred render, so the press paints first and the heavier work never delays it.
  const deferredSelectedId = useDeferredValue(selectedId)
  // If the chosen plan disappears (inputs changed), fall back to the best one.
  const chosen = plans.find((p) => p.id === selectedId) ?? plans[0] ?? null
  const selected = plans.find((p) => p.id === deferredSelectedId) ?? plans[0] ?? null
  const selectedIndex = selected ? plans.indexOf(selected) : -1
  // Keep the address bar as a shareable link to the selected plan.
  const shareHash =
    dataset && deferredForm && selected
      ? encodeShare({
          datasetVersion: dataset.datasetVersion,
          request: toRequest(deferredForm),
          planId: selected.id,
          ...(deferredForm.previewAt ? { at: now.toISOString() } : {}),
        })
      : ''
  useEffect(() => {
    const url = `${window.location.pathname}${window.location.search}${shareHash}`
    if (!dataset || !form || shared || form !== deferredForm) return
    if (window.location.hash !== shareHash) window.history.replaceState(null, '', url)
  }, [shareHash, dataset, form, deferredForm, shared])
  const shareUrl = walkUrl(window.location, shareHash)

  const startSec = result?.context ? toIst(now).secondOfDay : null
  return {
    chosen,
    dataset,
    deferredForm,
    google,
    live,
    liveBlocked,
    now,
    pending,
    planner,
    plans,
    previewNow,
    realNow,
    refreshTime,
    result,
    selected,
    selectedIndex,
    shareHash,
    shareUrl,
    startSec,
    ...inputErrors(form),
  }
}
