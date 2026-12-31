# Phase 13.11.5 · Docking, reboarding and hyperspace

[Milestone and targets](../milestones/milestone-13.11.md#13115--frame-time-stability) · [Data and run provenance](rendering-13.11.5-finish.json) · [Performance Test Realm](../playtesting/README.md#performance)

**Keep the phase open.** All three revised Solara visits completed reboarding without a frame over 33.4 ms. Every revised jump and surface docking run still had long frames. Port Helios improved against the matched control but remains below 59.5 FPS and below the 54.74 FPS measured before the original stability work.

| Action                       |    Before |     After |                             What still needs work |
| ---------------------------- | --------: | --------: | ------------------------------------------------: |
| Solara visit                 | 58.50 FPS | 59.97 FPS |        Three long frames per minute at the median |
| Reboarding, slowest interval |   47.7 ms |   28.5 ms |               The 16.7 ms p95 target remains open |
| Port Helios surface docking  | 50.79 FPS | 54.30 FPS |          Worst interval rose from 87.6 to 95.0 ms |
| Hyperspace, slowest interval |  157.3 ms |   84.6 ms | Three long frames at the median and p95 up 0.9 ms |

These figures use the final flight build. A separate intermediate build reached 58.00 FPS on surface docking and 59.93 FPS at Solara earlier in the day. The final change retains HUD elements through handoffs, avoids first-use locale formatting on the chart and corrects how the water pass affects shadow admission. The load and time of day also changed between series. See the [individual trials](#individual-trials) before comparing small differences.

Fourteen of 15 workloads reached a median of 59.5 FPS or higher. All 45 revised minutes missed the 16.7 ms p95 target. The stationary control had a 195.7 ms stall, up from 21.4 ms. This variation makes it difficult to attribute a single hitch to the scene alone.

## What changed

- **Solara Orbital.** The renderer keeps the flight instruments and navigation markers mounted in React Activity while the pilot walks or the tunnel hides them. The hidden instrument effects, observers and refs disconnect. The active HUD owns the pilot controls, menus and radio. The map formats whole metres without initializing locale data on the first chart opening.
- **Ship geometry.** Only opaque closed parts of the pilot's exterior can skip rear faces. The renderer welds exact vertex positions at seams, checks edge orientation and positive signed volume, and tests the camera and near plane against each animated part. Open panels, camera intersections and shadows retain both faces.
- **Port Helios.** For the detailed ocean, the depth pass marks samples that survive the foreground depth test in a second stencil bit. Only those samples need wave shading and reflections. Both passes use the same sphere and horizon test. This costs one draw and 4,992 submitted triangles when active. Without stencil or outside the detailed body the original path runs.
- **Shadow selection.** The caster budget accounts for merged terrain and subtracts the actual extra water pass before picking the six or twelve batch tier. The reported totals still include every draw.
- **Hyperspace.** Approaching a city now prepares building geometry on demand. A system handoff no longer constructs every template. Only the system subtree subscribes to the change. Preparation uses the real tunnel target, travel lamps, star field and ship materials and tracks the specific program across light changes. The renderer can prepare planet shaders while the jump runs with steering released. Pausing the journey still stops those offers. A new destination camera draw under the mask remains mandatory.

These changes leave the fixed clock, flight and walking simulation, collision, pad leases, HUD cadence, saves and network authority unchanged.

## How to read the comparison

The control is the [first stability implementation](rendering-13.11.5.md). The [data file](rendering-13.11.5-finish.json) includes the source, script and Vite configuration digests, the comparison plan, individual measurements and invalid attempts. The [intermediate experiment](frame-stability-13.11.5-intermediate.json) is summarized under `firstReview`. Its revised numbers are excluded from the final results.

One Apple M2 Pro ran macOS 26.6.2 and headless Chrome 159.0.8154.113 using ANGLE Metal at 60 Hz. Both sides used default development Vite, 1920 × 1080 CSS pixels, DPR 1.5 and fixed High. The drawing buffer was 2880 × 1620, or 2784 × 1620 in Helios Arrivals with its sidebar. The primary workloads retained the 1024² shadow target and their full cloud targets. One timed client ran at a time. The short exposure warm-up was nine seconds and general routes used twelve. The two primary minutes at each site share a launch. Profiling, builds, screenshots, motion capture and lifecycle checks ran separately.

**The pause affects comparability.** The temporary copies disappeared during the pause. The checkout still matched the frozen final build byte for byte in the source, scripts and Vite configuration. For each missing pair, the first available recorded AC control from the same baseline was selected in run order before starting the new measurements. The original control for the interrupted surface pair was also available. No intermediate revised result was substituted. The workload and settings match, but the resumed measurements could not be interleaved with fresh controls. Machine load varied substantially. These results describe the recorded sessions and cannot isolate a precise causal effect.

The 45 workload pairs contain 20 completed before the pause, one surface comparison spanning the pause and 24 using earlier baseline recordings. The recorded controls carry their original timestamps. The 90 scored minutes have 1,841 AC observations across their launches, sampled at the beginning, about every four seconds and at the end. Separate profiles never enter the medians.

The harness rejected 11 minutes with gaps over 250 ms across 10 pairs. Both sides of those pairs are excluded. The worst rejected interval was 1,534.8 ms. Those failures occurred across both builds, including controls under high machine load. Their cause is unconfirmed. Excluding them from the valid-minute statistics does not make the stalls harmless. The data preserve them in the trial list.

## Full AC comparison

Each row shows **before → after**. FPS, 1% lows, percentiles and counts are medians of three one-minute runs. The worst interval and resource peaks are maxima over the three runs. Long frames exceed 33.4 ms. The two Helios terminal routes and the surface approach are separate workloads.

| Test Realm workload    |           FPS |        1% low |      p50 ms |      p95 ms |      p99 ms | Long frames |     Worst ms |
| ---------------------- | ------------: | ------------: | ----------: | ----------: | ----------: | ----------: | -----------: |
| Solara approach        |       60 → 60 | 38.53 → 41.29 | 16.7 → 16.6 | 23.4 → 21.9 | 24.9 → 23.4 |       0 → 0 |  34.7 → 31.9 |
| Solara visit           |  58.5 → 59.97 | 26.34 → 37.97 | 16.7 → 16.6 | 23.5 → 22.4 | 27.5 → 23.7 |      15 → 3 | 168.9 → 66.3 |
| Helios Arrivals        |       60 → 60 | 45.52 → 45.83 | 16.7 → 16.7 | 18.4 → 18.8 | 20.4 → 20.7 |       0 → 0 |  25.4 → 24.8 |
| Helios terminal walk   |       60 → 60 | 43.26 → 43.02 | 16.6 → 16.6 | 21.1 → 19.4 | 22.5 → 22.2 |       0 → 0 |  26.7 → 36.3 |
| Helios surface docking |  50.79 → 54.3 | 22.55 → 26.65 | 19.5 → 18.1 | 24.9 → 21.5 |     40 → 35 |    109 → 53 |    87.6 → 95 |
| Solara to Vesper       | 59.74 → 59.97 | 35.62 → 45.64 | 16.7 → 16.7 | 17.4 → 18.3 | 17.7 → 18.6 |       7 → 3 | 157.3 → 84.6 |
| Capital flyover        | 59.98 → 59.99 | 50.85 → 49.45 | 16.7 → 16.7 |   18 → 18.3 | 18.6 → 18.6 |       0 → 0 |  35.9 → 35.6 |
| Stationary control     |    60 → 59.85 | 55.76 → 40.83 | 16.7 → 16.7 | 17.4 → 17.5 | 17.6 → 17.8 |       0 → 3 | 21.4 → 195.7 |
| Hangar docking         | 59.95 → 59.97 | 49.32 → 49.44 | 16.7 → 16.7 | 18.2 → 18.3 | 18.6 → 18.6 |       2 → 2 | 57.9 → 152.3 |
| High orbit             |       60 → 60 | 52.83 → 52.45 | 16.7 → 16.7 | 17.5 → 17.5 | 17.8 → 17.7 |       0 → 0 |  47.3 → 74.3 |
| Entry                  | 59.99 → 59.87 | 50.19 → 39.58 | 16.7 → 16.7 | 17.5 → 17.6 | 17.8 → 18.3 |       0 → 4 |      50 → 82 |
| Low flight             |       60 → 60 | 53.21 → 52.75 | 16.7 → 16.7 | 18.3 → 18.3 | 18.6 → 18.6 |       0 → 0 |    67.2 → 85 |
| Forest boost           | 59.97 → 59.97 | 44.89 → 48.85 | 16.7 → 16.7 | 18.3 → 18.3 | 18.6 → 18.7 |       1 → 1 |   80.7 → 171 |
| Debris                 |       60 → 60 | 51.68 → 52.71 | 16.7 → 16.7 | 17.6 → 17.5 | 18.4 → 17.7 |       0 → 0 |  94.1 → 35.7 |
| Arena                  | 59.92 → 59.94 | 43.89 → 45.67 | 16.7 → 16.7 | 18.2 → 18.2 | 18.8 → 18.6 |       5 → 4 | 109.9 → 60.4 |

Readiness is the time to the last scenario or initial site launch, outside the scored window. It does not imply a cold operating-system or driver cache. The visual allocation is the tracked incremental budget. A nonzero missing-tile count fails the coverage target even if a screenshot looks complete.

| Workload               |      Ready ms |  Over 16.7 ms |  Over 20 ms |     Draws |         Triangles |    Visual MiB | Missing tiles |
| ---------------------- | ------------: | ------------: | ----------: | --------: | ----------------: | ------------: | ------------: |
| Solara approach        | 3,430 → 3,467 | 1,826 → 1,752 |   545 → 557 | 154 → 155 | 849,098 → 854,090 | 29.59 → 28.01 |         0 → 0 |
| Solara visit           | 3,430 → 3,467 | 1,788 → 1,678 |   626 → 527 | 155 → 157 | 848,494 → 853,490 | 31.59 → 30.01 |         0 → 0 |
| Helios Arrivals        | 4,233 → 4,248 | 1,756 → 1,734 |     47 → 62 | 108 → 109 | 404,144 → 409,136 | 25.02 → 23.18 |         0 → 0 |
| Helios terminal walk   | 4,233 → 4,248 | 1,718 → 1,751 |   249 → 105 | 108 → 109 | 405,928 → 410,902 | 25.30 → 23.46 |         0 → 0 |
| Helios surface docking | 3,166 → 2,854 | 2,763 → 2,794 | 1,038 → 305 | 162 → 163 | 501,026 → 505,958 | 26.90 → 25.07 |         1 → 1 |
| Solara to Vesper       | 1,976 → 1,989 | 1,791 → 1,666 |      13 → 9 |   71 → 71 | 155,097 → 155,097 |  9.06 → 31.95 |         0 → 0 |
| Capital flyover        | 2,633 → 2,623 | 1,773 → 1,525 |       5 → 7 | 158 → 159 | 477,938 → 480,360 | 27.28 → 26.30 |         6 → 5 |
| Stationary control     |     856 → 970 | 1,755 → 1,777 |      0 → 10 |   44 → 44 |   12,170 → 12,170 |   3.00 → 3.00 |         0 → 0 |
| Hangar docking         | 3,061 → 3,015 | 1,784 → 1,592 |       3 → 5 | 147 → 148 | 773,506 → 778,498 | 29.85 → 28.27 |         0 → 0 |
| High orbit             | 2,538 → 2,778 | 1,796 → 1,779 |       1 → 3 |   37 → 37 |   45,706 → 45,706 | 17.65 → 16.56 |         0 → 0 |
| Entry                  | 2,738 → 4,075 | 1,790 → 1,759 |      8 → 21 |   93 → 94 | 223,124 → 227,476 | 31.57 → 30.74 |       14 → 14 |
| Low flight             | 2,526 → 2,513 | 1,779 → 1,673 |       1 → 1 |   89 → 90 | 185,512 → 190,504 | 24.79 → 23.70 |         1 → 1 |
| Forest boost           | 2,231 → 2,732 | 1,764 → 1,617 |     31 → 11 |  99 → 100 | 292,340 → 297,328 | 32.00 → 32.00 |         8 → 8 |
| Debris                 |     882 → 991 | 1,764 → 1,787 |       1 → 2 |   59 → 59 |   22,782 → 22,782 |   3.00 → 3.00 |         0 → 0 |
| Arena                  |     867 → 874 | 1,730 → 1,624 |      11 → 9 |   79 → 79 |   60,086 → 60,124 |   3.00 → 3.00 |         0 → 0 |

| Missed gate                       | Before | After |
| --------------------------------- | -----: | ----: |
| Minutes below 59.5 FPS            |      7 |     6 |
| Minutes with p95 above 16.7 ms    |     45 |    45 |
| Minutes with p99 above 20 ms      |     15 |    14 |
| Minutes with a frame over 33.4 ms |     24 |    26 |
| Routes over 180 calls             |      0 |     0 |
| Routes over 350,000 triangles     |      7 |     7 |
| Routes over 32 MiB                |      0 |     0 |
| Routes missing at least one tile  |      5 |     5 |

### Regressions to review

- **Higher median p95 in ms** — Helios Arrivals (+0.4), Solara to Vesper (+0.9), Capital flyover (+0.3), Stationary control (+0.1), Hangar docking (+0.1), Entry (+0.1).
- **Higher median p99 in ms** — Helios Arrivals (+0.3), Solara to Vesper (+0.9), Stationary control (+0.2), Entry (+0.5), Forest boost (+0.1).
- **More long intervals at the median** — Stationary control (+3), Entry (+4).
- **Growth above an already exceeded geometry limit, in triangles** — Solara approach (+4,992), Solara visit (+4,996), Helios Arrivals (+4,992), Helios terminal walk (+4,974), Helios surface docking (+4,932), Capital flyover (+2,422), Hangar docking (+4,992).

The extra water pass accounts for 4,992 triangles when active. Visibility, terrain and building residency vary over time, so route peaks need not change by exactly that amount. This tradeoff is still a geometry regression against the phase budget. The browser does not establish a GPU-time saving.

## Individual trials

The first group covers the complete Solara visit. The reboarding interval ends at the seated handoff. The handoff itself was over 33.4 ms in every control and below it in every revised trial. The visit still includes other stalls around boarding and the first map interaction.

| Visit run      |   FPS | Reboard frames | Reboard p95 ms | Last frame ms | Reboard long | Whole visit long | Worst second frames |
| -------------- | ----: | -------------: | -------------: | ------------: | -----------: | ---------------: | ------------------: |
| before1-solara |  58.5 |            179 |           25.1 |          46.7 |            1 |               15 |                  44 |
| before5-solara |    57 |            153 |           32.4 |            46 |            5 |               36 |                  38 |
| before6-solara | 59.14 |            183 |           26.7 |          47.7 |            1 |                4 |                  46 |
| after1-solara  | 59.94 |            210 |             21 |          26.6 |            0 |                5 |                  58 |
| after5-solara  | 59.99 |            211 |           20.9 |          26.7 |            0 |                2 |                  59 |
| after6-solara  | 59.97 |            210 |           21.4 |          28.5 |            0 |                3 |                  59 |

| Visit stage       |         Duration ms |      p95 ms | Median worst ms | Long frames |
| ----------------- | ------------------: | ----------: | --------------: | ----------: |
| none/seated       |       166.1 → 176.9 |   27 → 25.1 |       27 → 25.1 |       0 → 0 |
| aligning/seated   | 11,596.6 → 11,598.3 | 23.2 → 21.4 |     40.4 → 25.2 |       3 → 0 |
| final/seated      |   3,198.1 → 3,101.1 |   21 → 20.8 |     22.7 → 22.3 |       0 → 0 |
| landing/seated    |         746.1 → 801 |   21.1 → 21 |     21.9 → 21.9 |       0 → 0 |
| landed/seated     |         50.6 → 42.6 | 50.6 → 42.6 |     50.6 → 42.6 |       1 → 1 |
| landed/exiting    |   2,962.2 → 2,971.4 |   24.9 → 21 |     34.1 → 37.6 |       1 → 1 |
| landed/walking    |   1,540.8 → 1,539.5 | 19.5 → 21.7 |     36.2 → 40.3 |       1 → 1 |
| landed/entering   |   3,533.6 → 3,501.8 |   26.7 → 21 |     46.7 → 26.7 |       1 → 0 |
| taking-off/seated |   4,012.4 → 4,028.4 | 22.8 → 22.9 |       26.9 → 25 |       0 → 0 |

Repeated stage names use their first occurrence in this table. The data retain the complete sequence, including the seated frame before takeoff and the hold after release. For the primary exposure minutes the longest run of consecutive long frames was 3 → 1.

| Run             |   FPS | p95 ms | p99 ms | Long frames | Worst ms | Worst second frames | One-minute load median |
| --------------- | ----: | -----: | -----: | ----------: | -------: | ------------------: | ---------------------: |
| before1-surface | 51.21 |   23.8 |   36.7 |          75 |     62.4 |                  44 |                   8.88 |
| before2-surface | 50.79 |   24.9 |     40 |         111 |     73.8 |                  44 |                   34.2 |
| before3-surface | 49.66 |   26.7 |   40.7 |         109 |     87.6 |                  44 |                  40.22 |
| after1-surface  | 53.63 |   23.3 |     35 |          53 |     44.7 |                  45 |                   7.21 |
| after2-surface  |  54.3 |   21.5 |     36 |          70 |       95 |                  48 |                  36.64 |
| after3-surface  | 56.69 |     19 |   33.1 |          28 |     43.2 |                  54 |                   5.95 |
| before2-jump    | 59.75 |   17.4 |   17.7 |           3 |    157.3 |                  50 |                  16.32 |
| before5-jump    | 59.74 |   17.3 |   17.7 |           7 |    155.9 |                  50 |                   3.09 |
| before6-jump    | 59.72 |   18.3 |   18.8 |           7 |    152.2 |                  50 |                   1.84 |
| after2-jump     | 59.77 |   17.6 |   17.8 |           8 |     84.6 |                  53 |                  32.17 |
| after5-jump     | 59.97 |   18.3 |   18.6 |           2 |     49.9 |                  58 |                   4.77 |
| after6-jump     | 59.97 |   18.3 |   18.6 |           3 |     56.8 |                  58 |                  12.46 |

All surface runs reached a landed lease at approximately 16.5–17.0 seconds. The rest of each minute includes the landed hold. Every scored jump reached Vesper and returned to idle. The jump includes the chart, acceleration, transit, arrival and recovery. The control and revised frame profiles below isolate the transition work.

### Historical context

Published after-build medians on the same hardware are shown separately. The diagnostics and batching controls were captured in earlier sessions.

| Workload · FPS         | Diagnostics | Batching | First stability build | Intermediate | Final |
| ---------------------- | ----------: | -------: | --------------------: | -----------: | ----: |
| Solara approach        |       60.01 |       60 |                    60 |           60 |    60 |
| Solara visit           |       58.74 |    58.97 |                 59.07 |        59.93 | 59.97 |
| Helios Arrivals        |          60 |       60 |                    60 |           60 |    60 |
| Helios terminal walk   |          60 |       60 |                    60 |           60 |    60 |
| Helios surface docking |       49.86 |    53.66 |                 54.21 |           58 |  54.3 |
| Solara to Vesper       |           — |        — |                 59.69 |        59.94 | 59.97 |
| Capital flyover        |       59.97 |    59.97 |                 59.99 |        59.99 | 59.99 |
| Stationary control     |          60 |       60 |                    60 |           60 | 59.85 |

## Frame profiles

Separate diagnostic passes recorded 42,697 frames with 0 accounting mismatches and 0 sequence gaps. The timer sanity check rejected 12 of 12 GPU series. The CPU measurements below overlap and include driver waits. They cannot establish GPU duration. The jump profiles include the first chart interaction and destination reveal. All profiles are excluded from scoring.

| Workload               |        Frames | Program links | CPU submit p95 ms | CPU submit max ms | React max ms | Worst interval ms | Max consecutive long |
| ---------------------- | ------------: | ------------: | ----------------: | ----------------: | -----------: | ----------------: | -------------------: |
| Solara approach        | 3,601 → 3,601 |         0 → 0 |         2.7 → 2.6 |         6.3 → 3.4 |        0 → 0 |       37.7 → 23.9 |                1 → 0 |
| Solara visit           | 3,549 → 3,599 |         2 → 0 |         2.9 → 2.9 |         9.2 → 7.1 |    4.7 → 5.7 |       40.9 → 42.3 |                1 → 1 |
| Helios Arrivals        | 3,601 → 3,601 |         0 → 0 |         2.7 → 2.9 |         6.3 → 5.5 |        0 → 0 |         19 → 18.7 |                0 → 0 |
| Helios terminal walk   | 3,601 → 3,601 |         0 → 0 |         4.4 → 2.8 |         6.9 → 5.6 |    6.3 → 6.6 |       22.6 → 27.3 |                0 → 0 |
| Helios surface docking | 3,302 → 3,459 |         0 → 0 |         3.1 → 3.2 |         6.3 → 3.9 |    6.3 → 6.6 |       60.7 → 36.3 |                1 → 1 |
| Solara to Vesper       | 3,583 → 3,599 |       29 → 26 |         2.8 → 1.5 |      132.1 → 25.4 |    66.5 → 30 |      148.3 → 37.5 |                1 → 1 |

- **Solara visit.** The longest profiled interval began 15.715 s into the minute. The pilot and pad states were seated / landed. Submission took 2.9 ms and the React counter recorded 0 ms. These counters may describe only part of the gap.
- **Helios surface docking.** The longest profiled interval began 9.146 s into the minute. The pilot and pad states were flight / aligning. Submission took 2.4 ms and the React counter recorded 0 ms. These counters may describe only part of the gap.
- **Solara to Vesper.** The longest profiled interval began 14.381 s into the minute. The pilot and pad states were flight / none. Submission took 1.2 ms and the React counter recorded 30 ms. These counters may describe only part of the gap.

In two additional instrumented visits, the React callback at the seat handoff took 15.9 ms on the intermediate build and 7.5 ms after retaining the instruments. The callbacks were sampled outside scoring. They explain part of the benefit, while the timed reboarding stages provide the repeat measurements.

The jump profile recorded 8 → 0 program links on the first frame. The Vesper ready event arrived at 12.86 → 12.65 s. A development probe during implementation also saw a roughly half-second first-use wait. The official controls include a rejected 657 ms jump gap, so the valid-minute maxima do not bound cold stalls.

| Surface profile stage |     Intervals | Long frames | Peak CPU submit ms |
| --------------------- | ------------: | ----------: | -----------------: |
| none                  |       14 → 12 |       2 → 0 |          2.6 → 3.5 |
| aligning              |     660 → 700 |     49 → 10 |          3.9 → 3.9 |
| final                 |     169 → 180 |      16 → 5 |          3.6 → 3.6 |
| landing               |       45 → 46 |       2 → 0 |          3.5 → 3.3 |
| landed                | 2,413 → 2,520 |       2 → 2 |          6.3 → 3.8 |

| Segment         | Median terrain calls | Terrain triangles | Total calls | Shadow triangles | CPU submit p95 ms |
| --------------- | -------------------: | ----------------: | ----------: | ---------------: | ----------------: |
| Approach        |              25 → 25 |   35,200 → 35,200 |   151 → 152 |  22,604 → 22,604 |         2.7 → 2.6 |
| Visit           |              25 → 25 |   36,480 → 36,480 |   119 → 120 |  35,956 → 35,956 |         2.9 → 2.9 |
| Alignment       |              24 → 24 |   34,560 → 34,560 |   130 → 131 |  35,956 → 27,524 |         3.2 → 3.2 |
| On foot         |                2 → 2 |     1,920 → 1,280 |     69 → 69 |  35,956 → 35,956 |           2 → 2.1 |
| Reboarding      |                2 → 2 |     1,280 → 1,280 |     70 → 71 |  35,956 → 35,956 |           3.7 → 2 |
| Takeoff         |              11 → 11 |   17,920 → 17,920 |   112 → 113 |  35,956 → 35,956 |         2.8 → 2.8 |
| Arrivals        |              27 → 27 |   29,440 → 29,440 |   108 → 109 |            0 → 0 |         2.7 → 2.9 |
| Walk            |              26 → 26 |   28,160 → 28,160 |   103 → 104 |            0 → 0 |         4.4 → 2.8 |
| Surface docking |              25 → 25 |   35,200 → 35,200 |   143 → 144 |  34,962 → 34,962 |         3.1 → 3.2 |

These are medians over moving frames. The camera, worker publication and caster updates can differ between trials. A different median of shadow triangles is a reason to compare the same pose and shadow target.

## Visual checks

The primary comparison uses five full-resolution PNG pairs. Flags start above a mean absolute difference of 0.5/255 or more than 0.25% of RGB channels changing by over eight. All five primary pairs passed. Capture was separate from timing.

| View                      |                                                                             Before |                                                                            After | Mean / 255 | Above eight |
| ------------------------- | ---------------------------------------------------------------------------------: | -------------------------------------------------------------------------------: | ---------: | ----------: |
| Solara Orbital            |         [Before](../verification/milestone-13.11/13.11.5-finish/solara-before.png) |         [After](../verification/milestone-13.11/13.11.5-finish/solara-after.png) |     0.1744 |     0.0599% |
| Port Helios               |         [Before](../verification/milestone-13.11/13.11.5-finish/helios-before.png) |         [After](../verification/milestone-13.11/13.11.5-finish/helios-after.png) |     0.2847 |     0.1112% |
| Elevator gallery          |        [Before](../verification/milestone-13.11/13.11.5-finish/gallery-before.png) |        [After](../verification/milestone-13.11/13.11.5-finish/gallery-after.png) |     0.1832 |     0.1704% |
| Arrivals                  |       [Before](../verification/milestone-13.11/13.11.5-finish/arrivals-before.png) |       [After](../verification/milestone-13.11/13.11.5-finish/arrivals-after.png) |     0.0236 |     0.0319% |
| P-8 on foot               |            [Before](../verification/milestone-13.11/13.11.5-finish/pad-before.png) |            [After](../verification/milestone-13.11/13.11.5-finish/pad-after.png) |      0.006 |     0.0157% |
| Helios · 16-block recheck | [Before](../verification/milestone-13.11/13.11.5-finish/helios-before-matched.png) | [After](../verification/milestone-13.11/13.11.5-finish/helios-after-matched.png) |     0.3746 |     0.1791% |

The extra Helios capture timed out on its first attempt. The retry matched 16 blocks, 14 cloud steps, 269,280 cloud pixels and the 1024² star map. An unconditioned repeat had only 11 cloud steps on the revised side and flagged 4.926% of channels. It remains in the data as a mismatched capture. The primary Helios pair used 14 steps.

The Arrivals repeat also flagged a difference. The control changed by 0.295% on repeat and the second pair by 0.303%. The pilot region accounts for 28,339 of 42,402 flagged channels in the latter. The outside region changed by 0.111%, against 0.113% on the repeated control.

### Flight and lighting comparisons

These captures show matching actions at nearby times. They are unsuitable for an exact pixel match. Both reboarding captures show the pilot entering and both travel sequences show the covered crossing and Vesper reveal.

| View              |                                                                         Before |                                                                        After |
| ----------------- | -----------------------------------------------------------------------------: | ---------------------------------------------------------------------------: |
| Solara alignment  |  [Before](../verification/milestone-13.11/13.11.5-finish/alignment-before.png) |  [After](../verification/milestone-13.11/13.11.5-finish/alignment-after.png) |
| Solara reboarding | [Before](../verification/milestone-13.11/13.11.5-finish/reboarding-before.png) | [After](../verification/milestone-13.11/13.11.5-finish/reboarding-after.png) |
| Helios descent    |   [Before](../verification/milestone-13.11/13.11.5-finish/approach-before.png) |   [After](../verification/milestone-13.11/13.11.5-finish/approach-after.png) |
| Helios landed     |     [Before](../verification/milestone-13.11/13.11.5-finish/landed-before.png) |     [After](../verification/milestone-13.11/13.11.5-finish/landed-after.png) |
| Solara to Vesper  | [Before](../verification/milestone-13.11/13.11.5-finish/hyperspace-before.png) | [After](../verification/milestone-13.11/13.11.5-finish/hyperspace-after.png) |
| Vesper arrival    |     [Before](../verification/milestone-13.11/13.11.5-finish/reveal-before.png) |     [After](../verification/milestone-13.11/13.11.5-finish/reveal-after.png) |
| City powered      |    [Before](../verification/milestone-13.11/13.11.5-finish/powered-before.png) |    [After](../verification/milestone-13.11/13.11.5-finish/powered-after.png) |
| Blackout          |   [Before](../verification/milestone-13.11/13.11.5-finish/blackout-before.png) |   [After](../verification/milestone-13.11/13.11.5-finish/blackout-after.png) |
| Power restored    |   [Before](../verification/milestone-13.11/13.11.5-finish/restored-before.png) |   [After](../verification/milestone-13.11/13.11.5-finish/restored-after.png) |
| Intact district   |     [Before](../verification/milestone-13.11/13.11.5-finish/intact-before.png) |     [After](../verification/milestone-13.11/13.11.5-finish/intact-after.png) |
| Recovery start    |   [Before](../verification/milestone-13.11/13.11.5-finish/recovery-before.png) |   [After](../verification/milestone-13.11/13.11.5-finish/recovery-after.png) |
| Part inspection   |    [Before](../verification/milestone-13.11/13.11.5-finish/partial-before.png) |    [After](../verification/milestone-13.11/13.11.5-finish/partial-after.png) |

The motion clips place the control on the left and the final build on the right, sampled eight times per second. The hangar outline, canopy, port signage and skyline remained consistent in the sampled frames. Cloud texture, worker publication and animation phase differ. Sampling cannot rule out a defect lasting a single frame.

| Location       |                                                                               Inbound |                                                                      Return |
| -------------- | ------------------------------------------------------------------------------------: | --------------------------------------------------------------------------: |
| Solara Orbital |         [Enter the hangar](../verification/milestone-13.11/13.11.5-finish/bay-in.mp4) |        [Depart](../verification/milestone-13.11/13.11.5-finish/bay-out.mp4) |
| Port Helios    |   [Walk through Arrivals](../verification/milestone-13.11/13.11.5-finish/walk-in.mp4) |    [Walk back](../verification/milestone-13.11/13.11.5-finish/walk-out.mp4) |
| Solara Orbital |      [Approach the hull](../verification/milestone-13.11/13.11.5-finish/flyby-in.mp4) |   [Back away](../verification/milestone-13.11/13.11.5-finish/flyby-out.mp4) |
| Port Helios    | [Approach the skyline](../verification/milestone-13.11/13.11.5-finish/skyline-in.mp4) | [Back away](../verification/milestone-13.11/13.11.5-finish/skyline-out.mp4) |

## Lifecycle and functionality

Type checking, production bundling, 3,111 unit tests and 18 multiplayer integration tests passed. Repository lint still reports pre-existing findings in the story documents, Milestone 13.12, structure laboratory guide and eclipse dome code. The run log preserves an early type-check failure and a timed-out matched capture. Both passed on retry.

The 21 browser suites recorded 278 checks across both builds, including flight and focus, indoor and field walking, wings, repair, terrain, weather, the lighting phases, travel, context loss and production preview. Additional checks covered Medium and High, resize, reduced motion and the visibility overlay. Both builds reported an unavailable WEBGL_lose_context extension on some cleanup calls. The separate recovery replay passed.

| Ten visit and reset cycles       |       Control |       Revised |
| -------------------------------- | ------------: | ------------: |
| Shader programs per visit        |            76 |            79 |
| Textures per visit               |         28–29 |            29 |
| Geometries per visit             |       103–107 |       105–107 |
| Observed contexts opened / lost  |       42 / 42 |       41 / 41 |
| Workers left after teardown      |             0 |             0 |
| Collected heap, first → last MiB | 38.84 → 43.26 | 38.94 → 42.93 |

The program count stayed constant within each series. Heap usage grew on both sides, so these ten visits cannot establish long-session stability. The instrumentation check deleted all 508 queries and retired all 504 fences. With profiling off it issued neither.

A separate assisted cockpit replay injected a 1.25 s delay in the visual readiness gate and dispatched blur and focus on each crossing. The sequence visited Vesper, Aether, Solara, Vesper and Solara. Each leg logged 78 masked destination frames before readiness. Each first reveal reported the expected system and a ready destination. The ordinary travel suite ran separately. The timing runs used the unmodified chart controls.

The isolated multiplayer replay used a loopback authority and disposable database. Two clients shared a Test Realm room, an isolated control retained one pilot, and the travelling pilot reached Vesper and landed with 100 hull. These are local functional results.

### Performance Test Realm

The read-only **13.11.5 · Stability review** loaded the seven route comparisons. All eight displayed metrics for both builds matched the report on each route. History opened all seven scenarios. Frame analysis loaded the five available local traces. Both sides of the three trajectory views loaded, and all 18 screenshot pairs decoded at full resolution. The dashboard reads local evidence. It does not launch a new benchmark. The remaining eight workloads, including hyperspace, appear in the full comparison above.

## Release decision

**Milestone 13.11 remains at four of five phases verified.** Retest the first docking interaction, sustained pad alignment and the chart and reveal intervals. The surface route still misses the delivery target, and the extra submitted water geometry increases already over-budget peaks. Verify coverage and obtain trustworthy GPU measurements before certifying sustained 60 FPS.
