# 13.11.3 · Screen-space geometry on AC power

[Phase plan](../milestones/milestone-13.11.md#13113--screen-space-geometry-optimization) ·
[Measurements and trials](rendering-13.11.3.json) ·
[Visibility review](rendering-13.11.2-review.md) ·
[Diagnostics control](rendering-13.11.1-ac.md)

**Initial review, superseded by the [alignment verification](rendering-13.11.3-alignment.md).** Solara approach saved 26,464 submitted
triangles at peak (3.02%) and held 60 FPS. Both Helios Arrivals routes held
60 FPS. All five matched image pairs passed. The full Solara visit failed
the long-frame check. Its median rose from 23.5 to 26 intervals over
33.4 ms per minute. This result blocked the initial review.

The follow-up investigated the index upload and draw submissions
through seconds two to four of docking. The slow intervals cluster there.
A smaller triangle count has not established a GPU time saving.

## What changes on screen

The renderer keeps the close model and can draw fewer triangles across the
distant parts of the same mesh. It measures projected displacement using
the current projection, physical buffer height, nearest depth of the entire
strip and a viewport corner bound. Each strip changes below 0.18–0.32 pixels
and returns to full detail 0.07 pixels above its own threshold. Adjacent runs
change at different points. This is a reversible spatial transition with zero
double submission. There is no timer, second pass or extra GPU tier.

The shell pins the perimeter of each pair of strips, including the window rim.
The error estimate checks removed vertices and intersections of old and new
diagonals. Cylindrical fittings use the maximum chord deviation of the paired
sectors. They keep the same cap, side paint, power and fixture inputs. The
renderer keeps original vertex buffers, normals, UVs and draw order. Complete
runs can change inside a retained visibility interval. Runs split by a cut,
near-plane crossings, transparent surfaces, direct shadow casters and missing
projection data keep the original detail. The star pass still uses its own
proxies. The render origin and flight, walking, collision, terrain and lease
state are independent of these decisions.

### Selection and cost

The Assets reuse review and batch inventory pointed to the existing shell,
gallery and fittings. These are bounding rectangles of static geometry in the
exterior bookmark projections, clipped to the viewport. They overlap and include
hidden pixels. Distances are approximate vertex ranges in local metres. The
Helios measurement uses its terminal kit in the reference projection.

| Mesh              | Source triangles | Screen box | Distance in m | Material | Decision                                             |
| ----------------- | ---------------: | ---------: | ------------: | -------- | ---------------------------------------------------- |
| Solara shell      |          130,480 |      49.6% |   1,265–1,660 | Standard | Pair longitudinal strips away from returns           |
| Gallery           |          125,072 |      30.2% |   1,265–1,660 | Standard | Reduce eligible cylindrical fittings                 |
| Bay               |           81,508 |      15.5% |   1,279–1,554 | Standard | Keep steps, rails, threshold and landing surfaces    |
| Gallery guides    |           65,640 |      29.8% |   1,265–1,657 | Emissive | Preserve lights and reduce distant circular sections |
| Helios terminal   |           31,326 |      29.2% |       313–556 | Standard | Keep direct shadow geometry                          |
| Terminal lighting |            4,652 |      24.6% |       333–532 | Emissive | Keep markers                                         |

The railing inventory found individual straight beams and a curved window
frame meeting glass. Removing a post or folding the frame would change those
outlines. The same drum rule covers opaque street furniture from the shared
urban kit, including worker builds. Existing planet, asset, vegetation and ship
tiers stay in place. No per-facility distance or camera bookmark selects a tier.

The shell, gallery and guide retain 360, 658 and 586 candidate runs. Their
alternate CPU indices occupy 699,840, 166,752 and 257,472 bytes respectively
(1.07 MiB total). These figures exclude JS objects and vary with the street
kit elsewhere. Original and packed index arrays already belong to visibility.
Removing a batch releases the alternate arrays. The counters for tracked
visual allocations exclude those CPU arrays and driver memory.

The synthetic sweep in the JSON uses a 65° projection and 1,620 physical
pixels vertically. At 130 m the three batches saved zero triangles. At 400 m
they saved 33,142. At 1,200 m they saved 83,630. The reverse sweep restored
the close geometry. These distances describe the test camera only.

## Scored Test Realm runs

Apple M2 Pro, macOS 26.6.2, Chrome 159 with ANGLE Metal, headless WebGL,
60 Hz. Each launch used a fresh browser profile, default development Vite,
fixed High, 1920 × 1080 CSS and DPR 1.5. Buffers were 2880 × 1620 except
for Arrivals and its walk at 2784 × 1620. The comparison used frozen
workspaces including the same launcher fix. The only source difference
between the prior review build and this baseline was the launcher card.
The JSON records source hashes because the frozen copies have no Git metadata.

Power was sampled throughout each launch. Paired builds ran sequentially
with alternating order, without profiling, overlays or photography. A
9-second warm-up preceded two 60-second windows per primary launch.
Solara used Characters and Interiors, Hangar approach, then docking, exit,
walking, reboarding, takeoff and lease release. Helios used the Assets
Arrivals bookmark at night with the inspector hidden, followed by W for a
minute. The three controls used their authored or stationary routes with
12 seconds of warm-up. These are assisted Test Realms.

Values are medians of one-minute results. Worst intervals and resource
peaks are maxima. Long frames exceed 33.4 ms. Ready time covers the
launch shared by two primary windows. The [JSON](rendering-13.11.3.json)
includes individual trials, stages, settings, load observations and power
checks. Local traces live in `test-results/13.11/geometry`.

| Test Realm route |            FPS |         1% low |      p50 ms |       p95 ms |       p99 ms |    >33.4 ms |    Worst ms | Peak calls |    Peak triangles |
| ---------------- | -------------: | -------------: | ----------: | -----------: | -----------: | ----------: | ----------: | ---------: | ----------------: |
| Solara approach  |   60.0 → 60.01 | 44.225 → 44.39 | 16.7 → 16.7 | 20.95 → 20.8 | 22.05 → 21.9 |   0.0 → 0.0 | 27.1 → 29.8 |  184 → 184 | 875,562 → 849,098 |
| Solara visit     | 58.765 → 58.78 |  27.21 → 26.66 | 16.7 → 16.7 |  21.5 → 21.3 |  24.8 → 26.6 | 23.5 → 26.0 | 75.4 → 70.5 |  185 → 184 | 874,962 → 848,482 |
| Helios Arrivals  |        60 → 60 |  52.38 → 52.22 | 16.7 → 16.7 |  18.4 → 18.4 |  18.9 → 18.9 |       0 → 0 | 20.2 → 20.1 |  127 → 127 | 404,144 → 404,144 |
| Helios walk      |        60 → 60 |  51.66 → 51.29 | 16.7 → 16.7 |  18.5 → 18.5 |  19.1 → 19.1 |       0 → 0 |   28 → 23.9 |  127 → 127 | 405,918 → 405,908 |
| Surface docking  |  50.52 → 52.68 |  21.71 → 23.48 | 19.3 → 18.5 |  25.3 → 22.3 |  39.6 → 38.3 |     96 → 89 | 89.2 → 89.4 |  200 → 200 | 501,208 → 500,628 |
| Capital flyover  |  59.97 → 59.97 |  50.81 → 51.27 | 16.7 → 16.7 |  17.4 → 17.4 |  17.8 → 17.8 |       1 → 1 | 51.1 → 51.1 |  184 → 184 | 477,486 → 476,478 |
| Flight Range     |        60 → 60 |  52.65 → 50.95 | 16.7 → 16.7 |  17.5 → 18.5 |  17.7 → 19.2 |       1 → 0 | 43.2 → 36.3 |    47 → 47 |   12,554 → 12,554 |

| Route           |          Ready ms |  Δ FPS | Δ p95 ms | Δ p99 ms |          >16.7 ms |        >20 ms | Δ peak triangles | Peak visual MiB |
| --------------- | ----------------: | -----: | -------: | -------: | ----------------: | ------------: | ---------------: | --------------: |
| Solara approach | 3,241.0 → 3,343.5 |  +0.01 |    -0.15 |    -0.15 | 1,919.0 → 1,910.5 | 320.0 → 309.5 |          -26,464 |   29.59 → 29.59 |
| Solara visit    | 3,241.0 → 3,343.5 | +0.015 |     -0.2 |     +1.8 | 1,756.5 → 1,758.0 | 505.5 → 494.5 |          -26,480 |   31.59 → 31.59 |
| Helios Arrivals |     4,203 → 4,214 |      0 |        0 |        0 |     1,828 → 1,825 |         0 → 0 |                0 |   25.02 → 25.02 |
| Helios walk     |     4,203 → 4,214 |      0 |        0 |        0 |     1,826 → 1,819 |         2 → 1 |              -10 |   25.30 → 25.30 |
| Surface docking |     2,725 → 2,882 |  +2.16 |     -3.0 |     -1.3 |     2,707 → 2,812 |     973 → 412 |             -580 |   26.90 → 26.90 |
| Capital flyover |     2,882 → 2,674 |      0 |        0 |        0 |     1,771 → 1,794 |         5 → 3 |           -1,008 |   27.30 → 27.32 |
| Flight Range    |         863 → 868 |      0 |     +1.0 |     +1.5 |     1,773 → 1,779 |         2 → 3 |                0 |     3.00 → 3.00 |

### What still misses the targets

- Solara approach is 499,098 triangles and four calls over the reference.
  The whole visit still falls short of 59.5 FPS and exceeds the 16.7 ms p95
  and 20 ms p99 targets. The slowest one-second window contained 44 → 45
  callbacks during visits and 60 → 60 on approach.
- During the visit p99 rose by 1.8 ms and the 1% low fell from 27.21 to
  26.66 FPS. The paired long-frame counts, in chronological order, were
  23 → 26, 22 → 20, 26 → 26, 23 → 22, 25 → 30 and 24 → 26.
  The initial three pairs gave a median of 23 → 26. The repeat narrowed
  the difference without clearing it. The limit requires no increase.
  Counting by interval start, 100 of 143 long intervals on the baseline
  and 110 of 150 on the revision fell between 2 and 4 seconds after the
  docking window began. All other seconds together went from 43 to 40.
  The JSON contains the per-second bins. This locates the difference
  without assigning it to the CPU or GPU.
- The close Helios camera retained full detail on the eligible geometry.
  The ten-triangle difference between walking peaks does not measure a
  saving from this change. Arrivals remains 54,144 triangles over budget.
  Its p95 is still above one refresh despite 60 FPS throughput.
- The capital and surface controls still exceeded both submission budgets.
  Missing scenery peaked at 6 → 7 tiles in the capital and 2 → 2 during
  surface docking. Those maxima match the previous review. No primary
  timed route recorded missing scenery. The Flight Range control never
  reaches these meshes. Its 1 ms p95 increase is at the review tolerance.
  The surface improvement cannot be attributed to geometry alone.

### Revision history and invalid pair

The first implementation reduced triangle submissions but repeatedly copied
large unchanged index ranges. During initial Solara alignment its p95 CPU
visibility time was 1.6 ms, against 1.0 ms in the control. Six valid pairs
gave 26.5 → 27.5 long frames per visit. A 375.1 ms stall after lease release
invalidated the third visit. Both sides of pair 3 are preserved and excluded.
The issue did not recur at that magnitude. Load spiked during the first and
third updated launches. This does not establish a cause.

The revised packer copies intact blocks directly and reuses the GPU index
when an internal visibility change cannot affect the submitted range. No
projection threshold or lighting setting changed. The new alignment profile
measured 0.8 ms p95 CPU visibility. Solara pairs 8–13 and Helios pairs 8–10
are fresh runs of this revision. The three secondary controls use pairs 1–3
from the initial implementation. They predate the copy optimization. The
table includes 54 scored minutes. Earlier site trials and instrumented minutes
remain separate. Raw traces for the first candidate are in the local
`initial` subdirectory. Power was checked before each trial and throughout.
The second round allowed up to 90 seconds for high system load to subside
before launching each run. No trial was discarded for load alone.

## Comparison with previous reviews

These are published medians on the same hardware, taken at different times. The paired results above control for the current workload.

| Route           | FPS · diagnostics → visibility → geometry |              p95 ms |              Peak triangles |
| --------------- | ----------------------------------------: | ------------------: | --------------------------: |
| Solara approach |                   60.005 → 60.005 → 60.01 | 23.3 → 21.75 → 20.8 | 875,834 → 875,562 → 849,098 |
| Solara visit    |                   58.745 → 58.405 → 58.78 | 23.4 → 22.15 → 21.3 | 875,226 → 874,958 → 848,482 |
| Helios Arrivals |                            60 → 60.0 → 60 | 19.2 → 17.85 → 18.4 | 520,482 → 404,144 → 404,144 |
| Helios walk     |                            60 → 60.0 → 60 | 20.7 → 18.25 → 18.5 | 520,486 → 405,924 → 405,908 |
| Surface docking |                    49.86 → 53.335 → 52.68 |  22.3 → 20.8 → 22.3 | 558,476 → 501,454 → 500,628 |
| Capital flyover |                     59.97 → 59.97 → 59.97 |  18.4 → 17.6 → 17.4 | 478,938 → 477,110 → 476,478 |
| Flight Range    |                              60 → 60 → 60 |  18.4 → 17.4 → 18.5 |    12,554 → 12,554 → 12,554 |

## Solara docking stages

Each row uses the medians of the stage in the scored visits. The hold after release is included in the full minute above.

| Stage             |       Duration, ms |        p95 ms |      Worst ms | Long frames |
| ----------------- | -----------------: | ------------: | ------------: | ----------: |
| aligning/seated   | 11595.1 → 11594.25 |  22.35 → 23.1 | 46.45 → 46.45 | 18.5 → 20.0 |
| final/seated      |  3100.05 → 3100.55 |  19.8 → 20.15 | 21.45 → 21.15 |   0.0 → 0.0 |
| landing/seated    |      816.2 → 808.0 |  19.55 → 19.6 |   20.7 → 20.7 |   0.0 → 0.0 |
| landed/seated     |        38.4 → 39.2 |   38.4 → 39.2 |   38.4 → 39.2 |   1.0 → 1.0 |
| landed/exiting    |    2969.6 → 2967.8 | 22.05 → 22.15 |  70.75 → 69.8 |   1.0 → 1.0 |
| landed/walking    |   1528.55 → 1527.8 |  18.8 → 18.75 |  24.45 → 24.2 |   0.0 → 0.0 |
| landed/entering   |   3534.0 → 3524.15 |   22.3 → 22.2 |  35.85 → 35.6 |   1.0 → 1.0 |
| taking-off/seated |    4008.3 → 4018.1 |   21.4 → 21.4 |   26.4 → 24.9 |   0.0 → 0.0 |

## Frame profiles and resident detail

Separate instrumented minutes. All counts below are frame medians within each route or stage. Full and coarse count retained runs. A partially culled strip is ineligible. Savings come from the same camera frame. Peaks in the scoring table can occur at different times.

| View            | Submitted before → after | Shell full / coarse | Drums full / coarse | Shell saved | Drums saved | CPU visibility p95 ms |
| --------------- | -----------------------: | ------------------: | ------------------: | ----------: | ----------: | --------------------: |
| Approach        |        874,108 → 847,644 |           226 / 134 |         1,168 / 123 |      21,172 |       5,292 |             0.4 → 0.4 |
| Visit           |      331,124.0 → 328,900 |               0 / 0 |              0 / 50 |           0 |       2,388 |             0.8 → 0.7 |
| Alignment       |      487,110 → 488,534.0 |         173.0 / 0.0 |        578.0 / 50.0 |         0.0 |     2,388.0 |               1 → 0.8 |
| On foot         |    332,936.0 → 335,930.0 |         160.0 / 0.0 |         320.0 / 0.0 |         0.0 |         0.0 |             0.3 → 0.3 |
| Takeoff         |      394,200.0 → 392,740 |             131 / 0 |             60 / 50 |           0 |       2,388 |             0.7 → 0.7 |
| Arrivals        |        404,020 → 404,020 |               0 / 0 |               2 / 0 |           0 |           0 |             0.4 → 0.3 |
| Walk            |        384,340 → 384,340 |               0 / 0 |               3 / 0 |           0 |           0 |             0.3 → 0.3 |
| Surface docking |    431,728.0 → 430,960.0 |           0.0 / 0.0 |         33.0 / 13.0 |         0.0 |       768.0 |             0.2 → 0.2 |

The 35,063 instrumented frames reconciled with no missing IDs, truncated
captures or counter mismatches. GPU elapsed results failed validation in
all ten profiles. GPU duration is unknown. The median Solara approach
submitted 847,644 triangles, still 497,644 above target. On the close walk
there was no reduction. A change in the timing of the sampled frames can
move the median of a stage, especially when boarding. The same-frame
savings columns isolate the effect of this substitution.

The [Performance Test Realm](../playtesting/README.md#performance)
loads **13.11.3 · Geometry**. History uses the scored minutes. Frame analysis
can use the local traces if present. Screenshots loads the five paired views.

Separate surface profiles of the final code reached a landed state on both
builds. The revised surface flight saved 264–768 drum triangles per frame.
Frames with a missing scenery tile went from 82 of 3,216 to 67 of 3,242.
These two profiles support inspection of the surface trajectory. The scored
control minutes above remain the ones from the initial revision.

## Screenshots and motion

Unmasked PNGs from the Assets Realm and Landed P-8. Each primary pair
kept its original camera, buffer, High lighting and scene settings. All
four architectural pairs used 14 cloud samples and 1024² shadow maps.
Mean absolute RGB error is in 8-bit levels. The last column is the share
of RGB channels differing by more than eight levels. Review limits were
0.5 and 0.25% respectively.

| View            | Original                                                              | Updated                                                             |   Mean | Above eight |
| --------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- | -----: | ----------: |
| Solara Orbital  | [Before](../verification/milestone-13.11/13.11.3/solara-before.png)   | [After](../verification/milestone-13.11/13.11.3/solara-after.png)   | 0.2065 |      0.052% |
| Port Helios     | [Before](../verification/milestone-13.11/13.11.3/helios-before.png)   | [After](../verification/milestone-13.11/13.11.3/helios-after.png)   | 0.3795 |     0.1856% |
| Elevator arcade | [Before](../verification/milestone-13.11/13.11.3/gallery-before.png)  | [After](../verification/milestone-13.11/13.11.3/gallery-after.png)  | 0.0419 |     0.0654% |
| Arrivals        | [Before](../verification/milestone-13.11/13.11.3/arrivals-before.png) | [After](../verification/milestone-13.11/13.11.3/arrivals-after.png) | 0.0983 |     0.2076% |
| P-8             | [Before](../verification/milestone-13.11/13.11.3/pad-before.png)      | [After](../verification/milestone-13.11/13.11.3/pad-after.png)      | 0.0017 |      0.004% |

All five primary comparisons passed. Inspection included wing seams,
window rims, lettering, floor lighting and paw contact. On a repeated
skyline pass one side used 12 cloud samples and the other 14. The
difference grew to 0.8335 and 1.8142%, with over 99% of larger changes
in the upper half. A separate [before](../verification/milestone-13.11/13.11.3/helios-before-matched.png)
and [after](../verification/milestone-13.11/13.11.3/helios-after-matched.png)
at 14 samples, 16 city blocks and full shadows measured 0.331 and 0.1702%.

The repeat at Arrivals flagged 0.2834% above eight. Two unchanged baseline
captures differed by 0.3505%. Of the 39,667 large channel changes in the
repeat, 31,581 were in the central pilot region (40–60% of the width and
below 54% of image height). Outside that box 0.0636% of channels changed
by more than eight. The unmasked results include the moving pilot.
The comparison retains both repeats and the region counts.

### In motion

The left image is the original. The right image uses the updated renderer.
These are visual samples at 8 FPS. They cannot establish frame pacing.
The keyboard sequences use elapsed time. The exterior comparisons use the
same sequence of wheel inputs with no diagnostic coloring.

| Test Realm      | Inbound                                                          | Return                                                             |
| --------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| Solara exterior | [Closer](../verification/milestone-13.11/13.11.3/flyby-in.mp4)   | [Farther](../verification/milestone-13.11/13.11.3/flyby-out.mp4)   |
| Solara flight   | [Docking](../verification/milestone-13.11/13.11.3/bay-in.mp4)    | [Takeoff](../verification/milestone-13.11/13.11.3/bay-out.mp4)     |
| Helios skyline  | [Closer](../verification/milestone-13.11/13.11.3/skyline-in.mp4) | [Farther](../verification/milestone-13.11/13.11.3/skyline-out.mp4) |
| Helios Arrivals | [Walk](../verification/milestone-13.11/13.11.3/walk-in.mp4)      | [Return](../verification/milestone-13.11/13.11.3/walk-out.mp4)     |

The Solara camera sweep went from 44,556 to 5,688 saved shell triangles
and 23,202 to 2,082 saved drum triangles. It returned to the starting
counts. The live approach restored full shell detail before entering the
bay. The Arrivals walk stayed at full detail in both directions. The city
sweep changed drum counts with street residency. The closer skyline pass
recorded a transient peak of one missing scenery tile before and two after,
and both return passes peaked at one. Neither the bay nor the slow walk
reported missing tiles. The extra skyline pass is a coverage warning.

## Verification and limits

- All 3,085 unit tests, including 25 continuity and visibility tests, and all
  18 integration tests passed. Typecheck and production build passed. Biome
  passed on the changed files. Repository lint still reports 16 unrelated
  issues in the story documents, structure laboratory and `eclipseDome.ts`.
- The production preview passed four checks. The default development server
  passed 36 launcher and smoke checks, including the desktop gate. Medium
  and High, reduced motion, desktop resize from 1,366 to 1,100 pixels,
  the diagnostic overlay and reference toggle were checked separately.
  The roadmap retained two verified phases in fresh contexts at 1440 × 900
  and 1024 × 720. The development Performance Realm decoded all ten primary
  images at 2880 × 1620.
- The baseline and revised game passed 29 lifecycle checks each. Ten exits
  per build accounted for 41 opened and 41 lost contexts through the last
  cycle. Workers returned to zero after each exit. The first and last
  retained object counts matched, including one renderer, one visibility
  field and four render targets, within the unloaded control. A separate
  forced context loss resumed on both builds. Three logged the same
  `WEBGL_lose_context` warning in both builds during forced teardown.
  The query harness deleted all 500 created queries and retired all 496
  synchronization fences. Profiling was inactive in Main.
- Collected JS heap increased from 38.55 to 42.62 MiB on the baseline and
  38.35 to 42.70 MiB on the revision. The last two exits added 0.29 MiB
  on the revision. These runs cannot rule out sustained growth. Lifecycle
  and build checks on the live checkout also included the separately
  developed Performance Realm and its launcher changes. Timed runs and
  the paired images used the frozen game workspaces.
- Isolated multiplayer lighting passed five checks on a loopback-only
  Test Realm server with a disposable database. Lighting, dynamic shadows,
  artificial lighting, indirect lighting, exposure, terrain, public wings,
  travel, hangar, excursions and controls ran separately from scoring.
  These smoke checks do not establish multiplayer capacity.
- The Performance Realm loaded the six local 3D trajectories for this
  report. The Port Helios surface samples expose frame timing. The Solara
  approach and takeoff samples expose triangles and calls only.
