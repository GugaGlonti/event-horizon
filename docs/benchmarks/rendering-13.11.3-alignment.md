# 13.11.3 · Solara docking alignment on AC power

[Phase plan](../milestones/milestone-13.11.md#13113--screen-space-geometry-optimization) ·
[Measurements and trials](rendering-13.11.3-alignment.json) ·
[First geometry review](rendering-13.11.3.md) ·
[Visibility review](rendering-13.11.2-review.md) ·
[Diagnostics control](rendering-13.11.1-ac.md)

**The alignment stall cleared in all three pairs.** At the mouth of Solara
Orbital, the camera went from 48.4 to 60.0 FPS. Across all three complete
alignment stages, 59 frames took over 33.4 ms before the fix and none did
afterwards. The visit still misses the milestone's 59.5 FPS floor. Its
longest remaining hitch was 76 ms.

## What the camera saw

The first two seconds of docking were mostly smooth. In seconds two to four,
the wall, ceiling ribs, lift shafts and the planet occupied many of the same
pixels. A triangle projection at 2.8 seconds estimated 1.63 screen areas of
bay surfaces and 1.16 of gallery surfaces before depth rejection. This is
an estimate of projected overlap. Hardware fragment counts were unavailable.

In separate five-second diagnostic runs, the two busiest seconds delivered
47.3 and 47.5 FPS. Using the full reference indices still delivered only
46.5 FPS. Omitting either the bay or the planet group in a disposable copy
restored 60 FPS. Omitting only the fixture contribution also restored 60.
These checks pointed to shading cost. None of the omissions are in the
game, the scored builds or the screenshots.

| Interval                           | FPS before → after |      p95 ms |      p99 ms | Over 33.4 ms |
| ---------------------------------- | -----------------: | ----------: | ----------: | -----------: |
| 2–4 seconds into the visit         |      48.40 → 59.99 | 42.4 → 22.8 | 48.1 → 23.8 |       17 → 0 |
| Full alignment, about 11.6 seconds |      57.84 → 60.00 | 23.8 → 22.1 | 41.3 → 23.8 |       18 → 0 |
| Complete visit, 60 seconds         |      58.73 → 59.08 | 23.6 → 23.2 | 28.7 → 25.4 |       26 → 5 |

Each entry is the median across three runs. The short window counts
intervals by start time. Its individual counts were 20, 15 and 17 before,
then zero in each run. Full alignment counts were 23, 18 and 18 before.
Whole-visit counts went from 28, 26 and 25 to 6, 5 and 5. The approach
held 60 FPS in both builds. Remaining long intervals include engagement
and seat transitions. The timing of the docking commands did not change.

## Renderer changes

- Terrain, water and sky skip shading behind a complete opaque barrel
  roof and deck. The camera can still be outside the open end. The ray
  must reach the curved wall before reaching the planet. A metre of
  clearance protects the openings and windows. A hidden or partially
  displayed batch, camera near the wall, or a fading material disables
  the new cover. This test never changes the pilot's indoor lighting.
- Large receivers under banks of identical point fixtures evaluate four
  sources at a time. Each keeps its own position, colour, power and fade.
  Different frames, bounds, directions or ranges, rooms, strips and ring
  lights use the original individual tests. No light is removed.
- The double-sided gallery skips back faces of opaque closed boxes only
  when their entire diagonal clears the near plane. All sheets and open
  fittings still render from both sides. A one-byte depth bound adds
  268,544 bytes to the resident gallery vertex buffer. It adds no draws,
  render targets or per-frame uploads. The ordinary visual budget counter
  does not measure total driver or station memory.
- The surface foundation now tests a plane 16 cm under the flat top of
  the 4 m apron. Its width and length stay within the unbevelled area.
  This catches rays that would leave the side before reaching the old
  mid-plane. Interior cover continues to take priority.

The projected shell and drum rules, seams, collision geometry, shadow
casters, physics, traffic, pad leases and input sequence are unchanged.
No facility ID, camera bookmark, route or performance flag selects a
cheaper visual tier.

## Trial design

The control is the unfinished 13.11.3 build, including the cached index
packing from the [first review](rendering-13.11.3.md). This comparison
isolates the follow-up. The first review documents the original geometry
savings, residency, reversal sweep and close detail.

Measurements ran on an Apple M2 Pro, macOS 26.6.2, Chrome 159.0.8154.113,
ANGLE Metal, headless at 60 Hz. Both frozen copies used the default
development Vite server, 1920 × 1080 CSS, fixed High, identical AA and
DPR 1.5. Physical buffers were 2880 × 1620, or 2784 × 1620 for Arrivals
with the sidebar. The primary windows retained the 1024² shadow target
and their full cloud targets. AC was sampled at launch, about every four
seconds and at exit. The JSON includes hashes, power observations, launch
settings, individual results and the earlier attempts.

The harness alternated build order across three pairs per workload,
six for the surface landing. Each primary launch warmed up for nine
seconds, then measured two one-minute windows. Solara used the Hangar
approach start and the normal docking, exit, walk, reboard, takeoff and
release sequence. Helios used the night Arrivals bookmark with the inspector
closed and a one-minute forward walk. Flight Range, surface docking and
the capital flyover used the benchmark harness with 12 seconds of warm-up.
These are assisted Test Realm runs. Profiling, photography and other tests
ran outside the 48 scored minutes.

### Earlier attempts and the surface control

The first two pairs compiled the four-lamp calculation into every managed
finish. Solara alignment improved, but the surface median fell from 53.10
to 49.80 FPS. Long frames rose from 92.5 to 112.5. Compiling it only for
receivers under the repeated lights recovered most of the loss. With the
old apron plane, six pairs still showed 82 → 87.5 long frames and
53.81 → 53.42 FPS.

The surface control was then rerun after adjusting the apron. The first
three pairs gave 81 → 83 long intervals. The complete six-pair comparison
gave 82.5 on both builds, with a higher median frame rate. Every landing
completed. The final JSON keeps the earlier two comparisons separate.
The only subsequent renderer change to the other scored routes was the
position and inset of the exterior apron plane. The other route figures
and their profiles are from the build immediately before that adjustment.
The surface timing, surface profile and all final visuals use the adjusted
plane. The source hashes identify both revisions.

## Scored minutes

Values are medians, except for resource peaks and worst intervals, which
are the maxima across runs. Long frames exceed 33.4 ms.

| Test Realm route |            FPS |         1% low |      p50 ms |       p95 ms |       p99 ms |    >33.4 ms |    Worst ms | Peak calls |    Peak triangles |
| ---------------- | -------------: | -------------: | ----------: | -----------: | -----------: | ----------: | ----------: | ---------: | ----------------: |
| Solara approach  |        60 → 60 |  39.33 → 38.84 | 16.7 → 16.7 |  23.2 → 23.1 |  24.7 → 24.9 |       0 → 0 | 28.4 → 31.2 |  184 → 184 | 849,098 → 849,098 |
| Solara visit     |  58.73 → 59.08 |  25.58 → 32.24 | 16.7 → 16.7 |  23.6 → 23.2 |  28.7 → 25.4 |      26 → 5 |     72 → 76 |  184 → 185 | 848,476 → 848,494 |
| Helios Arrivals  |        60 → 60 |  42.66 → 44.48 | 16.7 → 16.6 |  19.4 → 18.6 |  22.3 → 21.2 |       0 → 0 | 26.3 → 26.3 |  127 → 127 | 404,144 → 404,144 |
| Helios walk      |        60 → 60 |  39.68 → 40.31 | 16.6 → 16.6 |  22.1 → 22.2 |  24.5 → 24.2 |       0 → 0 |   27 → 27.7 |  127 → 127 | 405,894 → 405,920 |
| Surface docking  | 53.43 → 54.275 | 24.825 → 25.19 | 18.4 → 18.3 | 20.9 → 20.55 | 36.75 → 36.5 | 82.5 → 82.5 | 84.8 → 74.9 |  200 → 200 | 500,584 → 500,542 |
| Capital flyover  |  59.97 → 59.97 |  48.85 → 48.24 | 16.7 → 16.7 |  18.3 → 18.3 |  18.6 → 18.7 |       1 → 1 | 51.9 → 53.1 |  184 → 184 | 476,198 → 476,190 |
| Flight Range     |        60 → 60 |  51.04 → 50.78 | 16.7 → 16.7 |  18.5 → 18.5 |  19.1 → 19.1 |       0 → 0 | 33.4 → 32.8 |    47 → 47 |   12,554 → 12,554 |

| Route           |          Ready ms |  Δ FPS | Δ p95 ms | Δ p99 ms |          >16.7 ms |        >20 ms | Δ peak triangles | Peak visual MiB |
| --------------- | ----------------: | -----: | -------: | -------: | ----------------: | ------------: | ---------------: | --------------: |
| Solara approach |     3,329 → 3,340 |      0 |     -0.1 |     +0.2 |     1,852 → 1,826 |     537 → 583 |                0 |   29.59 → 29.59 |
| Solara visit    |     3,329 → 3,340 |  +0.35 |     -0.4 |     -3.3 |     1,763 → 1,790 |     612 → 603 |              +18 |   31.59 → 31.59 |
| Helios Arrivals |     4,241 → 4,163 |      0 |     -0.8 |     -1.1 |     1,759 → 1,742 |      137 → 64 |                0 |   25.02 → 25.02 |
| Helios walk     |     4,241 → 4,163 |      0 |     +0.1 |     -0.3 |     1,666 → 1,683 |     400 → 354 |              +26 |   25.30 → 25.30 |
| Surface docking | 2,767.5 → 2,737.0 | +0.845 |    -0.35 |    -0.25 | 2,815.0 → 2,829.0 | 210.0 → 183.0 |              -42 |   26.90 → 26.90 |
| Capital flyover |     2,716 → 2,646 |      0 |        0 |     +0.1 |     1,774 → 1,756 |        6 → 10 |               -8 |   27.29 → 27.28 |
| Flight Range    |         867 → 868 |      0 |        0 |        0 |     1,776 → 1,744 |         1 → 1 |                0 |     3.00 → 3.00 |

### How to read the peaks

The control already has the geometry reduction. The relevant phase comparison
is with the [accepted visibility build](rendering-13.11.2-review.md).
The Solara approach now submits 26,464 fewer triangles than that build.
All seven peak call and triangle counts remain at or below both accepted
phase ceilings. The visit still peaks at 185 calls against a target of
180. The approach is 499,098 triangles over the 350,000 target.

Within this follow-up, the largest scored visit frame added one call and
18 triangles and the largest Helios walking frame added 26 triangles.
The separate frame traces did not reproduce either increase. Both visits
peaked at 184 calls and 833,318 triangles. The walking peaks were 405,872
and 405,864. The largest visit in the earlier two-pair attempt also reached
185 calls on the control. The changes do not add a batch or change the
triangle selection policy. At 21 identical camera positions in an out-and-back
sweep, all seven static Solara batches had identical original mesh attributes
and identical submitted index sequences on both builds. The extra attribute
for closed-box depth was accounted for separately. The sweep saved 33,142
triangles at 400 m, 83,630 at 1,200 m and zero at the closest return.

Pacing varies across sessions. Against archived visibility numbers, p95
rose by 1.35 ms for Solara approach, 1.05 ms for the visit and 3.95 ms
for the Helios walk. The fresh controls on the same machine also recorded
higher p95 values. Paired p95 changes for those routes were −0.1, −0.4
and +0.1 ms. The same-session comparisons meet the intermediate timing
limits. The older sessions do not establish the performance of a build
under today's load. The final 16.7 ms p95 target remains open.

No primary minute reported a missing scenery tile. The capital still
peaked at six missing tiles and the surface at two, on both builds.
The profiled surface descent reported at least one missing tile on
79 of 3,244 frames before and 71 of 3,276 after. The aggregate counters
cannot certify uninterrupted coverage everywhere.

## Comparison with previous reviews

These are published medians on the same hardware, taken at different times. The paired results above control for the current workload.

| Route           | FPS · diagnostics → visibility → geometry → alignment |                     p95 ms |                        Peak triangles |
| --------------- | ----------------------------------------------------: | -------------------------: | ------------------------------------: |
| Solara approach |                          60.005 → 60.005 → 60.01 → 60 | 23.3 → 21.75 → 20.8 → 23.1 | 875,834 → 875,562 → 849,098 → 849,098 |
| Solara visit    |                       58.745 → 58.405 → 58.78 → 59.08 | 23.4 → 22.15 → 21.3 → 23.2 | 875,226 → 874,958 → 848,482 → 848,494 |
| Helios Arrivals |                                   60 → 60.0 → 60 → 60 | 19.2 → 17.85 → 18.4 → 18.6 | 520,482 → 404,144 → 404,144 → 404,144 |
| Helios walk     |                                   60 → 60.0 → 60 → 60 | 20.7 → 18.25 → 18.5 → 22.2 | 520,486 → 405,924 → 405,908 → 405,920 |
| Surface docking |                       49.86 → 53.335 → 52.68 → 54.275 | 22.3 → 20.8 → 22.3 → 20.55 | 558,476 → 501,454 → 500,628 → 500,542 |
| Capital flyover |                         59.97 → 59.97 → 59.97 → 59.97 |  18.4 → 17.6 → 17.4 → 18.3 | 478,938 → 477,110 → 476,478 → 476,190 |
| Flight Range    |                                     60 → 60 → 60 → 60 |  18.4 → 17.4 → 18.5 → 18.5 |     12,554 → 12,554 → 12,554 → 12,554 |

## Solara docking stages

Each row uses the medians of the stage in the scored visits. The hold after release is included in the full minute above.

| Stage             |    Duration, ms |      p95 ms |    Worst ms | Long frames |
| ----------------- | --------------: | ----------: | ----------: | ----------: |
| aligning/seated   | 11601 → 11589.6 | 23.8 → 22.1 | 48.1 → 26.6 |      18 → 0 |
| final/seated      | 3198.7 → 3198.5 |   20.2 → 21 | 22.6 → 23.2 |       0 → 0 |
| landing/seated    |   783.7 → 766.7 | 20.4 → 21.1 | 23.4 → 23.1 |       0 → 0 |
| landed/seated     |     43.4 → 46.1 | 43.4 → 46.1 | 43.4 → 46.1 |       1 → 1 |
| landed/exiting    |   2965 → 2959.8 | 24.7 → 25.3 | 71.7 → 75.4 |       1 → 1 |
| landed/walking    | 1539.9 → 1532.6 | 20.6 → 19.3 | 35.9 → 30.6 |       1 → 0 |
| landed/entering   | 3516.7 → 3529.3 | 25.6 → 25.5 | 39.4 → 47.1 |       1 → 1 |
| taking-off/seated | 4002.3 → 3995.2 | 23.3 → 23.2 | 26.3 → 25.4 |       0 → 0 |

## Frame profiles and resident detail

Separate instrumented minutes. All counts below are frame medians within each route or stage. Full and coarse count retained runs. A partially culled strip is ineligible. Savings come from the same camera frame. Peaks in the scoring table can occur at different times.

| View            | Submitted before → after | Shell full / coarse | Drums full / coarse | Shell saved | Drums saved | CPU visibility p95 ms |
| --------------- | -----------------------: | ------------------: | ------------------: | ----------: | ----------: | --------------------: |
| Approach        |        847,644 → 847,644 |           226 / 134 |         1,168 / 123 |      21,172 |       5,292 |             0.5 → 0.5 |
| Visit           |      328,900 → 328,900.0 |           0.0 / 0.0 |          0.0 / 50.0 |         0.0 |     2,388.0 |             0.8 → 0.9 |
| Alignment       |        487,572 → 498,816 |             173 / 0 |            587 / 50 |           0 |       2,388 |               0.9 → 1 |
| On foot         |    335,930.0 → 335,930.0 |         160.0 / 0.0 |         320.0 / 0.0 |         0.0 |         0.0 |             0.4 → 0.5 |
| Takeoff         |        392,740 → 392,740 |             131 / 0 |             60 / 50 |           0 |       2,388 |               0.9 → 1 |
| Arrivals        |        404,020 → 404,020 |               0 / 0 |               2 / 0 |           0 |           0 |             0.4 → 0.5 |
| Walk            |        384,340 → 384,340 |               0 / 0 |               3 / 0 |           0 |           0 |             0.5 → 0.5 |
| Surface docking |    431,090.0 → 430,960.0 |           0.0 / 0.0 |         33.0 / 13.0 |         0.0 |       768.0 |             0.3 → 0.3 |

All 35,191 profiled frames reconciled with no lost IDs, truncated traces
or draw-count mismatches. Chrome rejected the timer queries in all ten
windows. GPU duration is unknown. A callback interval includes scheduling,
and a fence poll is a completion observation. Neither measures GPU duration.

## Images and motion

The primary unmasked pairs used the same bookmarks, lighting, camera,
canvas and quality settings. Architectural views used 14 cloud samples and
1024² shadow targets. The review limits are 0.5 levels of mean absolute
RGB error and 0.25% of channels differing by more than eight levels on
the 8-bit scale. All five primary pairs passed. Movement captures below
illustrate the path and are separate from these pixel comparisons.

| View             | Before                                                                          | After                                                                         |   Mean | Above eight |
| ---------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -----: | ----------: |
| Solara Orbital   | [Before](../verification/milestone-13.11/13.11.3-alignment/solara-before.png)   | [After](../verification/milestone-13.11/13.11.3-alignment/solara-after.png)   | 0.2501 |     0.1093% |
| Port Helios      | [Before](../verification/milestone-13.11/13.11.3-alignment/helios-before.png)   | [After](../verification/milestone-13.11/13.11.3-alignment/helios-after.png)   | 0.3882 |     0.1855% |
| Elevator gallery | [Before](../verification/milestone-13.11/13.11.3-alignment/gallery-before.png)  | [After](../verification/milestone-13.11/13.11.3-alignment/gallery-after.png)  | 0.1438 |     0.1597% |
| Arrivals         | [Before](../verification/milestone-13.11/13.11.3-alignment/arrivals-before.png) | [After](../verification/milestone-13.11/13.11.3-alignment/arrivals-after.png) | 0.0202 |     0.0274% |
| P-8 on foot      | [Before](../verification/milestone-13.11/13.11.3-alignment/pad-before.png)      | [After](../verification/milestone-13.11/13.11.3-alignment/pad-after.png)      | 0.0049 |     0.0119% |

A repeated Arrivals pair crossed the percentage threshold at 0.3837%.
The pilot region contained 39,074 of the 53,703 changed channels. The
crops show a different phase of the idle tail swing. Outside this region
0.1151% of channels exceeded eight levels. The original full frames and
[repeat before](../verification/milestone-13.11/13.11.3-alignment/arrivals-repeat.png) and [repeat after](../verification/milestone-13.11/13.11.3-alignment/arrivals-after-repeat.png)
are available for inspection. The primary pair stayed within the unchanged
threshold without a mask.

The first additional skyline captures timed out waiting for all quality
checks while the separate landing replay was running. Retrying them
sequentially produced full-size [before](../verification/milestone-13.11/13.11.3-alignment/helios-before-matched.png)
and [after](../verification/milestone-13.11/13.11.3-alignment/helios-after-matched.png) frames with 16 blocks, 583,932
triangles, 174 draws and 269,280 cloud pixels on each side. Mean error
was 0.3685 and 0.1741% of channels changed by more than eight levels.

| Moving camera              | Before                                                                           | After                                                                          |
| -------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Solara alignment           | [Before](../verification/milestone-13.11/13.11.3-alignment/alignment-before.png) | [After](../verification/milestone-13.11/13.11.3-alignment/alignment-after.png) |
| Helios approaching Gate 01 | [Before](../verification/milestone-13.11/13.11.3-alignment/approach-before.png)  | [After](../verification/milestone-13.11/13.11.3-alignment/approach-after.png)  |
| Helios on the pad          | [Before](../verification/milestone-13.11/13.11.3-alignment/landed-before.png)    | [After](../verification/milestone-13.11/13.11.3-alignment/landed-after.png)    |

Both flight sequences used normal docking inputs. Each Solara camera
was held for photography once the flight reached the alignment window.
At Helios, six samples from the hold to the landed state on each build
retained the 1024² shadow map and reported no tile misses or worker
failures. The observed plane in apron coordinates moved from 0 to 1.84 m.
The recordings below show the earlier build on the left. They sample
screenshots at about eight frames per second, so they cannot demonstrate
60 Hz delivery.

| Route           | Inbound                                                                    | Return                                                                       |
| --------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Solara exterior | [Closer](../verification/milestone-13.11/13.11.3-alignment/flyby-in.mp4)   | [Farther](../verification/milestone-13.11/13.11.3-alignment/flyby-out.mp4)   |
| Solara flight   | [Docking](../verification/milestone-13.11/13.11.3-alignment/bay-in.mp4)    | [Takeoff](../verification/milestone-13.11/13.11.3-alignment/bay-out.mp4)     |
| Helios skyline  | [Closer](../verification/milestone-13.11/13.11.3-alignment/skyline-in.mp4) | [Farther](../verification/milestone-13.11/13.11.3-alignment/skyline-out.mp4) |
| Helios Arrivals | [Walk](../verification/milestone-13.11/13.11.3-alignment/walk-in.mp4)      | [Return](../verification/milestone-13.11/13.11.3-alignment/walk-out.mp4)     |


Both alignment photographs came from 2.783 seconds after the start of
alignment, at 86.9 m/s. Their ship positions differ by 0.25 m. On the
updated run, the uniform probe saw all six selected lamps, grouped evaluation
and the inset upper wall at a radius of 91 m. The floor markings, landing
pads, lights and planet through the far opening remained visible.

The eight pairs of motion sequences contain 1,290 sampled frames. Frame
inspection included the largest changes in brightness, the gate crossing,
window edges and the zoom reversal. There were no worker failures. The
docking, takeoff, exterior and walking sequences reported no missing tiles.
On the skyline zoom, seven frames on each build recorded a tile miss.
On the way back six frames before and nine after reported a miss. The
peak on return was two tiles before and one after. Paired inspection of
the affected frames showed no new opening or missing building. Transient
scenery availability remains a milestone issue.

## Verification and limits

- All 3,090 unit tests and 18 integration tests passed. Type checking and
  the production build passed. Repository lint reported 16 pre-existing
  formatting or import-order issues in `docs/story`, `docs/structure-laboratory.md`
  and `src/features/stations/eclipseDome.ts`.
- Smoke passed 36 checks. The production preview passed four. The smaller
  desktop, preset and resize checks exercised Medium and High. The
  separate forced-loss replay resumed the renderer.
- The two ten-cycle lifecycle runs released 41 of 41 WebGL contexts each,
  retained one renderer, one planet cover and four render targets and left
  zero workers after every exit. Both logged the same Three.js
  `WEBGL_lose_context` warning on forced teardown and recovered. The query
  harness deleted all 524 queries and retired all 520 fences. It observed
  zero instrumentation in Main.
- Collected JS heap went from 38.70 to 42.65 MiB before and 38.40 to
  42.80 MiB after. The last two exits added 0.40 MiB on the updated build.
  These short runs cannot rule out longer-term growth.
- The five multiplayer lighting checks passed on a loopback Test Realm
  server with a disposable database. They verify the two-client scene and
  do not measure capacity.
- Lighting, dynamic shadows, artificial lighting, indirect lighting, exposure,
  terrain, public wings, travel, the hangar visit, excursions and controls
  passed their browser replays. The reference overlay was checked separately.
- The [Performance Test Realm](../playtesting/README.md#performance)
  opened the Alignment report. All nine pairs decoded at 2880 × 1620.
  All six local flight trajectories loaded. Surface positions include frame
  timings. Solara approach and takeoff have position-linked geometry counts
  only. Local traces live under `test-results/13.11/geometry-alignment`.
- Fresh tracker contexts at 1440 × 900 and 1024 × 720 showed three of
  five phases verified. Filtering, the plan link and checklist restore passed.
