# Artificial lighting · Phase 13.10.3

The amber rings at Solara Orbital now light the edge of each pad and the underside of
the parked ship. At Port Helios, follow the warm strips along the gallery wall. The
floor and pilot pick up their colour. The cyan guide has its own supply.

| Assets Realm bookmark          | Before · dynamic shadows                                                               | After · artificial lighting                                                                    |
| ------------------------------ | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Solara Orbital · Pad 01        | ![Pad 01 before](../verification/milestone-13.10/solara-fixtures-before.png)           | ![Amber spill on the pads](../verification/milestone-13.10/solara-fixtures-after.png)          |
| Port Helios · Boarding gallery | ![Boarding gallery before](../verification/milestone-13.10/helios-fixtures-before.png) | ![Warm rails and cool floor guides](../verification/milestone-13.10/helios-fixtures-after.png) |

These are separate launches of Assets → Architecture at Night, High, 1280 × 720,
DPR 1, inspector hidden. The saved source tree includes the preceding uncommitted
illumination and shadow phases on `3eb2275`. The updated build replaces the old Solara
point light. Sky, traffic, streamed detail and idle poses can differ between launches.
Night is an authored inspection condition. The sky can still be bright.

## Costs and limits

The [selector](../../src/engine/rendering/fixtureLighting.ts) uses the nearest point
on a strip or ring, output, range, circuit power, a 20% retention bonus and stable IDs.
The old source fades out over 0.2 s. Its replacement fades in over the next 0.2 s. A supply cut drops the affected
sources immediately. Low through Ultra allow 2, 4, 6 and 8 sources respectively.
Each flight canvas reuses eight matrix and vector records. The shader receives
358 floats plus the active count and shared-frame flag, with no new geometry, textures, light passes or draws.
The planetary budget tracks GPU resources, excluding JavaScript and driver overhead.
The original city point batch stays capped at 4,096. Street sources share the emitter
positions and districts. Distant windows stay emissive.

Solara reuses pad markings, taxi strips, vault, arcade and gallery lamps. Helios and
Haven share the boarding gallery and service room sources. Helios also uses truss,
control tower and yard fixtures. No new asset instances were needed. The service
rooms use segment tests against the entry and the live clinic shutter. Other fixtures
can use enclosure bounds. This is approximate occlusion, with no per-prop shadow rays.
The separate unshadowed landing spotlight and terrain cone can still cross walls.
Existing painted bounce remains visible in Local even with fixture spill disabled.

## Test Realm checks

The [browser replay](../../scripts/playArtificialLighting.mjs) locks exposure at 1×.
It compares the same patch with spill off and on in one launch. Each value is the
median linear luminance decoded from a PNG. See the [raw checks](lighting-13.10.3.json).

| Surface        | Spill off | Spill on |
| -------------- | --------: | -------: |
| Pad 01 deck    |    0.0066 |   0.0434 |
| Ship hull      |    0.0180 |   0.0466 |
| Gallery floor  |    0.1607 |   0.2686 |
| Gallery pilot  |    0.0894 |   0.1559 |
| Cyan guide     |    0.8348 |   0.8348 |
| Arrivals floor |    0.0942 |   0.1538 |
| Arrivals pilot |    0.0981 |   0.1491 |

Under Emergency power the gallery rail dropped from 0.5899 to 0.0000.
The floor fell to 0.0630. The cyan guide held at 0.8348.
At Arrivals the pilot walked 26.3 m back along the warmed route.
The renderer switched lights four times across 465 frames and held at 56 shader programs.
The largest single-frame change in summed source output was 0.169
against 2.05 for a single full ceiling group. This measures selection stability.
It does not prove every possible camera path is free of visible transitions.
An earlier cold walk grew from 57 to 58 programs. The replay warms the outward
route first to separate first-use compilation from subsequent light selection.

The WebGL probe exercises the same logarithmic-depth material on a controlled floor.
The far-side red channel was 0/255 with the light off, shutter closed, shutter raised
one metre or the receiver behind a side wall. It reached 141/255 through the open
door. The near side read 255, then 0 on power loss and 255 on recovery, using one program.

