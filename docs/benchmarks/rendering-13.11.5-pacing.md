# Phase 13.11.5 · Frame pacing on AC power

**Keep Phase 13.11.5 open.** Four of the five phases remain verified. Port Helios docking improved on all three paired runs. The median rose from **56.08 to 57.95 FPS** and long frames fell from **40 to 11** per minute. All three revised docking runs still missed the 59.5 FPS floor.

The Solara visit reached 59.99 FPS. Reboarding stayed below 33.4 ms in all six visits. Long frames over the whole visit rose from three to four at the median. Both Helios terminal routes held 60 FPS at the median, with five long frames in one revised walk.

Valid hyperspace runs peaked at **61.4 → 52.9 ms**, with two long frames per minute on both builds. A separate 553.6 ms stall near the start of one revised jump triggered a repeat of the entire pair. Its cause is unresolved.

All revised minutes missed the 16.7 ms p95 target. Seven workloads exceeded the 350,000 triangle budget and five recorded missing scenery. Draw counts and tracked planetary allocations stayed within their respective limits. GPU timing was usable for the jump comparison only.

## What changed

Port Helios and other atmospheric worlds use a stencil test to skip sky integration behind opaque geometry. An enclosing 24 × 16 ocean mesh supplies the same analytical water intersections. The two water passes save 8,544 triangles. The additional sky pass costs one draw and 4,992 triangles when active. With all three passes active the net saving is 3,552 triangles. Standard materials skip the direct-light calculation when a lamp has no incident energy.

During jump exit, the renderer can prepare the destination station exterior out of sight. Walking galleries start loading within 140 km and stay resident through the visit. The chart batches decorative stars into one SVG path and builds the search index on demand. The closed flight menu drops its fleet and journey subscriptions. Frame-capture storage and engine effects are allocated once per mounted world.

The thresholds for showing stations, shadow quality, cloud resolution, physical landing, station leases and travel timing are unchanged. Tests check the ocean enclosure against every face, the direct-light guard and station visibility across the two thresholds.

## Test method

Apple M2 Pro, macOS 26.6.2, Chrome 159.0.8154.113, ANGLE Metal, headless, AC, 60 Hz. High quality at 1920 × 1080 CSS pixels and DPR 1.5. The flight buffer is 2880 × 1620, or 2784 × 1620 with the terminal inspector. The 1024 px shadow minimum and full cloud target were checked on every site run. Each site retained its 3 MiB exposure allocation.

Two frozen trees from the same checkout served the previous [stability review](rendering-13.11.5-finish.md) implementation and this revision. Source digests begin with `6f525610cae3` and `f4cb54b89fc8`. The harness and Vite configuration match. Both servers loaded the development modules before scoring. A fresh browser ran each launch, with order reversed between rounds. Each site launch covers two consecutive workloads. Diagnostics and screenshot capture ran separately.

All 78 scored launches used AC power across 1,809 readings, sampled about every four seconds. The widest sampling gap was 5 seconds. The 39 accepted pairs cover 15 workloads × three minutes × two builds. The [machine-readable record](rendering-13.11.5-pacing.json) includes setup, power, load, trial order, profiles and exclusions. Variations in machine load and simulation timing can change the tails. Small differences from three samples do not establish causality.

If a run failed validation, both sides were replaced. The following attempts are excluded from the tables. A gap above 250 ms invalidates the minute even when its cause is unknown. These events still matter to the pilot.

| Excluded pair |  Build | Workload |   FPS | Long frames | Worst ms |
| ------------- | -----: | -------: | ----: | ----------: | -------: |
| 1-jump        | before |     jump | 59.95 |           3 |     49.8 |
| 1-jump        |  after |     jump | 59.42 |           3 |    553.6 |

## Full AC comparison

Each row shows **before → after**. FPS, 1% lows, percentiles and counts are medians of three one-minute runs. The worst interval and resource peaks are maxima over the three runs. Long frames exceed 33.4 ms. The two Helios terminal routes and the surface approach are separate workloads.

