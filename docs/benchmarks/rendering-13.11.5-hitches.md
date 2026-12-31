# Phase 13.11.5 · Hitch review on AC power

**Phase 13.11.5 remains open.** Across 45 scored minutes per build the count of frames over 33.4 ms fell from **192 to 121**. Nineteen revised minutes still had at least one such frame, down from 26. Every revised minute missed the 16.7 ms p95 target. Seven routes exceeded 350,000 triangles, five reported missing scenery and nine of 14 profiled GPU series failed the timing sanity check. All revised routes stayed within 180 draw calls.

- Combat had **10 → 0** long frames across three scored runs. The separate instrumented run still caught one at respawn.
- Hyperspace had **9 → 3** across three runs. The worst scored interruption fell from **105.5 to 43.6 ms**. All three revised jumps still crossed 33.4 ms.
- The Solara visit went from **4 → 2** long frames at the median. The third revised visit had 16. The sum across all visits rose from **15 to 18**, including a 39.3 ms reboarding frame.
- Port Helios docking improved from **56.00 → 56.46 FPS** at the median. All three revised runs remained below 59.5 FPS. The worst single frame increased from **82.5 to 109.7 ms**.

These are paired measurements from this run. The same code can vary with host load and browser scheduling. Historical results come from different sessions.

## What changed

- **Boarding.** A complete boarding request now bounds the samples along its route once. Oriented boxes entirely outside that envelope cannot intersect the pilot. The envelope includes the turn of each capsule. The remaining boxes still receive the full sweep. Each subsequent tick checks live obstacles, including moving gates.
- **Travel.** Search and flight controls mount immediately. React can interrupt the first render of the chart grid and survey globe. Shader preparation now distinguishes lake and ocean winding, includes rings, backdrop and dust, and waits for station instance colors. Preparation uses the existing spare-frame budget. Travel, readiness and reveal timing still follow the simulation.
- **Combat.** The instrument tree and marker pool survive the destruction screen. React disconnects the hidden instrument effects. Stable combat slots and meters avoid unrelated rerenders. A short-lived worker renders impact and destruction samples using the same synthesis functions. An early hit can still render the needed cue immediately. Teardown terminates the worker and rejects late results.
- **Atmosphere.** Each sky ray computes its scattering phase once and reuses the sample density for the sun path. Opaque haze reuses the midpoint density. The deterministic 64 KiB terrain pattern is computed once at module load. Each mounted terrain owns a separate copy and disposes its own GPU texture. All samples, texture resolution, cloud targets, geometry, lamp contributions, shadow taps and exposure settings remain in place. An experimental distance test on local lights was removed after the surface probe showed no gain.

## Test method

Apple M2 Pro, macOS 26.6.2, Chrome 159.0.8154.113, ANGLE Metal, headless, AC, 60 Hz. High quality at 1920 × 1080 CSS pixels and DPR 1.5. The flight buffer is 2880 × 1620, or 2784 × 1620 with the terminal inspector. The 1024 px shadow minimum and full cloud target were checked on every site run. Each site retained its 3 MiB exposure allocation.

Two frozen trees from the same checkout served the previous [frame pacing review](rendering-13.11.5-pacing.md) implementation and this revision. Source digests begin with `d15229211f40` and `98b2a719df2b`. The harness and Vite configuration match. Both servers loaded the development modules before scoring. A fresh browser ran each launch, with order reversed between rounds. Each site launch covers two consecutive workloads. Diagnostics and screenshot capture ran separately.

All 78 scored launches used AC power across 1,831 readings, sampled about every four seconds. The widest sampling gap was 5 seconds. The 39 accepted pairs cover 15 workloads × three minutes × two builds. The [machine-readable record](rendering-13.11.5-hitches.json) includes setup, power, load, trial order, profiles and exclusions. Variations in machine load and simulation timing can change the tails. Small differences from three samples do not establish causality.

## Full AC comparison

Each row shows **before → after**. FPS, 1% lows, percentiles and counts are medians of three one-minute runs. The worst interval and resource peaks are maxima over the three runs. Long frames exceed 33.4 ms. The two Helios terminal routes and the surface approach are separate workloads.

