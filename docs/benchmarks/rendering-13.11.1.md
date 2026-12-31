# 13.11.1 · Rendering diagnostics and GPU profiling

[Milestone](../milestones/milestone-13.11.md) · [Trial data](rendering-13.11.1.json) ·
[Run the profiler](../playtesting/README.md#profile-rendering-in-a-test-realm) ·
[Previous lighting study](lighting-frame-times.md)

**Follow-up.** The [AC verification](rendering-13.11.1-ac.md) closes the surface
baseline and documents the timer rejection. This initial study preserves the
original failures, ranked investigations and wider controls.

**Initial decision.** The counters agree at both sites and through a jump. Keep the rendering
path and High settings unchanged. Start with Solara alignment and the first shader use
on exit. Consistent 60 FPS and the broader performance review remain open. The timer
driver returned impossible elapsed totals, so absolute GPU cost is unknown.

## Paired minutes

Each cell reads before → after with tracing off. FPS uses measured duration. The
time columns, 1% lows, worst intervals and counts over 33.4 ms are medians of three
per-run values. Draws and triangles are independent maxima. The first set used fresh
browser sessions on both builds with the same interval sampler. The last column
includes auxiliary submissions. No images or profiles were taken in scoring windows.

| Route           |           FPS |    1% low FPS |      p50 ms |     p95 ms (delta) |     p99 ms (delta) | >33.4 ms |    Worst ms | Peak calls |    Peak triangles |
| --------------- | ------------: | ------------: | ----------: | -----------------: | -----------------: | -------: | ----------: | ---------: | ----------------: |
| Solara approach | 55.73 → 58.59 | 31.19 → 35.34 | 17.3 → 16.9 | 25.3 → 22.6 (-2.7) | 29.5 → 25.9 (-3.6) |    7 → 0 | 39.3 → 33.1 |  184 → 184 | 875,834 → 875,834 |
| Solara visit    | 58.45 → 58.14 | 24.65 → 22.64 | 16.7 → 16.8 | 23.7 → 23.3 (-0.4) | 28.1 → 35.4 (+7.3) |  28 → 36 | 74.3 → 71.2 |  185 → 185 | 875,226 → 875,226 |
| Helios hold     |       60 → 60 | 47.86 → 43.56 | 16.6 → 16.6 |   18.5 → 19 (+0.5) | 20.5 → 21.3 (+0.8) |    0 → 0 |   22 → 26.4 |  128 → 128 | 520,486 → 520,482 |
| Helios walk     |       60 → 60 | 43.86 → 40.05 | 16.7 → 16.6 | 19.1 → 21.7 (+2.6) | 21.6 → 24.1 (+2.5) |    0 → 0 | 25.1 → 26.5 |  128 → 128 | 520,486 → 520,486 |

The initial visit had eight more long intervals and p99 rose by 7.3 ms. Helios walking
p95 rose by 2.6 ms. Both triggered a complete repeat. Solara's first approach control
ran at 47.96 FPS with 165 long intervals. Another ran at 60 FPS with none. The slowest
second after the change delivered 37 frames during a visit. The longest interval was
73.2 ms, with a maximum run of two consecutive intervals over 33.4 ms.

### Repeat on battery

| Route           |           FPS |    1% low FPS |      p50 ms |     p95 ms (delta) |     p99 ms (delta) | >33.4 ms |    Worst ms | Peak calls |    Peak triangles |
| --------------- | ------------: | ------------: | ----------: | -----------------: | -----------------: | -------: | ----------: | ---------: | ----------------: |
| Solara approach | 53.21 → 57.07 | 30.95 → 32.59 | 18.5 → 16.9 | 26.3 → 23.4 (-2.9) | 29.8 → 27.6 (-2.2) |    8 → 8 | 38.7 → 39.2 |  184 → 184 | 875,834 → 875,834 |
| Solara visit    |  55.06 → 56.2 | 18.14 → 21.85 | 16.9 → 16.8 | 28.4 → 25.8 (-2.6) | 47.2 → 38.1 (-9.1) | 101 → 62 | 96.2 → 74.7 |  184 → 185 | 875,218 → 875,226 |
| Helios hold     |    59.89 → 60 | 42.32 → 51.34 | 16.6 → 16.7 | 19.4 → 18.4 (-1.0) | 21.7 → 19.1 (-2.6) |    1 → 0 |   35 → 20.1 |  128 → 128 | 520,482 → 520,482 |
| Helios walk     |       60 → 60 | 49.07 → 50.36 | 16.6 → 16.6 | 18.2 → 18.5 (+0.3) | 19.3 → 19.4 (+0.1) |    0 → 0 | 22.9 → 21.1 |  128 → 128 | 520,486 → 520,486 |

The Solara p99 increase reversed and the walking p95 difference narrowed to 0.3 ms.
This does not establish a speedup or rule out a regression. The fifth Helios walk after
the change averaged 30.55 FPS with 804 intervals over 33.4 ms. Its worst second
delivered 21 frames. Both other walks in that set ran at 60 FPS. The fourth Solara
control visit hit 112.1 ms. The repeated visit peak differed by one call and eight
triangles, within the original range. All trials remain in the JSON. Do not combine
power conditions or use the repeats to replace the first comparison.

### Where the delays occur

Stage counts use the lab readout at the beginning of each callback interval. Two
seated periods can share a label. The last row overlaps alignment. Each slash
separates trials. The trace uses live lease and pilot state for closer attribution.

| Phase             | Long intervals in visits 1–3 before |        After | Visits 4–6 before |        After |
| ----------------- | ----------------------------------: | -----------: | ----------------: | -----------: |
| none/seated       |                           3 / 6 / 3 |   2 / 3 / 22 |        15 / 2 / 2 |   35 / 2 / 2 |
| aligning/seated   |                        22 / 35 / 18 | 17 / 30 / 35 |     147 / 80 / 51 | 24 / 44 / 16 |
| final/seated      |                           0 / 8 / 0 |    0 / 0 / 0 |      30 / 10 / 12 |   0 / 10 / 0 |
| landing/seated    |                           0 / 0 / 0 |    0 / 0 / 0 |         4 / 0 / 0 |    0 / 0 / 0 |
| landed/seated     |                           1 / 1 / 1 |    1 / 1 / 1 |         1 / 1 / 1 |    1 / 1 / 1 |
| landed/exiting    |                           1 / 7 / 1 |    2 / 1 / 1 |         8 / 4 / 4 |    1 / 2 / 1 |
| landed/walking    |                           0 / 5 / 1 |    1 / 0 / 1 |         0 / 0 / 1 |    0 / 1 / 0 |
| landed/entering   |                          1 / 22 / 1 |    1 / 1 / 1 |        17 / 4 / 9 |    1 / 3 / 1 |
| taking-off/seated |                          0 / 13 / 0 |    0 / 0 / 0 |         5 / 0 / 0 |    0 / 0 / 0 |
| 2–4 seconds       |                        19 / 18 / 14 | 15 / 20 / 18 |      36 / 23 / 20 | 21 / 18 / 14 |

## Ranked investigations

Ranked by repeated missed refreshes, then the worst observed CPU work. Loop time
starts immediately before session advance and ends on return from the main render.
It excludes unrelated browser work, composition and presentation to the display.
Times below use the pass run unless specified. The timing scopes overlap.

| Rank | Stage                            | Measured evidence                                                                                                                                                                                                        | Owner and next test                                                                                                                                                                                                      |
| ---: | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
|    1 | Solara alignment                 | 15, 20 and 18 long intervals in seconds 2–4 after the change. In the pass trace those two seconds had 95 renders, loop p95 4.3 ms, max 4.8 ms, submission p95 2.7 ms. Station geometry averaged 566,697 triangles there. | Station and visibility renderers. Replay the same approach with conservative rejection counters. Inspect both sides of the opening and compare submitted ranges, coverage and delivery. GPU saturation remains unproven. |
|    2 | Exiting the seat                 | The worst exit render took 56.3 ms, including 55.0 ms in submission with compile and link markers. The corresponding whole-frame and CPU runs spent 52.0 and 66.9 ms in submission.                                      | Flight and material owners. Identify the first visible variant at the lift, compare first exit with re-entry and test preparation while parked. Attribute only the enclosing call until the driver cost is isolated.     |
|    3 | Touchdown and transition to exit | Landing itself had 49 renders and loop p95 3.9 ms. Each unprofiled visit had one long interval in the landed/seated buckets. The CPU run recorded 33.9 ms in submission at the exit transition.                          | Boarding and fleet. Compare the live transition, checkpoint, asset readiness and shader events with a warm return. Keep leases and save timing fixed.                                                                    |
|    4 | Helios walking                   | 3,601 renders, loop p95 3.8 ms and submission p95 2.1 ms. Frame 4313 submitted 520,486 triangles, including 201,682 city, 95,632 characters and 75,592 station. Delivery varied across repeats.                          | City and character renderers. Replay Arrivals to x > 70, check windows and pedestrian visibility across cell changes, then compare first and last seconds on stable power.                                               |
|    5 | Reboarding                       | 182 renders, loop p95 4.6 ms, maximum 6.2 ms. Each initial after run had one long interval while entering.                                                                                                               | Boarding and animation. Trace the seat handoff and following checkpoint on a second visit.                                                                                                                               |
|    6 | Takeoff                          | 239 renders, loop p95 3.4 ms, submission p95 2.3 ms. No long takeoff intervals in the six after runs.                                                                                                                    | Flight and streaming. Keep departure as a control, including pad release and the return to chase flight.                                                                                                                 |

Solara pass frame 4284 had 184 calls and 865,246 triangles. Its station group
contributed 50 calls and 570,244 triangles, city 26 and 97,928, and the star map
6 and 27,524. These are simultaneous counts. Group membership measures submitted
geometry, not pixel cost. Visibility counts cover terrain candidates. Pending counts
cover generation jobs. A Chrome CPU sampling run recorded 122 GC samples during the
visit, one in seconds 2–4, with approximately 88 ms clock uncertainty. This cannot
identify a particular pause.

## Profiling overhead and timer integrity

These are separate single diagnostic minutes. Each pair is FPS / p95 callback ms.
Compare against the first after medians for scale. Run-to-run variance and a power
change prevent an isolated estimate of profiler overhead.

| Route           |          Off | Whole render |     Per pass | CPU plus Chrome sampler | Whole / pass records |
| --------------- | -----------: | -----------: | -----------: | ----------------------: | -------------------: |
| Solara approach | 58.59 / 22.6 | 53.73 / 27.8 | 59.49 / 22.7 |            52.36 / 27.1 |        3,224 / 3,570 |
| Solara visit    | 58.14 / 23.3 | 52.82 / 30.2 | 58.60 / 22.4 |            52.97 / 32.2 |        3,170 / 3,517 |
| Helios hold     |    60 / 19.0 | 55.06 / 27.0 |    60 / 18.3 |                       — |        3,304 / 3,601 |
| Helios walk     |    60 / 21.7 | 53.36 / 28.5 |    60 / 18.3 |                       — |        3,202 / 3,601 |

All 33,511 profiled site frames, including 6,322 CPU-only records, matched their
group, pass and completed-frame totals with consecutive IDs. Each expected GPU scope
had a reading in the GPU runs. No disjoints, skips or drops were reported. Queue
totals include warm-up and queries still in flight beyond each window.

**Discard the absolute GPU readings on this backend.** The four 60-second
whole-render samples summed to 103.0, 82.7, 99.9 and 95.4 seconds in table order.
Even the separate Solara pass queries summed to 75.0 and 65.2 seconds by collection
at about 60.3 seconds. A new wall-time check flags this failure even when WebGL reports
no disjoint event. The whole-render runs predate that check, so the data retains their
frame span and raw sums. A smaller sum at Helios cannot establish calibration. Retry
on an independent GPU backend before spending a GPU millisecond budget.

The first jump profile disagreed on 937 frames. Three resets its statistics after
rendering the built-in player shadow. Counting that delta separately recovered up
to 18 calls and 10,344 triangles. The repeat matched on all 3,583 frames with no
missing query scopes. The 512² player map is included in the main elapsed query.
The separate star, cloud and tunnel renders keep their own scopes.

## Matched views

Each link opens an original lossless browser screenshot. Both builds used High,
the same authored bookmark or exit pose, 1920 × 1080 CSS and DPR 1.5. The inspector
was hidden. Columns show mean absolute RGB channel change in 8-bit levels and
percentage of channels changing by more than eight levels. The middle comparison
measures motion and streaming between two captures of the original build.

| View                            | Original                                                              | Diagnostics build                                                   |     First pair | Baseline repeat |    Repeat pair |
| ------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------: | --------------: | -------------: |
| Solara · Three-quarter, Day     | [Before](../verification/milestone-13.11/13.11.1/solara-before.png)   | [After](../verification/milestone-13.11/13.11.1/solara-after.png)   | 0.181 / 0.053% |  0.212 / 0.073% | 0.010 / 0.002% |
| Solara · Elevator arcade, Night | [Before](../verification/milestone-13.11/13.11.1/gallery-before.png)  | [After](../verification/milestone-13.11/13.11.1/gallery-after.png)  | 0.041 / 0.048% |  0.152 / 0.162% | 0.149 / 0.158% |
| Solara · P-8 on foot            | [Before](../verification/milestone-13.11/13.11.1/pad-before.png)      | [After](../verification/milestone-13.11/13.11.1/pad-after.png)      | 0.001 / 0.003% |  0.013 / 0.036% | 0.009 / 0.020% |
| Helios · Grand Capital, Day     | [Before](../verification/milestone-13.11/13.11.1/helios-before.png)   | [After](../verification/milestone-13.11/13.11.1/helios-after.png)   | 0.491 / 0.315% |  0.393 / 0.166% | 0.356 / 0.169% |
| Helios · Arrivals, Night        | [Before](../verification/milestone-13.11/13.11.1/arrivals-before.png) | [After](../verification/milestone-13.11/13.11.1/arrivals-after.png) | 0.063 / 0.145% |  0.071 / 0.165% | 0.043 / 0.108% |

The first daylight Helios comparison exceeded the 0.25% review threshold.
Differences concentrated in the sky and changing apron lights. Compare the
[second original](../verification/milestone-13.11/13.11.1/helios-repeat.png) and
[second after](../verification/milestone-13.11/13.11.1/helios-after-repeat.png).
Both showed 16 blocks. Native crops showed stable terminal lettering, glazing,
apron lines, station ribs and paw contact. No visible loss of detail was identified.
These are real-time captures from the same starts. Cloud and animation ticks can differ.
The captures do not certify every transition in motion.

## Reproduction and limits

- Apple M2 Pro, macOS 26.6.2, Chrome 159.0.8154.113 headless, ANGLE Metal,
  60 Hz target, default development Vite. Separate loopback snapshots of
  `26b4a58` plus existing local changes isolated the comparison from concurrent
  story work. The JSON records hashes for the original source, first scoring
  build and final diagnostic source. Additional labels, timer checks and the
  tunnel counter correction landed during verification. The disabled-trace
  repeat includes those follow-ups. No renderer quality or gameplay tuning changed.
- Use the [replay commands](../milestones/milestone-13.11.md#replay-commands)
  with separate output directories and fresh contexts. Both builds used the
  extended interval sampler. The harness gained route assertions, launch timing
  and Main storage checks during the first series. Earlier runs were checked
  offline for stage order, measurements and route completion. The recorded script
  hashes describe the final runner.
- Warm for 9 seconds. Hold the Characters Hangar approach for 60 seconds at
  2880 × 1620, then dock, exit, stand 1.5 seconds, reboard, take off and release
  the lease during the next 60 seconds. In Asset Library use Architecture → Cities →
  Port Helios → Arrivals at Night with the inspector hidden and 2784 × 1620
  drawing buffer. Hold for 60 seconds, then walk with W for 60 seconds from
  x = 19.8 to beyond x = 70. These are assisted starts followed by regular inputs.
- Each of 48 unprofiled minutes completed and passed interval validation. The
  1% low uses the mean duration of the slowest 1% rounded up to whole samples.
  Percentiles use nearest rank. No primary trial reported missing required scenery
  or worker failures. Peak tracked planetary allocation was 31.59 MiB. This does
  not bound total driver or JS memory. Cold repeat median readiness was 3.27 → 3.09 s
  for Hangar approach and 4.20 → 4.21 s for Helios. The latter includes navigation
  to a new page and waiting for city detail. Browser and OS caches were not purged.
- The system was on AC at 23:37 CET on 28 December 2026 and on battery by 23:52.
  The exact transition within that range is unknown. The repeat series ran on
  battery. Other desktop work, including a typecheck during the first Helios
  control, was not isolated. Treat this as a local diagnostic baseline.
  Raw intervals, traces, Chrome samples and extra captures stay under
  `test-results/13.11/phase-1/`. The JSON preserves trial summaries, slow windows,
  stage attribution, missing samples, same-frame peaks and worst render records.

## Wider Test Realm controls

These are the initial controls for future changes. Each row uses three valid
unprofiled High minutes with a 12-second warm-up on AC, the same desktop and
2880 × 1620 buffer. The flight recorder measures Fiber frame deltas. Compare
within a route. The two Landing & Docking starts differ from the Characters visit and
the Asset Library walk. Missing is the peak count of missing requested scenery entries.

| Scenario           |   FPS | 1% low | p95 / p99 ms | >33.4 ms | Calls | Triangles | Missing |
| ------------------ | ----: | -----: | -----------: | -------: | ----: | --------: | ------: |
| Flight course      |    60 |  54.52 |  17.5 / 17.7 |        0 |    47 |    12,554 |       0 |
| Hull inspection    |    60 |  53.74 |  17.5 / 18.0 |        0 |    47 |    12,554 |       0 |
| Capital flyover    | 59.77 |  39.48 |  17.4 / 19.5 |        3 |   184 |   478,934 |       7 |
| Orbital hangar     | 56.42 |  21.84 |  21.2 / 36.7 |       53 |   181 |   807,752 |       0 |
| Five-hostile arena | 59.94 |  47.26 |  17.4 / 17.7 |        3 |    82 |    60,292 |       0 |
| Debris forward     |    60 |   54.1 |  17.5 / 17.7 |        0 |    62 |    23,166 |       0 |
| Authored jump      | 59.67 |   31.9 |  17.4 / 17.7 |       10 |    69 |   151,730 |       0 |
| High orbit         | 59.99 |  53.48 |  17.4 / 17.7 |        1 |    37 |    45,706 |       0 |
| Entry              | 59.97 |  40.54 |  17.4 / 19.8 |        1 |   128 |   265,802 |      18 |
| Low flight         | 59.97 |  53.76 |  17.4 / 17.6 |        1 |   120 |   185,512 |       1 |
| Forest boost       | 59.95 |  50.31 |  17.5 / 17.7 |        1 |   125 |   298,476 |       7 |

No control met the 16.7 ms p95 target. Worker failures were zero, but transient
scenery misses remain in four routes. A missing request does not establish a
visible hole. Check replacement coverage against the selected tiles before
changing streaming. The capital flyover ranged from 42.56 FPS on the first
run to nearly 60 FPS. The JSON keeps individual timings and peaks.

### Surface docking is a reproducible failure

Landing & Docking's separate `surface` replay landed in every attempt.
The four after captures reached 381.8, 315.3, 333.8 and 313.0 ms. The original
build reached 306.4 ms. All exceeded the 250 ms gap limit and are excluded from
the valid table. Keep this failure visible until the route yields three valid
minutes. In the CPU diagnostic replay, frame 841 started 1.216 s into alignment
with all 16 blocks loaded. The next frame started 309.7 ms later. The React
Profiler reported 305.1 ms of committed render work between frames while submission
on 841 took 2.1 ms. The next frame submitted for 17.6 ms and included shader
markers. Inspect the FlightWorld subtree's first docking update with a component
trace. The exact component and cause remain unknown.

### Controlled lighting checks

With the Asset Library inspector hidden, the Lighting view on Final and no profiler,
sample six seconds per switch in on/off/off/on order. Allow 2.3 seconds after
each change. These are exploratory frame-delivery estimates, outside the scores.

- Solara's daylight Elevator arcade had 12 casters. Local shadows on delivered
  46.03 and 46.67 FPS. Off delivered 47.68 and 47.47 FPS. The mean p95 difference
  was 0.9 ms. The exterior three-quarter view had no active casters, so it could
  not isolate this work.
- Helios Arrivals at night stayed near 60 FPS with six fixture slots and with
  zero. On p95 was 18.1 and 18.7 ms. Off p95 was 18.4 and 18.7 ms. The refresh
  ceiling limits this comparison. Keep the fixtures enabled in normal play.

## Verification record

- The isolated build passed 3,018 tests, including the diagnostic cases. The
  separate integration run passed 18 tests. The live checkout passed typecheck,
  the nine focused diagnostics tests and a production build. Production preview
  ignored the profile URL, exposed only Main and loaded no flight assets on
  emulated phone or tablet. Repository lint reported unrelated story and
  structure document formatting and import ordering in `eclipseDome.ts`.
- At 1366 × 768, a separate browser probe counted 515 WebGL queries created
  and 515 deleted across two whole-render and two pass-profile launches. Main
  and two unprofiled Flight Range launches created zero. All nine returns
  removed the canvas. A forced-loss test and ten unprofiled lifetime cycles
  passed. The latter retired 41 of 41 contexts. Collected heap grew from
  38.0 to 41.9 MiB. The retained renderer, lighting and rig counts matched
  the unloaded control. Check a longer soak before claiming stable heap use.
  Both forced-loss replays logged a Three WebGL context-loss extension warning.
- The isolated loopback lighting-network replay passed with two pilots in one
  pool and one control elsewhere. It reached Vesper with a landed ship and
  100 hull. No claim about server capacity follows from this check.
- All five lighting phases, night lighting, hangar, excursions, terrain, controls,
  travel and the Lyra field walk passed. The planetary course sampled river mist,
  barrier islands and planetary stress for 14 seconds per route. The lifetime
  replay covered Low, Ultra, Custom, Adaptive and High with a resize. A separate
  fixed Medium comparison and a complete motion sequence review remain open.
- The launcher smoke replay stopped on both snapshots when the browser could
  not decode the missing `/assets/realms/story-lab.webp`. A separate scratch
  replay substituting the character thumbnail stopped at the Next realm button.
  The project assets and launcher were left untouched.
- Haven passed in the full wings replay. The Rime leg initially timed out twice
  because the replay expected Socket where the authored workshop offers antenna
  notes. After correcting that expectation, the Rime and Helios legs passed
  separately, including emergency lighting, power restoration and room revisit.

**Gate at the time of this study.** Keep Phase 13.11.1 implemented with baseline acceptance open.
Establish three valid surface-docking runs after isolating the React update,
repeat the primary comparison on stable AC power and validate timer accuracy
independently. The 60 FPS target remains open.
