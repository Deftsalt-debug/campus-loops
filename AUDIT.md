# Campus Loops audit

## Baseline at 5a7daf8

Campus Loops plans daylight walks around MIT Manipal. It combines a saved walking graph, visit times, spending estimates, preferences and return deadlines. The browser handles route choice, sharing, backups, field notes, calibration, exports and a live walk timer. The keyless map uses OpenFreeMap. A configured deployment can also search Google Maps.

I inventoried the 147 tracked files, reviewed the planner, data, storage, components, map integrations, tests, build and release material, and inspected five screen widths. Lint, type checking, 1,900 tests, build and three root-path Chromium checks passed. Those checks loaded actual street tiles and exercised a provider failure. The benchmark for 96 requests over three rounds produced a 3.39 ms median and 17.10 ms p95 on this machine. The same workload can compare route output by digest.

## Findings

- A damaged tab session with a null visit passes the shallow checks and throws while building legs. I reproduced an error screen that returned on reload. Future starts and invalid leg indexes can also break the countdown. A storage write failure is silent. The timer can keep a wake lock after its deadline.
- Starting a timer uses a plan up to 30 seconds old and can overwrite another walk. The companion tries to scroll to its card while the map also scrolls to the stop. At 375 px I landed on the map with no visible timer. The three route choices began over 900 px below the top. Controls and search text were clipped. Repeated route titles and small pills made the choices hard to scan.
- The planner repeats equivalent shortest-path work on dry routes. A failure involving both time and money can join independent minimums from two different routes into one impossible recommendation. Shared links and calendar files copy unrelated page parameters. Saved titles and complete tab snapshots can contain live place names even though the documentation describes identifiers only.
- The map can show earlier live results during a new search. Empty nearby results look like perpetual loading. Per-page request limits cannot guarantee a bill. The README, release history, manifest and roadmap repeat stale totals, hosting assumptions and instructions.
- The workflow checks pull requests and main but misses a push to this branch. Some configuration files sit outside the TypeScript check. No physical route survey, paid provider test or production release is part of this review.

## Plan

1. Validate and minimize tab snapshots, handle unavailable storage, check feasibility again at departure, preserve active walks, release wake locks and keep the timer in view.
2. Keep unrelated query parameters and provider details out of new shared and stored data. Isolate asynchronous search state and remove fixed billing promises.
3. Reuse route work without changing ranked routes. Give a feasible time and price pair when both constraints fail and verify the edge cases with focused tests.
4. Retain the editable sentence and real map. Shorten the path from the phone controls to the walks, give each choice a distinct destination and make the timeline easier to reach. Preserve keyboard, reduced motion and dark mode.
5. Test the built app under both base paths and the fake Google adapter. Extend verification to branch pushes while leaving publication restricted to main. Condense duplicate notes into a runbook and keep the data provenance file.

## Owner review

- Paths, entrances, steps, shelter, prices and hours need independent field checks. Keep the demo flag and production data gate. A successful build does not certify a walk.
- No source-code licence was selected. Preserve the [OpenStreetMap credit](https://www.openstreetmap.org/copyright) and [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) with the data. Keep the snapshot and elevation cache for offline reproduction.
- Before enabling paid providers, review the [Maps JavaScript policies](https://developers.google.com/maps/documentation/javascript/policies) and [Places requirements](https://developers.google.com/maps/documentation/places/web-service/policies), especially attribution, fallback maps, transient results, user exports and legacy backups. Place identifiers have different storage rules from listing content. No existing saved data is purged. Review quotas, credentials, privacy terms and permitted exports before launch.

## Branch results

- The planner now chooses one feasible alternative for combined limits. Repeated calculations reuse a bounded context per dataset. A 96-request, three-sample-per-request run produced the same output digest as the original planner. On this machine the fresh median was 3.07 ms and the immediate repeat median was 0.12 ms. These timings measure computation only.
- The timer rechecks the selected route at departure, distinguishes the starting node, warns about storage failures, releases its wake lock and restores only validated timer fields. Map focus no longer scrolls the timer off the phone. A style collision between a walking leg and an entire walk card was covering part of the return time. A narrow-screen test now checks the bounds of every segment.
- Saved routes, backups, field notes, calibration, previews, exports, live search and map providers remain available. Destructive repairs and clearing the full log now require explicit confirmation. The planning hook handles the editable form, clock, live stops and share link together.
- Local verification passed lint, type checking, 1,928 Vitest tests, build, dependency audit, routing parity and a byte-identical offline graph rebuild. The real street map and offline workflows ran twice at both base paths (36 passes). Five additional Google adapter scenarios passed with a stub. Browser checks used Chromium and synthetic actions, including reduced motion, touch, dark mode and keyboard navigation. Screen widths inspected were 320, 375, 810, 960 and 1440 px.
- The fixture validator reported zero errors and two expected warnings. Strict production mode still rejects the demo marker and 33 placeholder values. A survey and provider review remain prerequisites for representing the data as verified. Vite warns about the lazy MapLibre chunk (about 1.06 MB before gzip). Its worker and attribution remain intact.
- The old [manifest](https://github.com/Deftsalt-debug/campus-loops/blob/5a7daf8d4211d086096044d51868154335962e57/MANIFEST.md), [release log](https://github.com/Deftsalt-debug/campus-loops/blob/5a7daf8d4211d086096044d51868154335962e57/RELEASE.md) and [early roadmap](https://github.com/Deftsalt-debug/campus-loops/blob/5a7daf8d4211d086096044d51868154335962e57/ROADMAP.md) remain available in history. Replaced duplicate and obsolete release directions with one README, a security contact and the [data record](data/osm/PROVENANCE.md). No feature was removed.
