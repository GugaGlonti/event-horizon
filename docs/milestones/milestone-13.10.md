# Milestone 13.10 · Galaxy-Wide Lighting

**Delivered · 5 of 5 phases verified** · [Release report](../benchmarks/lighting-13.10-release.md) · [Tracker](../roadmap.html) · [Milestones](README.md) · [Playtesting](../playtesting/README.md)

Fly around Solara Orbital from the sunlit shell to the underside. The ivory paint should fall
into shadow while the windows and approach lights remain visible. Fly through the opening.
Sunlight should reach only the exposed part of the deck. Follow the powered fixtures to Pad 01,
disembark and walk to the lifts. Looking back, the ship and the pilot should be standing in
the same pool of light.

Repeat that transition under a Port Helios overhang and beside a rock on Lyra. **The same
surface under the same incident light should behave consistently anywhere in the galaxy.**
Different skies, materials, obstructions and power supplies should explain the differences.

This is a rendering milestone independent of [Mission Framework & Real-Time Cinematics](milestone-14.md). Preserve the
playable [night flight](milestone-10.1.md) and [hyperspace](milestone-10.2.md) sequences.
New power gameplay, stealth mechanics, flashlights, asset redesigns and a galaxy-scale global
illumination solver are outside scope.

## Brightness before phase 13.10.1

| Current path                                                                                                                                     | Why it matters                                                                                                                                                    | First change                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [Starlight](../../src/features/planets/rendering/stellarLighting.ts) and [SystemScene](../../src/features/exploration/rendering/SystemScene.tsx) | The renderer already computes star direction, distance, eclipses, a dominant reflector and atmospheric fill. Nearby standard materials share a viewer sample.     | Keep these calculations and make their inputs available to custom materials.                         |
| [Solara paint](../../src/features/stations/mantaPaint.ts)                                                                                        | The shell and entrance calculate a fixed sun in model coordinates and retain only 21% of the normal lighting result. Rotating the model carries that sun with it. | Move panel patterns and wear into surface colour and roughness. Light those surfaces from the scene. |
| [Station finish](../../src/features/stations/stationFinish.ts) and [city façades](../../src/features/planets/rendering/CityScene.tsx)            | Some ordinary paint contributes to emission alongside windows. A shadow cannot remove that contribution.                                                          | Separate powered pixels from reflected light at every level of detail.                               |
| [City ground](../../src/features/planets/rendering/cityGround.ts)                                                                                | Flat settlements project simplified footprints. Stepped lots get contact shade around the base. Neither models a beam blocking a wall.                            | Retain distant approximations and add local visibility for nearby structures.                        |

**First decision point.** Compare the same panel before and after removing fixed illumination,
with exposure held constant and dynamic shadows off. A face pointing away from the star should
already become darker. A roof blocking a sun-facing floor is a separate problem for phase 2.
Leave the global exposure and ambient controls alone until these two cases are distinguishable.

## Rendering boundaries

- **SystemScene** samples the active system at explicit world time. Use logical positions for
  stars, bodies and reflectors. Sample near the active viewer, including on foot. For distant
  bodies retain analytical, body-relative visibility. Sample large remote structures at their
  own anchor when the viewer and structure can be on opposite sides of an eclipse. Test that
  case before sharing samples across a batch.
- **[FlightWorld](../../src/features/flight/components/FlightWorld.tsx)** owns canvas-lifetime
  resources, including the shared [projected depth material](../../src/engine/rendering/shadowDepth.ts).
  Extend the existing [flight lighting uniforms](../../src/engine/rendering/flightLighting.ts)
  and common shader helpers in `src/engine/rendering`. Keep world catalogue queries in the
  scene adapter. Bind live material uniforms and reuse vectors, arrays and matrices.
- **Feature renderers** supply base colour, normals, roughness, metalness, occlusion, emission
  masks, fixture poses and caster geometry. Keep local coordinates for decals and fittings.
  Transform light and normals into the same frame before shading. Preserve existing instancing,
  batches, shader depth chunks, tone mapping and texture colour spaces.
- **Gameplay** supplies read-only power, damage, door, thrust and occupancy state. Lighting
  never changes terrain height, collision, walkability, AI perception, targeting, saves,
  fixed-step timing or protocol 34. No React or Zustand updates per frame.
- **Lifetime** follows the active scene. Invalidate samples, shadow transforms and selected
  fixtures on reset, relocation, origin changes and system handoff. Release scene registrations,
  targets and reservations on teardown, including cancelled launches and Strict Mode remounts.
  Keep the existing desktop gate and lazy flight boundary.

