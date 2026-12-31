# Terrain, growth and foundations

Use **Asset Library → Architecture → Cities → Terrain & Foundations**. The survey replaces the
live visit while it is open. Drag to orbit, right drag to pan, scroll to zoom and use
Top view to compare outlines. The eight layers show the unbuilt surface, graded ground,
cut and fill, foundation supports, streets, water, planting and a combined massing model.
Use **Return to city** for the actual facades, pilot, ship, lighting and interaction.
The survey uses the entire settlement. A bookmark or Architecture Breakdown filter
does not crop it. Changing pattern, stage, density or growth direction and selecting
**Regenerate** works on a local copy. Reset restores the production recipe. A preview
cannot create a lease, change a save or publish a city to the server.

## From planet to block

1. Keep the named settlement and port coordinates in the catalogue. In
   `planetProfiles.ts`, sample the unbuilt body with `naturalTerrainHeight` before
   installing the settlement. Only the three cities with a registered urban line get
   this survey. The other 43 settlements retain their original generation path.
2. `elevationPlan.ts` retains the historical level for comparison. Sample each
   land project on an 11 × 11 grid in that frame. Use the same rays for all
   options, including the access transects and approach probes. Select a level
   once and survey the final footprint there. `landSurvey.ts` stores a version 2 grid of 49 × 49 heights in decimetres, relative
   to the port tangent plane. Sampling intervals are 120 m at Helios and about 62.5 m
   at the other two cities. X and Z locate a point on the plane. Transform
   [x, body radius + anchor elevation, z] by the tangent rotation and normalize.
   A radial height H becomes (body radius + H) × dot(up, direction) − plane radius.
   Evaluate the sea datum in the same frame. Slope, local relief and climate give
   planning estimates of rock exposure and vegetation. They are proxies for
   suitability. Fine detail and liquid contact come from the normal terrain queries.
3. `cityRoutes.ts` specifies the rights of way, in **X, Z, optional Y** order. An explicit
   street node belongs to each shared junction. A crossing at a different height is
   a separate route. `growthNetwork.ts` tries offsets on either side of the alignment
   and scores slope, relief, water, vegetation and difference from grade. Prescribe Y only
   for protected connections and intentional spans. Fit remaining shared nodes
   to the survey with an 11.4% grade target. Check the 12% limit on the complete
   path including intermediate bends and the final link. Test every phase. Grid and branching
   previews change intermediate alignments and add a loop or fork in a later district.
4. `cityLayout.ts` generates the existing address ledger so historical building IDs,
   uses, templates and district assignments survive. For surveyed sites `urbanGrowth.ts`
   constructs the version 2 street and plot geometry. Reserve the port, transit, major
   landmarks and existing quay buildings first. Score frontage by building use,
   plot depth, slope, earthworks, establishment stage, climate, growth direction
   and a seeded tie breaker. Allocate the full programme before filtering by stage
   and density. This keeps survivors fixed between stages of the same layout.
   Stage 1 supplies port access, the civic core and power. Stages 2–4 admit
   neighbourhoods, work sites and infill. Stages are snapshots, not elapsed years.
   The protected port and existing public amenities stay available in early previews.
5. The version 1 damage record still addresses the same properties. A change to
   the meaning of a key requires an explicit migration. Never reuse those keys for
   new properties. The complete intact plan is the basis for service and power
   calculations. Renderer detail and temporary inspection visibility are independent.
6. `earthworks.ts` compiles the chosen roads, ramps, lots and portal abutments
   into 96 m cells. Resolve local cuts and fills over the original terrain and taper
   the shoulders. Project pads blend into the detailed works. Weighted
   overlaps and a clearance ceiling keep soil out of low streets. On pier
   alignments the soil contribution fades between 12 and 24 m of exposure.
   Outside these cells and retained water the original height is
   returned directly. Use `terrainHeight`, `waterLevel` and `surfaceHeight` for physics.
   Keep the natural query independent of generated works to avoid recursive generation.
7. `citySupports.ts` owns the mechanical slab depths, shaft locations and road
   bearings used by `cityConstruction.ts`, the survey and `urbanFlight.ts`. Check
   both ends, centreline and edges of a raised deck before assigning flight collision.
   The exposure check samples at most 3 m apart with a 7 m threshold, in addition
   to all shaft-bearing spans and elevated bridge centres. Keep Kit 18 panels and
   Kit 19 drains batched. The walking patch resolves graded support relative to
   the previous contact and includes local shaft obstacles. A saved walking height
   disambiguates overlapping floors. Validate support and ship ownership on return.
