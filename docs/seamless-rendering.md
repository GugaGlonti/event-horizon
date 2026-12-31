# Seamless world rendering

Event Horizon renders lower-cost and detailed representations of the same logical world. Terrain
heights, ocean levels, settlement and station collision, ship state, and ring bounds still come
from the shared catalogue and authority. The client can select a graphics tier independently.

## What caused visible transitions

- The globe disappeared at terrain readiness. A child patch morphed on refinement, while a merge
  replaced it in one frame. Missing siblings and changes in adjacent refinement exposed edge gaps.
- Atlas resolution changed in one commit. Cloud cost changes selected different shader variants.
  Weather kind, approach dust, and parts of terrain lighting used cutoffs.
- The nearest city rebuilt its set of detailed blocks at once. Large station details and remote ship
  meshes had limited apparent-size handling. The ring particle shader failed when it first drew.
- The destination could release the hyperspace cover as soon as the terrain callback fired. A
  mounted resource could still await its first real render, including its initial shader work.
- Surface work competed at the point of use. Arriving patches could all publish together, and
  repeated requests could queue identical worker jobs. A chase camera snapped back after clearance.

## Selection and transitions

| Visual                             | Policy                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Far globe and terrain              | One solid world owns local terrain. Distance hysteresis retains its owner to 2.68 radii. Once roots cover the globe, both use complementary depth-writing dither over the 2.23–2.53 radius overlap and a 600 ms blend.                                                                                                          |
| Terrain patches                    | Projected triangle error uses drawing-buffer height, FOV, and the nearest patch footprint. Horizon and view tests guide subdivision, and velocity lead ranks requests. Split/merge hysteresis and a 320 ms interior morph work in both directions.                                                                              |
| Atlas, surface materials and water | The atlas blends color and height together. The same decoded height informs orbital normals and water shading. Both maps use mip filtering. Biomes blend on the shared field, and micro detail and terrain shadow taps ease with distance and quality. The analytical ocean level is shared.                                    |
| Scenery                            | Fixed cube-sphere cells and stable placement keys share the existing canopy, regional, and local representations. FOV and projected size guide the handoff. Velocity and view direction guide lookahead.                                                                                                                        |
| Atmosphere, clouds and weather     | Radial optical depth spans orbital limb and in-atmosphere sky. The cloud shader integrates ray segments in depth order using the same two seeded altitude fields. Sample spacing and fine density detail refine gradually. Weather type, strength, approach dust and local velocity phase blend.                                |
| Cities and roads                   | Orbital day/night footprints fade through the skyline and building proxies into detailed blocks. A worker prepares the nearest layout ahead of approach. Detailed blocks use a per-building blend table and the same depth-writing mask as their proxies. Road ribbons follow the terrain and their authored corridor.          |
| Stations and ports                 | The shared collision-box silhouette and berth frames anchor every tier. Projected detail size, hysteresis, and residency control lights, signs and approach markings. Batched markings and a stable light count limit switches during approach.                                                                                 |
| Spacecraft                         | Player hulls keep their full meshes. Observed hulls share full and two reduced meshes built from the same GLB, preserving material group, normal and UV boundaries. Projected size produces complementary transition bands and attenuates nearby engine detail. The network interpolation path continues to supply their poses. |
| Asteroids                          | Two instanced geometries dither over projected size. An ID-derived orientation stays stable across pool changes. The authority continues to own obstacle radius and position.                                                                                                                                                   |
| Rings and particles                | A fixed ring silhouette and continuous density bands share the planet shadow model. Nearby seeded particles fade at the ring boundary and on graphics changes. Approach dust and weather particles retain bounded pools.                                                                                                        |

Terrain computes its desired quadtree separately from drawable coverage. A parent can hand off only
when all four children are resident. The children begin on the parent triangles and retain its shape
on a merge. Edges shared with active coarser leaves are stitched to those triangles in CPU doubles,
including at cube-face boundaries. Sibling interiors morph independently of those constrained outer
edges. Short skirts cover transition corners. Coverage pins visible geometry and active parents,
including the interval before React commits the replacement. Collision always uses the shared height
query directly.

Terrain patches, weather and city geometry use body-local inputs. Each frame composes the logical
body anchor with the floating origin before sending small transforms to the renderer. Camera rebases
apply before follow damping. The 1024 m grid, existing logarithmic depth, and projected-depth shadow
materials remain shared. The chase camera retracts when obstructed and eases back when the path clears.

## Scheduling and arrival