| Test Realm workload    |           FPS |        1% low |      p50 ms |      p95 ms |      p99 ms | Long frames |      Worst ms |
| ---------------------- | ------------: | ------------: | ----------: | ----------: | ----------: | ----------: | ------------: |
| Solara approach        |       60 → 60 | 41.71 → 43.47 | 16.6 → 16.7 | 21.8 → 21.6 | 23.4 → 22.4 |       0 → 0 |   37.3 → 29.4 |
| Solara visit           |    59.82 → 60 | 33.54 → 40.67 | 16.6 → 16.6 |     22 → 22 | 23.7 → 23.4 |       4 → 2 | 159.9 → 110.1 |
| Helios Arrivals        |       60 → 60 | 51.52 → 48.65 | 16.7 → 16.6 | 17.9 → 17.9 | 18.6 → 19.2 |       0 → 0 |   34.5 → 24.6 |
| Helios terminal walk   |    59.97 → 60 | 41.51 → 49.44 | 16.7 → 16.6 | 18.1 → 18.1 | 20.2 → 19.5 |       2 → 0 |   70.9 → 67.2 |
| Helios surface docking |    56 → 56.46 | 27.19 → 27.18 | 17.3 → 17.4 | 21.8 → 20.6 | 33.9 → 33.3 |     40 → 30 |  82.5 → 109.7 |
| Solara to Vesper       | 59.95 → 59.99 | 50.58 → 52.93 | 16.7 → 16.7 | 17.4 → 17.5 | 17.6 → 17.7 |       2 → 1 |  105.5 → 43.6 |
| Capital flyover        | 59.97 → 59.99 | 47.57 → 50.15 | 16.7 → 16.7 | 17.8 → 17.5 | 19.4 → 17.9 |       1 → 0 |    104.9 → 36 |
| Stationary control     |       60 → 60 | 56.33 → 55.23 | 16.7 → 16.7 | 17.4 → 17.6 | 17.6 → 17.8 |       0 → 0 |   20.1 → 18.7 |
| Hangar docking         | 59.87 → 59.95 | 43.67 → 48.37 | 16.7 → 16.7 | 18.3 → 17.5 | 18.6 → 18.6 |       2 → 1 |   97.5 → 40.4 |
| High orbit             |       60 → 60 | 55.31 → 55.93 | 16.7 → 16.7 | 17.5 → 17.5 | 17.7 → 17.7 |       0 → 0 |   21.3 → 20.4 |
| Entry                  | 59.95 → 59.99 |  49.15 → 50.3 | 16.7 → 16.7 | 17.5 → 17.5 | 17.7 → 17.8 |       1 → 1 |     83 → 34.8 |
| Low flight             |    60 → 59.99 | 54.11 → 53.88 | 16.7 → 16.7 | 17.4 → 17.5 | 17.7 → 17.7 |       0 → 0 |   28.7 → 41.1 |
| Forest boost           | 59.97 → 59.97 | 48.92 → 52.33 | 16.7 → 16.7 | 17.5 → 17.5 | 18.4 → 17.7 |       1 → 1 |     54.5 → 47 |
| Debris                 |       60 → 60 |  54.1 → 54.25 | 16.7 → 16.7 | 17.4 → 17.5 | 17.7 → 17.7 |       0 → 0 |   41.3 → 31.7 |
| Arena                  |    59.97 → 60 | 47.27 → 54.61 | 16.7 → 16.7 | 17.5 → 17.5 | 17.7 → 17.7 |       3 → 0 |   63.2 → 31.8 |

Readiness is the time to the last scenario or initial site launch, outside the scored window. It does not imply a cold operating-system or driver cache. The visual allocation is the tracked incremental budget. A nonzero missing-tile count fails the coverage target even if a screenshot looks complete.

