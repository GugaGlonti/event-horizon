# Milestone 13 — Characters & On-Foot Exploration

**Proposed implementation plan.** Walking, physical pilots and the laboratory below are planned
features. The [flight manual](../flight-manual.md) describes the playable build.

Land the Peregrine in Survey Hangar 1. See the pilot unstrap, step down onto the deck and
look up at the hull. Walk past Socket's workbench to Pip, who has a question about a crate.
Run a maintenance check, climb back into the same ship and fly out. The player should be able
to turn around at any point and recognize where they have just been.

[First playable flight](#first-playable-flight) · [Implementation phases](#implementation-phases) · [Simulation and ownership](#simulation-and-ownership) · [Test Realm](#character--interior-laboratory) · [Release criteria](#release-criteria)

## Proposed roadmap

| Milestone | What the player gains | Boundary |
| --- | --- | --- |
| **13 · Characters & On-Foot Exploration** | A customizable physical pilot, visible crews, walking, entering and leaving the player's ship, working terminals and face-to-face conversations | Supported hangars, station rooms and surface locations. Establish the movement and interaction rules first. |
| **[14 · Story & Missions](milestone-14.md)** | Character markers, authored conversations and cinematics, choices, checkpoints and the seven missions of A Small Favor | Reuse the same player, NPCs, rooms, interaction targets and animated radio portraits. |
| **15 · Expanded Interiors, EVA & Boarding** | Larger connected ship interiors, airlock traversal, free movement in vacuum and boarding other vessels | Extend the frame transitions and boundary checks proven in 13.8. |
| **16 · Ground Combat & Advanced NPC Behavior** | On-foot encounters, combat reactions, tactics and more complex crew behavior | Build on tested walking, perception, obstruction and ownership rules. |

Keep existing flight, trade, contracts and multiplayer available. Start walking in a disposable
solo Test Realm, then enable verified ship and site combinations in offline Main. Multiplayer
walking needs a separate authority and protocol review. The current protocol stays at 34.
No ground weapons, unrestricted vacuum exit or story progression in this milestone.

## First playable flight

Build **one complete hangar visit before scaling the art or world**. Phases describe work
areas. For this first test take the minimum working parts of 13.0–13.4, 13.6 and 13.7 together.
Defer additional species, extra hangars and terrain to the next pass.

**Use existing geometry.** Start in Solara at `solara-orbital`, Survey Hangar 1 (`hangar-1`).
The [station definition](../../src/engine/stations/stations.ts) places the port at local
`[0, -34, 70]` and the top of the hangar floor at local Y = −40 m. The port describes a ship
pose. Find the foot contact on the floor and verify the actual gear and step heights in the
production P-8 model. Keep the centreline and forward approach clear. Use a protected side
walkway with a bench, a maintenance terminal, a crate and two distinct interaction positions.

| Step | Player action | Observable success |
| --- | --- | --- |
| 1 | Fly the starter P-8 Peregrine into the hangar and land through the usual clearance flow. | The berth has one occupant. The selected pilot is visible through the canopy. |
| 2 | Request exit after the ship settles. Watch the canopy, pilot and access steps. | The camera follows to deck height. One player stands beside the deployed gear. The ship stays parked. |
| 3 | Walk around either wing, turn under it and approach Pip. | The camera clears the hull, feet stay planted, and the prompt identifies Pip rather than a nearby object. |
| 4 | Talk to Pip, dismiss the exchange and speak to Socket. | Both actors look toward the player, animate independently and resume their tasks afterward. No campaign flags or money change. |
| 5 | Use the maintenance terminal to inspect the parked hull and request an available service. | Show actual condition and a quote. A confirmed repair or refuel changes the real ship and ledger once. Use a worn test fit for a paid request. |
| 6 | Walk back, board, close the canopy and take off. | The pilot occupies the seat, the old flight view returns, and the berth releases only after normal departure clearance. |

Run twice. First start already landed to iterate on animation. Then start outside the station
and complete the entire flight with ordinary controls, without reset, a second flight deck,
a black transition hiding relocation or a menu-only shortcut. Require the second run before
adding another site. Keep both starts for regression testing.

## Implementation phases

### 13.0 — Stylized characters and rigging

**Deliverable.** Pip, Socket and a distinct prototype player can stand together at the right
scale, speak, walk and sit in the P-8. Match the [portrait library](../../public/assets/characters/README.md)
and preserve the existing expressions and animated radio clips.

- Create a standing lineup, side views, costume sheets and a head-and-shoulders comparison.
  Retain Pip's large ears and short stature, Socket's wiry muzzle and work clothes, and a
  readable player silhouette in a flight suit. Establish proportions with the cockpit, door
  handle, workbench and handrails in the same scene.
- Build editable Blender sources using the [asset standards](../asset-pipeline.md). Work in
  metres with the existing axis conversion. Publish named seat, grip, foot, head and gaze
  anchors and validate bind poses, bone weights, clip names and animated bounds after export.
  Keep collision dimensions independent of skinning and visual level of detail.
- Share torso and limb controls where anatomy permits. Author muzzle, ear, brow, tail, wing
  or beak movement per species. Prepare idle, blink, turn, walk, jog, stop, sit, stand, grip,
  climb, talk, listen and laugh clips. Match neutral, happy, angry, serious and stressed speech.
  Treat feathers and fur as shaped masses with restrained highlights.
- Exercise the actual GLB decoder, compression and cloned skeletons. Compare two instances
  playing different clips. Share immutable resources, keep mixers and pose state per actor,
  and prevent one speaker's face or outfit changes from affecting another.

**Gate.** Review front, profile, walking and cockpit captures under hangar, daylight and night
lighting. Check hands on grips, feet on the floor, ears inside the canopy and readable
expressions at conversation distance. Approve this set before expanding the roster.

### 13.1 — A customizable player

**Deliverable.** A pilot keeps the same recognizable appearance while seated, walking and
talking. The player has a separate identity from the named cast.

- Start with one production-ready body and interchangeable species-appropriate heads,
  markings, coat palettes, flight suit colors, insignia and helmet options as assets pass
  fit checks. Preview standing and seated poses before confirmation. Bound combinations to
  the supported skeleton, animation and capsule dimensions.
- Store a versioned appearance record of validated catalogue keys on the local pilot. Keep
  callsign, affiliation, wing assignment and current radio portrait independent. A legacy
  portrait of Pip stays valid and never makes the player the NPC Pip. Give older pilots a
  neutral player preset and a dismissible prompt to customize.
- Maintain one player entity across cameras. Render the seated body for exterior shots and
  suppress only clipping head geometry for first-person cockpit views. Keep hands, suit,
  helmet choice and shadows consistent. Restore visibility on exit and camera changes.

**Gate.** Reload a customized career, load an old fleet, change ships, speak to an NPC with
the same legacy portrait and recover from a missing optional accessory. Neither the NPC nor
a saved fleet should inherit the wrong identity.

### 13.2 — Third-person movement, camera and animation

**Deliverable.** Walk, jog, turn, stop and negotiate ramps in a moving local frame. Start
with keyboard controls and a third-person follow camera. Keep the desktop-only entry gate.

| Context | Proposed input | Result |
| --- | --- | --- |
| Seated and safely landed | G or a labeled Exit ship action | Begin the checked exit sequence. Tab remains takeoff. |
| Walking | W/S and A/D, Shift to jog | Move relative to the camera tangent to the floor. Normalize diagonals. |
| Walking | Arrow keys | Orbit and pitch the camera with bounded pitch and a recenter option. |
| Walking | E | Perform the displayed interaction. Ignore key repeats and require release across mode changes. |
| Menu or conversation | Tab, Shift+Tab, Enter, Escape | Traverse controls, confirm or dismiss. Restore the previous input owner on close. |

Keep these bindings scoped. E still yaws during flight. Escape keeps its existing map and
pause behavior. Leave jump, crouch and weapon actions unbound until a route needs them.

1. Add a pure fixed-step character controller with a swept upright capsule, relative velocity,
   orientation, support reference and grounded state. Start with a configurable 0.30 m radius,
   1.70 m total standing height, 0.22 m step and 40° walkable slope for the prototype player.
   Tune these proposals against the asset and stairs. Smaller NPCs need fitted dimensions.
2. Resolve the earliest blocking contact, slide remaining motion and cap contacts per tick.
   Allow a step only if upward clearance, forward sweep and walkable support all succeed.
   Include head clearance, downward probes, ledges and an overlap recovery limit. On steep
   surfaces allow a controlled downhill response. Never climb walls by repeated stepping.
3. Derive up from station deck orientation or the planet's radial frame. Apply the supporting
   frame's actual motion and gravity once. Smooth visual tilt separately. Match relative speed
   to walk and jog blends, plant feet on contact and use authored turns for large heading changes.
4. Sweep the third-person camera toward its desired offset, shorten against obstacles and ease
   back after clearance. Rebase before damping. Respect reduced motion by disabling head bob,
   abrupt zoom and ornamental camera motion. Interpolate from authoritative snapshots.

**Gate.** Repeat the same input trace at different render rates. Test corners, ceiling
clearance, shallow stairs, steep ramps, door thresholds, an origin crossing and a rotating
platform. Report drift relative to the deck and any penetration or uncommanded travel.

### 13.3 — Physical entry, exit and parked ships

**Deliverable.** Board the player's own landed ship using a visible path from seat to deck
and back. Preserve its identity, position, fuel, condition, cargo, paint and berth.

| Transition | Required evidence | Failure handling |
| --- | --- | --- |
| Seated → exiting | Live deployed hull, `surface.phase === 'landed'`, matching occupancy where applicable, no active transfer, safe supported environment, clear access path | Stay seated and explain the first blocker. |
| Exiting → on foot | Open access mechanism, validated swept path through seat, sill and step anchors, and dry supported foot placement | Hold at a safe mark if briefly blocked. Reverse along a checked path if cancelled. |
| On foot → entering | Same owned ship, reachable entry point, free seat, clear path and explicit interaction | Remain on foot if the doorway is occupied or the ship is unavailable. |
| Entering → seated | Pilot secured, door closed, collision clear and control ownership committed | Keep the ship flight-locked until the sequence finishes or returns safely to the deck. |

- Author a canopy and step or ladder solution for the actual P-8. Compare its footprint with
  the contact plane, cockpit and overhangs. Use local path samples and checked character
  motion for traversal. Animation follows the authorized progress. An animation ending alone
  cannot grant control. Preserve the same player across the handoff.
- Keep the parked ship in the existing combat, landing and station simulation. Continue
  following the pad or rotating terrain. Use a detailed pedestrian hull proxy so the pilot
  can walk under a wing without passing through a strut. Preserve flight collision sweeps.
  Never create a second parked vessel or reserve another ship slot.
- While away, suppress ship inputs, autopilot departure, patrol launch, jumping, firing,
  deployment changes and remote hull swaps at the command boundary. Keep the ship subject to
  existing damage and loss rules. On destruction cancel the interaction, release the lease
  through normal loss handling and provide the existing insured recovery flow.
- Save the last stable owner, pilot support anchor and parked site together with the local
  fleet. Store the exact station and berth or a body-local surface anchor. Restore through
  validated support and occupancy checks. Rebuild leases, never deserialize them as grants.
  If recovery cannot safely resume the walk, offer a validated return to the same landed
  ship or the normal recovery flow. Explain the fallback and retain paid transactions.

**Gate.** Cycle exit and entry with obstacles, pause, reload, a failed model load and ship
loss at each transition. Verify one pilot, one ship, one lease and no unintended takeoff.
Keep a per-hull support list. Other hulls retain flight until their access path passes.

### 13.4 — Walkable modular stations

**Deliverable.** Extend the hangar into a navigable place with a service counter, workshop,
corridor, pressure door and observation area. Use a second compatible site to prove reuse.

- Author modules with local metre dimensions, connection sockets, walkable surfaces, collision
  boxes, door sweeps, lighting, navigation links, interaction anchors and room identifiers.
  Build rendering and collision from the same placement. Keep the central flight volume
  and approach lane clear. Validate emergency return paths with the largest supported body.
- Treat sealed doors as solid until the passage clears. Check both sides before closing.
  Keep a return path open during streaming and block crossings into unloaded collision.
  Retain the current room and visible neighbors until their replacements are ready.
- Use signs, floor stripes, windows and visible landmarks to teach the route back to the
  parked ship. Show berth number and a keyboard-accessible return marker. Treat open hangar
  mouths, external berths and unprotected airlocks as boundaries until EVA is supported.

**Gate.** Traverse in both directions, wait in a closing doorway, revisit after unloading
a room, look back through the doorway and return to flight. Verify the original hangar
landing, external berths, approach lights and station collision tests still work.

### 13.5 — Planetary terrain and settlements

**Deliverable.** Leave a ship on dry Pelagos terrain and at Port Helios, walk into a marked
public area, then return to the original hull under changing light and planetary rotation.

- Query shared body-local height, normal, foundations, water level and surface height. Validate
  the exit footprint and route for slope, liquid, ship clearance and supported environmental
  conditions. Keep unsupported sites flyable. Explain blocked exits before opening a hatch.
- Reuse the same city plan and stable building keys for streets, lot edges, ramps, doorways
  and collision. Limit the first interiors to marked public spaces. Keep traffic, emergency
  lighting, the apron and approach lanes intact. Decorative vegetation cannot define gameplay
  support. Author any blocking prop with a shared collision representation.
- Make the walking player the high-detail streaming focus. Keep the parked ship's authoritative
  pose independent of visual residency. Restore its model and access geometry before allowing
  entry. Protect the current supporting surface during terrain or city detail changes.
- Prove routes for the [campaign sites](milestone-14.md#site-catalogue). Record which ports,
  workshop, clinic, terminal and relay anchors exist. Finish missing story-specific dressing
  and actors in 14.3. Never enable a mission at an unreachable location.

**Gate.** Walk a dry riverbank, a slope boundary and a city apron. Cross a terrain seam,
return after body rotation and verify the ship stays put relative to the ground. Repeat at
night and with the city's emergency guidance. Include blocked water and steep exits.

### 13.6 — Populated environments and NPC behavior

**Deliverable.** Give the hangar a working crew and the settlement a small number of
recognizable residents. Pip waits near his crate. Socket alternates between a bench and a
terminal. A worker yields the doorway when the player approaches.

- Use stable actor IDs and a small set of activities such as idle, walk, work, look, greet,
  converse and return. Drive schedules with explicit world time and authored anchors.
  Keep navigation on the room and settlement walk graph with local avoidance, occupancy
  reservations, stuck detection and bounded replanning.
- Reserve a named character during conversation. Release them on dismissal or interruption.
  Resolve named crew, companion and local appearances against one identity. Keep a required
  contact reachable even after a shift change or crowd budget reduction.
- Start with a proposed cap of eight fully animated nearby NPCs including named contacts.
  Give the player and current speaker priority. Reduce distant update frequency and retire
  out-of-view background residents first. Never allocate one light, shadow map or perpetual
  audio voice per resident. Keep pedestrian and ship counts separate.

**Gate.** Repeat a schedule, block a path, enter a crowded doorway and walk away mid-greeting.
Verify no duplicate actors, permanent queues or obvious near-camera spawning. Compare the
two-character hangar with the proposed population cap before increasing it.

### 13.7 — Shared interactions

**Deliverable.** A character, door, terminal, access ladder or prop can offer a named action
through one consistent prompt and a validated command. Milestone 14 consumes the same events.

1. Describe each target by stable ID, parent frame, anchor, action, usable range, availability,
   interaction pose and accessible label. Resolve nearby candidates by visibility, facing,
   distance and stable tie-break. Retain the current target through small camera motion.
2. On input, recheck player state, range, line of sight, target revision, occupancy and access.
   Reserve the target during use. Clear movement and fire, transfer focus to dialogue or a
   panel and keep Escape available. Cancel on loss of contact, destruction, reset or teardown.
3. Return a bounded result identifying the actor, target, verb and outcome. The simulation
   owns traversal and doors. Existing fleet transactions own services, quotes and charges.
   Dialogue can display the result. A UI callback cannot assign repairs, ownership or story pay.
4. For the first visit, give Pip a short exchange and Socket an explanation of the maintenance
   terminal. Reuse captions and animated portraits for radio. In person, orient the characters
   toward each other and use expressions, gestures and readable subtitles. Let players leave
   without accepting work. Keep campaign chronology in [Milestone 14](milestone-14.md).

**Gate.** Test two nearby targets, an obstruction, a stale terminal quote, repeated input,
cancellation, out-of-range activation and returning after reload. Require one accepted action
per press and at most one charge. Keep focus traversal normal inside every dialog.

### 13.8 — EVA and zero-gravity groundwork

**Deliverable.** Demonstrate the boundary between supported walking and free motion in an
enclosed laboratory chamber. Main still requires a safe deck or ground exit.

- Represent support, artificial gravity, local gravity and unsupported motion explicitly.
  Model a sealed threshold and refuse an unsafe opening. Keep any gravity transition inside
  the test setup. Do not expose an EVA launch or boarding-other-ships action in Main.
- At release, preserve inertial velocity including support translation, rotation at the foot
  position and relative motion. Integrate an unconstrained pose with quaternions. Reattach
  only on validated contact with appropriate relative speed and clearance.
- Preview a tether anchor and airlock interlock as data. Leave suit resources, free thruster
  controls, exterior traversal, docking between vessels and boarding for Milestone 15.

**Gate.** Release and recapture on a translating and rotating test frame. Check continuity
of world pose and velocity, reversed transitions, pause and reset. Verify every unsupported
vacuum exit in Main remains closed.

## Simulation and ownership

Implement the first consumer with each module. Keep domain code independent of browser and
renderer types. Extend [existing boundaries](../architecture.md) at the following points.

| Owner | Proposed responsibility |
| --- | --- |
| `src/engine/characters` | Validated appearance and actor definitions, fixed-step locomotion, support transitions, NPC activities and interaction checks |
| `src/engine/physics` | Pure swept capsule queries, bounded sliding, overlap and clearance tests with shared vector and quaternion math |
| `src/engine/stations` and `src/engine/planetary` | Support poses, berth leases, room and city collision, moving frames, terrain, water and contact queries |
| `src/engine/fleet` | Pilot appearance, parked ownership, payload, service validation, transactions and local save migration |
| `src/engine/input` and `src/features/flight/FlightSession.ts` | Scoped input snapshots, one control owner, simulation orchestration, pause, recovery and realm teardown |
| `src/features/characters`, `src/features/stations` and `src/features/spacecraft` | Skinned actors, props, animation, lighting, room streaming, camera presentation and interaction prompts |
| `src/engine/realms` and `src/features/realms` | Validated lab definitions, safe starts, diagnostics and development-only scenario controls |

### Fixed ticks, precision and control

- Use the existing 120 Hz fixed loop with the 0.1-second / 12-tick catch-up cap. Read one
  input snapshot. Update analytical frames, resolve ship and station state once, advance
  supported actors and confirm interactions against the resulting poses. Invalidate affected
  actions before settlement on loss or removal. Keep animation and audio out of the decision.
- Keep local support coordinates and logical system positions in double precision. Resolve
  a supported point from the same world time as its deck. For a rotating support, world
  velocity is the frame origin velocity plus angular velocity crossed with the rotated offset,
  plus the rotated relative velocity. Account for each term exactly once. Use
  [station and port poses](../../src/engine/stations/stationGeometry.ts) and shared body frames.
- Preserve the 1,024 m render-origin grid. Rebase the camera, player, parked hull and NPCs
  together before follow smoothing. Use shared quaternion operations and copy components
  across the renderer boundary. Changing the camera or graphics preset cannot move a collider.
- Give flight, traversal, walking and focused UI exclusive control. Clear held inputs on
  transitions, blur and visibility loss. Respect pause settings and audio muting. A map opened
  on foot can select a destination but cannot initiate ship motion. Require fresh confirmation
  after boarding. Publish discrete changes and 10 Hz readouts separately from animated refs.

### Saves, authority and lifecycle

- Follow [pilot operations](../operations.md) for private local fleet state. Persist appearance,
  stable player mode, support, hull and service receipt atomically. Save a stable endpoint
  during traversal. Restore a pending transaction by its receipt. Validate a missing room,
  moved ship, flooded anchor or unavailable berth before spawning. Preserve the prior save
  on failure. Test from old saves and with browser storage disabled.
- Keep solo state local. Require a safe return to the seat before an online connection or
  system change. Do not copy pilot position, privileges or services into multiplayer. Reject
  unsupported actions at the command boundary. Preserve ordinary online flight, travel,
  reconnect and the existing 42-ship limit. Future shared movement must use server-validated
  intentions, support frames, seat reservations, occupancy and bounded replication.
- Retain the mounted flight deck across transitions. Reuse shared spacecraft models and the
  production asset cache. Separate actor mixer, pose and skeleton lifetime from shared mesh
  and texture lifetime. Retire a room only after occupants and adjacent visible geometry are
  safe. Cancel pending loads on realm reset. Release reservations, camera overrides, input
  listeners, animation bindings and audio voices once. Verify React Strict Mode remounts.
- Keep the launcher lightweight. Load character and interior assets only after desktop realm
  selection and as needed for a supported site. Failure to load a rig or room must leave
  ordinary flight available with a clear retry path.

## Character & Interior Laboratory

Add a development-only Test Realm following the [playtesting workflow](../playtesting/README.md).
Keep the production Solara system, flight model, world time and P-8. Add other scoped systems
only when required by a tested site. Use disposable profiles, deterministic setup and fresh
sessions on reset. Never write Main's last system, appearance, fleet, contacts or credentials.

| Start | Checks |
| --- | --- |
| Hangar approach | Normal landing, walk to Pip and Socket, inspect the terminal, board and depart continuously |
| Landed P-8 | Seat visibility, gear contact, canopy clearance, camera, inputs, repeated exit and entry |
| Worn P-8 | Repair quote, one charge, insufficient credits, stale request, service persistence and rejection from another terminal |
| Wardrobe and stage | Short and tall presets, seated pose, expressions, hand contacts, independent rigs, reduced motion |
| Collision course | Deck edges, stairs, headroom, doors, rotating support, camera compression and boundary crossings |
| Moving station | Long idle, drift, translation, rotation, rebase and door traversal while the support moves |
| Pelagos field | Dry terrain, riverbank, extreme slope, surface rotation, unloading and rediscovering the parked ship |
| Port Helios | Pad to workshop, night lighting, intact and recovery layouts, pedestrian traffic and an obstructed return |
| Crowded room | Two leads, full NPC budget, blocked route, terminal contention and disappearance of an optional prop |
| Sealed chamber | Unsupported motion, recapture, denied airlock passage and no exposed EVA control in Main |

Expose read-only diagnostics for control owner, support and local pose, world velocity,
grounding, collision normal, contact count, interaction target and rejection reason, active
actors, room residency, berth and ship ID. Restrict start and reset actions in the engine
adapter as well as the UI. Keep guided runs and fixture-assisted captures separately labeled.

## Release criteria

### Verification plan

- [ ] Add pure tests for capsule contact and recovery, body-relative frames and velocities,
  control transitions, reservations, line of sight, blocked doors, interrupted traversal,
  service idempotence, loss and legacy profile migration. Use the existing station, asset,
  fleet and exploration input tests for regressions.
- [ ] Run `npm run check`, `npm run test:integration`, `npm run assets:characters`,
  `npm run assets:validate` and the [production asset benchmark](../asset-pipeline.md).
  Document commands and versions actually exercised. Use an isolated server and disposable
  database for [operations replays](../operations.md#verification-recipes).
- [ ] Extend the existing browser replay harness for the hangar round trip, surface excursion,
  interruptions and population tests. Use ordinary UI and keyboard input. Check cockpit and
  chase before and after walking, small desktop windows, focus loss and renderer recovery.
  Confirm the unsupported-device notice still precedes flight and character loading.
- [ ] Profile the same approach in flight only, with seated pilot, walking alone, with Pip
  and Socket, at the population cap and after returning to flight. Repeat the surface route.
  Record hardware, preset, browser and viewport. Separate cold decode and uploads from
  60-second foreground runs at 1920×1080 CSS and DPR 1.5. Report frame p50, p95 and p99,
  worst transition, draws, triangles, skinned vertices, active mixers, peak resident rooms,
  missed terrain tiles, memory estimates and post-disposal retention.
- [ ] Preserve the flight reference of 180 draws and 350k triangles, DPR cap and 32 MiB
  incremental planetary limit. Establish a separate measured character and interior budget
  after the first hangar visit. Document any overrun before expanding population or room count.
  Repeat at least ten boarding cycles and five realm switches in default Vite mode. Investigate
  accumulating resources and compare steady state with the original flight baseline.
- [ ] Publish a site and hull support matrix, controls, asset credits, actual measurements,
  failures and untested cases. Update the manual and architecture when the behavior ships.

**Ready for Milestone 14** when a new pilot can complete the continuous hangar visit, walk
from a supported surface pad to a reachable contact, return to the same ship after a reload
and resume normal flight. Demonstrate that a new person or terminal can use a stable local
anchor and the shared interaction rules without adding a mission-specific movement path.