Evaluate lighting in linear colour. The following is a bookkeeping rule for the various shaders.
Use the existing material response for diffuse and specular reflection.

```text
direct   = star response × visible fraction of star × local shadow visibility
indirect = reflected sky, ground and body light × local ambient visibility
local    = sum of nearby powered fixture responses with range and obstruction
radiance = direct + indirect + local + self-emission
```

Apply each attenuation once. The existing viewer sample already includes stellar visibility
in its intensity. A body shader evaluating disc coverage per pixel needs the unattenuated
intensity instead. A roof can block the star without extinguishing a lamp. A power cut can
extinguish the lamp without changing sunlight. Apply exposure once after combining the terms.

## Implementation

Deliver the phases in order. Each phase includes runnable comparisons, a performance report
and a fallback for unavailable resources. Verify changes in disposable realms first. For
each renderer family, switch near and far materials together after the comparisons pass.
If a family fails, revert that migration or disable the failing pass and retain the last
verified path. Avoid permanent exceptions keyed to a station, system or camera bookmark.

### 13.10.1 · Unified illumination

[Implementation, renderer inventory, matched screenshots and measurements](../benchmarks/lighting-13.10.1.md)
cover the first phase. Local occlusion follows in 13.10.2. See the
[release measurements](../benchmarks/lighting-13.10-release.md) for all five phases.

1. Capture the baseline views below. Inventory materials by role, including close and distant
   meshes, instanced batches, cockpit parts, glass, markings and unlit materials. Record which
   pixels reflect light, emit it or belong to an overlay. Preserve the studio preview as a
   separate inspection environment.
2. Expose direction, colour, incident intensity, eclipse coverage, local up and reflector data
   through the existing scene path. Reuse Three's direct lighting where it already runs.
   Custom shaders that replace the final colour must consume equivalent inputs. Keep tunnel
   lighting isolated from ordinary flight.
3. Migrate the Solara shell, lip, bay and distant shell together with a Port Helios façade
   and a ship panel. Retain seams, brass, paint and navigation colours. Then audit Eclipse,
   Foundry, generic stations, surface terminals, city batches, terrain, vegetation, characters
   and equipment. Keep a coverage list by renderer family, including intentionally unlit effects.
4. Add development-only views for direct, indirect, local, emission, shadow visibility and
   final colour in the Asset Library. Provide a fixed exposure comparison and show incident
   light, active preset and selected view. Reuse production shaders and allow unavailable
   terms to read zero. Keep these controls out of Main.

**Accept when** a body rotation moves the highlight relative to panel seams, camera motion
alone leaves diffuse illumination fixed, and a fully eclipsed surface has zero direct light.
With fixtures disabled, the emission view contains no ordinary paint. Verify both Solara
and a surface building and cross every migrated distance transition in both directions.

### 13.10.2 · Dynamic shadows

[Implementation, matched views, depth checks and pass costs](../benchmarks/lighting-13.10.2.md)
cover the local star map. Artificial lighting remains in 13.10.3.

1. Keep analytical eclipses, ring transmission, terrain relief and cloud shade. Add one
   bounded, viewer-centred orthographic shadow pass along the actual star direction. Fit
   nearby receivers and include off-camera blockers between them and the star. Use simplified
   opaque roof, hull, bridge, building and rock geometry where full batches exceed budget.
   Never substitute render proxies for collision geometry.
2. Snap the projection to texels in a stable light frame. Rebase the camera, casters and
   receivers together on the 1,024 m origin grid. Use projected light depth for comparisons
   and logarithmic depth for the main camera. Tune slope bias and filtering on thin struts,
   vertical walls and sloped ground. Exclude windows, halos and decals from opaque blockers.
3. Update on light, caster, door or projection changes. Invalidate stale coverage immediately
   on cuts. Blend to existing contact or footprint shade at the coverage edge, suppressing
   duplicate darkening. Keep a coarse enclosure mask for low quality and unavailable maps.
   Skip the pass in full eclipse and under complete tunnel coverage.
4. Let nearby decks, façades, terrain, the player hull and pilot receive shadows. Include
   moving gates and the visible player where supported. Keep distant traffic out of the
   caster set. Restore the previous render target, viewport, scissor and override material
   even if the pass fails.

