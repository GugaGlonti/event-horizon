# 13.11.2 · Surface docking and AC retest

[Milestone](../milestones/milestone-13.11.md) · [Trial data](rendering-13.11.2-ac.json) · [First visibility study](rendering-13.11.2.md) · [Diagnostics baseline](rendering-13.11.1-ac.md)

**Review remains open.** The surface regression cleared in six pairs. The
shorter Solara and Arrivals samples slowed down and require a full repeat.
The Capital flyover also exceeded the p99 and long-interval thresholds.

## Surface regression

The first visibility study raised the median count of intervals over 33.4 ms
from 89.5 to 95 per minute on the Port Helios approach. This retest compares
the build with that regression to the repaired build. The independent
13.11.1 AC reference recorded 49.86 FPS, 22.30 ms p95, 39.05 ms p99 and
95.5 long intervals.

All six new pairs landed. Every pair improved on FPS, p95 and long intervals.
Long intervals fell from 92, 99, 101, 97, 96 and 114 to 87, 88, 85, 90, 90
and 90. The median fell from 98 to 89, below both historical controls.
Throughput rose 7.7%. The median count over 20 ms fell 89%. The number over
16.7 ms still grew as more frames arrived within the minute. The approach
continues to miss the 60 FPS target.

The terrain, sky and water shaders can now skip work behind an opaque
surface hangar foundation using the existing deck ray test. The test uses
the live, inset slab in the rotating and rebased frame, yields to interior
masks and drops out if visibility or near-plane clearance is uncertain.
The lighting sample stays outdoors. District streets use smaller visibility
bounds within each existing draw. Neither change alters the lighting preset,
shadow pass, detail thresholds, simulation, pad leases or landing sequence.

Two earlier six-pair experiments are separate from the final scores.
The apron alone moved 49.00 → 53.09 FPS and 97 → 89 long intervals, with a
192-triangle peak increase. Adding terrain patch bounds gave 47.25 → 51.89 FPS
but 88.5 → 104.5 long intervals. We removed that test. The final combination
of apron and street bounds reduced peak submissions by 2,016 triangles and
kept peak calls at 200. These runs measure end-to-end effects. They do not
isolate shader duration.

## Unprofiled Test Realm minutes

Each cell reads before → after. Values are medians across six surface pairs
and two pairs for every other workload. Worst interval, calls, triangles
and visual allocation are maxima across runs. Long intervals exceed 33.4 ms.
Ready time covers the launch and is shared by the two phases of each visit.

| Test Realm route |             FPS |         1% low |        p50 ms |       p95 ms |        p99 ms |    >33.4 ms |    Worst ms | Peak calls |    Peak triangles |
| ---------------- | --------------: | -------------: | ------------: | -----------: | ------------: | ----------: | ----------: | ---------: | ----------------: |
| Solara approach  | 60.005 → 54.875 |  39.71 → 36.27 |   16.7 → 18.0 |  21.9 → 25.1 |  23.65 → 27.1 |   0.0 → 2.5 | 28.9 → 35.7 |  184 → 184 | 875,562 → 875,562 |
| Solara visit     |  58.71 → 57.375 |  26.27 → 23.57 |   16.7 → 16.8 | 23.15 → 24.5 | 26.35 → 31.95 | 24.0 → 39.0 | 73.8 → 99.7 |  184 → 184 | 874,940 → 874,940 |
| Helios Arrivals  |   60.0 → 58.415 |  52.3 → 34.875 | 16.65 → 16.65 |  17.9 → 22.6 |   18.6 → 26.8 |   0.0 → 5.5 | 23.1 → 43.6 |  127 → 127 | 406,976 → 404,148 |
| Helios walk      |    60.0 → 58.06 | 44.775 → 36.51 |   16.6 → 16.7 | 18.7 → 22.65 | 21.35 → 25.95 |   0.0 → 0.0 |   24.9 → 33 |  127 → 127 | 409,518 → 405,916 |
| Surface docking  | 49.535 → 53.335 | 23.39 → 24.855 |   20.4 → 18.4 | 22.85 → 20.8 | 39.55 → 37.35 | 98.0 → 89.0 | 86.7 → 76.3 |  200 → 200 | 503,470 → 501,454 |
| Capital flyover  |   59.96 → 59.48 |  50.19 → 35.45 |   16.7 → 16.7 | 17.5 → 17.65 |  17.75 → 21.9 |   1.5 → 4.0 | 50.1 → 78.5 |  184 → 184 | 477,162 → 477,398 |
| Flight Range     |     60.0 → 60.0 | 54.26 → 54.915 |   16.7 → 16.7 | 17.55 → 17.4 |   17.9 → 17.7 |   0.0 → 0.0 | 30.5 → 30.4 |    47 → 47 |   12,554 → 12,554 |

