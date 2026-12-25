# Milestone 8.9 acceptance

Nine original reference assets were generated, optimized, validated and rendered in the actual game
on Chrome 159 with ANGLE Metal on an Apple M2 Pro. The validation input includes both the raw Blender
export and the optimized production files. This record supplements the
[authoring and tooling guide](asset-pipeline.md).

## Build and visual checks

- The doctor command verified Blender 5.3.1, bpy, Python 3.13.13, NumPy 2.3.4 and Basis Universal
  2.50.0. The bake check produced tangent normal and AO maps from a high-poly selection to a
  UV-mapped target. Re-exporting the editable Peregrine and resizing its two maps to 128px
  validated as a separate build. A fresh scripted generation reproduced the production fighter's
  SHA-256 and rendered an offline Blender preview.
- The showroom loaded one model on entry, inspected all nine assets at LOD0 and LOD2, played the
  gear clip, showed sockets and collision proxies, and captured frames during the automatic LOD
  sweep. It also checked the normal channel under warm lighting. The mixed stress view loaded
  a secondary model with distant LOD and four animated copies. The browser reported no
  unexpected console errors or warnings in these passes.
- In Main flight the Peregrine was visible in the chase view and its authored interior was loaded
  alongside the regular cockpit instruments. The Solara Orbital approach loaded the authored
  beacon at its production URL. A separate Main flight touched down on Pelagos after about
  43 seconds of continuous descent and flew away using the regular takeoff control.
- The gameplay browser suite passed a Port Helios flyover with live city block streaming, docking,
  and a combat practice encounter. The multiplayer browser suite joined Main and a two-pilot
  isolated range, released a departing client, and transferred the remaining pilot to Vesper.
  Eleven real-socket integration tests passed.
- `npm run assets:validate` and `npm run check` passed. The latter ran Biome, 817 tests across
  54 files, strict type checking, and the production build. Vite reported its large-bundle
  advisory. The production browser check launched Main at 1024 × 680 and confirmed that
  phone and tablet emulation get the desktop notice before making flight requests.

### Evidence

- [Peregrine showroom](verification/asset-pipeline-8-9/meridian-peregrine.jpg)
- [Mule showroom](verification/asset-pipeline-8-9/foundry-mule.jpg)
- [Transfer gantry showroom](verification/asset-pipeline-8-9/foundry-transfer.jpg)
- [Gear, socket and collision inspection](verification/asset-pipeline-8-9/gear-and-proxies.jpg)
- [Normal channel](verification/asset-pipeline-8-9/normal-ember.jpg)
- [Peregrine in the Main chase view](verification/asset-pipeline-8-9/main-flight.jpg)
- [Main cockpit](verification/asset-pipeline-8-9/main-cockpit.jpg)
- [Solara Orbital approach](verification/asset-pipeline-8-9/main-approach.jpg)
- [Mixed stress view](verification/asset-pipeline-8-9/mixed-stress.jpg)
- [Optimized stress view](verification/asset-pipeline-8-9/optimized-stress.jpg)
- [Raw export stress view](verification/asset-pipeline-8-9/raw-stress.jpg)

## Matched performance

The browser window was 1920 × 1080 CSS at DPR 1.5. The laboratory panel leaves a
2482 × 1620 asset drawing buffer. Both 60-second foreground captures used 24 instanced
Peregrines at LOD0, with the same camera setup and factory paint. The browser reported no
frames above 33.4 ms. Timing includes local asset reading and decoder startup. The readout
estimates GPU texture payload from transcoded mip data and ordinary RGBA8 mip allocation.

| Metric                             |        Blender export |         Optimized GLB |
| ---------------------------------- | --------------------: | --------------------: |
| GLB transfer bytes                 |             2,329,360 |               663,916 |
| Reduction                          |                     — |                 71.5% |
| Observed fetch and decode          |         12.7 + 4.4 ms |        10.1 + 73.6 ms |
| Texture payload estimate           |             0.667 MiB |             0.167 MiB |
| Renderer texture objects           |                     3 |                     3 |
| Draw calls and submitted triangles |          13 / 245,664 |          13 / 245,664 |
| Sampled JS heap                    |             55.43 MiB |             49.87 MiB |
| Average FPS                        |                 60.00 |                 60.00 |
| Frame p50 / p95 / p99              | 16.7 / 17.5 / 17.8 ms | 16.7 / 17.4 / 17.6 ms |

Disabling instancing in the optimized scene submitted the same triangles in 312 draws. The
Peregrine's three static tiers use 10,236 / 4,776 / 1,212 triangles and 25,479 / 11,819 / 2,734
vertices. The animated rig adds 972 triangles at close range. The Mule uses different geometry
and has 9,328 / 4,840 / 1,952 static triangles. Per-model sizes, geometry, draw counts and browser
checkpoints are in the [measurement data](verification/asset-pipeline-8-9/measurements.json).
These results cover a local loopback download, cold decoder work and a display-paced sample
on one device.

## Incomplete requirements and deliberate limits

- The Peregrine and Port Beacon are installed in Main. The Mule, station kit, other buildings,
  equipment and vegetation remain laboratory assets. Station, terrain, tree placement and city
  generation continue using the existing gameplay systems. The 12–16 flyable fleet, ship
  selection, equipment ownership and customization persistence belong to Milestone 9.
- The existing five-metre sweep and landing clearance are still authoritative, so gear motion
  follows touchdown and lift without wheel contact simulation. The generic authored proxy
  format supports spheres and compound boxes. Convex and mesh proxy authoring helpers exist,
  but convex or triangle-mesh collision, equipment hitboxes, and authoritative hangar door
  interlocks are unfinished. The laboratory door clip is for inspection.
- Engine exhaust uses authored sockets. Projectile origins and hardpoints are validated
  metadata. Existing combat still uses its shared weapon-origin rules. Changing those rules
  requires gameplay and multiplayer design work.
- Mechanical clips were exercised. An authored skinned character or mechanism with a skeletal
  animation was outside this reference set. The shared glTF path can clone a skinned model,
  but no skeletal asset has gone through visual acceptance.
- The reference textures use UV packing, generated finish maps and opaque canopy glass.
  The selected-to-active bake was checked with a separate fixture. Delivering dedicated
  high-poly bake sets, authored opacity maps and a general-purpose atlas packer for every
  reference asset remains incomplete. The optional KTX Software package was unavailable.
- Authored tiers stream as a compact group inside each GLB. The loader cancels unneeded fetches
  and evicts unused assets, and the station preloads its lights within the approach radius.
  Separate late-loaded LOD files, an application-wide priority scheduler and impostors
  are unfinished. Stress supports two distinct assets at a time and lighting intensity
  presets. A general scene mix with configurable numbers of independent lights is unfinished.
- Separate GPU upload timing and peak process/GPU memory were not isolated from renderer
  startup; the report provides frame timings, sampled JS heap and estimated texture payload.
  Windows, Linux, other GPUs and internet multiplayer were not verified.
