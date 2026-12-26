# Planetary environment streaming

## What caused the missing scenery

The previous implementation correctly used seeded cube-face cells independent of the terrain
quadtree. Its 250 ms streaming update selected a single set of 32 cells, immediately cancelled
and evicted cells outside that selection, and rebuilt every scenery batch from whatever jobs had
finished. Above a preset-dependent altitude, it emptied the whole active set. The High preset
produced **zero scenery instances** at the 1.2 km Forest Lowlands fixture. Underlying terrain and
orbital shading retained some regional color.

Inside the old range, trees switched meshes at one distance or when the detailed batch filled.
Whole objects shrank in the shader near their range limits. Other geology and plants only had
local meshes. Changing quality recreated the meshes and restarted the stream. City buildings
also changed membership at 16 km and 80 km, and both building sets faded out at the local cutoff.
Scenery already refreshed Three.js bounding spheres after writes. The observed empty high-altitude
view follows the streaming cutoff, even with correct instance bounds.

## Placement and ownership

[sceneryCells.ts](../src/engine/planetary/sceneryCells.ts) lays out six cube-sphere faces with
whole-cell edges. A local cell is approximately 256 m in the cube projection, and a regional tile
owns a 4 × 4 grid of local cells. Face, cell and jittered slot give each object one owner. The
ID uses body, face, cell and slot. The terrain seed and slot drive an independent random stream for
coordinates, family, size, rotation, tint and detail rank. Regional generation uses the same placement rules.
Meadows and orchards pack the complete tree population for relightable cards. Only a sparse
subset of other regional objects enters the mesh queue. The original eight-cell block splits
into four worker jobs while preserving its local grid.

[scenery.ts](../src/engine/planetary/scenery.ts) uses the shared terrain height and normal,
continuous forest and meadow fields, climate, exposed stone and slope. The wet margin, engineered
foundations, pad corridors and transport routes exclude placements. With the same seed, position
and identity survive preset changes, scene unloads and terrain refinement. Local tree axes use
planetary up. Rocks, deadwood and crystals lean toward the sampled normal, and rocks and debris
sink by a bounded amount at contact. Terrain height and station collision geometry remain in
their existing authority modules.

