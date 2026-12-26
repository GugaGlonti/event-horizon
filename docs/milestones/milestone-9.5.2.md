# Milestone 9.5.2 · Volumetric clouds and dynamic weather

## Flight comparisons

Choose **Test Realms → Planetary Laboratory → Esc → Laboratory → Clouds and weather**.
The ten starts use normal planets, climate queries, world times and flight controls.
The images below come from the production chase camera with the HUD visible. Each
pair starts at the same authored pose in separate runs. Simulation ticks can differ
slightly during loading and capture.

| View                | Before                                                                             | After                                                                            |
| ------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Elysium · sunset    | ![Elysium · sunset before](../verification/milestone-9.5.2/sky-dusk-before.jpg)    | ![Elysium · sunset after](../verification/milestone-9.5.2/sky-dusk-after.jpg)    |
| Elysium · 6.4 km    | ![Elysium · 6.4 km before](../verification/milestone-9.5.2/sky-above-before.jpg)   | ![Elysium · 6.4 km after](../verification/milestone-9.5.2/sky-above-after.jpg)   |
| Elysium · 1.55 km   | ![Elysium · 1.55 km before](../verification/milestone-9.5.2/sky-sun-before.jpg)    | ![Elysium · 1.55 km after](../verification/milestone-9.5.2/sky-sun-after.jpg)    |
| Thalassa · 16 km    | ![Thalassa · 16 km before](../verification/milestone-9.5.2/sky-entry-before.jpg)   | ![Thalassa · 16 km after](../verification/milestone-9.5.2/sky-entry-after.jpg)   |
| Thalassa · 850 m    | ![Thalassa · 850 m before](../verification/milestone-9.5.2/sky-rain-before.jpg)    | ![Thalassa · 850 m after](../verification/milestone-9.5.2/sky-rain-after.jpg)    |
| Cairn · sandstorm   | ![Cairn · sandstorm before](../verification/milestone-9.5.2/sky-dust-before.jpg)   | ![Cairn · sandstorm after](../verification/milestone-9.5.2/sky-dust-after.jpg)   |
| Boreal · snow front | ![Boreal · snow front before](../verification/milestone-9.5.2/sky-snow-before.jpg) | ![Boreal · snow front after](../verification/milestone-9.5.2/sky-snow-after.jpg) |
| Silver Run · 92 m   | ![Silver Run · 92 m before](../verification/milestone-9.5.2/river-mist-before.jpg) | ![Silver Run · 92 m after](../verification/milestone-9.5.2/river-mist-after.jpg) |

The sunset shows the strongest change in backlighting. From above, gaps in
the deck expose water. In a squall the ground can disappear completely. The
[clear night coast](../verification/milestone-9.5.2/night-coast.jpg) remains visible
because convection weakens after dark outside storm cores. At Silver Run the
depth test favours the optically dominant part of the cloud near the ground.
This corrected a visible slice of fog across a wooded ridge in an earlier build.

## Flying through the deck

The Thalassa route uses normal V and R controls. A thick storm can take away the
horizon completely. The ship, radar and instruments should remain readable throughout.
The sweep deliberately includes screenshots, so its frame intervals do not enter the
performance comparison.

| Above · 11.9 km                                                   | Inside · 5.8 km                                                 | Below · 574 m                                                 | Climbing out · 9.1 km                                           |
| ----------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------- |
| ![v-12000](../verification/milestone-9.5.2/sky-entry-v-12000.jpg) | ![v-5800](../verification/milestone-9.5.2/sky-entry-v-5800.jpg) | ![v-600](../verification/milestone-9.5.2/sky-entry-v-600.jpg) | ![r-9000](../verification/milestone-9.5.2/sky-entry-r-9000.jpg) |

The sweep crossed all nine checkpoints at speeds up to 800 m/s with 135 terrain
patches and no worker failures. A separate 1366 × 768 flight switched through Low,
Medium, Ultra and High with 6, 9, 21 and 14 samples. After resizing to 1280 × 800,
the pilot used double W and Shift, alternating yaw and roll. Peak observed speed
was 2,304 m/s. The four preset checkpoints ranged from 13.06 to 17.96 MiB of
estimated planetary allocation. These motion checks preceded the final night and
ridge refinements.

## Rendering decisions

- `weatherAt` remains the simulation query for climate, local severity and wind. The
  GPU receives the same clock phase, front coefficients and neighbouring latitude
  regimes. It blends their edges to avoid snapping an entire region from clear to
  storm. The cloud shapes, visibility through individual wisps, flashes, shadows and
  ground shading are visual approximations. They have no authority over the ship,
  sensors, weapons, terrain height or network payloads.
