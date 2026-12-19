import type { Graph } from '../graph/buildGraph';
import { routingWeight, trueSeconds, type CostModel } from '../graph/edgeCost';
import { dijkstra, type ShortestPaths } from '../routing/dijkstra';
import { reconstructPath } from '../routing/path';
import type { Edge, Place } from '../types';

/** One walking leg between two nodes, timed in true seconds. */
export interface Leg {
  edges: Edge[];
  seconds: number;
  meters: number;
}

/** A scheduled visit before it is turned into a user-facing Visit. */
export interface ScheduledVisit {
  place: Place;
  arriveSec: number;
  dwellSec: number;
  /** Number of walk edges completed at arrival; distinguishes repeated nodes. */
  afterEdge: number;
}

/** A feasible candidate outing, generated or curated, before ranking. */
export interface Itinerary {
  id: string;
  kind: 'generated' | 'curated';
  /** Curated walk name, when there is one. */
  walkName?: string;
  walkTags: string[];
  edges: Edge[];
  visits: ScheduledVisit[];
  walkingSec: number;
  dwellSec: number;
  totalSec: number;
  spendLowInr: number;
  spendHighInr: number;
}

/** The time and money limits a search must respect. */
export interface Limits {
  availableSec: number;
  budgetInr: number;
}

/** Per-request routing state shared by the generated and curated searches. */
export interface RequestContext {
  graph: Graph;
  model: CostModel;
  startNode: string;
  /** Weekday and seconds since IST midnight when the outing begins. */
  weekday: number;
  nowSec: number;
  bufferSec: number;
  requiredIds: Set<string>;
  requireCafe: boolean;
  avoidSteps: boolean;
  maxStops: number;
  dwellSec: (place: Place) => number;
  edgeSeconds: (edge: Edge) => number;
  /** Shortest true-time walk from the start to each node. */
  fromStart: ShortestPaths;
  /** Shortest true-time walk from each node back to the start (a lower bound for any return). */
  toStartLowerBound: ShortestPaths;
  /** Rain-aware leg between two nodes; null when unreachable. Cached per request. */
  leg: (from: string, to: string) => Leg | null;
  /**
   * A way home from `from` that avoids segments already walked, or null when
   * none is worth it. Deterministic for a given stop sequence, so shared plans
   * rebuild to the same route.
   */
  loopHome: (from: string, walkedSegments: ReadonlySet<string>) => Leg | null;
}

export interface LoopOptions {
  reuseFactor: number;
  maxDetour: number;
}

/** Metres of a leg that run along any of the given segments. */
export function overlapMeters(leg: Leg, segments: ReadonlySet<string>): number {
  return leg.edges.reduce((sum, e) => sum + (segments.has(e.segmentId) ? e.meters : 0), 0);
}

type Routing = Pick<RequestContext, 'edgeSeconds' | 'fromStart' | 'toStartLowerBound' | 'leg' | 'loopHome'>;
type Inputs = Omit<RequestContext, keyof Routing>;

export function createRequestContext(
  args: Inputs,
  loopOptions: LoopOptions = { reuseFactor: 4, maxDetour: 2 },
): RequestContext {
  return { ...args, ...routeNetwork(args, loopOptions) };
}

/**
 * Keep just the current route network while the user edits a walk. Prices,
 * hours, deadlines, chosen stops and buffer are always read from fresh inputs.
 * The caller owns the immutable graph. A change in any routing cost resets it.
 */
export function reuseRouting() {
  let previous: { graph: Graph; costs: string; routes: Routing } | undefined;
  return (args: Inputs, options: LoopOptions): RequestContext => {
    const { graph, model, startNode } = args;
    const costs = JSON.stringify([startNode, model.paceMps, model.climbSecPerM, model.rain,
      model.rainUncoveredMultiplier, options.reuseFactor, options.maxDetour]);
    if (!previous || previous.graph !== graph || previous.costs !== costs) {
      previous = { graph, costs, routes: routeNetwork(args, options) };
    }
    return { ...args, ...previous.routes };
  };
}

