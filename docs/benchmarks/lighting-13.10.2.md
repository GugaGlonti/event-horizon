# Dynamic shadows · Phase 13.10.2

At Solara Orbital, look below the two lift platforms. The supports and wall fall into
shadow, while the strips on the wall stay amber. At Port Helios, follow the trees across
the pavement and look under the elevated walkway to the right of the tower.

| Assets Realm bookmark            | Before · unified illumination                                                                | After · dynamic shadows                                                              |
| -------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Solara Orbital · Elevator arcade | ![Wall under the platforms before](../verification/milestone-13.10/solara-shadow-before.png) | ![Shadow across the arcade](../verification/milestone-13.10/solara-shadow-after.png) |
| Port Helios · Control tower      | ![Apron before](../verification/milestone-13.10/helios-shadow-before.png)                    | ![Tree and walkway shadows](../verification/milestone-13.10/helios-shadow-after.png) |

These are game screenshots at the same Day bookmarks in Assets → Architecture, High,
1280 × 720, DPR 1, inspector hidden. The original working tree included the uncommitted
[unified illumination changes](lighting-13.10.1.md) and station edits. The comparison
uses a saved copy of that source and the updated tree on `3eb2275`. The two launches
use daytime exposure at 1×. Traffic, the sky and streamed detail can differ.

## What changed

One orthographic camera looks down the stellar ray over a 480 m square and a depth of
1,440 m. It snaps in logical space before conversion to the current render origin.
The [renderer](../../src/engine/rendering/starShadow.ts) checks blockers against the
light volume even when they are behind the viewer. Geometry, instance, transform,
projection and system changes refresh the map. A separate depth scene keeps the flight
camera's logarithmic depth out of shadow comparisons. Full cover in the tunnel and a
total eclipse bypass this pass. Only the direct stellar response receives the shadow.

The Solara hull, deck and lifts have simplified opaque proxies. The lift leaves use
the same moving instances as their visible geometry. Terminals, city blocks, street
structures, rocks and player hull batches share the pass. The pilot receives light
through the same material hook. Transparent windows, decals, effects and NPC ships
do not need a depth draw. Geometric detail smaller than a texel can disappear.
The pass leaves atmosphere, cloud, relief, eclipse, collision and power rules in place.
It fades out between 76% and 98.5% of the lateral half-width. Distant city footprints
and the approximate ship shadow return across that band.

Medium allows eight caster batches at 512². High allows twelve at 1024² and Ultra
allows sixteen at 1024² with extra filtering. The shader combines four depth
comparisons with bilinear weights. If the rest of the scene exceeds 160 draws, the renderer keeps
the six highest-priority batches until the workload returns to 148 draws or fewer.
A 16-bit depth texture and an R8 colour attachment cost 0.75 or 3 MiB. The map can shrink or release its reservation when
terrain needs coverage. Low keeps contact shade and coarse enclosure volumes where
authored. The simple boxes cannot resolve small openings or moving doors.

## Pass cost in the Assets Realm

| Day view        | Effective map | Depth draws | Depth triangles | Total draws | Total triangles | Tracked MiB |
| --------------- | ------------: | ----------: | --------------: | ----------: | --------------: | ----------: |
| Elevator arcade |         1024² |          12 |          35,956 |         154 |         831,048 |      28.942 |
| Control tower   |          512² |           8 |          39,622 |         105 |         506,424 |      31.981 |

These are single Final view samples. Both views exceeded 350,000 triangles even with
local shadows disabled. The control tower used the smaller map to leave room for
terrain within the 32 MiB tracked allocation ceiling. The full terminal flight below
has different terrain coverage and room for the larger map.

## Repeatable checks

