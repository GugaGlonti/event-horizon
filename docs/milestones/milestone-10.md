# Milestone 10.0 · Port Helios

Port Helios is the reference capital on Pelagos. The three pad centres, port identity and
survey anchor stay fixed. From the cockpit the blue basin marks the west side of the city,
the amber solar observatory marks the centre and the paired hangars frame final approach.
The east side contains industry and power plants. The northern district supports research.

## What changed in flight

These are paired screenshots of the game with the same starts, HUD, camera, time and viewport.
Open an image for a full-size comparison. The panorama passes through real cloud cover.

| View       | Before                                                                     | After                                                                                  |
| ---------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Waterfront | ![Former waterfront](../verification/helios/before-capital-waterfront.jpg) | ![Retained basin and observatory](../verification/helios/after-capital-waterfront.jpg) |
| City plan  | ![Square blocks](../verification/helios/before-capital-panorama.jpg)       | ![District plan](../verification/helios/after-capital-panorama.jpg)                    |
| Approach   | ![Old skyline](../verification/helios/before-capital-flyover.jpg)          | ![New skyline](../verification/helios/after-capital-flyover.jpg)                       |
| Spaceport  | ![Old pads](../verification/helios/before-port-apron.jpg)                  | ![Marked approach](../verification/helios/after-port-apron.jpg)                        |

In **Capital & Weather Laboratory**, compare the waterfront start with
[Vesper occupation](../verification/helios/after-capital-recovery.jpg). The latter builds a
disposable copy with the observatory and western civic buildings destroyed, ownership
transferred and the port still usable. The burnt plots have no raised collision. Try
[skyline over the basin](../verification/helios/after-capital-skyline.jpg) for the wider view.

A separate 1120 × 768 browser run used the normal keyboard and map in the working game.
From **District streaming**, hold W for roughly one second and release. The
[flight over the civic district](../verification/helios/flight.jpg) reached 735 m/s at about
719 m altitude with 100 hull. From **Docking Laboratory → Pelagos · surface berth**, open
M and click **Autopilot** beside Port Helios. The test recorded alignment, [Pad 1 capture](../verification/helios/docked.jpg),
then Tab undocking with 100 hull. There were no browser warnings, exceptions or reported worker
failures on the successful run. These are scenario-assisted flights with real controls.
They do not cover a continuous orbital descent or a multiplayer siege.

## City construction

- The survey radius is 2.4 km. The shared planner in `engine/planetary/cityPlan.ts` lays out
  radial streets, curved boulevards, planted blocks, setbacks and tapered outskirts.
  Smaller settlements use fewer subdivisions. Regional transport joins cardinal exits,
  leaving room for the grade transition at compact sites. The city follows the graded
  foundation. It does not move Pelagos geography to put the capital on the ocean.
- The marina is a retained basin at the city elevation, about 104 m above the ocean.
  Its water is 4.15 m over the cut floor. Use `tangentFrame` and the shared radial and
  angular limits. Local +X points toward decreasing longitude. Physics samples the
  actual tangent plane even when the terrain patch is coarse. Surface revision 8 and
  protocol 32 require matched builds.
- The worker produces oriented roads, paving strips, avenue tree data and building instances.
  Nine building recipes cover the catalogue. The closest city upgrades at most 16 blocks
  with the existing residency weights. Planar roads and the runway share the existing
  street and paving draws. Tree rows are capped at 640 in one decorative batch.
  Keep pad approaches free of structures. There are 192 buildings and 427 collision boxes
  including the apron at Port Helios. All current facilities fit the 512-box ceiling.
- The 640 m solar observatory is original MIT project artwork. Rebuild with
  `npm run assets:generate -- helios-observatory --blend` and run `npm run assets:validate`.
  Preserve the editable copy under `assets-source/editable/`. The generator and manifest
  are shared with other production assets. Its five physical sections match the glTF
  manifest. A proxy covers loading. Asset Laboratory showed seven calls at each level,
  with [17,328](../verification/helios/lab-0.jpg), [9,640](../verification/helios/lab-1.jpg)
  and [5,024](../verification/helios/lab-2.jpg) triangles. The GLB shrank from 3,523,224 to
  930,936 bytes. The local lab reported 70.3 ms decode and 0.167 MiB of textures.

## Authority and ownership

The immutable plan associates city, block and lot keys with each facility use. All physical
parts return the same building ID from `traceStation`. Keep that key across mesh detail
changes. A new snapshot version is required if a generator change reassigns it.

`engine/planetary/cityState.ts` stores only the city identity, seed, version, owner, active
claim and nonzero damage. Internal outcomes use integer points. Full damage removes all
parts and repairs restore the original lot. Losing all power disables shipyard readiness.
Capture requires a lost command centre and surviving structures. One contender can advance
at a time. An interruption, repair of command or total ruin ends the attempt. At 100 points
the new owner inherits the damage. These are provisional rules for future combat design.