8. The orbital proxy uses real road, lot, water and surviving roof outlines.
   Retain projected-size switching and 16 detailed blocks at most. Keep scenery
   out of occupied cells. The worker, authority and inspection code must receive
   the same serialized survey and seeds. Surface revision 12 invalidates old
   terrain and map products. Preserve historical latitude, longitude and seed.
   A saved berth must regain its lease and uses the new rotating port transform.
   Revalidate saved walking support and field landings against current ground. Use the existing resource owners on exit.

## How to read the measurements

The survey square is centred on the anchor, with side length 2.7 times the navigation
radius. It includes a margin around the city. The city footprint uses a separate
768 × 768 plan raster. One cell contributes once, in descending priority of building,
street, retained water, planting, remaining public or foundation paving. The denominator
is the union of those uses. A bridge owns its deck area. The surrounding ocean and
empty cells do not dilute the shares. Vegetation represents mapped gardens and avenue
crowns, not a census of native plant cover. Plazas and paving include uncovered slabs.

A 129 × 129 grid measures the change in ground elevation. Samples on the perimeter
have half weight per boundary axis. Changes over 10 cm count towards cut or fill,
in projected m² and approximate m³. Preserved land is the proportion of originally
dry ground whose elevation changes by at most 10 cm. It can include terrain under
a bridge. The margin increases that proportion, so compare the inner navigation
radius too. Narrow kerbs, individual piles and vertical retaining faces cannot be
resolved by this grid. Use the actual support plan and direct ground queries for them.

| City          | Survey side | Graded before → now | Preserved dry ground | Preserved inside radius | Highest road grade | Flight boxes |
| ------------- | ----------: | ------------------: | -------------------: | ----------------------: | -----------------: | -----------: |
| Port Helios   |     6,480 m |     4.34 → 3.81 km² |                90.9% |                   79.2% |             10.66% |          512 |
| Pelagos Haven |     3,375 m |     2.08 → 2.50 km² |                77.1% |                   57.4% |             11.62% |          304 |
| Rime Survey   |     3,379 m |     2.22 → 1.45 km² |                87.3% |                   71.2% |             11.67% |          216 |

## Choosing an elevation

Open **Elevation & profiles** to see rejected candidates and the selected datum.
The alternatives include the original height, the local median and offsets, and
low coastal options at Haven. Reject inadequate glide clearance, flood or thaw
margin, excessive peak depth and an excessive drop to the ocean. Rank survivors
by average cut and fill depth, wet excavation, spoil imbalance, peak depth,
access and outlet cost. Population and civilization scale construction capacity.
These weights describe relative priorities. They do not predict prices or rock
strength. The candidate screen gives equal weight to each sampled land project.
Use the separate ground integration above to compare final volumes.

To extend a site, define a bounded work with a purpose, stage, footprint and
shoulder in `planElevation`. Coordinate it with `earthworks.ts` and the local
growth reservation. Increase the footprint only for an intentional district
project. For a channel also define its banks, bed and liquid surface in
`urbanWater.ts`. Check the full approaches after grading. A failed candidate
set requires a revised plan. Never apply the offset twice or shift pad spacing.

A city datum and each pad centre are radial heights above body radius. A profile
uses tangent-plane Y instead. Read the axes separately for each 201-point
section. Inspect both port axes, the street with the most exposed midpoint and
Haven’s outlet. Structural supports use the common support plan. The lines show
analytical ground and liquid at the selected samples. Narrow gaps can fall
between samples.

| Site   | Datum before → now (m) | Pad centres (m) | Cut before → now (million m³) | Fill before → now (million m³) | Highest road midpoint before → now (m) |
| ------ | ---------------------: | --------------: | ----------------------------: | -----------------------------: | -------------------------------------: |
| Helios |           403.69 → 435 |   449.33–449.35 |                 60.67 → 10.78 |                    1.34 → 9.70 |                            4.92 → 1.54 |
| Haven  |           440.46 → 302 |          311.72 |                  0.14 → 85.84 |                  106.01 → 0.09 |                           72.18 → 1.30 |
| Rime   |         1,099.13 → 682 |          691.84 |                   2.03 → 0.57 |                  450.47 → 2.74 |                         472.04 → 28.52 |

- **Helios** raises the terminal toward the hillside. At the foundation centre
  the cut drops from 35.12 to 3.82 m. The marina stays a retained basin. The
  separate elevated Skyrail is excluded from the road measurements.
- **Haven** trades an 81.05 m fill at the port centre for a 57.41 m cutting.
  This is a major excavation at the fixed location. The plane starts 2 m above
  Pelagos sea level (300 m). Planetary curvature adds 1.72 m at the pads and
  the decks add 8 m. The ferry water is 1 m below the city plane at the quay.
  The eastern approach grades down to open water. A 1,420 m transect along the
  centre and 15 m to either side measured at least 3.00 m depth every metre.
  This is a prescribed water surface with no current or tidal simulation. The
  scheduled ferry runs its existing route. Separate civic canals remain retained.
