# Planetary landscape overhaul

Pelagos is the reference landscape. A coastal shelf and an estuary open onto woodland and grass
on the approach to Western Ridge. East-facing corries cut into the alpine slopes. Rock and scree
break up the snow cap. Silverglass Tarn sits above the foothills and flows through the Silverfall
outlet. Reedwater Mere sits lower, near the Port Helios farm belts. All four new destinations use
the existing planetary chart and navigation system.

## Geography and environmental identity

- Continental bands warp in a spherical domain. Oceanic worlds use broad shallow shelves and
  clustered uplifts. Desert worlds combine wind-shaped dunes, raised mesas and incised drainage.
  Frozen worlds use broad troughs and narrow fracture bands. Volcanic basins, impact landforms and
  the Pelagos reference region use bounded combinations of ridges, depressions and local relief.
- Latitude, elevation, moisture, drainage and slope give the different regions coherent cover.
  The map labels alpine meadows, scrub, farmland, alien groves, lagoons, inland lakes, sandstone,
  glaciers and ash in addition to the existing biomes. Continuous physical cover fractions drive
  surface rendering, with separate forest, lava, regional pigment and cultivation weights.
- Thalassa uses pale shelves, turquoise water and palm silhouettes. Serein mixes mint-colored
  ground, mauve bloomcaps and coastal haze. Cairn runs from ochre dune fields to red rock cuts.
  Rime adds blue glacial ice against snow and exposed bedrock. Pyra has dark rock, ash and subdued
  emissive drainage. Concord and Verdant use warmer deciduous canopies and cultivated ground.
- Settlement foundations, pad frames, collision and destination IDs retain their existing authored
  coordinates. Suitable soft slopes outside capitals and agricultural towns carry seeded parcels.
  The existing exclusion rules keep trees out of pads, facilities, roads and liquid terrain.

## Water, materials, and lighting

`inlandWater.ts` shapes each registered basin and resolves its water datum in body coordinates.
The single ocean datum still fills coastal inlets, the estuary and lowland depressions. A bounded
analytic water cap renders a perched lake at its separate elevation. Flight clearance, liquid
contact, route decks, chart elevations and scenario poses query the shared water level. Silverfall
uses the same outlet cut as terrain collision, with a small animated ribbon above the streambed.

Orbital cube maps and terrain workers still sample the same field. Near terrain adds sampled
surface grain, finer normals, slope-exposed strata, roughness differences and frost. Terrain
fragments use the local parcel weights to bring in rows. Ocean optics blend the profile's deep
and shallow colors with wave normals, filtered highlights, foam and a warm low-sun reflection.
The atmosphere increases contrast in the near field and accumulates haze over longer views.
Clouds use height-dependent shapes and change their illumination with the physical sun angle.
Body rotation and existing weather clocks determine the conditions.

## Streaming and budgets

Regional canopy shading and both instancing tiers consume the same forest coverage. The scenery
selector reserves part of its lookahead for the corridor between the pilot and the projected path.
Scenery and spillway visibility follow terrain coverage on the globe handoff. Low detail retains
each planet's palette and macro geometry. Nearby trees, tufts, flowers and rocks remain cosmetic.

The ceilings remain 150 terrain leaves, a target of 256 cached patches with a hard cap of 384,
32 wanted scenery cells and 4,096 scenery instances. The two-worker queue still prioritizes
terrain coverage. The reference draw and triangle budgets are 180 and 350k. Incremental planetary
graphics have a 32 MiB tracked allocation target. Lake caps and spillway ribbons use small
declarative buffers per landmark. Protocol 25 gates the shared elevation and lake changes. Restart
the authority and reload clients together when updating an existing session.

Static landmark and foundation frames are reused by the height sampler. Surface detail smooths
away triplanar projections with negligible weight and carries explicit texture gradients through
the remaining lookups. Farm-row shading runs only where the shared parcel cover calls for it.

## Authoring and replay

Choose an art profile and climate in the catalogue. Give a geographically specific landform a
stable ID, body-local coordinates and a name and short description. For a perched lake, set a
bounded radius, level and depth on that landmark. The preparation validator rejects overlapped
basins and out-of-range levels. An optional outlet supplies a heading, width, run and drop. The
same terrain data feeds the chart and its rendered counterpart, and clients generate decorative
instances locally. Use the existing settlement anchors for authored cities.

