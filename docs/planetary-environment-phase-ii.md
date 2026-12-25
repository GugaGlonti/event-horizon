# Planetary Environment Phase II

This record documents revision 3. See [Stylized Worlds](stylized-worlds.md) for the current pipeline.

## Architecture

Generation revision 3 keeps one body-local, seeded height field from orbit to terrain contact.
Continental shelves and warped ridge belts establish large landforms. Relief-dependent tributary
ridges, impact basins, narrow ravines and small physical noise add regional and local structure.
The existing authored Pelagos region now includes multiple Western Ridge spurs, gullies, lowland
hills, a tidal channel and an inland lake. The height-only path serves collision, surface navigation,
scenery placement, chart and atlas baking, and asynchronous terrain meshes. Engineered city and
survey foundations still override the surrounding relief. Settlement anchors, approach poses,
planet radii and arrival positions are preserved.

Camera-aware cube-sphere subdivision retains the current split until projected error falls
through a merge margin. Parent coverage, patch morphing, coarse-to-fine edge stitching, horizon
and frustum culling, and the two-worker queue continue to handle streaming. The existing atlas
contains lower-resolution samples of the same field for orbital shading and terrain shadows.
Protocol 22 rejects clients with the previous shared surface revision. Restart the authority
and reload the browser together.

Climate, latitude, slope and elevation combine with seeded local moisture variation to produce
forest, taiga, tropical forest, plains, wetland, tundra, alpine, coast, dune, salt, ice, basalt
and regolith regions. Continuous cover fractions drive both orbital color and a triplanar close
material. Stone strata, gravel, snow, ice, wet sediment, vegetation and volcanic emission have
different filtering, relief, tint and roughness responses. Terrain casts approximate distant
shadows from the altitude atlas.

Scenery workers sample the same field and return deterministic instances. Forest clusters respond
to moisture, terrain and clearings. Individual broadleaf and conifer crowns, shrubs, tufts,
deadwood and rock clusters provide scale. A coarse three-dimensional crown kit takes over away
from the ship and the surface shader integrates forest cover into the distant ground. Roads,
engineered ground, pad approaches, steep slopes and liquid exclude scatter. Scenery is decorative
and has no new collision shapes. The nearest body owns at most 32 cells and 3,856 reserved
instance slots. Reduced motion stops cosmetic foliage movement.

Water is evaluated at the analytical shared liquid radius, with tangent-space wave normals,
depth-based color, Fresnel glint and approximate shallow foam. Both water intersections and
cloud condensate now write analytical depth using Three.js r182's logarithmic-depth define.
The obsolete define left the far-side proxy depth in place, which let seabed terrain obscure
nearby water and nearby foreground incorrectly hide clouds. Clouds retain bounded optical
integration through two configurable layers, with separated high and low profiles, coarse weather
coverage and darker interiors. The High preset adds a directional self-shadowing sample. Aerial
perspective reduces close-in haze and retains long-distance extinction. Aircraft cast an analytic
close terrain shadow. Takeoff and final descent can produce a bounded local particle wash on dry
surfaces. Port Helios uses the existing collidable city and station footprint, with more legible
facade and roof materials. Survey landing zones now have deck surfaces, seams, markings and lamps.

Nacre's ring mesh covered the full circumference. The hard angular cut was the planet's umbra
crossing the annulus. Ring illumination now uses the apparent stellar radius for penumbra width
and adds a small reflected-light contribution in the shadow. Radial optical divisions remain.
Star, gas giant, and ring depth handling still uses the shared logarithmic-depth path. Scanlines
apply to selected HUD controls and displays.

## Graphics presets

Use **Esc → Graphics**. Balanced is the default. Presets coordinate terrain, atmospheric
sampling, cloud sampling, terrain shadows, water detail, ring geometry, and scenery density and
distance. The HUD scanline setting is independent.

| Preset   | Terrain leaves | Sky samples | Cloud layers × samples | Terrain shadow taps | Scenery distance | Full tree geometry |
| -------- | -------------: | ----------: | ---------------------: | ------------------: | ---------------: | -----------------: |
| Compact  |             90 |           4 |                  1 × 3 |                   0 |            550 m |               90 m |
| Balanced |            135 |           6 |                  2 × 4 |                   2 |          1,020 m |              165 m |
| High     |            150 |           8 |                  2 × 7 |                   4 |          1,300 m |              220 m |