function routeNetwork({ graph, model, startNode }: Inputs, loopOptions: LoopOptions): Routing {
  const secondsCache = new Map<string, number>();
  const edgeSeconds = (edge: Edge) => {
    let s = secondsCache.get(edge.id);
    if (s === undefined) {
      s = trueSeconds(edge, graph.ascent.get(edge.id) ?? 0, model);
      secondsCache.set(edge.id, s);
    }
    return s;
  };
  const weightCache = new Map<string, number>();
  const weight = (edge: Edge) => {
    let value = weightCache.get(edge.id);
    if (value === undefined) {
      value = routingWeight(edge, graph.ascent.get(edge.id) ?? 0, model);
      weightCache.set(edge.id, value);
    }
    return value;
  };

  // One Dijkstra per distinct source node, reused for every leg in this request.
  const searches = new Map<string, ShortestPaths>();
  const fromStart = dijkstra(graph, startNode, edgeSeconds);
  // Without a rain penalty this is the exact same search as the first leg.
  if (!model.rain) searches.set(startNode, fromStart);
  const legs = new Map<string, Leg | null>();
  const leg = (from: string, to: string): Leg | null => {
    // Node and segment IDs are unrestricted dataset strings; delimiters may occur in them.
    const key = JSON.stringify([from, to]);
    if (legs.has(key)) return legs.get(key)!;
    let sp = searches.get(from);
    if (!sp) {
      sp = dijkstra(graph, from, weight);
      searches.set(from, sp);
    }
    const edges = reconstructPath(sp, to);
    const result = edges && toLeg(edges);
    legs.set(key, result);
    return result;
  };

  const toLeg = (edges: Edge[]): Leg => ({
    edges,
    seconds: edges.reduce((sum, e) => sum + edgeSeconds(e), 0),
    meters: edges.reduce((sum, e) => sum + e.meters, 0),
  });

  const loops = new Map<string, Leg | null>();
  const loopHome = (from: string, walked: ReadonlySet<string>): Leg | null => {
    const quickest = leg(from, startNode);
    if (!quickest || quickest.edges.length === 0) return null;
    const reused = overlapMeters(quickest, walked);
    if (reused === 0) return null; // already a loop
    const key = JSON.stringify([from, [...walked].sort()]);
    if (loops.has(key)) return loops.get(key)!;
    const penalised = (edge: Edge) => weight(edge) * (walked.has(edge.segmentId) ? loopOptions.reuseFactor : 1);
    const edges = reconstructPath(dijkstra(graph, from, penalised, { target: startNode }), startNode);
    const candidate = edges && toLeg(edges);
    const worthIt =
      candidate !== null &&
      candidate.seconds <= quickest.seconds * loopOptions.maxDetour &&
      overlapMeters(candidate, walked) < reused;
    const result = worthIt ? candidate : null;
    // A new set of stops can produce many different segment combinations.
    // Bound memory across repeated edits on the same network.
    if (loops.size >= 512) loops.delete(loops.keys().next().value!);
    loops.set(key, result);
    return result;
  };

  return {
    edgeSeconds,
    fromStart,
    toStartLowerBound: dijkstra(graph, startNode, edgeSeconds, { reverse: true }),
    leg,
    loopHome,
  };
}

/** Sum of upper or lower spend over visits. Unknown prices never reach here. */
export function spendOf(place: Place, dwellSec: number): { low: number; high: number } {
  if (dwellSec === 0) return { low: 0, high: 0 };
  return { low: place.spendLowInr ?? 0, high: place.spendHighInr ?? 0 };
}

export function isCafeRequirementMet(visits: { place: Place; dwellSec: number }[]): boolean {
  return visits.some((v) => v.place.category === 'cafe' && v.dwellSec > 0);
}
