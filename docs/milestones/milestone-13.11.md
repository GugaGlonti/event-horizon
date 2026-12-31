# Milestone 13.11 · Galaxy-Wide Rendering Performance

**In progress · 4 of 5 phases verified** · [Tracker](../roadmap.html) · [Milestones](README.md) · [Test Realms](../playtesting/README.md)

A pilot should be able to fly through the mouth of Solara Orbital, dock, leave the seat,
walk around the ship and take off without a visible hitch. The same renderer must keep
Port Helios legible from orbit down to the signs in Arrivals. Target consistent 60 FPS
at fixed High while preserving the [13.10 lighting system](milestone-13.10.md), the
visible world, and the timing of player actions.

Start with the first seconds of Solara docking. Identify what the browser and GPU do
during alignment before deciding which objects to change. Solve the measured problem
in the shared rendering path. A facility can describe its geometry and openings, but
a station ID, camera bookmark or benchmark flag must never select a cheaper renderer.

## Starting evidence

The [frame-time study](../benchmarks/lighting-frame-times.md) and its
[run data](../benchmarks/lighting-frame-times.json) are the historical reference.
Use the **after** column from that study. These are measurements from an Apple M2 Pro,
Chrome 159 with ANGLE Metal, development Vite, 1920 × 1080 CSS, DPR 1.5 and fixed High.
Values are medians of three one-minute runs, except draws and triangles, which are peaks.

| Workload                      |  FPS | p50 / p95 / p99 ms | Intervals over 33.4 ms per minute | Draws | Triangles |
| ----------------------------- | ---: | -----------------: | --------------------------------: | ----: | --------: |
| Solara approach hold          | 60.0 | 16.7 / 22.5 / 25.1 |                                 0 |   184 |   875,834 |
| Solara dock, visit and depart | 58.6 | 16.7 / 23.7 / 27.6 |                                26 |   186 |   875,234 |
| Helios Arrivals hold          | 60.0 | 16.7 / 18.2 / 19.0 |                                 0 |   128 |   520,482 |
| Helios Arrivals walk          | 60.0 | 16.6 / 22.3 / 24.4 |                                 0 |   128 |   520,486 |

A separate profile found 16 long intervals in seconds 2–4 of alignment. Check them
against docking state, since the same event can move in wall time. Helios walking
lost its long stalls but p95 increased by 0.4 ms. Neither a high triangle count nor a
60 FPS average identifies the limiting stage. Reproduce both sites on the current
checkout before attributing a change to this milestone.

## Performance targets

Apply these proposed acceptance limits to each of the four primary workloads on the
reference desktop at 60 Hz. Keep held and moving results separate. Establish the
same measurements on the wider flight routes in Phase 13.11.1.

| Measure        | Target and decision                                                                                                                                                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frame delivery | Aim for 60 FPS. Require at least 59.5 FPS per valid minute, p95 ≤ 16.7 ms and p99 ≤ 20 ms. Inspect the worst one-second window and every docking stage.                                                                                                     |
| Hitches        | Zero intervals over 33.4 ms in each warm run, including seat changes and departures. Report any consecutive missed refreshes and the worst interval.                                                                                                        |
| Headroom       | Aim for 13–14 ms or less at p95 for the limiting stage. Measure main-thread work and GPU elapsed time separately. They can overlap. Do not add them or infer either from FPS.                                                                               |
| Submission     | Target ≤ 180 draws and ≤ 350,000 triangles at peak per reference frame, including shadow, cloud, tunnel and other offscreen work. At Solara this means saving roughly 526,000 submitted triangles.                                                          |
| Coverage       | Zero missing required scenery tiles after warm-up, worker failures, uncovered terrain, premature destination reveals, lost visible casters or unexpected quality fallbacks.                                                                                 |
| Memory         | Stay within the 32 MiB incremental planetary allocation ceiling, including overlapping replacements and shared lighting. Account separately for station buffers, JS heap and driver resources where measurable. No sustained growth across repeated visits. |

