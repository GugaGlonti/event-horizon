# Frame times at Solara Orbital and Port Helios

The optimized renderer averages 60 FPS on approach and in both Port Helios
tests. The complete Solara visit still dips during docking. **None of the four
routes holds 16.7 ms at p95**. The largest improvement on Solara is at the
slow end of the distribution.

## High graphics · before → after

| Route           |    Mean FPS |   Median ms |      p95 ms |      p99 ms | Intervals over 33.4 ms |
| --------------- | ----------: | ----------: | ----------: | ----------: | ---------------------: |
| Solara approach | 54.8 → 60.0 | 17.8 → 16.7 | 30.0 → 22.5 | 44.0 → 25.1 |                120 → 0 |
| Solara visit    | 54.6 → 58.6 | 16.8 → 16.7 | 32.0 → 23.7 | 54.0 → 27.6 |               114 → 26 |
| Helios hold     | 55.6 → 60.0 | 17.7 → 16.7 | 21.3 → 18.2 | 25.1 → 19.0 |                 30 → 0 |
| Helios walk     | 54.9 → 60.0 | 18.0 → 16.6 | 21.9 → 22.3 | 23.9 → 24.4 |                 30 → 0 |

Each cell compares medians across three one-minute runs. The 95th percentile
is the interval that 95% of animation callbacks met or beat. See the
[individual measurements](lighting-frame-times.json) for the complete counters.

| Route           |       FPS before |        FPS after | Over 33.4 ms before | Over 33.4 ms after |
| --------------- | ---------------: | ---------------: | ------------------: | -----------------: |
| Solara approach | 52.6, 54.8, 55.6 | 60.0, 60.0, 60.0 |       132, 106, 120 |            0, 0, 0 |
| Solara visit    | 52.9, 54.6, 54.7 | 58.5, 58.6, 58.6 |        166, 114, 92 |         26, 22, 26 |
| Helios hold     | 45.0, 55.6, 57.8 | 60.0, 60.0, 60.0 |         178, 30, 30 |            0, 0, 0 |
| Helios walk     | 37.1, 54.9, 57.5 | 60.0, 60.0, 60.0 |         347, 29, 30 |            0, 0, 0 |

The Helios walk eliminated the long stalls but p95 rose 0.4 ms and p99 rose
0.5 ms. Both changes are inside the milestone's regression tolerances. The
first Helios baseline was unusually slow. The table keeps it and shows why
the median matters. The second Solara baseline coincided with local TypeScript
and unit checks. No captures or other game replays ran during timed windows.
The first optimized Solara trial preceded the change to subscribe directly to offline
pilot appearance. These routes keep the same outfit throughout.

In a separate profiled Solara visit, 16 intervals over 33.4 ms clustered in
seconds 2–4 during alignment. The next 2 seconds had three. During the exit
animation, seconds 16–18 went from 36 such intervals in an intermediate build
to zero with the platform and subscription changes. These short samples help
locate the problem. They are excluded from the tables.

## Peak resources

| Route           | Total draws |         Triangles |   Tracked MiB | Missing tiles | Lamps after | Shadow updates per minute after |
| --------------- | ----------: | ----------------: | ------------: | ------------: | ----------: | ------------------------------: |
| Solara approach |   192 → 184 | 880,954 → 875,834 | 29.59 → 29.59 |         0 → 0 |           2 |                3600, 3600, 3600 |
| Solara visit    |   193 → 186 | 880,338 → 875,234 | 31.59 → 31.59 |         0 → 0 |           6 |                3511, 3516, 3515 |
| Helios hold     |   128 → 128 | 520,474 → 520,482 |  32.0 → 25.02 |         0 → 0 |           6 |                         0, 0, 0 |
| Helios walk     |   128 → 128 | 520,474 → 520,486 |   32.0 → 25.3 |         0 → 0 |           6 |                         0, 0, 0 |