| Test Realm workload    |           FPS |        1% low |      p50 ms |      p95 ms |      p99 ms | Long frames |     Worst ms |
| ---------------------- | ------------: | ------------: | ----------: | ----------: | ----------: | ----------: | -----------: |
| Solara approach        |    60.01 → 60 | 40.88 → 41.61 | 16.7 → 16.7 | 21.4 → 21.5 |   23 → 23.6 |       0 → 0 |  31.1 → 29.1 |
| Solara visit           | 59.98 → 59.99 | 37.54 → 38.43 | 16.6 → 16.6 | 22.5 → 21.9 | 23.9 → 23.9 |       3 → 4 |  82.7 → 47.1 |
| Helios Arrivals        |       60 → 60 | 48.11 → 48.21 | 16.7 → 16.7 | 17.9 → 18.2 | 19.4 → 19.4 |       0 → 0 |  27.6 → 32.3 |
| Helios terminal walk   |       60 → 60 | 48.27 → 44.54 | 16.6 → 16.7 | 18.3 → 18.1 | 19.8 → 19.7 |       0 → 0 |  24.1 → 55.3 |
| Helios surface docking | 56.08 → 57.95 |  28.5 → 30.36 | 17.6 → 17.1 | 20.5 → 19.2 | 33.9 → 30.6 |     40 → 11 |  72.7 → 52.8 |
| Solara to Vesper       | 59.95 → 59.97 | 45.24 → 47.41 | 16.7 → 16.7 | 18.3 → 18.3 | 18.7 → 18.6 |       2 → 2 |  61.4 → 52.9 |
| Capital flyover        | 59.99 → 59.99 | 52.93 → 53.01 | 16.7 → 16.7 | 17.4 → 17.5 | 17.6 → 17.7 |       0 → 0 |  31.6 → 31.5 |
| Stationary control     |       60 → 60 | 54.35 → 52.62 | 16.7 → 16.7 | 17.5 → 18.1 | 17.9 → 18.7 |       0 → 0 |  28.2 → 19.9 |
| Hangar docking         | 59.97 → 59.97 | 52.12 → 52.46 | 16.7 → 16.7 | 17.5 → 17.4 | 17.6 → 17.7 |       1 → 1 |  49.9 → 50.3 |
| High orbit             |       60 → 60 | 51.64 → 52.85 | 16.7 → 16.7 | 17.4 → 17.5 | 17.7 → 17.7 |       0 → 0 |  84.2 → 36.9 |
| Entry                  | 59.99 → 59.99 | 50.53 → 47.39 | 16.7 → 16.7 | 17.5 → 17.5 | 17.7 → 17.8 |       0 → 1 |  46.7 → 71.3 |
| Low flight             |       60 → 60 | 55.76 → 55.76 | 16.7 → 16.7 | 17.5 → 17.4 | 17.7 → 17.7 |       0 → 0 |  25.2 → 28.5 |
| Forest boost           | 59.97 → 59.97 | 49.77 → 46.76 | 16.7 → 16.7 |   17.5 → 18 | 17.7 → 19.4 |       1 → 1 |  34.9 → 44.1 |
| Debris                 |       60 → 60 | 51.95 → 53.01 | 16.7 → 16.7 |   18 → 17.9 | 18.5 → 18.5 |       0 → 0 | 117.5 → 32.1 |
| Arena                  |  59.92 → 59.9 | 45.93 → 43.69 | 16.7 → 16.7 | 17.5 → 17.5 | 17.7 → 17.8 |       4 → 5 | 62.5 → 192.4 |

Readiness is the time to the last scenario or initial site launch, outside the scored window. It does not imply a cold operating-system or driver cache. The visual allocation is the tracked incremental budget. A nonzero missing-tile count fails the coverage target even if a screenshot looks complete.