| Workload               |      Ready ms |  Over 16.7 ms | Over 20 ms |     Draws |         Triangles |    Visual MiB | Missing tiles |
| ---------------------- | ------------: | ------------: | ---------: | --------: | ----------------: | ------------: | ------------: |
| Solara approach        | 4,633 → 3,520 | 1,734 → 1,740 |  514 → 531 | 156 → 156 | 850,538 → 850,538 | 28.01 → 28.01 |         0 → 0 |
| Solara visit           | 4,633 → 3,520 | 1,669 → 1,724 |  536 → 506 | 156 → 157 | 849,916 → 849,930 | 30.01 → 30.01 |         0 → 0 |
| Helios Arrivals        | 4,900 → 4,784 | 1,735 → 1,696 |     8 → 24 | 110 → 110 | 405,584 → 405,584 | 23.18 → 23.18 |         0 → 0 |
| Helios terminal walk   | 4,900 → 4,784 | 1,762 → 1,715 |    43 → 17 | 110 → 110 | 407,342 → 407,338 | 23.46 → 23.46 |         0 → 0 |
| Helios surface docking | 3,129 → 3,089 | 2,597 → 2,459 |  311 → 212 | 164 → 164 | 502,342 → 502,662 | 25.07 → 25.07 |         1 → 1 |
| Solara to Vesper       | 2,155 → 2,004 | 1,654 → 1,712 |      4 → 4 |   71 → 71 | 150,825 → 150,825 | 31.95 → 31.75 |         0 → 0 |
| Capital flyover        | 2,955 → 2,676 | 1,695 → 1,595 |    26 → 10 | 160 → 160 | 479,258 → 479,358 | 26.28 → 26.21 |         7 → 5 |
| Stationary control     |     930 → 863 | 1,652 → 1,682 |      0 → 0 |   44 → 44 |   12,170 → 12,170 |   3.00 → 3.00 |         0 → 0 |
| Hangar docking         | 2,838 → 3,185 | 1,666 → 1,658 |      7 → 9 | 149 → 149 | 774,946 → 774,946 | 28.27 → 28.27 |         0 → 0 |
| High orbit             | 2,581 → 2,509 | 1,717 → 1,636 |      0 → 0 |   37 → 37 |   45,706 → 45,706 | 16.56 → 16.56 |         0 → 0 |
| Entry                  | 3,150 → 3,158 | 1,641 → 1,634 |     11 → 7 |   95 → 97 | 223,434 → 223,422 | 30.74 → 30.74 |       14 → 14 |
| Low flight             | 2,630 → 2,510 | 1,616 → 1,727 |      3 → 3 |   91 → 91 | 186,952 → 186,952 | 23.70 → 23.70 |         1 → 1 |
| Forest boost           | 3,028 → 2,722 | 1,646 → 1,674 |      8 → 5 | 101 → 101 | 293,776 → 293,776 | 31.99 → 31.99 |         7 → 7 |
| Debris                 |     864 → 863 | 1,628 → 1,618 |      2 → 0 |   59 → 59 |   22,782 → 22,782 |   3.00 → 3.00 |         0 → 0 |
| Arena                  |     880 → 865 | 1,649 → 1,644 |      7 → 3 |   79 → 79 |   60,042 → 60,072 |   3.00 → 3.00 |         0 → 0 |

| Missed gate                       | Before | After |
| --------------------------------- | -----: | ----: |
| Minutes below 59.5 FPS            |      6 |     5 |
| Minutes with p95 above 16.7 ms    |     45 |    45 |
| Minutes with p99 above 20 ms      |     13 |    12 |
| Minutes with a frame over 33.4 ms |     26 |    19 |
| Routes over 180 calls             |      0 |     0 |
| Routes over 350,000 triangles     |      7 |     7 |
| Routes over 32 MiB                |      0 |     0 |
| Routes missing at least one tile  |      5 |     5 |

### Regressions to review

- **Higher median p95 in ms** — Solara to Vesper (+0.1), Stationary control (+0.2), Low flight (+0.1), Debris (+0.1).
- **Higher median p99 in ms** — Helios Arrivals (+0.6), Solara to Vesper (+0.1), Stationary control (+0.2), Entry (+0.1).
- **More long intervals at the median** — none.
- **Growth above an already exceeded geometry limit, in triangles** — Solara visit (+14), Helios surface docking (+320), Capital flyover (+100).