The Planetary Laboratory has authored starts for Western Ridge, the Pelagos forest corridor,
Silverglass Tarn, Silverfall, Southreach, Port Helios farm belts, the Thalassa shelf, Cairn canyon,
Rime glacier, Pyra caldera and Serein woodland. It also has Thalassa and Rime descents and a Pelagos
boost traverse. The Capital & Weather Laboratory retains the day, dawn, dusk, night and weather
scenarios. Use **Graphics** to vary vegetation, scenery distance, water, cloud, atmospheric and
shadow quality independently. Use the [playtesting guide](playtesting/README.md) to replay the
routes, collect matched timings and inspect worker and memory counters.

## Browser evidence

The baseline was `d8b4bd2`, captured from a frozen checkout. Baseline and candidate used Google
Chrome 159 with ANGLE Metal on an Apple M2 Pro with 32 GiB of RAM, Vite development mode with Fast
Refresh disabled, and the same High settings. Paired survey captures use the same body, seed,
body-local start, heading, camera and environment clock. Where elevation changed, the fixture
keeps the same ground clearance. The showcase camera starts are authored and its flight portions
use the ordinary keyboard controls.

The Main Universe flight launched from the untouched Solara arrival, selected Silverglass Tarn on
the planetary chart, flew into the atmosphere above Western Ridge, and reversed a descent at
about 617 m of terrain clearance and 1.97 km from the tarn. It took 45 seconds. The final checkpoint
showed 135 terrain patches, 1,670 scenery instances, 108 draws and 179,544 triangles. The worker
failure count and browser error count were both zero. The Main route used ordinary controls with a
read-only camera and telemetry probe to record the approach.

- [Main planetary chart](verification/landscapes-2026-12-25/silverglass-chart.png)
- [Silverglass Tarn through the Main cockpit](verification/landscapes-2026-12-25/silverglass-main.png)
- [Main flight log](../test-results/landscape-overhaul/candidate/main-flight/main-silverglass.json)
- Western Ridge approach with [baseline](verification/landscapes-2026-12-25/ridge-before.jpg) and [candidate](verification/landscapes-2026-12-25/ridge-after.jpg).
- Pelagos forest floor with [baseline](verification/landscapes-2026-12-25/forest-before.jpg) and [candidate](verification/landscapes-2026-12-25/forest-after.jpg).
- Serein at dusk with [baseline](verification/landscapes-2026-12-25/city-dusk-before.jpg) and [candidate](verification/landscapes-2026-12-25/city-dusk-after.jpg).
- Reedwater Mere with [baseline](verification/landscapes-2026-12-25/reedwater-before.jpg) and [candidate](verification/landscapes-2026-12-25/reedwater-after.jpg).
- [Western Ridge panoramic approach](verification/landscapes-2026-12-25/western-ridge-panorama.jpg).

Silverglass is visible from its foothills and can be approached by following its marker. The
shoreline shape continues into the outlet cut. Up close, the water sheet and the channel converge
at the lip. Western Ridge shows more rock beneath its snow and stronger near-slope grain. At
forest-floor height, the stands have more varied silhouettes and a clearer separation between
canopies, trunks and meadow cover. The effect is a stylized, readable landscape at ship speeds.

| Flight check                           | Browser evidence                                                                                                                                                              |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Temperate descent and ascent           | Normal Main route to Silverglass, a separate Main touchdown and takeoff, and two Laboratory touchdowns from 22 km.                                                            |
| Alpine, coast and inland water         | Western Ridge and the Thalassa shelf, plus a consecutive Silverfall pass. The cold-start fade and the settled close pass are visually distinct.                               |
| Desert, ice, volcanic and alien worlds | Moving passes through Cairn canyon, the Rime glacial basin, Pyra caldera and Serein woodland.                                                                                 |
| Capital and surroundings               | Port Helios farm belts, a matched approach view, and Serein's rotating city light conditions.                                                                                 |
| Descent across worlds                  | Thalassa and Rime each descended from 19 km through 12, 5.4 and 1.8 km. Both reversed into lift and returned above 2.1 km.                                                    |
| High-speed streaming                   | The longer Pelagos boost profile reached 2,995 m/s while sampler checkpoints retained 108–135 terrain patches. It reported zero worker failures, browser errors and warnings. |