| Workload               |      Ready ms |  Over 16.7 ms | Over 20 ms |     Draws |         Triangles |    Visual MiB | Missing tiles |
| ---------------------- | ------------: | ------------: | ---------: | --------: | ----------------: | ------------: | ------------: |
| Solara approach        | 3,682 → 3,528 | 1,727 → 1,683 |  461 → 479 | 155 → 156 | 854,090 → 850,538 | 28.01 → 28.01 |         0 → 0 |
| Solara visit           | 3,682 → 3,528 | 1,629 → 1,669 |  540 → 499 | 156 → 157 | 853,478 → 849,930 | 30.01 → 30.01 |         0 → 0 |
| Helios Arrivals        | 4,276 → 4,220 | 1,617 → 1,638 |    28 → 25 | 109 → 110 | 409,136 → 405,584 | 23.18 → 23.18 |         0 → 0 |
| Helios terminal walk   | 4,276 → 4,220 | 1,667 → 1,635 |    29 → 28 | 109 → 110 | 410,902 → 407,358 | 23.46 → 23.46 |         0 → 0 |
| Helios surface docking | 2,787 → 2,801 | 2,661 → 2,118 |  202 → 116 | 163 → 164 | 505,852 → 501,982 | 25.07 → 25.07 |         2 → 1 |
| Solara to Vesper       | 1,945 → 1,982 | 1,376 → 1,464 |     10 → 6 |   71 → 71 | 155,097 → 150,825 | 31.95 → 31.75 |         0 → 0 |
| Capital flyover        | 2,736 → 2,637 | 1,229 → 1,355 |      5 → 5 | 159 → 160 | 482,918 → 478,322 | 26.21 → 26.29 |         6 → 6 |
| Stationary control     |     865 → 870 | 1,315 → 1,530 |      1 → 0 |   44 → 44 |   12,170 → 12,170 |   3.00 → 3.00 |         0 → 0 |
| Hangar docking         | 2,996 → 3,211 | 1,361 → 1,285 |      2 → 3 | 148 → 149 | 778,498 → 774,946 | 28.27 → 28.27 |         0 → 0 |
| High orbit             | 2,141 → 2,518 | 1,307 → 1,570 |      0 → 1 |   37 → 37 |   45,706 → 45,706 | 16.56 → 16.56 |         0 → 0 |
| Entry                  | 2,974 → 3,018 | 1,392 → 1,347 |     8 → 17 |   96 → 97 | 226,998 → 223,398 | 30.74 → 30.74 |       14 → 14 |
| Low flight             | 2,537 → 2,574 | 1,389 → 1,588 |      1 → 2 |   90 → 91 | 190,504 → 186,952 | 23.70 → 23.70 |         1 → 1 |
| Forest boost           | 2,754 → 2,873 | 1,432 → 1,453 |     8 → 22 | 100 → 101 | 297,328 → 293,776 | 31.99 → 32.00 |         7 → 7 |
| Debris                 |     859 → 869 | 1,456 → 1,366 |      0 → 1 |   59 → 59 |   22,782 → 22,782 |   3.00 → 3.00 |         0 → 0 |
| Arena                  |     865 → 865 | 1,428 → 1,480 |     10 → 7 |   79 → 79 |   60,056 → 60,080 |   3.00 → 3.00 |         0 → 0 |

| Missed gate                       | Before | After |
| --------------------------------- | -----: | ----: |
| Minutes below 59.5 FPS            |      3 |     3 |
| Minutes with p95 above 16.7 ms    |     45 |    45 |
| Minutes with p99 above 20 ms      |     11 |    12 |
| Minutes with a frame over 33.4 ms |     21 |    21 |
| Routes over 180 calls             |      0 |     0 |
| Routes over 350,000 triangles     |      7 |     7 |
| Routes over 32 MiB                |      0 |     0 |
| Routes missing at least one tile  |      5 |     5 |

### Regressions to review

- **Higher median p95 in ms** — Solara approach (+0.1), Helios Arrivals (+0.3), Capital flyover (+0.1), Stationary control (+0.6), High orbit (+0.1), Forest boost (+0.5).
- **Higher median p99 in ms** — Solara approach (+0.6), Capital flyover (+0.1), Stationary control (+0.8), Hangar docking (+0.1), Entry (+0.1), Forest boost (+1.7), Arena (+0.1).
- **More long intervals at the median** — Solara visit (+1), Entry (+1), Arena (+1).
- **Growth above an already exceeded geometry limit, in triangles** — none.

