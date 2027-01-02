# Event Horizon — agent instructions

Event Horizon is a TypeScript/React browser space flight, exploration and multiplayer combat game.
The game supports desktop browsers only. Phones and tablets are unsupported and must receive the
desktop-browser notice before any flight code loads. Do not add mobile layouts or touch piloting.
Milestones 6–7 now include ten systems, shared archetype terrain/oceans/climates/weather, civilizations,
deterministic cities, planetary charts, surface spaceports and bounded ambient traffic. Existing
Pelagos landing, orbital hangars, offline flight and authoritative multiplayer remain supported.
Pilot careers, contracts, trade, squadrons and the Daybreak engagement use the shared fleet and
combat layers. See docs/operations.md before extending these systems. Current scope and verification limits live in docs/galaxy-expansion.md.
The desktop launcher scopes flight to Main or a development Test Realm. See docs/playtesting/README.md
for authored starts, browser replay, benchmarks and isolated multiplayer checks.

## Default development workflow for all chats

- Develop directly on the Git branch `main`. Do not create or switch branches or worktrees
  unless the user explicitly requests it. Keep changes small and focused. Preserve other
  chats' work in the shared checkout.
- Implement gameplay changes directly in the shared systems used by the Main Universe.
  Do not introduce feature flags, realm-specific gameplay branches or parallel implementations.
  When replacing a mechanic, remove its superseded implementation in the same change.
- Use Test Realms only for scenario setup and testing. Configure starting positions, speeds,
  encounters and other test conditions. Use diagnostics, replays and benchmarks to inspect
  the same mechanics and tuning that run in Main. Keep test saves, fleets and rooms isolated.
- Verify gameplay changes in Main. Reuse or extend Test Realm scenarios for focused checks
  and regression coverage. A successful lab run alone does not establish Main integration.

## Shared gameplay architecture

**Fundamental rule for all work.** One game, one simulation, one set of mechanics.

- All gameplay, including missions, free roam and Test Realms, must use the same underlying
  world, terrain, flight, walking, collision, physics, combat, weapons, damage, AI, boarding
  and travel systems. Each entity has one simulation owner and advances once per fixed tick.
  Keep existing multiplayer authority boundaries intact.
- Missions orchestrate narrative, objectives, cast, choreography, encounter configuration
  and scripted events. Send commands through shared systems and observe their results.
  Never implement a second gameplay loop, hit resolver, damage model or world inside a mission.
  If a capability is missing, extend its shared owner first. Ground combat, crew movement on
  moving ships and independent gunner stations must work without Mission 01 loaded.
- Real-time cinematics temporarily direct the actual gameplay entities. Transfer control at
  simulation boundaries with one input owner and one camera writer. Preserve identity, motion,
  damage, seats, attachments and world state. Clear stale input and return control seamlessly
  after playback or skip. On retry, restore the verified checkpoint through the same systems.
