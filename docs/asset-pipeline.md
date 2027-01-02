# Milestone 8.9 — Professional 3D assets

Event Horizon uses Blender for authored models and keeps runtime placement, world generation and
authority in the game. Production GLBs are checked in and play in the existing WebGL renderer.
Blender and the compression tools are development dependencies.

## Workstation and tools

The implementation ran on macOS 26.6.2 arm64, Apple M2 Pro, 32 GiB RAM and about 169 GiB free disk
at the start. Node 22.20.0, npm 10.9.3, Apple Git 2.50.1, Homebrew 7.0.14 and Git LFS 3.6.1 were
already available. The native Blender 5.3.1 application ran bpy with bundled Python 3.13.13 and
NumPy in background mode. The browser checks used Chrome 159 with ANGLE Metal.

- Install dependencies with `npm ci`. glTF Transform core, extensions and functions 4.5.1 perform
  scene inspection and optimization. Meshoptimizer 1.3.0 encodes the geometry. Khronos
  glTF Validator 2.0.0-dev.3.10 checks the resulting files. Zod validates the game manifest.
- Install Basis Universal on macOS with `brew install basis_universal`. The implementation
  used its 2.50.0 encoder. The proposed `ktx-software` formula was unavailable in the local
  Homebrew catalog. The pipeline uses Basis Universal's KTX2 writer with UASTC and mipmaps.
  Use an official [Basis Universal release](https://github.com/BinomialLLC/basis_universal/releases)
  or a package from your platform's package manager on other systems.
- Blender discovery checks `BLENDER_BIN`, PATH and the standard macOS Applications folders.
  On Linux and Windows, add the Blender executable to PATH or set `BLENDER_BIN` to its path.
  Set `BASISU_BIN` if the encoder is outside PATH. Run `npm run assets:doctor` to check both
  executables and the Blender Python API. Headless workers use factory defaults and fail on
  Python errors.
- macOS `sips` was available for preview thumbnails. ImageMagick was absent. The existing
  FFmpeg installation was broken by a missing x265 dynamic library. Neither is required by
  this pipeline. Blender and Basis Universal cover the source and texture operations here.

## Files and ownership

| Location                             | Role                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| `assets-source/catalog.json`         | Stable IDs, asset names, categories, source recipes and generator entry points       |
| `assets-source/*.py`                 | Original parametrized models and authored surface, mechanical and attachment choices |
| `assets-source/editable/`            | Editable Blender scenes with packed maps and collision authoring data                |
| `tools/asset-pipeline/blender/`      | Shared modeling, UV, bake, scene, preview and GLB export code                        |
| `.asset-work/`                       | Ignored raw GLB, working images, bake output, Blender exports and build provenance   |
| `public/assets/`                     | Content-addressed production GLBs served with the game                               |
| `src/features/assets/manifest.json`  | Generated manifest bundled with the asset catalogue and inspected in CI              |
| `src/engine/assets/assetManifest.ts` | Typed asset, socket and collision schema                                             |
| `src/features/assets/`               | Runtime loading, ownership, model presentation and laboratory UI                     |
| `test-results/asset-pipeline/`       | Ignored browser screenshots, raw comparison GLBs and full measurements               |

The Git strategy is to commit the original recipes, small editable Blender sources, optimized GLBs,
and their manifest. These assets stay below the per-file budgets and build with an ordinary
checkout. Git LFS is available with no tracked assets. Evaluate Git LFS for large authored
scenes or master texture sets when binary size or revision history warrants it. The project
does not migrate existing binaries or rewrite history. Old hash-named outputs from a different
build can be archived after the new manifest is published. Validation lists orphaned output files.

Original reference meshes and maps use the repository's MIT terms. Record authorship, source URL
and license for each external input before using it. Existing Quaternius files and credits
retain their original licenses. The original spacecraft converter remains a historical build
script for the bundled legacy library. New assets use the common Blender pipeline.

## Authoring a new asset

1. Give the asset a role and physical dimensions. Start with a clear silhouette at the size a
   pilot will see it. Meridian uses clipped aerodynamic shells, porcelain panels and teal
   inlays. Foundry uses exposed trusses, modular armored pods, amber service panels and steel
   fittings. The Peregrine and Mule carry distinct pressure cabins and independent interiors.
2. Add an ID, category and source to the catalogue. Implement a generator or save a Blender
   scene using the established hierarchy. Shared helpers cover section lofts, bevels, booleans,
   UVs, weights, reinforcement struts, articulated pivots and hollow tapered housings. Build
   structural seams, windows, utility panels, fasteners and ribs around how the asset functions.
3. Use metres and applied object scaling. Author in Blender with +Z up and +Y forward. The glTF
   exporter maps `(x,y,z)` to `(x,z,-y)`. Root spacecraft near their flight origin. Put building
   roots at ground level and place station modules at their assembly datum. Pivot moving parts at
   the actual hinge, not at the visual mesh centre.
4. Put opaque render geometry under consecutive `LOD0`, `LOD1`, `LOD2` empties. The pipeline
   allows up to five. Keep root scale one, use names that describe surfaces, and name articulated
   nodes for their function. Use the same finish names and primary forms across all tiers.
   `model.batch` consolidates static surfaces by material within a tier, preserves pivots, packs
   UV islands, triangulates and recalculates outward normals. Author detail reductions by skipping
   minor panels and reducing section counts. Blender mesh simplification is available for meshes
   where silhouette and texture checks justify it.
5. Define each socket once on the asset root as `AP_<kind>_<name>`. Use unit scale and normalized
   rotation. Include semantic sockets for the camera, seat, engines, maneuvering thrusters, hardpoints,
   projectile and muzzle locations, gear, lights, sensors, docking, equipment, turrets, hangars,
   effects and audio where the role needs them. Use the socket's local -Z for the outgoing direction.
   The two ships' engine sockets occupy aft +Z in glTF coordinates and turn their local -Z aft.
6. Write collision shapes in the Blender Text datablock `event-horizon.collision.json`, in Blender
   coordinates. Supported manifest shapes are spheres and oriented-to-asset-axis boxes. Multiple
   boxes form a compound proxy for modular construction. Blender helpers can generate a convex
   mesh for inspection and future shape exporters. Keep gameplay colliders in the shared
   simulation, independent of graphical LOD. Existing terrain, station boxes, ports and ship
   sweeps retain their authority. The ship visual envelopes are validated against the shared
   five-metre sphere.
7. Make mechanical motion short and constrained. For a multi-pivot clip, give each moving
   object's NLA track the same clip name. Retain the same pivots through LOD. The reference
   `LandingGear` and `HangarDoor` export as named clips. The runtime can clone skinned hierarchies
   and bind glTF animation tracks, with mechanical assets exercised in this milestone.
8. Export, validate and inspect under the laboratory's lighting presets. Check materials and
   normals close up, collision fit and attachment handedness. Compare every LOD at its transition
   distance, exercise the motion clip, and capture a foreground frame sample. Put the asset
   into a scoped real gameplay route before expanding its use.

| Asset                       | Reference construction                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------- |
| Meridian P-8 Peregrine      | Swept interceptor, canted fins, separate twin drive booms, rail mounts, center pressure shell and cockpit |
| Foundry M-42 Mule           | Industrial courier, armored radiator pods, protected cargo spine, exposed support structure and bridge    |
| Foundry Transfer Gantry     | Modular trussed station hangar, paired pressure leaves, docking collar and approach guide lamps           |
| Meridian Survey Habitat     | Stacked pressure decks, recessed balconies, service podium and window modules                             |
| Foundry Heat Exchange Shop  | Industrial workshop, heat recovery stacks and ribbed shutters                                             |
| Meridian Port Beacon        | Approach-light lattice and lens bank                                                                      |
| Coastal Pine Stand          | Wind-shaped conifers and understory cluster                                                               |
| Basalt Column Outcrop       | Broken columns, outcrop and scree module                                                                  |
| Foundry R-17 Drive Assembly | Flanged engine, diffuser, barrel cradle and sensor housings                                               |

## PBR, texture workflows and optimization

The Blender material library includes paint, metal, aluminum, steel, composite, ceramic-like
porcelain, glass, emissive accents, rubber, concrete, rock, soil, sand, snow, ice and foliage.
Principled BSDF exports the channels the material uses. Use sRGB for base-color and emissive maps,
linear for normal and ORM. Encode occlusion, roughness and metallic in R, G and B respectively.
Reference assets share a 256×256 material finish atlas and tangent normal tile. Painter-facing
colors remain material factors. Named paint regions allow tint variation without new texture
files. The showcase canopy uses opaque tinted glass. Keep material translucency limited to parts
that justify the sorting and overdraw costs.

`bake_geometry` performs Cycles selected-to-active normal, AO and material-channel baking from
authored source meshes onto a UV-mapped target. The built-in references use an analytically baked
finish atlas. Import baked maps into Principled materials before running the shared exporter.
Texture mipmaps are produced at compression, with renormalization for tangent normals. For a
manual atlas, map UV islands into the common image and check padding at the lowest mip levels.
Use 256px maps where a shared finish suffices and reserve 512–1024px textures for near-view assets.

The optimizer welds vertices, resamples redundant animation keys, deduplicates geometry and
texture references and prunes unused data while preserving empty sockets and UVs. Meshopt
quantizes geometry. Basis Universal encodes the texture channels to KTX2 UASTC. Measure geometry
and texture compression independently if a particular asset needs a format exception. Draco
was unnecessary for this collection. Three's bundled Meshopt and Basis decoders are served
locally. A renderer-local cache shares each loaded GLB and releases networks, loaders, textures,
meshes and material variants at the last lease.

The validation command checks the source hash, GLB hash, loading profile, LOD node order, authored
dimensions, polygon counts, socket transforms, embedded textures, collision bounds, animations,
materials, licensing and supported extensions. Khronos glTF reports structural errors separately
from warnings. Its current npm build reports KTX2 MIME and unrecognized format warnings, so
the encoder separately validates the KTX2 payload and the browser suite tests actual decoding.
CI validates committed assets with Node and does not regenerate them.

## Commands

```sh
npm run assets:doctor
npm run assets:generate -- spacecraft --blend
npm run assets:generate -- foundry-transfer
npm run assets:export -- meridian-peregrine
npm run assets:optimize -- meridian-peregrine --max-texture=512
npm run assets:validate
npm run assets:preview -- meridian-peregrine
npm run assets:terrain-brush -- --blend
npm run assets:generate -- ridge-fir --blend
npm run assets:generate -- river-alder --blend
npm run assets:canopy-atlas -- --blend
npm run assets:validate
npm run assets:benchmark -- http://127.0.0.1:43170 test-results/asset-pipeline quick
npm run assets:benchmark -- http://127.0.0.1:43170 test-results/asset-pipeline full
```

Generate by asset ID, category or `all`. `--seed=N` controls deterministic finish variation and
`--blend` saves editable sources beside the intermediates. Copy a new editable scene to
`assets-source/editable/<id>.blend` before using `assets:export`. Edit the embedded collision
text block if the scene dimensions change. Use `ASSET_OUTPUT` to compare builds outside the
normal production directory. `--png` keeps compatible PNG or JPEG maps and `--raw` bypasses
geometry quantization and compression during optimization. The raw comparison in the benchmark
uses Blender's pre-optimization GLB directly. The quick run compares the instanced
Peregrine against `.asset-work/meridian-peregrine/raw.glb` when available. It skips
the raw sample when the export is absent. Full and fleet runs require that file and
record 60-second frame samples. Use an existing Playwright installation and Chrome
as documented in the playtesting guide.

Environment recipes also have three mesh levels and explicit ground pivots. The scenery
renderer batches decoded GLB primitives by family and keeps stable planet-local placements
across LOD. The terrain brush command produces a linear UASTC KTX2 with relief, pigment,
roughness and fine height. Its manifest records the source, hash, resolution and mip count.

### Character prototypes

Run `npm run assets:generate -- character --blend` and `npm run assets:validate -- character`.
Copy the reviewed `.asset-work/crew-*/crew-*.blend` files to `assets-source/editable/`.
The original MIT recipe in `assets-source/crew.py` uses the common reset and exporter. It
binds vertex-painted mesh islands to one armature before export, bypassing static batching.
Meshopt compresses the buffers with positions kept in metres so the bind matrices and static
extents agree. The current rigs have one close representation. The asset benchmark checks the
skin during Walk or, for Cowl and Torque, Slither. The [current models and motion study](milestones/milestone-13.md#stage-10-review)
use a continuous remeshed body and a separately posed head and jaw. Smooth the coat and
blend its weights before export. The collar piping shares the band geometry. Bake local
occlusion in the vertex colors. The untextured skin reserves the first UV channel for
fittings. After glTF conversion, U × 8 selects the paint region (0 fixed, 1 fur, 2 harness,
3 metal, 4 cream) and V multiplies the linear replacement color. Keep NLA strips at frame zero.
A single leading frame introduces visible slip at speed. Run
`npx vitest run tests/characterLab.test.ts` against the generated assets before replacing the
editable scenes. The tests sample the decoded clips, cockpit and moving paws.

The [named dogs](milestones/milestone-13.md#dog-lineups) use `assets-source/star_dogs.py`
for the 14 additional breeds and characters. Fit the skeleton and coat together.
Set the chest, waist, croup, neck and limb proportions in `builds`. The vest follows
the rib sections. Keep the elbow cut clear of the legs in both strides.
For the [short coats](verification/milestone-13/short-coats.jpg), set the front
and rear half spans, forearm bow and chest landmarks in `short_coats`. Match
`short_tail` to the height of the rump. Pip keeps the flight harness and has
a separate trunk and stance in `crew.py`. Check the front view as well as
the side view. Patch gets extra vertices along the edges of the spots after
decimation, before skin weights and paint are sampled.
For long coats, set the shoulder width, bib length and leg feathering in `coats`.
Sculpt these locks and the underside of the tail into the skin before remeshing.
Paint the fused surface in `pigment`. The ear fringe and outer cheek locks keep
their own vertex colors. Match the spine of each plume to its seated fold in
`animate`, then check **Sit** and **Stand** between the endpoints.
The limb weights keep the paw pads independent of torso length. Check the seated
depth against the folded thigh, including in Controls. The rig tests measure the
exported skin at deck level and compare Needle's abdominal tuck with Snooze's.
Sculpt the crown and cheeks into the head before remeshing. Keep the eyelids
and ear pieces on their animated joints. For the bears and the dogs with frowns
or heavy jowls, `articulate_muzzle` cuts the mouth into the fused face along the
character's lip curve. The dark lining shares its edges with both lips and folds
inside as the jaw closes. Check **Idle**, **Talk** and **Laugh** in **Portrait**
after changing the curve. Changing `crew.py` requires rebuilding the entire
character category, including the bears.

The [bear references](milestones/milestone-13.md#bear-references) use
`assets-source/bears.py` and the shared skin builder from `crew.py`.
`bear_crew.py` adds twelve more actors with individual coats and equipment.
Regenerate all bears after changing `bears.py`.
In `barrels`, each section sets height, half-width, back and chest in the upright
bind pose. Check the back line in **Run** and the fit of each collar in **Idle**.
The shoulder and leg fur are part of the remeshed skin. The outer cheek locks follow
the sculpted surface and move with the head. Check the extended wrists and folded
ankles against the deck in the [bear rig tests](../tests/characterLab.test.ts).
Their 12-second study blends paw targets before solving each limb. The individual
Run clip stores 72 samples per cycle for ground contact. Both labs play it in
0.6 seconds. The editable sources retain the slower timing for inspection.

The other four faction recipes are `felines.py`, `primates.py`, `birds.py` and
`reptiles.py` under `assets-source/`. Felines also use `star_dogs.py` helpers.
Keep the dependencies in `assets-source/catalog.json` in sync. To work on one character,
run `npm run assets:generate -- crew-miso --blend` and `npm run assets:validate -- crew-miso`.
Inspect the decoded skin in both laboratories before copying its editable scene.
Update the tracker with `npm run characters:sync` and check the
[comparison sheets](milestones/milestone-13.md#full-crew-lineups) after visual changes.

Preserve the skinned mesh name `Crew`, skull `Head`, eye-line anchor `Gaze` and
articulated `Jaw` across species. The portrait camera measures the skull's weighted vertices
in the bind pose and follows the animated gaze. This keeps long tails and extended wings
out of the face framing calculation. The species-specific motion inventory lives in
`scripts/characterCoverage.ts`. Mixed lineups play a supported action together while
actors without that clip remain idle.

### Woodland canopy

`assets-source/woodland.py` adds sprays and branch detail to the shared ecosystem recipes.
After changing a tree silhouette, run the three woodland commands above in order. Copy the
reviewed `.asset-work/<id>/<id>.blend` scenes for both trees and the atlas to
`assets-source/editable/`. Keep the generated GLBs, KTX2 and matching JSON manifests together.

The atlas generator raycasts the close Blender meshes from two azimuths. Fir views occupy
the upper row and alder views the lower row. Each 128 px cell stores light, lateral normal,
wood mask and coverage as linear RGBA. The existing texture tool produces a 256 px UASTC
KTX2 with nine levels. Keep it linear. The source digest includes the model utilities,
woodland recipes and noise helper. Inspect crowns at the mesh handoff and against the sky
in Alder Bend. Test the fallback with the atlas request blocked before adopting a new bake.

## Runtime and laboratories

Open **Development Tools → Asset Library → 3D Models** or search the launcher for
**Asset Lab**. **All Assets** also accepts manifest IDs. The [character tracker](character-tracker.html)
links directly to the chosen model and embedded clip. Click a model or clip counter
for its Main assignments, placements and lab examples. **Usage & Statistics**
ranks the full production catalogue or one category at a time. The character stage shares
the same character and animation records. For [counting rules](playtesting/README.md#asset-library),
see the playtesting guide.

The [asset benchmark](../scripts/benchmarkAssets.mjs) checks that All Assets opens
without loading a GLB, then compares the inspector's **Asset** choices with every
manifest ID. The inspector groups the Tern under **Multi-seat** while retaining its
`spacecraft` rendering category. Character models share their stage keys and keep
Stress disabled. Only the flight pilot has a saved wardrobe.

The showroom uses the same SceneCanvas and PBR asset path as flight. Orbit and
zoom, pick a lighting palette and background, compare material channels, tint the paint, inspect
the cockpit and see socket axes, collision bounds and named clips. Use the LOD tab to force a level,
change FOV or detail, and fly the repeatable camera approach. The Stress tab compares GPU
instancing with individual draws. The Materials and Stress tabs can load a local raw export from
the benchmark workspace. Materials allow individual paint regions and a factory PBR comparison.
Stress can mix in a second model, add a distant LOD sample, and animate up to eight copies.

LOD selection uses a CSS-pixel projected radius and complementary opaque dither intervals.
Representations share source textures and geometry buffers and arrive together in the GLB,
so the outgoing tier remains resident until any transition completes. Cabins and mechanisms are
separate from static LOD groups. The flight deck uses the 12 fitted hulls and aftermarket assemblies in the shared rendering
path. Producer- or vendor-defined paint regions refer to actual glTF materials and are checked
during generation. Weapon variants mount relative to the authored projectile origin, while
exhaust sleeves inherit the exhaust socket orientation. The GLB validator checks deployed feet
against the 1.4 m contact plane and verifies that the complete mechanism fits inside the
authority proxy. Camera, projectile, paint and collision metadata are checked against the
shared gameplay definitions.

Single-asset generation fingerprints the catalogue recipe, its source, declared source
dependencies and shared Blender scripts. Editing a separate recipe leaves unrelated assets
valid. Format the catalogue and generated manifest with the project's Biome formatter before
checking in generated output.

Solara Orbital uses the same twelve-pad Manta hull and hangar in every realm. Factory hulls remain available through the normal shipyard and realm workflows.
See the [spacecraft authoring guide](milestones/milestone-9.md) for dealership and flight integration.

### Ship lights

Mount the navigation fixtures outside the LOD hierarchy. The twelve flyable recipes use
`assets-source/airframe.py` for lens positions and matching sockets. The capital recipes
share their positions through `signal_stations`. Keep the following `AP_light_` suffixes
independent of livery, team and weapon state.

| Suffix                                | Behavior                                                               |
| ------------------------------------- | ---------------------------------------------------------------------- |
| `port`, `starboard`, `tail`           | Steady red on local −X, green on +X and white aft                      |
| `dorsal`, `ventral`                   | Red anti-collision beacons above and below the hull                    |
| `pulse-port`, `pulse-starboard`       | Paired white double flashes in flight                                  |
| `approach-port`, `approach-starboard` | Flyable ships only. Aim ahead on gear extension and down after landing |

The renderer samples a 1.65-second cycle from flight time in `navigationLights.ts`.
Reduced motion holds the red beacons steady and disables the white flashes. The hangar
preview and Asset Library showroom use their own presentation clock. The GLBs contain
the housings, lenses and gear animation. Inspect the active signals in the game.

## Pilot instruments

All twelve flyable hulls use `assets-source/flight_decks.py` for their interiors.
After changing the shared recipe, run `npm run assets:generate -- spacecraft --blend`
and copy the matching editable blend from `.asset-work/<id>/` to `assets-source/editable/`.
The original hull recipes still supply the exterior, seat, rig, camera and collision proxy.
Keep the `Display_*` empties directly under `Interior`. Their exported local X and Y scales
are the aperture width and height in metres. `assets-source/flight_controls.py` fits
the two fixed sockets to each station. Its fit table measures half-spacing, reach
and drop in millimetres from the eye, and inward cant in radians. Keep `PawRestL`
under `Control_throttle` and `PawRestR` under `Control_stick`. In the exported scene,
local Y gives the 300 mm lever length and Z gives the 45 mm grip radius. The live
pilot skin follows these anchors. Keep the Nomad's translated Interior frame
when positioning the display faces, the controls and the forearms. The atlas has space for
three main instruments and three strips including identification.

The Asset Library shows the unpowered cabin. In flight, one canvas texture supplies the
instrument faces at the HUD publication rate. Cockpit lighting samples the same beacon
and strobe timing as the hull and shades only the interior. Test in cockpit view with
**C**, including reduced motion. The chart shares the local map projection and jump course
with the interactive maps. Use **5–9** to inspect the fitted pages and **0** to restore automatic selection.

The atlas drives emission under coated glass. Each aperture supplies face coordinates
and normals for the bonded panel or curved dial. The material uses the shared lighting
field, a simplified reflected canopy opening and a fixed wear mask. Reflections are
bounded to protect warning contrast. The cabin uses one instrument draw with no extra
reflection camera. Check the faces in direct sun, under the beacon and in transit.

The four review hulls were checked at matched Shipyard & Fleet starts in daylight, deep
space, atmosphere, landing approach and hyperspace. A stationary Peregrine in Main
on Apple M2 Pro, Chromium ANGLE Metal, 1366 × 768 and DPR 1 measured 16.7 ms median
and 16.7 ms p95 over 300 animation frame intervals after two seconds of warmup.
With other browser checks running, p95 reached 33.4 ms. These short samples measure
frame pacing only and do not establish GPU cost or performance in busy scenes.

The eight additional interiors were compared at matching Shipyard & Fleet atmospheric
starts at 1920 × 1080 and flown at 1024 × 650 in the authored spacecraft trials.
Separate checks covered the Gantry berth approach, Parallax transit and buying
and launching the Swift in offline Main. A stationary Gantry in Spacecraft Trials
on the same hardware and sample settings measured 16.7 ms median and p95.
With the paired levers, Asset Library cockpit inspection across all twelve ships
at 1440 × 900 and DPR 1 reported 23–26 calls and 35,128–43,132 triangles including
the showroom. The previous cabins measured 17–19 calls and 24,452–30,044 triangles.
The inspection omits powered instruments and the live forearm mesh. Solo Main checks
at 1600 × 900 covered reverse, acceleration, pitch, roll and braking. These checks
did not measure multiplayer or long-duration frame pacing.

## Verification and limits

See the [acceptance record](asset-pipeline-verification.md) for results, evidence, and explicitly
incomplete milestones.