## Individual trials

| Visit run      |   FPS | Reboard frames | Reboard p95 ms | Last frame ms | Reboard long | Whole visit long | Worst second frames |
| -------------- | ----: | -------------: | -------------: | ------------: | -----------: | ---------------: | ------------------: |
| before1-solara |    60 |            211 |           21.2 |          27.4 |            0 |                2 |                  59 |
| before2-solara | 59.98 |            211 |           22.1 |          24.8 |            0 |                4 |                  59 |
| before3-solara | 59.86 |            207 |           20.1 |          26.7 |            0 |                3 |                  57 |
| after1-solara  | 60.01 |            211 |           20.6 |          22.6 |            0 |                3 |                  59 |
| after2-solara  | 59.98 |            211 |           19.6 |          32.3 |            0 |                5 |                  58 |
| after3-solara  | 59.99 |            211 |           20.6 |          29.5 |            0 |                4 |                  59 |

| Visit stage       |         Duration ms |      p95 ms | Median worst ms | Long frames |
| ----------------- | ------------------: | ----------: | --------------: | ----------: |
| none/seated       |       172.7 → 184.5 | 43.8 → 41.3 |     43.8 → 41.3 |       1 → 1 |
| aligning/seated   | 11,596.9 → 11,597.1 | 21.8 → 21.5 |     23.8 → 23.3 |       0 → 0 |
| final/seated      |     3,101 → 3,103.3 | 20.7 → 20.8 |       22 → 22.4 |       0 → 0 |
| landing/seated    |       799.9 → 798.1 | 20.4 → 19.9 |     21.3 → 21.1 |       0 → 0 |
| landed/seated     |         38.2 → 38.2 | 38.2 → 38.2 |     38.2 → 38.2 |       1 → 1 |
| landed/exiting    |   2,974.4 → 2,975.5 | 20.5 → 20.4 |     31.8 → 34.1 |       0 → 1 |
| landed/walking    |   1,533.9 → 1,539.6 | 21.5 → 21.5 |     34.4 → 43.2 |       1 → 1 |
| landed/entering   |   3,509.9 → 3,502.3 | 21.2 → 20.6 |     26.7 → 29.5 |       0 → 0 |
| taking-off/seated |     4,013 → 4,003.7 | 22.9 → 21.6 |     25.2 → 23.4 |       0 → 0 |

Repeated stage names use their first occurrence in this table. The data retain the complete sequence, including the seated frame before takeoff and the hold after release. For the primary exposure minutes the longest run of consecutive long frames was 1 → 1.

| Run             |   FPS | p95 ms | p99 ms | Long frames | Worst ms | Worst second frames | One-minute load median |
| --------------- | ----: | -----: | -----: | ----------: | -------: | ------------------: | ---------------------: |
| before1-surface |  57.2 |   19.3 |   31.6 |          18 |       43 |                  51 |                   4.29 |
| before2-surface | 56.08 |   20.5 |   33.9 |          40 |     39.4 |                  52 |                    7.8 |
| before3-surface | 54.64 |   23.7 |   34.3 |          49 |     72.7 |                  42 |                  16.11 |
| after1-surface  | 57.95 |     19 |   30.6 |          11 |     36.4 |                  54 |                   2.73 |
| after2-surface  | 58.79 |   19.2 |   30.4 |           7 |     39.1 |                  55 |                   3.68 |
| after3-surface  | 56.68 |   20.4 |   33.5 |          35 |     52.8 |                  50 |                  11.86 |
| before2-jump    | 59.95 |   17.5 |   17.6 |           2 |     61.4 |                  57 |                   7.38 |
| before3-jump    | 59.95 |   18.4 |   18.7 |           4 |     47.8 |                  59 |                   3.07 |
| before4-jump    | 59.97 |   18.3 |   18.7 |           2 |     49.4 |                  59 |                   2.66 |
| after2-jump     | 59.99 |   17.5 |   17.7 |           2 |     51.8 |                  59 |                   9.27 |
| after3-jump     | 59.97 |   18.3 |   18.6 |           2 |     52.9 |                  59 |                   2.92 |
| after4-jump     | 59.97 |   18.4 |   18.7 |           3 |     43.1 |                  59 |                   2.69 |