SystemScene owns two workers. Terrain roots have priority over local refinement, scenery and district
work. Short atlas strips can yield between requests. A pending job key coalesces subscribers, with
separate cancellation for each subscriber and revision checks at publication. The terrain uploader
limits how many worker results it adopts per frame and stops after approximately 1.1 ms of CPU work
once at least one result publishes. It can postpone optional refinement under pressure while visible
coverage remains pinned. City prefetch begins within 170 km. The resident set admits up to three
blocks per 125 ms and retains outgoing blocks through their fade, with a sixteen-block ceiling.

The detailed ocean first tests its analytical logarithmic depth against the opaque
foreground. With stencil available, surviving samples set the planet bit and a second
water bit. Only those samples need wave shading and reflections. Keep both meshes
on the same sphere and horizon test. Without stencil or outside the detailed body,
use the original single pass. Both passes use a 24 × 16 enclosing sphere.
The detailed atmosphere uses a third stencil bit to mark where its back
faces pass the logarithmic depth test before shading the sky. Use the same
vertices for both passes and retain the other stencil bits. The direct path
still writes logarithmic depth when stencil coverage is unavailable. Count
all submissions in the frame totals.

A destination first satisfies gameplay preparation and the existing minimum terrain criteria. The
presentation gate then records the main camera's submission count. The first draw behind the
opaque tunnel uses the destination's visible materials with the actual light state. During travel a spare frame can prepare a representative
planet shader, including lake and river surfaces. This never satisfies the arrival gate. A later update releases the mask only after a new main
draw in the matching scene. Offscreen passes cannot advance this counter. Reset, cancellation
and a change to the required terrain invalidate the observation. The journey clock retains
its arrival timeout, safe spawn and multiplayer permit checks.

System teardown cancels workers and atlas jobs. Published atlases remain resident through the fade
and React replacement. Terrain and district residency track their own usages. The shared spacecraft
lease disposes generated hull variants with its GLB resources at final flight teardown. One station
light budget and one ring point batch per ringed body keep their resource costs predictable.

## Quality and budgets

| Setting | Render ratio | Target terrain leaves | Subdivision limit | Sky steps | Terrain publications per frame |
| ------- | -----------: | --------------------: | ----------------: | --------: | -----------------------------: |
| Low     |         0.72 |                    90 |                10 |         4 |                              1 |
| Medium  |         0.87 |                   114 |                11 |         5 |                              2 |
| High    |         1.00 |                   135 |                12 |         6 |                              3 |
| Ultra   |         1.50 |                   150 |                14 |         8 |                              3 |

Custom exposes these settings and controls for materials, vegetation, distance, objects, clouds,
water, shadows, effects, cities, spacecraft, stations and terrain uploading. Geometry and depth
also respect the body's catalogue limits. Adaptive uses sustained frame intervals and recovers
more slowly than it lowers quality. Its current ceiling is High. A resolution adjustment changes
the drawing buffer immediately. Object coverage transitions observe the normal handoff rules.

Terrain targets 256 resident patches and has a hard ceiling of 384. The incremental planetary
allocation budget is 32 MiB. The tracker includes mipmaps and estimated graphics buffers. Browser
geometry and texture counts add context. Neither exposes driver-resident VRAM. The reference scene
budgets are 180 draws and 350,000 triangles, and the frame-rate target is approximately 60 FPS.

## Diagnostics and extension

Add `?renderDebug` to a development URL for the active tier, frame interval, draws, triangles,
geometry and texture counts, terrain depth and morphs, resident city and station detail, worker jobs,
scenery coverage, tracked allocations, origin and latest rendering events. The last 96 events are
available from `renderDiagnostics.events` in the development module. Use
`?environmentDebug=terrain-lod` for patch colors or `?environmentDebug=city-lod` for city tier colors.
The existing `coverage`, `bounds`, `species`, `density` and `biome` views inspect surface generation. Query
parameters can be combined.

For a new visual, give each representation the same logical anchor and silhouette. Start with
`focalPixels` and `projectedRadius`, and choose hysteresis or an overlap according to whether the
higher tier needs asynchronous preparation. Keep the low tier until the replacement is visible,
make both directions use the same fade, and test with camera zoom, a small viewport, reversals, a
preset change, and a pending worker. Share stable material color and depth convention. Keep visual
selection out of network and simulation state. Assign a resource owner and check the teardown with
repeated system visits. Use the existing QA fixtures for reproducible positions and controls for
measuring transitions in motion.