- The closest detailed solid body with a cloudy atmosphere gets one ray march. The
  shell clips against the liquid datum, bounds the upper deck and concentrates
  samples near the camera. Empty columns skip fine erosion. Dense rays stop at
  98.6% coverage. An analytic high layer keeps cirrus visible when distant steps
  would miss it. The original orbital shader takes over gradually between 1.47 and
  2.1 radii from the centre. Airless worlds skip the effect. Gas giants keep their
  specialised jet and vortex shader with an extra moving, self-shaded layer of
  streamers at intermediate distances.
- A shared 64³ RG8 lattice costs 512 KiB. Red preserves the old terrain noise sequence.
  Green encodes a smooth union of seeded rounded shapes. Wind rotates position,
  height and sunlight together. Earlier trials added height in the stationary frame,
  which stretched towers sideways at some world times. Two short sunward samples
  estimate light penetration and reuse nearby evaluations on the same ray. A warm
  forward lobe, cool ambient light, silver edges and haze under breaks in the deck
  provide depth cues. This is a bounded single-scattering approximation.
- Rain curtains, a low mist layer, frozen fronts, dust and ash vary by climate. Water
  and terrain sample the same bank field along a representative path toward the sun.
  Temperate rain increases existing material wetness. The existing analytic valley
  mist stays tied to authored basins. Local precipitation uses a fixed pool of 384
  points driven by flight time and local winds. Lightning is a single soft in-cloud
  pulse in dense wet storm cells. Reduced motion suppresses flashes and particle drift.
- The pass keeps two pairs of textures. RGBA8 stores square-root encoded premultiplied
  radiance and opacity. RG8 stores logarithmic front distance for depth testing and
  mean distance for reprojection. Body-relative eye positions keep rebasing out of
  history. Reject large rotations, projection cuts, backwards time, long frames and
  large translations. Reduce confidence when translated depths disagree. The full
  viewport shader prefers the nearest texel at cloud depth breaks and compares
  against logarithmic scene depth. No full-size scene copy is allocated.

| Cloud detail | Buffer divisor | Maximum extent | March samples | Two target pairs |
| ------------ | -------------: | -------------: | ------------: | ---------------: |
| Low          |              4 |      512 × 288 |           4–6 |         1.69 MiB |
| Medium       |              3 |      576 × 324 |           6–9 |         2.14 MiB |
| High         |              2 |      704 × 396 |         10–14 |         3.19 MiB |
| Ultra        |              2 |      960 × 540 |         16–21 |         5.93 MiB |

The input is the physical drawing buffer. The smaller of the divided size and maximum extent
wins, preserving aspect ratio. Three consecutive half-second windows above 18.6 ms
reduce the step budget. Ten below 17.15 ms restore a quarter of the range. Step
changes reuse the same textures. When the 32 MiB planetary estimate is tight, try
smaller targets, then the orbital path. Retry a denied allocation when space frees up.
Resize, quality change, body retirement and unmount release the old pairs.

## Measurements

