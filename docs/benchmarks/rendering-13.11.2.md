# 13.11.2 · Visibility and occlusion on AC power

[Phase plan](../milestones/milestone-13.11.md#13112--visibility-and-occlusion) ·
[Trial data](rendering-13.11.2.json) · [Previous accepted results](rendering-13.11.1-ac.md)

The camera submitted **54% fewer triangles** during the median profiled Solara
visit frame and **22% fewer** in Helios Arrivals. The Solara approach still
shows almost the entire station. Its peak barely changed. No scored route added
draw calls at peak. Average frame rates were largely unchanged. The six-pair
surface test still has a higher median count of long intervals than the fresh
control, so the performance review remains open.

## Fixed High, before → after

These are unprofiled one-minute Test Realm runs. Each column uses the median
of per-run statistics except worst interval, peak calls, triangles and tracked
visual memory, which use the largest observation on each build. Counts are per
minute. Ready time is the last launch or scenario reset, shared by the two
minutes of a site visit. Fractions in counts come from even-sized sets.

| Test Realm route |             FPS |          1% low |       p50 ms |        p95 ms |       p99 ms |    >33.4 ms |    Worst ms | Peak calls |    Peak triangles |
| ---------------- | --------------: | --------------: | -----------: | ------------: | -----------: | ----------: | ----------: | ---------: | ----------------: |
| Solara approach  |      60 → 60.01 |   40.06 → 40.88 |  16.7 → 16.7 |   22.5 → 22.3 |  24.1 → 23.9 |       0 → 0 | 61.4 → 32.3 |  184 → 184 | 875,834 → 875,562 |
| Solara visit     |   58.66 → 58.71 |   25.99 → 25.84 |  16.7 → 16.7 |     23.2 → 23 |  27.2 → 27.9 |     26 → 25 | 75.6 → 75.2 |  185 → 184 | 875,230 → 874,946 |
| Helios Arrivals  |         60 → 60 |    47.14 → 48.2 |  16.6 → 16.6 |     18 → 18.2 |  20.3 → 19.8 |       0 → 0 | 23.8 → 30.8 |  128 → 127 | 520,482 → 406,976 |
| Helios walk      |         60 → 60 |   45.64 → 43.51 |  16.6 → 16.6 |   19.3 → 19.6 |    21.3 → 22 |       0 → 0 | 24.5 → 36.6 |  128 → 127 | 520,486 → 409,512 |
| Surface docking  | 48.965 → 48.765 | 23.855 → 22.945 | 20.5 → 20.75 | 23.55 → 22.85 | 38.95 → 39.9 | 89.5 → 95.0 | 88.3 → 91.5 |  200 → 200 | 557,244 → 503,474 |
| Capital flyover  |   59.95 → 59.97 |   44.75 → 49.01 |  16.7 → 16.7 |   17.6 → 17.5 |  20.1 → 18.7 |       1 → 1 | 53.4 → 51.7 |  184 → 184 | 479,866 → 477,446 |
| Flight Range     |         60 → 60 |   53.98 → 54.24 |  16.7 → 16.6 |   17.5 → 17.5 |    18 → 17.7 |       0 → 0 | 34.4 → 33.4 |    47 → 47 |   12,554 → 12,554 |

| Route           |          Ready ms | Δ FPS | Δ p95 ms | Δ p99 ms |          >16.7 ms |            >20 ms | Δ peak triangles | Peak visual MiB |
| --------------- | ----------------: | ----: | -------: | -------: | ----------------: | ----------------: | ---------------: | --------------: |
| Solara approach |     3,103 → 3,243 | +0.01 |     -0.2 |     -0.2 |     1,843 → 1,809 |         570 → 568 |             -272 |   29.59 → 29.59 |
| Solara visit    |     3,103 → 3,243 | +0.05 |     -0.2 |     +0.7 |     1,818 → 1,766 |         667 → 625 |             -284 |   31.59 → 31.59 |
| Helios Arrivals |     4,131 → 4,143 |     0 |     +0.2 |     -0.5 |     1,715 → 1,754 |           39 → 34 |         -113,506 |   25.02 → 25.02 |
| Helios walk     |     4,131 → 4,143 |     0 |     +0.3 |     +0.7 |     1,730 → 1,757 |         120 → 139 |         -110,974 |   25.30 → 25.30 |
| Surface docking | 2,575.5 → 2,674.0 |  -0.2 |     -0.7 |    +0.95 | 2,586.5 → 2,597.5 | 1,977.5 → 2,067.5 |          -53,770 |   26.90 → 26.90 |
| Capital flyover |     2,514 → 2,574 | +0.02 |     -0.1 |     -1.4 |     1,763 → 1,756 |            36 → 8 |           -2,420 |   27.27 → 27.34 |
| Flight Range    |         864 → 866 |     0 |        0 |     -0.3 |     1,744 → 1,730 |             2 → 2 |                0 |     3.00 → 3.00 |

Solara started in the hangar approach scenario. The first minute held position.
The next engaged docking, walked on the pad, boarded and departed. Median
alignment lasted 11.59 seconds on both builds, with p95 23.0 → 22.9 ms and
20 → 19 long intervals. The short on-foot segment had p95 19.8 → 20.0 ms.
Takeoff had p95 23.2 → 23.0 ms. Helios started at Arrivals at night, held
position for the first minute and walked for the second. Its first updated
walk dipped to 58.77 FPS with two long frames. Both subsequent walks held 60.
These are assisted starts with real inputs. No route simulates an entire journey
from orbit to the terminal.

### Surface docking and outliers

The initial implementation repacked buffers too often. Its first three pairs
measured 48.79 → 46.46 FPS, p95 23.6 → 33.6 ms and 92 → 140 long intervals.
Solara visits also rose from 27 to 32 long intervals. The first implementation
is retained under `firstIteration` in the data. The revision reuses unchanged
camera buffers, avoids packing direct star casters and includes dense street
and bridge geometry. The following comparisons use only that revision.

| Three-pair set       |      p95 ms |      p99 ms | Long intervals per run, before | Long intervals per run, after |
| -------------------- | ----------: | ----------: | ------------------------------ | ----------------------------- |
| First                | 24.6 → 23.4 | 35.2 → 39.9 | 37, 86, 34                     | 100, 81, 95                   |
| Reverse-order repeat | 22.3 → 22.7 | 39.7 → 40.3 | 97, 104, 93                    | 100, 91, 95                   |

The first set missed the tail-latency check. The repeat passed it with
97 → 95 long intervals. Across all six pairs the observed change is +5.5 per
minute. The prior accepted AC series had 95.5 long intervals, p95 22.3 ms
and p99 39.05 ms. The change from that historical count is small. A consistent
reduction in slow frames has not been demonstrated. All twelve current
approaches landed and no interval exceeded 250 ms.

In separate frame traces, 72 of 76 baseline gaps over 33.4 ms and 79 of 82
updated gaps followed an alignment or final approach frame. Median CPU render
time immediately before these gaps was 2.9 → 2.7 ms. The visibility test cost
at most 0.4 ms in the updated surface trace. Investigate queue depth during
the approach before attributing these gaps to one pass. The surface trace
still saw missing scenery on 64 → 62 frames. The peak reported missing count
remained two on approach and fell from seven to six in the capital flyover.
Both remain above the zero-miss target.

### Isolating camera rejection

A separate three-pair check ran the updated code both ways. The reference
used `?viewCulling=reference` and the normal run used the default path. All six
runs landed and all 126 power samples reported AC. The comparison remains
separate from the six pairs above under `sameBuildSurface`.

| Surface route    |   FPS | 1% low | p95 ms | p99 ms | Long intervals | Peak triangles |
| ---------------- | ----: | -----: | -----: | -----: | -------------- | -------------: |
| Full geometry    | 48.70 |  23.07 |   23.4 |   40.0 | 89, 88, 101    |        557,292 |
| Camera rejection | 48.75 |  23.21 |   22.7 |   39.9 | 78, 93, 95     |        503,422 |

The long-interval median rose from 89 to 93 even though the total fell from
278 to 266. Individual pairs changed in both directions. The additional runs
confirm lower submission cost in triangles, with no reliable speedup.

## What the camera skipped

Separate frame profiles, medians unless marked p95. The test counts refer to
individual 192-triangle blocks, instances or a whole batch behind the ocean.
The rejection count includes only omitted work. The actual calls and triangles
include all passes. Differences between runs need not equal a median within
one run because camera and streaming boundaries move.

| View                 | Bounds rejected / tested |     Calls |         Triangles | Triangles avoided in updated frame | Visibility CPU p95 ms |
| -------------------- | -----------------------: | --------: | ----------------: | ---------------------------------: | --------------------: |
| Solara exterior hold |                2 / 4,345 | 181 → 181 | 874,372 → 874,108 |                                272 |                   0.4 |
| Solara visit         |            1,770 / 3,823 | 158 → 151 | 718,264 → 331,288 |                            387,192 |                   0.7 |
| Aligning             |            1,406 / 4,345 | 162 → 160 | 808,508 → 491,116 |                            317,004 |                   0.8 |
| Pad on foot          |            1,279 / 2,292 |   73 → 73 | 613,194 → 335,930 |                            277,264 |                   0.4 |
| Taking off           |            1,770 / 4,345 | 134 → 130 | 797,376 → 395,128 |                            387,192 |                   0.6 |
| Arrivals hold        |            1,549 / 2,108 | 128 → 127 | 520,358 → 406,852 |                            113,506 |                   0.4 |
| Arrivals walk        |            1,519 / 2,109 | 123 → 122 | 495,360 → 388,528 |                            110,230 |                   0.4 |
| Surface docking      |              540 / 2,134 | 173 → 173 | 478,248 → 431,904 |                             46,320 |                   0.3 |

Solara's median star submissions remained 22,604 triangles on approach
and 35,956 during the visit. Arrivals rejected a median 1,511 instances or
blocks outside the frustum, 34 behind the floor and four above the ceiling.
The ocean test had a median of zero rejections here. Doors, transparent
panels and shutters never occlude other batches. The floor, ceiling and
pad tests require complete coverage by one live opaque surface. See the
[ownership rules](../architecture.md#camera-visibility-for-architecture)
and [reference overlay](../playtesting/README.md#profile-rendering-in-a-test-realm).

### GPU timing and CPU costs

Chrome returned physically inconsistent elapsed times on every trace. The
profiler discarded them. **No valid GPU durations were recorded. GPU time saved is
unknown.** A fence records the delay to a later successful nonblocking poll,
including queueing and browser scheduling. It cannot measure shader duration.
All ten traces had continuous frame IDs and zero draw-accounting discrepancies.

| Route           | Profiled frames | CPU render loop p95 ms | Fence observation p95 ms |
| --------------- | --------------: | ---------------------: | -----------------------: |
| Solara hold     |   3,601 → 3,601 |              3.5 → 3.7 |              31.5 → 31.5 |
| Solara visit    |   3,526 → 3,527 |              3.5 → 3.8 |             101.1 → 99.3 |
| Helios hold     |   3,601 → 3,601 |              3.4 → 4.2 |              16.0 → 31.5 |
| Helios walk     |   3,526 → 3,601 |              3.6 → 4.3 |              99.2 → 31.7 |
| Surface docking |   2,953 → 2,994 |              4.3 → 4.3 |            123.2 → 120.7 |

## Matched captures

Each link opens an original 2880 × 1620 PNG. The Asset Library images use the
same authored camera, preset and lighting. P-8 uses the landed character start
and the same disembark action. These full-width views differ from the timed
Arrivals viewport. Differences are absolute 8-bit RGB channel values across the
whole image. The final column compares the baseline against a second baseline.

| View                    | Before                                                                | After                                                               |         Triangles | Mean / 255 | Channels over 8 | Baseline repeat mean / over 8 |
| ----------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------: | ---------: | --------------: | ----------------------------: |
| Solara Orbital · day    | [Before](../verification/milestone-13.11/13.11.2/solara-before.png)   | [After](../verification/milestone-13.11/13.11.2/solara-after.png)   | 660,346 → 660,346 |     0.1864 |         0.0581% |              0.1841 / 0.0760% |
| Elevator arcade · night | [Before](../verification/milestone-13.11/13.11.2/gallery-before.png)  | [After](../verification/milestone-13.11/13.11.2/gallery-after.png)  | 674,762 → 497,570 |     0.0264 |         0.0291% |              0.0527 / 0.0786% |
| P-8 · on foot           | [Before](../verification/milestone-13.11/13.11.2/pad-before.png)      | [After](../verification/milestone-13.11/13.11.2/pad-after.png)      | 643,170 → 361,758 |     0.0146 |         0.0454% |              0.0286 / 0.0860% |
| Port Helios · day       | [Before](../verification/milestone-13.11/13.11.2/helios-before.png)   | [After](../verification/milestone-13.11/13.11.2/helios-after.png)   | 631,482 → 584,440 |     0.3954 |         0.1839% |              0.2497 / 0.0514% |
| Arrivals · night        | [Before](../verification/milestone-13.11/13.11.2/arrivals-before.png) | [After](../verification/milestone-13.11/13.11.2/arrivals-after.png) | 520,126 → 406,620 |     0.0100 |         0.0093% |              0.1223 / 0.2396% |

Both comparisons for each of the five views stayed below 0.5 mean and 0.25%
of channels over 8. The largest primary difference was the capital skyline,
with 97.3% of the larger changes in the upper half. Compare the
[second baseline](../verification/milestone-13.11/13.11.2/helios-repeat.png)
and [second updated capture](../verification/milestone-13.11/13.11.2/helios-after-repeat.png).
The earlier implementation's repeat exceeded the threshold in the moving sky,
including a similar change between its two baselines. Its measurements remain
in the data. The latest review found no missing ribs, signs, window supports,
contact shadows or deck edges.

The four inspection pairs matched at 135 terrain leaves, a 1024² star map,
14 cloud steps and zero missing items or worker failures. The capital and
Arrivals both had 16 city blocks. The two daylight views used exposure 1.
The arcade and Arrivals retained six fixtures with exposure 1.278 and 1.19
respectively. Both P-8 captures retained six fixtures and 35,956 shadow triangles.

The [Solara](../verification/milestone-13.11/13.11.2/solara-overlay.png)
and [Helios](../verification/milestone-13.11/13.11.2/helios-overlay.png)
explanation panels can be switched to full geometry without a restart.
At the parked ship that restored 347,596 triangles. In Arrivals it restored
109,902 triangles.

### Crossing the openings

Baseline on the left, updated on the right. Clips sample real keyboard
replays at 1366 × 768. They use the closest captured frame at 8 Hz relative
to the start of each movement. Small clock and camera differences remain.
These samples can reveal a missing wall or a late door, but cannot rule out
a defect between samples.

- Solara Orbital · [Fly in](../verification/milestone-13.11/13.11.2/bay-in.mp4)
  and [take off](../verification/milestone-13.11/13.11.2/bay-out.mp4).
  Both docked and released the lease on departure.
- Port Helios · [Enter the clinic](../verification/milestone-13.11/13.11.2/clinic-in.mp4)
  and [return to the gallery](../verification/milestone-13.11/13.11.2/clinic-out.mp4).
  The emergency-lit doorway opened fully and closed again. Both routes crossed
  the same threshold from −93.9 to −102.1 m and back from −105.3 to −94.1 m.

All sampled crossings reported zero missing items and worker failures.
The unmodified `helios-emergency` wings replay also passed restoration,
room retirement, revisit and return to the ship.

## Reproduction and limits

- Apple M2 Pro, macOS 26.6.2, headless Chrome 159.0.8154.113 using ANGLE
  Metal. All 1,100 power samples across 36 scored launches and six separate
  profile launches reported AC, at most five seconds apart. The scored
  launches account for 918 of those checks and 48 measured minutes.
- Two frozen working trees based on `26b4a58` plus local work. The JSON
  records source hashes. Use the same dependencies and default development
  Vite for both. Run fresh isolated Test Realm contexts serially in alternating
  build order. Keep overlays, profiling, capture, other clients and builds
  outside the scored runs. The 1920 × 1080 CSS viewport at DPR 1.5 produced
  2880 × 1620 buffers except timed Arrivals at 2784 × 1620. Both builds used
  the same High settings, antialiasing and view distance.
- Use the [profile commands](../playtesting/README.md#profile-rendering-in-a-test-realm)
  with `EXPOSURE_SITE=solara` and `helios` for the two 60-second segments after
  nine seconds of warm-up. For the other three routes use `benchmark` with
  `BENCH_GRAPHICS=high` and twelve seconds of warm-up. Select `docking-lab/surface`
  and `capital-lab/capital-flyover` with the authored route and
  `flight-range/course` stationary. Add `RENDER_PROFILE=frame` only for separate
  traces. Preserve all trials, including slow ones.
- Local reports, traces, power logs, sequences and frozen sources are under
  `test-results/13.11/visibility/`. The published JSON keeps trial counts,
  settings, stage boundaries and distributions. Memory above is the existing
  visual allocation counter. It excludes CPU scratch arrays and driver storage.
  The tests cover the affected routes and controls. The full milestone release
  matrix, a sustained 60 FPS and reliable GPU time remain open.

## Verification

- Type checking, production builds, 3,065 unit tests across 196 files and 18
  integration tests passed. The first snapshot lacked a Voice Lab requirements
  file. The complete unit suite passed in the full workspace. The tested game
  sources match the workspace. The later harness change adds two heap counters.
- The development lighting, terrain, dynamic shadows, artificial lighting,
  indirect lighting, atmosphere/exposure, travel, excursions, hangar, controls
  and forced context loss replays passed. The extra 1366 × 768 reduced-motion
  check switched Medium and High, resized, checked Main storage and confirmed
  removal of the explanation panel. The lifetime replay also exercised Low,
  Ultra, Custom, Adaptive, High, reset and cancellation.
- Both ten-cycle lighting lifetime runs retired 41 of 41 WebGL contexts each
  and left zero workers. In the second run, the unloaded baseline, first exit
  and tenth exit each retained one `ViewCulling` and one `ViewBounds`.
  Collected JS heap rose from 38.63 to 42.50 MiB, similar to 38.38 → 42.36 MiB
  previously. This short run cannot exclude gradual growth. Forced context
  loss logged a Three.js warning about the loss extension. Recovery passed.
  All 527 queries and 523 fences in separate launch and teardown checks were
  retired. Main and unprofiled runs issued none.
- The isolated loopback multiplayer check passed five checks including shared
  flight, transfer to Vesper and landing. A separate production preview launched
  Main and blocked phone and tablet flight imports. The preview contributed
  no benchmark samples.
- The normal smoke replay failed to decode the missing
  `/assets/realms/story-lab.webp` launcher image. Skipping that image exposed a
  second timeout waiting for **Next realm** to disable after **End**. Both
  problems reproduced on both builds before flight. A scratch copy that also
  scrolled the final column into view passed 36 checks. The repository retains
  the original assertions. Lint passed on the changed files. Unrelated story,
  structure guide and `eclipseDome.ts` diagnostics remain.
