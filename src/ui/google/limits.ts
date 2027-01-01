// Per-tab controls bound accidental repeats. The provider account controls billing and quotas.
export const SESSION_LIMITS = { suggest: 120, details: 40, nearby: 12 } as const

export class LiveLimitError extends Error {
  constructor() { super('This page reached its Google request limit. You can still use saved campus places.') }
}