## Individual trials

| Visit run      |   FPS | Reboard frames | Reboard p95 ms | Last frame ms | Reboard long | Whole visit long | Worst second frames |
| -------------- | ----: | -------------: | -------------: | ------------: | -----------: | ---------------: | ------------------: |
| before1-solara | 59.82 |            211 |           19.8 |          25.7 |            0 |                4 |                  50 |
| before2-solara | 60.01 |            211 |           21.1 |          21.8 |            0 |                3 |                  59 |
| before3-solara | 59.79 |            211 |           21.3 |          34.6 |            1 |                8 |                  54 |
| after1-solara  |    60 |            211 |           20.5 |          22.3 |            0 |                2 |                  59 |
| after2-solara  | 60.01 |            211 |           20.2 |          25.5 |            0 |                0 |                  59 |
| after3-solara  | 59.45 |            207 |           23.6 |          39.3 |            1 |               16 |                  52 |

| Visit stage       |         Duration ms |      p95 ms | Median worst ms | Long frames |
| ----------------- | ------------------: | ----------: | --------------: | ----------: |
| none/seated       |       325.5 → 232.5 | 88.5 → 26.3 |     88.5 → 26.3 |       1 → 0 |
| aligning/seated   | 11,597.8 → 11,598.4 | 21.5 → 21.3 |     31.2 → 24.8 |       0 → 0 |
| final/seated      |   3,200.6 → 3,199.7 |   21 → 20.6 |     27.4 → 21.6 |       0 → 0 |
| landing/seated    |       764.1 → 752.9 | 20.3 → 20.4 |     20.7 → 21.7 |       0 → 0 |
| landed/seated     |         54.3 → 17.7 | 39.2 → 17.7 |     39.2 → 17.7 |       1 → 0 |
| landed/exiting    |   2,974.6 → 2,994.9 |   21 → 20.9 |       35 → 34.7 |       1 → 1 |
| landed/walking    |   1,546.4 → 1,518.3 | 20.8 → 21.2 |     38.3 → 26.4 |       1 → 0 |
| landed/entering   |       3,510 → 3,525 | 21.1 → 20.5 |     25.7 → 25.9 |       0 → 0 |
| taking-off/seated |   4,029.8 → 4,040.3 | 21.9 → 22.3 |       24 → 23.8 |       0 → 0 |

Repeated stage names use their first occurrence in this table. The data retain the complete sequence, including the seated frame before takeoff and the hold after release. For the primary exposure minutes the longest run of consecutive long frames was 1 → 2.

| Run             |   FPS | p95 ms | p99 ms | Long frames | Worst ms | Worst second frames | One-minute load median |
| --------------- | ----: | -----: | -----: | ----------: | -------: | ------------------: | ---------------------: |
| before1-surface | 54.19 |   22.9 |   35.1 |          56 |     82.5 |                  45 |                  20.84 |
| before2-surface | 56.11 |   21.8 |   33.1 |          27 |     42.9 |                  50 |                  22.25 |
| before3-surface |    56 |   21.7 |   33.9 |          40 |     51.4 |                  44 |                  11.51 |
| after1-surface  | 56.46 |   20.6 |   33.3 |          30 |    109.7 |                  49 |                  16.01 |
| after2-surface  | 54.81 |   22.5 |     35 |          51 |     54.1 |                  48 |                  29.27 |
| after3-surface  | 57.92 |   19.1 |   29.5 |           6 |     64.1 |                  50 |                   6.54 |
| before1-jump    | 59.95 |   17.4 |   17.6 |           1 |     70.4 |                  58 |                   11.3 |
| before2-jump    | 59.72 |   17.5 |   17.7 |           6 |    105.5 |                  45 |                  19.85 |
| before3-jump    | 59.97 |   17.4 |   17.6 |           2 |     43.2 |                  59 |                   8.46 |
| after1-jump     | 59.99 |   17.5 |   17.6 |           1 |     34.2 |                  59 |                  15.19 |
| after2-jump     | 59.97 |   17.5 |   17.7 |           1 |     43.6 |                  58 |                   18.5 |
| after3-jump     |    60 |   17.5 |   17.7 |           1 |     33.5 |                  60 |                   8.21 |
| before1-arena   | 59.99 |   17.4 |   17.7 |           2 |     40.4 |                  59 |                   9.72 |
| before2-arena   | 59.97 |   17.5 |   17.8 |           3 |       57 |                  58 |                   4.97 |
| before3-arena   | 59.82 |   17.5 |   17.7 |           5 |     63.2 |                  56 |                  14.11 |
| after1-arena    |    60 |   17.4 |   17.7 |           0 |     23.6 |                  60 |                   7.13 |
| after2-arena    |    60 |   17.5 |   17.7 |           0 |     23.9 |                  60 |                   9.78 |
| after3-arena    | 59.99 |   17.5 |   17.7 |           0 |     31.8 |                  60 |                  11.27 |