- [Showcase and descent checkpoints](../test-results/landscape-overhaul/candidate/showcase-final/landscapes.json)
- [Final archetype flights and render counters](../test-results/landscape-overhaul/candidate/archetypes/candidate.json)
- [Thalassa coastal shelf](../test-results/landscape-overhaul/candidate/showcase-final/tropical-shelf-3.png)
- [Silverfall approach](../test-results/landscape-overhaul/candidate/showcase-final/silverfall-2.png), [fall and cut](../test-results/landscape-overhaul/candidate/showcase-final/silverfall-3.png)
- [Boost checkpoints](../test-results/landscape-overhaul/candidate/boost-confirmed/landscapes.json)

## Replay and resource checks

`npm run check` passed 814 tests in 53 files, Biome, strict type checking, and the production build.
The build printed its existing large-scene-bundle advisory. Eleven real-socket integration tests
passed. The production browser check covered the smaller desktop launcher and verified that phone
and tablet emulation received the desktop notice before making flight asset requests.

The Main touchdown and takeoff, two Laboratory descents, two Lyra/Pelagos handoffs, and the
Solara → Vesper → Aether → Solara travel recovery suite passed. Five launcher switching cycles
returned to 1,060 DOM nodes, 214 listeners and zero workers after collection. Sampled collected heap
rose from 19.1 to 20.6 MiB over those short cycles. Planetary scenes report their own retained
patches, textures and instance buffers during flight.

- [Production device-gate log](../test-results/landscape-overhaul/candidate/regression/production-optimized/production.json)
- [Launcher lifecycle checkpoints](../test-results/landscape-overhaul/candidate/regression/smoke/smoke.json)

Two browser clients over Pelagos at the staged 120 m location reported altitudes within 2 cm
of each other. The High client rendered 135 patches and the Low client rendered 21 at capture.
This compares presentation against the same local authority, with separate graphics settings.
[Two-client flight log](../test-results/landscape-overhaul/candidate/multiplayer/candidate.json).

## Matched performance

Western Ridge used alternating climb and descent inputs, 12 seconds of warm-up and 60 seconds of
measurement. The physical buffer was 2880 × 1620 at 1920 × 1080 CSS and forced DPR 1.5. Heap and
end-of-capture resources are samples, while draw, triangle, scenery and tracked bytes are peaks.

| Western Ridge reversal                       |              Baseline |             Candidate |
| -------------------------------------------- | --------------------: | --------------------: |
| FPS, average                                 |                 60.00 |                 60.00 |
| Frame p50 / p95 / p99                        | 16.7 / 18.4 / 18.7 ms | 16.7 / 18.4 / 18.7 ms |
| 1% low FPS                                   |                 52.08 |                 49.50 |
| Frames over 33.4 ms                          |                     0 |                     0 |
| Draw calls / triangles, peak                 |          73 / 106,292 |          75 / 110,064 |
| Geometries / textures, end                   |               154 / 5 |               157 / 5 |
| Terrain patches / cache, end                 |             135 / 256 |             135 / 256 |
| Scenery instances, peak                      |                   579 |                   645 |
| Tracked planetary allocations, peak          |             10.54 MiB |             11.25 MiB |
| Browser JS heap                              |             75.30 MiB |             82.35 MiB |
| Latest terrain worker job / queued jobs, end |            3.2 ms / 0 |            2.4 ms / 0 |
| Scenario ready                               |                855 ms |              1,007 ms |

- [Baseline Western Ridge flight](../test-results/landscape-overhaul/baseline/ridge/planetary-lab-ridge.json)
- [Candidate Western Ridge flight](../test-results/landscape-overhaul/candidate/ridge/planetary-lab-ridge.json)

A separate forest motion route sampled 120 elapsed WebGL intervals per 60-second run at a native
1920 × 1080 drawing buffer. The fixture placed the pilot once, then normal throttle and braking
drove the route. The baseline recorded speeds up to 1,843 m/s and the final candidate reached
1,820 m/s with the same timed keyboard inputs. An unoptimized candidate measured 26.65 ms GPU
p95. The final candidate skips negligible triplanar projections and continues to blend the
significant contributions. The two baseline captures bracket the repeat measurement in run order.