In the Capital & Weather Laboratory the skyline display reading went from 85.4 to
67.8 at partial power, 36.9 at blackout and 90.6 after recovery. The **lighting**
replay passed 32 checks. **dynamic-shadows** passed 14. In the Helios emergency
**wings** route, only two safety sources were selected before the switch.
Six normal sources returned after power restoration and on the clinic revisit.
These are scenario-assisted visits, separate from a continuous flight from orbit.

| East utilities · reserve                                                | Same console after restoring power                                              |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ![Reserve guidance](../verification/milestone-13.10/helios-reserve.jpg) | ![Powered floor and pilot](../verification/milestone-13.10/helios-restored.jpg) |

## Repeat the checks

Use the default Vite server and the [browser setup](../playtesting/README.md).

```bash
url=http://127.0.0.1:43170
out=test-results/lighting-13.10.3
npm run test -- tests/fixtureLighting.test.ts tests/nightLighting.test.ts
for suite in artificial-lighting lighting dynamic-shadows; do
  npm run verify:realms -- "$url" "$suite" "$out/$suite" || exit 1
done
EXCURSION=helios-emergency npm run verify:realms -- "$url" wings "$out/wings"
```

## Timing

One matched Assets Realm pass per build at Port Helios → Arrivals, Night,
High, default Vite, 1920 × 1080 CSS, 2784 × 1620 canvas, DPR 1.5, Apple M2 Pro,
macOS 26.6.2, Chrome 159, ANGLE Metal. After the city blocks appeared, hide
the inspector, allow nine seconds for warm-up, hold for 60 s and walk forward
with Shift+W for 18 s. Frame intervals come from animation callbacks. The other
columns use peaks sampled every 15 frames. Screenshots were outside the timed runs.

| Arrivals       | Frames | Median / p95 / p99, ms | Over 33.4 ms | Draws / triangles |   MiB | Missing tiles |
| -------------- | -----: | ---------------------: | -----------: | ----------------: | ----: | ------------: |
| Before · held  |   2523 |  23.70 / 26.80 / 62.60 |           30 |     133 / 523,698 | 25.02 |             0 |
| Initial · held |   1840 |  32.60 / 37.10 / 73.50 |          585 |     133 / 523,602 | 25.02 |             0 |
| Final · held   |   2326 |  25.70 / 29.60 / 64.70 |           30 |     133 / 523,674 | 25.02 |             0 |
| Before · walk  |    754 |  23.90 / 26.50 / 54.70 |            9 |     133 / 523,698 | 25.43 |             0 |
| Initial · walk |    541 |  33.00 / 38.40 / 72.10 |          223 |     133 / 523,602 | 25.43 |             1 |
| Final · walk   |    693 |  26.00 / 29.30 / 62.80 |            9 |     133 / 523,674 | 25.43 |             2 |

The first implementation evaluated every active light for distant surfaces behind the hall. The final shader
rejects receivers outside the selected lights’ combined bounds when they share a
frame and checks each source’s bounds before computing its response. Six sources
were active at peak. The eclipse suppressed star shadow draws. The existing map
reserved 3 MiB. No worker errors were recorded. This heavy walking view already
exceeded the 350,000 triangle reference and the 16.7 ms frame target.

At the held view, the final median was 2.0 ms above baseline. The p95 and p99
increases were 2.8 and 2.1 ms. During the walk those increases were 2.8 and 8.1 ms.
These exceed the proposed +1 ms and +2 ms tolerances on this sample. The final
peak draw count was unchanged and the peak triangle count fell by 24.

The final walk sampled two missing scenery tiles at peak. Repeating the 18 s
walk with the scenery counter read every frame showed zero misses across 746
baseline frames and 690 updated frames. The original observation remains
unexplained. The counter tracks requested scenery without a visible tile and
does not measure holes in the underlying terrain.

**Performance remains open.** This is a studio comparison with one short walking
segment. The [milestone gate](../milestones/milestone-13.10.md#measurement-and-release-decision)
requires three paired runs for each reference route. The measurements do not
establish release performance, GPU time or a galaxy-wide upper bound.
