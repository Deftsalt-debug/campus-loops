import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { OCCASION_IDS, OCCASIONS } from '../src/core/planner/occasions';
import { plan, preparePlanner } from '../src/core/planner/plan';
import type { Dataset, PlanRequest } from '../src/core/types';
import demo from '../src/data/manipal-demo.json';

// Repeatable campus workload. The digest detects changes to routes, timings,
// rankings and blockers while comparing performance on the same machine.
const dataset = demo as unknown as Dataset;
const now = new Date('2026-10-01T10:00:00+05:30');
const requests: PlanRequest[] = dataset.starts.flatMap((start) =>
  OCCASION_IDS.flatMap((occasion) => [false, true].map((rain) => ({
    startId: start.id, occasion, ...OCCASIONS[occasion].defaults,
    requiredPlaceIds: [], avoidSteps: rain, rain,
  }))),
);
const interactive = preparePlanner(dataset);
const calculate = (request: PlanRequest) => plan(dataset, request, now);

function measure(compute: typeof calculate) {
  const durations: number[] = [];
  const digest = createHash('sha256');
  for (const request of requests) {
    // Simulate the periodic time check after rendering this route. Warm both
    // implementations with the same exact call. Never cache final results.
    compute(request);
    for (let round = 0; round < 3; round++) {
      const start = performance.now();
      const result = compute(request);
      durations.push(performance.now() - start);
      if (round === 0) digest.update(JSON.stringify(result));
    }
  }
  durations.sort((a, b) => a - b);
  return {
    requests: requests.length, samples: durations.length,
    medianMs: +durations[Math.floor(durations.length * 0.5)].toFixed(2),
    p95Ms: +durations[Math.floor(durations.length * 0.95)].toFixed(2),
    maxMs: +durations.at(-1)!.toFixed(2),
    totalMs: +durations.reduce((a, b) => a + b, 0).toFixed(2),
    resultDigest: digest.digest('hex'),
  };
}

const fresh = measure(calculate);
const repeated = measure((request) => interactive(request, now));
if (fresh.resultDigest !== repeated.resultDigest) throw new Error('Routing reuse changed planner output');
console.log(JSON.stringify({ fresh, repeated }, null, 2));