Scenery distance is a fade horizon. The 32-cell limit controls actual streamed coverage.
Compact omits ring dust and reduces the fine material and water terms. The existing DPR cap
is 1.5. Terrain retains up to 256 patches in routine operation with a hard ceiling of 384.
Terrain and rendering counters are available in the development network diagnostics.

## Author a planetary environment

1. Add a body in [the system catalogue](../src/engine/world/systems.ts) or
   [expanded systems](../src/engine/world/expandedSystems.ts). Use a stable ID, radius in metres,
   valid parent or orbit, and an existing archetype. Choose a distinct surface seed and palette.
2. Start from the [archetype defaults](../src/engine/world/planetProfiles.ts). Set
   `terrain.seed`, `relief`, `frequency`, `octaves`, `patchResolution`, and `maxLevel` for the
   desired heightfield and subdivision. Named `pointsOfInterest` can add a mountain,
   canyon, crater, caldera, fracture or archipelago. Use a named authored settlement anchor
   when a site needs stable coordinates across future revisions.
3. Set `climate.temperature` in kelvin, normalized `moisture` and `cloudCover`, and the weather list,
   period and wind speed. The shared [surface description](../src/engine/planetary/surfaceDescription.ts)
   resolves biome labels and continuous cover from climate, height and slope. Ground palettes
   live by archetype in the same module. Choose `ocean.level` in metres relative to the reference
   radius and a color, or use `ocean: null` for dry worlds.
4. Configure physical atmosphere height, density and scale height, plus optional Rayleigh and
   aerosol coefficients and tint. Leave the atmosphere absent on an airless barren body. Keep
   landing eligibility explicit and validate safe arrival and station approaches with
   `npm run check`.
5. Launch the local QA authority and inspect matched orbit, entry, low-altitude and ground
   views. Include a normal flight descent and takeoff. Turn on the diagnostic counters and
   exercise different graphics presets before adding dense scenery or infrastructure.

## Reproduce the comparison

Use `npm run verify:planetary` with `npm run dev` for manual capture. The QA authority only binds
to loopback. `ridge`, `forest`, `coast`, `orbit`, `city-pad` and `land` select the original references.
`survey` lists additional viewpoints. Use `survey <name>` for their deterministic Pelagos poses,
`view <body-id> <stage> [night]` for catalogue bodies, and `time 30` to reproduce the daylight
conditions before placing a fixture. The browser uses its normal flight cameras and simulation.

The optional capture program uses an existing Playwright installation and desktop Chrome.
It starts the local QA authority from the working directory. Run the same command against
matching baseline and updated checkouts, copying only the QA capture and fixture scripts to the
baseline when comparing new camera positions. Each Vite server needs a matching
`VITE_MULTIPLAYER_URL=ws://127.0.0.1:<QA port>`.

```bash
PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs \
CHROME_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
node scripts/capturePlanetaryViews.mjs http://127.0.0.1:43304 43305 /path/to/captures after all
```

The `surface` and `travel` suites run parts of the matrix. `details` captures the dense cloud-bank pose.
`descent` uses normal controls after
the orbital placement. `benchmark` records 60-second foreground intervals at orbit and forest
and during a streaming flight. `benchmark-forest` and `benchmark-motion` run those cases individually.
Use `CAPTURE_QUALITY=compact` for the Compact profile. `CAPTURE_BENCHMARK=0` excludes timed intervals from screenshot
runs. Run timed captures with exclusive foreground GPU use. Recorded visual bytes estimate owned
allocations and exclude driver overhead. Frame intervals are presentation timings.

## Limits and next milestone

The shared generator approximates carving and sediment placement. The Pelagos lake and tidal
channel intersect the common liquid datum. Sloped freshwater simulation, river flow across
multiple elevations, accumulated erosion, and shore foam from sub-atlas bathymetry remain open.
Clouds approximate volumetric density and self-shadowing. Broad mountain and local spacecraft
shadows are supported. Individual foliage and city props have no new dynamic shadow pass.
Settlement detail remains exterior-only, and rocks and vegetation remain decorative. Visual
coverage is representative rather than exhaustive across all bodies, viewpoints and hardware.

Scenery, terrain textures and the new facility meshes are original procedural geometry and
shading. This phase adds no external assets or runtime dependencies. Existing bundled asset
attribution remains in [CREDITS.md](../CREDITS.md).

