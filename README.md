# Campus Loops

Plan a 30–90 minute daylight walk from MIT Manipal. Choose a starting point, budget and occasion, then compare the destinations and the time left before you need to return. Add a café or a must-visit stop, adjust the pace or set a deadline. The timer lets you mark arrivals and allow extra time at a stop.

**The campus data is a demo.** Routes follow mapped paths. Entrances, accessibility, shelter, hours and prices need local checks. The timetable uses IST. After dark you can preview a walk for tomorrow.

## Run locally

Use Node 24 and npm. No account or API key is required.

```sh
npm ci
npm run dev
```

The app loads the saved campus graph. Append `?data=fixture` for a synthetic test grid. Edit the underlined words to change the outing. **See walks** jumps past the map on small screens. **Itinerary** opens the route, timer, sharing and exports. Google Maps may choose a different path. Download GPX or KML to keep the planned line.

If street tiles or WebGL fail after the app loads, **Saved paths** draws the local path data and your chosen walk. S marks the start. Numbered stops follow the itinerary. Select a place on the diagram or use search for nearby places when pins are crowded. **Retry map** restores the street layer when it is available again. The diagram is a preview of the demo data. Opening the app from scratch still requires its files.

## Verify a change

```sh
npm run verify
npm run data:check
npm run benchmark
npx playwright install chromium
npm run test:browser -- --repeat-each=2
npm run test:browser:google
```

Verification runs Oxlint, TypeScript, Vitest and a Vite production build. The benchmark compares fresh and repeated route calculations and fails on a change in results. Browser tests cover the root and Pages paths, live OpenFreeMap tiles and offline use. The Google tests use a stub. CI also checks dependencies and reproduces the saved graph. Branch pushes run checks. Only main can publish to Pages.

React renders the planner in `src/ui`. The framework-independent code in `src/core` filters candidate walks against time, budget, access and opening hours. The displayed map and live listing search sit outside that calculation. `src/storage` validates data before restoring it.

## Data and privacy

- Save walks, field notes and calibration logs in this browser. Site-data removal can erase them. Export before repairing storage. Only saved-walk backups can be imported. An active timer uses tab storage. If storage is blocked, keep the page open.
- Links contain route choices. Calendar files and backups contain personal itinerary details. Share only what you intend. Map providers receive network and map-area requests. Opening an external listing or route sends that query to its provider.
- `npm run data:osm` rebuilds the graph from the included snapshot and elevation cache. See [provenance and refresh steps](data/osm/PROVENANCE.md). Before treating the data as verified, survey it and run `npm run data:check -- --production`. The demo intentionally fails that gate.
- The saved map extract and derived graph are © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Elevations use SRTM via [OpenTopoData](https://www.opentopodata.org/). [MapLibre](https://maplibre.org/) displays [OpenFreeMap](https://openfreemap.org/) Liberty by default. Preserve provider credits with any custom tiles. The source code has no licence grant in this repository.

## Google Maps

Listing and navigation links work without a key. Live venue search sends queries to Google and may incur charges. For a reviewed deployment only, copy [.env.example](.env.example) to `.env.local` and configure a browser key restricted to the permitted sites, Maps JavaScript API and Places API (New). Everything prefixed `VITE_` is public. Review [attribution and usage requirements](https://developers.google.com/maps/documentation/javascript/policies), quotas, billing and export permissions before enabling it. A failed map load falls back to the keyless map.

See [AUDIT.md](AUDIT.md) for limits and [SECURITY.md](SECURITY.md) for private reporting.
