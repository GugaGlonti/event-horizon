# Galaxy-wide lighting · Release verification

The two Test Realms use the same illumination, artificial light, sky fill and exposure paths.
On the Helios walk the slowest frames improved most. The Solara visit still has spikes
during docking, boarding and launch. See [measurements and individual runs](lighting-13.10-release.json)
and the [acceptance criteria](../milestones/milestone-13.10.md#measurement-and-release-decision).

## Before and after the milestone

The first pair of views starts with the [pre-13.10.1 working tree](lighting-13.10.1.md).
The final images use the release renderer. These views include the station artwork
and signage changes made during the milestone. They show the combined result.

| Day · Assets Realm             | Before 13.10                                                           | Release                                                                                 |
| ------------------------------ | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Solara Orbital · Three-quarter | ![Original station](../verification/milestone-13.10/solara-before.png) | ![Solara in directional light](../verification/milestone-13.10/solara-release.png)      |
| Port Helios · Grand Capital    | ![Original port](../verification/milestone-13.10/helios-before.png)    | ![Port and city under the same sky](../verification/milestone-13.10/helios-release.png) |

## Before and after the performance changes

Here the station geometry and lighting presets match. These views should retain the
same visible lighting across the optimization. Inspect the edges of the deck, the
interior signs and the horizon through the windows. The Assets Realm uses High,
1280 × 720, DPR 1 and a hidden inspector. Cloud drift, moving lifts, traffic and
the timing of streamed detail can differ between launches.

| Night · Assets Realm             | Phase 13.10.5                                                                              | Release                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Solara Orbital · Elevator arcade | ![Arcade before optimization](../verification/milestone-13.10/solara-release-before.png)   | ![Arcade after optimization](../verification/milestone-13.10/solara-release-after.png)   |
| Port Helios · Arrivals           | ![Arrivals before optimization](../verification/milestone-13.10/helios-release-before.png) | ![Arrivals after optimization](../verification/milestone-13.10/helios-release-after.png) |

## Rendering changes

- At zero stellar intensity the surface shader skips the directional BRDF and local
  star map lookup. The visibility inspector can still sample occlusion. Opaque
  surfaces bypass the alpha hash when the fade has completed and the material
  has no other alpha inputs.
- The active enclosure can supply an inset rectangle inside a solid deck.
  Terrain and ocean fragments behind it skip their expensive material evaluation.
  The segment test leaves views past the slab intact. It disables itself for
  missing, partially drawn, hidden and fading decks.
- Ocean worlds use the height of the actual terrain vertices to calculate how
  far a patch can be seen over the sea. Use both morph endpoints and update
  the bound after stitching. The earlier estimate treated the entire patch
  width as extra elevation and submitted terrain hidden by the planet.
- At walking speed the scenery stream can warm the next two candidates per tier
  with spare capacity. It starts at most one speculative job per update. It
  retains the same queue limit, cache bounds and visible selection.
- These changes add no passes, light sources, maps or render targets. They do
  not change authority, protocol 34, simulation time or the graphics preset.

## Timing method

The starting point was the local phase 13.10.5 tree on `3eb2275`, including
uncommitted lighting, architecture and Test Realm work. The release tree includes
that work through `26b4a58` plus the terrain horizon change. Both ran in default
development Vite on the same Apple M2 Pro, macOS 26.6.2 and headless Chrome 159
using WebGL 2 with ANGLE Metal. Timing uses foreground animation callbacks,
with no screenshots, GPU queries or other browser replays during collection.

The [timing replay](../../scripts/measureExposure.mjs) opens a fresh browser for each
pair, warms for nine seconds after readiness, then records two 60-second windows
at fixed High, 1920 × 1080 CSS and DPR 1.5. All rows use three runs. Solara uses
the Characters laboratory P-8 Hangar approach at time 30 s, then docks, walks,
boards and takes off using normal inputs. The buffer was 2880 × 1620. Helios uses
Assets → Architecture → Cities → Port Helios → Arrivals at Night with the inspector
hidden. Hold, then walk with W from x = 19.8 m to about 77.5 m. The studio sidebar
leaves a 2784 × 1620 buffer. The site timings describe distinct workloads.

For Helios the baseline combines a fresh replay with the two matching final
[13.10.5 runs](lighting-13.10.5.json) numbered 2 and 3. All Solara baselines
were freshly recorded. The regression comparison is against the build immediately
before this optimization. The earlier 18-second sprint in [13.10.3](lighting-13.10.3.md)
and [13.10.4](lighting-13.10.4.md) used different inputs and remains separate.

## Frame intervals

Each timing is the median of the three run percentiles in milliseconds. The last column
gives the individual counts of intervals over 33.4 ms.

| Site and route  | Build  | Median |  p95 |  p99 |  Slow intervals |
| --------------- | ------ | -----: | ---: | ---: | --------------: |
| Solara approach | before |   18.2 | 31.2 | 47.8 | 117 / 124 / 144 |
| Solara approach | after  |   17.8 | 30.0 | 46.4 | 113 / 122 / 153 |
| Solara visit    | before |   16.8 | 35.1 | 58.2 | 203 / 218 / 199 |
| Solara visit    | after  |   16.8 | 31.7 | 54.3 |  132 / 86 / 120 |
| Helios hold     | before |   28.2 | 32.4 | 64.2 |    64 / 82 / 58 |
| Helios hold     | after  |   18.0 | 20.7 | 24.2 |    30 / 30 / 36 |
| Helios walk     | before |   28.7 | 33.7 | 65.7 |  81 / 140 / 134 |
| Helios walk     | after  |   18.2 | 21.0 | 24.7 |    30 / 30 / 30 |

All four routes pass the +1 ms p95 and +2 ms p99 limits. The Solara visit had a
similar median but fewer long frames. Approach spikes still varied from run to run.
These frame intervals include browser scheduling and CPU work. They cannot isolate
GPU time. Loading and screenshot capture were outside the timed windows.

## Rendering budgets

The release table uses the per-frame counters from the development renderer.
The individual pass maxima can occur at different times. Total draws include
cloud and shadow work. The previous HUD counts are also in the raw record.
One baseline run at each site included the new peak counters. For the other
baseline runs some counters were sampled at HUD cadence.

| Route           | Draws before → after | Main / shadow / other after | Triangles before → after | Peak MiB | Slots | Missing before → after |
| --------------- | -------------------: | --------------------------: | -----------------------: | -------: | ----: | ---------------------: |
| Solara approach |            197 → 192 |                 185 / 6 / 1 |        884,154 → 880,954 |    29.59 |     2 |                  0 → 0 |
| Solara visit    |            198 → 193 |                186 / 12 / 1 |        883,554 → 880,354 |    31.59 |     6 |                  0 → 0 |
| Helios hold     |            133 → 128 |                 127 / 0 / 1 |        523,650 → 520,462 |    25.02 |     6 |                  0 → 0 |
| Helios walk     |            133 → 128 |                 127 / 0 / 1 |        523,650 → 520,474 |    25.30 |     6 |                  3 → 0 |

All four workloads remain above the 350,000 triangle reference and the 16.7 ms
frame target. Solara also remains above 180 draws. The peak draw and triangle
counts fell at both sites. The estimated incremental allocation stayed below
32 MiB. This estimate excludes driver overhead. The single 1024² map reserved
3 MiB and drew up to 12 batches on the visit. Totality at Helios suppressed all
map updates. No worker failures occurred.

An intermediate run before horizon culling reached 199 draws during the Solara
visit and 523,662 triangles on the Helios walk. Those small overruns triggered
the horizon change and a fresh three-run series. The earlier, occasional
scenery misses reproduced in the baseline walk. A missing tile counter indicates
an unready request and does not by itself establish a visible hole.

## Visual and lifecycle checks

The matched Night views changed by a mean absolute 0.030 per RGB channel at
Solara and 0.308 at Helios on an 8-bit scale. These whole-frame comparisons
supplement the phase-specific checks. They would miss a defect covering only
a few pixels. The five browser suites recorded 43 unified illumination, 14
dynamic shadow, 9 artificial light, 13 indirect light and 20 atmosphere and
exposure checks without browser errors or warnings.

The [lifecycle replay](../playtesting/README.md) cancelled a pending load and
exercised ten Lounge visits, resets, exits and Flight Range controls. Low,
Ultra, Custom, Adaptive and High selected 2, 8, 4, 6 and 6 fixture slots in
this run. Low and Custom disabled the star map. The window changed from
1366 × 768 to 1024 × 640 and back.

- All 42 observed WebGL contexts reported loss by the tenth teardown. There
  were zero canvases, workers or active lab handles after each cycle.
- After collection, cycles 1 and 10 matched an unloaded Flight Range. One
  renderer, one fixture field, one shadow pass, one local atmosphere and four
  render target wrappers remained reachable in JavaScript. No fixture banks,
  skinned meshes, skeletons or animation mixers remained. Fiber retains its
  last frame subscriber list even after WebGL teardown.
- Collected JS heap went from 37.68 to 41.77 MiB. Backing storage increased
  by 1,547 bytes. These measurements do not measure driver memory.
- The pilot resumed the parked visit after forced context loss. The separate
  context-loss replay also passed. Each replay logged one Three.js warning
  about the unavailable `WEBGL_lose_context` extension during teardown of an
  already lost context. Neither reported a WebGL error.

A second run changed only the cycle count from 10 to 30. All 122 observed
contexts reported loss, with zero workers and canvases at exit. Retained
object counts matched the control again. Collected heap rose from 37.57 MiB
to 41.40 at cycle 10 and 42.54 at cycle 30. The final six samples ranged
from 42.52 to 42.81 MiB. Backing storage finished 515 bytes above the first
cycle. The measurements show early growth and a narrow final range. A longer
run could still reveal slower growth.

## Multiplayer

The [loopback replay](../playtesting/README.md#multiplayer-isolation) used a
disposable fleet database and three Hyperspace & Multiplayer Range clients.
Two joined the verification pool, one joined the control pool and none joined
Main. The pilots looked toward one another from consecutive arrival positions
90 m apart. The [comparison](../../scripts/compareNetworkLighting.mjs) associates
WebGL submissions with each ship’s logical position using the render origin.
Reading only the last values of a shared program could hide a mismatched hull.

That check caught an unfitted guest using a legacy hull on the other client.
Both views now resolve the production starter asset. The lab also used a stale
Kestrel label for these pilots. It now reports the actual starter, Peregrine.

At 7.6 s on both clients the corresponding hull draws agreed on paint,
emissive input, engine mount, sky fill and stellar intensity (2.982).
Both cameras had exposure 1. This was an open-space comparison with no local
fixture lights. It does not test different fittings or a shared powered room.
The wing pilot left, the remaining pilot transferred to Vesper and landed at
Rime Survey with 100% hull. The control client stayed alone. Two earlier
attempts timed out in the map UI before departure. The complete rerun passed
with the same assertions. All 18 real-socket integration tests passed.

## Scope

The production build and all 2,971 tests passed on the isolated lighting tree,
including the multiplayer fix. Concurrent Mission 14 work was excluded from
that snapshot. The route and lifecycle checks use development starts, regular
controls and the local loopback server. They do not measure internet latency,
server capacity, long-session stability or performance on other GPUs.