## Frame profiles

Separate diagnostic passes recorded 50,261 frames with 0 accounting mismatches and 0 sequence gaps. The timer sanity check rejected 9 of 14 GPU series. Both combat profiles also sampled JavaScript stacks. The CPU measurements below overlap and include driver waits. They cannot establish GPU duration. The frame profiles include the first chart interaction and destination reveal and do not enter the scored results.

| Workload               |        Frames | Program links | CPU submit p95 ms | CPU submit max ms | React max ms | Worst interval ms | Max consecutive long |
| ---------------------- | ------------: | ------------: | ----------------: | ----------------: | -----------: | ----------------: | -------------------: |
| Solara approach        | 3,601 → 3,601 |         0 → 0 |         3.1 → 2.8 |         4.9 → 6.5 |        0 → 0 |       24.2 → 18.9 |                0 → 0 |
| Solara visit           | 3,599 → 3,599 |         0 → 0 |           3.4 → 3 |         6.4 → 7.3 |      6.4 → 6 |       44.8 → 40.5 |                1 → 1 |
| Helios Arrivals        | 3,601 → 3,601 |         0 → 0 |           2.2 → 2 |         4.6 → 4.2 |        0 → 0 |         17.7 → 18 |                0 → 0 |
| Helios terminal walk   | 3,601 → 3,601 |         0 → 0 |         2.5 → 2.1 |         4.5 → 4.6 |    4.4 → 6.1 |       19.2 → 21.1 |                0 → 0 |
| Helios surface docking | 3,479 → 3,593 |         0 → 0 |         3.1 → 2.9 |         3.9 → 3.8 |    6.7 → 6.7 |       40.7 → 34.3 |                1 → 1 |
| Solara to Vesper       | 3,590 → 3,602 |       27 → 24 |         1.1 → 2.4 |        17.7 → 9.4 |   6.4 → 11.3 |      206.8 → 32.2 |                1 → 0 |
| Arena                  | 3,595 → 3,598 |         1 → 1 |         0.9 → 1.6 |       16.7 → 20.9 |   25.5 → 5.5 |       44.7 → 33.6 |                1 → 1 |

- **Solara visit.** The longest profiled interval began 0.099 s into the minute. The pilot and pad state was seated / none. Submission took 1.5 ms and the React counter recorded 6.0 ms. These counters may describe only part of the gap.
- **Helios surface docking.** The longest profiled interval began 0.089 s into the minute. The pilot and pad state was flight / none. Submission took 2.2 ms and the React counter recorded 6.7 ms. These counters may describe only part of the gap.
- **Solara to Vesper.** The longest profiled interval began 12.666 s into the minute. The pilot and pad state was flight / none. Submission took 0.6 ms and the React counter recorded 11.3 ms. These counters may describe only part of the gap.
- **Arena.** The longest profiled interval began 35.565 s into the minute. The pilot and pad state was flight / none. Submission took 0.4 ms and the React counter recorded 5.5 ms. These counters may describe only part of the gap.