Use the [existing budgets](../seamless-rendering.md#quality-and-budgets). Preserve the
1.5 DPR cap, High's 135 terrain leaves, the 150-leaf maximum, 256-patch retention target,
384-patch hard limit, 16 detailed city blocks and 32 cached scenery entries per tier.
Keep the High 1024² star map, up to 12 caster batches and six fixture slots, and the
single 512² player shadow in the tunnel. Keep the existing admission and fallback
rules. Record actual resolution, residency, filtering, updates and active lights so a
fallback cannot masquerade as an improvement.

**Phase review.** Compare against both the preceding accepted phase and the frozen
13.11.1 control. For every route investigate any regression. Block a change if median
p95 rises by more than 1 ms, p99 by more than 2 ms, long intervals increase, an
already exceeded resource peak grows, or any visual or coverage check fails.
Repeat a noisy result as a complete paired set and keep the original evidence.
These tolerances govern intermediate changes. They do not relax final targets.
Track remaining overruns explicitly. A safe partial improvement may land while the
milestone stays open.

## Implementation

Deliver the phases in order. Retain a repeatable comparison with each previous
implementation. Gate experimental paths in development, then remove redundant paths
after acceptance. Preserve the existing desktop-only lazy launch and the Test Realm
boundary. All decisions about visibility, detail and scheduling belong to presentation.

### 13.11.1 · Rendering diagnostics and GPU profiling

**Verified.** The [AC benchmarks and captures](../benchmarks/rendering-13.11.1-ac.md)
and [trial data](../benchmarks/rendering-13.11.1-ac.json) establish the reference
for the two sites, surface docking, the capital flyover and the empty course.
Keep the [original stage analysis, jump check and other controls](../benchmarks/rendering-13.11.1.md)
alongside them. See the [profiling workflow](../playtesting/README.md#profile-rendering-in-a-test-realm).

Six surface runs landed within the capture limit after moving detailed streets
and their light mask to planetary workers. Alignment's peak React update fell
from 317.4 to 3.7 ms in CPU profiles. All 31,655 GPU-profile frames reconciled.
The Metal timer failed the independent wall-clock check. Absolute GPU cost
remains unknown. Use completion fences to locate delays and keep queueing and
polling time separate from execution time. Prioritize Solara alignment next.
Carry the surface peak of 558,476 triangles, transient scenery misses and
outstanding frame-time targets into the visibility review.

**Question.** During a missed refresh, was the main thread busy, was the GPU still
working, or was a resource becoming ready?

1. Extend [FrameCapture](../../src/engine/rendering/FrameCapture.ts),
   [renderDiagnostics](../../src/engine/rendering/renderDiagnostics.ts) and
   [FlightWorld](../../src/features/flight/components/FlightWorld.tsx). Assign a
   monotonically increasing frame ID. Associate the previous completed render with
   its camera, origin, system, pad phase, pilot state and resource counters. Preserve
   existing JSON fields and distinguish interval samples from 10 Hz HUD snapshots.
2. In a separate diagnostic run, time simulation and presentation, React commits,
   visibility selection, animation, worker result processing, uploads and render
   submission. Mark asset readiness, shader compilation, checkpoint saves, GC where
   available, terrain swaps and pilot transitions. Correlate spikes with a short
   bounded trace on either side. Keep per-frame state outside React and Zustand.
3. Reconcile main, star shadow and offscreen counts before renderer statistics reset.
   Break down submissions by terrain, sky and water, city, station, ships, characters
   and effects. Count instances and indexed draw ranges correctly. Record visible,
   rejected and pending groups. Compare same-frame totals, never the sum of peaks
   from unrelated frames.
4. Reuse the asynchronous timer pattern in
   [planetary capture](../../scripts/capturePlanetaryViews.mjs) and
   [tunnel profiling](../../scripts/playtestTunnel.mjs). Bound outstanding queries,
   poll later, discard disjoint results and retire queries on loss or teardown.
   Sample whole frames and non-overlapping passes in separate runs. Use controlled
   diagnostic toggles to estimate a subsystem's contribution where direct timing is
   unavailable. Label estimates and missing GPU samples. Keep readback and blocking
   waits out of live play.
5. Extend [the exposure replay](../../scripts/measureExposure.mjs) to export exact
   elapsed time, sample validity, 1% lows, worst windows and stage markers alongside
   the current percentiles. Test synthetic intervals, overflow, hidden tabs, dropped
   query results, nested passes and resets. Measure instrumentation overhead with
   diagnostics off and on. Leave detailed tracing off for scoring and production.

**Exit evidence.** Freeze baseline builds, route manifests, matched captures and
three valid runs per route. Publish a ranked cost table with evidence for alignment,
touchdown, exit, reboarding, takeoff and Helios walking. Assign each expensive step
an owner and a test. Show that counters reconcile and disabling tracing returns to
the baseline. Mark unmeasurable costs unknown.

### 13.11.2 · Visibility and occlusion

**Verified on AC power.** The [final paired review](../benchmarks/rendering-13.11.2-review.md)
and [trial data](../benchmarks/rendering-13.11.2-review.json) include six valid
pairs per site, a separate direct comparison with 13.11.1, the matched views,
two-way crossings and ten lifecycle cycles per build. The [first visibility
study](../benchmarks/rendering-13.11.2.md) reduced median submitted triangles
at Solara by 54%. The [surface fix](../benchmarks/rendering-13.11.2-ac.md)
improved Port Helios docking from 49.54 to 53.34 FPS. Solara visit p95 fell
from 22.9 to 22.0 ms against the accepted build in the direct repeat.
Keep seat transitions, exterior submissions, scenery misses, allocation
fallbacks and heap growth on the release checklist. GPU duration is unknown.

**Goal.** Avoid submitting geometry that cannot contribute to the current view.
The existing opaque deck masks save fragment work after submission. Measure the
additional benefit of rejecting whole groups before drawing.

1. Inventory bounds and draw ranges in [MantaStation](../../src/features/stations/MantaStation.tsx),
   [TerminalScene](../../src/features/stations/TerminalScene.tsx) and
   [CityScene](../../src/features/planets/rendering/CityScene.tsx). Start with the
   biggest hidden contributors identified in Phase 1. Partition only where the saved
   work exceeds the extra draws and CPU traversal.
2. Apply frustum, existing sea-horizon and conservative enclosure tests in a common
   camera frame. Describe continuous opaque boundaries and actual openings in
   facility-local coordinates. Use swept bounds for moving parts. Reject a group
   only if its entire projected extent is behind an opaque surface. Keep it visible
   when a bound crosses the near plane, the eye is inside it, or coverage is uncertain.
3. Follow door and shutter movement. Reopen visibility before any gap appears.
   Disable rejection for hidden, partially drawn, transparent or fading occluders.
   Recompute after origin shifts, camera changes, body rotation, resets and inspection
   cuts. Keep the current fragment masks for partial intersections.
4. Evaluate camera visibility separately from star casters, reflections and other
   passes. An off-camera structure can cast a visible shadow. Keep collision, deck
   support, NPC logic, audio, contacts and leases resident. Respect the existing
   closed-shutter rule for retiring room detail.
5. Test rotated and rebased bounds, rays through doors and windows, grazing edges,
   moving lifts and a caster outside the camera frustum. Compare reference and
   candidate frames with a development overlay that explains every rejected group.

**Exit evidence.** Report culled groups, submitted triangles, extra draws, CPU test
time and GPU change for an exterior, an enclosed view and a second facility type.
Replay both directions through the hangar mouth and clinic door. Require measurable
net savings on the profiled workload and no missing surfaces, silhouettes or shadows.

### 13.11.3 · Screen-space geometry optimization

**Verified on AC power.** The [alignment review](../benchmarks/rendering-13.11.3-alignment.md)
and [paired data](../benchmarks/rendering-13.11.3-alignment.json) close the
[initial geometry review](../benchmarks/rendering-13.11.3.md). The projected
shell and drum choices still save 26,464 triangles on Solara approach at
fixed High. The same geometry drew at the same camera poses in the reversal
sweep. The renderer now skips hidden work behind the opaque vault, apron
and closed boxes. Large surfaces under repeated lights evaluate compatible
fixtures together.

In three fresh visits, median alignment improved from 57.84 to 60.00 FPS
and 18 to zero intervals over 33.4 ms. The full visit went from 58.73 to
59.08 FPS and 26 to five long frames. Both Arrivals minutes held 60 FPS.
Six final surface pairs improved from 53.43 to 54.28 FPS with 82.5 long
intervals per minute on both builds. The five primary matched views passed.
The milestone remains open for frame pacing, seat changes, surface docking,
scenery availability and submission budgets. GPU durations remain unavailable.

**Goal.** Reduce the cost of visible geometry while preserving its on-screen shape.

1. Rank remaining submissions by triangle count, screen area, material and distance.
   Use [renderLod](../../src/engine/rendering/renderLod.ts) and
   [assetLod](../../src/engine/rendering/assetLod.ts). Derive projected error from
   the active projection, buffer height and nearest bound. Test changes in FOV,
   window size, cameras and DPR. Avoid facility-specific distance cutoffs.
2. Trial cheaper tessellation for curved shells, railings and drums, then distant
   building groups, vegetation and ship details where the profile warrants it.
   Reuse existing asset tiers and generated footprints. Review Asset Library → Usage &
   Statistics → Reuse Opportunities before authoring variants. Share pivots,
   material response, paint, emitting markers, power state and damage identifiers.
3. Keep the full close model. Start with a conservative half-pixel projected
   silhouette error for distant replacements. Tighten or disable a transition
   wherever signs, edges, shadows or specular highlights change perceptibly.
   Keep the previous representation until its replacement is resident. Use
   hysteresis and reversible blends. Charge both representations during overlap.
4. Follow [terrain continuity](../seamless-rendering.md). Retain a parent until
   all four children are ready, stitch mixed edges and preserve both morph endpoints.
   Do not change terrain authority, water levels, collisions, city population or the
   number of visible ships. Preserve emergency lights and navigation cues at distance.
5. Extend [continuity tests](../../tests/renderContinuity.test.ts) for delayed
   readiness, rapid reversal, repeated crossings, camera switches and rebases.
   Capture the transition itself in a flyby and a slow walk with detail coloring
   disabled for the final comparison.

**Exit evidence.** Publish per-tier counts, peak overlap, residency and triangle
savings against the 350,000 reference. Include the closest and farthest accepted
views and a reversal sequence for each changed family. Reject visible popping,
edge cracks, shimmer or a cheaper tier appearing at close range.

### 13.11.4 · Batching and materials

**Verified on AC power.** The [batching review](../benchmarks/rendering-13.11.4.md)
and [paired data](../benchmarks/rendering-13.11.4.json) cover seven routes.
Terrain siblings now share indexed geometry and a material while each patch
keeps its own visibility test. The 180-draw target held on every route.
Peak calls fell from 185 to 155 during the full Solara visit, 127 to 108 in
Arrivals and 200 to 162 during surface docking. An independent replay found
no mismatched submissions. The five primary matched views passed review.
The grid, partial selection, repeated visits and isolated multiplayer checks
also passed.

The full visit measured 58.94 → 58.97 FPS and surface docking measured
53.35 → 53.66 FPS. The two Arrivals minutes held 60 FPS. The reduction
in draw calls did not produce a measurable CPU speedup. Frame pacing,
triangle counts and scenery misses remain open for the final phase.
Chrome still rejected GPU timers.

**Goal.** Reduce submissions and material switches without making a whole city or
station share a single visibility decision.

1. Use the Phase 1 ledger to find repeated geometry, material variants and state
   changes that remain after culling. Inspect station ribs, frames, fixtures, lots,
   props and distant traffic. Compare the existing merged geometry with instancing
   before changing it. Exclude groups already cheaper on the current path.
2. Batch opaque static parts within one spatial cell, detail tier and visibility
   boundary. Use instances for shared geometry and compatible transforms. Keep
   moving gates, lifts, shutters, animated rigs, sorted glass, additive effects
   and independently culled interiors separate where their behavior differs.
3. Share compatible material programs. Keep vertex colors, normals, texture color
   space, paint, power circuits, emergency emission, damage masks, fog, exposure
   and depth behavior intact. Use existing uniforms and per-instance data for
   differences. Preserve the shared projected-depth material for shadow passes
   and logarithmic depth for the main camera.
4. Maintain stable ID-to-range or ID-to-instance mappings for picking, inspection,
   signage, destruction and restoration. Recompute bounds on membership changes.
   Update dirty ranges only. Bound allocations, account for replacement buffers
   and release them at their owning scene boundary. Preserve shared spacecraft
   assets across jumps. Avoid per-frame rebuilds and per-window lights.
5. Test transforms across rebases, visibility at batch edges, mixed power states,
   individual part inspection, damaged lots and repeated disposal. Compare CPU
   submission time, program count, draw calls, triangles, upload bytes and memory
   with the unbatched case. Revert any merge that makes hidden work more costly.

**Exit evidence.** Demonstrate a net saving on the most expensive remaining groups
and report the gap to 180 draws. Show powered, blackout and restored views and a
partial inspection. Confirm identical selection, shadow coverage, emergency guidance
and interaction IDs. Check that revisiting a site does not accumulate programs.

### 13.11.5 · Frame-time stability

**Further tuning deferred after the [hitch review](../benchmarks/rendering-13.11.5-hitches.md).**
Keep the measured changes and the existing acceptance targets. All five fixed
views passed both image comparisons. The 25 browser suites passed, including
lifecycle and isolated multiplayer checks. The phase remains partially verified.

Use this run as the baseline for future work. The highest priority is Port Helios
surface docking, followed by intermittent Solara visit and hyperspace stalls.
If work resumes, first isolate a slow interval with synchronized browser and GPU
traces before repeating the full matrix.

The [paired data](../benchmarks/rendering-13.11.5-hitches.json) cover 90 scored
minutes on AC power across 15 workloads and 14 separate profile minutes.
Frames over 33.4 ms fell from 192 to 121. Combat went from ten to zero and
jumps from nine to three. Every revised jump still had a long frame.
Helios docking improved from 56.00 to 56.46 FPS at the median, with a
109.7 ms peak. The median Solara visit went from four to two long frames,
but the third revised run had 16. All revised minutes missed the p95 target.
Seven routes exceeded the triangle budget, five reported missing scenery and
nine GPU timing series failed validation. Keep four of five phases verified.

**Earlier [frame pacing review](../benchmarks/rendering-13.11.5-pacing.md).**
The [AC results](../benchmarks/rendering-13.11.5-pacing.json) cover 90 fresh
scored minutes across 15 workloads, plus 12 separate profile minutes. The
control is the previous stability review build. All three surface pairs
improved, with median FPS rising from 56.08 to 57.95 and long frames dropping
from 40 to 11. Solara reboarding stayed below 33.4 ms across all six visits.
Whole-visit long frames rose from three to four at the median.

The profiled destination reveal improved from 41.5 to 24.0 ms. Two long
intervals remained in the first second of the revised jump. The worst valid
jump interval fell from 61.4 to 52.9 ms. A separate 553.6 ms interruption
invalidated one pair. Both sides were rerun. Keep the four verified phases
and leave the fifth open while the frame, geometry, coverage and GPU
measurement targets remain unmet.

**Previous stability review.** The [full retest](../benchmarks/rendering-13.11.5-finish.md)
and [data](../benchmarks/rendering-13.11.5-finish.json) cover 15 workloads
against the [first stability build](../benchmarks/rendering-13.11.5.md). Each
workload has three valid minutes per build. The resumed runs reused saved
control measurements from the identical baseline. Machine load varied.

- Port Helios docking improved from 50.79 to 54.30 FPS. Long frames fell from
  109 to 53 at the median. The worst interval rose from 87.6 to 95.0 ms.
  Both Arrivals routes held 60 FPS.
- Solara Orbital improved from 58.50 to 59.97 FPS for a full visit. Keeping
  the instrument DOM mounted through the seat change brought reboarding p95
  from 26.7 to 21.0 ms. No revised reboarding interval exceeded 33.4 ms.
  Whole-visit long frames fell from 15 to three at the median.
- The jump's worst valid interval fell from 157.3 to 84.6 ms. Long frames
  fell from seven to three at the median, while p95 rose by 0.9 ms.

**Keep the phase open.** Remaining interaction and travel hitches, frame
delivery, geometry, scenery coverage and GPU timing block release.

**Goal.** Remove stalls across a complete visit and a system change. Include the
first use of each interaction in the scored route.

1. Re-profile the worst windows after Phases 2–4. Correlate spikes with alignment,
   shader first use, mesh decoding, uploads, HUD updates, saves and garbage
   collection. Optimize the measured contributor. Keep checkpoint frequency,
   audio unlock, input response and the 10 Hz HUD publication contract intact.
2. Prepare only the shader variants and assets the current route is likely to need.
   Use actual materials, lighting and render targets. Trigger preparation on approach
   or destination preparation. Cancel obsolete requests on diversion, reset, abort
   or context loss. Measure cold launch and first-use time separately to catch
   stalls shifted into loading. Keep a working fallback until its replacement draws.
3. Use the existing [generation queue](../../src/features/planets/rendering/PlanetGeneration.ts)
   and [scenery stream](../../src/features/planets/rendering/sceneryStream.ts).
   Prioritize visible coverage and imminent transitions over speculative detail.
   Budget optional uploads by recent spare CPU time and the existing preset cap.
   Track queue age, yield under pressure and prevent starvation. Keep required
   terrain ancestors and current assets pinned. Reuse scratch space and typed
   buffers. Retain the walking cache handoff verified in the earlier study.
4. Exercise cancellation, Strict Mode remounts, context restoration and repeated
   crossings. Dispose queries, buffers, targets, workers and listeners with their
   owners. Keep the 120 Hz fixed loop, catch-up bound, authoritative movement,
   prediction, leases, timers and collision independent of frame time. Never
   shorten a route, suppress an effect or delay a gameplay event to meet budget.
5. Repeat the full matrix with diagnostics off. Include the first real destination
   frame behind the opaque tunnel, reverse travel, a late arrival and loss of focus.
   Confirm no blank frames, stale origin, mass shader compilation or burst of queued
   work on return.

**Exit evidence.** Report all four primary workloads, wider route comparisons, cold
and warm traces, visual review, lifetime and multiplayer results. Identify the worst
remaining frame by stage and attach the release decision. A missed budget remains
open even when all functional tests pass.

## Measurement protocol

1. **Freeze the comparison.** Record revision, dirty patch or snapshot hash, harness
   revision, machine, OS, power state, browser version, WebGL backend, acceleration,
   refresh rate and timer support. Use identical assets, seeds, analytical start time,
   weather, damage, pilot, ship, camera, inputs, viewport and resolved graphics.
   Use fresh browser contexts and disposable Test Realm data. Capture Main profile,
   fleet and settings keys before and after to verify isolation.
2. **Separate experiments.** Use default development Vite for Test Realm numbers
   and lifecycle checks. Keep profiling, overlays, readback, screenshots, other
   browser clients and builds outside timing runs. Use a separate production
   preview with a disposable browser profile to check launch, the desktop gate and
   comparable ordinary flight. Production excludes Test Realms. Report preview
   observations separately and never ship a benchmark entry point.
3. **Run paired trials.** Use three fresh before/after pairs per timed workload.
   Alternate build order, keep the same warm-up per harness, and run sequentially
   in the foreground. Match 1920 × 1080 CSS and DPR 1.5, fixed High with identical
   antialiasing. Confirm actual buffer sizes of 2880 × 1620 at Solara and
   2784 × 1620 for Helios Arrivals with its sidebar. Never mix Adaptive results
   into fixed High. Separately test preset changes, 1366 × 768 and resize.
4. **Validate each minute.** Record 60 seconds of callback intervals. Export raw
   counts, elapsed time, mean FPS, 1% low, p50/p95/p99, worst interval, counts over
   16.7, 20 and 33.4 ms, and the per-frame resource maxima. Use the same percentile
   estimator within each comparison. Label historical exposure FPS as approximate.
   Check route completion, input sequence and elapsed time per stage. Keep the
   docking segment visible in the report even if the remaining minute is idle.
5. **Handle anomalies.** Flag hidden or paused windows, incomplete routes,
   buffer overflow, frames above 250 ms and mismatched settings. Keep the failed
   sample and cause, then rerun the pair. A reproducible stall is a failure even
   if the capture invalidates itself. Disjoint GPU queries invalidate the affected
   GPU measurements. Report valid sample counts. Publish all trials, medians of
   per-run percentiles and worst resource peaks. Never pool sites or average away
   a failing run.
6. **Compare at every phase.** Repeat the primary pair, the affected routes, one
   unrelated control and all five matched views. Run the entire matrix at baseline
   and release, and whenever a shared path changes across all environments. For
   secondary routes report the same targets, deltas and any pre-existing overrun.
   Require no new failures. Document cold clicks to readiness and first interaction
   costs alongside steady-state numbers.

## Test Realm matrix

Use [existing Test Realms](../playtesting/README.md#choose-a-realm) and normal inputs.
Label assisted starts, continuous flight, static inspections and network runs separately.
Add a deterministic development-only scenario only when an existing start cannot
reproduce a measured problem. Never change Main seeds or authority to stage a test.

| Realm or replay                                     | Exercise                                                                                                                                                                    | What must survive                                                                                                                                              |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Characters & Interiors · Hangar approach            | Warm for 9 s. Hold for 60 s. In the next 60 s engage docking, align, land, exit, stand for 1.5 s, reboard, take off and release the lease.                                  | Mark each transition. Inspect the first 6 s of docking, P-8 platform rim, paw contact, hull shadows, door edges and deck markings.                             |
| Asset Library · Architecture · Cities · Port Helios | Arrivals, Night, inspector hidden. Warm for 9 s, hold for 60 s, then hold W for 60 s. Record start and end coordinates and tile changes.                                    | Keep signs, window views, lighting, floor reflections where present and visible detail. Recheck the late walking cell changes and the full 16-block city view. |
| Landing & Docking and walking replays               | Use `docking-lab/hangar` and `surface` with authored docking. Run `hangar`, `excursions` and `wings`. Visit Haven and Rime as independent controls.                         | Approach clearance, cockpit and chase views, room shutter reversal, paid repair, boarding, on-foot lights, revisits and takeoff.                               |
| Cities & Weather                                    | Time `capital-lab/capital-flyover`. Inspect the intact and `capital-recovery` starts, active weather, dawn and blackout. Run `lighting`.                                    | District continuity, power circuits, traffic, Western Ridge, emergency guides, correct restored lots and a stable skyline.                                     |
| Planets & Terrain                                   | Compare `planetary-lab/high-orbit`, `entry` and `low`. Use authored descent, `forest-fast` boost and reversal, `terrain`, `planetary-course` and `field-walk` on Lyra.      | Horizon and water edges, terrain morphs, atmospheric entry, canopy coverage, body rotation, rebase and long-distance return.                                   |
| Flight Range                                        | Hold `flight-range/course` as an empty-space control and inspect `flight-range/inspection`. Switch camera and orbit the same hull.                                          | CPU floor, silhouette, highlights, paint, engine effects, cockpit instruments and HUD response.                                                                |
| Combat Arena                                        | Time `combat-arena/debris` with forward input and `arena` with five hostiles. Record live hostile counts, firing intervals and respawns.                                    | Equivalent encounter load, targeting and collisions, projectiles, exhaust, damage effects and remote hull detail.                                              |
| Hyperspace & Multiplayer                            | Time `transition-range/jump` with the authored route. Run `travel` through Solara → Vesper → Aether → Solara in both cameras. Check abort, reset, failed load and recovery. | First destination frame, full mask, correct sky depth, tunnel highlights, ring visibility and restored local exposure.                                         |
| Lifecycle and network                               | Run `smoke`, `lighting-lifetime`, `context-loss` and the isolated `lighting-network` replay.                                                                                | No abandoned contexts, caches, queries or workers. Match remote poses, visibility, power and docking from different cameras. Keep the control pool isolated.   |

### Replay commands

Follow the [browser setup](../playtesting/README.md#run-browser-playtests). Run the
server in its own terminal with the default Vite mode. Use distinct output directories
for each build, phase and trial. These commands exercise existing replays. Phase 1
adds the diagnostic exports described above.

```sh
npm run dev -- --host 127.0.0.1 --port 43170 --strictPort
```

```sh
url=http://127.0.0.1:43170
out=test-results/13.11/phase-1/before/run-1
EXPOSURE_SITE=solara npm run verify:realms -- "$url" exposure-benchmark "$out/solara"
EXPOSURE_SITE=helios npm run verify:realms -- "$url" exposure-benchmark "$out/helios"

# The general benchmark warms for 12 seconds and records one 60-second window.
BENCH_GRAPHICS=high BENCH_REALM=docking-lab BENCH_SCENARIO=hangar BENCH_ROUTE=authored \
  npm run verify:realms -- "$url" benchmark "$out/hangar-flight"
BENCH_GRAPHICS=high BENCH_REALM=capital-lab BENCH_SCENARIO=capital-flyover BENCH_ROUTE=authored \
  npm run verify:realms -- "$url" benchmark "$out/flyover"
BENCH_GRAPHICS=high BENCH_REALM=planetary-lab BENCH_SCENARIO=forest-fast BENCH_ROUTE=boost \
  npm run verify:realms -- "$url" benchmark "$out/forest"
BENCH_GRAPHICS=high BENCH_REALM=combat-arena BENCH_SCENARIO=arena BENCH_PATROL_COUNT=5 \
  npm run verify:realms -- "$url" benchmark "$out/patrol"
BENCH_GRAPHICS=high BENCH_REALM=transition-range BENCH_SCENARIO=jump BENCH_ROUTE=authored \
  npm run verify:realms -- "$url" benchmark "$out/jump"

# Run separately from the measured windows.
for suite in galaxy-lighting dynamic-shadows artificial-lighting indirect-lighting \
  atmosphere-exposure lighting hangar excursions wings terrain planetary-course \
  travel controls smoke lighting-lifetime context-loss
do
  npm run verify:realms -- "$url" "$suite" "$out/$suite" || exit 1
done
FIELD_BODY=Lyra npm run verify:realms -- "$url" field-walk "$out/lyra"
```

Use [the loopback procedure](../playtesting/README.md#multiplayer-isolation) with
`SERVER_TEST_REALMS=true`, a temporary database, two observers sharing a Test Realm
pool and a third client in a different pool. Verify mutual visibility, separation,
travel, docking and reconciliation. Test reconnect and lease retention separately
through the range's connection-drop control. Run `npm run test:integration`.
Keep the authority and protocol unchanged. Separate client rendering evidence from
server tick and load measurements.

## Visual acceptance

Treat a visible regression as a blocker at any frame rate. Reuse the
[13.10 matched views](../benchmarks/lighting-frame-times.md#matched-views) as framing
references. Capture fresh, lossless before and after images from the actual builds at
every phase. Keep the inspector hidden and store the camera pose, simulation tick,
lighting preset, weather, residency, exposure and drawing buffer with each image.

| Camera                                   | Inspect at native resolution                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| Solara Orbital · Three-quarter · Day     | Outer silhouette, ribs, underside, planet limb and cloud edges                             |
| Solara Orbital · Elevator arcade · Night | Warm spill, dark recesses, glass, lift travel and the view through the opening             |
| Solara Orbital · Landed P-8 · on foot    | Platform edge, ship and pilot contact shadows, markings, boarding prompt and paw placement |
| Port Helios · Grand Capital · Day        | Skyline, trees, water, apron clearance, tower trim and terminal lettering                  |
| Port Helios · Arrivals · Night           | Ceiling fixtures, floor light, window mullions, distant scenery, pilot and signs           |

1. Match the same world time and pose via authored starts and normal inputs. Verify
   the same selected preset, effective settings, shadow availability, lamp state,
   exposure and loaded assets. Do not reduce resolution, antialiasing, textures,
   shadow quality, atmosphere samples, weather, view distance, NPCs or traffic.
   Check Low, Medium, Ultra, Custom, Adaptive and reduced motion separately.
2. Repeat a baseline capture to quantify motion and streaming variability. Record
   absolute RGB differences, the fraction of channels changing by more than 8/255
   and crops of critical edges, windows and text. Flag mean differences above
   0.5/255 or more than 0.25% of channels over 8/255 for repeat and inspection on
   the five matched views. These proposed review thresholds reflect the earlier
   study. A small global difference never excuses a missing light or thin railing.
   Preserve unmasked originals and identify any moving regions separately.
3. Review aligned short sequences at normal speed and frame by frame across an
   opening, LOD reversal, rapid turn, rebase, blackout, takeoff and jump reveal.
   Check for one-frame holes, flashes, stale shadows, seams, silhouette shifts,
   doubled emission, flicker, exposure jumps and late interaction prompts. Check
   the isolated lighting layers to locate defects, then confirm the composite.
4. If a comparison fails, isolate the change, restore the last correct path, add
   a regression case and repeat the same route. If a target requires a visible
   compromise, leave it open and document the measured tradeoff.

## Release decision

- Run `npm run typecheck`, `npm run lint`, `npm run test` and `npm run build`.
  Include focused tests for diagnostics, projected bounds, LOD reversal, batching,
  stream cancellation and resource ownership. Record unrelated failures separately.
- Use default Vite for ten `lighting-lifetime` cycles. Include load cancellation,
  preset switches, resize, reset, forced context loss and return from a parked
  visit. Compare collected heaps with the unloaded control. Check every retired
  canvas, WebGL context, worker, query and manual allocation. Investigate retained
  objects or a rising trend before approval. Verify no new console errors or warnings.
- Save raw trials under `test-results/13.11/`. Publish the comparison and machine
  data in `docs/benchmarks/rendering-13.11.N.md` and the matching JSON. Put paired
  images and short sequences in `docs/verification/milestone-13.11/` by phase.
  Include before and after values, deltas, outliers, invalid trials, residual risks
  and a link to the previous control. Do not replace historical lighting evidence.
- Update the tracker only after the corresponding evidence is reviewed. Keep the
  milestone planned until work begins and in progress until all five phases pass.
  List any missed target, unsupported measurement or untested route explicitly.
  Keep a passing visual path available while investigating an overrun.

| Phase   | Evidence required to mark complete                                                                  | Status   |
| ------- | --------------------------------------------------------------------------------------------------- | -------- |
| 13.11.1 | Frozen controls, validated counters, stage profiles and ranked costs                                | Verified |
| 13.11.2 | Conservative visibility tests, door and caster sequences, measured savings                          | Verified |
| 13.11.3 | Projected error and overlap costs, matched detail and reversal captures                             | Verified |
| 13.11.4 | Net submission savings, stable selection and power, lifetime tests                                  | Verified |
| 13.11.5 | Final budgets, all routes and images, production smoke check, teardown and isolated network results | Partial  |