## Frame profiles

Separate diagnostic passes recorded 43,080 frames with 0 accounting mismatches and 0 sequence gaps. The timer sanity check rejected 10 of 12 GPU series. The CPU measurements below overlap and include driver waits. They cannot establish GPU duration. The frame profiles include the first chart interaction and destination reveal and do not enter the scored results.

| Workload               |        Frames | Program links | CPU submit p95 ms | CPU submit max ms | React max ms | Worst interval ms | Max consecutive long |
| ---------------------- | ------------: | ------------: | ----------------: | ----------------: | -----------: | ----------------: | -------------------: |
| Solara approach        | 3,601 → 3,600 |         0 → 0 |         2.8 → 2.8 |         6.2 → 3.8 |        0 → 0 |       21.8 → 18.8 |                0 → 0 |
| Solara visit           | 3,600 → 3,599 |         0 → 0 |             3 → 3 |         7.5 → 7.2 |    4.3 → 4.2 |       43.7 → 44.4 |                1 → 1 |
| Helios Arrivals        | 3,601 → 3,601 |         0 → 0 |         2.8 → 2.5 |         5.9 → 6.5 |        0 → 0 |       18.8 → 18.8 |                0 → 0 |
| Helios terminal walk   | 3,601 → 3,601 |         0 → 0 |         4.5 → 2.6 |         7.4 → 7.6 |    5.2 → 3.5 |       18.7 → 18.7 |                0 → 0 |
| Helios surface docking | 3,485 → 3,592 |         0 → 0 |         3.1 → 2.9 |         6.4 → 6.3 |      7 → 7.1 |       35.5 → 33.3 |                1 → 0 |
| Solara to Vesper       | 3,599 → 3,600 |       26 → 26 |           2.4 → 2 |       24.9 → 12.9 |     31 → 7.9 |       41.5 → 48.7 |                1 → 1 |

- **Solara visit.** The longest profiled interval began 20.183 s into the minute. The pilot and pad state was walking / landed. Submission took 1.9 ms and the React counter recorded 0 ms. These counters may describe only part of the gap.
- **Helios surface docking.** The longest profiled interval began 10.377 s into the minute. The pilot and pad state was flight / aligning. Submission took 2.6 ms and the React counter recorded 0 ms. These counters may describe only part of the gap.
- **Solara to Vesper.** The longest profiled interval began 0.0 s into the minute. The pilot and pad state was flight / none. Submission took 1 ms and the React counter recorded 0.1 ms. These counters may describe only part of the gap.

| Surface profile stage |     Intervals | Long frames | Peak CPU submit ms |
| --------------------- | ------------: | ----------: | -----------------: |
| none                  |       13 → 13 |       0 → 0 |          3.5 → 2.7 |
| aligning              |     704 → 714 |       3 → 0 |          3.8 → 4.1 |
| final                 |     180 → 187 |       8 → 0 |          3.3 → 3.7 |
| landing               |       47 → 49 |       0 → 0 |          2.9 → 2.9 |
| landed                | 2,540 → 2,628 |       1 → 0 |          6.4 → 6.3 |

