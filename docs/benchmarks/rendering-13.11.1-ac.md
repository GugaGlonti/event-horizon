# 13.11.1 · AC benchmarks and surface-docking fix

[Milestone](../milestones/milestone-13.11.md) · [Trial data](rendering-13.11.1-ac.json) ·
[Initial study and wider controls](rendering-13.11.1.md) ·
[Replay instructions](../playtesting/README.md#profile-rendering-in-a-test-realm)

**Decision.** Use the updated build for the diagnostics baseline. All six
surface approaches landed within the capture limit. The largest React update
during alignment fell from 317.4 to 3.7 ms in paired CPU profiles. Timer
contradictions now exclude invalid measurements automatically. The 60 FPS
delivery, submission and scenery targets remain open. No primary workload met
the 16.7 ms p95 target.

## Unprofiled runs

Each cell reads before → after. Values are medians of one-minute results.
A low is the 1% low in FPS. Long intervals exceed 33.4 ms. The last column
shows the median of each run's worst interval. Keep the failed surface
attempts below separate from valid scores.

| Test Realm workload        |           Pairs |             FPS |           Low |        p95 ms |        p99 ms |  Long / min |       Worst ms |
| -------------------------- | --------------: | --------------: | ------------: | ------------: | ------------: | ----------: | -------------: |
| Solara approach hold       |               6 |   60.00 → 60.01 | 38.37 → 37.63 | 23.15 → 23.30 | 25.45 → 25.75 |       0 → 0 |  28.65 → 29.05 |
| Solara dock, visit, depart |               6 |   58.74 → 58.75 | 25.78 → 25.94 | 23.50 → 23.40 | 27.35 → 27.55 | 25.5 → 25.5 |  72.00 → 72.15 |
| Helios Arrivals hold       |               3 |         60 → 60 | 45.68 → 44.78 |   18.9 → 19.2 |   20.7 → 20.9 |       0 → 0 |    24.6 → 25.0 |
| Helios Arrivals walk       |               3 |         60 → 60 | 40.58 → 40.42 |   20.9 → 20.7 |   23.9 → 23.6 |       0 → 0 |    26.7 → 26.9 |
| Helios surface docking     | 6 attempts each | invalid → 49.86 |     — → 23.99 |     — → 22.30 |     — → 39.05 |    — → 95.5 | 312.05 → 57.80 |
| Capital flyover            |               3 |   59.97 → 59.97 | 47.65 → 46.37 |   18.4 → 18.4 |   19.4 → 19.6 |       1 → 1 |    48.1 → 48.0 |
| Empty flight course        |               3 |         60 → 60 | 51.50 → 51.33 |   18.3 → 18.4 |   18.9 → 18.9 |       0 → 0 |    30.0 → 30.5 |

The first three Solara visits had 25 → 26 long intervals per minute. A
second three-pair set gave 26 → 25. Both sets are retained. The slowest
second of the visit had a median 45 → 46 frames. Alignment remains the
largest cluster. The final updated approach hold recorded one interval
just over 33.4 ms. Helios Arrivals had none in any run. The two locations
show no consistent throughput gain from this change.

All six original surface attempts failed the gap check, ranging from 307.8
to 351.1 ms. The six successful replacements ranged from 55.5 to 76.0 ms.
For diagnosis only, the invalid attempts had a median 49.62 FPS with
p95 22.55 ms, p99 39.35 ms and 96.5 long intervals. Median first landed
sample was 16.50 s on both builds. The worst second improved from 42 to 47
frames. Use the six **valid updated** runs as this route's first baseline.

## Resource peaks and readiness

Peaks include auxiliary passes. A single value is unchanged. Readiness is
median click to ready in ms, using the scenario selection for the controls.
The last column counts pending required scenery tiles at peak.

| Workload                           | Draws |         Triangles |      Ready ms | Missing |
| ---------------------------------- | ----: | ----------------: | ------------: | ------: |
| Solara hold                        |   184 |           875,834 | 3,065 → 3,063 |       0 |
| Solara visit                       |   185 | 875,234 → 875,226 |   same launch |       0 |
| Helios hold                        |   128 |           520,482 | 4,136 → 4,125 |       0 |
| Helios walk                        |   128 |           520,486 |   same launch |       0 |
| Surface, including failed attempts |   200 | 557,288 → 558,476 | 2,541 → 2,530 |       2 |
| Capital                            |   184 | 479,966 → 478,938 | 2,498 → 2,499 |   6 → 7 |
| Course                             |    47 |            12,554 |     865 → 870 |       0 |

Worker failures were zero. Tracked planetary allocations peaked at 29.59 MiB.
This counter excludes JS heap and driver allocations. The capital's transient
miss count and both surface peaks require follow-up. There was no preceding
valid surface minute to compare. The maximum over the failed attempts was
1,188 triangles lower (0.21%). In matched CPU traces the city group had
the same 291,334-triangle peak on both builds. It reached that count at
2.22 s before and 1.78 s after, overlapping different submissions. The full
scene peak changed despite identical street buffers. Preserve 558,476 as the
comparison figure and review the overlap during visibility work.

## Conditions and reproducibility

- Local December 29, 2026 run on an Apple M2 Pro, macOS 26.6.2, Chrome
  159.0.8154.113 headless, hardware ANGLE Metal, approximately 60 Hz. All
  1,341 samples across 49 timed launches reported AC power. The longest
  sampling interval was five seconds. Host activity was uncontrolled.
- Two frozen development Vite copies of `26b4a58` plus local work shared
  assets and dependencies. SHA-256 values in the JSON cover sorted relative
  paths, a NUL and file bytes for each source and script tree, plus the Vite
  config separately. The copies lacked Git metadata. The CPU diagnostic
  preceded the final context-loss invalidation and idle-query guard. All
  unprofiled updated scores and GPU runs used the final source.
- Fresh browser sessions, sequential launches, alternating build order,
  fixed High, 1920 × 1080 CSS, DPR 1.5. Buffers were 2880 × 1620 except
  Arrivals at 2784 × 1620. No captures, builds or profilers during scoring.
  Separate browser checks and diagnostic profiles are excluded from scores.
- Use `exposure-benchmark` with `EXPOSURE_SITE=solara` or `helios` for the
  hold followed by the visit or walk. Use `benchmark` with fixed High and
  the authored `docking-lab/surface`, `capital-lab/capital-flyover` and
  stationary `flight-range/course` starts. Exposure warmed for 9 seconds and the controls for 12.
  See the JSON for per-run counts, clock windows, launch times, stages,
  fault metadata and peak frames. The original study covers the remaining
  nine secondary routes and the jump counter check.
## Surface approach

The old version landed each time but exceeded the 250 ms capture limit. The
first three unprofiled attempts reached 330.1, 307.8 and 308.6 ms. Keep these
failures separate from scored minutes. The new version landed with gaps no
larger than 55.5, 56.0 and 57.7 ms in the same three trials.

A separate Chrome CPU sample during alignment found about 241 ms in detailed
street geometry and 62 ms in pavement lighting under `UrbanDistrict`. These
are sampled, inclusive estimates. The matched React profile gives the following
measurements in milliseconds.

| Surface docking, one CPU profile per version | Before |  After |
| -------------------------------------------- | -----: | -----: |
| Largest React update during alignment        |  317.4 |    3.7 |
| Largest React update in the minute           |  317.4 |   34.0 |
| Worst callback interval                      |  321.6 |   64.6 |
| First landed frame from capture start        | 16,484 | 16,187 |

The shared planetary workers now prepare the detailed street geometry and
256² irradiance mask ahead of the normal 6 px transition. Frame 840 recorded
the 76,484-triangle Helios street mesh about 1.28 s into the new trace. The
original coarse representation remains until both inputs are available.
Tests compare transferred indices, attributes, bounds, inspection metadata and
mask bytes with the original generator. Nothing in flight, lighting, the camera
or the quality preset depends on the replay or its location.

The change removes the large React update. Sustained surface throughput is
still below budget. The surface frame profile counted transient missing
scenery requests in 61 frames and reached two at once. The original build
also reached two. These counters alone cannot distinguish replacement work
from visible holes. Check tile coverage during approach before changing
visibility or streaming.

## GPU diagnostics on ANGLE Metal

The [earlier whole-render samples](rendering-13.11.1.md#profiling-overhead-and-timer-integrity)
reported 82.7–103.0 seconds of elapsed work per 60 seconds. Chrome exposed
64 elapsed-query bits and zero timestamp bits on this machine. The other
tested ANGLE selections used software rendering without elapsed-query support.

On each of five fresh contexts the sum of serial elapsed scopes exceeded
the time physically available between issue and result observation, even
allowing 1 ms clock tolerance. This happened during warm-up. The profiler
stopped issuing elapsed queries, retired outstanding handles and marked all
nine windows `rejected`. There were **zero usable elapsed samples**. The fault
survives warm-up even if the scored window has no raw query to sum. A window
spanning context loss must be repeated. Absolute GPU execution cost, including
the cost of each pass, remains unknown on this backend.

| Session              | First impossible scope | Poll | Excess ms | Queries issued |
| -------------------- | ---------------------- | ---: | --------: | -------------: |
| Solara whole render  | frame                  |    8 |     5.575 |              7 |
| Solara passes        | shadow                 |    6 |     1.145 |             14 |
| Helios whole render  | frame                  |    9 |     1.916 |              8 |
| Helios passes        | main                   |    8 |     5.545 |             14 |
| Surface whole render | frame                  |   29 |     1.873 |             28 |

An independent WebGL2 fence after submission was observed for every one of
**31,655 frames**. Frame IDs were consecutive. Group, pass and renderer totals
agreed throughout. The time to observe a signaled fence includes queued work,
scheduling and the delay to the next poll. It provides an upper bound on
completion latency. Never use it to rank shader cost.

Each row below gives FPS / p95 callback ms from a **separate diagnostic run**,
then p95 time to observe completion in ms / polls. The latter is measured after
the main submission in both modes. Compare with the unprofiled scores above.

| Workload        | Whole render |       Passes | Whole observation | Pass observation |
| --------------- | -----------: | -----------: | ----------------: | ---------------: |
| Solara hold     |    60 / 22.7 |    60 / 22.9 |          31.7 / 2 |         31.8 / 2 |
| Solara visit    | 58.78 / 23.0 | 58.77 / 23.3 |         100.0 / 5 |         99.2 / 5 |
| Helios hold     |    60 / 18.7 |    60 / 19.0 |          31.5 / 2 |         31.7 / 2 |
| Helios walk     |    60 / 19.3 |    60 / 19.2 |          31.9 / 2 |         31.9 / 2 |
| Surface docking | 49.92 / 21.9 |            — |         120.8 / 6 |                — |

Solara alignment reached six polls at p95. Exiting and entering the ship
reached five, while final approach, landing, walking and takeoff reached two.
Start the visibility work with alignment. The [stage breakdown and owners](rendering-13.11.1.md)
still apply. Check both CPU submission and delayed completion after each
change. The single diagnostic runs do not establish a profiler speedup.

## Matched views

The links open original 2880 × 1620 PNGs. The first four comparisons in the
Asset Library use the named camera and lighting preset, inspector hidden.
The fifth uses Landed P-8 in the Characters & Interiors tab, then F to disembark. The
animation clock ran freely, so these captures are not synchronized to a tick.
The table reports mean absolute RGB channel error on a 0–255 scale and the
percentage of channels differing by more than eight. The last column compares
two captures of the original build.

| View                             | Original                                                                 | Updated                                                                |    Mean / over 8 |  Original repeat |
| -------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ---------------: | ---------------: |
| Solara · Three-quarter · Day     | [Before](../verification/milestone-13.11/13.11.1-ac/solara-before.png)   | [After](../verification/milestone-13.11/13.11.1-ac/solara-after.png)   | 0.1556 / 0.0618% | 0.1487 / 0.0582% |
| Solara · Elevator arcade · Night | [Before](../verification/milestone-13.11/13.11.1-ac/gallery-before.png)  | [After](../verification/milestone-13.11/13.11.1-ac/gallery-after.png)  | 0.0657 / 0.0460% | 0.0658 / 0.0479% |
| Helios · Grand Capital · Day     | [Before](../verification/milestone-13.11/13.11.1-ac/helios-before.png)   | [After](../verification/milestone-13.11/13.11.1-ac/helios-after.png)   | 0.2905 / 0.1060% | 0.3359 / 0.1415% |
| Helios · Arrivals · Night        | [Before](../verification/milestone-13.11/13.11.1-ac/arrivals-before.png) | [After](../verification/milestone-13.11/13.11.1-ac/arrivals-after.png) | 0.0330 / 0.0832% | 0.0260 / 0.0653% |
| Solara · P-8 on foot             | [Before](../verification/milestone-13.11/13.11.1-ac/pad-before.png)      | [After](../verification/milestone-13.11/13.11.1-ac/pad-after.png)      | 0.0170 / 0.0522% | 0.0203 / 0.0627% |

Both sets stayed below the 0.5 mean and 0.25% review thresholds. Native crops
retained the illuminated hangar ribs, arcade edges, pilot gear and terminal
lettering. Helios had the largest difference. About 98% of its channels
changing by more than eight were in the upper half of the image. Compare
the [second original](../verification/milestone-13.11/13.11.1-ac/helios-repeat.png)
and [second updated capture](../verification/milestone-13.11/13.11.1-ac/helios-after-repeat.png).
Both daytime Helios views recorded 16 detailed blocks, 135 patches, 174 draws
and 631,482 triangles. Solara's exterior varied by one draw and 12 triangles.

## Verification and limits

- All 3,056 unit tests and 18 integration tests passed. Typecheck and production
  builds passed on the snapshot and live checkout. In a separate preview,
  Main launched with the profiling URL present. Phone and tablet emulation
  showed the desktop notice with zero flight resources.
- Test Realm replays passed for lighting, dynamic shadows, artificial lighting,
  indirect lighting, atmosphere and exposure, terrain, travel, excursions, hangar,
  controls and context loss. The isolated loopback lighting network replay
  reached Vesper and landed, with one control pilot in a separate pool.
- At 1366 × 768 the independent WebGL probe observed 525 queries and 520
  fences across four profiled launches. It counted matching deletions and
  no such probes in Main or with profiling disabled. The ten-cycle lifetime
  replay retired 41 of 41 contexts, left zero workers and recovered from
  context loss. Tracked retained object counts matched the unloaded control.
  Collected heap rose from 38.38 to 42.36 MiB over ten cycles. A longer soak
  is needed to assess sustained growth.
- A fresh roadmap at 1440 × 900 and 1024 × 720 showed 1 of 5 phases and
  passed the link, filter and saved-progress checks. Launcher smoke stopped
  at image decoding. The only failed image on both builds was the missing
  `/assets/realms/story-lab.webp`. Repository lint flagged 16 unrelated
  issues in story files, the Asset Library guide and `eclipseDome.ts`.
  Focused checks on the changed code and documentation passed.
