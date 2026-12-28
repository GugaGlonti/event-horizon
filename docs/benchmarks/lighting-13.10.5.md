# Atmosphere and exposure · Phase 13.10.5

The pilot’s eyes adjust as the hangar roof blocks the sky. A powered strip nearby
limits the gain, so the darker recesses stay distinct. On Pelagos a passing cloud
softens direct light on the buildings, the ship and the pilot. The HUD stays legible.

| Test Realm view                          | Before · indirect lighting                                                       | After · atmosphere and exposure                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Solara Orbital · Elevator arcade · Night | ![Arcade before](../verification/milestone-13.10/solara-exposure-before.png)     | ![Adapted view from the arcade](../verification/milestone-13.10/solara-exposure-after.png) |
| Port Helios · active weather             | ![Capital before](../verification/milestone-13.10/helios-exposure-before.png)    | ![Cloud shade on the capital](../verification/milestone-13.10/helios-exposure-after.png)   |
| Port Helios · Arrivals · Day             | ![Arrivals before](../verification/milestone-13.10/arrivals-exposure-before.png) | ![Sheltered concourse](../verification/milestone-13.10/arrivals-exposure-after.png)        |

The baseline is the local source tree at `3eb2275` with existing work through
13.10.4. The comparison uses the same working tree with 13.10.5 enabled. The
first and third rows use Assets → Architecture → Overview at 1280 × 720, DPR 1,
High, inspector hidden. The middle row uses the Capital & Weather Laboratory
`weather` start at 1366 × 768 with the flight HUD. Each pair uses the same camera
and start. Streaming, traffic, clouds and idle poses can differ between launches.
The PNGs are unedited browser captures.

A shaded support at the Solara arcade rose from 0.0154 to 0.0220 median linear
luminance at 1.27× exposure. Over Port Helios, the cloud sample removed 49% of
the direct light at the ship. A tower patch fell from 0.0640 to 0.0382 despite
the small exposure increase to 1.08×. Under the Arrivals roof a floor patch
rose from 0.0863 to 0.1078. Pixel rectangles are in the raw record. These
measurements use the final image and include tone mapping.

## What the camera measures

- The meter uses stellar intensity, sky fill, planetshine, district glow, the
  nearest roof and nearby powered sources. It samples before fixture selection,
  so changing the slot limit cannot change the measured illumination. No screen
  readback, histogram, shader variant, light or render target is added.
- Exposure stays between 1× and 1.32×. The time constants are about 1.18 s when
  entering darkness and 0.37 s on return to light. A frame advances adaptation
  by at most 100 ms. Pausing holds it. Changing seats preserves it. A new scene
  starts at 1× and full tunnel coverage returns the renderer to neutral. The
  separate crossing flash and tunnel pulse remain on the existing jump clock.
- The sky and ground use the same rotating weather cells and cloud lattice.
  Each active anchor samples one sunward column, so a large city can miss
  small cloud boundaries across individual roofs. Terrain retains its finer
  vertex samples. Cloud drift follows the existing rotation preference.
- Shelter is an estimate based on depth inside the nearest registered roof.
  At full shelter the nearby fog coefficient falls to 4% of its outdoor value.
  Airless bodies and vacuum clear fog immediately. The meter approximates nearby
  lamp strength from distance and supply. The per-surface shader still owns
  individual wall and door occlusion.

## Continuous visits

The [replay](../../scripts/playExposure.mjs) uses normal controls from the
Characters → Hangar approach start, then repeats with the cockpit camera and
reduced motion. It opens the map to select Solara, lands, disembarks, pauses on
foot, resumes, boards and takes off. The test samples rendered exposure on each
browser frame and checks Main storage before and after the disposable visits.

| Chase · landed                                                              | Pilot on deck                                                       | Cockpit · leaving                                                                       |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| ![Landed at Solara](../verification/milestone-13.10/exposure-chase-pad.png) | ![On foot](../verification/milestone-13.10/exposure-chase-deck.png) | ![Departing in cockpit](../verification/milestone-13.10/exposure-cockpit-departure.png) |