Use [browser setup](../playtesting/README.md#run-browser-playtests) and default Vite.
The [replay](../../scripts/playDynamicShadows.mjs) toggles local shadows within one
launch per site and locks exposure at 1×. The table gives median linear luminance
decoded from displayed RGB. Each patch samples one shaded surface.

| Patch                                | Final off → on    | Direct off → on | Nearby lamp emission off → on |
| ------------------------------------ | ----------------- | --------------- | ----------------------------- |
| Solara wall, 24 × 28 at (1150, 265)  | 0.13752 → 0.01128 | 0.09789 → 0     | 0.80316 → 0.80316             |
| Helios paving, 40 × 11 at (994, 509) | 0.02161 → 0.00179 | 0.01550 → 0     | 0.57222 → 0.57222             |

The [isolated WebGL check](../../scripts/starShadowFixture.mjs) uses a real logarithmic
camera and reads the centre pixel. The red channel was 0 under an off-camera blocker,
0 after turning 90°, 251 after sliding the door open and 0 after closing and rebasing.
At 175, 190, 202, 214, 228 and 240 m it rose through 0, 64, 147, 206, 245 and 252.
The tunnel bypass and return gave 251 and 0. Low gave 79 inside and 251 outside.
The production terrain fragment shader on a sloped rock patch returned 24 under
the blocker and 146 after it moved. The Silver Run start loaded 135 terrain patches
and rendered 12 depth batches with no worker failures. The replay confirmed that
Main storage stayed unchanged. See the [raw checks](lighting-13.10.2.json).

The camera crossed a 1,024 m grid boundary in the blend band at simulated steps of
2 m/s and 100,000 m/s at 60 Hz. At walking speed all three samples were 196.
At boost the map crossed the receiver in one frame, giving 252, 196, 252.
These are controlled camera steps. Continuous manual piloting and a full walk
through the operational lift still need visual review.

```bash
url=http://127.0.0.1:43170
out=test-results/shadow-13.10
npm run test -- tests/starShadow.test.ts tests/surfaceLighting.test.ts
for suite in dynamic-shadows galaxy-lighting lighting travel hangar context-loss; do
  npm run verify:realms -- "$url" "$suite" "$out/$suite" || exit 1
done
node scripts/playtestAerial.mjs "$url" "$out/timing" 60 capital-terminal
```

## Other Test Realm checks

- The final galaxy lighting replay passed 43 checks with zero browser warnings.
  It crossed the shadow of Pelagos with stellar visibility 0.972 → 0 → 0.972 and
  zero shadow draws during totality. Both buildings passed day and night channel
  checks and the camera crossed detail transitions in both directions.
- The hangar replay passed four checks. It completed the continuous Solara approach,
  the walk under the wing and reboarding, plus the separate Gate 01 Lounge start.
- Induced context loss returned to the launcher with zero remaining workers and
  the next flight started at rest. Three logged a warning about the loss extension
  during teardown. No page errors were recorded.
- The night flight and travel replays passed 32 and six checks respectively during
  development, before the final busy-scene cap and terminal screen change.
- The roadmap opened with two of five lighting phases verified at 1366 and 1024 px.
  All 19 milestone references resolved, with 54 of 80 total phases checked by default.

## Flight timing

One 60-second run per build in Capital & Weather Laboratory at `capital-terminal`.
This daylight approach start holds the controls neutral. Default Vite, High,
1920 × 1080 CSS, 2880 × 1620 buffer, DPR 1.5, Apple M2 Pro, macOS 26.6.2,
Chrome 159, ANGLE Metal. The harness waited 6.5 seconds after scenario readiness
and kept screenshots outside the timed interval. Frame intervals come from browser
animation callbacks. Draw, triangle and allocation counters are sampled peaks.

The initial pass reached 186 draws. The final pass limits smaller blockers when
the other draws approach the frame budget. An experimental hardware depth comparison
produced WebGL sampler errors in distance and walking replays. The implementation uses
explicit depth comparisons and the replays now reject invalid WebGL operations.

| Metric                          |             Before |            Initial |              Final |
| ------------------------------- | -----------------: | -----------------: | -----------------: |
| Frames / mean FPS               |       3377 / 56.28 |       3192 / 53.19 |       3177 / 52.94 |
| Median / p95 / p99, ms          | 17.5 / 29.7 / 33.8 | 18.3 / 31.5 / 41.1 | 18.5 / 30.4 / 34.5 |
| Frames over 33.4 ms             |                 40 |                 75 |                 45 |
| Draws / triangles               |      174 / 631,678 |      186 / 675,592 |      181 / 672,522 |
| Tracked MiB                     |             23.341 |             26.378 |             26.378 |
| Missing tiles / worker failures |              2 / 0 |              2 / 0 |              2 / 0 |
| Terrain patches at end          |                135 |                135 |                135 |

**Performance remains open.** Both p95 and p99 rose by 0.7 ms from the baseline.
The final sample averaged 52.94 FPS and peaked one draw above 180. The scene
already exceeded 350,000 triangles and added 40,844 at peak. The 1024² map
updated 3,192 times between start and end telemetry, including capture overhead.
At the first sample the shadow pass drew six batches and 39,450 triangles. At
the last it drew twelve and 43,914 after the scene demand eased. The last total
was 165 draws and 544,840 triangles, including the cloud composite.

The runs stayed below 32 MiB tracked memory and finished with the same number
of terrain patches. The sampled missing scenery count reached two on all runs.
These estimates exclude driver overhead. The single comparison does not establish
the [milestone performance gate](../milestones/milestone-13.10.md#measurement-and-release-decision).
That requires three paired runs on held and moving routes, additional station timing
and a reduction in peak triangle work. Continuous manual flight through the shadow
boundary and multiplayer parity remain unverified.
