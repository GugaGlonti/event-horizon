# 13.11.5 · Frame-time stability

[Phase plan](../milestones/milestone-13.11.md#13115--frame-time-stability) ·
[Trial data](rendering-13.11.5.json) ·
[Batching control](rendering-13.11.4.md) ·
[Diagnostics control](rendering-13.11.1-ac.md)

**Release held.** During Solara Orbital seat exit the median worst frame
fell from 73.5 to 31.9 ms. Over the complete visit, long intervals fell
from five to three, while FPS stayed at 59.07. Both Port Helios Arrivals
minutes sustained 60 FPS. On the separate surface approach the worst
frame fell from 79.3 to 47.5 ms, yet more frames missed two refreshes
and the median fell from 54.74 to 54.21 FPS. That regression blocks
acceptance along with the remaining budget misses.

## What changed

- Only the orbit input component subscribes to changes in pointer and
  map state for chase controls. Combat lighting subscribes to whether
  local combat lighting is active. These changes avoid incidental React
  work in the flight scene.
- Nearby docking brackets, their label, flat beacon rings, the street
  receiver, resident scenery families and landing dust offer real objects
  to the active renderer. Three links one object or small group on an
  eligible main frame. Subsequent offers check the current material owner
  and driver readiness before resolving one program's bindings. Drivers
  without parallel compilation retain first use on draw. The flat rings
  need only one double-sided pass. All lighting and texture inputs stay
  intact. No queued callbacks outlive an object.
- Terrain keeps its preset publication limit and 1.1 ms check. At 9 ms
  of recent CPU work the publication limit falls to one. At 13 ms or on
  resumption, optional refinement can yield completely. Roots, handoffs
  and results waiting at least 64 ms still make progress. Work measured
  from advance through main submission decays by 25% per frame.
- The two existing workers can prepare at most two spare scenery tiles
  per tick in motion. They anticipate a crossing by 240 ms plus bounded
  request latency and an altitude transition by three seconds plus latency.
  Predictions never become visible before normal selection. The four-tile
  publication cap and walking retention rules still apply. A queued
  prediction gains visible priority when needed. After 500 ms optional
  requests can pass newer optional work behind required coverage.
- The tunnel waits for a new main camera submission of the prepared
  destination. This replaces two scene-wide compilation walks. The visible
  destination draws under full cover. Offscreen passes cannot open the mask.
  The simulation tick, catch-up limit, input, HUD publication, checkpoints,
  audio, collision, network and berth rules are unchanged.

## Comparison on AC power

The control is the local renderer at the start of this phase, including
the accepted batching changes. The implementation and control ran from
separate frozen copies. The JSON includes SHA-256 digests of the source,
harness and Vite configuration. Snapshots omit Git metadata. The shared
checkout also contained unrelated work. Both snapshots used the same
assets, scenario starts and scripts.

The Apple M2 Pro ran macOS 26.6.2 and headless Chrome 159.0.8154.113 with
ANGLE Metal at 60 Hz. The harness used default development Vite, fixed
High, 1920 × 1080 CSS pixels and DPR 1.5. Buffers were 2880 × 1620 except
for Arrivals at 2784 × 1620 with its sidebar. The primary runs retained
the 1024² shadow target and their full cloud targets. Power was sampled at
launch, approximately every four seconds and at exit.

Three fresh pairs ran sequentially in alternating build order. The
15 workloads produced 90 valid scored minutes. No pair was excluded.
These are assisted Test Realm starts. The primary harness warms for nine
seconds, holds for a minute, then records docking through lease release
or a minute of walking. The general harness warms for 12 seconds.
Profiles, screenshots, build checks and comparison replays run separately.

Tables read **before → after**. They report the median of three individual
minutes, except that worst intervals and resource peaks use the maximum
across those minutes. Long frames exceed 33.4 ms. Ready time is the last
launch or scenario selection to readiness, separate from the scored
minute. The two primary minutes at each site share a launch.

| Test Realm route |           FPS |        1% low |      p50 ms |      p95 ms |      p99 ms | >33.4 ms |      Worst ms | Peak calls |    Peak triangles |
| ---------------- | ------------: | ------------: | ----------: | ----------: | ----------: | -------: | ------------: | ---------: | ----------------: |
| Solara approach  |       60 → 60 | 38.91 → 39.15 | 16.7 → 16.7 |   23 → 22.9 | 24.9 → 24.8 |    0 → 0 |   31.2 → 30.7 |  154 → 154 | 849,098 → 849,098 |
| Solara visit     | 59.07 → 59.07 | 32.61 → 35.57 | 16.7 → 16.7 | 23.5 → 23.6 | 25.5 → 25.5 |    5 → 3 |   74.2 → 51.6 |  154 → 155 | 848,482 → 848,494 |
| Helios Arrivals  |       60 → 60 |  43.3 → 51.36 | 16.6 → 16.7 | 19.2 → 18.1 | 22.1 → 18.8 |    0 → 0 |   26.4 → 23.5 |  108 → 108 | 404,144 → 404,144 |
| Helios walk      |       60 → 60 | 40.19 → 41.75 | 16.6 → 16.6 | 21.2 → 21.1 |   24.2 → 23 |    0 → 0 |   27.5 → 26.5 |  108 → 108 | 405,920 → 405,894 |
| Surface docking  | 54.74 → 54.21 | 25.55 → 26.11 | 18.1 → 18.2 | 20.3 → 20.9 | 36.1 → 36.7 |  79 → 82 |   79.3 → 47.5 |  162 → 162 | 500,802 → 500,488 |
| Capital flyover  | 59.97 → 59.99 | 49.11 → 51.56 | 16.7 → 16.7 | 18.3 → 17.5 | 18.7 → 18.6 |    1 → 0 |     48 → 28.1 |  157 → 158 | 474,100 → 477,890 |
| Flight Range     |       60 → 60 | 50.61 → 54.02 | 16.7 → 16.7 | 18.5 → 17.6 | 19.2 → 18.2 |    0 → 0 |   31.3 → 24.5 |    47 → 44 |   12,554 → 12,170 |
| Hangar docking   | 59.92 → 59.97 | 46.59 → 51.59 | 16.7 → 16.7 | 18.3 → 17.5 | 18.6 → 17.7 |    3 → 2 |   65.2 → 56.6 |  147 → 147 | 773,506 → 773,506 |
| High orbit       |    59.99 → 60 | 50.36 → 52.17 | 16.7 → 16.7 | 18.4 → 18.2 | 19.1 → 18.9 |    1 → 0 |   41.8 → 19.9 |    37 → 37 |   45,706 → 45,706 |
| Entry            | 59.97 → 59.99 | 47.96 → 49.36 | 16.7 → 16.7 |   18.3 → 18 | 18.6 → 18.7 |    2 → 1 |   42.3 → 40.1 |    93 → 93 | 222,006 → 221,934 |
| Low flight       |    59.99 → 60 | 54.14 → 54.23 | 16.7 → 16.7 | 17.4 → 17.4 | 17.7 → 17.7 |    1 → 0 |   41.4 → 35.3 |    89 → 89 | 185,512 → 185,512 |
| Forest boost     | 59.97 → 59.98 | 47.51 → 46.46 | 16.7 → 16.7 | 17.5 → 17.6 | 18.9 → 19.9 |    2 → 1 |   45.3 → 34.8 |    99 → 99 | 292,336 → 292,336 |
| Debris           |       60 → 60 | 54.54 → 54.82 | 16.7 → 16.7 | 17.5 → 17.6 |   17.8 → 18 |    0 → 0 |   34.7 → 19.9 |    62 → 59 |   23,166 → 22,782 |
| Arena            | 59.94 → 59.92 | 45.97 → 45.54 | 16.7 → 16.7 | 17.7 → 17.6 | 18.5 → 17.9 |    4 → 5 |   57.9 → 60.1 |    82 → 79 |   60,418 → 60,154 |
| Hyperspace       | 59.64 → 59.69 | 31.95 → 35.05 | 16.7 → 16.7 |   18 → 17.4 | 18.7 → 17.7 |    9 → 6 | 152.9 → 161.6 |    71 → 71 | 155,097 → 155,097 |

| Route           |      Ready ms | Δ FPS | Δ p95 ms | Δ p99 ms |      >16.7 ms |    >20 ms | Δ peak triangles | Peak visual MiB |
| --------------- | ------------: | ----: | -------: | -------: | ------------: | --------: | ---------------: | --------------: |
| Solara approach | 3,357 → 3,345 |     0 |     -0.1 |     -0.1 | 1,861 → 1,816 | 563 → 562 |                0 |   29.59 → 29.59 |
| Solara visit    | 3,357 → 3,345 |     0 |     +0.1 |        0 | 1,791 → 1,763 | 614 → 608 |              +12 |   31.59 → 31.59 |
| Helios Arrivals | 4,216 → 4,244 |     0 |     -1.1 |     -3.3 | 1,736 → 1,758 |   112 → 5 |                0 |   25.02 → 25.02 |
| Helios walk     | 4,216 → 4,244 |     0 |     -0.1 |     -1.2 | 1,697 → 1,718 | 275 → 309 |              -26 |   25.30 → 25.30 |
| Surface docking | 2,783 → 2,824 | -0.53 |     +0.6 |     +0.6 | 2,851 → 2,859 | 166 → 238 |             -314 |   26.90 → 26.90 |
| Capital flyover | 2,604 → 2,664 | +0.02 |     -0.8 |     -0.1 | 1,777 → 1,812 |     6 → 5 |           +3,790 |   27.26 → 27.34 |
| Flight Range    |     859 → 860 |     0 |     -0.9 |     -1.0 | 1,814 → 1,764 |     1 → 1 |             -384 |     3.00 → 3.00 |
| Hangar docking  | 3,085 → 3,028 | +0.05 |     -0.8 |     -0.9 | 1,761 → 1,820 |     5 → 3 |                0 |   29.85 → 29.85 |
| High orbit      | 2,511 → 2,515 | +0.01 |     -0.2 |     -0.2 | 1,759 → 1,768 |     1 → 0 |                0 |   17.65 → 17.65 |
| Entry           | 2,749 → 2,760 | +0.02 |     -0.3 |     +0.1 | 1,794 → 1,792 |    8 → 11 |              -72 |   31.57 → 31.57 |
| Low flight      | 2,505 → 2,504 | +0.01 |        0 |        0 | 1,759 → 1,787 |     1 → 1 |                0 |   24.79 → 24.79 |
| Forest boost    | 2,858 → 2,837 | +0.01 |     +0.1 |     +1.0 | 1,771 → 1,765 |   12 → 30 |                0 |   32.00 → 32.00 |
| Debris          |     872 → 862 |     0 |     +0.1 |     +0.2 | 1,823 → 1,752 |     1 → 0 |             -384 |     3.00 → 3.00 |
| Arena           |     867 → 867 | -0.02 |     -0.1 |     -0.6 | 1,781 → 1,737 |    8 → 10 |             -264 |     3.00 → 3.00 |
| Hyperspace      | 1,964 → 2,003 | +0.05 |     -0.6 |     -1.0 | 1,911 → 1,820 |   19 → 13 |                0 |     8.71 → 8.71 |

## Which frames changed

**Solara Orbital.** The three complete visits recorded 5, 6 and 5 long
frames before and 3, 6 and 3 after. Each of the six scored visits had
at most one long interval in a row. The slowest second still fell near
21.7 seconds during reboarding, with as few as 45 callbacks. Alignment
kept its duration and recorded zero long frames. Time on foot remained
about 1.53 seconds. The seated transition into the exit animation and
the entry animation still exceed 33.4 ms. Median first readiness moved
from 3,357 to 3,345 ms.

**Port Helios.** Arrivals held 60 FPS standing still and walking.
The walk's median p99 improved by 1.2 ms, yet its median count over
20 ms rose from 275 to 309. The separate surface runs recorded 79, 79
and 75 long intervals before and 82, 89 and 75 after. In all six the
slowest second began 7.6–7.9 seconds into the pad approach, well before
touchdown. The primary terminal launch cost rose by 28 ms and the
surface scenario's readiness cost rose by 41 ms.

**Wider routes.** All 15 revised medians missed the 16.7 ms p95 target.
Every route stayed within 180 draws and the 32 MiB tracked planetary
budget. The forest sprint approached that ceiling. The capital flyover
had fewer long frames but added a draw and 3,790 peak triangles. The
complete visit added 12 peak triangles. Both already exceeded 350,000.
The largest missing-tile count fell from 18 to 14 during atmospheric
entry. The four-publication limit still makes the first tier appear over
multiple ticks. The forest peak grew from seven missing tiles to eight,
the capital stayed at seven, and surface docking improved from two to one.
These are real coverage misses even where fallback art was present.

The arena began with five hostiles. The replay targets a contact and
fires through nine alternating turns, with 800 ms straight, 700 ms
turning and 4,400 ms more firing per pass. It checks for respawn between
passes. The JSON preserves sampled hostile-count transitions, hull state
at the endpoints and the route settings. The median rose from four to
five long frames. The jump median fell from nine to six, with a higher
single worst interval of 161.6 ms. These are additional reasons to keep
the phase open.

## Comparison with previous reviews

These are published medians on the same hardware, taken at different times. The paired results above control for the current workload.

| Route           | FPS · diagnostics → batching → stability |             p95 ms |              Peak triangles |
| --------------- | ---------------------------------------: | -----------------: | --------------------------: |
| Solara approach |                         60.005 → 60 → 60 | 23.3 → 22.5 → 22.9 | 875,834 → 849,098 → 849,098 |
| Solara visit    |                   58.745 → 58.97 → 59.07 | 23.4 → 22.5 → 23.6 | 875,226 → 848,490 → 848,494 |
| Helios Arrivals |                             60 → 60 → 60 | 19.2 → 18.2 → 18.1 | 520,482 → 404,144 → 404,144 |
| Helios walk     |                             60 → 60 → 60 | 20.7 → 18.1 → 21.1 | 520,486 → 405,910 → 405,894 |
| Surface docking |                    49.86 → 53.66 → 54.21 | 22.3 → 20.3 → 20.9 | 558,476 → 500,638 → 500,488 |
| Capital flyover |                    59.97 → 59.97 → 59.99 | 18.4 → 17.4 → 17.5 | 478,938 → 476,198 → 477,890 |
| Flight Range    |                             60 → 60 → 60 | 18.4 → 17.5 → 17.6 |    12,554 → 12,554 → 12,170 |

## Solara docking stages

Each row uses the medians of the stage in the scored visits. The hold after release is included in the full minute above.

| Stage             |      Duration, ms |      p95 ms |    Worst ms | Long frames |
| ----------------- | ----------------: | ----------: | ----------: | ----------: |
| aligning/seated   | 11597.8 → 11597.8 | 21.8 → 21.7 | 25.5 → 25.1 |       0 → 0 |
| final/seated      |   3196.6 → 3199.4 | 20.9 → 20.8 | 23.9 → 23.4 |       0 → 0 |
| landing/seated    |       748.3 → 770 | 21.2 → 20.5 | 21.9 → 22.3 |       0 → 0 |
| landed/seated     |       46.8 → 47.3 | 46.8 → 47.3 | 46.8 → 47.3 |       1 → 1 |
| landed/exiting    |   2960.4 → 2963.3 | 25.2 → 24.7 | 73.5 → 31.9 |       1 → 0 |
| landed/walking    |   1529.4 → 1531.9 | 20.3 → 19.7 | 32.9 → 29.8 |       0 → 0 |
| landed/entering   |   3530.4 → 3533.3 | 26.4 → 25.2 | 43.9 → 44.3 |       1 → 1 |
| taking-off/seated |   3977.4 → 3997.7 | 23.1 → 23.4 | 31.1 → 30.5 |       0 → 0 |

## Frame profiles and resident detail

In each separately profiled minute, the renderer counts terrain calls and triangles after visibility tests. The table shows medians per frame and the 95th percentile of CPU time spent inside the renderer. The latter includes overlapping categories such as upload time.

| Segment         | Terrain calls |   Terrain triangles |   Total calls |    Shadow triangles | CPU submission p95, ms |
| --------------- | ------------: | ------------------: | ------------: | ------------------: | ---------------------: |
| Approach        |       25 → 25 |     35,200 → 35,200 |     151 → 151 |     22,604 → 22,604 |              2.8 → 2.8 |
| Visit           |       25 → 25 |     36,480 → 36,480 |     119 → 119 |     35,956 → 35,956 |                  3 → 3 |
| Alignment       |     24.0 → 24 |   34,560.0 → 34,560 |   130.0 → 130 |   27,524.0 → 35,956 |              3.3 → 3.3 |
| On foot         |     2.0 → 2.0 |   1,920.0 → 1,920.0 |   72.0 → 69.0 | 35,956.0 → 35,956.0 |              1.8 → 2.2 |
| Takeoff         |     11 → 11.0 |   17,920 → 17,920.0 |   112 → 112.0 |   35,956 → 35,956.0 |              2.8 → 2.8 |
| Arrivals        |       27 → 27 |     29,440 → 29,440 |     108 → 108 |               0 → 0 |              2.7 → 2.6 |
| Walk            |       26 → 26 |     28,160 → 28,160 |     103 → 103 |               0 → 0 |              3.3 → 3.1 |
| Surface docking |   25.0 → 25.0 | 35,200.0 → 35,200.0 | 143.0 → 143.0 | 34,962.0 → 34,962.0 |              3.2 → 3.5 |

## First use and submission

A separate development probe wrapped WebGL program linking and timed
individual draw submissions. It found a 53.4 ms first draw of the flat
beacon rings during the Solara exit. A link-only trial still took 50.1 ms.
Three r182 discovers uniforms and attributes lazily. Its default
two-pass transparent material also left the back-facing program cold.
The final probe used one double-sided ring pass and resolved bindings
when the driver reported readiness. It saw no ring draw over 3 ms.
Two newly visible celestial materials took 4.0 and 2.7 ms.

At Helios the original probe measured 46.3 ms on the first detailed
street draw, 49.7 ms on an instanced scenery draw and 64.0 ms on
landing dust. The final probe saw no new links or draws above 3 ms
during that landing. Preparation itself took up to 10.0 ms at Solara
and 11.6 ms at Helios for one lookup. CPU headroom is a scheduling
signal. The duration of a driver call remains outside this budget.

In an isolated sensitivity check, separately omitting terrain, city
or sky and water work brought the central part of the surface approach
close to 60 FPS. Omitting scenery alone did little. Those experiments
changed the image and were excluded from scores. A tighter ocean mask
failed to improve the short replay and was removed before the timed
build. The detailed link probe included that experimental guard. Use the
unmodified before and after frame profiles to judge the retained changes.


### Profile findings

Twelve independent frame traces reconciled **42,419 frames** without
counter mismatches or sequence gaps. All GPU-duration series failed
the timer sanity check. Valid GPU-duration samples total zero. The
numbers below describe CPU time and observed frame intervals. Fence
polls record when completion was observed, without measuring GPU time.

- Solara's visit went from four shader links to two. The largest
  submission fell from 59.9 to 9.3 ms and the largest React commit
  from 27.3 to 5.5 ms. Separate CPU-sampling visits corroborated the
  direction with 59.4 → 9.1 ms for submission and 22.8 → 5.1 ms for
  React. In the revised frame trace a 43.6 ms interval near the seat
  change included a checkpoint. The largest measured checkpoint took
  3.0 ms. That evidence does not explain the whole interval.
- The surface replay linked five programs before and zero after.
  The original 43.6 ms submission on alignment coincided with a link.
  The highest revised submission during alignment was 3.7 ms. The
  number of intervals above 33.4 ms in that stage went from 46 to 53
  across 657 samples per build. Three revised examples between 7.5 and
  8.4 seconds took 40.1–40.9 ms each with only 2.2–2.8 ms in submission.
  Alignment remains the largest sustained problem. Frames reporting
  missing scenery fell from 65 to 13 across the profiled minute.
- The slowest revised transition frame was the first chart interaction.
  The 153.1 ms profiled interval included 137.9 ms in submission and
  eight program links. The original trace measured 143.5 and 129.7 ms
  at that point. Over the crossing, program links fell from 35 to 29.
  Destination readiness arrived at 12.871 → 12.889 seconds. A separate
  React commit at the system change took 64.0 → 65.2 ms. The revised
  frame trace had no adjacent intervals over 33.4 ms. This route still
  needs incremental preparation of the tunnel lighting and a smaller
  system mount. The travel samples came from the standard chart and
  jump inputs.
- Only the primary harness retains every callback interval. The general
  flight reports retain counts and the worst second. Consecutive misses
  for these routes can only be inspected in the separate frame traces.
  CPU categories overlap. None of these measurements isolates a driver,
  garbage collector or mesh decode as the cause of the residual gaps.

### Independent repeats

A fourth pair ran in reverse order for the changed routes below. These minutes remain separate from the three-pair medians.

| Route           |           FPS |      p95 ms |      p99 ms | Long frames |    Worst ms |    Peak triangles | Missing tiles |
| --------------- | ------------: | ----------: | ----------: | ----------: | ----------: | ----------------: | ------------: |
| Surface docking | 54.72 → 54.95 | 20.4 → 20.1 | 36.4 → 35.8 |     80 → 75 |   56 → 42.4 | 500,542 → 500,392 |         2 → 1 |
| Capital flyover | 59.97 → 59.98 | 18.3 → 18.3 | 18.6 → 18.7 |       1 → 0 | 43.8 → 28.9 | 473,980 → 475,344 |         6 → 5 |
| Forest boost    | 59.97 → 59.97 | 18.3 → 18.2 | 20.2 → 18.7 |       2 → 1 | 42.6 → 35.5 | 292,336 → 292,336 |         7 → 6 |
| Arena           | 59.92 → 59.92 | 18.3 → 18.3 | 18.7 → 18.7 |       4 → 5 | 58.9 → 62.3 |   60,254 → 60,048 |         0 → 0 |
| Solara approach |    60.01 → 60 | 23.4 → 23.2 |   25 → 24.9 |       0 → 0 | 31.7 → 26.9 | 849,098 → 849,098 |         0 → 0 |
| Solara visit    | 59.03 → 59.12 | 23.5 → 23.2 | 25.7 → 25.6 |       5 → 6 |   71 → 47.4 | 848,476 → 848,490 |         0 → 0 |

The surface result changed direction in the repeat. This and the 75–89 interval
spread on the new build make a small throughput improvement or regression
uncertain. Every pair had a shorter worst interval at both sites. The
repeat still fails the frame budget. The capital peak and the extra arena
hitch persisted. One repeat cannot remove the original failures.


## Visual review

The primary pairs show the daytime exteriors, the Solara elevator
gallery at night, Port Helios Arrivals at night and P-8 on foot.
The mean is the absolute RGB channel difference in 8-bit values over
each full screenshot. The last column is the percentage of channels
that differed by more than eight. Moving clouds, animated lights and
independent worker arrivals can change pixels even on identical builds.

The additional synchronized Port Helios view retained 16 blocks, 139
draws and 583,932 triangles on both sides. Its mean channel difference
was 0.0088, with 0.0007% over eight. The skyline, terminal lettering,
orange frame and lane marks stayed present. At Solara the opening,
illuminated lining and exterior edges agreed. The gallery and Arrivals
retained six fixture slots and their signs. The P-8 comparison retained
the pilot, landing gear, green guidance and deck shadows.


The two Solara alignment frames are one fixed tick apart. Ship positions
differ by 0.106 m at roughly 87.93 m/s. The Helios descent captures use
the same normal chart and docking commands. Both sides retained the
1024² map, the apron occluder and zero missing tiles at the sampled
late alignment, final and landed poses. A separate grid check exercised
power loss and recovery. The inspection replay selected the same part ID
on both builds. See the timing tables for the separate
moving performance runs.

| View             | Before                                                                | After                                                               |   Mean | Above eight |
| ---------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- | -----: | ----------: |
| Solara Orbital   | [Before](../verification/milestone-13.11/13.11.5/solara-before.png)   | [After](../verification/milestone-13.11/13.11.5/solara-after.png)   |  0.237 |      0.086% |
| Port Helios      | [Before](../verification/milestone-13.11/13.11.5/helios-before.png)   | [After](../verification/milestone-13.11/13.11.5/helios-after.png)   |  0.045 |     0.0031% |
| Elevator gallery | [Before](../verification/milestone-13.11/13.11.5/gallery-before.png)  | [After](../verification/milestone-13.11/13.11.5/gallery-after.png)  |  0.079 |     0.1143% |
| Arrivals         | [Before](../verification/milestone-13.11/13.11.5/arrivals-before.png) | [After](../verification/milestone-13.11/13.11.5/arrivals-after.png) | 0.0534 |     0.1099% |
| P-8 on foot      | [Before](../verification/milestone-13.11/13.11.5/pad-before.png)      | [After](../verification/milestone-13.11/13.11.5/pad-after.png)      | 0.0017 |     0.0039% |

### Additional comparisons

| View                    | Before                                                                      | After                                                                     |
| ----------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Port Helios · 16 blocks | [Before](../verification/milestone-13.11/13.11.5/helios-before-matched.png) | [After](../verification/milestone-13.11/13.11.5/helios-after-matched.png) |
| Solara alignment        | [Before](../verification/milestone-13.11/13.11.5/alignment-before.png)      | [After](../verification/milestone-13.11/13.11.5/alignment-after.png)      |
| Helios descent          | [Before](../verification/milestone-13.11/13.11.5/approach-before.png)       | [After](../verification/milestone-13.11/13.11.5/approach-after.png)       |
| Helios landed           | [Before](../verification/milestone-13.11/13.11.5/landed-before.png)         | [After](../verification/milestone-13.11/13.11.5/landed-after.png)         |
| City powered            | [Before](../verification/milestone-13.11/13.11.5/powered-before.png)        | [After](../verification/milestone-13.11/13.11.5/powered-after.png)        |
| Blackout                | [Before](../verification/milestone-13.11/13.11.5/blackout-before.png)       | [After](../verification/milestone-13.11/13.11.5/blackout-after.png)       |
| Power restored          | [Before](../verification/milestone-13.11/13.11.5/restored-before.png)       | [After](../verification/milestone-13.11/13.11.5/restored-after.png)       |
| Intact district         | [Before](../verification/milestone-13.11/13.11.5/intact-before.png)         | [After](../verification/milestone-13.11/13.11.5/intact-after.png)         |
| Recovery start          | [Before](../verification/milestone-13.11/13.11.5/recovery-before.png)       | [After](../verification/milestone-13.11/13.11.5/recovery-after.png)       |
| Part inspection         | [Before](../verification/milestone-13.11/13.11.5/partial-before.png)        | [After](../verification/milestone-13.11/13.11.5/partial-after.png)        |

The following inspection clips place the control on the left and the revised build on the right. They sample eight images per second. Camera motion, traffic and worker publication can differ between passes. These clips cannot establish callback timing or rule out a defect lasting a single frame.

| Route          | Inbound                                                                        | Return                                                               |
| -------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| Solara Orbital | [Enter the hangar](../verification/milestone-13.11/13.11.5/bay-in.mp4)         | [Depart](../verification/milestone-13.11/13.11.5/bay-out.mp4)        |
| Port Helios    | [Walk through Arrivals](../verification/milestone-13.11/13.11.5/walk-in.mp4)   | [Walk back](../verification/milestone-13.11/13.11.5/walk-out.mp4)    |
| Solara Orbital | [Approach the hull](../verification/milestone-13.11/13.11.5/flyby-in.mp4)      | [Back away](../verification/milestone-13.11/13.11.5/flyby-out.mp4)   |
| Port Helios    | [Approach the skyline](../verification/milestone-13.11/13.11.5/skyline-in.mp4) | [Back away](../verification/milestone-13.11/13.11.5/skyline-out.mp4) |

The terminal walk covered about 14.8 m along the same axis before
turning back. The two exterior approaches and reversals each use 60
samples per direction matched by wheel input. The skyline reported one
missing tile on each build. The sampled frames retained the window
bays, ribs, floor joints and skyline. We repeated the initial control
hangar capture separately because screenshot overhead slowed it.

## Lifecycle and isolation

Two independent runs of the lifetime suite exercised ten reset and
revisit cycles per build, including the parked pilot and forced context
loss. Both completed all 29 checks. Each opened 41 contexts, lost 41
and had zero workers left after each exit. The separate loss test also
returned to Flight Range. Three reported the same warning about the
context-loss extension during forced teardown on both builds.

| Measurement                               |        Before |         After |
| ----------------------------------------- | ------------: | ------------: |
| Programs in each of ten visits            |            73 |            76 |
| Mounted geometries                        |       107–109 |       105–109 |
| Textures per visit                        |            29 |            29 |
| Collected heap, first → tenth visit (MiB) | 38.63 → 42.83 | 38.78 → 42.90 |

The three additional resident programs are a cost of preparation.
Program counts stayed constant through all visits. Collected heap
rose in both traces and ended 0.07 MiB apart. Ten visits cannot
establish a long-session plateau. In the separate instrumentation
lifetime check, all 520 timer queries and 516 fences were retired.
The regular renderer and Main created no diagnostic queries.

The standard travel replay exercised failed preparation, recovery
and Solara → Vesper → Aether → Solara. The three arrivals retained
100,000 m/s at handoff and zero fog. The chart, flight controls, Lyra
field walk, room visits, paid repair, terrain course and context-loss
checks also ran outside timing. The resize replay exercised Medium
and High at 1100 and 1366 pixels wide with reduced motion.


A separate cockpit replay delayed the readiness gate by 1.25 seconds
in an intercepted development module. It used the real map and GO
controls through Solara → Vesper → Aether → Solara → Vesper → Solara
and dispatched blur and focus events during each hold. Each arrival
recorded 77 or 78 masked main submissions before readiness. Each first
partially visible frame belonged to the correct destination after
readiness. The measured holds were 1.34–1.37 seconds. This is a
fixture-assisted readiness test. It exercises synthetic focus events
and does not simulate operating system suspension.

The production preview passed its four checks, including the phone
and tablet gate. The production build excludes Test Realms.
The normal development runs passed the five lighting suites, capital
weather and power, hangar, wings, excursions, controls, focus, terrain,
planetary course, Lyra walk, travel, smoke and context loss.

The isolated multiplayer replay used a loopback authority and disposable
database. Two clients shared the Test Realm and a third stayed in the
control pool. The shared flight transferred to Vesper and landed at Rime
Survey with 100 hull. The control client stayed alone. All five checks
passed. This local run does not establish WAN latency or room capacity.

## Release decision

The build, TypeScript, 3,105 unit tests and 18 integration tests passed.
A first typecheck identified a test-only material disposal type error.
The corrected test and subsequent project typecheck passed. Checks on
changed files passed. Repository-wide lint still reports 16 unrelated
issues in the story documents, the structure laboratory guide and the
import order in `src/features/stations/eclipseDome.ts`.

**Keep 13.11.5 in progress and 13.11 at four verified phases.** Retest
sustained surface alignment with a reliable GPU timer. Investigate the
first chart submission, reboarding, capital geometry peak, forest tile
misses and combat respawn window before release. Maintain fixed High,
full route length and the normal gameplay timings. No claim is made for
another GPU, browser, power mode, display frequency or long multiplayer
session.

To inspect these results, open Performance in the development launcher
and choose **13.11.5 · Stability**. The seven standard route summaries
and paired images ship with this review. Local frame analysis and flight
recordings read `test-results/13.11/stability/` in this checkout.

In a fresh browser the Performance Realm loaded all 15 image pairs and
three recorded paths per build. The roadmap displayed four of five
verified phases. Filters, the plan link, checkbox persistence and restore
worked at 1440 × 900 and 1024 × 720. The replacement hangar captures
each span 97 inbound samples from alignment through final approach and
60 outbound samples through release.
