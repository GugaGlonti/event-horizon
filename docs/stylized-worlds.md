# Stylized Worlds

The artistic direction uses rounded crowns and branches, broad grass and stone colors,
warm construction paint and cool shade. Pelagos pairs chartreuse meadows with muted juniper
crowns, cream snow and lavender rock. Serein has teal ground, rose clouds and large lavender
bloomcaps. Cairn uses terracotta sediment and succulent colonies. Rime and Pyra use different
silhouettes and materials as well as color, with blue ice clusters on Rime and charcoal slopes
and warm emission on Pyra.

The meshes, textures, materials and decoration added here are original procedural assets.
The existing spacecraft remain on their bundled asset path. See [CREDITS](../CREDITS.md)
for those assets.

## Architecture and implementation

- **Terrain and streaming.** Western Ridge gains a carved southern pass and two distinct rocky
  spurs. A soft summit bound retains their shape near the relief ceiling. Revision 4 samples
  the same height field for flight contact, body-local navigation, terrain, and orbital
  maps. Authored foundations, pads, orbits and radii keep their existing coordinates.
  On moving approaches the current-eye culling remains conservative, and the selector
  favors visible patches the camera is approaching using a bounded future eye. The six root
  patches, morphs, edge stitching, 384-entry hard cache ceiling and worker queue remain.
- **Materials and ecosystem.** The curated art profiles supply ground, canopy, rock, mineral,
  construction, water, cloud and shade colors. Orbital and close terrain use the same
  cover palette, with restricted variation from each body's authored colors. Close materials
  use broad brush variation, bands on slopes, distinct snow and sand, and modest detail.
  Moisture, slope, elevation, biome and additional seeded clearings determine canopies and
  understory. Wet areas, road ribbons, engineered sites and pad approaches exclude placements.
- **Scenery.** Round deciduous crowns and sculpted evergreen skirts share near and far
  geometry kits. Far crowns use two tangent-sector batches per family, with independent
  bounds. Grass and flowers use thin clustered geometry, while mushrooms, cacti, crystal
  clusters and rounded boulders use shared instanced meshes. Close contact shades use one
  bounded batch and body-local terrain normals. Terrain color carries forest coverage
  beyond the individual tree range. The nearest body streams up to 32 projected cells.
  The kits have at most 3,816 placement slots and 96 shade decals.
- **Sky and water.** Existing optical depth, stellar direction, atmosphere profiles, and
  logarithmic-depth occlusion carry through the pass. Cloud tints vary with the planet.
  Water uses the same shared liquid datum, soft glints, a coastal color and restrained
  shallow foam. No real-time reflection pass was added.
- **Facilities and flight.** Spaceport exteriors use color-trimmed cladding, roof planting
  patterns and rounded low-rise, habitat and hangar shells contained in the existing shape
  bounds. Survey decks use an apron, accent markings and lamps. Local hemisphere light
  coordinates with the planet's terrain and sky. The ship's terrain shadow, takeoff wash
  and existing thrust effects follow normal flight. Nacre retains the softened stellar
  penumbra over its radial banding. The HUD scanlines stay inside the instrument header.

Revision 4 uses multiplayer protocol 23. The client and authority must use matching builds.

## Graphics settings

Open **Esc → Graphics**. High is the default. Ratios are measured against the CSS viewport,
so High at 1920 × 1080 renders at 1920 × 1080. The independent HUD scanline setting
does not change rendering resolution.

| Preset | Internal ratio | Terrain leaves | Cloud layers × samples | Sky samples | Scenery distance |
| ------ | -------------: | -------------: | ---------------------: | ----------: | ---------------: |
| Low    |            72% |             90 |                  1 × 2 |           4 |            550 m |
| Medium |            87% |            114 |                  1 × 3 |           5 |            800 m |
| High   |           100% |            135 |                  2 × 4 |           6 |          1,080 m |
| Ultra  |           150% |            150 |                  2 × 7 |           8 |          1,300 m |

Custom exposes resolution, terrain geometry and materials, vegetation density, scenery
distance, environmental object density, cloud and atmosphere detail, water, shadows and
post and surface effects. The effects setting covers the vignette, cosmetic weather,
surface wash and close ring dust. The four shadow levels use zero, one, two or four terrain atlas samples.
Ground shade decals follow the shadow setting.

Adaptive starts at High, drops a tier after five half-second samples over 19.8 ms, and
recovers a tier after 24 half-second samples below 17.35 ms. It stays between Low and
High. It evaluates active visible flight at a low cadence and does not change a manual preset.

## Author an environment

1. Add a serializable body in the [original](../src/engine/world/systems.ts) or
   [expanded](../src/engine/world/expandedSystems.ts) catalogue. Choose the archetype,
   surface seed and palette, physical ocean datum, atmosphere, and authored terrain
   landmarks as needed. [Archetype defaults](../src/engine/world/planetProfiles.ts) and
   the [celestial authoring guide](celestial-rendering.md) describe their units and constraints.
2. Use a default [art profile](../src/engine/planetary/environmentArt.ts) derived from
   the archetype, or choose `artProfile` from `meadow`, `coast`, `bloom`, `mesa`,
   `glacier`, `ember` and `regolith`. The current profile selects the color family
   and scenery suited to that region. An authored secondary and highlight color
   contribute a constrained tint to the terrain. Set atmosphere and ocean settings
   in the body definition to establish their physical parameters.