The Planetary Laboratory descent uses V to enter the Thalassa storm and R to
climb out. Altitudes are approximate. All three views come from one flight.

| Descending through 3.1 km                                                  | Below the bank near 1.6 km                                                   | Climbing through 8.5 km                                                       |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![Inside cloud](../verification/milestone-13.10/exposure-cloud-v-3100.png) | ![Below the bank](../verification/milestone-13.10/exposure-cloud-v-1600.png) | ![Above the storm](../verification/milestone-13.10/exposure-cloud-r-8500.png) |

All 20 atmosphere and exposure checks passed. The largest observed exposure
change between frames was 0.0058× in chase, 0.0039× in cockpit and 0.0009×
during the cloud reversal. No fog was measured at Solara. The meter held steady
during the practice target burst and both pauses. The sky-entry run reached
57% cloud shade and returned to zero above the bank. The inspector restored
the adapted view after the 1× lock and Indirect view at 1024 × 640.

A [WebGL comparison](../../scripts/cloudShadeProbe.mjs) checked 16 Pelagos
columns against the terrain bank shader. Maximum absolute differences were
0.0056 for bank coverage and 0.0018 for storm intensity, rounded up.
The separate travel replay checked neutral tunnel exposure, the failed-load
path and the Vesper → Aether → Solara circuit. All three arrivals reported zero
fog. Travel and context-loss replays passed six and three checks respectively.
The galaxy lighting replay passed 43 checks, including the eclipse and locked layers.

See the [raw checks and timing samples](lighting-13.10.5.json) and the
[replay commands](../milestones/milestone-13.10.md#existing-commands).

## Performance

The [timing replay](../../scripts/measureExposure.mjs) holds Arrivals at Night
for 60 seconds and then walks forward for 60 seconds with W. Run in separate
fresh browser sessions after nine seconds of warm-up. No screenshots during
sampling. The machine was an Apple M2 Pro running macOS 26.6.2 and headless
Chrome 159 with ANGLE Metal. High, 1920 × 1080 CSS, DPR 1.5, 2784 × 1620
drawing buffer. Each browser animation frame samples the lab readout. Some
counters publish at HUD cadence, so peaks are observed lower bounds.

Each row gives the median of three runs. The last column lists counts per run.

| Route         | Median ms | p95 ms | p99 ms | Frames over 33.4 ms |
| ------------- | --------: | -----: | -----: | ------------------: |
| Held · before |      28.5 |   32.7 |   68.3 |        76 / 74 / 73 |
| Held · after  |      28.2 |   32.7 |   67.3 |        74 / 82 / 58 |
| Walk · before |      28.9 |   33.6 |   62.9 |      115 / 85 / 190 |
| Walk · after  |      28.7 |   33.7 |   62.2 |      53 / 140 / 134 |

The held and walking p95 deltas were 0.0 and +0.1 ms. The p99 deltas were
−1.0 and −0.7 ms. Both comparisons fall within the proposed +1 / +2 ms tolerances
on this route. Per-run variation exceeds the median change. The first updated
sample preceded a correction to use the ground's body-centred sunlight direction
for cloud projection. The night route had no direct sun. The final run used the
reusable harness with the same route, window and counter sampling.

All six sessions peaked at 133 draws, 523,638 triangles, six fixture slots,
269,280 cloud pixels and 3 MiB reserved for shadows. There were no shadow draws
or updates during the eclipse. Estimated incremental visual memory peaked at
25.02 MiB standing still and 25.30 MiB walking. No worker failures occurred.
Two missing scenery tiles were reported in the first updated walk. Neither
repeat nor any baseline walk reproduced this. The counter alone cannot tell
whether a gap was visible.

**The milestone release decision remains open.** These are animation frame
intervals for a single studio route. The baseline already exceeded the 16.7 ms
and 350,000 triangle targets. The full set of paired reference flights, ten
teardown cycles, quality transitions and isolated multiplayer comparisons are
outside these measurements. The earlier phase regressions remain documented.