See [reproduction commands](../playtesting/README.md#clouds-and-weather) and
[recorded observations](../verification/milestone-9.5.2/flights.json). The baseline is
`18d3b8b` with the same test starts added. Separate Vite checkouts isolated the
weather change from concurrent navigation and station work. Both used Chrome 159,
ANGLE Metal on an Apple M2 Pro, High, 1920 × 1080 CSS, DPR 1.5 and a 2880 × 1620
drawing buffer. Each run warmed for 6.5 seconds, took a screenshot, tapped W for
80 ms, then measured foreground browser frame intervals for 60 seconds. End captures
followed the window. Input boundaries can vary by a simulation tick. These are single
local runs on a shared machine. They exclude cold generation and shader compilation.

| Flight        | Build  |   FPS | Median ms | p95 ms | p99 ms | >33.4 ms | Peak speed m/s | Peak draws | Peak triangles |   MiB |
| ------------- | ------ | ----: | --------: | -----: | -----: | -------: | -------------: | ---------: | -------------: | ----: |
| Elysium above | before | 60.00 |      16.7 |   23.7 |   25.8 |        0 |           58.5 |        101 |         97,520 | 11.19 |
| Elysium above | after  | 59.30 |      16.7 |   24.2 |   28.9 |       13 |           58.5 |        102 |         97,522 | 14.63 |
| Thalassa rain | before | 57.84 |      16.7 |   23.9 |   35.2 |       42 |           70.0 |         88 |         90,392 | 11.51 |
| Thalassa rain | after  | 58.70 |      16.7 |   23.0 |   30.3 |       25 |           52.5 |         87 |         89,110 | 14.42 |
| Elysium coast | before | 59.59 |      16.6 |   23.8 |   27.6 |       12 |           58.6 |        110 |        173,518 | 12.75 |
| Elysium coast | after  | 48.24 |      17.4 |   37.9 |   57.6 |      245 |           52.8 |        111 |        169,802 | 15.88 |
| Elysium coast | repeat | 60.00 |      16.7 |   26.2 |   28.5 |        0 |           58.6 |        111 |        174,026 | 16.19 |

The first coast pass overlapped another automated Chrome flight. A repeat matched
the baseline peak speed and ended within one metre of its endpoint. The monitor
observed two Chrome GPU processes during the repeat, including the regular desktop
browser. Contention is a plausible contributor to the first result. The repeat
does not establish causality. Both results are retained. The rain runs differ
in speed and their final altitudes differ by 54 m.

Resource peaks are sampled every 15 frames. The new draw count includes the
offscreen quad. The MiB column estimates incremental planetary allocations, excluding
driver overhead, unrelated scene resources and the main framebuffer. The three
initial flights recorded maxima of 0, 3 and 2 requested scenery tiles missing,
respectively. The coast repeat reached 7. These are transient scenery queue
observations. The baseline harness did not record this peak. Rain severity on
Thalassa fell from 0.995 to 0.301 during the timed flight.

### Final shared-workspace check

The initial comparison preceded the jitter, night and ridge adjustments. The coast
repeat included them. The last two 60-second flights used the updated renderer
together with concurrent changes in the shared working directory. Several Chrome
processes were active, so these provide a separate integration check.

| Flight        |   FPS | Median ms | p95 ms | p99 ms | >33.4 ms | Steps | Peak missing tiles | Peak draws | Peak triangles |   MiB |
| ------------- | ----: | --------: | -----: | -----: | -------: | ----: | -----------------: | ---------: | -------------: | ----: |
| Elysium above | 59.50 |      16.7 |   23.7 |   25.7 |        9 | 10–14 |                  0 |        103 |         97,752 | 14.64 |
| Thalassa rain | 58.77 |      16.7 |   22.6 |     29 |       29 | 10–14 |                  2 |         87 |         89,110 | 14.56 |

### Separate GPU diagnostic

WebGL 2 timer queries bracketed indexed draws in separate 180-frame diagnostic
runs. There were no reported disjoint intervals. Values below are milliseconds.
The High target of 1.8 ms for the volume alone was exceeded at sunset and at
the 95th percentile in all three views. The composite includes the existing shell.
Time queries on this tiled renderer sometimes exceeded the browser frame interval,
including on the baseline. Treat the results as diagnostic ranges. Adding the two
medians or subtracting the baseline would be misleading.

| View           | Old shell median | Volume median | Volume p95 | New shell median |
| -------------- | ---------------: | ------------: | ---------: | ---------------: |
| Elysium above  |            19.61 |          1.12 |       4.11 |             7.36 |
| Thalassa rain  |            16.54 |          1.77 |      12.37 |             9.65 |
| Elysium sunset |            20.88 |          1.95 |       7.46 |             8.71 |

GPU timings preceded the final adjustment to clear-night lift and near-ridge depth.
All performance measurements are specific to this machine and local load.


## Verification and limits

- Two multiplayer clients in the Main Universe used the existing loopback QA
  authority and a shared Silver Run rain fixture. High and Low reported the same
  weather type with intensities 0.9992 and 0.9964, 111 and 90 terrain patches,
  and 100 hull on both clients. The clients were sampled at slightly different
  times and positions. This checks local agreement across quality levels. It
  does not measure internet latency or large-room performance.
- Browser checks used the actual controls and production rendering path from
  authored laboratory starts. The 18-view pass included the night coast,
  Western Ridge, Silver Run, Boreal at 55 km, Nacre's bands and the distant
  Elysium globe. The 440 km globe retained the existing water polygons.
  A separate pass revisited 15 views after the final shading refinements.
- Type checking, Biome and a production build passed. Vite still warned about
  large chunks. The focused set passed 53 tests, including six cloud tests.
  The full suite passed 1,018 of 1,023 tests. The five flight sample failures
  in `tests/hyperdriveAssets.test.ts` also failed on the untouched audio files
  and tests from `18d3b8b`. This change leaves those samples and tolerances alone.
- Cloud depth uses two distances per pixel. Thin layers can still soften or
  intersect sharply at complex ridgelines. Fast camera cuts temporarily lose
  accumulated detail. A night squall can obscure the entire horizon. Ash remains
  subtle over Pyra. Shafts are an approximation in low haze, flashes illuminate
  cloud locally and gas giant decks remain a surface effect. No ground lightning
  bolts, cloud reflections, weather radar or new flight forces were added.
- The 16 km descent and 440 km orbital control were separate checks. Continuous
  flight across the outer orbital handoff, automated lightning capture, extended
  memory soak, GPU targets for every preset, other GPUs and non-Chrome browsers
  remain unverified.