The domain-warped grove field is shared by placement, orbital baking and terrain shading. Close
vegetation renders curved trunks, branch forks, offset broadleaf crowns and lobed conifer whorls.
Serein uses the bloomcap shape. Succulents, layered rocks, ice and ember crystals, fallen wood, fungi,
flower clusters and tufts reuse the same material and instancing path. The foliage, geometry,
materials and masks are original procedural assets. The art brief informed the overall proportions,
palette and distribution.
[Astroneer](https://astroneer.space/), [Outer Wilds](https://www.mobiusdigitalgames.com/outer-wilds.html),
[No Man’s Sky Worlds Part II](https://www.nomanssky.com/worlds-part-ii-update/),
[Tiny Glade](https://store.steampowered.com/app/2198150/Tiny_Glade/) and
[The Legend of Zelda: Breath of the Wild](https://zelda.nintendo.com/features/).

```mermaid
flowchart LR
  A[Body seed and catalogue] --> B[Shared surface height and cover]
  B --> C[Orbital atlas and terrain shading]
  B --> D[Local slots and regional samples]
  E[Ship motion and camera] --> F[Bounded scenery queue]
  D --> F
  F --> G[Projected size and dither]
  G --> H[Body-local instance batches]
```

## Representations and streaming

| View                 | Representation                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------- |
| Orbit                | Baked biome and canopy coloration, terrain landforms, settlement footprints and lights      |
| Atmospheric approach | Filtered canopy relief, regional crowns and stable rock and crystal silhouettes             |
| Medium distance      | Full local placement set, with simplified silhouettes on large families where appropriate   |
| Near and surface     | Curved and layered meshes, understory, small ground objects, bounded contact shade and wind |

The nearest solid body's active scenery target holds up to 18 regional tiles and 14 local tiles.
The current ground neighborhood is seeded first. Regional tiles lead motion by 1.1 seconds and
local cells by 0.76 seconds, plus up to 0.55 seconds of recent worker latency. The look
direction and altitude bias the remaining requests. Terrain collision uses the shared
analytical height immediately, while terrain root/refinement gets priority in the existing
two-worker queue. Scenery caps outstanding jobs at seven and admits up to four ready packets
per 100 ms update. Tile identity and request ID guard against obsolete responses.

Completed outgoing tiles stay available for 850 ms, then dither out over about 460 ms.
Re-entering the tile during retention reuses its data. Each tier retains up to 32 packets.
Per-instance rank and interleaved tiles spread any family-cap reductions through the coverage area.
The current regional proxy and the local mesh share a complementary screen-space dither interval
where they overlap. A tree shader uses the live chase eye to fade foliage intersecting the camera.
When a local packet is missing, regional shapes and terrain coloration
provide coverage. When the simplified local representation and a regional copy coexist, the
stream submits the same object once at that mesh detail. Small flowers lose visibility at a
larger projected size than tall trees and rocks. Low and High keep the same regional selection
and placement. They adjust the local range and the stable subset of small ground detail.

A meadow or orchard stand shares a compressed atlas across at most 1,936 packed records in
a regional tile. Each record links to the same local tree by a one-based slot index. A
missing atlas or a refused allocation leaves the sparse representation available. Packed
crowns have their own bounded buffer in addition to the 4,096 full mesh instances. The
`crowns` diagnostic counts resident records, including culled stands. See the
[revision 7 flight record](milestones/milestone-9.5.md#revision-7-flight-record) for measurements.
Local riverbank plants use an independent seed stream with at most 80 additional candidates
admitted per local cell, drawing from the same existing grass, flower and shrub capacities.

Instance meshes are grouped by family and split into two tangent sectors for simplified silhouettes.
Each changed batch uploads its populated instance ranges and rebuilds its Three.js sphere using the
transforms and a wind margin. Three tests that sphere against the live camera. The depth buffer
accounts for actual celestial and terrain occlusion, including ridges the eye cannot see through.
Rendering resolves body rotation and the floating origin at the group. No origin shift rewrites a
placement. The scenery owner disposes the meshes, materials, buffers and outstanding requests on
system exit.

City projections retain all applicable proxy buildings until their projected size fades. An
overlapping dither window reveals matched detailed buildings under the same ID. The closest
city still owns at most sixteen full-detail blocks. The footprint stays available at orbital
distances. The survey pad now submits a combined deck and a separate lamp batch, with opacity
determined by projected size. Pad geometry, approach clearance and leases use their existing
coordinates.

## Debugging

Use these query parameters on the Vite development server. Status and counts are available in the
planetary diagnostics HUD and render-stats store.

| Parameter                    | Display                                                                                                           |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `?environmentDebug=coverage` | Gold local and green regional outlines, pink pending/missing tiles, purple retained tiles and a white travel lead |
| `?environmentDebug=bounds`   | Gold local and green simplified batch spheres. Purple spheres are outside the current frustum                     |
| `?environmentDebug=species`  | Body-local placement marks for broadleaf, conifers, geology and understory                                        |
| `?environmentDebug=density`  | The shared forest density field                                                                                   |
| `?environmentDebug=biome`    | Ground cover weights for vegetation, stone, sediment and frozen cover                                             |
| `?environmentDebug=terrain`  | Active terrain mesh wireframe                                                                                     |

The HUD reports ready and missing packets, pending jobs, cache occupancy, submitted instances
by tier, visible batch count, capped writes, last worker duration, job latency and main-thread
batch preparation time. The 60-second capture reports frame intervals, draw calls, triangles
and allocation estimates. The browser benchmark also records renderer main-thread task time and
samples GPU draw-command duration when the WebGL timer is available. GPU upload time and driver
allocation are separate from main-thread batch preparation.

## Adding an environmental family

1. Decide whether the object is decorative or participates in gameplay. Use shared terrain or
   station/building authority for physical features. Keep decorative placement out of snapshots.
2. Add a `SceneryKind` and place it in `buildSceneryCell` according to climate, geology, slope and
   clearance. Use the slot stream for individual variation. Set its physical size and decide if
   it merits inclusion in the regional subset. Existing anchor IDs remain reproducible while
   their seed, ownership grid and placement rules match.
3. Build a normalized near model in [sceneryGeometry.ts](../src/features/planets/rendering/sceneryGeometry.ts).
   Soil contact uses local Y = 0. Add a simplified variant for medium and regional rendering when
   its projected silhouette matters. Reuse shared palettes and include any new asset license.
4. Configure capacity, projected visibility, wind and grounding in
   [sceneryLod.ts](../src/features/planets/rendering/sceneryLod.ts), then add the family to the
   applicable palettes in [sceneryBatches.ts](../src/features/planets/rendering/sceneryBatches.ts).
   Keep each palette within the existing GPU and instance budgets.
5. Check full-size and distant silhouettes, ground contact, clearance and losses under streaming.
   Use [the combined capture script](../scripts/capturePlanetaryViews.mjs) and compare equivalent
   camera paths on the same machine and graphics preset.

## Reproduction

Start Vite with `VITE_MULTIPLAYER_URL=ws://127.0.0.1:43374` and serve it on port 43375.
The capture script starts and terminates the dedicated fixture authority. For example:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
CHROME_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
node scripts/capturePlanetaryViews.mjs http://127.0.0.1:43375 43374 /tmp/environment after environment-views
```

`environment-views` records equivalent forest, ridge, city and pad viewpoints. `environment-flight`
uses ordinary flight keys after fixture placement and captures a timed frame sequence with telemetry.
`benchmark-forest` and `benchmark-motion` run 60-second measurements. `environment-debug` captures the
chosen developer view. `environment-archetypes`,
`environment-boundary` and `descent` cover additional planets and controls.
The fixtures live in the QA authority and use the standard browser client and renderer.

## Measured results

The before and after runs used headless Chrome with the Metal renderer on an Apple M2 Pro.
Both used a visible document, 1920 × 1080 CSS and internal resolution, High graphics, a reduced-motion
preference and the same local QA authority fixtures. The 60-second motion test includes a sustained
sublight traverse and subsequent braking, with measured peaks of 1,843 m/s before and 1,867 m/s after.
The static forest run starts after camera placement and a 4.2-second settling period. See the [raw measurements](benchmarks/environment-streaming-2026-12-25.json).

| Scenario         | Average FPS before → after | 1% low FPS before → after | P95 / P99 after | Peak draws before → after | Peak triangles before → after |
| ---------------- | -------------------------: | ------------------------: | --------------: | ------------------------: | ----------------------------: |
| Forest at rest   |              60.00 → 60.00 |             59.52 → 59.52 |  16.7 / 16.8 ms |                   89 → 90 |             292,119 → 337,883 |
| Streaming flight |              59.97 → 59.69 |             56.44 → 39.16 |  16.8 / 16.8 ms |                   87 → 89 |             286,491 → 333,021 |

Median frame interval was 16.7 ms in all four captures. At the 1.2 km Forest Lowlands view,
submitted scenery increased from 0 to 1,390 instances. The matched ground-level view reached
2,476 instances, 108 draw calls and 341,701 triangles. Survey pad approach draws fell from
72 to 46. Streaming peaked at seven scenery jobs, 61 cached packets and 28 outstanding tile
representations. Sampled peaks were 10.6 ms worker generation, 109.9 ms including queue latency and
3.1 ms main-thread batch preparation. Incremental tracked planetary allocation peaked at 11.28 MiB
during flight, compared with 11.45 MiB before the changes.

Renderer main-thread time per frame went from 3.88 to 3.95 ms at rest and 4.26 to
4.46 ms in motion. GPU draw queries sampled 120 frames in each run. Static GPU median/P95 moved
from 14.49/24.96 to 12.84/25.30 ms. Moving GPU median/P95 moved from 12.95/25.65 to 18.48/34.49 ms.
Those timings cover draw commands within the sampled renderer callback. The longest presented
interval in the final motion capture was 83.4 ms, up from 33.4 ms in the instrumented baseline.
The first baseline capture, retained in the raw data, had 39.16 FPS 1% lows and a longest interval
of 50.1 ms in the same route. Frame-time tails varied between runs.

## Flight verification

A 12-frame sequence at Forest Edge recorded normal sublight acceleration and braking,
including low flight through woodland and into open terrain. The final sequence reached
1,353 m/s. A separate motion benchmark reached 1,867 m/s. The chase camera fades nearby canopy
against the live view position so it can recover within a frame as the ship passes a tree.

The pilot flew and turned at Lyra, Cairn, Rime, Pyra, Serein and Pelagos. The same browser session
traveled Solara → Vesper → Aether → Solara, and used the normal jump UI and game controls.
The browser reports for these flybys, the timed Forest Edge sequence and the coverage diagnostic
contained no console errors. The 1024 × 768 desktop check exercised quality and scanline controls
and planetary map keyboard focus. A stationary turn and reverse turn held the same location.
Two climb and descent pairs exercised the transition between local detail and regional coverage
using the lift controls. Continuous descents from 22 km and 6 km fixture altitudes used the
ordinary vertical control.
Each pilot landed, switched to cockpit view and took off. The fixture set the initial altitude.
The standard flight authority simulated descent, contact and takeoff. The isolated 22 km retry
completed after a live-development run timed out during approach.

The final `npm run check` passed lint, 790 tests, strict type checking and the production build.
The scenery tests cover slot ownership at cube seams, matching regional and local transforms,
grounding, projected fade, stable thinning under caps, frustum bounds across rebases, pending
replacement coverage, stale replies and cache and queue limits.

### Limits and next optimizations

Dense Pelagos views still hit per-family caps. The moving run recorded up to 1,516 capped
submission attempts at a sampled update. Interleaving spreads that pressure across packets, and
terrain canopy shading stays available throughout. The data support continuity in the captured
traverses. They leave visual transitions on untested routes, extended-session driver allocation,
individual GPU uploads and other hardware unmeasured.

Sector-local candidate prioritization and dedicated aggregated canopy proxy meshes could distribute
the remaining tropical budget more efficiently. Settlement proxy envelopes and a separate profiler
for allocation and upload cost would make distant city handovers easier to characterize.
