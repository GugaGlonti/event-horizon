# City streets, skylines and public transport

See [Terrain, growth and foundations](terrain-growth.md) for city recipes, engineering limits and survey measurements.

## Exploring the three production cities

In the desktop development launcher open **Structure Laboratory → Cities**. Keep
**Entire City** selected for either of the first two named views after the overview.
Switch between Noclip and Walkthrough, or choose a public venue under District / Facility.
Day at the two Pelagos sites and Twilight on Rime reproduce the comparison settings.

| City          | Noclip         | Walkthrough           | Enterable street venues                    | Line to North Gardens |
| ------------- | -------------- | --------------------- | ------------------------------------------ | --------------------- |
| Port Helios   | Grand Capital  | Helios Central        | Sunroom patisserie, Meridian travel office | Helios Skyrail, 24 s  |
| Pelagos Haven | Ocean Garden   | Haven Quay            | Sunrise Bakery, Reef Florist               | Haven Ferry, 36 s     |
| Rime Survey   | City of Lights | Sheltered high street | Aurora Bakery, Survey Post                 | Rime Tram, 30 s       |

In Main, take the public pedestrian exit from the terminal. Follow the wayfinding
along the paved walk to the platform. At Helios climb the ramp to reach the train.
The high street branches beyond the platform approach. Use the ship guide for the
return. The street venues are furnished walking spaces. Purchases, repairs and
other transactions stay with the existing port services.

To try a ride directly, select the line under District / Facility, then **Ride to
North Gardens** or **Ride to spaceport**. The lab starts the clock at that stop.
Walk forward into the open cabin until the prompt changes to **Walk off to exit**.
Wait for departure and for the same prompt at the other end. Walk back out on
the platform side. Continue east to the gardens, or wait for the return service.
The elevated city express at Helios and the moored yellow launch at Haven are scenery.

## Plan ownership and extension

1. Keep the geographic anchor, local pad layout, block IDs and damage addresses in
   `cityPlan.ts` and `cityLayout.ts`. All positions are metres in the city's tangent
   frame. The previous generator supplies the permanent address ledger.
   Surveyed cities replace the original streets and positions in `urbanGrowth.ts`.
   Keep the main random sequence independent of infill. Reject overlap with roads,
   existing plots, liquid, port approaches and transit. A new interpretation of an
   existing damage key needs a snapshot migration. New lots have new keys.
2. Register a line in `src/engine/planetary/urbanTransit.ts` and a matching profile
   in `urbanPlan.ts`. Cities without a line retain their existing generator.
   `UrbanPlan` version 1 is the serializable street layer, cached per settlement
   object. Use `StreetPlan` for rotated street-local construction. It transforms
   once into the city frame. The pad reference is at 0.64 times the city radius
   on +Z. IDs are stable within each collection and settlement. Include walkable
   decks, wall and furniture solids, doors left open in those solids, coarse
   flight envelopes, venue bounds and entries, and clear resident paths.
3. For waterways, extend `urbanWater.ts` and use the same boundary in grading,
   liquid queries, paving, planting, support and rendering. Haven retains its civic
   canals, six cross-city bridges and covered landing. The excavated ferry
   harbour joins the ocean through a graded eastern outlet.
   Check the entire rotated footprint of every new foundation and both banks.
   Do not derive support from the water shader.
4. Build the matching district in `src/features/planets/rendering/urbanGeometry.ts`.
   Use the same local axes as the street builder. The kit 18 skyline variants use
   production `urbanBuildings.ts` geometry. The transit platforms use kit 16 plates.
   Tag each merged range before drawing it. `urbanKit` means actual catalogue
   geometry, `urbanBespoke`, `urbanLandmark` and `urbanVenue` identify custom
   pieces, and `urban` covers procedural families and named transit infrastructure.
   Register scope membership in `architectureMetrics.ts`, provenance in
   `architectureInventory.ts`, and views in `structureAreas.ts` and `structureSites.ts`.
   Keep the procedural placement of a kit separate from its asset origin. Water
   surfaces and moving vehicles are excluded from static building totals.
5. The city worker and existing block admission path retain skyline coverage.
   The street mesh is batched on the client. A 2 m reference radius switches up
   at 6 projected pixels and down at 4. The near tier owns a 256-square lighting
   map. Dispose replaced geometry, materials and maps in `UrbanDistrict.tsx`.
   Keep the walking patch independent of both visibility and detail. Test near
   and far tiers below 115,000 and 50,000 street triangles in at most eight batches.
   The facility cap is 512 boxes, including the port. Helios uses all 512.
   Consolidate flight envelopes before adding another. Walking uses nearby solids.