**Accept when** a stationary beam shades the deck as the camera turns away from the beam,
a moving door reveals light, and the same method shades a street and a terrain receiver.
Cross the shadow boundary and an origin rebase at walking and boost speeds. Reject detached
shadows, persistent stripes, doubled footprints, visible jumps or shadows left after reset.

### 13.10.3 · Artificial lighting

[Implementation, paired captures, shutter, power and walk checks](../benchmarks/lighting-13.10.3.md)
cover this phase. The release comparison repeats the Helios walk with six active slots.

1. Collect fixture position, direction or cone, colour, output, range and circuit from
   existing lamp batches and transforms. Review **Usage & Statistics → Reuse Opportunities**
   and **Search Assets** before adding fixtures. Keep asset counters accurate. Windows and
   distant lights remain batched emission. Group repeated strips into a few nearby sources.
2. Select sources by range, expected contribution and stable ID with hysteresis. Use a fixed
   array of shader slots, fade replacements and zero unused entries. Replace the existing
   Solara hangar contribution when its equivalent is active. Keep navigation markers visible
   even when their spill loses a slot.
3. Limit spill by room, aperture and shutter state. Consume the existing city supply and
   local switches. Keep emergency guidance on independent power. Retain one unshadowed
   landing spotlight and its matching terrain cone. Report its known through-wall limitation
   separately from fixture leakage. Preserve thrust-driven exhaust and weapon cues.

**Accept when** the deck, pilot and ship brighten near a live strip, a closed partition stops
its spill, and switching it off removes both the source and its spill. Walk through a busy
hall without light popping or shader recompilation. Verify partial outage, emergency guidance
and recovery at Helios and the room switch on a return visit.

### 13.10.4 · Indirect lighting

[Planetshine, sky fill, paired captures and clinic walk](../benchmarks/lighting-13.10.4.md)
verify the visual criteria. The Helios timing sample exceeded the proposed frame-time
tolerances. The release record preserves those measurements and repeats the route.

1. Build on the dominant reflector's direction, phase and angular size. Distinguish the
   local sky from light reflected by the nearby planet. A hull above the atmosphere should
   receive planetshine on its planet-facing side. Account for the parent itself when sampling
   in orbit. Cap the contribution and fade between dominant reflectors.
2. On the surface, orient sky and ground fill along local up. Vary them with air density,
   solar elevation, weather, local ground colour and powered district spill. Reuse existing
   moonlight and city samples. Remove redundant ambient terms during migration. An airless
   body contributes no atmospheric fill.
3. Derive a coarse sky visibility factor from existing room, roof and opening geometry.
   Reuse vertex shading or small precomputed masks for static corners and contact areas.
   Modulate openings with live doors. Blend nearby samples for moving actors and ships.
   Attenuate indirect light only. Keep contact shading independent of camera direction.

**Accept when** the planet-facing side keeps a faint, directional reflection in shadow, the
same finish reads differently under open Pelagos sky and on Lyra, and a sealed room loses
sky fill without losing its lamps. Compare open and closed doors from both sides. Check that
an interior mask never darkens the sky, HUD or another room.

### 13.10.5 · Atmosphere and exposure

[Paired captures, continuous visits, cloud reversal and timing](../benchmarks/lighting-13.10.5.md)
cover the final visual phase. The [release record](../benchmarks/lighting-13.10-release.md)
covers the repeated routes, lifecycle and isolated multiplayer checks.

1. Extend the existing time-based exposure adaptation with bounded targets based on the
   local sky, enclosure and powered illumination. Begin with the current 1.0–1.32 range.
   Recover faster on exit into daylight than on entry into darkness. A long stay in shadow
   must preserve the difference between lit and unlit surfaces.
2. Keep HUD, labels, exhaust, weapon flashes, debug views and tunnel effects out of the
   adaptation input. Carry exposure through a normal flight-to-walk transition. Reset history
   on a new scenario or system. Preserve the tunnel's own light pulse and the first real
   destination frame behind the mask.
3. Match atmospheric extinction and cloud shade to the same sun, body-local weather and
   analytical clock as the ground. Reduce outdoor fog inside enclosures. Keep vacuum clear.
   Reuse existing cloud and atmosphere passes. Defer extra volumetric passes until separately
   profiled. Respect reduced motion and keep emergency cues steady.

**Accept when** a continuous approach, disembarkation, return and takeoff show no brightness
jump, pulsing or washed-out shadows. Repeat with chase and cockpit cameras, map transitions,
a bright weapon flash, pause/resume and reduced motion. Verify twilight, cloud entry and a
masked system change with no previous sky colour or exposure history left on arrival.

