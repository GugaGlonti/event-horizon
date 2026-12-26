# Milestone 9.5.1 · Aerial landscapes

## Flight comparisons

These are in-game chase-camera captures of reproducible Planetary Laboratory starts.
The original screenshots identified Elysium and Boreal and their approximate altitudes.
The laboratory uses fixed coordinates and times because the screenshots did not contain
a complete flight pose. Both sides of each pair use the same authored start. The
rendering baseline predates the shader changes and includes the new test locations.

| View                    | Before                                                                    | After                                                                   |
| ----------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Elysium · 1 km          | ![Before woodland](../verification/milestone-9.5.1/coast-1000-before.jpg) | ![After woodland](../verification/milestone-9.5.1/coast-1000-after.jpg) |
| Elysium · 2.5 km, day   | ![Before coast](../verification/milestone-9.5.1/coast-day-before.jpg)     | ![After coast](../verification/milestone-9.5.1/coast-day-after.jpg)     |
| Elysium · 2.5 km, night | ![Before night](../verification/milestone-9.5.1/coast-night-before.jpg)   | ![After night](../verification/milestone-9.5.1/coast-night-after.jpg)   |
| Boreal · 55 km          | ![Before ice](../verification/milestone-9.5.1/ice-55000-before.jpg)       | ![After ice](../verification/milestone-9.5.1/ice-55000-after.jpg)       |
| Thalassa · 5 km         | ![Before islands](../verification/milestone-9.5.1/aerial-reef-before.jpg) | ![After islands](../verification/milestone-9.5.1/aerial-reef-after.jpg) |

The day pass exposes the old repeating canopy marks. In darkness the coast now separates
from the sea, and Boreal's blue ice follows irregular depressions. The Thalassa pass
caught a separate problem. At a span of 31.2 km, nine probes could miss a whole chain
of islands. The wide map now always runs for ocean worlds within range. Temporary dry
readings over visible water shade as shallows until better depth data arrives.

### Controls

- Pelagos at 92 m · [before](../verification/milestone-9.5.1/river-mist-before.jpg) and
  [after](../verification/milestone-9.5.1/river-mist-after.jpg). Silver Run retains its
  original foliage, mist and water treatment.
- Elysium at 440 km · [before](../verification/milestone-9.5.1/coast-orbit-before.jpg) and
  [after](../verification/milestone-9.5.1/coast-orbit-after.jpg). This camera faces the globe
  directly. Both show a regular pattern of dark polygons over the distant ocean. That
  separate globe and water depth issue remains open. The aerial layer is off here.

## Rendering decisions

- Keep the same authoritative surface revision, world seeds, shoreline, collision geometry,
  flight code and multiplayer protocol for this change. The new maps affect shading only.
  The renderer already uses terrain patches at both target altitudes.
- SystemScene drives a common, reversible altitude blend for solid terrain and sea.
  Ground shading ramps from 240 to 1,100 m, then fades between roughly 64 and 93 km on
  large worlds. Small moons finish the fade below one body radius of altitude.
  Ocean detail fades between 16 and 29 km. Actual pixel footprint filters fine structure.
- The two-worker queue generates 128² regional maps in eight-row strips. Relief windows
  span 20.48, 65.536 or 196.608 km. The 7.8 and 31.2 km bathymetry windows use independent
  signed depth samples. Scale hysteresis, motion lookahead and a 650 ms overlap keep an
  incoming map from replacing the last complete one prematurely. Two simultaneous relief
  textures cost 128 KiB. See [architecture](../architecture.md) for ownership and projection.
- The material samples the same continuous woodland cover as the scenery system.
  Domain-warped, body-fixed noise supplies clumps, sheltered gaps and a canopy height
  for lighting beyond individual tree cards. Terrain gradients relight with the local
  sun. Cloud shadows sample toward the lower cloud deck. Scattered blue light improves
  visibility at night, with warmer light near the terminator.
- The renderer specializes the terrain shader by surface pattern so a frozen surface
  can omit woodland and dune calculations. The other passes add wind-shaped sand,
  basalt fissures, highlighted crater relief and finer structure in the existing
  moving gas-giant jets. The existing gas-giant shader still approximates cloud depth.

## Measured flights

[Reproduction commands](../playtesting/README.md#aerial-landscapes) ·
[Flight measurements](../verification/milestone-9.5.1/flights.json)

Chrome 159, ANGLE Metal on Apple M2 Pro, High graphics, 1920 × 1080 CSS, DPR 1.5
(2880 × 1620 buffer). The 60-second flights use ordinary keyboard input after 6.5 seconds
of settling. Measurements use intervals between browser animation callbacks, including
scheduling jitter. Draw, triangle and planetary memory peaks are sampled every 15 frames.
Screenshots are outside the timed interval. The test excludes cold generation. Browser
keyboard timing can change the final throttle by a tick or two. The JSON records the
actual speeds and flight envelopes. Temporary source copies kept unrelated navigation and
HUD edits out of the matched benchmark runs.

| Flight         |   FPS | Median ms | p95 ms | p99 ms | >33.4 ms | Peak draws | Peak triangles | Peak MiB |
| -------------- | ----: | --------: | -----: | -----: | -------: | ---------: | -------------: | -------: |
| Elysium before | 60.00 |      16.7 |   23.7 |   26.8 |        0 |        110 |        174,084 |    12.69 |
| Elysium after  | 59.74 |      16.7 |   24.2 |   27.4 |        6 |        110 |        173,964 |    12.75 |
| Boreal before  | 60.00 |      16.6 |   22.9 |   23.8 |        0 |        112 |        100,236 |     8.99 |
| Boreal after   | 59.08 |      16.7 |   23.5 |   29.3 |       18 |        112 |        100,240 |     9.32 |

Elysium descended from 2.49 km to 0.70 km in both passes at a peak of 58.6 m/s.
Boreal descended from 55 km to 36.58 km before and 36.01 km after, with peak speeds
of 367.8 and 379.5 m/s respectively. These are single runs. Both stayed within the
draw, triangle and planetary allocation budgets. Frame pacing regressed in this sample,
especially on Boreal. Its p99 rose by 5.5 ms and 18 of 3,545 intervals exceeded 33.4 ms.
The runs measure the whole browser and do not isolate shader time.

A separate 1366 × 768 flight used V to descend from 10 km and R to climb again.
The lowest sampled altitude was 342 m and the last climb sample was 2.62 km.
All eight samples retained 135 terrain patches. The 17 scenario captures, reversal
and timed flights finished with unchanged hull, no worker failures and no browser
warnings or errors. The reversal includes screenshot overhead and is excluded from
the performance table.

## Scope and limits

Aerial canopy depth and glacial fractures are shading approximations. At shallow angles,
the last individual tree silhouettes can still be distinguished from the broad canopy.
Coarse terrain interpolation and the orbital depth atlas limit the accuracy of distant
shorelines. The night palette is an artistic lighting choice. The test covers local
desktop flight on one machine. Longer boost runs, other GPUs and wide-area multiplayer
were outside this comparison.

## Automated checks at verification

The type-checked production build passed with a Vite chunk-size warning. Biome passed
on the 25 files checked for this change. The full Vitest run passed 886 of 891 tests.
The five failing audio samples in `hyperdriveAssets.test.ts` exceeded the DC offset
threshold. Repository-wide Biome also reported 16 formatting and import errors in
unrelated work. No audio, navigation or networking fixes are included in this pass.