- Isolate saves, attempts and disposable Test Realm data while sharing simulation code.
  Verify new mechanics in ordinary gameplay and in a mission with matched inputs. Test play,
  skip, retry and exit before final cinematic production and release. Existing Chapter I
  shortcuts are migration work tracked in [14.8](docs/milestones/milestone-14.8.md#shared-simulation-integration).
  Do not extend or copy them.

## Before changing code

- Inspect existing code, `package.json`, README, and relevant tests before editing.
- Prefer extending existing patterns over introducing new ones.
- **Prefer asset reuse.** Before creating models, structures, interiors, props, characters or
  animations, open **Development Tools → [Asset Library](docs/playtesting/README.md#asset-library)**
  and review **Usage & Statistics → Reuse Opportunities**. Search **All Assets** by name,
  owner or ID, or use **Search Assets** from the active inspector. Check **Where used**
  before editing a shared asset. Prefer underused assets that fit the style and gameplay.
  Update the shared catalogue and usage bindings together. Count permanent placements and
  gameplay assignments in Main. Keep lab examples separate and exclude previews and traffic.
- Keep the change focused. Avoid large, unrelated refactors and speculative abstractions.
- Use npm. Preserve the lockfile and install only immediately necessary dependencies.
- Do not create empty feature directories, placeholder providers, or generic managers for future work.

## Module boundaries

- `src/app`: application composition and error boundaries. Keep domain logic out.
- `src/features/<feature>`: feature-owned components, controllers, logic, and types when needed.
- `src/engine/rendering`: renderer policy and common graphics infrastructure.
- `src/engine/audio`: shared gesture-unlocked normal-flight mix, channel headroom and cue ducking.
- `src/engine/simulation`: browser/framework-independent flight math and bounded fixed-step clock.
  Use engine/math operations; Three.js, React, DOM, features and stores are forbidden in authority.
- `src/engine/math`: small renderer-independent vector/quaternion operations. Preserve aliasing safety.
- `src/engine/network`: shared versioned/runtime-validated protocol, bounded input/prediction/snapshot
  buffers and pure MultiplayerWorld authority. No browser, React, Three.js, stores or feature imports.
- `server`: Colyseus room lifecycle, configuration, clocks, validated messages, travel/reconnect and metrics.
- `src/features/multiplayer`: browser transport, prediction/read-model adapter, interpolation and UI.
- `scripts/loadTest.ts`: real-client load harness; document actual measurements and their limits.
- `src/engine/planetary`: shared deterministic height/density/gravity queries, body/tangent frames,
  landing state/telemetry and configurable flight tuning. No render patches, browser or stores.
- `src/engine/stations`: serializable facilities, oriented-box sweeps, pad leases and services.
  Surface facilities follow body rotation. AmbientTraffic owns up to three nearby friendly couriers;
  use shared flight commands/collisions and yield the 42-ship wire budget to guests.
- `src/features/stations`: modular meshes/signage/lights and pad guidance only.
- `src/engine/physics`: pure continuous sphere and capsule sweeps and bounded collision response.
- `src/engine/characters`: supported deck-local walking, body volumes, paw probes and frame motion.
  Keep collision independent of animated skin and camera state. Sample surface conditions
  from the active body-local pilot position and the analytical clock. Share jump gravity
  with the rig. Store suit choice and parked pilot health with the offline fleet, separate
  from fittings. Online visits live in the room. Keep seat, position and damage on
  the server. Use the protocol 34 walking opt-in, preserve the ship and lease through
  reconnect grace and check `LOAD_SCENARIO=walking` after shared walking changes.
  Use the fixed loop in the development walking courses. Keep the walking keyboard
  separate from flight.
- `src/features/characters`: inspection stage, walking presentation, cloned rigs and paw placement.
  Enable boarding for every fleet hull in solo and multiplayer Main at all Solara Orbital pads and at Port Helios,
  Pelagos Haven and Rime Survey. Use walkingPorts for system, body, station and pad scope.
  Use boardingLayouts for each model’s seat, lift, collision and return marker.
  All Main hulls can use dry terrain on landable bodies. Validate the rotating
  anchor and lift footprint independently of port leases. Follow the walker with the terrain
  and render origin. Keep the ship anchor independent of the walking frame and verify
  long-distance resume and return with the Lyra test and the `field-walk` replay.
  Keep public wing support and collision resident. Retire room detail only behind a closed
  shutter. Check the clinics, lounge, light switch and room revisit with the `wings` suite.
  Keep the Silver Run start, blocked lift test and sealed chamber in Characters & Interiors.
  Keep the original combat ship, berth lease or body anchor and fixed clock. Save lab
  orbital endpoints with the disposable fleet in tab storage. Save Main endpoints and
  fittings with the offline fleet, outside the shared profile and protocol. Validate
  the lease again before restoring the pilot. Keep fittings separate from portraits and
  shared assets. Use `excursions` for wardrobe, room and surface changes. Exercise the
  `characters` browser replay after locomotion, boarding or rig changes. Use `hangar` for the
  continuous visit and paid repair. Keep the rig strides aligned with CharacterController and
  the NLA strips at frame zero. Use the `crew-profile` suite for matched hangar comparisons.
  Keep Gate 01 freight anchors in station coordinates in `mantaLounge.ts`.
  Revalidate cockpit repairs against the occupied berth and use the existing fleet transaction.
  Derive the walking minimap and directions from live deck and contact geometry.
  Exercise both sites with the `minimap` replay after changing routes.
  Run `solo-walk` for offline Main and repeat with `MAIN_SITE=helios`, `haven` or `rime`. Use `chamber`
  for inertial release, pause, recovery and pressure checks. Never open a vacuum exit in Main.
- `src/engine/combat`: shared command-driven ships, damage, weapons, targeting, AI, pure encounter
  scheduling, detached serializable snapshots and bounded attributed gameplay events/entity lifetime;
  no React, browser, renderer, stores or feature imports.
- `src/features/combat`: encounter/world adaptation, HUD projections, effects and optional audio.
- `src/engine/input`: keyboard adapter, input snapshots, event lifecycle.
- `src/engine/world`: serializable definitions, validation, analytical hierarchy/orbits, render origin.
  systems.ts composes the original catalogue, expandedSystems.ts and planetProfiles.ts. Existing
  settlementAnchors.ts records pin named surface locations across generation revisions.
- `src/engine/realms`: lightweight selector metadata, serializable scoped catalogues, scenario
  validation and safe setup poses. Keep production system IDs, seeds and data in the shared catalogue.
- `src/features/realms`: realm selection, local profile, development scenario controls and read-only
  automation status. Apply flight inputs through the regular UI and keyboard.
- `src/engine/navigation`: pure target/distance/bearing logic and explicit hyperspace state machine.
- `src/features/flight`: session orchestration, configuration, interpolated presentation, cameras, HUD.
  Player engine sound consumes reusable scalar snapshots; keep audio inertia separate from physics.
- `src/features/exploration`: handcrafted catalogue, cancellable system preparation, journey orchestration,
  maps/navigation read models, hyperdrive presentation and recorded/synthesized audio adapter.
- `src/features/planets`: shared celestial/atmosphere rendering, terrain workers/cache, surface
  facilities and HUD. Keep terrain heights shared with authority, never derived from a rendered mesh.
- `src/features/spacecraft`: bundled ship models, shared asset lifetime and engine visuals; no simulation imports.
- `src/components/ui`: reusable DOM UI with no feature or engine dependencies.
- `src/stores`: low-frequency shared state. `src/hooks`: reusable subscriptions and UI hooks.
- `src/styles`: Tailwind entry point, theme tokens, custom variants, and global base defaults.
- `tests`: behavioral unit tests. `docs/architecture.md`: extension guidance and tradeoffs.
- Engine code must not import features, stores, or app. Avoid circular imports and broad barrel files.
- Feature-to-feature composition belongs at an explicit composition point such as `SpaceScene`.

## Coding and component conventions

- Maintain strict TypeScript typing. Do not weaken configuration or add `any` to bypass errors.
- Use small focused modules, composition, function components, and explicit type-only imports.
- Use PascalCase component files; camelCase other module, function, and hook names.
- Prefer named exports. The lazy scene uses a default export for `React.lazy`.
- Use `@/` source aliases, two-space indentation, LF, and roughly 100-character lines.
- Keep types near their owner; create shared type modules only when multiple modules need them.
- Use semantic HTML, accessible names, keyboard-visible focus, and layouts that adapt to desktop windows.
- Prefer Tailwind utilities in components for layout, spacing, typography, colors, responsive styles,
  interaction states, focus, and reduced motion. Keep CSS for theme tokens, shared variants, global
  defaults, or effects that are clearer as custom CSS. Do not recreate utility styles with `@apply`
  component classes. Reuse components or static class strings for repeated utility combinations.
- Respect reduced-motion preferences. Explicit user choices may override the default.
- Keep interface styling consistent with the 1980s flight terminal: phosphor/amber theme tokens,
  open flight instruments, framed maps/menus, the bundled mono font, and shared `InstrumentButton`
  states. Keep essential readouts legible and CRT texture static; do not add flicker or fake fuel,
  damage, or weapon telemetry.
- Use local assets where possible. Keep client `VITE_` configuration public and explicitly typed;
  never place secrets in browser environment variables or commit `.env` files.

## State, rendering, input, and simulation

- Zustand owns discrete settings and UI state. Subscribe to individual fields with selectors.
- Never update React state every animation frame. Do not store per-frame transforms in Zustand.
- Write animated transforms to Three.js refs in `useFrame`; reuse vectors and scratch objects.
- Update frame-rate scalar shader uniforms through the mounted ShaderMaterial ref. Fiber copies
  uniform wrappers from props; updating the original numeric prop wrapper does not update the GPU.
- Keep simulation independent of React, DOM events, stores, and the renderer. Use engine/math for
  flight vectors/quaternions; do not introduce Euler-based orientation integration.
- Keep input collection, simulation integration, rendering, and HUD presentation separate.
- Use metres, seconds, radians, local forward -Z and up +Y. `FlightController.step` consumes explicit
  input snapshots and fixed dt. `FixedStepLoop` runs at 120 Hz with a 0.1-second/12-tick catch-up cap.
- Shared flight tuning lives in `engine/simulation/config.ts`, combat/AI tuning in
  `engine/combat/config.ts`, and the catalogue in `engine/world/systems.ts`. Feature configuration
  explicitly re-exports shared values and owns presentation tuning. Never import features on the server.
- Offline `FlightSession` composes exploration and combat, owns the player controller and browser input;
  `CombatSimulation` steps that same controller and NPC controllers once per fixed tick. Presentation
  consumes interpolated poses. Celestial colliders advance from explicit analytical time before each tick.
  Cameras must never mutate simulation state. Telemetry snapshots are scalar and read-only.
- In multiplayer, Colyseus runs a configurable 30 Hz authority loop with shared physics substeps;
  each recipient defaults to 20 Hz relevance-filtered snapshots. MultiplayerWorld owns players/AI,
  combat, celestial time, safe spawns, statistics and restrictions. Clients send bounded intentions,
  never position, damage, hit or configuration mutations. Validate messages and protocol versions.
- The browser predicts flight only, restores complete authoritative state and replays unacknowledged
  inputs. Never replay weapons/effects during reconciliation. Preserve bounded input/snapshot buffers,
  sequence acknowledgement, neutral timeouts and rate limits. Keep correction smoothing in presentation.
- Maps, pause, blur and visibility loss clear multiplayer fire/steering immediately but do not pause
  server time or grant menu immunity. Server death/respawn controls health. Keep remote ships on the
  shared asset/origin path; name/readout publication remains at 10 Hz. Replicate compact archetypes.
- Travel uses single-use destination-bound server permits and preserves health/statistics. Keep the
  source until admission, adopt a safe destination after admission, and never let late async work
  resurrect a cancelled/disposed journey. Reconnect must recover transfer holds or cleanly rejoin.
- Guest IDs/tokens are temporary, per-tab and in memory. Do not add accounts or persistence without a
  task requirement. Never claim production/large-scale capacity from short local load tests.
- Rooms match by realm, instance pool and system. Validate the same scope on direct join and travel
  admission. Test multiplayer requires explicit loopback opt-in. Namespace reconnect tokens by
  endpoint, realm and pool. Test settings never write Main's last-system profile.
- RealmLauncher owns cancellable launch readiness. Key the flight deck per launch or scenario reset
  so the old session, workers, WebGL resources, input, audio and network clean up. Keep flight
  imports behind desktop realm selection. Guard developer controls at the action boundary.
- Use the default Vite mode for repeated realm switching and heap measurements. Fast Refresh in
  `--mode editing` retains old Fiber canvas roots and changes those measurements.
- Publish flight/combat HUD telemetry at 10 Hz, not at the simulation/render rate. Keep discrete state
  in Zustand. Keep collision/gameplay coordinates independent of render-origin changes. Bound ships,
  projectiles/effects/events and audio voices; clear encounters and reinforcement timers on
  departure/reset/disposal. Encounter delays consume active fixed ticks; preserve patrol slot IDs on
  respawn and revalidate spawn clearance against the current world. Practice remains finite. Preserve player
  damage across jumps, and clear held fire on every pause path.
- Pause on Escape or renderer error. On focus or visibility loss clear held flight keys and
  mute audio. Keep flight and autopilot running by default. The per-realm Pause when unfocused
  option holds solo flight and preserves its route until visibility and focus return.
  Preserve the selected throttle and offline velocity when releasing controls. In
  multiplayer, a pause supersedes queued steering and fire while server physics keeps running.
  Remove active listeners when paused and all listeners on unmount. Open the pause menu only on
  Escape outside maps, including during jumps. Maps release manual controls while flight and
  autopilot continue. Preserve the active route revision across map tabs and on close.
  Restore active flight on focus and visibility return, keeping pilot input blocked in maps.
  Start piloting when the renderer is ready and the window is visible and focused.
  Unlock audio on user input. Piloting uses the keyboard.
  Menus and maps retain pointer interaction. Reset flight must reset interpolation and snap the camera.
- Keep logical double-precision system coordinates independent of the 1024 m render-origin grid.
  Rebase the camera's existing position before follow damping. Compute HUD distances in logical space.
  Cull/zero far celestial/beacon render transforms; camera-relative effects must remain bounded.
- World definitions must stay JSON-serializable with stable system/body IDs, parent-relative positions
  or explicit analytical orbits, distinct finite galactic coordinates, normalized spawn quaternions,
  and safe arrival anchors. Validate at the preparation boundary. Celestial time is explicit and
  keeps advancing in maps during flight. Avoid random or frame-accumulated moon transforms.
  Parent axial spin must not drag children around.
- Keep hyperspace timing independent of rendering, audio, promises and stores. ExplorationSession
  owns abort/generation tokens and atomically commits prepared systems under the opaque tunnel.
  Gate exit progress on the matching destination scene's first frame; stale source frames cannot
  release the mask. Preserve camera-relative pose/FOV across handoff. Late async results must not
  revive cancelled/disposed journeys. Before commit, failure retains the source; after commit, abort
  holds a safe destination. Reset cancels before respawning.
- Jump poses follow bounded analytical paths outside fixed-step physics. Derive headings from shared
  galactic coordinates; a blocked direct bearing may use a shared bounded clear departure heading.
  Settle onto the galactic arrival bearing under full coverage. Check complete configured entry
  and exit distance sweeps including rings and moon motion. Heavy braking follows world reveal. Match
  exit velocity and throttle at the physics handoff. Keep foreground ship/cockpit/exhaust visible;
  order star trails before celestial transparency, then the tunnel mask before exhaust.
- Keep the 10.2 tunnel pass camera-relative and bounded. Restore the prior target and count
  offscreen draws. Hide source scenery only in fully covered HYPERSPACE. Render the destination
  behind the mask in EXITING. Keep the tracking shot chase-only and centered by commit.
  L cycles the lane display only during active travel. Profile without capture and verify
  the two crossings and cockpit separately. See docs/milestones/milestone-10.2.md.
- Scale transit from shared galactic light-year distance. Publish journey progress/ETA at 10 Hz;
  count active holds separately from planned progress. Validate source and receiver corridors over
  their complete transit/preparation/readiness windows, including the backwards client lead-in and
  authority spawn offsets. Reuse cached facility extents for moving/rotating station bounds.
- Blocked courses keep normal flight active with a bounded local escape suggestion. Never request
  a network permit while obstructed or auto-engage when clearance appears; Tab/button confirmation
  revalidates the lane. Normal stars and stretched trails remain at sky depth, occluded by solid
  planets, moons and foreground geometry. Composite atmosphere and the tunnel over the star field;
  keep the tunnel's logarithmic 80 m boundary independent of trail visibility and readiness.
- Use the shared reticle to offer a Travel or Combat contact for Tab to lock. N cycles combat
  targets and X clears navigation and combat targets. Tab confirms the displayed action, including
  takeoff, engaging autopilot or cancelling a landing. Autopilot handles departure
  and landing on a selected route. R/V command manual lift and descent. Double-tap S to hold position
  on autopilot. Tab or W resumes the route. T toggles synthetic vision. K/U/P/I/J are unbound.
  Space fires during unlocked flight. Escape works even with a
  button focused, and Tab retains normal focus navigation inside maps and from focused controls.
- Navigation shortcuts are separate discrete listeners owned by FlightSession, including while maps
  pause movement listeners. Maps contain focus. Block maps and steering during jumps. Offline jumps
  pause while the flight menu is open and respect Pause when unfocused. Keep background ticks
  bounded and require a real destination readiness frame even when hidden. Multiplayer travel follows the normal
  multiplayer convention of releasing controls while the server keeps running.
  Keyboard flight returns after arrival when the usual flight input conditions are met. Preserve
  the inverted pitch and arrow-roll/QE-yaw mapping unless requested otherwise.

## Planetary and landing contracts

- Use shared `engine/planetary/config.ts` for gravity assistance, drag, atmospheric handling, transit
  and manual descent limits. Planetary forces run inside the existing FlightController, once per tick.
  Keep the terrain response velocity when feeding corrected motion through the sphere solver.
- Surface state includes a rotating body-local anchor/orientation. Never teleport to simulate entry,
  landing or takeoff. Landing requires safe velocity/attitude/slope and nearby-ship clearance.
- Use FlightController.surface.phase for all terrain and pad landings. Share descent guidance,
  touchdown checks, settling and takeoff. StationSimulation owns exclusive pad leases, approach
  clearance and departure corridors. Retain leases through takeoff and reconnect grace. Release
  on approach disconnect, removal or destruction. Flight-locked ships cannot fire or steer.
  Services require a live landed ship and matching pad occupancy. Keep legacy protocol 34
  labels at the network boundary.
- Shared lift commands are planet-relative near landable worlds and retain persistent surface
  coasting with an altitude-based speed envelope. R/V control vertical motion. Landing occurs at
  safe terrain contact under pilot control. Autopilot selects a validated free berth on approach.
  All pilots use one persistent throttle. W accelerates up to the fitted limit. S brakes.
  Release to hold speed. Double-tap S to stop, or press S again from rest to reverse.
  Keep stabilization, gravity compensation and contact collision sweeps active. Use the
  fitted drive, braking and steering curves for manual flight, guidance and prediction.
  Hyperspace hands off at fitted maximum speed with matching throttle. Clear the fitted
  ship's braking distance ahead of the exit. Weapons follow their cooldowns, and the
  railgun charges before firing. Shields regenerate after the damage delay in flight.
  Powered flight burns fuel. Empty tanks cut manual thrust. Tab suggests
  validated operations. Surface coasting retains radial momentum; damp tangent
  drift without erasing coasting. W/S leave surface mode; reset, relocation and landing
  clear it. Preserve ordinary space controls.
  Movement cancels an automatic approach. Shift+Tab requests manual clearance or hands over
  a cleared approach without changing the assigned berth, leg or motion. Discard old input
  on handover. Pause or disconnect cancels unfinished approaches.
  Opening the map cancels manual pad requests and preserves approaches under active autopilot.
  ETA is a 10 Hz estimate of continuing the shared descent profile, not guaranteed arrival time.
- The versioned protocol transports validated throttle adjustment
  and selected throttle, fuel, surface state, pad reservations and
  bounded shared occupancy. Keep
  positions as doubles; clients never assign coordinates, landing outcomes or repairs. Share seeds.
- Civilization/settlement generation and biome/weather queries remain pure engine/planetary code.
  Preserve explicit landing eligibility, ocean settings and hazard/airspace lists when applying
  archetype defaults. Solid terrain collision is independent of landing eligibility.
  Validate developed capitals/regional counts, dry/sloped placement, spacing, surface anchors and budgets.
  City collision boxes come from the same seeded layout as rendering. Terrain grading and ocean
  boundaries remain shared; liquid contacts cannot ground a ship. Surface port velocity includes spin.
  Weather uses body-local coordinates, seeds and explicit world time; never use Date.now/Math.random.
- Ambient traffic is authoritative near cities (one/two/three per outpost/regional/capital, maximum
  three overall), command-driven and non-firing. Routes cross the local area behind pad approaches
  and finish near the 12 km boundary. Traffic uses the existing friendly hull archetype; the
  network players count remains connected guests. Keep total ships <=42, clear traffic on departure,
  bound destroyed-slot cooldowns, and keep distant decorative traffic outside the gameplay range.
- Navigation IDs span bodies, stations, cities, zones and landmarks. Keep chart/HUD ranges and safe hyperspace
  corridors consistent with changed radii, physical atmospheres and station collision geometry.
- Use logarithmic depth for the 20,000 km far plane. Custom world/foreground shaders must use matching
  vertex/fragment depth chunks and common helpers. The atmosphere sky must depth-test behind solid
  geometry; the hyperspace mask uses an 80 m logarithmic foreground boundary.
- Shadow casters use the shared projected-depth material from `engine/rendering/shadowDepth.ts`;
  logarithmic camera depth must not enter shadow comparisons. FlightWorld owns that material.
  Keep tunnel shadows to one 512px map and the visible player hull/cockpit; no per-NPC shadows.
- Copy scalar quaternion components across engine/Three boundaries. Three.multiply reads private
  fields; do not pass an engine quaternion into it. Test actual renderer-math boundary conversions.
- QA fixtures live only in scripts/planetaryVerification.ts / planetaryFixtures.ts, never game protocol
  or normal authority. Distinguish fixture-assisted browser checks from continuous manual flight.
  Use LOAD_SCENARIO=low/station/descent for representative load and record actual hardware/viewport limits.

## Performance and resource lifetime

- Dispose of Three.js resources correctly. Fiber handles declaratively mounted geometry/materials;
  explicitly manage ownership and disposal of manual textures, render targets, and shared caches.
- Clean up event listeners and effects. Verify lifecycle logic against React Strict Mode.
- Fiber owns declarative exhaust/environment resources. FlightWorld owns the shared spacecraft GLB
  library; retain it across jumps, suppress per-ship disposal and release/evict it on final teardown.
  Do not double-dispose shared resources or recreate geometry in the frame loop.
- Each SystemScene explicitly owns/disposes its shared sphere geometry; primitive geometry attachments
  are external resources. Fiber disposes body materials/rings and per-scene declarative resources.
  Stop/disconnect recorded and synthesized audio voices on abort. Cache decoded local stems across
  jumps; invalidate pending playback on cancellation and abort fetches/release buffers/context on
  teardown. Keep audio optional and independent of the journey clock. Keep effects reusable across jumps.
- `FlightSession` owns the shared normal-flight audio mix. Engine/combat adapters receive it at
  composition and dispose only their own voices; close the shared context after both adapters.
  Keep three active enemy engine loops, with fading voices included in the overall cap. Project
  audio in logical space and consume muted/paused effects without replaying them. Keep weapon/hit
  cues above the engine bed.
- Avoid per-frame allocations, unnecessary rerenders, and expensive graphics features without profiling.
- Keep device pixel ratio bounded. Terrain uses a 150-leaf quadtree, 256-patch retention target and hard 384-patch cache ceiling;
  retain parent coverage until all four siblings are resident, morph splits and merges, and stitch
  mixed LOD seams across cube faces. Stream one nearby solid body with exit hysteresis. Dither the
  globe and terrain together once roots cover it. Restore full globe coverage before releasing
  outgoing terrain during a body handoff. Cities retain orbital footprints and admit up to
  sixteen detailed blocks progressively. Generate city layouts and transport ribbons in workers.
  Facilities are capped at 16/system, 32 ports/system and 512 boxes/facility. DPR is capped at 1.5. Terminate workers and dispose
  cached resources on teardown.

- Surface revision 8 shares seeded height, liquid datums and biome rules between authority, terrain
  workers and orbital map baking. Keep the height-only physics path independent of cover/scenery
  queries. Preserve the
  authored anchor distinction: generated sites require suitable natural terrain; authored sites
  require dry, safe engineered foundations. Never derive authority height from a GPU map.
- City rules and checks live in [Milestone 10.0](docs/milestones/milestone-10.md). Keep street exits, lot
  paving, parks and the retained Helios basin in the same city tangent frame. The apron and
  three capital approach lanes stay clear. Use stable city/block/lot keys for damage and
  every collision part. Rebuild a facility from the intact plan and validated CityState at a
  scene boundary. Preserve immutable collider cache keys. Bump the city snapshot version if
  keys change meaning. Never accept damage, ownership or capture totals from a client.
  Exercise both intact and recovery starts in Cities & Weather after city changes.
- [Night flight](docs/milestones/milestone-10.1.md) uses shared world time and body rotation. Pelagos
  rotates at 0.00006 rad/s. Use the actual moving ground velocity for terrain and pad landing
  tests. Keep time offsets in authored laboratory starts. Never move the sun independently.
  Compute city power against the intact plan. Keep emergency guidance independent, use one
  bounded point batch per active city and avoid per-window lights or shadow maps. Check orbit
  through landing, Western Ridge and the grid drill with the `lighting` browser suite.
  Keep hull reflectance separate from self-lit markers. Compare the same paint in daylight,
  night, blackout and moonlight. Share the flight lighting uniforms across ship LODs and
  preserve one unshadowed landing light with a matching terrain cone. In hyperspace,
  use the tunnel's existing light direction and pulse for hull reflections. Verify both
  the blue highlights and the return to local lighting in the `travel` browser suite.
- Inland lakes and rivers use bounded catalogue recipes. Use `waterLevel` and `surfaceHeight`
  for liquid checks, scenario clearance and navigation. Cache the shared path and cross sections
  for the terrain cut, river surface and chart. Keep coastal depth maps, reflections and valley
  mist in presentation. Tie nearby scenery and outlet coverage to the active terrain blend.
  Match protocol version 34 on both ends. Test changes to river cuts above the source, across
  both banks and below the estuary. Protect surrounding lake rims and authored foundations.
  Keep biome moisture separate from the liquid contact test.
- SystemScene starts PlanetGeneration's two workers only when a system has terrain and cancels
  jobs on teardown. Queue short atlas strips behind visible terrain, coalesce requests by resource
  and shared surface revision, and discard obsolete results. Published textures survive their
  overlap and React replacement.
- Use shared projected-size helpers in engine/rendering for new object LOD. Retain the current
  representation until its replacement is resident. Preserve stable IDs, seeds and bounded
  ownership through hysteresis and reversible blends. The destination scene must render a frame
  behind the hyperspace mask before releasing it. See docs/seamless-rendering.md.
- Scenery selects up to 32 projected tiles per nearest body, split between local cells and regional
  groups. Retain up to 32 tiles per tier, cap scenery jobs at seven and preserve the 4,096
  mesh-instance budget. The separate meadow/orchard crown buffer uses at most 1,936 packed
  records per regional tile (16 local cells × 121 candidates). Count both quads in geometry
  budgets and report crowns separately. Keep packed slots aligned with the same local candidate,
  including its tint and rank. Never hide a card until its replacement has batch capacity.
  Rebuild and validate the canopy atlas when the alder or fir recipe changes.
  Regional groups sample the same local candidates by stable ID. Keep selection independent
  of terrain LOD and graphics presets. Use the same canopy field for placement and distant shading.
  Scenery excludes facilities, roads and liquids and uses depth-tested dither. Keep it
  decorative in flight. On foot, use the seeded trees, garden rows and rock clusters
  for collision independently of render residency and graphics settings. Reserve nearby
  solid models before distant detail. Share street paving and apron ramps with paw support.
  Only the nearest city streams up to 16 full-detail blocks. Shared building recipes own both mesh
  parts and collision boxes; preserve pad frames and keep the 512-box facility ceiling.
- Track incremental planetary GPU allocation estimates, including texture mipmaps, against 32 MiB.
  Keep the 180-draw/350k-triangle reference budget. Profile 60-second foreground frame intervals at
  1920x1080 CSS / DPR 1.5; separate cold generation and never infer universal hardware guarantees.
  Compare Alder Bend, Silver Run and Western Ridge from the production chase camera at fixed
  graphics. Check near-bank detail, receding tree silhouettes and filtered mountain coverage.
  Pair these frames with moving river, forest boost and entry captures. Report p95 and p99,
  missed tiles and peak geometry even when average FPS is good. Keep cloud shading and shadows
  on the same planet-local lattice and explicit simulation clock.
- Keep weather on the shared body-local climate and explicit simulation clock. Rotate cloud
  height, wind and sun into the same frame. Keep the 64³ RG8 noise lattice shared with shadows.
  Only the nearest detailed solid body can own cloud history. Budget both target pairs, reject
  stale history on cuts, release on resize or retirement and retain the orbital fallback.
  Preserve the 32 MiB planetary ceiling. Run the [weather flights](docs/milestones/milestone-9.5.2.md)
  including the in-cloud reversal, sunset, boost and preset changes. Keep GPU timing queries
  out of frame pacing runs. Never infer GPU time from FPS or feed visual density to authority.
- Preserve the landing and orbital views when changing aerial shading. Keep relief and coastal
  depth on useRegionalMap with shared body-local heights, independent strip jobs, bounded
  overlap and a valid fallback during loading. Never feed shading normals back into gameplay.
  Compare Elysium at 1 and 2.5 km in motion and Boreal at 55 km. Repeat the night coast,
  Silver Run and deep orbit controls. See docs/milestones/milestone-9.5.1.md for capture commands.
- Use the production asset decoder and deterministic planet-local identities for authored scenery.
  Keep the orbital forest cover, regional canopy and instanced silhouettes in agreement. See
  `docs/milestones/milestone-9.5.md` for reproduction commands and the current art checkpoint.

## Production assets

- Keep every animal character non-humanoid across the roster. Model species-specific anatomy,
  posture, movement and contact points. Dogs use four paws, articulated tails and canine gaits.
  Fit equipment, seats and interactions to the animal. See the [anatomy study](docs/milestones/milestone-13.md#anatomy-and-silhouette-study).

- Use the common Blender workflow for authored spacecraft, interiors, equipment and modular
  architecture when it improves the result. Keep planetary geography, placement, effects and
  other efficient runtime geometry in their existing systems.
- Follow the [asset standards](docs/asset-pipeline.md). Preserve metres, Blender +Z up/+Y forward,
  glTF +Y up/-Z forward, stable root and socket names, compatible pivots and separate collision
  proxies. Keep authority independent of visual LOD.
- Keep source recipes and editable Blender scenes with licensing information. Generate bounded
  PBR assets, reuse textures, validate hashes, attachment transforms, LOD extents and budgets.
  Use the shared projected-size dither and release renderer resources at the last lease.
- Run `npm run assets:validate`. Inspect authored assets in the Asset Library,
  playtest assets integrated into flight and record measured performance and limitations before
  adopting them across the game.

## Spacecraft and ownership

- The Blender production pipeline established in Milestone 8.9 is the primary workflow for
  authored spacecraft, cockpits, visibly fitted modules and mechanical parts. Runtime effects and
  procedural environments still use the existing rendering systems. Refer to
  `docs/asset-pipeline.md` and `docs/milestones/milestone-9.md` before adding a hull or a part.
- Put serializable manufacturer, model, equipment and loadout contracts in `engine/fleet`. Offline
  and server use the same Fleet actions and derived tuning, including condition, ballast and
  power. Browser prediction consumes the same fitted configuration. Keep transactions independent
  of React, the renderer and time. Only the server issues multiplayer credits or changes ownership.
- Each new ship needs an original silhouette, coherent manufacturer construction, a cockpit, typed
  factory fit, matching dimensions and sockets, a collision proxy and an authored LOD path.
  Keep metres, local forward -Z and up +Y. Match the fitted landing-contact plane to the deployed
  gear and keep visual LOD independent of collision. Preserve asset-source and editable Blender files.
- Keep fleet repositories private and authoritative. Persist credits, installed parts and ownership
  together. Validate pad leases, accepted model sizes, revisions and idempotent request IDs.
  Serialize deployment ownership across reconnect and travel. Store bearer fingerprints on the
  server. Do not log credentials, transmit them to other pilots or put them in the web build.
- Protect Main from Test Realm activity. Development fleets use disposable local state or the
  separate loopback authority store. Verify real UI play, model swaps, remote paint/loadout,
  resource release and browser frame-time percentiles. Use `npm run verify:fleet` and the existing
  production asset benchmark. Record fixtures, hardware, sample windows and unverified cases.

## Pilot operations

- Protocol 34 requires matching clients and authority. Keep private fleet commands, squadron
  directory revisions and fast combat snapshots separate. Never expose a fleet token or owner
  fingerprint through social data. Route radio only to the same realm and instance pool.
- Keep gameplay in engine/fleet and engine/combat. Credit progress only from admitted travel and
  attributed simulation events. Persist freight, mass, active hull, parcel, career and credits
  atomically. Preserve migration of older private fleets and test duplicate receipts and reconnects.
- Daybreak and Halberd occupy the existing ship budget. Keep wing AI, fire and section damage in
  the simulation. Only a stationary surviving carrier can lease decks. Never store a ship at a
  transient carrier. Preserve normal patrol and free-flight behavior.
- Rebuild the validated animal index with npm run assets:characters. Respect reduced motion, load
  animations only where used, and keep source provenance in public/assets/characters.
- Keep the [character tracker](docs/character-tracker.html) synchronized when profiles, artwork,
  rigs, clips, equipment, voice assignments, dialogue, contacts or fleet roles change.
  Run `npm run characters:sync` and include the updated roster and tracker with the change.
  Verify with `npm run characters:check` (also in CI). Dev startup refreshes both automatically.
  Edit the source assets and scripts/characterTracker.ts, never the generated inventory block.
  Maintain gear notes and species-specific movement plans in scripts/characterCoverage.ts.
  Preserve stable character and review IDs. Keep the player separate from named roster counts,
  distinguish planned clips from embedded clips, and keep personal checks and voice auditions
  out of shared progress. Verify offline browsing and Vite previews after tracker changes.
- Exercise scripts/playtestOperations.mjs against an isolated server and disposable database.
  See docs/operations.md for modes, authority checks, benchmark commands and limits.

## Tests and verification

- Add meaningful behavior tests for changed math, simulation, state transitions, and bug regressions.
  Include sustained cannon cadence/range, AI reaction/retreat constraints, serializable state/events and
  safe all-system reinforcement scheduling when those contracts change. See docs/milestones/milestone-4.md for
  the consolidated acceptance record; keep it and README current.
- Prefer pure unit tests. Do not add tests that merely mirror JSX or implementation details.
- Run relevant checks after changes. For a foundation/configuration change, run:
  `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build`.
- `npm run format` applies formatting, import organization, and safe lint fixes. `npm run check`
  runs lint, tests, and a type-checked build. Keep all scripts working.
- For multiplayer changes, run real-server integration tests and 2/8/16-client load tests where feasible;
  report tick time, binary bandwidth, latency, CPU/RSS and overruns. For visual/input changes, verify
  the running app, controls, smaller desktop windows, and browser console. For startup changes, also
  verify the unsupported-device notice with phone and tablet emulation.
  Unit tests and successful compilation do not prove WebGL rendering works.
- For exploration changes, exercise target selection and the Solara → Vesper → Aether → Solara
  journey, both cameras, map suppression/focus, abort/reset, and the fully masked system handoff.
- Report checks actually executed and any verification limits. Never claim unexecuted checks passed.

## Dependencies and documentation

- Avoid unnecessary dependencies. Evaluate version and peer compatibility before installation.
- Use current stable, mutually compatible versions; keep React and Fiber compatibility aligned.
- Three.js is pinned to r182 because Fiber 9 constructs `Clock`, deprecated by newer Three releases.
  Remove the pin only after checking a stable Fiber release and verifying a clean browser console;
  update the matching Three types and README together.
- Never force peer resolution or disable audits to hide an incompatibility.
- Commit `package-lock.json` with dependency changes. Do not introduce another package manager.
- Keep README accurate, including commands, prerequisites, roadmap progress, and known limitations.
- Keep numbered milestone plans and acceptance records in `docs/milestones/`. Shared guides,
  verification assets and benchmarks stay in their existing locations under `docs/`.
- When adding, changing, reordering or retiring a milestone or phase, or completing work on one,
  update `docs/milestones/README.md`, the roadmap data in `docs/roadmap.html`, the relevant
  milestone docs and the project README summary together.
  Preserve stable checklist keys across renames and reordering. Keep document links current.
- Use **Awaiting Main Integration** in `docs/roadmap.html` for outstanding migration work.
  When touching an existing prototype outside Main, keep its milestone's `awaitingMain`
  entry current with the playtest location (`location`), scenario link (`test`) and next
  step (`next`). List only the remaining work. Remove the entry when verified in Main
  or retired. Check the rendered section and links. Features developed directly in Main
  and test scenarios need no entry.
- Mark phases complete only when their acceptance criteria are verified. Record partial progress
  in the tracker source and reserve `shipped: true` for the full documented scope. Browser-local
  checks are personal. Verify default progress, phase counts and links in a fresh browser context.
- Update architecture notes when responsibilities, resource ownership, or simulation boundaries change.
- Update these instructions when repository conventions change. Do not describe unimplemented systems
  as existing functionality.