Pass the snapshot to `settlementSpaceport` at a scene boundary. Validation checks the
layout, building keys and capture constraints. The result is a fresh station definition,
so cached sweeps remain safe. The renderer filters the intact worker output and shadows
using the same snapshot. The recovery start exercises that path. Main does not yet run
weapon-driven damage, siege timers, persistent faction changes, debris simulation or
economic service denial. The shipyard readiness query does not gate current fleet shops.
No client command can submit damage or ownership.

## Measurements

Apple M2 Pro, macOS arm64, Chrome 159.0.8154.113 using Metal, Vite development game,
1920 × 1080 CSS, device scale 1.5. The comparison used an isolated copy of the working
tree to hold unrelated development changes fixed. Both runs used the same browser and
scenario coordinates. Capture order was city plan, waterfront, district streaming, apron.
Scenes settled for 4.25 seconds before each screenshot. The district streaming sample
recorded 3,600 consecutive requestAnimationFrame intervals after the screenshot with
throttle zero. The moving flight above is a separate check. FPS is frames divided by
total elapsed time. The geometry columns are whole-scene HUD samples at the start.

| District streaming | Mean FPS | Median ms | p95 ms | p99 ms | Draws | Triangles |
| ------------------ | -------: | --------: | -----: | -----: | ----: | --------: |
| Before             |    60.00 |      16.7 |   16.8 |   16.8 |   121 |   111,498 |
| After              |    59.84 |      16.7 |   16.8 |   16.8 |   136 |   145,570 |

The final flyover reported 14.81 MiB incremental planetary allocation and seven detailed
blocks. The apron showed 119 draws, 146,750 triangles, 15.65 MiB and 16 blocks. No worker
failures were reported. The measurement excludes cold startup and full GPU memory.
An earlier 960-tree version ran at 57.99 FPS with 160,182 triangles and p99 33.4 ms.
Reducing tree complexity, using planar streets and sizing batches by template brought
the first retry to 59.23 FPS with p99 33.3 ms. Intermittent missed frames remain possible.
These short samples are specific to this machine and graphics configuration.

## Multiplayer and collision cost

`LOAD_SCENARIO=city LOAD_SECONDS=6 npm run test:load -- 2 8 16` stages real loopback clients
over the city with no artificial latency. The server and bots share a Node 22.20 process.
Rates are binary message payloads per client, excluding socket headers. CPU is a percentage
of one core. [Before the sweep optimization](../verification/helios/load-initial.json) and
[after it](../verification/helios/load-optimized.json) are separate local runs with the new city.

| Players |    Hz | Mean / max tick ms | Overruns | Down / up KiB/s | p95 input ack ms | CPU % | RSS MiB |
| ------: | ----: | -----------------: | -------: | --------------: | ---------------: | ----: | ------: |
|       2 | 30.00 |        2.69 / 9.11 |        0 |     131.6 / 5.3 |               36 |  17.4 |   181.4 |
|       8 | 29.83 |       5.40 / 11.63 |        0 |     432.5 / 5.3 |               36 |  28.9 |   183.0 |
|      16 | 30.00 |      10.13 / 21.00 |        0 |     809.5 / 5.2 |               56 |  53.2 |   198.0 |

The initial five-second test had eight overruns at 16 players. A six-second repeat
showed 36, with 26.72 ms mean ticks. A CPU profile identified repeated station sweeps and
pose computation. The sweep now caches the analytical pose by station, world and simulation
time, checks groups of 12 neighbouring collision parts against conservative bounds and
preserves the original exact test and tie order. Returned velocities are detached. Tests
sweep every building in the catalogue at two world times. The final six-second run showed
no overruns, though bandwidth is substantial. These runs cannot establish sustained
capacity. The paired browser timings above precede this CPU-only optimization.

## Verification and remaining work

- An isolated checkout of the city commits passed type checking, all 160 focused tests
  and validation of 35 assets. The development tree also included separate orbital berth
  changes, bringing the same six test files to 177 passing cases. Biome and the production
  build passed there. Vite still reports large chunks. The full development suite,
  including real-server integration, finished with 1,050 passes and
  five failures. The turbine, boost, jets, engage and release recordings exceed the DC
  offset threshold in `tests/hyperdriveAssets.test.ts`. No audio files or thresholds
  were changed for this work.
- Blender 5.3.1 generated the asset in background mode. Asset validation accepted all
  35 entries. The observatory emitted nonblocking `VALUE_NOT_IN_LIST` and
  `IMAGE_UNRECOGNIZED_FORMAT` warnings. All three detail levels rendered in the browser.
- Port Helios has a bespoke basin and landmark. Other settlements share the district
  grammar and vary by seed, scale and construction style. Additional city-specific
  silhouettes, animated dock equipment and richer transitions to undeveloped terrain
  remain art work. The burn marks represent empty plots, with no collapse animations.
  The flight checks do not certify every lighting condition or graphics preset.
