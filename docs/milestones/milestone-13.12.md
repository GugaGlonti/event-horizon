# Milestone 13.12 · WebGPU Evaluation

**Planned · Deferred until the world grows · 0 of 5 phases verified** · [Tracker](../roadmap.html) · [Milestones](README.md) · [Test Realms](../playtesting/README.md)

Would WebGPU let pilots visit a busier city, station or battle with smoother motion
at the same visual quality? Use a dedicated development Test Realm to answer that
question before committing to a renderer migration.

**No implementation is scheduled.** Keep WebGL 2 in Main. World building, missions,
interiors and gameplay can proceed independently. This plan adds no runtime switch,
dependency upgrade, shader rewrite or ongoing benchmark requirement.

## When to revisit

Reopen the question when a larger, playable part of the galaxy exists. Examples
include a populated station wing with moving crew, a city with more simultaneously
visible districts or a fleet encounter with more active ships and effects. Adding
distant systems alone may leave the work in a single frame unchanged.

1. Pick a repeatable route through that content. Record what grew, including visible
   residents, buildings, ships, lights, effects and loaded geometry. Use real game
   content, shared simulation and normal quality settings.
2. Compare the new route with the familiar Solara and Helios routes on the then-current
   WebGL 2 build. Use [13.11](milestone-13.11.md) and its
   [frame-time study](../benchmarks/rendering-13.11.5.md) for historical context.
   Capture a fresh control because the world, hardware and browser may have changed.
3. If the larger world already meets the targets with headroom, or the bottleneck is
   clearly simulation, React, asset decoding or networking, record the finding and
   leave the renderer evaluation deferred. Otherwise name the slow route, stage and
   suspected rendering cost before starting Phase 13.12.1.

## The proposed Test Realm