| Surface profile stage |     Intervals | Long frames | Peak CPU submit ms |
| --------------------- | ------------: | ----------: | -----------------: |
| none                  |       15 → 16 |       1 → 1 |          3.1 → 2.8 |
| aligning              |     704 → 715 |       7 → 0 |          3.6 → 3.8 |
| final                 |     179 → 186 |       7 → 0 |          3.7 → 3.5 |
| landing               |       44 → 49 |       1 → 0 |          3.1 → 2.9 |
| landed                | 2,536 → 2,626 |       2 → 0 |          3.9 → 3.7 |

| Segment         | Median terrain calls | Terrain triangles | Total calls | Shadow triangles | CPU submit p95 ms |
| --------------- | -------------------: | ----------------: | ----------: | ---------------: | ----------------: |
| Approach        |              25 → 25 |   35,200 → 35,200 |   153 → 153 |  22,604 → 22,604 |         3.1 → 2.8 |
| Visit           |              25 → 25 |   36,480 → 36,480 |   121 → 121 |  35,956 → 35,956 |           3.4 → 3 |
| Alignment       |              24 → 24 |   34,560 → 34,560 |   132 → 132 |  27,524 → 27,524 |           4 → 3.4 |
| On foot         |                2 → 2 |     1,280 → 1,280 |     70 → 70 |  35,956 → 35,956 |           3 → 2.1 |
| Reboarding      |                2 → 2 |     1,280 → 1,280 |     73 → 73 |  35,956 → 35,956 |           2 → 1.9 |
| Takeoff         |              11 → 11 |   17,920 → 17,920 |   114 → 114 |  35,956 → 35,956 |         2.8 → 2.8 |
| Arrivals        |              27 → 27 |   29,440 → 29,440 |   110 → 110 |            0 → 0 |           2.2 → 2 |
| Walk            |              26 → 26 |   28,160 → 28,160 |   105 → 105 |            0 → 0 |         2.5 → 2.1 |
| Surface docking |              25 → 25 |   35,200 → 35,200 |   145 → 145 |  34,962 → 34,962 |         3.1 → 2.9 |

### What the traces establish

- **Boarding.** In an additional browser timeline, the original exit and reboarding keypresses overlapped 41.5 and 34.0 ms intervals. CPU samples concentrated in capsule sweeps. Neither revised keypress overlapped a callback interval above 25 ms. The revised timeline still recorded a 41.8 ms gap as walking began and 52.4 ms around takeoff. The seven instrumented routes isolate individual runs. The slower third scored visit remains a failure.
- **Hyperspace.** The interval containing the map key fell from 58.2 to 25.8 ms in the browser timeline. The GO click still spanned 37.2 ms, down from 41.5 ms. The first destination click occurred at 116 ms instead of 105 ms. Chart layout and globe initialization can spill into later frames. In a separate shader trace, travel prepared the back-facing ocean variant at 333 ms, before the flight displayed it. The station linked with its instance colors present. A discarded prototype recorded a 622 ms gap during a shader query. That build included a lamp test removed before scoring. The long tail warrants further cold-driver tests.
- **Combat.** Baseline CPU samples showed repeated render work across combat slots at destruction and respawn. The first destruction sound was synthesized on the main thread. The revised combat profile still had a 33.6 ms interval near 35.6 seconds with a React update. The three capture-free runs peaked at 31.8 ms.
- **Helios.** The surface profiles recorded 18 → 1 callback gaps over 33.4 ms and no new shader links after the initial frame. In the baseline many long intervals had only 3–5 ms of measured render-loop time. A separate forced-readback experiment implicated terrain, lit materials and sky rendering. It changes the workload and cannot measure production pass times. The three revised surface minutes had 30, 51 and 6 long frames against 56, 27 and 40. The second pair regressed. System load varied during collection. No causal attribution to a single pass or to background load is justified.
- **Next investigation.** Record compositor and GPU scheduling alongside the slow Solara and Helios runs. Correlate guide activation, walking audio, takeoff and first chart use with actual presentation. Keep the existing acceptance bounds and validate changes on repeated fixed-High pairs. One clean instrumented pass cannot certify a route.