## Authority and recovery

The 414 m shuttle samples position and shutter travel analytically from world time.
The 10 s stop includes opening and closing. The flight collider protects the swept
envelope. `CityTransit` rebuilds nearby ramps, platforms, gates and the moving cabin
in each walking patch. It carries the pilot across frame changes and jumps and
clears a closing threshold toward the side containing the pilot's centre. The
server owns the clock, contact and ship lease. A live reconnect follows the moving
car. An offline save in a car or doorway resolves to the nearest safe platform
because the old world clock need not survive a reload.

Venue interiors and cabins count as shelter. Overhangs outside remain exposed.
Street rounds use existing residents and surveyed posts. Non-watch residents
return to their post in a squall and resume when conditions improve. The system
does not simulate a citywide population. The three surveyed cities use distinct route plans.
Rime uses stepped compounds on graded ground and a lower glacier network.
Other residential floors and the research links are exterior scenery. There is
no private-floor generator, live zoning editor or player-controlled boat.

## Repeatable checks

Use the default Vite mode and an available Playwright Chromium installation as in
[playtesting](playtesting/README.md). Set the URL to the local development port.

```sh
url=http://127.0.0.1:43170
node scripts/playStructureSites.mjs "$url" test-results/city-views cities
node scripts/playStructureSites.mjs "$url" test-results/city-rides rides
node scripts/playStructureSites.mjs "$url" test-results/city-sources architecture
for city in helios haven rime; do
  MAIN_SITE=$city STREET_WALK=1 node scripts/playtestRealms.mjs "$url" solo-walk "test-results/main-$city"
done
node scripts/playtestRealms.mjs "$url" lighting test-results/lighting
npm test -- tests/urban*.test.ts tests/cityTransit*.test.ts tests/havenDistrict.test.ts tests/rimeStreet.test.ts tests/architectureBreakdown.test.ts
LOAD_SCENARIO=walking npm run test:load -- 2 8 16
```

The views replay uses 1600 × 900, DPR 1, 2.6 s settling and 3 s of animation frame
intervals. Compare draws and triangle counts alongside frame times on a refresh-limited
display. The network tests use an aboard fixture and two real loopback clients per
site. The walking load scenario measures ordinary on-foot networking, not a city crowd.

## Historical comparison before terrain-aware growth

These are short desktop Chromium/Metal runs with the same lab camera positions
backported to the previous generator. Times are local observations, not budgets.
Draws and triangles are from the first new run, before repeating with other checks idle.

| City / view   | Previous fps | New fps | Repeat fps | Draws before → after | Triangles before → after |
| ------------- | -----------: | ------: | ---------: | -------------------: | -----------------------: |
| Helios flight |        59.34 |   59.01 |      59.01 |             90 → 102 |        352,924 → 455,370 |
| Helios street |        59.34 |   59.34 |      59.01 |             84 → 103 |        300,714 → 457,936 |
| Haven flight  |        59.34 |   59.34 |      59.01 |             85 → 111 |        311,015 → 544,085 |
| Haven street  |        59.34 |   59.01 |      59.34 |             76 → 105 |        201,121 → 464,601 |
| Rime flight   |        60.00 |   58.68 |      59.67 |             90 → 109 |        395,668 → 488,032 |
| Rime street   |        60.00 |   56.00 |      59.67 |             78 → 112 |        283,828 → 494,636 |

Rime street p95 was 33.3 ms and 16.7 ms on repeat. The other new views stayed at
16.7–16.8 ms p95. Haven street geometry more than doubled. Matching the display
refresh rate does not establish available GPU headroom. Two returns from Space
Stations to Cities in the inspection check recorded 102 then 103 geometries and
35 textures each. That short check cannot establish a long-term memory bound.

The 46-city catalogue comparison preserved the prior lot IDs, templates, uses
and district assignments. Generated building counts changed from 192 to 192 at
Helios, 81 to 132 at Haven, and 83 to 94 at Rime. The three facilities use 512,
304 and 211 flight boxes respectively. The other 43 retained their lot lists
and box counts. The seven berth tests walk from each public street exit to the
high street and back. The separate Main browser runs used Helios 03, Haven 01
and Rime 02 for landing, street reload, ship return and takeoff.