- **Rime** places the heated shelf 4 m above the surveyed median. Centre fill
  falls from 422.28 to 5.16 m. Lower streets follow the resurveyed valley. The
  western crossing keeps two shafts, at most 28.43 m including the footing.
  The previous maximum was 471.81 m.

### Haven shoreline revision

Keeping the same latitude, longitude and deck heights requires a larger
excavation to give the port a view out to sea. The first low harbour used
about 58.14 million m³ of cut. Revision 10 used about 92.03 million m³.
The wider eastern reach spans 366–521 m at the measured cross-sections
between X 410 and 1,021 m. The outer water mesh follows planetary curvature
across the width of the inlet and gives way to the ocean at X 1,188 m.

Use `havenGrade` to fit street elevations and shape the land between them.
It caps the original field with slopes rising inland from the banks, quay
and approaches. The dry terraces support planting. Local works still set
the exact surface under doors and streets, with verge widths based on the
remaining height difference. Test the land between foundations too. At 4 m
spacing in the arrivals district (X −260 to 240, Z 420 to 810), the highest
sample fell from 55.23 to 10.98 m above the city plane. No sample remains
above 20 m. The inland neighbourhoods still climb onto high ground.

### Haven inland routes in revision 11

The canal towpaths meet at each end of the water. Four shared climbs run
along the slopes from the inner crossings to the upper streets. Keep the
regional entrances at surveyed height with level east and west approaches.
The northern road joins the upland civic street. The western loop stays
above the lagoon. The ferry route, landing pads and canal crossings keep
their existing positions.

Use the same backshore profile in the street solver and when assessing plots.
Allow at most 6 m of remaining cut or fill at a candidate lot centre. Reserve
extra setback above lower streets for a planted slope. In the terrain query,
each street limits nearby bank height over a rounded footprint. The slope
eases back to native ground within 40–136 m depending on surveyed relief.
The local street and foundation cores still set final heights. Keep the
terrain query independent of the renderer and bump the surface revision
when changing this profile.

In **Asset Library → Architecture** select **Cities → Pelagos Haven → Entire City**.
Compare **Canal ascent**, **Western hills**, **Northern approach**,
**Research terraces** and **Civic slope** in Noclip. Check both the upper
street and the lower towpath. Longitudinal grade alone misses deep cuttings.

The regression in `tests/elevationPlan.test.ts` samples both kerbs every
4 m or less along each street. At each point it measures ground rise above
the road formation every 2 m out to 34 m beyond each kerb. The smaller of
the two bank maxima measures enclosure at that point. Across the whole
network the worst paired rise fell from 39.25 to 6.12 m. Sections exceeding
15 m on both sides fell from 45 of 284 to 0 of 298. The highest single bank
fell from 42.50 to 12.75 m. These are sampled values. The maximum longitudinal
grade stayed at 11.62%. Estimated excavation fell from 92.03 to 85.84 million
m³ while estimated fill rose from 0.05 to 0.09 million m³.

### Helios and Rime inland routes in revision 12

Keep fixed heights local to the landing sites, public decks and approach
streets. At Helios the previous constraint on every point of the eastern
axis put the avenue 41 m below the ridge. Only the outer stretch from
X 1,460 m to the east gate needs to stay level for the return to the ship.
The avenue now passes through a surveyed crest at X 560 m, Y 40 m. The
southern boulevard climbs independently, and the other regional entrances
meet the surveyed ground. The observatory plaza remains at its original
level.

Rime has a gentler cross slope on the ice. Fit the short eastern entrance
to the middle of its 104 m landing. On the research descent, add length
by turning across the contours. Use shared alignment nodes at each of the
six junctions with the heat main so that the road solver fits a single
level for every approach. Preserve the two supports under the high lookout.

Use the same rounded catch slopes as Haven, with a shallower slope on the
glacier. Road cuts and fills still own the carriageway and the central pad
grades remain fixed. Reduce shoulder width on near-level ground and reserve
a setback for an uphill plot above a lower road. Limit the centre height
difference for generated plots to 13 m at Helios and 8 m on Rime. The
frontage search can move generated buildings. Their original identities,
uses and damage keys stay in the ledger.

Use the cross-section method above for all three sites. The figures below
compare revisions 11 and 12. Excavation is an estimate on the survey grid.

| Site   |  Sections | Highest single bank | Worst paired rise | Estimated cut (million m³) |
| ------ | --------: | ------------------: | ----------------: | -------------------------: |
| Helios | 254 → 256 |      41.31 → 6.65 m |    40.55 → 6.63 m |              14.60 → 10.78 |
| Rime   | 228 → 237 |       8.58 → 6.34 m |     6.14 → 2.86 m |                0.67 → 0.57 |

