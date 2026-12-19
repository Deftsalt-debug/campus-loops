import { useCallback, useState } from 'react'
import { readWalk, writeWalk, type WalkSession } from '../storage/walkSession'
import type { Plan } from '../core/types'

/** A walk has its own clock even if it later falls out of the suggestions. */
export function useWalkSession() {
  const [state,setState] = useState(() => readWalk())
  const update = useCallback((session: WalkSession | null) => {
    const ok = writeWalk(session)
    setState({session,unavailable:!ok,ignored:false})
  }, [])
  const start = useCallback((plan: Plan, startName: string, datasetVersion:string, startedAtMs:number) => {
    update({ plan, startName, datasetVersion, startedAtMs, adjustSec:0 })
  }, [update])
  return {...state,start,update}
}