| Forest motion                           |              Baseline |       Baseline repeat |       Final candidate |
| --------------------------------------- | --------------------: | --------------------: | --------------------: |
| FPS, average                            |                 59.97 |                 59.97 |                 59.95 |
| Frame p50 / p95 / p99                   | 16.7 / 16.7 / 16.8 ms | 16.7 / 16.7 / 16.8 ms | 16.7 / 16.8 / 16.8 ms |
| 1% low FPS                              |                 56.44 |                 56.43 |                 55.01 |
| GPU p50 / p95                           |      13.77 / 20.22 ms |      12.46 / 20.27 ms |      13.63 / 17.74 ms |
| Main-thread CPU per frame               |               4.09 ms |               4.06 ms |               4.10 ms |
| Draw calls / triangles, peak            |          69 / 315,198 |          69 / 316,174 |          70 / 317,654 |
| Scenery instances, peak                 |                 2,666 |                 2,663 |                 2,692 |
| Tracked planetary allocations, peak     |             11.37 MiB |             11.16 MiB |             12.01 MiB |
| Terrain patches / cache, peak           |             135 / 256 |             135 / 256 |             135 / 256 |
| Pending scenery jobs / generation, peak |            7 / 8.5 ms |           6 / 11.6 ms |            6 / 9.3 ms |

The sampled GPU tail decreased after the shading work, while the median stayed within the
range of the baseline captures. The rendered detail added about 0.6–0.9 MiB of tracked resources
in this route. These GPU queries cover sampled draw intervals. Browser frame percentiles use the
foreground display-paced clock and measure a separate interval.

- [Baseline forest flight](../test-results/landscape-overhaul/baseline/motion/baseline.json)
- [Baseline repeat](../test-results/landscape-overhaul/baseline/motion-repeat/baseline.json)
- [Unoptimized candidate](../test-results/landscape-overhaul/candidate/motion/candidate.json)
- [Final candidate](../test-results/landscape-overhaul/candidate/motion-optimized/candidate.json)
- [Archived benchmark measurements](verification/landscapes-2026-12-25/benchmarks.json)

The loopback descent harness exercised 2, 8 and 16 concurrent clients, with zero overruns in each
12-second candidate sample. An isolated 16-client repeat on the optimized revision measured
29.91 Hz in both runs and mean tick time of 4.60 → 4.82 ms. Maximum tick time was 30.70 → 13.36 ms,
with zero overruns in that pair. Both samples had 47 ms p95 input acknowledgement and 241.8 KiB/s
down per client. RSS was 174.5 → 174.1 MiB and reported CPU was 30.7% → 32.6% of one core. The
authority and test clients ran in the same process, so these results describe a short local load.

## Limits and follow-up

- A cold near-surface start can still show stipple where the coarse globe and initial terrain
  approximate a shoreline differently. Nearby scenery and the spillway now fade with terrain
  coverage. Matching the orbital shoreline to the first resident patches remains the cleanest
  way to remove the cold transition artifact. The close water color can also show the coarse
  bathymetry grid until its finer atlas becomes available.
- Inland water uses the Pelagos drainage cut, datum lake, perched lake and authored outlet as
  representative examples. A general downhill drainage graph and seasonal or changing water
  levels remain future work. The spillway's motion is decorative over the shaped streambed.
- Some low-altitude vegetation silhouettes and repeated features still read as a stylized kit.
  Camera clearance fades can be visible during close passes. More distinct adjacent canopy
  silhouettes and denser ground layers would benefit from a separate GPU and streaming study.
- The optical and weather changes retain the existing bounded cloud volumes and precipitation.
  Per-valley volumetric fog, terrain-driven storm systems and broadly authored waterfall networks
  are outside this pass. Night light comes from the existing sky, city lighting and volcanic
  emission. Dedicated moonlight and bioluminescent vegetation are future work.
- Performance evidence comes from one local Chrome/Metal machine. The allocation figures are
  tracked estimates. Other GPUs, browsers, and internet multiplayer need their own measurements.