## Browser and lifecycle checks

- All **25 browser suites** passed, with 316 check records across desktop development, isolated multiplayer and production. The [JSON report](rendering-13.11.5-hitches.json) records the individual suites, warnings, AC checks and lifecycle samples. No suite recorded a WebGL invalid operation.
- Ten lighting lifecycle cycles finished with 41 contexts opened and 41 lost. The first and last retained counts matched, including one renderer and four render targets. Both the context-loss and lifecycle suites logged a warning about the context-loss extension. Both resumed the parked visit. The counts establish a stable sample over these cycles. They do not prove zero retention.
- The travel replay reached Vesper, Aether and Solara. Five additional runs delayed destination readiness by about 1.27 seconds apiece. The mask stayed in place until the matching scene was ready. The planetary course checked 19 routes. Additional checks covered the graphics presets, resize, hangar visit, wings, excursions, characters, Lyra field walk and offline Main in disposable browser contexts at Solara Orbital, Port Helios, Pelagos Haven and Rime Survey.
- In the isolated loopback multiplayer check the pilots shared a Test Realm room, transferred to Vesper and landed at 100 hull. The separate control retained one pilot. The local walking load check ran two clients for 10.01 seconds with a 43 ms p95 input acknowledgement. The bots and authority shared one process. This sample measures local behavior only.
- TypeScript, 3,120 unit tests, 18 integration tests, the production build and the production browser checks passed. The edited files passed Biome. Repository-wide lint still reports 17 unrelated documentation formatting and import-order findings.

## Visual checks

Five fixed views were each captured twice per build outside the timed minutes. A comparison passes if mean absolute RGB error is at most 0.5 on a 0–255 scale and at most 0.25% of channels change by more than eight. Within-build repeats help separate animation and timing variation from changes between builds.

| Fixed view | Mean error | Channels over 8 | Primary | Repeat pair | Control repeat | Revised repeat |
| ---------- | ---------: | --------------: | ------: | ----------: | -------------: | -------------: |
| solara     |       0.15 |          0.071% |    Pass |        Pass |           Pass |           Pass |
| helios     |       0.32 |          0.143% |    Pass |        Pass |           Pass |           Pass |
| gallery    |       0.03 |          0.025% |    Pass |        Pass |           Pass |           Pass |
| arrivals   |       0.01 |          0.021% |    Pass |        Pass |           Pass |           Pass |
| pad        |          0 |          0.005% |    Pass |        Pass |           Pass |           Pass |

All five primary comparisons, five repeat comparisons and ten within-build comparisons passed. The largest primary difference was at Port Helios, with mean absolute error 0.315 and 0.143% of channels over eight. The silhouette, terminal windows, pad markings, gallery lights and shadows are consistent in the paired views. The flight, lighting, combat and handoff images below are separate visual checks. Moving ships, projectiles, clouds, tunnel motion, instruments and stars can be at slightly different positions in independent runs.

### Motion comparisons

The control is on the left. Both views use separate 1366 × 768 browser runs sampled at 8 Hz outside scoring. The clips show motion and scene continuity. Use the frame measurements for pacing.

- Solara Orbital [approach](../verification/milestone-13.11/13.11.5-hitches/in.mp4) and [takeoff](../verification/milestone-13.11/13.11.5-hitches/out.mp4)
- Port Helios [surface docking](../verification/milestone-13.11/13.11.5-hitches/surface.mp4)
- Vesper [hyperspace exit](../verification/milestone-13.11/13.11.5-hitches/jump.mp4)

### Full-resolution screenshots