| Segment         | Median terrain calls | Terrain triangles | Total calls | Shadow triangles | CPU submit p95 ms |
| --------------- | -------------------: | ----------------: | ----------: | ---------------: | ----------------: |
| Approach        |              25 → 25 |   35,200 → 35,200 |   152 → 153 |  22,604 → 22,604 |         2.8 → 2.8 |
| Visit           |              25 → 25 |   36,480 → 36,480 |   120 → 121 |  35,956 → 35,956 |             3 → 3 |
| Alignment       |              24 → 24 |   34,560 → 34,560 |   131 → 132 |  35,956 → 35,956 |         3.4 → 3.3 |
| On foot         |                2 → 2 |     1,920 → 1,920 |     69 → 70 |  35,956 → 35,956 |         2.2 → 1.9 |
| Reboarding      |                2 → 2 |     1,280 → 1,280 |   70.5 → 73 |  35,956 → 35,956 |         2.2 → 2.1 |
| Takeoff         |              11 → 11 |   17,920 → 17,920 |   113 → 114 |  35,956 → 35,956 |         2.7 → 2.8 |
| Arrivals        |              27 → 27 |   29,440 → 29,440 |   109 → 110 |            0 → 0 |         2.8 → 2.5 |
| Walk            |              26 → 26 |   28,160 → 28,160 |   104 → 105 |            0 → 0 |         4.5 → 2.6 |
| Surface docking |              25 → 25 |   35,200 → 35,200 |   144 → 145 |  34,962 → 34,962 |         3.1 → 2.9 |

### Reading the slow frames

- **Port Helios docking.** In the separate instrumented minute, three long alignment frames and eight during final approach fell to zero. The revised profile still flagged seven frames with missing scenery. The three uninstrumented minutes show why a single profile is insufficient. The revised build recorded 11, 7 and 35 long frames. All three controls ran under higher one-minute system load than their counterparts, so the FPS gain cannot be attributed entirely to this code.
- **Solara Orbital.** Reboarding p95 fell from 21.2 to 20.6 ms, but its median last frame rose from 26.7 to 29.5 ms. The revised profile peaked on foot, shortly after exiting the seat. The slowest scored visit peaked at 47.1 ms, down from 82.7 ms. The number of long intervals around seat exit still matters.
- **Solara to Vesper.** From 12.5 to 16 seconds, covering the destination handoff and reveal, the longest profiled interval fell from 41.5 to 24.0 ms. Main-camera readiness arrived at 12.66 and 12.70 seconds. Both builds linked 26 programs. The revised profile recorded its two long intervals at the start of the minute and 165 ms later, during the chart and jump command sequence. No further interval exceeded 33.4 ms through cooldown. Timing alone cannot identify the cause of the excluded 553.6 ms interruption.
- **Timer limits.** Only the two jump series passed the GPU sanity check. Their GPU p95 rose from 6.08 to 6.61 ms. The peak went from 14.18 to 15.42 ms. The CPU and GPU samples overlap. No other workload has a reliable GPU comparison.
- **Wider regressions.** Arena produced the longest valid revised interval at 192.4 ms. Its median long-frame count rose from four to five. Forest boost p99 rose by 1.7 ms and the stationary control by 0.8 ms. The control had the same peak calls and geometry on both builds. These changes warrant further investigation before release.

## Browser and lifecycle checks

The default development server ran disposable Test Realm replays outside the scored minutes.