| Route           |          Ready ms |  Δ FPS | Δ p95 ms | Δ p99 ms |          >16.7 ms |          >20 ms | Δ peak triangles | Peak visual MiB |
| --------------- | ----------------: | -----: | -------: | -------: | ----------------: | --------------: | ---------------: | --------------: |
| Solara approach | 3,275.5 → 3,298.5 |  -5.13 |     +3.2 |    +3.45 | 1,839.5 → 2,120.5 |   513.0 → 932.0 |                0 |   29.59 → 29.59 |
| Solara visit    | 3,275.5 → 3,298.5 | -1.335 |    +1.35 |     +5.6 | 1,774.0 → 1,812.5 |   644.0 → 726.0 |                0 |   31.59 → 31.59 |
| Helios Arrivals | 3,923.0 → 4,055.0 | -1.585 |     +4.7 |     +8.2 | 1,770.5 → 1,738.5 |     5.0 → 356.5 |           -2,828 |   25.02 → 25.02 |
| Helios walk     | 3,923.0 → 4,055.0 |  -1.94 |    +3.95 |     +4.6 | 1,758.5 → 1,792.0 |    95.5 → 415.0 |           -3,602 |   25.30 → 25.30 |
| Surface docking | 2,694.5 → 2,686.0 |   +3.8 |    -2.05 |     -2.2 | 2,612.0 → 2,795.0 | 1,738.5 → 190.5 |           -2,016 |   26.90 → 26.90 |
| Capital flyover | 2,624.0 → 2,731.0 |  -0.48 |    +0.15 |    +4.15 | 1,752.0 → 1,815.5 |      9.0 → 63.5 |             +236 |   27.28 → 27.36 |
| Flight Range    |     861.5 → 868.5 |      0 |    -0.15 |     -0.2 | 1,773.0 → 1,725.0 |       1.0 → 1.0 |                0 |     3.00 → 3.00 |

## Limits and reproduction

These are 36 timed minutes across 28 launches. Both builds used the same
local tree at 26b4a58 plus pending changes, frozen before and after this fix.
See the trial data for source hashes, settings, per-run counts and power
samples. The host was an Apple M2 Pro on macOS 26.6.2 with Chrome
159.0.8154.113 using ANGLE Metal. High, 1920 × 1080 CSS, DPR 1.5, 60 Hz.
Buffers were 2880 × 1620 except Arrivals at 2784 × 1620. Every included
power sample read AC. Power interruptions and unmatched controls are
excluded. Captures and profiles were separate from scoring.

Use the [Test Realm harness](../playtesting/README.md) with default Vite.
Alternate builds in fresh Chrome contexts. Use `exposure-benchmark` with
`EXPOSURE_SITE=solara` or `helios` for two successive one-minute windows.
For the surface route use the following command on each build with a fresh
output directory.

```sh
BENCH_REALM=docking-lab BENCH_SCENARIO=surface BENCH_GRAPHICS=high \
  BENCH_ROUTE=authored npm run verify:realms -- "$url" benchmark "$output"
```

The first updated Solara approach held 60.01 FPS. The second fell to 49.74
with identical peak submissions. Helios Arrivals held 57.1 and 59.8 FPS.
Two pairs per site are insufficient to establish the cause. The run was
shortened before the third pairs, repeat set, updated GPU profiles and full
lifecycle checks. No reliable GPU duration is available. The previously
observed missing scenery counters still reach two on surface and six on
the flyover. Type checking and the 23 focused visibility, indirect lighting
and shadow tests passed.

## Screenshots

The five matched views use full-resolution RGB differences. The last two
pairs show live Landing & Docking flight with slightly different simulation times.
No obvious loss of architecture is visible in the paired views. Solara
exceeded the 0.25% channel flag. The before-only repeat had 0.7621% over 8,
close to the 0.7641% cross-build value. This remains a visual review item.
The repeat Helios comparison measured 0.4274 mean and 0.2317% over 8.

| Location        | Before                                                                   | After                                                                  | Mean / 255 | Channels over 8 |
| --------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ---------: | --------------: |
| Solara Orbital  | [before](../verification/milestone-13.11/13.11.2-ac/solara-before.png)   | [after](../verification/milestone-13.11/13.11.2-ac/solara-after.png)   |      0.487 |          0.764% |
| Elevator arcade | [before](../verification/milestone-13.11/13.11.2-ac/gallery-before.png)  | [after](../verification/milestone-13.11/13.11.2-ac/gallery-after.png)  |       0.09 |          0.085% |
| P-8             | [before](../verification/milestone-13.11/13.11.2-ac/pad-before.png)      | [after](../verification/milestone-13.11/13.11.2-ac/pad-after.png)      |      0.002 |          0.004% |
| Port Helios     | [before](../verification/milestone-13.11/13.11.2-ac/helios-before.png)   | [after](../verification/milestone-13.11/13.11.2-ac/helios-after.png)   |       0.41 |          0.218% |
| Arrivals        | [before](../verification/milestone-13.11/13.11.2-ac/arrivals-before.png) | [after](../verification/milestone-13.11/13.11.2-ac/arrivals-after.png) |       0.09 |          0.192% |
| On approach     | [before](../verification/milestone-13.11/13.11.2-ac/approach-before.png) | [after](../verification/milestone-13.11/13.11.2-ac/approach-after.png) |          — |               — |
| Landed          | [before](../verification/milestone-13.11/13.11.2-ac/landed-before.png)   | [after](../verification/milestone-13.11/13.11.2-ac/landed-after.png)   |          — |               — |