## Performance constraints

### Existing limits

Use the [rendering budgets](../seamless-rendering.md#quality-and-budgets) and the existing
[visual allocation tracker](../../src/features/planets/rendering/visualBudget.ts).
Keep the 1.5 DPR cap and the approximately 60 FPS reference target (16.7 ms per frame).
Report against **180 draws and 350,000 triangles** for reference flight scenes, counting
offscreen work. Separate the main pass, shadow pass and other passes. Record pre-existing
overruns for heavy station, walking and city views. Do not silently raise their baseline.

- Preserve the **32 MiB incremental planetary ceiling**. Reserve before allocating. Charge
  maps, attachments, buffers, mip levels and overlapping replacements at peak residency.
  Include shared lighting allocations once in the active budget and report station-only costs
  separately. Estimates do not measure driver VRAM. Release failed or retired allocations.
- Preserve the 150-leaf terrain cap, 256-patch retention target, 384-patch hard limit and
  16 detailed city blocks. Lighting cannot evict required terrain coverage or force higher
  detail. Preserve the single point batch of up to 4,096 halos per active city. No per-window
  lights, per-NPC maps, per-fixture shadow passes or per-frame geometry creation.
- Keep the tunnel's single 512 px player/cockpit map separate. Preserve the studio's
  [on-demand rendering and pilot pass](../structure-laboratory.md#rendering-and-budgets).
  Avoid recompiling materials when a source changes, a door moves or a fixture leaves range.

### Proposed starting limits

The local map sizes, caster caps and fixture limits are implemented. Use the existing shadow
quality selector for map quality and effects quality for local spill. Keep manual settings
independent. Adaptive may reduce quality with the existing hysteresis.

| Preset | Local star map | Maximum caster batches per update | Nearby fixture slots | Fallback                                        |
| ------ | -------------: | --------------------------------: | -------------------: | ----------------------------------------------- |
| Low    |            Off |                                 0 |                    2 | Enclosure and contact masks, distant footprints |
| Medium |           512² |                                 8 |                    4 | Coarse roof and structural proxies              |
| High   |         1,024² |                                12 |                    6 | Full nearby set within the batch cap            |
| Ultra  |         1,024² |                                16 |                    8 | Improve filtering within the same resolution    |

One 1,024² depth attachment at four bytes per texel costs 4 MiB. An additional RGBA8
attachment would double that cost. Account for the actual format. Try a smaller map or
the Low fallback if reservation fails. Prioritize enclosing roofs and large blockers before
trim. Under pressure, drop fine casters, filtering and optional spill before reducing map
resolution. Preserve emergency emission, eclipses and the distinction between inside and
outside at every tier. Expose fallback reason and effective tier in development diagnostics.

### Measurement and release decision

1. Save a baseline before changing shaders. Identify both revisions and any local changes.
   Match hardware, OS, browser, WebGL backend, refresh rate, seed, time, route and graphics
   settings. Record CSS size, actual drawing buffer, DPR and whether acceleration is available.
2. At fixed High, collect three matched 60-second foreground runs at **1920 × 1080 CSS,
   DPR 1.5** after warm-up. Measure cold loading, shader compilation, captures and GPU queries
   separately. Time both a held view and a moving route. Also inspect 1366 × 768, Low, Ultra,
   Custom and Adaptive transitions. Keep smaller studio samples separate from flight data.
3. Report median, p95 and p99 frame intervals, frames over 33.4 ms, peak draws, triangles,
   light slots, map updates, target bytes, missed tiles and worker errors. Add per-frame peak
   counters for short spikes missed by sampled telemetry. Never infer GPU time from FPS.
4. Proposed regression gate per route, comparing medians of the three runs against the original
   baseline, is **at most +1 ms at p95 and +2 ms at p99**. Investigate outliers and repeat noisy
   samples. Block promotion on unexplained overruns, newly missed coverage or sustained memory
   growth. If a reference limit was already exceeded, publish the delta and require no increase
   in that metric. Reduce the expensive effect and rerun before enabling it by default.

## Test Realms

Use [existing Test Realms](../playtesting/README.md#choose-a-realm) in default Vite mode.
Keep scenario data in `src/engine/realms` and inspection controls in the development UI.
Use disposable fleets and read-only automation status. Apply movement through ordinary
controls. Confirm Main profile, settings and fleet are unchanged after the test session.
No production catalogue changes or network messages are needed for lighting tests.

### Comparison matrix

| Realm and start                                                                                              | Procedure                                                                                                                                                                                 | Evidence required                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Asset Library → Architecture → Space Stations → Solara Orbital                                               | Hold **Three-quarter**, **Hangar entrance**, **Flight deck** and **Pad 01**. Cycle Day, Twilight, Night and Emergency at each bookmark. Repeat on Eclipse, Foundry and a generic station. | Paired shell, underside, floor and guide samples. Exterior darkens with incident light. Night to Emergency changes powered fixtures independently.                                 |
| Landing & Docking · `solara-ring` and `survey-deck`                                                          | Fly around the hull, enter the bay, land and depart. Repeat in cockpit. Follow with the landed P-8 walking start and walk to Gate 01.                                                     | Continuous video of the moving shadow edge across the ship, threshold and pad. Check room switch, shutter and return.                                                              |
| Cities & Weather · `capital-waterfront`, `capital-twilight`, `capital-night`, `capital-blackout`             | Compare façades and streets. Record the grid before 9 s, at 10.5 s, 13 s and 30 s of simulation time. Visit Helios and Haven terminals.                                                   | Load shedding and recovery affect windows, spill and cloud glow. Guidance persists. Street shade tracks the sun across stepped lots.                                               |
| Planets & Terrain · `aerial-crater`, `alder-bend`, `silver-run`, `western-overlook`                          | Compare Lyra with Pelagos. Cross a shadow and reverse course. Run the Lyra → Pelagos handoff and approach a surface on foot.                                                              | No atmospheric fill on Lyra. Trees, rocks, pilot and ship agree with the ground. No missing tiles or shadow trails across handoff.                                                 |
| Cities & Weather · `capital-sunrise`, `capital-moon` and Planets & Terrain · `sky-entry`                     | Fly Western Ridge at dawn, land by moonlight on Pelagos and descend through cloud. Reverse direction in cloud.                                                                            | Crest brightens before valley. Moonlight and landing beam remain distinguishable. Fog and cloud history recover after reversal.                                                    |
| Combat Arena and Hyperspace & Multiplayer                                                                    | Fire beside a shaded hull. Fly Solara → Vesper → Aether → Solara, including failure, reset and both cameras. Compare two clients in an isolated loopback room.                            | Flash leaves exposure stable. Tunnel keeps blue highlights. Local lighting returns on arrival. At matching position and time, remote paint and lamps agree within sampling limits. |

**Two different eclipse checks.** The Asset Library orbital presets attenuate incident light by
0%, 65%, 96% and 96% respectively. Emergency also requests reserve lighting. These are
fixtures. They cannot establish that a planet actually blocks the star. Use the validated
`pelagos-eclipse` start in Planets & Terrain on the edge of a real planetary shadow, with safe flight
clearance and the production orbits. Cross into totality and back using normal controls.
Record disc visibility and reflector strength at both ends. Include a second observer
outside the shadow to detect accidental reuse of the viewer's light on a distant object.

### Repeatable assertions

- Extend `tests/nightLighting.test.ts`, `tests/spacecraftLighting.test.ts`,
  `tests/galleryLighting.test.ts` and `tests/hyperspaceLighting.test.ts`. Check disc coverage
  once, normal transforms at rotated anchors, finite samples across all ten systems, source
  ordering at equal distance, capped selection, circuit loss and exposure at different frame
  rates. Test projected light depth independently of logarithmic camera depth.
- Extend the `galaxy-lighting` replay in `scripts/playGalaxyLighting.mjs` alongside the
  existing `lighting` suite. Reuse the station bookmarks and existing controls. Store the
  camera, exact simulation time, chosen preset, exposure, visible surface and sample rectangles
  with each capture. Wait for scene readiness and stable detail. Reject empty, clipped or
  obstructed sample regions. Use lossless images and exclude HUD, sky and moving traffic.
- Compare median linear luminance on the same matte patch at locked exposure. Proposed first
  thresholds are a drop of at least 75% in the isolated direct term from Day to Night, a
  fully covered direct term within 1% of the lit reference, and an independently powered
  marker within 10% of its prior emission. For a closed shutter, check spill on the far
  side against the fixture-off frame. Verify a visible increase on the near side.
  Calibrate tolerances against repeated baseline noise and publish any revisions.
- Review final colour as well as isolated terms. Reject a uniformly bright hangar, crushed
  silhouettes, unreadable guidance, light leaking through a closed room or darkness achieved
  by dimming the entire frame. Retain the current city outage and hull brightness assertions.
- Repeat ten launch → visit → reset → exit cycles in a fresh browser without Fast Refresh.
  Include resize, preset changes, disposal during loading, context loss and relaunch. Check
  resource counters return to baseline after teardown, with no stale lights, duplicate
  registrations, WebGL errors or unexpected warnings.

### Existing commands

Follow [browser setup](../playtesting/README.md#run-browser-playtests) for
`PLAYWRIGHT_MODULE` and the optional Chrome executable. Start the server with
`npm run dev -- --port 43170`. In a second terminal run the relevant checks below.
Run performance samples individually, with other captures stopped.

```bash
url=http://127.0.0.1:43170
out=test-results/lighting-13.10
npm run test -- tests/atmosphereExposure.test.ts tests/cloudVolume.test.ts tests/indirectLighting.test.ts tests/fixtureLighting.test.ts tests/starShadow.test.ts tests/surfaceLighting.test.ts tests/nightLighting.test.ts tests/spacecraftLighting.test.ts \
  tests/galleryLighting.test.ts tests/hyperspaceLighting.test.ts
node scripts/playStructureSites.mjs "$url" "$out/stations" stations
for suite in galaxy-lighting dynamic-shadows artificial-lighting indirect-lighting atmosphere-exposure lighting hangar wings excursions terrain field-walk travel context-loss; do
  npm run verify:realms -- "$url" "$suite" "$out/$suite" || exit 1
done
node scripts/playtestAerial.mjs "$url" "$out/capital" 60 capital-orbit capital-grid
node scripts/playtestAerial.mjs "$url" "$out/planet" 60 alder-bend silver-run western-overlook aerial-crater
node scripts/playtestAerial.mjs "$url" "$out/entry" sweep sky-entry
node scripts/playtestAerial.mjs "$url" "$out/cloud-turn" maneuver sky-sun
npm run verify:realms -- "$url" exposure-benchmark "$out/helios-timing"
EXPOSURE_SITE=solara npm run verify:realms -- "$url" exposure-benchmark "$out/solara-timing"
npm run verify:realms -- "$url" lighting-lifetime "$out/lifetime"
npm run test:integration
npm run check
```

Keep capital and planetary runs separate. The exposure benchmark uses the same interval
counters for the Solara approach and visit as for the Helios hold and walk.
Run [loopback checks](../playtesting/README.md#multiplayer-isolation) only with explicit Test Realm opt-in.
Use `lighting-network` for the two lighting observers and isolated control.
Record assisted starts, continuous player-controlled flights and multiplayer observations
separately. A passing build cannot establish visual quality.

## Acceptance record

| Phase   | Evidence to attach before checking the tracker                                             | Status                                        |
| ------- | ------------------------------------------------------------------------------------------ | --------------------------------------------- |
| 13.10.1 | Renderer inventory, matched day and shadow captures, real eclipse and cross-system samples | [Verified](../benchmarks/lighting-13.10.1.md) |
| 13.10.2 | Moving occluder, rebase and distance transitions, depth tests and shadow pass costs        | [Verified](../benchmarks/lighting-13.10.2.md) |
| 13.10.3 | Fixture selection, room revisit, grid failure, emergency guidance and recovery             | [Verified](../benchmarks/lighting-13.10.3.md) |
| 13.10.4 | Planetshine, airless terrain, surface sky and enclosed room comparisons                    | [Verified](../benchmarks/lighting-13.10.4.md) |
| 13.10.5 | Continuous entry and exit, cloud and jump replays, accessibility and timing report         | [Verified](../benchmarks/lighting-13.10.5.md) |

The [release comparison](../benchmarks/lighting-13.10-release.md) covers matched views,
three runs per route, preset changes, teardown, forced context loss and isolated multiplayer.
All four routes passed the frame interval regression limits without increasing peak draws
or triangles. Solara remains above the 180-draw reference. Both sites exceed the triangle
and 16.7 ms frame targets. See the [run data](../benchmarks/lighting-13.10-release.json)
for the remaining spikes, resource counts and comparison limits.

The [subsequent frame-time study](../benchmarks/lighting-frame-times.md) supplies the
starting measurements for [13.11 · Galaxy-Wide Rendering Performance](milestone-13.11.md).
Keep these lighting checks as visual controls for every performance change.