Add **WebGPU Evaluation** to the desktop development launcher. The proposed link
is `/?realm=webgpu-evaluation`. Opening it shows a setup screen. The pilot chooses
a location, route, renderer and run type, then starts a disposable session. Keep
[Performance](../playtesting/README.md#performance) a read-only viewer for saved
comparisons. Neither the new link nor the controls exist yet.

| Run type  | What the pilot sees and what gets recorded                                                                 |
| --------- | ---------------------------------------------------------------------------------------------------------- |
| Inspect   | Fly or walk freely, switch camera, inspect the resolved settings and save a reproducible view.             |
| Benchmark | Replay one route per fresh session. Hide diagnostic UI and record callback intervals and route milestones. |
| Profile   | Repeat the same inputs with CPU and optional GPU measurements. Label the extra overhead.                   |
| Compare   | Load saved frames, clips and reports side by side. Keep only one live flight renderer at a time.           |

Show requested and actual backend, adapter where exposed, quality, drawing buffer,
scenario revision and support status before launch and in the result. Changing
renderer restarts the scenario with the same manifest. A failed launch must offer a
return to setup or an explicitly labelled WebGL 2 run. The ordinary launcher,
save files and default graphics settings stay unchanged.

### Comparisons

| ID  | Renderer and backend                                                                           | Question                                                                      |
| --- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| A   | Existing `WebGLRenderer` on WebGL 2                                                            | How does the game perform today?                                              |
| B   | `WebGPURenderer` forced to WebGL 2 with equivalent node materials                              | How much does changing renderer and translating shaders cost?                 |
| C   | `WebGPURenderer` on confirmed WebGPU with the same materials, passes and visibility rules as B | What changes with the backend alone, as far as the two implementations allow? |
| D   | Confirmed WebGPU with one measured optimization enabled at a time                              | Which additional techniques justify their complexity?                         |

Report **A → B**, **B → C**, **C → D** and the practical **A → C/D** result.
Prefer C if it already meets the decision criteria. If B cannot reproduce a pass,
identify it and withhold the backend-only attribution for that route. A silent
fallback from C or D invalidates that sample. Never compare a stripped-down scene
against the complete game.

## Implementation plan

### 13.12.1 · Realm and measurement controls

- Register the development-only selector through the existing
  [launcher](../../src/app/RealmLauncher.tsx) and Test Realm selection path.
  Keep flight imports behind the desktop gate. Resolve existing scenario definitions
  by ID and revision. Reuse the same catalogue, seeds, clock, flight session,
  NPCs, damage, collision, boarding, navigation and input handlers in all modes.
- Define a versioned run manifest with build and asset hashes, source realm and
  scenario, pilot and ship, starting pose, analytical time, weather, grid power,
  encounter configuration, input schedule, camera and graphics settings.
  Store disposable settings and results separately from Main and other Test Realms.
- Extend the [browser replay](../../scripts/playtestRealms.mjs) and
  [exposure routes](../../scripts/measureExposure.mjs) to consume that manifest.
  Log actual positions, stage times, pilot state, live counts and completion.
  Replay ordinary controls without assigning simulation state during a run.
- Run A against itself first. Measure normal run-to-run variation and reject
  mismatched manifests, backend labels, interrupted captures and incomplete routes.
  Verify two independent launches, reset and exit leave Main storage unchanged.

**Exit evidence.** Two comparable reference runs, repeat screenshots and tested
rejection cases. Verify the production build excludes the evaluation entry point.

### 13.12.2 · Renderer integration and diagnostics

- Recheck the installed Three.js and React Three Fiber versions when work resumes.
  Start at [SceneCanvas](../../src/engine/rendering/SceneCanvas.tsx). Use the
  [asynchronous renderer factory](https://r3f.docs.pmnd.rs/api/canvas#webgpu)
  only for the evaluation path. Keep the existing renderer available throughout.
  If a library upgrade is needed, run A on both versions to isolate that change.
- Probe adapter, device, supported features, limits, sample counts and target
  formats. Verify the backend after initialization. Exercise unavailable WebGPU,
  initialization failure, cancellation during launch and an explicit fallback.
  Instantiate a fresh canvas for each renderer and dispose late results on exit.
- Separate the [current WebGL diagnostics](../../src/engine/rendering/renderProfile.ts)
  from the common report format. Record simulation, React commits, visibility,
  uploads, pipeline preparation, submission, main, shadow, cloud and tunnel work.
  Keep nested timings distinct. Count draws and primitives across every pass.
- Use optional [WebGPU timestamp queries](https://www.w3.org/TR/webgpu/)
  and the existing [WebGL timer checks](../../src/engine/rendering/gpuTimer.ts)
  in separate profiles. Read back through a bounded asynchronous buffer pool.
  Validate units, query coverage and plausibility against elapsed time. Reject
  invalid or disjoint samples. Report unavailable GPU time as unknown.
- Prove basic parity in the Flight Range with a shared hull, both cameras,
  shadows and the HUD before attempting the larger locations.

**Exit evidence.** A, B and C can be identified unambiguously. Save one calibrated
profile or an explicit unsupported result per backend. Demonstrate fallback and
device-loss recovery without two live sessions.

### 13.12.3 · Matched scenes and materials

- Inventory `ShaderMaterial`, `RawShaderMaterial`, `onBeforeCompile`, render
  targets, direct GL calls and renderer-specific caches. Track each required
  visual feature and its owner. The [Three.js migration guide](https://threejs.org/manual/pages/webgpurenderer)
  describes the conversion to node materials and Three.js Shading Language (TSL).
  Share the converted graph between B and C. Keep A as the reference.
- Start with Solara. Port hull paint, station surfaces, powered fixtures,
  emissive markers, glass, sky, character materials and contact shadows. Reuse
  the [13.10 lighting model](milestone-13.10.md), exposure, light budgets and
  caster selection. Preserve the difference between lit surfaces and self-lit signs.
- Add Helios terrain, buildings, streets, vegetation, water, sky, weather and
  cloud targets. Reuse the workers, mesh data, texture resolution, view distances,
  LOD transitions and cache limits. Keep terrain authority independent of rendering.
- Exercise the same logarithmic camera depth, projected shadow depth, stencil,
  transparency ordering, color space and tone mapping. Verify origin rebases
  and the 80 m tunnel boundary. Only a completed main draw of the matching
  destination may release the opaque mask.
- Record every missing pass or substitute material. A scene with an unresolved
  difference can guide development but cannot supply a performance claim.

**Exit evidence.** A working orbital visit, surface approach, terminal walk and
larger-world route on the comparable paths. Pass the visual checks below before
scoring any route.

### 13.12.4 · Location benchmarks and targeted experiments

- Freeze the routes and identify the slowest stage in A before reviewing C.
  Time A, B and C using the protocol below. Separate changes caused by shader
  translation, backend, pipeline startup and steady rendering.
- Select D experiments from the profiles. For a submission bottleneck, try
  GPU visibility lists and indirect drawing for repeated static geometry.
  For expensive hidden pixels, test conservative depth rejection before lighting
  or atmosphere work. For first-use stalls, prepare only imminent pipelines.
  Test one change at a time against C, then repeat the winning combination.
- Preserve stable entity and part IDs, interaction targets, opaque coverage,
  shadow casters and transparent surfaces. If visibility data is stale after a
  camera cut, rebase or reset, draw the conservative set. Retain the shared CPU
  selection path for unsupported features. Never move gameplay decisions to the GPU.
- Record new buffer bytes, compute passes, synchronization and pipeline counts.
  Remove experiments that increase cost or lose detail. If C already wins or
  no viable experiment remains, document why D was skipped.

**Exit evidence.** Publish per-location results, matched visuals, outliers, the
worst stage and the cost of each experiment. Include slower and invalid runs.

### 13.12.5 · Compatibility and migration decision

- Repeat the decision routes on the reference Mac and at least one other
  desktop GPU family. Include a second browser where supported and a desktop
  without WebGPU. Keep each hardware and browser combination separate.
- Run ten launch, visit, reset, switch and leave cycles per supported path.
  Exercise Strict Mode, resize, focus loss, delayed arrival, aborted jump,
  failed preparation, WebGL context loss and WebGPU device loss. Verify that
  buffers, textures, targets, query pools, workers, listeners and pending
  tasks return to their expected lifetime boundaries.
- Repeat the [isolated multiplayer checks](../playtesting/README.md#multiplayer-isolation)
  with one A client and one native WebGPU client sharing the same Test Realm pool,
  plus a separate control pool. Verify visibility, docking leases, reconnect,
  travel, damage and remote movement. Keep the authority and protocol unchanged.
- Run typecheck, lint, unit, integration and production build checks. Verify
  normal desktop launch, the unsupported-device notice and the absence of
  experimental controls and dependencies in the production flight path.

**Exit evidence.** Record the recommendation, unsupported configurations, remaining
porting effort, ongoing maintenance and rollback path. A decision to stay on WebGL 2
can complete the evaluation. Switching Main requires a separate proposal.

## Location matrix

The first six rows are the decision routes. Keep holds, movement and interactions
separate. Use [existing authored starts](milestone-13.11.md#test-realm-matrix)
and record their revisions. Select the expanded location before running comparisons.

| Location                           | Replay                                                                                  | What to verify                                                                                                                             |
| ---------------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Solara Orbital · approach          | Hangar approach, 60 s hold                                                              | Hull silhouette, planet limb, windows, ring visibility and shadow coverage.                                                                |
| Solara Orbital · visit             | Dock, align, land, leave the seat, stand 1.5 s, reboard, take off and release the berth | First-use stalls, P-8 rim, markings, pilot contact, doors, prompts and lease transitions.                                                  |
| Port Helios · surface              | `docking-lab/surface`, authored landing                                                 | Report approach, alignment, landing wash, touchdown and landed hold separately. Inspect terrain, apron, ocean and skyline.                 |
| Port Helios · Arrivals             | Night, inspector hidden, 60 s hold                                                      | Lettering, fixtures, window views, exposure, floor detail and city residency.                                                              |
| Port Helios · walk                 | Hold W for 60 s from the same start, reverse in a separate replay                       | Match foot positions, tile changes, shadow movement and streamed detail.                                                                   |
| Expanded world · busiest new route | Use the new playable start, include arrival, busiest interaction and departure          | Match crowd or fleet counts, effects, loaded districts, interactions and outcomes. Compare the busiest interval as well as the full route. |
| Pelagos and Serein                 | Capital flyover, power failure and recovery, active weather, dawn and night             | District edges, traffic, emergency guides, weather, lighting and restored lots.                                                            |
| Planets & Terrain                  | Orbit, entry, low flight, forest boost and reversal, Lyra field walk                    | Horizon, waterline, canopy, terrain stitching, origin changes and surface return.                                                          |
| Flight Range and Combat Arena      | Empty course, hull inspection, debris and a five-hostile encounter                      | CPU floor, paint, cockpit, firing, damage, effects and actual hostile counts.                                                              |
| Hyperspace & Multiplayer           | Solara → Vesper → Aether → Solara in chase and cockpit                                  | Arrival under cover, stars, rings, tunnel lighting, restored exposure and cancelled travel.                                                |

## Measurement protocol

1. Use default development Vite, AC power throughout, fixed High, 60 Hz,
   1920 × 1080 CSS pixels and DPR 1.5. Match actual drawing buffers of
   2880 × 1620, or 2784 × 1620 for the Arrivals sidebar. Match antialiasing,
   color format, exposure, shadow and cloud targets. Record actual settings,
   device, OS, browser, driver, power samples and any thermal constraints.
2. Use fresh foreground browser contexts and run sequentially. Follow the
   [13.11 measurement protocol](milestone-13.11.md#measurement-protocol).
   Warm the paired Solara and Arrivals routes for 9 s and general routes
   for 12 s. Record 60 s per scored window. Keep first interactions inside
   the moving minute. Extend long routes with additional fixed windows.
   Record cold launch to first frame in a separate run. Mark the first
   interaction in the scored route and report its cost separately too.
3. Run at least three valid pairs per comparison and route, alternating order.
   Keep both sides of any rejected pair with the reason and repeat the pair.
   Flag pauses, focus loss, power changes, timing overflow, unmatched loads
   and intervals over 250 ms. A repeatable stall remains a failure.
4. Score with profiling, captures, overlays and readback disabled. Run separate
   frame profiles and media captures. Report every minute, median of per-run
   percentiles, maximum resource peaks and worst interval. Include 1% lows,
   p50/p95/p99, counts over 16.7, 20 and 33.4 ms, consecutive misses, terrain
   gaps, worker queue age, uploads, CPU submission and valid GPU sample counts.
5. On capped routes, compare time spent on the measured limiting stage and
   frame-time tails. Never infer GPU time from FPS or add CPU and GPU durations
   that overlap. Repeat a noisy comparison as a complete paired set.

## Performance targets

These are proposed thresholds for a future decision. No WebGPU gains have been
measured. Apply the absolute goals to each decision route on the reference
desktop. Report every miss separately from the relative comparison.

| Measure           | Target at unchanged visual quality                                                                                                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame delivery    | Aim for 60 FPS. Each valid minute must reach at least 59.5 FPS, p95 ≤ 16.7 ms and p99 ≤ 20 ms.                                                                                                                                                 |
| Hitches           | Zero intervals over 33.4 ms per warm minute, including seat changes, touchdown and the first visible destination frame.                                                                                                                        |
| Useful gain       | On the expanded route and at least one of Solara visit or Helios surface docking, reduce the preselected limiting stage’s p95 by ≥ 15% versus A. Aim for ≤ 14 ms of work at p95 for that stage.                                                |
| Regression limits | Investigate every regression. Block a recommendation for a new target miss, a median p95 rise over 1 ms, p99 rise over 2 ms or more long frames on any route.                                                                                  |
| Startup           | Keep median cold readiness within 10% of A. Report pipeline preparation and first-use delays separately so stalls cannot move into loading unnoticed.                                                                                          |
| Resources         | Retain the 32 MiB incremental planetary budget and all shared cache limits. Report total estimated GPU allocations and JS heap separately. No sustained growth over ten cycles, missing required tiles or worker failures.                     |
| Work submitted    | Track the 13.11 reference goals of ≤ 180 draws and ≤ 350,000 triangles, including offscreen passes. Report indirect commands, instances and compute work separately. Reassess workload budgets for the expanded route before comparing builds. |

Calculate the stage gain as `100 × (A p95 − candidate p95) / A p95` using
medians from like-for-like profiles. Require the gain to exceed A/A variation
and reproduce in at least two of three pairs. A metric without comparable valid
samples cannot establish the gain. If the limiting stage is unmeasurable,
report observed frame delivery and leave the migration case inconclusive.

## Visual quality checks

- Capture the [five matched views](milestone-13.11.md#visual-acceptance) on
  each path. Use Solara Three-quarter Day, Elevator arcade Night and landed
  P-8 on foot, plus Helios Grand Capital Day and Arrivals Night. Add the
  Helios final approach and the expanded route at maximum visible load.
- Save lossless images with camera pose, FOV, world tick, weather, lights,
  exposure, shadow size, loaded assets, quality and actual buffer size.
  Compare A with a repeated A capture to measure motion noise. Compare A
  against every candidate and B against C. Preserve unmasked originals.
- At native resolution, flag a mean absolute RGB channel difference above
  0.5/255 or more than 0.25% of channels differing by over 8/255. Repeat and
  inspect flagged views and critical crops. A missing railing, lamp, shadow,
  sign, character or distant district fails even below the numeric thresholds.
- Review aligned clips at normal speed and frame by frame through camera turns,
  LOD reversals, blackout, takeoff, rebase and jump reveal. Check for seams,
  flicker, holes, late shadows, duplicated emission and exposure jumps.
  Repeat resize, reduced motion and other quality presets outside High scores.
  Reject any gain from reduced resolution, fewer samples, shorter view distance,
  fewer actors, suppressed effects or altered simulation timing.

## Decision and records

| Outcome           | Action                                                                                                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Propose migration | C or D meets the decision targets, preserves visuals and gameplay, passes recovery and fallback checks and demonstrates a repeatable benefit on the larger world. Scope a separate rollout with A available for rollback. |
| Keep WebGL 2      | Matched evidence shows little benefit, a regression or an unacceptable portability or maintenance cost. Retain useful shared improvements only after independent verification.                                            |
| Revisit later     | The workload, visual parity, timing evidence or hardware coverage is insufficient. Name the missing evidence and the next event that would justify another evaluation.                                                    |

When executed, publish the decision and compact per-run JSON under
`docs/benchmarks/`, paired images and clips under
`docs/verification/milestone-13.12/`, and local raw traces under
`test-results/13.12/`. Version the comparison schema and extend the read-only
viewer to select explicit pairs without changing historical 13.11 reports.
Record evidence against each phase before updating the tracker.