3. Set `climate` temperature, moisture, weather and cloud cover for the environment.
   The [surface description](../src/engine/planetary/surfaceDescription.ts) maps that
   climate together with terrain and latitude to continuous cover and biome labels.
   The [scenery sampler](../src/engine/planetary/scenery.ts) uses those values, local
   clearings, and the art profile to select species.
4. Exercise orbit, entry, low flight, shoreline and contact views, plus normal landing,
   before accepting a new body. Keep the shared anchor and lane tests green. Verify
   the look at High and with a lower tier while moving through scenery.

## Reproduce the comparisons

Use the loopback [QA authority](planetary-environment-phase-ii.md#reproduce-the-comparison)
and the existing browser capture runner. The `style` suite visits Pelagos landmarks and
Solara bodies. The `travel` suite includes Nacre, Rime, Pyra, Serein's ecosystem and the
return journey. The `descent` suite tests controls and graphics settings at a smaller
desktop viewport before flying down from 22 km. The hosted renderer still uses normal
flight cameras and input after the initial fixture placement.

For the High performance reference, set `CAPTURE_QUALITY=high` and `CAPTURE_DPR=1`
and run `scripts/capturePlanetaryViews.mjs` with the `benchmark` suite in each
checkout. After the world warms up it captures 60-second foreground intervals at orbit,
forest and during a streaming flight. The report includes average and 1% low FPS,
p50/p95/p99, viewport and observed resource counters. `CAPTURE_BENCHMARK=0` keeps
visual captures separate from timed runs.

## Verification and performance

The Chrome captures used ANGLE Metal on an Apple M2 Pro, High quality, a 1920 × 1080 drawing
buffer and reduced motion. The orbit and forest cases held their camera poses. Streaming
flight began outside the detailed terrain range, placed the pilot in the lowlands, reached
1,843 m/s under normal throttle and then braked. The earlier High selected 150 terrain leaves
and seven cloud samples. The revised High uses 135 leaves and four cloud samples.

| Scene and build                   | Average FPS | 1% low FPS |       p50 / p95 / p99 | Peak draws / triangles |
| --------------------------------- | ----------: | ---------: | --------------------: | ---------------------: |
| Orbit, baseline                   |        60.0 |       59.5 | 16.7 / 16.7 / 16.8 ms |            58 / 79,952 |
| Orbit, Stylized Worlds            |        60.0 |       59.5 | 16.7 / 16.7 / 16.8 ms |            57 / 79,312 |
| Forest, baseline                  |        60.0 |       59.5 | 16.7 / 16.7 / 16.8 ms |           93 / 327,882 |
| Forest, Stylized Worlds           |        60.0 |       55.0 | 16.7 / 16.8 / 16.8 ms |           89 / 292,119 |
| Streaming flight, baseline        |        55.7 |       19.3 | 16.7 / 33.3 / 49.9 ms |           80 / 311,140 |
| Streaming flight, Stylized Worlds |        59.6 |       34.8 | 16.7 / 16.8 / 16.8 ms |           88 / 288,540 |

The warm orbit and forest ran at about 60 FPS. The streaming run averaged 59.6 FPS, with a
34.8 FPS 1% low and a single-run maximum interval of 66.7 ms. The measured trial improved
streaming p95 from 33.3 to 16.8 ms. Worker time sampled up to 2.9 ms, with a peak of
11.45 MiB of tracked planetary allocation, 135 active terrain leaves, 256 cached patches
and zero worker failures during that run. The reference budgets remain 180 draws,
350,000 triangles and 32 MiB tracked planetary allocation. These are presentation intervals
and tracked resources. They do not measure isolated GPU time, driver VRAM or shader compilation.

The 32 paired views include the original Western Ridge and Forest Lowlands, closer meadow and
facility views, Serein's bloomcap ecosystem, and the cloud, ring, star and gas-giant cases.
The browser returned from Solara through Vesper and Aether to Solara. The independent manual-input
run descended from 22 km, entered the cockpit, landed and took off. Low, High, Ultra, Custom
and Adaptive were exercised at a 1024 × 768 desktop viewport, including the custom resolution
control and chart keyboard focus. The displayed capture runs reported no browser errors or warnings.

The current workspace passed `npm run check` with 773 tests in 50 files, including real-server
integration. Coverage includes preserved anchors, rejection of protocol 22, range-limited lead
refinement, deterministic scenery placement, and graphics preset and adaptive transitions.
The production build emitted the existing chunk-size advisory.

The 15-second loopback descent tests used 2, 8 and 16 real clients. All sustained approximately
30 Hz with zero overruns. Input acknowledgement p95 measured 38, 35 and 42 ms. The raw report
includes mean and peak tick times, per-client bandwidth, CPU and RSS.

[Raw capture and authority measurements](benchmarks/stylized-worlds-2026-12-25.json)

## Limits and next milestone

The elevation field represents coastal drainage, inland basins, and a shared liquid
datum. Flowing freshwater and waterfalls require their own governed liquid and
rendering model. Coast foam uses the orbital elevation atlas, so precise surf is
limited by atlas resolution. Clouds use bounded density sampling and light
approximations. Scenery shades are local contact approximations. The cover model
does not simulate ecological succession or climate changes, and settlements are
exterior environments.

The next gameplay milestone can use biome labels and landmark anchors for exploration
contracts and discoveries. The next visual work should focus on higher fidelity at
the land–water boundary and more distinct settled town districts within the shared
building and draw budgets.