## Verification scope

`scripts/capturePlanetaryViews.mjs` starts a loopback-only QA authority and uses ordinary desktop
flight controls after each scene setup. Its JSON preserves rendering counters, console errors and
scenario assertions. The station, boundary, city and multiplayer suites exercise distinct workflows.
The atmospheric suite captures the cloud stack from above, inside and below, the Pelagos weather
fixture, and city lighting at day, dusk, night and dawn in Aether. The moving benchmark times a
60-second foreground interval after the deep-to-forest fixture
relocation, including local generation, acceleration, cruising, braking and settling. The steady view
comparisons use matching catalogue seeds and fixture locations.

Run the client against the loopback QA authority and capture one suite at a time for comparable
performance intervals. `CAPTURE_QUALITY=high` and `CAPTURE_QUALITY=ultra` select the profiled presets.

```sh
VITE_MULTIPLAYER_URL=ws://127.0.0.1:43472 npm run dev -- --host 127.0.0.1 --port 43470
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs CAPTURE_QUALITY=ultra \
  node scripts/capturePlanetaryViews.mjs http://127.0.0.1:43470/ 43472 /tmp/world-profile ultra benchmark-motion
```

| Scenario                    | Coverage and limits                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A · Planetary descent       | Continuous 22 km Pelagos descent, cockpit touchdown, takeoff and return to 21.06 km AGL from the orbit fixture. Separate visual captures cover forests, ridges and clouds.                                                                                                                                                                                                   |
| B · Capital city            | A controlled descent toward the capital and a separately staged approach to its spaceport. The orbit-to-district-to-dock sequence was split across runs.                                                                                                                                                                                                                     |
| C · Fast atmospheric flight | Timed moving forest route and a separate capital approach. Some scenery cells remained pending at cruise speed. The runs did not combine maximum-speed city arrival, a rapid turn and departure into one route.                                                                                                                                                              |
| D · Stations                | Normal dock and undock commands at Solara Orbital’s Survey Hangar 1 and Port Helios Pad 1. Both approaches began at their QA staging positions. Extended flyarounds from far orbit remain unverified.                                                                                                                                                                        |
| E · Hyperspace              | Ordinary galaxy-map jumps between Solara, Vesper and Aether, with actual destination renders after the mask. Readiness reversal and stale completion are covered by automated tests.                                                                                                                                                                                         |
| F · Reversals               | Near-boundary yaw, counter-yaw and two climb/descent reversals. The screen-space calculation is tested at different focal lengths. The browser suite did not sweep manual FOV during a live reversal.                                                                                                                                                                        |
| G · Stability               | Repeated system visits with geometry, texture, queue and tracked-byte snapshots. This is a short loop. Multi-hour runs and driver memory measurements remain open.                                                                                                                                                                                                           |
| H · Multiplayer             | Low and High clients in the same Solara room reported Pelagos altitudes that differed by 0.02 m while drawing 90 and 135 terrain leaves. Both remained undocked at full health. Shared terrain, collision, station and protocol behavior is also covered by the real-server suite. A paired city docking or collision replay at different tiers was outside the browser run. |

## Remaining limits

- Shader warm-up covers the mounted destination, with a rendered-frame fallback. Rare materials and
  remote high-detail resources can first compile later. A full catalogue shader cache or GPU fence
  is outside this implementation.
- The renderer still uses fixed tone mapping and exposure. Atmospheric fog and local fill now
  smooth their changes. Cinematic exposure adaptation and tiered global shadows remain outside the
  current renderer. Night lighting and storm fixtures cover representative locations.
- The station uses one stable hull with progressive trims. The asteroid tiers operate on existing
  collidable obstacles. Far ship tiers simplify the original hull.
  Independent belt debris and station impostors were not added.
- Engine detail, local dust, weather and ring particles now scale gradually. Weapon, explosion and
  hyperspace effect pools retain their existing budgets. Those three effects do not yet have a new
  shared projected-size policy.
- City admission is budgeted, but building batches still risk a costly main-thread rebuild when many
  blocks change together. Per-block residency that reuses GPU buffers is the next optimization there.
- Adaptive quality remains driven by sustained frame intervals. CPU and GPU samples in the
  benchmark and worker/cache counters in the overlay are observational. Per-pass GPU time, upload
  stalls and platform VRAM remain unmeasured.

## Measured frame and resource costs

