# Milestone 9.5 · Planetary landscapes and ecosystems

Pelagos links the Western Ridge, Silverglass Tarn, Silverfall, Silver Run and Southreach Estuary.
The flight path follows alpine rock and snow into woodland, then crosses the coastal lowlands.
Thalassa's island chain, Cairn's sandstone cuts, Rime's glacial walls, Pyra's breached caldera
and Serein's alien woodland use the same planetary renderer and authority.

The art pass draws on the low mist, layered silhouettes and reflective water of
[Sakura River Valley](https://valley.mengto.here.now/). The live scene and
[Meng To's showcase](https://x.com/MengTo/status/2102760783344189761/video/1) informed the treatment
of light and depth around Silver Run and Silverglass Tarn.

See the [revision 7 flight record](#revision-7-flight-record) and the subsequent
[9.5.1 aerial landscape comparisons](milestone-9.5.1.md).

## Initial findings

- Western Ridge's near-surface material repeated high-contrast elevation bands. Warm aerial
  scattering reduced the separation between rock faces, snow and the valley behind them.
- Silverglass used a nearly round depth profile. Its visible outflow ended above an independent
  coastal terrain depression. The low-resolution orbital map also supplied ocean depth during
  close flight, where the atlas footprint could show in shallow-water color.
- Local vegetation already had deterministic cell ownership and parent coverage. The streaming
  horizon was short at boost speeds, and the same few procedural silhouettes represented large
  populations. Terrain workers received new clones of the same body, which rebuilt their
  foundation and hydrology caches on each job.
- The project already had cube-sphere morphing and stitching, a two-worker queue, a floating
  origin, phase-aware frame capture, existing Test Realms and a Blender asset pipeline.

## Geography and water

`naturalTerrainHeight` still defines the entire solid world. Pelagos keeps its 1,400 m background
relief, with headroom to 2,350 m in the reference region. Ridge spurs, cirques, folded rock faces
and erosion channels use bounded, seeded functions. Narrow releases open the caldera rim and
distinct uplift lobes form the Thalassa archipelago. Glacier floors have shoulders and fracture
bands. Terrain scale and system orbits retain the existing gameplay dimensions.

Silverglass has an elliptical, scalloped cross-section. The CPU terrain cut and lake shader use
the same profile at the waterline. The named Silver Run route connects the spillway and estuary.
A cached spline determines the plan view while each reach descends between authored elevations.
The bed and benches use the channel width and distance to that spline. The renderer follows the
same knots and the chart draws the same route. Coastal water gradually blends depth from the
orbital atlas into a signed depth representation with 0.125 m precision in
the local footprint. The depth map is 128 × 128 over 7.8 km. Atlas strips, local water, the
spillway and the river are part of the production scene.

Use `terrainHeight` for solid ground, `waterLevel` for the liquid datum and `surfaceHeight` for
clearance that includes either. The authority samples these in body-local double precision.
Pilot clearance, landing rules, the chart and CPU terrain data agree on water coverage.
Rendered water waves, sediment grain and surface-normal detail are presentation.

## Biomes, cultivation and cities

Latitude, altitude, slope, drainage, coastal moisture and riparian moisture produce the
surface mix. Elevation changes the division between meadow, rock and persistent snow.
Each art profile defines mineral and vegetation tones. Continuous cover fractions, rather
than the map's discrete biome label, drive terrain shading. The colony and city foundations
retain their authored anchors. The green pockets inside developed settlements use clearance
from the shared building collision boxes, streets and approach apron. Cosmetic vegetation
can occupy these marked pockets and cultivation continues in suitable parcels outside town.

## Environmental assets

The original Blender modules in `assets-source/ecosystems.py` include Western Ridge Fir,
River Alder, Copper Hornbeam, Reef Palm, Lantern Bloom, Willow Scrub, Ridge Fescue,
Ridge Flowers, Fallen Alder, Moraine Boulders, Red Scree and Blue Seracs. The world also
uses the existing Basalt Column Outcrop. The assets have applied transforms, ground pivots,
UVs, authored PBR finishes and three validated mesh levels. The runtime consolidates the
instanced families by carrying linear color, roughness and emission into vertex data.
Plant growth and stone surfaces use the original sources and project asset licensing.

The 256 × 256 terrain brush packs relief, pigment, roughness and fine height into a linear
texture. Its reproducible Blender source, editable file, manifest and mipmapped UASTC KTX2
are included. Terrain triplanar projections use the actual slope normal and stable texture
gradients. The brush blends in after decoding, with a procedural brush available during
loading or GPU-format fallback. Distance and graphics settings control micro-normal strength.

## Streaming and rendering

Cube-sphere terrain keeps parent coverage until all children are resident. A fully obscured
terrain set can take complete quartets without spending time morphing invisible geometry.
Close entry waits for a bounded amount of local coverage before the globe blend. Once terrain is
visible, the normal seam stitching, sibling geomorphing and reversible merges apply. The
flight-motion lead ranks upcoming patches while the current camera view still constrains detail.

Vegetation keeps the fixed local grid, stable candidate identities and regional sampling.
The streaming corridor uses actual velocity, camera aim, descent and recent worker latency.
Two asset decodes per active biome feed the shared renderer lease. Meadow and orchard use a
relightable Blender canopy that gives way to local meshes by projected size. Other trees and
the download fallback retain the sparse regional meshes and sliced silhouettes. The broad
footprint at altitude is painted from the same forest field. A margin wider than the camera frustum lets instance coverage taper outside the
view. Instance transforms and road exclusions reuse cached data. Graphics presets affect
detail and admission while the underlying positions and species remain seeded.

The active system owns two workers. Terrain uses 150 leaves or fewer, retains a target of
256 patches and caps the cache at 384. Scenery uses up to 32 wanted cells, 32 cached cells per
tier, seven jobs and a ceiling of 4,096 full mesh instances. The additional compact crown tier
has a separate bound described below. The local coastal stage has one strip in flight,
one pending map and at most two published maps. At 32 KiB per map it fits the incremental
planetary budget alongside the other textures. The tracked GPU allocation reference is 32 MiB,
with 180 draws and 350,000 rendered triangles as scene targets. Dense scenes may cross the
reference triangle count even when the frame-time target holds.

The atmosphere uses radial optical depth and less near-field aerosol in temperate air.
Cloud fronts and their terrain shadows sample body coordinates, climate and explicit world
time. Rain, snowfall, ash and dust still use shared weather and the existing bounded
particle presenters. Coastal water uses filtered cross waves, Fresnel sky color, sun glints
and shallow foam. No atmospheric or water pass becomes a simulation dependency.

## Authoring

1. Choose a catalogue seed, body archetype and art profile. Use the existing terrain
   and climate interfaces when adding a location. Use explicit settlement, landing or
   landmark anchors when gameplay destinations need stable coordinates.
2. Register a lake on a landmark with its level, radius, depth and optional aspect,
   bearing and outlet. A named river uses descending geographic waypoints with physical
   widths. Run catalogue validation and inspect both the chart and a low-altitude approach.
3. Generate an environment asset with `npm run assets:generate -- <id> --blend`.
   Add a family assignment in `sceneryModels.ts` when the placement rules should use it.
   Keep the ground pivot aligned and verify the silhouettes and materials at all tiers.
   Choose a collision shape when the object affects gameplay.
4. Rebuild the packed map with `npm run assets:terrain-brush -- --blend`. Rebuild the woodland
   views with `npm run assets:canopy-atlas -- --blend` after alder or fir changes. Preserve the
   generated hash and editable source. Run `npm run assets:validate`.
5. Add a named Test Realm approach near the change, then use an ordinary flight route
   to check the low, middle and orbit representations. Record the graphics settings
   and browser metadata with the equivalent baseline.

## Tools and asset storage

The existing npm lockfile, Blender 5.3.1 with Python 3.13.13 and NumPy 2.3.4, Basis Universal
2.50, glTF Transform and Meshopt were sufficient for this milestone. Original geometry,
editable Blender scenes, recipes and optimized production assets are versioned with the
existing asset strategy. Intermediates are reproducible under `.asset-work`. Player builds
consume the checked-in assets and Browser WebGL decoders.

## Test routes

The existing Planetary Laboratory groups terrain and atmospheric approaches, canopy, water
and geology, and showcase views. Western Ridge Overlook, Silver Run, Barrier Islands and
Glacial Headwall are new starts. The Capital & Weather Laboratory retains the day, dawn,
dusk, night and weather comparisons. The Spacecraft & Shipyard Laboratory adds a Peregrine
boost traverse and a Harrow run through the Port Helios streaming and ambient traffic workload.
Each uses production scene composition and normal keyboard flight. The Laboratory can vary
flight FOV and show terrain, biome, canopy and bounds overlays. The graphics panel supplies
independent settings for vegetation, water, lighting, clouds, shadows and streaming.

## Limits

- Large-scale terrain uses seeded analytic geology and bounded regional recipes. General
  hydraulic simulation, automatic world-wide drainage, seasonal water changes and erosion
  history remain incomplete.
- The river and lake are authored reference hydrology. The shoreline shader uses sampled
  depth and approximate optics. The game has no planar reflection pass or water-body physics.
- The asset collection covers representative foliage and props. Fully independent botanical
  populations and authored variations for every planet remain incomplete.
- Cloud fronts, weather particles and optical scattering cover the principal regimes.
  Mountain-scale storm formation, terrain-following volumetric fog and dedicated moonlight
  remain incomplete.
- City green pockets are decorative within the existing layouts. New procedural residential
  outskirts, ports and industrial zoning are outside the verified implementation.
- Combat encounter staging remains orbital. The low-altitude combined workload uses regular
  weapons, traffic and city rendering without staged atmospheric patrols.

## Stage handover · 2026-12-25

The flight stage adds Sublight autopilot to the Navigation instrument. The first Tab
locks the contact in the reticle or locks a launch waypoint. The next Tab engages autopilot. A contact
selected on a chart is already locked. The radar and target readout show the autopilot
action and state, while green gates show the programmed route in the flight view. Steering,
strafing and manual lift disengage immediately and preserve the target. W, S, their double taps
and Shift adjust cruise speed. A target change, mode change, pause or focus loss releases
autopilot. It steers toward a stand-off point, a station approach or a waypoint above a surface
site. The pilot controls throttle and braking, and autopilot releases steering on arrival.
Docking and landing remain separate pilot actions. A locked departure waypoint uses the
existing clearance and hyperspace handoff when the ship reaches the clear departure lane.

### Architecture carried forward

- `engine/navigation/Autopilot.ts` owns the bounded route, hazard checks, detours and moving
  destination tracking. The shared Sublight controller integrates steering guidance, fuel, gravity
  and acceleration through the normal collisions. Visual gates use logical positions rebased
  through the active render origin.
- Protocol 29 carries a contact or departure ID and the request revision. The server derives the
  actual path from its own world and ship pose, revokes cancelled requests and reports the
  route to its pilot. Prediction keeps resolved steering guidance for replay.
  Existing travel authorization and the destination first-frame gate handle the jump.
- The planetary work in this checkout already includes the Pelagos ridge-to-estuary route, shared
  water and terrain queries, authored ecosystem meshes, terrain brush, canopy representations,
  coastal depth and laboratory routes described above. All source, Blender and generated asset
  changes are present in the working tree for continuation.

### Navigation verification

- The production build and Biome checks for all files changed by the autopilot stage passed.
  The targeted flight suite passed 94 tests. The real-server integration suite passed 14 tests.
  Chrome verified the Navigation action, steering override and route display at 1366 × 768 and
  1000 × 700. The Transition Range browser suite completed Solara → Vesper → Aether → Solara
  and exercised destination preparation failure. The autopilot waypoint integration test flew
  through arrival in Vesper without another confirmation. The fixture-assisted multiplayer
  browser check uses two Tab presses, samples the authority's waypoint route, and applies
  pilot throttle before verifying that the same pilot resumes flight in Vesper. Run the check with the
  [browser QA instructions](../playtesting/README.md#multiplayer-isolation).
- The later landscape handover records the resolution of the planetary fixture, hysteresis,
  low-altitude flight, lint and superseded asset issues found at this navigation checkpoint.
- The table records the five-second local station Combat smoke runs with the v29 build on Apple
  M2 Pro and Node 22.20.0. Server and bots shared a process. These runs exercised the normal
  transport at 2, 8 and 16 clients. Sustained concurrent autopilot planning remains unmeasured.

| Clients | Authority Hz | Mean / max tick ms | Down / up KiB/s per client | p95 input ack ms | CPU % of one core | RSS MiB | Overruns |
| ------: | -----------: | -----------------: | -------------------------: | ---------------: | ----------------: | ------: | -------: |
|       2 |        30.00 |       2.71 / 34.97 |                103.3 / 5.4 |               45 |              13.0 |   162.9 |        1 |
|       8 |        29.79 |       5.23 / 36.43 |                351.6 / 5.4 |               56 |              24.5 |   160.5 |        1 |
|      16 |        30.00 |      10.13 / 17.14 |                734.9 / 5.5 |               59 |              52.4 |   182.5 |        0 |

### Remaining Milestone 9.5 objectives

1. Apply the queued artistic direction to the existing landscape and ecosystem work. Check the
   terrain silhouettes, slope materials, canopy shapes, water transitions and atmospheric depth
   across Pelagos and the representative Thalassa, Cairn, Rime, Pyra and Serein views.
2. Run the normal-flight ridge-to-estuary and boost routes plus the Port Helios combined workload.
   Inspect water level, terrain contact, LOD transitions, canopy coverage, landmarks and fixed
   settlement anchors in close flight, orbit and on the charts.
3. Capture comparable foreground frame intervals at 1920 × 1080 CSS and DPR 1.5. Record cold
   and warm runs, worker time and cache peaks, and compare with the 180-draw, 350,000-triangle
   and 32 MiB tracked planetary allocation references.

## Landscape handover · 2026-12-25

The current checkpoint adds the first painterly pass on Pelagos. Two low mist volumes shape
Silver Run and Silverglass. Terrain, water, sky and instanced vegetation use the same local
mist field. The short terrain-reflection samples use the existing coastal and orbital maps
and blend into sky reflection with distance. Wet bank shading comes from shared drainage and
coast queries. Revised tree crowns, sliced canopy silhouettes and view-aware instance admission
address coverage and cost together. This stage preserves the original Event Horizon terrain,
spacecraft and settlements as the sources for the scene.

### Verified checkpoint

- The final shared checkout passed Biome, 843 tests in 60 files, TypeScript and the production
  build. The build retained the existing large-chunk advisory.
  The 31 planetary failures from the earlier Navigation checkpoint are resolved. The scaled
  marker fixture omits full-scale rivers, the clear low-altitude acceleration fixture flies
  toward the southern approach, and projected error uses background relief for hysteresis.
- Asset validation accepted all 34 GLBs and the terrain brush. The existing embedded KTX2 MIME
  and enum warnings remain. Superseded hashes from this art pass have been pruned.
- Chrome completed the earlier 29-check landscape replay, terrain handoff, descent, context-loss
  and three-browser network checks. The latest browser checkpoint flew Silver Run in the Mist,
  Thalassa's barrier islands, and Port Helios in the Cinder Harrow. It recorded three Port
  Helios couriers, up to two resident coast maps, and 87,408 bytes of decoded terrain brush mips.
  A fresh Vite process after the reticle changes passed all three Silver Run flight checks.
- The Main replay now recognizes the paid shipyard berth label and undocks before departure.
  It completed orbital docking and undocking, local flight with camera and chart changes,
  combat, and jumps from Solara through Vesper, Aether, Nivalis and Meridian. The last
  recorded completed jump was at 239 seconds. The endurance run stopped for this handover.

The timed windows below used Chrome on an Apple M2 Pro at 1,920 × 1,080 CSS and DPR 1.5.
They compare the immutable Milestone 9 baseline with an intermediate build before the final
mist, reflection and canopy admission changes.

| Route                            | Baseline FPS | Baseline p95 / p99 ms | Iteration FPS | Iteration p95 / p99 ms |
| -------------------------------- | -----------: | --------------------: | ------------: | ---------------------: |
| Pelagos atmospheric entry        |        52.37 |           36.9 / 52.9 |         60.00 |            17.4 / 17.6 |
| Forest corridor                  |        59.99 |           17.4 / 17.7 |         59.98 |            17.4 / 17.9 |
| Silverglass flyover              |        56.32 |           28.1 / 43.1 |         59.30 |            25.3 / 31.5 |
| Western Ridge boundary reversals |        60.00 |           17.4 / 17.7 |         60.00 |            17.5 / 17.7 |

Peak triangles in the intermediate forest run rose from 345,703 to 544,236. The later
checkpoint uses cheaper undergrowth levels, distant canopy silhouettes and view-aware
admission. Repeat the matched forest and low-water runs against the 350,000 triangle reference.
The baseline keyboard boost route reached 2,843 m/s at 57.55 FPS with p95/p99 frame times of
23.9/36.1 ms. The closing comparison crossed concurrent reticle edits on the running Vite
server and logged a missing session method. Discard its timing results and rerun from a fresh,
fixed checkout.

### Visual evidence

| View             | Paired baseline                                                         | Paired intermediate build                                                 |
| ---------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Western Ridge    | [Baseline](../verification/milestone-9.5/alpine-spine-baseline.jpg)     | [Iteration](../verification/milestone-9.5/alpine-spine-iteration.jpg)     |
| Forest corridor  | [Baseline](../verification/milestone-9.5/forest-corridor-baseline.jpg)  | [Iteration](../verification/milestone-9.5/forest-corridor-iteration.jpg)  |
| Silverglass Tarn | [Baseline](../verification/milestone-9.5/silverglass-lake-baseline.jpg) | [Iteration](../verification/milestone-9.5/silverglass-lake-iteration.jpg) |

The paired frames use the same scenario, chase camera, 1,366 × 768 viewport, DPR 1 and
default graphics. Height changes shift starts measured above ground. The
[Silver Run](../verification/milestone-9.5/river-mist-checkpoint.jpg),
[Thalassa](../verification/milestone-9.5/barrier-islands-checkpoint.jpg) and
[Port Helios](../verification/milestone-9.5/planetary-stress-checkpoint.jpg) frames record the
later checkpoint. Raw run logs and route samples are under `test-results/milestone-9.5`.
The landscape implementation and verification stage took about 66 minutes.

### Earlier handover priorities

1. Refine the Pelagos reference landscape against the queued art direction. The low Silver Run
   start exposes steep, angular channel walls and some cold transition stipple. The lakeside
   and slow woodland approaches need the next visual iteration with near foliage, water and
   distant terrain in the same frame. Capture equivalent fixed-camera frames and moving
   approaches under matching settings.
2. Profile the cold mist, reflection and shader setup and repeat matched forest, shore and city
   runs. The first short interceptor probe reached 2,490 m/s. The course now waits longer for
   verified boost speed on the Peregrine. Sustained GPU pass timings and resource measurements
   during repeated low-altitude approaches remain open.
3. Finish the long Main flight and further production fleet descents, takeoffs and docking.
   Repeat the two-client coastal or river approach on matching client and authority builds.
   The earlier multiplayer replay predates the last optical changes.
4. Generalize the final visual decisions across Thalassa, Cairn, Rime, Pyra, Serein and the
   airless moons. Reuse the terrain recipes, asset tools and laboratories in this checkout.
   The lighting and terrain variations, urban outskirts and atmospheric encounters listed
   under Limits remain open.

## Revision 7 flight record

This pass focused on Pelagos. In the inherited build Silver Run looked like a narrow trench
with sawtooth walls, regular green ripples and isolated trees. The reference scene's important
qualities were a layered horizon, light filtering through uneven stands, broken reflections
and a populated shore. The game keeps its own landscape, ship, simulation and HUD. All the
images below come from Event Horizon. No external models or textures were taken from the demo.

### What changed

- **Watershed.** The shared spline now modulates its width between catalogue nodes. Bounded
  reaches accelerate closest-point searches. Distance along the watercourse protects the
  head of the valley. The bed opens onto low silt shelves, terraces and asymmetric foothills.
  The lake apron smooths the exposed descent. The survey measured 361 m at the bed of Alder
  Bend, 370 m at the water, roughly 373 m on both banks 100 m east and west, then 391–394 m
  at 200 m. The revised terrain and liquid queries run on both sides of protocol 30.
- **Water and air.** Local bank vectors drive approximate reflected tree heights. Advected
  noise breaks up the wave fronts. Lake, sea and river share terrain reflection sampling.
  The mist integrates the clipped density profile along each ray. A common R8 volume supplies
  filtered noise to the moving cloud layers and the sky shadows on globe and terrain. Low
  frequency attenuation, mist and ground visibility now interpolate across terrain vertices.
  These optimizations trade fine shadow resolution for lower pixel cost.
- **Foliage.** Blender generates new fir and alder growth and two baked views per species.
  The canopy KTX2 is 37,133 bytes including nine mip levels. The original seed and local
  11 × 11 placement grid carry through every tree tier. Each 4 × 4 region has at most
  1,936 packed records. At most 32 regional entries can overlap during streaming, giving a
  hard ceiling of 61,952 records, separate from the 4,096 full mesh instances. Each record
  supplies two crown and two projected shadow triangles. Fully hidden cards and distant
  shadows are rejected before rasterization. The terrain carries canopy relief past that
  range. A descending pilot gets one second of additional prefetch lead.
- **Riverbank plants.** Narrow clumps use an independent local grid, with at most 80 extra
  plants per eligible cell inside the existing mesh budgets. The Blender fescue uses nested
  blade groups at 756, 225 and 48 triangles. Updated flowers have a smaller footprint.
  Daylight adds a transmission term to green foliage. The ground cover remains cosmetic.
- **Ownership.** The same seven-job scenery queue transfers tree records and sparse fallback
  data together. The local mesh consumes the matching card's dither interval only after
  admission. Each stand uses one draw, releases its estimate on eviction, and shares the
  decoded atlas. The system owns and disposes its cloud texture. See the
  [implementation notes](../architecture.md) and [bake commands](../asset-pipeline.md#woodland-canopy).

### Measurement method

The data below comes from development builds in Chrome 159 on Apple M2 Pro, ANGLE Metal,
1,920 × 1,080 CSS pixels, DPR 1.5, High, 12 seconds warm-up and 60 foreground seconds.
Routes use the normal flight controls, with `BENCH_ROUTE=authored` except for
`forest-fast` using `boost`. The two Silver Run builds use the same seed, chase start and
input sequence. Their later paths differ because the ground itself changed. Each row is
one run. Other work in the shared checkout and machine load can influence timing.

The first denser forest build fell to 40.24 FPS on Silver Run despite fewer triangles.
A short diagnostic with selected draw groups omitted pointed to terrain pixel cost.
Moving broad atmospheric terms off the fragment path brought it back to 52.85 FPS.
Subsequent passes shared cloud noise, moved terrain shadow sampling to the vertex stage,
filtered the distant canopy and reduced off-range work. Per-draw timer queries perturbed
frame pacing, so these results use browser frame intervals, without GPU time attribution.

| Flight                       |   FPS | p50 ms | p95 ms | p99 ms | 1% low FPS | >33.4 ms | Draws | Triangles | GPU MiB | Heap MiB | Missing |
| ---------------------------- | ----: | -----: | -----: | -----: | ---------: | -------: | ----: | --------: | ------: | -------: | ------: |
| Silver Run, inherited        | 54.24 |   16.7 |   35.2 |   37.6 |      24.11 |      270 |   143 |   499,466 |   11.94 |    113.7 |       3 |
| Silver Run, first tuned pass | 59.29 |   16.7 |   17.7 |   27.1 |      31.34 |       11 |   154 |   349,596 |   14.56 |    133.6 |       3 |
| Silver Run, final            | 59.89 |   16.7 |   17.6 |   21.4 |       38.5 |        3 |   155 |   320,694 |   14.46 |    117.4 |       3 |
| Forest boost                 | 56.41 |   16.7 |   25.5 |   37.2 |      21.01 |       60 |    96 |   142,728 |   14.88 |    110.0 |       5 |
| Entry to touchdown           |    60 |   16.7 |   17.4 |   17.6 |      55.11 |        0 |   109 |   122,692 |   13.71 |     84.7 |      10 |
| Forest, first tuned pass     |    60 |   16.7 |   17.5 |   17.7 |      50.86 |        0 |   147 |   335,122 |   14.27 |    143.1 |       4 |
| Forest, final                | 59.97 |   16.7 |   17.7 |   22.1 |      43.39 |        0 |   148 |   301,602 |   14.34 |    141.6 |       4 |
| Silverglass                  | 59.84 |   16.7 |   17.5 |   19.6 |      38.63 |        9 |   124 |   292,082 |   14.15 |    140.3 |       2 |

[Recorded route metrics and settings](../verification/milestone-9.5/revision-7-flights.json)
include both tuning and closing runs. Draws, triangles and tracked incremental planetary GPU
allocations are peaks. Heap is a single browser reading at the end of each run. Missing
counts requested scenery tiles without positive coverage at the busiest sampled instant,
including lookahead. Ground and biome coverage remain available. Full mesh and compact crown
populations are separate in the capture. Silver Run peaked at 26,171 resident crown records.
The boost flight reached 2,845 m/s briefly. Its 56.41 FPS and p95 of 25.5 ms trail the
historical Milestone 9 result of 57.55 FPS and 23.9 ms. This route remains a pacing target.

The closing river and forest runs include the revised fescue, bank scatter, backlighting
and later mesh upgrade. Boost, entry and lake were measured before that last detail pass.
Silver Run scenario readiness took 878 ms in the inherited run, 1,877 ms in the first
tuned run and 874 ms in the closing run. Warm frame statistics do not cover cold load.
The reference machine is one desktop configuration. These timings do not establish a
universal frame-rate or leak guarantee.

### Matched views

The early frames use the same keyboard course, Kestrel chase camera, 1,366 × 768 desktop
viewport, DPR 1 and High. The harness waits for six terrain patches, then 1.1 seconds.
Settled frames allow four more seconds so cold streaming can be distinguished from material
and shape choices. These screenshots use the production renderer with the flight HUD visible.

| Chase view      | Before                                                                   | Revision 7, early                                                   | Revision 7, settled                                                     |
| --------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Silver Run      | [Inherited](../verification/milestone-9.5/river-mist-inherited.jpg)      | [Early](../verification/milestone-9.5/river-mist-r7-start.jpg)      | [Settled](../verification/milestone-9.5/river-mist-r7-settled.jpg)      |
| Forest Corridor | [Inherited](../verification/milestone-9.5/forest-corridor-inherited.jpg) | [Early](../verification/milestone-9.5/forest-corridor-r7-start.jpg) | [Settled](../verification/milestone-9.5/forest-corridor-r7-settled.jpg) |

[Alder Bend](../verification/milestone-9.5/alder-bend-r7-settled.jpg) shows bank vegetation,
ripples and reflected foliage from 23 m above the water.
[Western Ridge Overlook](../verification/milestone-9.5/western-overlook-r7-settled.jpg) uses
the course's narrower 47° field of view to inspect filtered woodland at altitude.

### Local authority and transport

The QA-only river fixture places pilots at 92 m above the local surface. It invokes the
shared `surfaceHeight` function and sends no developer coordinates through the player
protocol. Run `LOAD_SCENARIO=river LOAD_SECONDS=10 npm run test:load -- 2 8 16`.
The [load report](../verification/milestone-9.5/revision-7-network.json) includes the complete
binary message, JSON diagnostic and memory measurements.

| Clients |    Hz | Mean / max tick, ms | Overruns | Down / up KiB/s per client | p95 input ack, ms | CPU % of one core | RSS MiB |
| ------: | ----: | ------------------: | -------: | -------------------------: | ----------------: | ----------------: | ------: |
|       2 | 30.00 |        2.57 / 18.79 |        0 |                 97.6 / 5.5 |                39 |              13.5 |   165.3 |
|       8 | 29.99 |        6.73 / 12.33 |        0 |                321.7 / 5.5 |                47 |              27.8 |   175.0 |
|      16 | 29.97 |       13.17 / 22.31 |        0 |                618.9 / 5.5 |                58 |              54.9 |   187.1 |

These are ten-second loopback samples with no injected latency. The server and bot clients
shared a Node process while separate browsers exercised the visual routes. Transport data
excludes WebSocket and TCP headers. Use a longer isolated run with realistic latency and
traffic before making capacity decisions.

### Verification and remaining work

- `npm run assets:doctor` executed Blender 5.3.1 headlessly with bpy, Python 3.13.13 and
  NumPy 2.3.4. Basis Universal 2.50 worked. ImageMagick was absent and the optional FFmpeg
  binary could not load `libx265.215.dylib`. Neither is needed for these recipes.
- Regenerated the twelve ecosystem recipes, then repeated the fescue optimization and
  canopy bake. The second canopy output had the same content hash. `npm run assets:validate`
  accepted 34 GLBs and both packed textures with the existing embedded KTX2 validator warnings.
  No dependency or lockfile change was required. The editable sources are under
  `assets-source/editable/`.
- Biome, TypeScript, `git diff --check` and the separate production build passed. Vite still
  advises splitting large chunks. The two focused watershed and streaming suites passed all
  14 tests. They exercise the lake and valley samples, bank placement and exclusion, packed
  identity, GLB handoff, eviction and allocation release.
- `npm run check` stopped after Vitest with 857 passed and five failures, all in
  `tests/hyperdriveAssets.test.ts`. Turbine, boost, jets, engage and release exceed the
  absolute mean sample limit of 0.0001. An isolated archive of commit `9bc4acb` containing
  only the test and audio directories reproduced all five failures. The audio change
  `3dac60a` and survey-map commits landed independently during this pass. The audio files
  and thresholds were left alone. Browser data is from a shared working tree.
- Blocking the canopy KTX2 in an isolated browser probe retained 1,244 regional instances,
  zero packed crowns and 135 terrain patches at Silver Run. The two 22 km keyboard descents
  both reached Pelagos Survey Base with zero worker failures, including the scenario reset.
  A pad-level inspection still shows an abrupt engineered slope and a broad empty apron.
- The Production Asset Laboratory quick sweep rendered all 34 entries at LOD0 and LOD2.
  The fir dropped from 4,392 to 72 triangles, the alder from 6,958 to 272 and the fescue
  from 756 to 48. The laboratory console recorded no errors or warnings.
- Main Universe completed a normal keyboard descent, attitude correction and touchdown
  in 43.15 seconds, followed by takeoff. The seven-start course passed 16 recorded checks
  without browser errors or warnings. The Kestrel flew Western Ridge, Forest Corridor,
  Silver Run and Alder Bend. The Harrow passed Port Helios with three nearby couriers and
  exercised Combat. The Peregrine reached 2,838 m/s. These were short control replays.
  The low Silver Run route grazed terrain and the Kestrel took minor damage.
- Two browser clients joined the same local Solara authority and used the QA river start.
  High reported 91.972 m clearance with 132 patches. Low reported 91.953 m with 90 patches.
  The two pilots were offset by 80 m. This checks separate surface clients at the river,
  without claiming a continuous network descent or a remote internet test.
- The Lyra ↔ Pelagos terrain handoff suite passed all four checks. In seven alternating
  scenario loads, four settled Silver Run visits each reported 145 geometries, 16 textures
  and 11.27 MiB of tracked planetary allocations. Three Forest Corridor visits each reported
  150 geometries, 18 textures and 11.38 MiB. All seven reported 135 terrain patches and zero
  worker failures. This is a short resource-count check. Longer heap and GPU traces are open.

### Next visual priorities

1. Inspect moving crown-to-mesh transitions on oblique approaches and in strong backlight.
   Camera-facing views still differ from the actual mesh at close range. At altitude the
   filtered woodland can look repetitive. The two-angle bake also approximates the orchard
   hornbeam with an alder profile. Deep banks, stone shapes, shore variation and distant
   skyline vegetation need another art pass before extending the look to all biomes.
2. Keep the 60-second controls reproducible. Profile the boost route and the cold ascent
   around dense settlements, then repeat at dusk and under weather. The reference flights
   do not establish continuous 60 FPS for every camera. Reflections estimate the skyline
   and tree belt, so individual trees and spacecraft can differ from their reflections.
3. Continue the longer Main Universe flight, fleet descents, docking and adverse-weather
   approaches. The Harrow cockpit console obscured much of the forward view in the short
   city run. Review its camera separately. The broader geography, ecosystem, city and
   atmospheric combat objectives in [Limits](#limits) remain open.

Reproduction commands are in the [playtesting guide](../playtesting/README.md#silver-run-verification).
Raw local captures and logs are under `test-results/milestone-9.5/astra/`. The comparison
frames and compact reports linked here are the portable evidence.