When verifying a slope, pass the original height at that exact terrain
sample to `gradeAt`. Interpolation on the coarser planning grid can put
the sample on the other side of a cut boundary. Check the resulting height
against `terrainHeight` in the same tangent frame.

In **Cities → Entire City**, use **Eastern avenue**, **Civic ridge**,
**Southern boulevard** and **Northern hills** at Helios. At Rime use
**Eastern pass**, **Research descent**, **Western switchback** and
**Ice shelf**. Each view is a Noclip bookmark.

## Verification

Run the following checks from the repository root with the desktop development
server running and the browser paths configured as in [Playtesting](playtesting/README.md).

```sh
npm run lint
npm test -- --testTimeout=25000 --maxWorkers=6
npm run build
node scripts/playTerrainInspection.mjs "$url" test-results/terrain
node scripts/playStructureSites.mjs "$url" test-results/terrain-context cities
node scripts/playStructureSites.mjs "$url" test-results/terrain-rides rides
node scripts/playStructureSites.mjs "$url" test-results/terrain-architecture architecture
npm run verify:realms -- "$url" lighting test-results/terrain-lighting
for site in helios haven rime
do
  MAIN_SITE="$site" STREET_WALK=1 npm run verify:realms -- "$url" solo-walk "test-results/terrain-$site"
done
```

`terrainGrowth.test.ts` checks serialized rebuilds, untouched ground, all stage graphs,
flight envelope pitch and 5 m radius sweeps above and below exposed street sections
and across pier shafts. `cityGrowthContinuity.test.ts` exercises damage keys, staged
placement and rotated footprints. See `cityTransitSave.test.ts` and `urbanWalk.test.ts`
for berth recovery, foot support, residents and return. Check intact and damaged
Cities & Weather starts, live leases and reconnect before shipping a plan revision.

`elevationPlan.test.ts` checks the three selected levels, production approaches,
road and plot clearance, ocean connection and frame stability. The road probe
samples the centre and both kerbs every metre. Peak heights over the higher of
water or soil were 5.09, 6.78 and 30.98 m respectively. The previous probe
found abrupt changes over 3 m under 3, 17 and 6 roads. The new probe found
none in the sampled sections. The two remaining generated shafts passed lateral
collision sweeps. These checks cannot guarantee every off-axis ship contact.

### Local verification of the elevation revision

These measurements predate the wider Haven inlet. The paired Chrome runs used Metal on an Apple M2 Pro at 1600 × 900, DPR 1.
After 2.6 s settling, each view recorded 3 s of animation frame intervals with
the same time of day and bookmarks. Both builds included planetary terrain.
The six new views were display limited at 59.34–59.67 fps with a 16.8 ms
maximum p95 interval. The wider whole-city overview was adjusted separately.

| View                  | Previous fps | Rebuilt fps | Draws before → after | Triangles before → after |
| --------------------- | -----------: | ----------: | -------------------: | -----------------------: |
| Helios approach       |        59.67 |       59.67 |            191 → 189 |        595,584 → 596,816 |
| Helios Central        |        59.01 |       59.67 |            187 → 187 |        627,408 → 661,434 |
| Haven approach        |        60.00 |       59.34 |            177 → 183 |        689,435 → 748,887 |
| Haven Quay            |        59.34 |       59.67 |            183 → 172 |        615,101 → 604,563 |
| Rime approach         |        59.67 |       59.67 |            162 → 168 |        575,157 → 575,371 |
| Sheltered high street |        59.34 |       59.67 |            192 → 182 |        592,563 → 589,181 |

The overview, approach and street checks reached 16 detailed blocks, 242
cached patches and 31.87 MiB of tracked planetary resources. They recorded
zero missing tiles or worker failures. The 32 MiB target covers only the
tracked resources. On repeat with wider overviews, the six approach and street
views reached 59.01–59.67 fps. The peak patch count rose to 250, with 31.46 MiB
tracked and zero missing tiles or worker failures across nine views. These
short visits cannot establish long-term memory use.

Use `LOAD_SECONDS=6 LOAD_SCENARIO=walking npm run test:load -- 2 8 16` to
repeat the local walking load. At 2, 8 and 16 clients, mean authority tick
times went from 2.58, 4.03 and 7.13 ms to 3.31, 5.48 and 5.93 ms. The
16-client result was 29.82 Hz, 44 ms p95 acknowledgement and no overruns.
The server and bots share a process. Variance across these short samples
precludes a capacity estimate. The separate two-client reconnect tests
use server-side fixtures to begin in moving vehicles.

Main keyboard replays used Helios 03, Haven 01 and Rime 02. They include
a street reload, a second reload near services, reboarding and takeoff.
`stations.test.ts` flies the catalogue corridors in authority simulation.
`urbanWalk.test.ts` runs the separate walking checks for all seven berths.