Apple M2 Pro, macOS 26.6.2, headless Chrome 159 and ANGLE Metal. Each moving run used a separate
foreground browser at 1920 × 1080 CSS pixels with reduced motion. High used a 1920 × 1080 drawing
buffer and Ultra used 2880 × 1620. The baseline was commit `2584927`. Chrome task duration per
frame estimates renderer main-thread work. WebGL timer queries sample submitted canvas draws
and include effects rendered into that frame. These measurements describe this host and route.

| Moving High profile                    |              Baseline |               Updated |
| -------------------------------------- | --------------------: | --------------------: |
| Mean / 1% low FPS                      |         59.97 / 56.44 |         59.97 / 56.43 |
| Median / p95 / p99 interval            | 16.7 / 16.7 / 16.8 ms | 16.7 / 16.7 / 16.8 ms |
| Worst interval                         |               33.3 ms |               50.0 ms |
| Main-thread task duration per frame    |               4.29 ms |               4.31 ms |
| GPU median / p95 (120 samples per run) |       9.09 / 15.39 ms |      13.56 / 28.37 ms |
| Peak draws / triangles                 |          93 / 335,626 |          69 / 317,365 |
| Peak tracked planetary allocations     |             11.28 MiB |             11.28 MiB |
| Peak unready scenery requests          |                    16 |                    16 |
| Peak ship speed                        |             1,867 m/s |             1,820 m/s |

The moving High run cut peak calls by 26% and triangles by 5%. Median and tail frame intervals
were comparable, with a larger worst interval and more sampled GPU work. An intermediate shader
pass measured 14.77 ms GPU median and 28.46 ms p95. Simplifying cloud interval ordering and
atmosphere sampling lowered its median to 13.56 ms. The frame interval comes from browser
presentation timing. The GPU query and frame interval measure different stages of the pipeline.

| Moving Ultra profile                |              Baseline |               Updated |
| ----------------------------------- | --------------------: | --------------------: |
| Mean / 1% low FPS                   |         42.20 / 19.46 |         59.99 / 57.93 |
| Median / p95 / p99 interval         | 16.7 / 50.0 / 50.1 ms | 16.7 / 16.7 / 16.8 ms |
| Worst interval                      |               83.4 ms |               33.4 ms |
| Main-thread task duration per frame |               5.84 ms |               4.31 ms |
| GPU median / p95                    |      43.08 / 46.79 ms |      23.23 / 29.07 ms |
| Peak draws / triangles              |          92 / 337,617 |          77 / 321,518 |
| Ending geometries / textures        |               288 / 9 |               207 / 9 |
| Peak tracked planetary allocations  |             11.40 MiB |             11.28 MiB |
| Peak unready scenery requests       |                    32 |                    14 |
| Peak ship speed                     |             1,867 m/s |             1,843 m/s |

Ultra met the reference frame-rate target on this run at a 1.5 render ratio. The lower GPU time and
shorter tail corresponded to fewer shader samples at the highest preset, fewer draw calls, and
less work during visible terrain replacement. The High and Ultra runs each ended with no scenery
requests pending. Peak unready counts include lookahead cells.

| Static High fixture | Baseline draws / triangles | Updated draws / triangles |
| ------------------- | -------------------------: | ------------------------: |
| Forest, 1.2 km AGL  |               76 / 164,486 |              75 / 164,378 |
| Forest floor        |              108 / 345,279 |              88 / 331,063 |
| Western Ridge       |               67 / 105,080 |               47 / 92,280 |
| Capital approach    |               98 / 109,646 |             124 / 121,412 |
| Survey pad          |               46 / 131,816 |              40 / 127,976 |

The capital uses extra work during the overlap between footprints, building proxies and detailed
blocks. The sampled High views remained within the draw and triangle budgets. The High moving run
retained 256 patches and ended with all requested scenery resident. Tracked, session-wide geometry
and texture counters are included with the [raw profiles](benchmarks/seamless-rendering-2026-12-25.json).

The short resource loop completed six transfers with the authority clock advancing continuously.
The three comparable Vesper visits measured 125, 120 and 120 geometries, 11 textures and
8.24 MiB of tracked allocations. Both capital visits had 16 detailed blocks, 15 textures and
11.07 MiB tracked. An earlier loop ended on the fifth transfer attempt after four confirmed visits.
The repeated run is a resource-lifetime smoke check across system loads.

`npm run check` passed Biome, 797 tests in 52 files, TypeScript and the production build. The test
run includes the real-server multiplayer integration suite. The production build reports the
existing large-chunk advisory for the Three.js application and scene bundles.