The extra visual allocation stayed within 32 MiB. This estimate excludes driver
overhead. Each site retained a single 1024 × 1024 shadow map (3 MiB). Night at
Helios suppressed star shadow updates. There were no browser warnings or errors
in these benchmark windows and no worker failures. Solara still exceeds the
180-draw reference. Both sites exceed the 350,000-triangle reference.
The Helios triangle peaks increased by eight and twelve. This exceeds the
strict no-increase criterion even though the draw count stayed flat. No
geometry was added. The capture counters include streaming and animation.
See the [milestone criteria](../milestones/milestone-13.10.md#measurement-and-release-decision).

## How to reproduce

- The baseline was the working tree at the start of this follow-up, including
  the [13.10 release](lighting-13.10-release.md) changes on top of `26b4a58`.
  Both snapshots used the same local game data and flight code apart from these
  rendering and HUD changes. Later mission edits were excluded from the comparison.
- Tests ran locally on an Apple M2 Pro, macOS 26.6.2, Chrome 159 headless with
  ANGLE Metal and WebGL 2, using default development Vite. These numbers include
  framework and browser work. The replay measures animation callbacks. It cannot
  measure GPU time or physical display presentation. Other applications remained
  on the machine.
- Use the [exposure benchmark](../playtesting/README.md) with
  [the existing replay](../../scripts/measureExposure.mjs). Both builds use fixed
  High at 1920 × 1080 CSS, DPR 1.5, the same antialiasing and the same lighting
  and terrain settings. Each site opens in a new browser and warms for nine seconds.
  Record two 60-second foreground windows. Keep screenshots, developer profiling
  and other browser replays outside the measured windows.
- **Solara Orbital** uses Characters & Interiors → Hangar approach at 2880 × 1620. Hold,
  then select the station, engage automatic docking, leave the seat, stand on the
  pad for 1.5 seconds, reboard, take off and continue sampling through departure.
- **Port Helios** uses Asset Library → Architecture → Cities → Port Helios → Arrivals
  at Night with the inspector hidden. The sidebar leaves a 2784 × 1620 buffer.
  Hold, then walk with W for the second minute. Each site compares the same
  workload with itself. These scenarios use assisted starts and normal inputs.
- Each reported statistic is the median of three runs. FPS is the animation
  interval count divided by 60, rounded to one decimal. The interval percentiles
  use callback wall time. A 60 FPS average can include slow frames followed by
  shorter intervals. The slow count is the number of intervals above 33.4 ms per
  minute. Resource maxima are the highest per-frame counters across all runs.

## What changed

- Fleet checkpoints still save every two seconds. Only a change to the preview
  model now refreshes that subscription in FlightWorld. Fit and boarding changes
  follow their existing paths. The HUD still samples at 10 Hz, reusing instrument
  panels while their displayed inputs are unchanged. Pilot appearance has its
  own subscription during boarding. Only the open diagnostic
  panel subscribes to the full renderer statistics.
- The renderer rejects fragments behind a registered opaque floor, ceiling or
  raised platform before evaluating expensive lighting. On Solara the top of
  the landing platform hides several lower drum caps during boarding. At Helios
  the continuous hall slabs cover much of the sky and terrain. Partial, hidden
  and fading meshes do not act as occluders. Light power is independent.
- Standard materials skip star shadow samples when the mapped normal faces away
  from the star, except for the visibility inspector. The sky skips zero-length
  integration steps and the part of its far shell behind an opaque ocean.
  The original sample pattern, depth convention and limb shading remain intact.
- Terrain culling checks both mesh endpoints before skipping fully submerged
  patches. Mixed patches test the rendered position against the sea with a
  two-metre margin. Consecutive patches reuse unchanged uniform bindings and
  the worker queue keeps its original priority without sorting on idle frames.

## Helios scenery handoff

The initial optimized walk averaged 60 FPS in all three trials. One trial
reported one requested tile waiting for data at the per-frame peak. The slower
HUD sampler missed it. The [JSON](lighting-frame-times.json) retains these
intermediate samples under `heliosBeforeRetention`.

A separate walking trace showed cells leaving the candidate list and returning
1.9 to 5.8 seconds later. The stream now keeps completed, invisible data for up
to eight seconds from last use or nomination while walking. It still permits
immediate eviction, caps the cache at 32 entries per tier and uses the same
visible hold, fade and publication limits. No extra tiles enter the draw list.

Replaying the same recorded selections with a worker completing requests on
the next tick reduced requests from 55 to 41 and missed tile samples after
warm-up from eight to zero. Peak combined occupancy went from 39 to 40 entries.
This isolates the scheduling change. The tables above use fresh browser runs
for Helios after this fix. The orbital route does not use planetary walking tiles.

## Matched views

The Asset Library uses the same fixed cameras, presets, viewport and DPR for each
pair. The walking view uses the Landed P-8 start after exiting the ship. All are
lossless browser captures. Moving pilots, lifts, clouds and traffic can differ
between launches. These views check visual continuity, independently of timing.

| Camera                                   | Before                                                                                                      | After                                                                                                     |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Solara Orbital · Three-quarter · Day     | ![Solara Orbital · Three-quarter · Day before](../verification/milestone-13.10/solara-perf-before.png)      | ![Solara Orbital · Three-quarter · Day after](../verification/milestone-13.10/solara-perf-after.png)      |
| Port Helios · Grand Capital · Day        | ![Port Helios · Grand Capital · Day before](../verification/milestone-13.10/helios-perf-before.png)         | ![Port Helios · Grand Capital · Day after](../verification/milestone-13.10/helios-perf-after.png)         |
| Solara Orbital · Elevator arcade · Night | ![Solara Orbital · Elevator arcade · Night before](../verification/milestone-13.10/gallery-perf-before.png) | ![Solara Orbital · Elevator arcade · Night after](../verification/milestone-13.10/gallery-perf-after.png) |
| Port Helios · Arrivals · Night           | ![Port Helios · Arrivals · Night before](../verification/milestone-13.10/arrivals-perf-before.png)          | ![Port Helios · Arrivals · Night after](../verification/milestone-13.10/arrivals-perf-after.png)          |
| Solara Orbital · P-8 on foot             | ![Solara Orbital · P-8 on foot before](../verification/milestone-13.10/pad-perf-before.png)                 | ![Solara Orbital · P-8 on foot after](../verification/milestone-13.10/pad-perf-after.png)                 |

The mean absolute RGB differences on a 0–255 scale were 0.404 for Solara
by day, 0.437 for Helios by day, 0.076 in the arcade, 0.047 in Arrivals and
0.036 on P-8. At most 0.24% of channel values in any pair changed by more
than eight levels. Both Helios views showed all 16 detailed blocks. Both
night interiors used six fixtures. I checked the pad rim and hull, window
views, signs, floor lighting, skyline and cloud edges. I saw no loss of detail
in those views. Whole-frame statistics can miss small local defects.

## Regression checks

The pinned production build and 2,991 tests in 189 files passed. The five
Test Realm suites passed 99 checks across unified lighting (43), dynamic
shadows (14), artificial lights (9), indirect light (13) and atmosphere and
exposure (20). These used 1280 × 720 or 1366 × 768. Separate replays covered
controls, hangar boarding and local fleet changes. The full lighting runs
included the renderer changes. The scenery cache adjustment came during
the browser sweep, before the final Helios screenshots and timings.

The excursions replay passed all six checks, including saving and reloading
a pilot fitting, returning from the lounge and visiting Helios by day and
night. The live workspace with concurrent mission changes passed typechecking,
129 focused tests and the controls replay. Repository-wide lint reported
19 existing issues outside the files changed here. The focused check passed.
