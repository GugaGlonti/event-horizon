# 13.11.4 · Batching and materials

[Phase plan](../milestones/milestone-13.11.md#13114--batching-and-materials) ·
[Measurements and trials](rendering-13.11.4.json) ·
[Previous renderer](rendering-13.11.3-alignment.md) ·
[Diagnostics control](rendering-13.11.1-ac.md)

**All seven routes now fit the 180-draw budget.** Peak draws dropped by 30
during the Solara Orbital visit, 19 in Arrivals and 38 during surface docking.
The heaviest route finished 18 draws under budget. Frame delivery changed
much less. The complete Solara visit still averaged just under 59 FPS and
landing at Port Helios averaged under 54 FPS.

## Why terrain

In the [alignment](rendering-13.11.3-alignment.md) frame ledgers, a busy
Solara approach frame had 55 terrain calls, 54 station calls, 26 city calls
and 20 ship calls. The equivalent Arrivals counts were 46, 12, 24 and one.
The surface landing reached 62 terrain, 12 station, 47 city and 42 ship calls.

The terrain was the largest repeated group at both sites. It used the same
material and grid dimensions, with a separate submission per visible patch.
The grids have different positions, normals, edge locks, biomes and morph
endpoints. Instancing a common grid would require a separate per-vertex
lookup for each placement. Concatenating indexed siblings keeps the exact
attributes, index width and shader program count. At High, one patch has
357 vertices and 640 triangles including skirts. Four use 1,428 vertices,
well within 16-bit indices.

The station's static ribs and fittings already use merged finishes. The two
entrances have separate visibility and caster bounds. Shuttles, gates,
boarding equipment and sorted glass have independent poses, fades or draw
order. City templates already use instancing with district power, damage
and inspection IDs. Distant traffic shares a draw per active city. Combining
across those boundaries would remove independent decisions or require
additional shader inputs. These paths and the spacecraft resource cache
stay unchanged.

## Implementation

- [Cell construction](../../src/features/planets/rendering/terrainBatch.ts)
  groups only leaves with the same direct parent and detail level. A cube
  face root draws independently. Each patch has a stable key and contiguous
  index range for the lifetime of the cell. The range table covers every
  subset of four siblings. Separate visible runs remain separate draws.
- The horizon still tests the individual fine and coarse bounds. Before
  each camera pass the renderer selects ranges using that camera's frustum.
  Empty cells skip upload. Each origin is transformed on the CPU in double
  precision. The vertex index selects the correct origin, including for
  skirts, after every rebase. The walking inlay retains its own transform.
- A cell uses one shared terrain material and the siblings' common morph
  clock. The logarithmic depth, atmospheric and lighting calculations stay
  intact. Shadow admission still considers the number of visible patches
  before consolidation. A change to CPU submissions alone cannot switch
  the caster budget. Reported draws always use actual renderer counters.
- On a membership change the outgoing cell releases its geometry at the
  React layout boundary before the replacement can upload. Cached inputs
  stay on the CPU. Existing GPU reservations cover the same attribute and
  index bytes. Edge changes mark only the affected position ranges dirty.
  Visibility changes select existing ranges without index uploads. Neither
  the worker queue nor terrain authority changed.

## AC comparison

Both frozen development snapshots include the local changes present at the
start of the phase. The control includes the final 13.11.3 apron adjustment.
The JSON records source, Vite and harness SHA-256 digests. Both used the
same assets, scenarios, inputs and warm-up. The snapshot directories had
no Git metadata, so the harness revision lookup there was unavailable.

The machine was an Apple M2 Pro running macOS 26.6.2 and headless Chrome
159.0.8154.113 with ANGLE Metal at 60 Hz. Both builds used fixed High,
1920 × 1080 CSS, DPR 1.5, identical antialiasing and the same camera setup.
The drawing buffers measured 2880 × 1620, or 2784 × 1620 for the Arrivals
sidebar. The primary runs retained the 1024² shadow target and their
full cloud targets. Power was sampled at launch, about every four seconds
and at exit.

Three fresh pairs per route ran sequentially in alternating build order,
for 42 scored minutes. No scored pair was excluded. The Solara and Arrivals
harness warmed up for nine seconds before a stationary minute and a moving
minute. Solara used normal docking, exit, walk, reboard, takeoff and release
commands. The Arrivals walk held W. The other routes used a 12-second warm-up.
These are assisted Test Realm starts. Screenshots, additional controls and
instrumented runs were separate.

## Scored minutes

Each figure is the median of three individual minutes, except the worst
frame and resource peaks, which are maxima. Long frames exceed 33.4 ms.
The readiness times include the cold launch after selecting the scenario.

| Test Realm route |           FPS |        1% low |      p50 ms |      p95 ms |      p99 ms | >33.4 ms |    Worst ms | Peak calls |    Peak triangles |
| ---------------- | ------------: | ------------: | ----------: | ----------: | ----------: | -------: | ----------: | ---------: | ----------------: |
| Solara approach  |       60 → 60 | 41.68 → 40.95 | 16.7 → 16.7 | 22.3 → 22.5 |   23.6 → 24 |    0 → 0 | 30.8 → 32.4 |  184 → 154 | 849,098 → 849,098 |
| Solara visit     | 58.94 → 58.97 | 31.85 → 33.93 | 16.7 → 16.7 | 22.7 → 22.5 | 24.8 → 24.2 |    8 → 6 | 75.5 → 75.5 |  185 → 155 | 848,486 → 848,490 |
| Helios Arrivals  |       60 → 60 | 51.67 → 46.89 | 16.6 → 16.7 | 17.9 → 18.2 | 18.5 → 20.5 |    0 → 0 | 22.6 → 23.6 |  127 → 108 | 404,144 → 404,144 |
| Helios walk      |       60 → 60 | 46.44 → 49.31 | 16.7 → 16.6 | 18.6 → 18.1 | 20.6 → 19.2 |    0 → 0 | 24.7 → 25.9 |  127 → 108 | 405,898 → 405,910 |
| Surface docking  | 53.35 → 53.66 | 23.71 → 24.33 | 18.7 → 18.6 | 22.2 → 20.3 | 37.4 → 37.3 |  87 → 82 | 88.1 → 73.5 |  200 → 162 | 500,588 → 500,638 |
| Capital flyover  | 59.97 → 59.97 | 50.38 → 50.08 | 16.7 → 16.7 | 17.3 → 17.4 | 17.7 → 18.6 |    1 → 1 | 50.1 → 46.1 |  184 → 157 | 476,498 → 476,198 |
| Flight Range     |       60 → 60 | 54.18 → 54.16 | 16.7 → 16.7 | 17.4 → 17.5 | 17.8 → 17.9 |    0 → 0 | 31.9 → 31.8 |    47 → 47 |   12,554 → 12,554 |

| Route           |      Ready ms | Δ FPS | Δ p95 ms | Δ p99 ms |      >16.7 ms |    >20 ms | Δ peak triangles | Peak visual MiB |
| --------------- | ------------: | ----: | -------: | -------: | ------------: | --------: | ---------------: | --------------: |
| Solara approach | 3,384 → 3,396 |     0 |     +0.2 |     +0.4 | 1,826 → 1,832 | 581 → 578 |                0 |   29.59 → 29.59 |
| Solara visit    | 3,384 → 3,396 | +0.03 |     -0.2 |     -0.6 | 1,840 → 1,801 | 670 → 651 |               +4 |   31.59 → 31.59 |
| Helios Arrivals | 4,254 → 4,154 |     0 |     +0.3 |     +2.0 | 1,734 → 1,765 |    8 → 45 |                0 |   25.02 → 25.02 |
| Helios walk     | 4,254 → 4,154 |     0 |     -0.5 |     -1.4 | 1,785 → 1,763 |   59 → 18 |              +12 |   25.30 → 25.30 |
| Surface docking | 2,807 → 2,779 | +0.31 |     -1.9 |     -0.1 | 2,814 → 2,869 | 258 → 189 |              +50 |   26.90 → 26.90 |
| Capital flyover | 2,747 → 2,737 |     0 |     +0.1 |     +0.9 | 1,856 → 1,802 |     8 → 4 |             -300 |   27.29 → 27.29 |
| Flight Range    |     864 → 865 |     0 |     +0.1 |     +0.1 | 1,729 → 1,752 |     1 → 1 |                0 |     3.00 → 3.00 |

The Solara approach, full visit, Arrivals, walk, landing, flyover and
control had 26, 25, 72, 72, 18, 23 and 133 draws of headroom respectively.
The largest remaining triangle excess is 499,098 on the orbital approach.
The empty range stayed at 47 calls with no terrain on screen.

Across all three alignments there were nine long intervals before and one
after. The remaining interval was 33.5 ms. The full visit had 13, 8 and 6
long frames before and 6, 6 and 8 after. Seat changes still hitch. Arrivals
held 60 FPS but the 1% low fell and p99 rose by 2.0 ms, exactly at the
intermediate tolerance. Its walking p99 fell by 1.4 ms. The flyover p99
rose 0.9 ms. The landing's p95 improved by 1.9 ms, although every landing
still missed the 59.5 FPS floor.

No primary minute recorded a missing tile or worker failure. The capital
flyover reached seven missing scenery tiles and the landing reached two,
on both builds. In the separate landing profiles, 72 frames before and 62
after reported a scenery miss. These transient misses and the triangle and frame-time
budgets remain open.

### Separate confirmation

The Arrivals p99 result and landing triangle peak prompted two more complete
pairs in reverse order. These six one-minute windows appear under
`recheck` and trial 4 in the [data](rendering-13.11.4.json). The original
scores above stand.

| Route           |           FPS |      p95 ms |      p99 ms | >33.4 ms |    Worst ms | Peak calls |    Peak triangles |
| --------------- | ------------: | ----------: | ----------: | -------: | ----------: | ---------: | ----------------: |
| Helios Arrivals |       60 → 60 | 19.0 → 18.9 | 20.4 → 20.5 |    0 → 0 | 25.2 → 25.0 |  127 → 108 | 404,144 → 404,144 |
| Helios walk     |       60 → 60 | 19.4 → 19.8 | 21.8 → 22.1 |    0 → 0 | 25.6 → 26.5 |  127 → 108 | 405,894 → 405,890 |
| Surface docking | 54.32 → 54.53 | 20.3 → 20.5 | 36.2 → 36.6 |  84 → 78 | 57.6 → 71.3 |  200 → 162 | 500,392 → 500,536 |

The same call reductions held on repeat. Both Arrivals builds now reached
about 20.5 ms at p99. Walking p95 and the worst landing frame went up on
repeat, so frame-time improvements vary across runs. Landing remained slow.
The largest across-build change on this route was the number of draws.

## Comparison with previous reviews

These are published medians on the same hardware, taken at different times. The paired results above control for the current workload.

| Route           | FPS · diagnostics → alignment → batching |              p95 ms |              Peak triangles |
| --------------- | ---------------------------------------: | ------------------: | --------------------------: |
| Solara approach |                         60.005 → 60 → 60 |  23.3 → 23.1 → 22.5 | 875,834 → 849,098 → 849,098 |
| Solara visit    |                   58.745 → 59.08 → 58.97 |  23.4 → 23.2 → 22.5 | 875,226 → 848,494 → 848,490 |
| Helios Arrivals |                             60 → 60 → 60 |  19.2 → 18.6 → 18.2 | 520,482 → 404,144 → 404,144 |
| Helios walk     |                             60 → 60 → 60 |  20.7 → 22.2 → 18.1 | 520,486 → 405,920 → 405,910 |
| Surface docking |                   49.86 → 54.275 → 53.66 | 22.3 → 20.55 → 20.3 | 558,476 → 500,542 → 500,638 |
| Capital flyover |                    59.97 → 59.97 → 59.97 |  18.4 → 18.3 → 17.4 | 478,938 → 476,190 → 476,198 |
| Flight Range    |                             60 → 60 → 60 |  18.4 → 18.5 → 17.5 |    12,554 → 12,554 → 12,554 |

## Solara docking stages

Each row uses the medians of the stage in the scored visits. The hold after release is included in the full minute above.

| Stage             |      Duration, ms |      p95 ms |    Worst ms | Long frames |
| ----------------- | ----------------: | ----------: | ----------: | ----------: |
| aligning/seated   | 11592.8 → 11590.6 | 22.6 → 21.8 | 37.2 → 33.2 |       2 → 0 |
| final/seated      |   3101.9 → 3200.1 |   21.5 → 21 | 23.3 → 22.6 |       0 → 0 |
| landing/seated    |     815.6 → 749.9 | 21.7 → 21.3 | 21.9 → 22.2 |       0 → 0 |
| landed/seated     |         44.4 → 46 |   44.4 → 46 |   44.4 → 46 |       1 → 1 |
| landed/exiting    |   2967.7 → 2965.3 | 23.9 → 24.1 | 73.4 → 71.9 |       1 → 1 |
| landed/walking    |   1537.3 → 1537.4 | 19.7 → 19.6 | 35.3 → 33.7 |       1 → 1 |
| landed/entering   |     3526.3 → 3528 | 24.9 → 24.3 | 46.4 → 42.4 |       1 → 1 |
| taking-off/seated |   4005.7 → 4072.8 | 23.2 → 23.3 | 27.3 → 27.4 |       0 → 0 |

## Frame profiles and resident detail

In each separately profiled minute, the renderer counts terrain calls and triangles after visibility tests. The table shows medians per frame and the 95th percentile of CPU time spent inside the renderer. The latter includes overlapping categories such as upload time.

| Segment         | Terrain calls | Terrain triangles | Total calls |    Shadow triangles | CPU submission p95, ms |
| --------------- | ------------: | ----------------: | ----------: | ------------------: | ---------------------: |
| Approach        |     55 → 25.0 | 35,200 → 35,200.0 | 181 → 151.0 |   22,604 → 22,604.0 |              2.8 → 2.9 |
| Visit           |       57 → 25 |   36,480 → 36,480 |   151 → 119 |     35,956 → 35,956 |                2.9 → 3 |
| Alignment       |     54 → 24.0 | 34,560 → 34,560.0 | 160 → 130.0 |   27,524 → 27,524.0 |              3.3 → 3.4 |
| On foot         |     2.5 → 2.0 | 1,600.0 → 1,280.0 | 73.0 → 72.0 | 35,956.0 → 35,956.0 |              2.1 → 2.0 |
| Takeoff         |     28 → 11.5 | 17,920 → 18,240.0 | 129 → 112.0 |   35,956 → 35,956.0 |              2.7 → 2.9 |
| Arrivals        |       46 → 27 |   29,440 → 29,440 |   127 → 108 |               0 → 0 |              2.4 → 2.6 |
| Walk            |       44 → 26 |   28,160 → 28,160 |   122 → 103 |               0 → 0 |              2.3 → 2.6 |
| Surface docking |     55.0 → 25 | 35,200.0 → 35,200 | 173.0 → 143 |   34,962.0 → 34,962 |              3.1 → 3.1 |

## Peak differences and material cost

All five profiled routes submitted the same terrain triangles at their
respective peak-triangle frames. The original, uninstrumented peaks differed
by four triangles on the visit, 12 on the walk and 50 on landing. A complete
High patch adds or removes 640. The individual uninstrumented frames have
no group annotations. The following comparisons use the separate frame
profiles and show why raw peaks can vary.

- On approach and in both Arrivals minutes, the peak frames matched in
  every triangle category. The profiled Solara visit differed only in
  effects, eight triangles before and 16 after.
- At the landing peak the city submitted 235,994 → 236,186 triangles
  and scenery submitted 48,600 → 48,552. Together these account for
  the entire 144-triangle increase in this profile. Terrain stayed at
  39,680 triangles while terrain calls fell from 62 to 24. Both frames
  had six shadow calls and 39,450 shadow triangles. In the scored
  minutes the three original surface peaks ranged from 500,440 to
  500,588. The final pair matched at 500,440.
- The surface and flyover exceeded the published 13.11.3 triangle peaks by
  96 and eight. The fresh control also exceeded those archived values.
  The original 13.11.1 ceilings were higher on both routes. The fresh
  comparison isolates these variations from any reduction in detail.

The instrumented CPU time includes the scene preparation and draws.
Submission p95 rose by 0.1 ms in the two Solara minutes and by 0.2–0.3 ms
in Arrivals. Landing submission p95 stayed at 3.1 ms. The batch binds
a small array of patch origins per cell. The results establish fewer
draw calls. They do not establish a CPU speedup. Chrome rejected the
timer queries on every route, leaving GPU duration unknown.

A separate WebGL probe measured 240 display callbacks at each stationary
start after nine seconds of warm-up. It identified the terrain program by
its vertex inputs and counted indexed submissions, calls to `useProgram`
and buffer writes across the whole context. The buffer figures exclude
textures and uniforms. The final column is the number of compiled programs
reported by the renderer.

| View            | Terrain calls | Terrain triangles | Buffer bytes per callback | Program binds per callback | Programs |
| --------------- | ------------: | ----------------: | ------------------------: | -------------------------: | -------: |
| Solara approach |       55 → 25 |   35,200 → 35,200 |         157,462 → 157,478 |            101.13 → 100.23 |  81 → 81 |
| Helios Arrivals |       46 → 27 |   29,440 → 29,440 |         147,840 → 147,840 |              65.45 → 65.50 |  57 → 57 |

There were no buffer creations or deletions within those windows.
Program binding frequency was effectively unchanged. The large buffer
updates include the existing animated scene. The 32 MiB figure is an
incremental visual budget. Neither JavaScript staging nor total driver
memory is included in it.

## Matched images

The five original pairs below are unmasked PNGs from the actual builds.
The mean is the absolute RGB difference in 8-bit channel values. The last
column counts the percentage of all channels changing by more than 8/255.
All five pairs are below the 0.5 mean and 0.25% review limits.

| View             | Before                                                                | After                                                               |   Mean | Above eight |
| ---------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- | -----: | ----------: |
| Solara Orbital   | [Before](../verification/milestone-13.11/13.11.4/solara-before.png)   | [After](../verification/milestone-13.11/13.11.4/solara-after.png)   |  0.224 |     0.0783% |
| Port Helios      | [Before](../verification/milestone-13.11/13.11.4/helios-before.png)   | [After](../verification/milestone-13.11/13.11.4/helios-after.png)   | 0.2523 |     0.0579% |
| Elevator gallery | [Before](../verification/milestone-13.11/13.11.4/gallery-before.png)  | [After](../verification/milestone-13.11/13.11.4/gallery-after.png)  | 0.0784 |     0.1179% |
| Arrivals         | [Before](../verification/milestone-13.11/13.11.4/arrivals-before.png) | [After](../verification/milestone-13.11/13.11.4/arrivals-after.png) | 0.0901 |     0.1894% |
| P-8 on foot      | [Before](../verification/milestone-13.11/13.11.4/pad-before.png)      | [After](../verification/milestone-13.11/13.11.4/pad-after.png)      | 0.0052 |     0.0124% |

The Arrivals repeat [before](../verification/milestone-13.11/13.11.4/arrivals-repeat.png)
and [after](../verification/milestone-13.11/13.11.4/arrivals-after-repeat.png)
triggered review at 0.3758%. A repeated control also crossed the line at
0.3013%. The pilot's idle animation moves the outline of the tail. Of 52,602
channels over eight on repeat, 38,589 were in the pilot region (the center
20% of the image below 54% of its height). The rate outside it was 0.1103%.
The lamps, lettering, window frames and distant skyline remained visible.
The published scores include the moving region.

The additional matched skyline retained 16 detailed blocks, 583,932 triangles,
five casters and 36,186 shadow triangles. It used the 1024² map and 269,280
cloud pixels at 14 steps on both builds. Calls fell from 174 to 139. Its
mean difference was 0.3234 with 0.168% over eight. The P-8 pair retained
the same pilot pose on `solara-orbital/hangar-1`, one lease, 12 shadow
draws, 35,956 shadow triangles and two safety fixtures.

### Inspection, power and docking

| View                   | Before                                                                      | After                                                                     |
| ---------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Grand Capital, matched | [Before](../verification/milestone-13.11/13.11.4/helios-before-matched.png) | [After](../verification/milestone-13.11/13.11.4/helios-after-matched.png) |
| Solara alignment       | [Before](../verification/milestone-13.11/13.11.4/alignment-before.png)      | [After](../verification/milestone-13.11/13.11.4/alignment-after.png)      |
| Helios approach        | [Before](../verification/milestone-13.11/13.11.4/approach-before.png)       | [After](../verification/milestone-13.11/13.11.4/approach-after.png)       |
| Helios on the pad      | [Before](../verification/milestone-13.11/13.11.4/landed-before.png)         | [After](../verification/milestone-13.11/13.11.4/landed-after.png)         |
| Pad 01 landing marks   | [Before](../verification/milestone-13.11/13.11.4/partial-before.png)        | [After](../verification/milestone-13.11/13.11.4/partial-after.png)        |
| Grid powered           | [Before](../verification/milestone-13.11/13.11.4/powered-before.png)        | [After](../verification/milestone-13.11/13.11.4/powered-after.png)        |
| Blackout               | [Before](../verification/milestone-13.11/13.11.4/blackout-before.png)       | [After](../verification/milestone-13.11/13.11.4/blackout-after.png)       |
| Power restored         | [Before](../verification/milestone-13.11/13.11.4/restored-before.png)       | [After](../verification/milestone-13.11/13.11.4/restored-after.png)       |
| Intact district        | [Before](../verification/milestone-13.11/13.11.4/intact-before.png)         | [After](../verification/milestone-13.11/13.11.4/intact-after.png)         |
| Damaged district       | [Before](../verification/milestone-13.11/13.11.4/recovery-before.png)       | [After](../verification/milestone-13.11/13.11.4/recovery-after.png)       |

The Assets Realm disables isolation while walking. The static Pad 01
Approach allowed the same installation, kit and placement to be isolated
on both builds. Both selected `portParts/Landing marks#pad-1`. The
isolated subset covered 37 foreground pixels versus 102 for the kit, then
4,458 after Locate. The images show the highlight in context before
restoring the scene.

The Capital & Weather Laboratory power drill started at 38,000 seconds.
At 7, 13 and 30 seconds the powered, dark and restored views went from
161, 161 and 165 calls to 129, 129 and 131. The first two had identical
triangle counts across builds. The restored frames differed by four
triangles. The intact waterfront and damaged recovery starts each saved
31 calls. These scenes use live weather, lighting and traffic.

The Solara docking images are 2.783 seconds into alignment at 86.89 m/s,
with 6.4 cm between positions. The Helios landing pair used the same
158.4 m apron radius and deck mask. A separate five-second sample reported
one missing scenery tile on the new build. Both published approaches at
11 seconds and the landed views had zero misses and no worker failures.

### Independent geometry check

A separate instrumented surface docking replay reconstructed the previous
individual mesh matrix and frustum test for each patch. For each visible
patch it checked the origin and exactly one submitted index range. For each
hidden patch it required zero such ranges. It also checked the remapped
indices and the position data when a stitched edge changed. The Playwright
probe ran in a separate page against the development module. It was absent
from the renderer used for all benchmarks and image pairs.

Across 229,581 patch tests, the reference selected 97,642 patches and the
new path drew them in 41,211 calls. The probe checked 1,278,720 indices and
405 position versions with zero mismatches. It counted 214 cells created
and 129 retired by touchdown, with 8.24 MiB of peak cell attribute and
index arrays during changes. That number refers to CPU arrays in the probe.
The renderer's incremental visual reservation peaked at 31.59 MiB in the
scored visits, unchanged from the control.

### Moving comparisons

Each replay shows the control on the left and the new build on the right.
The hangar uses elapsed simulation time, the walk uses elapsed capture time
and the exterior zooms use paired wheel inputs. These are inspection clips
sampled at eight images per second. Use the scored minutes for frame pacing.

| Site           | In                                                                           | Out                                                                  |
| -------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Solara Orbital | [Enter the bay](../verification/milestone-13.11/13.11.4/bay-in.mp4)          | [Take off](../verification/milestone-13.11/13.11.4/bay-out.mp4)      |
| Port Helios    | [Walk through Arrivals](../verification/milestone-13.11/13.11.4/walk-in.mp4) | [Return](../verification/milestone-13.11/13.11.4/walk-out.mp4)       |
| Solara Orbital | [Approach the hull](../verification/milestone-13.11/13.11.4/flyby-in.mp4)    | [Back away](../verification/milestone-13.11/13.11.4/flyby-out.mp4)   |
| Port Helios    | [Approach the city](../verification/milestone-13.11/13.11.4/skyline-in.mp4)  | [Back away](../verification/milestone-13.11/13.11.4/skyline-out.mp4) |

Both bay entries covered alignment to final approach in 97 samples. Each
takeoff recorded 60 samples through berth release. We repeated the control
bay and skyline captures after a slow recording. The hangar opening,
planet limb, window bars, floor markings, tower trim and signs stayed in
place in the sampled comparisons. The sky and pilot animations differ.
The skyline zooms reported up to two missing scenery tiles on each build.
The other six paths reported none, and no path reported a worker failure.
Sampling cannot exclude a defect lasting a single display frame.

## Verification and limits

TypeScript and the production build passed. The first full unit run timed
out on an offline walking test. All 3,098 tests in 198 files passed on
the rerun with four workers and the same timeout. This includes eight terrain
batch cases covering all visibility masks, rebase and frustum equivalence,
real grids at three resolutions, stitched positions and cell cleanup. All
18 integration tests passed. Repository lint reported 16 issues outside
this phase in the story documents, Structure Laboratory guide and the
Eclipse Dome import order.

### Ten visits per build

Each development run cancelled a load, measured an unloaded Flight Range
control, then revisited the lounge ten times with resets and returns to
the launcher. Both passed all 29 checks, including preset changes, resize,
the retained-object comparison and recovery of a parked pilot after forced
context loss.

| Measure                                                    |         Before |          After |
| ---------------------------------------------------------- | -------------: | -------------: |
| Programs in live visits                                    | 73 every visit | 73 every visit |
| Live geometries                                            |        126–139 |        107–109 |
| Live textures                                              |          28–29 |             29 |
| Tracked WebGL contexts released during the measured cycles |          42/42 |          42/42 |
| Workers after leaving each time                            |              0 |              0 |
| Collected heap, first → tenth, MiB                         |  38.53 → 43.15 |  38.65 → 43.13 |
| Collected heap, eighth → tenth, MiB                        |  42.90 → 43.15 |  42.91 → 43.13 |

Both heaps grew during warm-up. Neither build showed a growing program
count or retained more of the tracked renderer, lighting and rig objects
than the unloaded control. The similar residual heap rise on both builds
does not rule out a longer-term leak. The forced-loss step produced the
same Three.js warning about the context-loss extension on both builds.

The independent diagnostics teardown test deleted 518 of 518 queries and
retired 514 of 514 fences. No canvas remained after leaving. Diagnostics
off and ordinary Main issued no queries and recorded no traces. The
instrumented frame profiles had no sequence gaps or counter mismatches.

### Test Realms

The lighting replay passed 32 checks. Its skyline brightness reading
went from 84.0 to 42.7 during the outage and back to 87.2 on recovery.
Terrain and the three short planetary routes passed, including the river,
barrier islands and stress start. The general smoke run passed 36 checks.
The separate forced context-loss replay passed three.

The Port Helios wing replay followed the clinic signs in the emergency
start. Both active fixtures were safety lights at the
[approach markers](../verification/milestone-13.11/13.11.4/emergency-guide.jpg).
The control desk [restored six fixtures](../verification/milestone-13.11/13.11.4/emergency-restored.jpg).
All six remained active [on the return visit](../verification/milestone-13.11/13.11.4/emergency-revisit.jpg)
and the pilot returned to Pad 01. The dynamic shadow suite passed 14 checks.
The visibility reference and the reduced-motion resize from High to Medium
and back passed in separate runs. The latter preserved Main storage.

The hangar run exercised a continuous approach, boarding, paid repair,
lounge access and berth release. Travel reached Vesper, Aether and Solara.
The Lyra field test in a disposable browser profile covered 95 m on foot,
a reload away from the ship, return and takeoff. The controls replay passed.
A separate production preview launched Main at 1024 × 680 without the lab
controls. Both phone and tablet emulations received the desktop notice
without loading flight resources.

The excursion replay passed six checks, including Helios day and night
departures. In the isolated three-client multiplayer test, two pilots
shared a room while the control pilot stayed alone. Both observers
matched the remote ship model, paint, markers, emission and lamp count.
Positions, stellar light and sky fill stayed within the replay tolerances.
The transferred pilot arrived in Vesper and docked at Rime Survey. The
five multiplayer checks passed without warnings or errors.

The read-only Performance Realm opened the new report, History and all
15 before-and-after image pairs. It loaded the two sets of surface,
approach and takeoff recordings. The surface view pairs approximate
positions with timing samples. The hangar paths show geometry and draw
counts only. These paths require the separate local recordings under
`test-results/13.11/batching`.

The roadmap opened with four of five phases complete in fresh browser
profiles at 1440 × 900 and 1024 × 720. The plan link, phase filters and
personal checklist persistence passed. Lint passed on the 17 changed
source, test and documentation files in this phase.

## Decision

Keep the shared terrain change. It reduces the number of submitted draws
without lowering detail or changing selection. The existing programs
and independent visibility boundaries remain important on the two sites.
This phase leaves frame-time stability for
[13.11.5](../milestones/milestone-13.11.md#13115--frame-time-stability).
Prioritize the surface approach and the seat transitions. Recheck the
Arrivals tail latency and transient scenery misses. The triangle limit
is still exceeded and the GPU timings are unavailable on this machine.

This comparison covers the seven timed routes and targeted functional
replays. It does not cover the full release matrix, combat and debris
timings, server load, long sessions, reconnect under packet loss, other
GPUs or all weather and camera combinations. The short multiplayer
exercise checks rendering and room isolation on loopback.