| View               |                                                                                           Before |                                                                                          After |
| ------------------ | -----------------------------------------------------------------------------------------------: | ---------------------------------------------------------------------------------------------: |
| Solara Orbital     |       [Solara Orbital before](../verification/milestone-13.11/13.11.5-hitches/solara-before.png) |       [Solara Orbital after](../verification/milestone-13.11/13.11.5-hitches/solara-after.png) |
| Elevator arcade    |     [Elevator arcade before](../verification/milestone-13.11/13.11.5-hitches/gallery-before.png) |     [Elevator arcade after](../verification/milestone-13.11/13.11.5-hitches/gallery-after.png) |
| Docking alignment  | [Docking alignment before](../verification/milestone-13.11/13.11.5-hitches/alignment-before.png) | [Docking alignment after](../verification/milestone-13.11/13.11.5-hitches/alignment-after.png) |
| Reboarding         |       [Reboarding before](../verification/milestone-13.11/13.11.5-hitches/reboarding-before.png) |       [Reboarding after](../verification/milestone-13.11/13.11.5-hitches/reboarding-after.png) |
| Port Helios        |          [Port Helios before](../verification/milestone-13.11/13.11.5-hitches/helios-before.png) |          [Port Helios after](../verification/milestone-13.11/13.11.5-hitches/helios-after.png) |
| Arrivals           |           [Arrivals before](../verification/milestone-13.11/13.11.5-hitches/arrivals-before.png) |           [Arrivals after](../verification/milestone-13.11/13.11.5-hitches/arrivals-after.png) |
| Landed pilot       |            [Landed pilot before](../verification/milestone-13.11/13.11.5-hitches/pad-before.png) |            [Landed pilot after](../verification/milestone-13.11/13.11.5-hitches/pad-after.png) |
| Surface approach   |   [Surface approach before](../verification/milestone-13.11/13.11.5-hitches/approach-before.png) |   [Surface approach after](../verification/milestone-13.11/13.11.5-hitches/approach-after.png) |
| Touchdown          |            [Touchdown before](../verification/milestone-13.11/13.11.5-hitches/landed-before.png) |            [Touchdown after](../verification/milestone-13.11/13.11.5-hitches/landed-after.png) |
| Hyperspace         |       [Hyperspace before](../verification/milestone-13.11/13.11.5-hitches/hyperspace-before.png) |       [Hyperspace after](../verification/milestone-13.11/13.11.5-hitches/hyperspace-after.png) |
| Destination reveal |   [Destination reveal before](../verification/milestone-13.11/13.11.5-hitches/reveal-before.png) |   [Destination reveal after](../verification/milestone-13.11/13.11.5-hitches/reveal-after.png) |
| Combat patrol      |         [Combat patrol before](../verification/milestone-13.11/13.11.5-hitches/arena-before.png) |         [Combat patrol after](../verification/milestone-13.11/13.11.5-hitches/arena-after.png) |
| Cannon fire        |            [Cannon fire before](../verification/milestone-13.11/13.11.5-hitches/fire-before.png) |            [Cannon fire after](../verification/milestone-13.11/13.11.5-hitches/fire-after.png) |
| Intact district    |      [Intact district before](../verification/milestone-13.11/13.11.5-hitches/intact-before.png) |      [Intact district after](../verification/milestone-13.11/13.11.5-hitches/intact-after.png) |
| Recovery district  |  [Recovery district before](../verification/milestone-13.11/13.11.5-hitches/recovery-before.png) |  [Recovery district after](../verification/milestone-13.11/13.11.5-hitches/recovery-after.png) |
| Powered            |             [Powered before](../verification/milestone-13.11/13.11.5-hitches/powered-before.png) |             [Powered after](../verification/milestone-13.11/13.11.5-hitches/powered-after.png) |
| Blackout           |           [Blackout before](../verification/milestone-13.11/13.11.5-hitches/blackout-before.png) |           [Blackout after](../verification/milestone-13.11/13.11.5-hitches/blackout-after.png) |
| Restored           |           [Restored before](../verification/milestone-13.11/13.11.5-hitches/restored-before.png) |           [Restored after](../verification/milestone-13.11/13.11.5-hitches/restored-after.png) |

In the [Performance Test Realm](../playtesting/README.md#performance), select **13.11.5 · Hitch review** for the seven standard routes. History includes individual minutes. Local frame analysis and trajectories require the matching files under `test-results/13.11/stability-hitches/`.