- Ten lighting lifecycle cycles covered load cancellation, reset, resize, Low, Ultra, Custom, Adaptive and High, forced context loss and resuming a parked visit. A separate reduced-motion test exercised Medium and High. All 41 contexts reported loss on teardown. No worker survived a cycle. The program count held at 81. Heap snapshots at cycles one and ten showed the same retained object counts, including one renderer, one shadow pass and four render targets. Collected JS heap rose from 39.03 to 42.95 MiB, including 0.46 MiB over the last four cycles. This leaves long-term memory growth unresolved. Two context-loss suites each logged a warning about the loss extension.
- The travel replay reached Vesper, Aether and Solara. A separate cockpit test delayed the destination gate by 1.25 seconds in a disposable browser, then exercised five jumps with blur and focus. All five kept full coverage until a new main-camera frame was ready. The measured holds were 1.269–1.283 seconds.
- An isolated loopback authority and disposable database served two clients in a shared Test Realm and one in a separate control. The travelling pilot arrived in Vesper at 100 hull. The control retained one pilot. The 18 multiplayer integration tests passed. These checks cover isolation and behavior at local scale.
- Type checking, the production build and preview passed. Ordinary desktop flight launched and the phone and tablet checks showed the desktop notice without fetching flight resources. The production preview is a smoke test only.
- All 20 browser suites completed with 288 recorded checks. These included hangar boarding, excursions, Haven and Rime visits, emergency lighting, focus, terrain, the Lyra field walk, lighting layers and atmosphere. The first wings attempt exceeded the runner's 530-second timeout. The full retry passed.
- The unscored planetary course reached all 19 starts. Western Overlook ended in destruction at 7.4 seconds and Weather at 4.2 seconds. The original replay tried to open a Laboratory tab on the destruction screen and stopped. The harness now retains that final sample and uses the launcher to start the next route. The other 17 starts ran at least 55 seconds. This change and the matched Arrivals picture entry were added after scoring. Neither affects flight or the recorded workloads.
- The first full test run timed out on one offline walking case. All 3,116 tests across 201 files passed on the full rerun. Biome passed on all 27 files touched in this review. Repository-wide lint still reports 17 existing formatting or import errors in story documentation, Milestone 13.12, the structure laboratory guide and `eclipseDome.ts`.
- Three early server setup attempts hit navigation timeouts before measurement. After removing recursive results-directory links from the two isolated servers, both loaded before scoring. The AC record preserves these attempts separately from the rejected jump pair.
- The read-only Performance Test Realm displayed eight matching metrics per build on each of the seven routes, individual History selections, five local frame analyses, 17 paired image views and six local trajectories. The roadmap still shows four of five phases verified.

## Visual checks

Five fixed views were each captured twice per build outside the timed minutes. A comparison passes if mean absolute RGB error is at most 0.5 on a 0–255 scale and at most 0.25% of channels change by more than eight. Within-build repeats help separate animation and timing variation from changes between builds.

| Fixed view | Mean error | Channels over 8 | Primary | Repeat pair | Control repeat | Revised repeat |
| ---------- | ---------: | --------------: | ------: | ----------: | -------------: | -------------: |
| solara     |       0.14 |          0.069% |    Pass |        Pass |           Pass |           Pass |
| helios     |       0.29 |          0.116% |    Pass |        Pass |           Pass |           Pass |
| gallery    |       0.02 |          0.006% |    Pass |        Pass |           Pass |           Pass |
| arrivals   |       0.01 |          0.016% |    Pass |      Review |           Pass |         Review |
| pad        |       0.01 |          0.015% |    Pass |        Pass |           Pass |           Pass |

All five primary pairs passed. In the second Arrivals pair, 0.312% of channels changed by more than eight. The simulation times were 292 ms apart. Of 43,661 channels over threshold, 42,445 were inside the rectangle around the moving pilot (43–57% of image width, 40–80% of height). The revised build also exceeded the threshold against itself. A separate [before](../verification/milestone-13.11/13.11.5-pacing/arrivals-before-matched.png) and [after](../verification/milestone-13.11/13.11.5-pacing/arrivals-after-matched.png) replay at the same target world time landed 58 ms apart. It passed with mean error 0.041 and 0.091% of channels over eight. All originals remain unmasked.

The fixed captures show the same exterior silhouette, elevator lights, platform markings, terminal sign and window dividers. Surface approach, reboarding, travel and district images below show comparable events. Timing, HUD readouts, weather and pilot poses can differ in those views. Static images cannot rule out a single missing frame in motion.

### Side-by-side clips

The control is on the left. Both views use separate 1366 × 768 browser runs sampled at 8 Hz outside scoring. The clips show motion and scene continuity. Use the frame measurements for pacing.

- Solara Orbital [approach](../verification/milestone-13.11/13.11.5-pacing/in.mp4) and [takeoff](../verification/milestone-13.11/13.11.5-pacing/out.mp4)
- Port Helios [surface docking](../verification/milestone-13.11/13.11.5-pacing/surface.mp4)
- Vesper [hyperspace exit](../verification/milestone-13.11/13.11.5-pacing/jump.mp4)