The next gameplay milestone can use biome and terrain data for exploration contracts and survey
targets. If planetary rendering receives another focused pass, prioritize true local canopy
shadows, more diverse mature-tree geometry, and higher-resolution near-shore depth for surf.

## Browser verification and measured performance

The matched browser matrix covers Pelagos from full disk to touchdown, the original Western Ridge
and Forest Lowlands views, field-level greenery, the lake and sea, clouds at several altitudes,
Port Helios, and representative views of Lyra, Cairn, Rime, Pyra, Serein, Aureole, Nacre and Solara.
The ring penumbra is visible in the paired Nacre approach. A close lake view still shows stepped
highlights from the inexpensive water optics.

The local multiplayer browser completed Solara → Vesper → Aether → Solara. A separate control run
used V from the 22 km Pelagos orbit pose to approach and land, switched to the cockpit, and took
off with G. The same run exercised all three presets, the HUD scanline toggle, and chart focus
at 1024 × 768. These runs reported zero browser warnings or errors.

The table reports 60-second Chrome frame intervals on an Apple M2 Pro using ANGLE Metal at
1920 × 1080 CSS pixels and DPR 1.5. The baseline uses the same legacy orbit and forest camera
fixtures. Streaming flight started from an uncached forest placement and reached 1,820 m/s
under normal keyboard input before braking.

| Scene                               |  FPS |       p50 / p95 / p99 | Peak draws / triangles |
| ----------------------------------- | ---: | --------------------: | ---------------------: |
| Baseline orbit                      | 60.0 | 16.7 / 16.7 / 16.8 ms |                      — |
| Phase II orbit, Balanced            | 59.9 | 16.7 / 16.7 / 16.8 ms |            57 / 79,312 |
| Baseline forest                     | 59.5 | 16.7 / 16.8 / 16.8 ms |                      — |
| Phase II forest, Balanced           | 56.5 | 16.7 / 16.8 / 49.9 ms |           84 / 277,178 |
| Phase II forest, Compact            | 60.0 | 16.7 / 16.7 / 16.8 ms |           66 / 179,990 |
| Phase II streaming flight, Balanced | 60.0 | 16.7 / 16.7 / 16.8 ms |           70 / 239,382 |

The Balanced forest run exceeded the previous 33.3 ms p99 goal. Compact met the goal in the
same forest fixture. The streaming run peaked at 11.21 MiB tracked planetary allocations,
1,714 scenery instances, 135 active terrain leaves and 256 cached patches. Individual terrain-job
samples peaked at 2 ms in the timed runs. The screenshot matrix peaked at 125 draws and 302,646
triangles across its sampled views. These are local presentation measurements. They do not
measure isolated GPU execution, shader compilation times, or driver memory.

The [raw results](benchmarks/planetary-environment-phase-ii-2026-12-25.json) include frame counts,
draws, triangles, allocation estimates and worker counters. The captures use equivalent game
settings and fixed cameras. The Phase II checkout also included concurrent flight HUD work.

## Authority and CI checks

`npm run check` passed lint, type checking, the production build and 764 tests across 49 files.
The build emitted the existing large-chunk advisory. The suite includes real-server integration,
catalogue anchor preservation, old-protocol rejection, terrain stitches and shared elevation,
placement exclusions and the inland lake datum.

The authority load harness ran 15-second loopback tests on an Apple M2 Pro with Node 22.20.0.
The Colyseus server and its real-client bots shared a process. Bandwidth is per client and counts
binary payloads. RSS covers the whole process. CPU is expressed as a percentage of one logical core.

| Clients | Tick rate |  Mean / max tick | Overruns | Input acknowledgement p95 |         CPU / RSS | Down / up per client |
| ------: | --------: | ---------------: | -------: | ------------------------: | ----------------: | -------------------: |
|       2 |  30.00 Hz | 0.859 / 20.66 ms |        0 |                     36 ms |  6.5% / 171.3 MiB |     52.7 / 4.6 KiB/s |
|       8 |  29.99 Hz |  1.204 / 2.49 ms |        0 |                     37 ms |  8.8% / 181.7 MiB |    133.3 / 4.6 KiB/s |
|      16 |  30.00 Hz |  2.508 / 5.10 ms |        0 |                     35 ms | 15.2% / 185.5 MiB |    241.2 / 4.6 KiB/s |

These short runs cover the descent fixture on one machine.
