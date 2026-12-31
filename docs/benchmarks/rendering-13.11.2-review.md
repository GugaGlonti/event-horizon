# 13.11.2 · Visibility review on AC power

[Phase plan](../milestones/milestone-13.11.md#13112--visibility-and-occlusion) ·
[Measurements](rendering-13.11.2-review.json) ·
[Surface fix](rendering-13.11.2-ac.md) ·
[Original visibility trials](rendering-13.11.2.md) ·
[Accepted diagnostics control](rendering-13.11.1-ac.md)

**Phase verified.** The matched comparisons cleared the intermediate
frame-time checks. The visibility change cut submissions inside both
facilities. Consistent 60 FPS remains open for the milestone. Solara
alignment and seat transitions, scenery coverage and occasional memory
pressure still need work.

## What reproduced

The two-pair result had put Solara approach at 54.88 FPS, Arrivals at
58.42 FPS and walking at 58.06 FPS. Six new matched pairs brought all three
back to about 60 FPS. The capital flyover reached 59.97 FPS with one long
interval per minute. No new renderer change was necessary to reproduce those
rates. Individual runs still stall. The data cannot establish the cause of the
earlier slowdown.

At Solara the visit still misses 60 FPS. Across six pairs p95 and p99 both
improved, while mean throughput fell by 0.185 FPS. The 11.6-second alignment
accounted for a median 19 → 17.5 long intervals. The slowest updated visit
had 67 long intervals, including 12 on final approach and 31 as the pilot
left the ship. The next visit on that same build had 23 in total. The six
updated counts were 67, 23, 26, 18, 27 and 28. One approach also reached
97.1 ms. The two most variable visits and the control runs are preserved
in the data. A macOS load average alone did not predict these events.

### A quality mismatch at Helios

The sixth pair used the same canvas, DPR, scene and High label, but the
updated run peaked at 31.999 MiB. Its cloud target had 142,272 pixels
instead of 269,280, and its shadow map had 512 rather than 1024 pixels
per side. It also submitted 80 calls and up to 446,168 triangles on the
walk. The allocation pattern is consistent with the shared 32 MiB budget
fallback. The log does not identify which allocation triggered it.
Both sides of that pair remain in the data and are excluded from scores.

The [exposure replay](../../scripts/measureExposure.mjs) now checks the
minimum cloud pixels and shadow map size across each minute. Previously
it only retained peaks. All four subsequent Helios pairs and the last
three Solara pairs passed the continuous checks. The earlier qualifying
pairs have matching target peaks. No test disabled the safety fallback
or raised the allocation ceiling. The isolated fallback remains a
residency risk.

## Matched unprofiled minutes

Before is the initial visibility implementation. After adds the surface
apron mask and 48-triangle street bounds. Both include the earlier
visibility work. Values are medians of one-minute results. Worst interval,
calls, triangles and tracked visual allocation are maxima. Long intervals
exceed 33.4 ms. Ready time is shared by the two segments of one launch.

| Test Realm route |             FPS |          1% low |       p50 ms |        p95 ms |        p99 ms |    >33.4 ms |     Worst ms | Peak calls |    Peak triangles |
| ---------------- | --------------: | --------------: | -----------: | ------------: | ------------: | ----------: | -----------: | ---------: | ----------------: |
| Solara approach  |   60.0 → 60.005 |  40.675 → 40.96 |  16.7 → 16.7 | 21.85 → 21.75 |  23.3 → 23.45 |   0.5 → 0.0 |  44.2 → 97.1 |  184 → 184 | 875,562 → 875,562 |
| Solara visit     |  58.59 → 58.405 | 24.655 → 24.985 |  16.7 → 16.7 |  22.3 → 22.15 | 28.95 → 27.25 | 27.5 → 26.5 | 73.5 → 119.6 |  184 → 185 | 874,940 → 874,958 |
| Helios Arrivals  |     60.0 → 60.0 |   51.27 → 50.65 | 16.65 → 16.7 | 17.95 → 17.85 |   18.7 → 18.6 |   0.0 → 0.0 |  28.2 → 31.4 |  127 → 127 | 406,976 → 404,144 |
| Helios walk      |   59.975 → 60.0 |  46.97 → 48.475 |  16.6 → 16.7 | 17.95 → 18.25 |  19.55 → 19.4 |   1.0 → 0.0 |  80.9 → 32.7 |  127 → 127 | 409,518 → 405,924 |
| Surface docking  | 49.535 → 53.335 |  23.39 → 24.855 |  20.4 → 18.4 |  22.85 → 20.8 | 39.55 → 37.35 | 98.0 → 89.0 |  86.7 → 76.3 |  200 → 200 | 503,470 → 501,454 |
| Capital flyover  |   59.94 → 59.97 |   44.16 → 46.83 |  16.7 → 16.7 |   17.5 → 17.6 |   18.9 → 19.3 |       1 → 1 |  71.7 → 57.6 |  184 → 184 | 477,494 → 477,110 |
| Flight Range     |         60 → 60 |   54.73 → 54.86 |  16.7 → 16.7 |   17.5 → 17.4 |   17.7 → 17.7 |       0 → 0 |  31.2 → 33.5 |    47 → 47 |   12,554 → 12,554 |

| Route           |          Ready ms |  Δ FPS | Δ p95 ms | Δ p99 ms |          >16.7 ms |          >20 ms | Δ peak triangles | Peak visual MiB |
| --------------- | ----------------: | -----: | -------: | -------: | ----------------: | --------------: | ---------------: | --------------: |
| Solara approach | 3,428.0 → 3,494.0 | +0.005 |     -0.1 |    +0.15 | 1,841.0 → 1,830.0 |   516.5 → 495.5 |                0 |   29.59 → 29.59 |
| Solara visit    | 3,428.0 → 3,494.0 | -0.185 |    -0.15 |     -1.7 | 1,786.5 → 1,792.5 |   619.5 → 636.5 |              +18 |   31.59 → 31.59 |
| Helios Arrivals | 4,153.0 → 4,287.5 |      0 |     -0.1 |     -0.1 | 1,757.0 → 1,764.0 |      7.0 → 12.0 |           -2,832 |   25.02 → 25.02 |
| Helios walk     | 4,153.0 → 4,287.5 | +0.025 |     +0.3 |    -0.15 | 1,746.5 → 1,785.5 |     29.5 → 21.0 |           -3,594 |   25.30 → 25.30 |
| Surface docking | 2,694.5 → 2,686.0 |   +3.8 |    -2.05 |     -2.2 | 2,612.0 → 2,795.0 | 1,738.5 → 190.5 |           -2,016 |   26.90 → 26.90 |
| Capital flyover |     2,846 → 2,731 |  +0.03 |     +0.1 |     +0.4 |     1,794 → 1,801 |         15 → 12 |             -384 |   27.34 → 27.30 |
| Flight Range    |         863 → 874 |      0 |     -0.1 |        0 |     1,791 → 1,720 |           1 → 1 |                0 |     3.00 → 3.00 |

The earlier six surface pairs and first two Flight Range pairs are carried
forward from the identical source snapshots. All other comparisons above are
fresh. There are 72 scored minutes across 48 launches including six surface
pairs and three pairs each for the capital and Flight Range. The shortened
two-pair site comparisons from the previous report remain separate.
At the capital, missing scenery counters peaked at 6 → 7, matching the
earlier diagnostics ceiling. Surface still reached two. Both need attention
before milestone release.

## Direct check against the accepted build

The six pairs above compared two visibility builds. Their highest updated
visit was one draw and 18 triangles above the immediate control. The older
13.11.1 report also had a slightly better median of 25.5 long intervals.
To test these differences, we ran another three alternating pairs against
the actual 13.11.1 renderer snapshot. The source hash matches the original
visibility control. Both builds used the stricter allocation checks.

| Solara   |           FPS |      p95 ms |      p99 ms | Long / min | Peak calls |    Peak triangles |
| -------- | ------------: | ----------: | ----------: | ---------: | ---------: | ----------------: |
| Approach | 59.99 → 59.94 | 21.7 → 21.7 | 23.6 → 23.7 |      0 → 0 |  184 → 184 | 875,834 → 875,562 |
| Visit    | 58.49 → 58.54 | 22.9 → 22.0 | 28.0 → 27.4 |    31 → 27 |  185 → 184 | 875,226 → 874,928 |

The peak and hitch differences did not reproduce against the accepted
renderer. The six-pair 185-call peak still matches the archived 13.11.1
peak. Keep these 12 minutes separate from the table above. Run-to-run
variation exceeds the small throughput changes at Solara.

## Separate frame profiles

These traces use the same two visibility snapshots as the main table.
The before traces are from the preceding AC session. Counts are frame
medians. Bounds and savings refer to the updated camera pass. Calls and
submitted triangles include auxiliary passes. Timing columns give p95 in
milliseconds. The GPU elapsed timer failed validation in every trace.
The fence column includes queueing and browser scheduling through a later
successful poll and cannot establish GPU execution time.

| View            |  Omitted / tested |       Calls | Submitted triangles | Triangles avoided | Visibility CPU | Render loop | Fence observed |
| --------------- | ----------------: | ----------: | ------------------: | ----------------: | -------------: | ----------: | -------------: |
| Solara approach |         2 / 4,834 |   181 → 181 |   874,108 → 874,108 |               272 |      0.4 → 0.4 |   3.7 → 4.2 |    31.4 → 30.9 |
| Solara visit    | 1,770.0 / 4,312.0 | 151 → 151.0 | 331,288 → 331,288.0 |         387,192.0 |      0.7 → 0.7 |     4 → 5.2 |  100.5 → 103.3 |
| Arrivals        |     1,877 / 2,461 |   127 → 127 |   406,852 → 404,020 |           116,338 |      0.4 → 0.3 |     4 → 4.2 |      31 → 30.5 |
| Walk            |     1,838 / 2,462 |   122 → 122 |   388,528 → 384,328 |           114,058 |      0.4 → 0.3 |     4.3 → 4 |    31.6 → 30.5 |
| Surface docking |   607.0 / 2,489.0 | 173 → 173.0 | 431,944 → 431,728.0 |          46,512.0 |      0.3 → 0.3 |   4.8 → 6.3 |    124.1 → 119 |

All ten windows had continuous frame IDs and zero draw-count mismatches.
Alignment took 0.8 ms p95 for visibility on both builds. Its fence delay
went from 113.0 to 122.7 ms, compared with about 31 ms on approach. The
corresponding CPU render-loop p95 rose from 4.5 to 5.8 ms. Visibility alone
does not explain the stall. Neither a higher average FPS nor a lower p95
guarantees a smooth seat transition.

## Test conditions

Apple M2 Pro, macOS 26.6.2, Chrome 159.0.8154.113 using ANGLE Metal at
60 Hz. Both snapshots came from 26b4a58 with pending changes. Use default
development Vite and the [Test Realm replay commands](../playtesting/README.md#profile-rendering-in-a-test-realm).
Alternate fresh Chrome launches on AC. Warm the exposure sites for nine
seconds, then measure the hold and movement for 60 seconds each. Warm
Landing & Docking, Cities & Weather and Flight Range for 12 seconds before a 60-second
benchmark. Keep High, 1920 × 1080 CSS and DPR 1.5. Buffers were 2880 × 1620
except Arrivals at 2784 × 1620. Capture images and run profiling separately.

The fresh timing runs used the frozen game builds. The only workspace
differences from the updated snapshot are the launcher card repair and the
stricter exposure harness. The latter was used from pair 7 onward and in
the direct comparison. Site pair numbering resumes at
4 to distinguish the previously shortened session. See the JSON for the
exact run list, readiness, stages, source hashes and sampling windows.
The real-time captures, power logs and scripts are retained locally under
`test-results/13.11/visibility-review`.

## Lifecycle and isolation

- The Story card now reuses the character artwork. End reveals the end of
  the two-row strip even when its final row is short. The original smoke
  test passed all 36 checks. Its keyboard and image assertions are unchanged.
- Ten exits per build retired 42 of 42 WebGL contexts on each build. Workers
  returned to zero after every exit. The first and last collected counts
  matched the unloaded Flight Range for the visibility objects, including
  one retained `PlanetCover` on the updated build. The initial attempt on the
  control used the new harness, which expected that class to exist. The
  matching historical harness passed all 29 checks on the control.
- Collected JS heap went from 38.56 to 42.75 MiB on the control and 38.26
  to 42.98 MiB on the updated build. Most growth occurred early. On the
  updated build the final two exits still added 0.29 MiB. The ten-cycle
  check cannot rule out slower growth. Forced context loss recovered with
  the known Three.js loss-extension warning.
- The separate frame, pass and disabled profiling replay released 517 of
  517 queries and 513 of 513 fences. Main and unprofiled launches issued
  none. The 1366 × 768 reduced-motion check covered Medium, High, resize
  and panel cleanup. Lifetime testing covered Low, Ultra, Custom, Adaptive,
  High, launch cancellation, reset and parked visits.
- Isolated loopback multiplayer passed five checks including shared flight,
  transfer and landing. A production preview passed four checks including
  desktop launch and the phone/tablet gate. No production measurements
  enter the scores.

- Lighting, dynamic shadows, artificial lighting, indirect lighting,
  atmosphere/exposure, terrain, travel, wings, hangar, excursions and controls
  passed. The first excursion launch inherited a wings-only filter. Rerunning
  without that filter passed all six checks. Brief power interruptions affected
  lighting, wings and the control lifetime run. All three ran again on AC.
  All 1,814 samples from the recorded benchmark and profiling launches,
  including the invalid quality pair and the separate control, reported AC.
- Type checking, build, 3,068 unit tests and 18 integration tests passed.
  One offline walking case timed out in the first concurrent run. Its file
  and the complete suite passed on repeat with the original timeout.
  Repository lint still reports 16 unrelated formatting and import issues in
  the story documents, structure guide and `eclipseDome.ts`. Changed files
  pass Biome. The tracker passed filter, navigation and persistence checks
  at 1440 × 900 and 1024 × 720.

## Matched captures

Full-size PNGs from the actual Test Realms. The differences below use all
RGB channels. The review flags are a mean above 0.5/255 or more than 0.25%
of channels changing by over eight. The pilot and sky move between captures.
The camera framing, selected High preset and render target dimensions match.

| View                            | Before                                                                             | After                                                                             | Mean / 255 | Channels over 8 |
| ------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------: | --------------: |
| Solara Orbital                  | [Before](../verification/milestone-13.11/13.11.2-review/solara-before.png)         | [After](../verification/milestone-13.11/13.11.2-review/solara-after.png)          |     0.2032 |         0.0596% |
| Elevator arcade                 | [Before](../verification/milestone-13.11/13.11.2-review/gallery-before.png)        | [After](../verification/milestone-13.11/13.11.2-review/gallery-after.png)         |     0.0966 |         0.1174% |
| Landed P-8                      | [Before](../verification/milestone-13.11/13.11.2-review/pad-before.png)            | [After](../verification/milestone-13.11/13.11.2-review/pad-after.png)             |      0.091 |         0.2265% |
| Port Helios, 14 cloud samples   | [Before](../verification/milestone-13.11/13.11.2-review/helios-before-matched.png) | [After](../verification/milestone-13.11/13.11.2-review/helios-after-matched.png)  |     0.4154 |          0.244% |
| Arrivals, repeat                | [Before](../verification/milestone-13.11/13.11.2-review/arrivals-repeat.png)       | [After](../verification/milestone-13.11/13.11.2-review/arrivals-after-repeat.png) |     0.0376 |         0.0726% |
| Arrivals, first                 | [Before](../verification/milestone-13.11/13.11.2-review/arrivals-before.png)       | [After](../verification/milestone-13.11/13.11.2-review/arrivals-after.png)        |     0.2133 |         0.3794% |
| Port Helios, first              | [Before](../verification/milestone-13.11/13.11.2-review/helios-before.png)         | [After](../verification/milestone-13.11/13.11.2-review/helios-after.png)          |     0.8511 |         1.7824% |
| Port Helios, repeat             | [Before](../verification/milestone-13.11/13.11.2-review/helios-repeat.png)         | [After](../verification/milestone-13.11/13.11.2-review/helios-after-repeat.png)   |     0.8091 |         1.7114% |
| Port Helios, 10 samples early   | [Before](../verification/milestone-13.11/13.11.2-review/helios-before-natural.png) | [After](../verification/milestone-13.11/13.11.2-review/helios-after-natural.png)  |     1.0408 |         2.3109% |
| Port Helios, 10 samples settled | [Before](../verification/milestone-13.11/13.11.2-review/helios-before-steady.png)  | [After](../verification/milestone-13.11/13.11.2-review/helios-after-steady.png)   |     0.3948 |         0.1694% |

The first Helios skyline pair used 14 → 12 cloud samples at the same
resolution. About 97% of the flagged channels were in the upper half.
The repeat showed the same sampling difference. Two attempts to wait for
14 samples timed out on the updated build. The final capture after other
checks ended reached 14 on both builds with the normal pacing policy.
That pair passed both limits. With 10 samples on both builds the early
pair also flagged differences, which settled below both limits after
waiting. The sampling difference alone cannot explain all sky variation.
Arrivals exceeded the channel fraction in the first pair and passed on
repeat. Inspection of the station ribs, apron, facade, signs, fixtures,
pilot and shadows found no missing features.

The paired clips show the original on the left and the update on the right.
They follow normal inputs, aligned by elapsed time at eight samples per
second. They are unsuitable for measuring frame pacing. Each crossing had
zero missing scenery and worker failures in the sampled frames.

- Solara hangar [inbound](../verification/milestone-13.11/13.11.2-review/bay-in.mp4)
  and [outbound](../verification/milestone-13.11/13.11.2-review/bay-out.mp4).
- Helios clinic [entry](../verification/milestone-13.11/13.11.2-review/clinic-in.mp4)
  and [exit](../verification/milestone-13.11/13.11.2-review/clinic-out.mp4).