### Full-resolution screenshots

| View               |                                                                                          Before |                                                                                         After |
| ------------------ | ----------------------------------------------------------------------------------------------: | --------------------------------------------------------------------------------------------: |
| Solara Orbital     |       [Solara Orbital before](../verification/milestone-13.11/13.11.5-pacing/solara-before.png) |       [Solara Orbital after](../verification/milestone-13.11/13.11.5-pacing/solara-after.png) |
| Elevator arcade    |     [Elevator arcade before](../verification/milestone-13.11/13.11.5-pacing/gallery-before.png) |     [Elevator arcade after](../verification/milestone-13.11/13.11.5-pacing/gallery-after.png) |
| Docking alignment  | [Docking alignment before](../verification/milestone-13.11/13.11.5-pacing/alignment-before.png) | [Docking alignment after](../verification/milestone-13.11/13.11.5-pacing/alignment-after.png) |
| Reboarding         |       [Reboarding before](../verification/milestone-13.11/13.11.5-pacing/reboarding-before.png) |       [Reboarding after](../verification/milestone-13.11/13.11.5-pacing/reboarding-after.png) |
| Port Helios        |          [Port Helios before](../verification/milestone-13.11/13.11.5-pacing/helios-before.png) |          [Port Helios after](../verification/milestone-13.11/13.11.5-pacing/helios-after.png) |
| Arrivals           |           [Arrivals before](../verification/milestone-13.11/13.11.5-pacing/arrivals-before.png) |           [Arrivals after](../verification/milestone-13.11/13.11.5-pacing/arrivals-after.png) |
| Landed pilot       |            [Landed pilot before](../verification/milestone-13.11/13.11.5-pacing/pad-before.png) |            [Landed pilot after](../verification/milestone-13.11/13.11.5-pacing/pad-after.png) |
| Surface approach   |   [Surface approach before](../verification/milestone-13.11/13.11.5-pacing/approach-before.png) |   [Surface approach after](../verification/milestone-13.11/13.11.5-pacing/approach-after.png) |
| Touchdown          |            [Touchdown before](../verification/milestone-13.11/13.11.5-pacing/landed-before.png) |            [Touchdown after](../verification/milestone-13.11/13.11.5-pacing/landed-after.png) |
| Hyperspace         |       [Hyperspace before](../verification/milestone-13.11/13.11.5-pacing/hyperspace-before.png) |       [Hyperspace after](../verification/milestone-13.11/13.11.5-pacing/hyperspace-after.png) |
| Destination reveal |   [Destination reveal before](../verification/milestone-13.11/13.11.5-pacing/reveal-before.png) |   [Destination reveal after](../verification/milestone-13.11/13.11.5-pacing/reveal-after.png) |
| Intact district    |      [Intact district before](../verification/milestone-13.11/13.11.5-pacing/intact-before.png) |      [Intact district after](../verification/milestone-13.11/13.11.5-pacing/intact-after.png) |
| Recovery district  |  [Recovery district before](../verification/milestone-13.11/13.11.5-pacing/recovery-before.png) |  [Recovery district after](../verification/milestone-13.11/13.11.5-pacing/recovery-after.png) |
| Powered            |             [Powered before](../verification/milestone-13.11/13.11.5-pacing/powered-before.png) |             [Powered after](../verification/milestone-13.11/13.11.5-pacing/powered-after.png) |
| Blackout           |           [Blackout before](../verification/milestone-13.11/13.11.5-pacing/blackout-before.png) |           [Blackout after](../verification/milestone-13.11/13.11.5-pacing/blackout-after.png) |
| Restored           |           [Restored before](../verification/milestone-13.11/13.11.5-pacing/restored-before.png) |           [Restored after](../verification/milestone-13.11/13.11.5-pacing/restored-after.png) |

In the [Performance Test Realm](../playtesting/README.md#performance), select **13.11.5 · Frame pacing** for the seven standard routes. History includes individual minutes. Local frame analysis and trajectories require the matching files under `test-results/13.11/stability-pacing/`.
