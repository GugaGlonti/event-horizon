# Architecture and extension guide

## Shared gameplay architecture

Follow the [project rule](../AGENTS.md#shared-gameplay-architecture). Missions configure
encounters, issue commands and observe the same simulation that runs free roam.
[Milestone 14](milestones/milestone-14.md#shared-simulation-integration) requires
paired gameplay and handoff checks before final cinematic production and release.

## Chapter I

**Current prototype only.** The separate session and local combat and travel paths below
are [required replacements](milestones/milestone-14.8.md#shared-simulation-integration).
Keep save isolation when integrating the chapter into the normal game session.

The desktop RealmLauncher loads ChapterGame on demand for the offline chapter or a
matching Story & Missions start. Both use a separate chapter session. No FlightSession,
normal fleet transactions, room or contract endpoints participate. The prototype
reuses the fixed tick loop, Timeline cue and visible prompt semantics,
CharacterController, FlightController, navigation validation and production model
leases. The chapter has its own objective graph, dialogue clock bindings, recovery
schema and bounded encounters under `engine/fleet/story/chapterOne`. The tracker
counts role bindings as provisional examples. Read the
[implementation limits](milestones/milestone-14.8.md) before extending this prototype.

All stage coordinates are local metres. The authored itinerary checks system
anchors and clear bearings before playback. The destination set is resident from
the start. Only its rendered frame can release the arrival hold. The stage owns
its effects, procedural geometry, cloned skeletons and animation mixers. The
loader releases shared asset leases on teardown. The audio adapter owns one
gesture-unlocked FlightAudioMix and drops transient sounds on interruption.
Main writes a versioned chapter slot in local storage. Story & Missions uses a
different session storage key. Only the furthest checkpoint or the final receipt
survives a restart. No live transforms or held input are restored.

See [Terrain, growth and foundations](terrain-growth.md) for urban plans, shared support and the terrain inspection replay.

See [galaxy expansion, environments, cities and traffic](galaxy-expansion.md) for the current catalogue,
authority boundaries, streaming budgets, configuration recipes and verification limits.

Milestones 6–7 retain the shared simulation and Node/Colyseus authority and add planetary fields,
terrain LOD, landing and station operations. See [planetary architecture and configuration](planetary-exploration.md)
for scale, deterministic terrain, coordinates, pad clearance, ownership and extension recipes, and
[multiplayer architecture](multiplayer.md) for transport lifecycle and authority boundaries.
The [approach tuning record](planetary-approach.md) describes earlier pacing and verification.
Main, missions, multiplayer and Test Realms use a single persistent pilot throttle.
R/V provide manual vertical control in the planetary frame near landable surfaces.
Protocol 34 keeps its legacy labels. All pilots use `travel`. AI can issue direct
thrust commands with `combat`. Flight snapshots include signed throttle and fuel
for reconciliation. Autopilot handles landing and powered takeoff.
W/S leave coasting; reset, arrival, landing clear surface handling. Tab confirms a
pure contextual suggestion, published with existing HUD telemetry. See [speed and autopilot](flight-manual.md#speed-and-autopilot).

## Fleet ownership and fitting

`engine/fleet` derives flight, combat and surface tuning from a typed hull and equipped inventory.
Its transaction function returns a replacement profile after checking the active ship, station
lease, station stock, available credits, fit, dimensions and command revision. The offline flight
adapter stores Main profiles locally. Colyseus checkpoints multiplayer condition and commits fleet
changes to a SQLite repository using optimistic revisions and durable idempotency receipts. Clients
receive private profiles and observers receive the bounded fitted spacecraft data needed by rendering
and prediction. The authoritative simulation has no browser storage or rendering dependency.
See the [fleet architecture and test guide](milestones/milestone-9.md).

## Dependencies and ownership

The browser entry point checks device identity before loading the flight app. Mobile browsers on
phones and tablets display a desktop-browser notice. Detection uses user-agent and client-hint
signals and accounts for iPadOS reporting a Mac user agent. Window size alone does not determine
platform support.

```text
App → FlightSession → FlightInputManager + FixedStepLoop + FlightController + HyperspaceFlight
                   → CombatSession → CombatSimulation → shared FlightControllers + SphereSolver
                   → ExplorationSession → SystemRuntime + NavigationComputer + HyperspaceController
App → FlightHud + ExplorationOverlay → detached store read models / session actions
SpaceScene → FlightWorld → SystemScene + ship + FlightCamera + CombatScene + HyperspaceTunnel
SystemScene → celestial geometry + CelestialBody + nearest PlanetTerrain worker/cache + AtmosphericSky
            → CityScene + shared planetary generation queue + weather effects + nearby StationScene
CombatSession / MultiplayerWorld → AmbientTraffic → shared flight commands + CombatSimulation
```

Authoritative engine modules import engine contracts and renderer-independent engine/math operations.
They cannot import Three.js, React, DOM, stores, features, renderer objects or clocks. Browser input,
audio and render-origin utilities are client adapters outside the authoritative import graph. `worldTypes.ts` contains serializable tuples/metadata, not Three
objects. Feature orchestration composes engine services and supplies browser adapters/loaders.

| Owner                           | Responsibility                                                                          |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| `engine/simulation`             | Private flight state, quaternion integration, explicit fixed ticks                      |
| `engine/physics`                | Continuous sphere contacts, logical doubles, bounded mass-weighted impulse solve        |
| `engine/planetary`              | Deterministic heights/frames, gravity/density, terrain sweeps and landing configuration |
| `engine/stations`               | Analytical facilities, cached box sweeps, exclusive pad leases and services             |
| `engine/combat`                 | Entity lifetime, shared commands, health, weapons, target leading and AI                |
| `CombatSession`                 | System collider adapter, encounter spawning, read models and optional combat audio      |
| `engine/world`                  | Definition contracts/validation, analytical hierarchy, safe arrival, render conversion  |
| `engine/navigation`             | Target validity, logical distances/ship-relative bearings, pure jump state machine      |
| `features/exploration/data`     | Handcrafted catalogue, explicitly cancellable preparation boundary                      |
| `ExplorationSession`            | One journey, preparation token/abort, active runtime, commit, audio lifetime            |
| `FlightSession`                 | Input lifetime, interpolated logical pose, render origin/pose, arrival/flight handoff   |
| `FlightCamera`                  | Presentation-only follow, rebase compensation, FOV and optional vibration               |
| `SystemScene` / `CelestialBody` | Shared geometry, per-body shader uniforms, world-to-render transforms                   |
| `HyperspaceTunnel`              | Depth-tested corridor mask; the shared Starfield owns point-to-trail morphs             |
| `stores`                        | Discrete state and detached scalar/tuple snapshots; never authoritative transforms      |

## Realm selection and ownership

`main.tsx` checks for a desktop browser before importing `RealmLauncher` or its chapter links.
The picker and development links produce the same [typed destinations](../src/features/realms/launchDestinations.ts).
`features/realms` derives groups, search terms and actions from lightweight metadata. Only
Main and scenario destinations load the flight app. They resolve the scoped catalogue,
check the requested scenario and its pose, then mount a keyed flight deck. The deck releases
the loading screen after its first rendered frame.

`RealmPicker` groups public play, disposable tests and tools. Search maps task labels
to the existing inspector URL fields without loading the asset index. `RealmLauncher`
keeps the query, focused action and test strip offset in memory across keyed launches.
Only the picker uses these values. They stay out of Main's profile and shared links.
Use `data-launch-id` for focus and automation. Multiple actions can share the same
`data-realm-id`. For example, Wardrobe and 3D Models both open the library.
[Link parsing](../src/features/realms/testLinks.ts) resolves `assets` directly and
accepts legacy architecture and character bookmarks at the boundary. An authored
character scenario still wins over an inspector tab.

Chapter I loads its player directly. Public entry starts at credits. Only development
builds accept authored checkpoints, local character courses, Test Realms or tools.
The library and courses share the inspector shell. A character visit requests an explicit
`character-lab` scenario through the launcher. Inspecting a site keeps its private
`structure-lab` scope. Cancelling, timing out or leaving invalidates the launch token,
so a late import or callback cannot replace the next selection.

`?realm=performance` opens a development-only archive from `features/performance`.
The launcher loads it on demand, outside the simulation and network realm catalogue.
The archive reads published rendering summaries and resolves optional local traces by
report and recording identity. Leaving cancels pending trace reads. It never starts a
flight session, stores a pilot or calls the benchmark harness.

`engine/realms` owns realm IDs, availability, capability and persistence policy, validated system
references and deterministic starts. The Main Universe still uses `engine/world/systems.ts`
directly. A Test Realm can reuse the same system ID with a different scoped definition. Maps,
travel and arrivals read the current realm's catalogue. Bodyless flight ranges use an inertial
origin. The collision, combat and renderer paths consume the same fixed asteroid definitions.
Scenario configuration produces a disposable catalogue copy for editable sandbox obstacles.

Ground Combat adds a surface station to its scoped Pelagos catalogue. The pad, lane
distances, solids and walkable surfaces live in `engine/stations/trainingFacility.ts`.
`Concourse` builds the walking deck from that layout and `BerthAccess` renders it with
the shared panels, signs and fixtures. The scenario supplies a berth or approach,
an optional pilot pose and a world time. Ordinary landing, boarding and walking own
the visit. The collision overlay reads the controller's existing support samples.

In development, `RealmLauncher` sends Test Realm links and history navigation through the
same cancellable launch path as the picker. Each inspector validates its own
selection against the shared catalogue and publishes the active IDs. Inspection cameras save local poses and orbit targets
in tab storage on page hide and teardown. The URL carries no camera or pilot coordinates.
The Main Universe and unsupported devices bypass Test Realm link handling.

In development, **Asset Library → Characters & Interiors** lazy-loads the inspection stage. The stage acquires renderer-local production assets. Each actor uses its own
skeleton and animation mixer over shared mesh data. A one-time measurement poses isolated copies
of the GLBs. These measurements and mockups stay in presentation. Choosing a flight start
unmounts the stage, creates a disposable pilot and uses the ordinary station clearance and
occupancy checks to restore the named berth for parked starts.

[Character motion](../src/features/characters/studyClip.ts) builds a playback clip
on first use from the loaded skeleton and the embedded GLB action. A weak cache keyed
by source clip shares the generated tracks across actors on the same asset lease.
Trot, Canter and Sprint have separate entries because they borrow Walk or Run.
The character stage, tracker viewer, story actors, station crew and walking rigs all
use this path. Motion Review can also sample the original tracks for comparison.

[Motion profiles](../src/features/characters/motionStudy.ts) set cadence and support
phases. The paw solver uses measured limb lengths. [Species poses](../src/features/characters/speciesTake.ts)
adapt the source performance to the rig's available joints, including wing feathers,
grasping hands, flippers and individual coil controls. Baking uses private skeletons.
Gameplay still owns movement, collision, gravity, speech cues and attachment points.

On an M2 Pro, generating all 1,516 source actions and 51 additional canine gaits
individually in Node took 2.8 ms per clip at the median and 8.2 ms at the 95th
percentile. Repeating the lookup took under 0.01 ms at the 95th percentile.
These measurements exclude decoding and rendering. Loading many new actions
together can still stall the first frame of a lineup.

The character stage can sample the selected clip directly. Its slider reads and writes
the normalized playhead without publishing frame updates to React. The same three GLBs
supply the walking rigs and speakers. The `Chest` joint carries breathing and harness
motion independently of the shoulders. The tail chain descends from the pelvis.
`CharacterController` advances the stride by measured travel. At unit scale each walk
cycle covers 0.54 m and a run covers 1.44 m. Pedestrians, boarding pilots and speakers
use the same stride lengths. The lab converts these distances to seconds with the controller's
walk and run speeds. A single projected-depth shadow map serves the inspection stage.

The on-foot keyboard queues one Space press for the next fixed step. The controller
integrates the leap relative to the deck and keeps four valid support probes below it.
It sweeps headroom, forward motion and landing clearance. Characters & Interiors plays
the full authored jump. In play the controller supplies the height, the mixer samples
the tuck and extension, and the feet resume ground contact during landing.
The following camera tracks part of the rise while the shadow stays on the deck.

`walkingRig` mixes walk and run at the same stride phase. Changes in speed and turn
direction move the weights over time, including hard stops against an obstacle.
Pivot reversals pass through neutral. A low ceiling can cut the jump short, so the
legs unfold toward the launch pose when the full tuck would outlast the flight.
The rig reads the animated shoulder and hip offsets and solves the legs against
individual treads in the deck frame. A planted diagonal counters yaw during pivot turns.
The solver restores the authored transforms before sampling the next pose. The seated
scan follows world time, with its first pose held under reduced motion. A speaker starts
each line on the visit clock and settles back to listening after a single delivery.

`poseTransition` bridges independent clocks on boarding, dialogue interruptions and
lab clip changes. It saves the visible local bone transforms once, interpolates toward
the incoming pose and restores the clean sample before the next mixer update.
Interrupting a blend captures its current result. The lab freezes fades on pause
and bypasses them when seeking to a specific pose.

In multiplayer Main, [SharedWalk](../src/engine/network/SharedWalk.ts) advances each
landed pilot on the room’s existing physics substeps. It rechecks the hull, lease
and rotating anchor. A parked ship remains a combat entity and its owner alone
can return to the seat. The local visit mirrors snapshots. Remote actors use the
same analytical body frame and viewer origin, including after a terrain patch
change. Only the server integrates walking inputs. The server samples terrain
corners on demand while the visible inlay fills the same grid for rendering.
See [multiplayer walking](multiplayer.md#walking-together).

In the solo lab and at offline Main terrain or supported port landings, `FlightSession` owns a
`HangarVisit` and passes the existing fixed tick to
`ShipBoarding`. The deployed ship remains the combat player throughout the handoff.
Each [boarding layout](../src/engine/characters/boardingLayout.ts) defines the cockpit,
exit point and pedestrian collision for one fleet model. The same
coordinates drive the transfer sweep, deck, guidance and terrain checks.
Stations own pad leases. Terrain visits use the rotating surface anchor.
The same body sweep also handles walking
in the current deck or ground frame. Flight commands and the walking keyboard are mutually exclusive. The
canopy and actor consume interpolated poses. Each
[boarding route](../src/engine/characters/boardingRoutes.ts) specifies contact points
in ship metres. The room and browser reconstruct the run and jumps from the hull,
anchor and transfer progress. Repeated requests are ignored during transfer. An obstruction
pauses the pilot until the route clears. The deck follows the port
in the Pelagos frame. Landing surfaces and consoles remain in station coordinates
through takeoff. A private instance of the production hull gets the seat opening and hinged
shell. Its shared asset stays unchanged.

Full boarding requests bound the complete sampled path in deck coordinates. Expand
candidate box extents by the pilot capsule radii and maximum rotation envelope before
rejecting distant boxes. Keep the original sweep for survivors. Every movement tick
uses the current blockers so that doors and lifts can still stop passage.

`engine/characters/surveyWorkshop.ts` defines the furniture, crew positions and contact
volumes for both scene assembly and pedestrian collision. `WorkshopSelection` uses view
direction, range and a clear sightline, with a bias toward the current subject. `InteractionSelection`
combines those contacts with props, residents and the Rime weather seal for **E**. **F** checks
ship access independently so both prompts can appear together. The door takes priority. Other contacts
compete by facing and distance, with fixed contacts ahead of passersby.

The HUD publishes the displayed offer to the walking keyboard. `FlightSession.activate`
rechecks the pilot, berth or terrain anchor and the current selection. Each offer belongs
to one visit and walking frame. Changing the target or its availability invalidates the
old offer, even when the new target has the same ID. Opening a panel consumes the offer
and reserves one interaction at a time. While a dialog owns focus the pilot can turn in place
but cannot walk, fly or engage autopilot. Pip and Socket own separate skeletons and
mixers. Their poses use the explicit world clock. Conversations have no career effects.

Each entry in `StationDefinition.ports` is a [`LandingSpot`](destination-construction.md#adding-a-landing-spot).
Every spot declares its own width, height and length limits in metres. Autopilot,
landing requests, ship retrieval and the lab compare those limits with the hull.
A lease uses the existing station and spot IDs. The host supplies the reference
frame and visible floor. A spot alone adds no geometry, interaction targets or residents.
Optional `guidance` selects individual Kit 08 markings and lights.
The station's `walkways` pin entrances in station coordinates. `Concourse` uses
the matching entrance's `NativeApron` plan for floor support, routes, obstacles
and any staff or consoles. Without a matching entrance, the hull's lift and
return point work within the clear landing footprint. Only Rime adds a weather
seal at the pad. Socket's moving
body is his interaction anchor. The fixed tick reserves his position during dialogue.

`FlightSession` owns one `CrewRadio` and one `InteractionLog`. The latter spans
visit replacements within the session. A future mission reads
`session.interactions.since(cursor)` in sequence order and keeps its own cursor.
Only the latest 32 immutable scalar results are retained. A sequence gap means
the reader missed evidence. Revalidate the objective before advancing. Check the
channel, target, verb, outcome, line ID, system, berth, ship and multiplayer flag.
A shared traversal request is not evidence that the server completed it.
No log is persisted and the log cannot grant rewards.

Radio input references a specific view. Changing selection invalidates old button
callbacks. Answer IDs are deduplicated per conversation. The session owns one `DialogueAudio` player
on the gesture-unlocked flight mix. The radio and in-person panel share a single
foreground cue. Starting another line, losing focus or leaving the conversation
stops that cue and cancels pending requests. Session disposal releases its cache.

The player validates the versioned manifest, source signature and WAV checksum
using Web Crypto on localhost or HTTPS. Each new cue revalidates the manifest
and shares that snapshot with up to two preloaded answers. The six-entry cache
is keyed by audio checksum. Subtitle positions are computed for each cue so a
timing update takes effect even when the audio is cached. A one-second load timeout, muted speech or a failed check
switches to timed captions. `SpokenCaption` samples the audio clock against
25 ms windows of recorded speech to animate the portrait and reveal text in a
DOM ref. When Whisper supplied word boundaries, the typewriter interpolates
between them using only the audible windows. Playback cannot advance gameplay or create mission evidence.
Portrait failure falls back to a still and then initials. Screen readers receive
the full caption once per line.

Each cue owns a `VoicePath` between its dry source and the shared speech gain.
`BoardingScene` projects the talk target at its authored height into the
conversation camera's horizontal axes relative to the pilot's ears. All points
are deck-local. The shared Web Audio listener stays fixed. A distance-attenuated
HRTF panner feeds the direct path and a damped stereo convolution for enclosed
spaces. The session lazily caches up to four impulses including the PA. A natural ending
lets the room decay, while interruption cuts the tail and releases the nodes.
Radio uses centered filtering and soft saturation. Both paths use the original
source clock for captions and portrait activity. Processor setup failure falls
back to the dry recording.

`FlightSession` supplies `CommsAudio` with ship, alert and visit state. It
preloads eight system recordings once the shared mix unlocks. A missing clip
uses text immediately and can never play late. The active system message and
one expiring station welcome share the channel with crew dialogue. An emergency
stops the current NPC source, keeps its decoded buffer and offset, and rebuilds the
route on release. The caption clock also holds when only text is available.
No interaction callback runs on resume. The HUD subscribes to message changes.
The existing mix lowers engine and traffic levels during speech. Session
disposal aborts pending requests and disconnects both routes before closing
the shared context.

The [voice lab](milestones/milestone-13.9.md#local-voice-lab) reads these same lines and
voice profiles in a separate loopback Node process. `scripts/voiceLab` owns verified
model downloads, the local HTTP interface and cached takes. One short-lived child
loads the selected synthesizer per uncached take. On supported Macs, Qwen3-TTS
and Chatterbox use a shared Python 3.12 environment created under the external
voice cache. Downloads check pinned snapshot files and wheel hashes. MLX workers
run in offline mode and time-stretch the result to match the requested pace.
The Node server owns one sequential batch and an atomic checkpoint in the voice
cache. Closing the tab leaves the server working. The CLI can also submit a job.
VoiceDesign and CustomVoice 1.7B take acting direction. Base receives the selected
recording, its checksum and spoken transcript instead. A per-mood recording takes
precedence over the main cast. The recipe includes the seed, take number and renderer.
Resume validates the plan against the current script and cast and checks cached WAVs.
The casting library pins references by speaker, mood, take key and WAV checksum.
The server enforces locks during assignment, release, approval and export. Each
batch loads the verified cast and compares every take with the main voice and
the other characters’ references. CAM++ runs in a short-lived local Sherpa
worker. Normalized vectors live in the external voice cache under `voiceprints`,
keyed by extractor revision and recording checksum. The UI and export receive
scores and flags. Changing the cast or scoring policy invalidates displayed
scores independently of audio generation.
Optional Whisper transcription runs offline in a separate process. The lab stores
advisory flags with the take. Human selections live in the local library and approved
exports go to separate folders. Production snapshots the validated JSON catalogue
between jobs. A per-line review queue keeps completed renders separate from approvals.
An optional server-side check submits only outdated lines to the same batch runner.
Publishing revalidates approvals and the effective cast for a line or speaker,
then stages content-named WAVs. When installed, offline Whisper aligns the authored
words to those recordings before the lab atomically switches the versioned
manifest under `public/assets/voices`. Only numeric word boundaries ship with the
caption. A single-line update preserves the rest of the manifest.
The game needs only that asset directory. Voice generation remains independent of
Colyseus and saved player state.

`HangarVisit` owns the local `ResidentPopulation` for both offline and shared
visits. A stable route ID determines the worker, uniform, shift and break time.
The local solar clock uses the star direction and the body’s rotation. A
returning district starts from world time. While nearby, workers move from
their actual positions. A walking frame change transforms the worker, next
corner and reserved space together. React subscribes to membership changes.

`ResidentPath` checks the next step against the same box footprints used for
walking, the local pilot and nearby occupants. When blocked it searches up to
45 lane points, tests the links with capsule sweeps and takes the farthest clear
corner along the recovered path. A blocked worker waits before trying again.
`WorkshopSelection` handles visibility for residents too. The current speaker
keeps their position until dismissal or interruption. These conversations and
avoidance decisions are local and carry no multiplayer or career authority.

The workshop signs share one texture atlas. The two labels on the moving door
share a separate atlas so they follow the door. Each `Signs` batch disposes its
geometry and texture on replacement or unmount. `HangarPanels` uses a per-instance
flag for self-lit strips so each assembly can draw them with the painted panels
in one call. Fiber owns the panel geometry and material.

`walkingBerth` resolves a live station and spot in the active system catalogue.
The lease and saved endpoint use the spot ID. Physical connections use the
entrance at the same position and orientation, even if the spot is renamed.
`walkingPorts` holds named layouts and lab starts. An independent station uses
the system star as its reference for remote walking positions.
`PublicWing` owns the static footprint, shutter blocker, aisle attendant and
local reserve circuit. The renderer subscribes to discrete changes in demand and
lighting with `useSyncExternalStore`. Crossing 18 m along the ramp requests the
room. Mounting the detail batches acknowledges readiness. The shutter blocks the
walk until fully open. Once the pilot returns past 12 m and the door has closed,
the room releases its detailed panels, signs and private rigs. The shell, walkable
floor and collision proxies remain. The worker keeps its schedule across visits.
An on-foot restore reconstructs the room from the validated pad and local pose.
Neither door position nor the lighting test is part of the save.

`BankWalk` samples the settled ship frame on any landable body. The Silver Run lab
keeps its measured riverbank. Solo Main retains the 49 × 49 vertex landing grid and
uses one 29 × 29 vertex grid around a distant walker. Before reaching its edge,
`BankWalk` projects the current heading onto the next tangent plane and checks all
four paws. `CharacterController` transfers the previous and current poses, velocity
and camera orbit together. The original grid and ship collision resume on approach.
Only the lab start and offline restore place a ship from an authored or saved frame.

`WalkingScenery` regenerates the nearby cells using the same seeds, exclusions and
orientation as the terrain worker. It keeps only the cells around the current grid.
Upright, rotated boxes approximate stems, exposed roots and individual rock lobes.
The renderer reserves nearby instances before filling the usual scenery batches
and skips duplicates from streamed tiles. Flight collision remains unchanged.

`settlementWalk` transforms the pilot's grid into the city tangent frame. It samples
the shared paving triangles, roads and apron, eases curb height over a stride and
takes building boxes from the active station so destroyed structures stay clear.
Park rows use the same positions as the rendered trunks. A supported surface berth
connects the concourse to the grid via `streetLink`. Overlapping support on the ramp
lets the controller transfer frames without a mode switch. The port's crew and
interactions stay in the concourse frame.

`BankWalk` samples `surfaceConditions` at 10 Hz of active simulation time, with an
immediate check at exit or restore. The ship supplies the local direction before
exit and the pilot supplies it while away. The model shares terrain elevation,
gravity, density, biome temperature, local daylight and seeded weather with flight.
The breathing category is a gameplay rule based on relative density, archetype and
weather. A density below 0.6 requires a seal. Volcanic air, ash above 0.2 intensity
and dust or sandstorm above 0.4 do too. Bare vacuum also requires a seal.

`CharacterController` samples acceleration at push-off. The interpolated pose
carries that gravity so the rig can time the tuck and landing to the same arc.
The orbital decks and lab courses retain their reference gravity. The selected
suit controls running speed and the private rig's clothing, helmet and pack.
`SurfacePilot` combines uncovered air and thermal damage. `HangarVisit` applies
it on fixed walking ticks outside sheltered rooms, including during jumps.
Boarding restores health. At zero HP the session reuses parked-seat recovery.
The offline fleet stores the choice beside the fitting and HP inside the
validated parked endpoint. Earlier on-foot saves inherit protection for their
restored location once. Neither field enters the shared profile or protocol.

`FlightSession.viewerPosition` follows the pilot for the render origin, terrain,
scenery, facilities and lighting. The 10 Hz sky sample follows the walker for
local sunlight and weather effects. Flight telemetry, combat and the parked ship
keep using the ship position. Paw support and `BankSurface` use the same metre grid and triangle
split. Water, grade and structure checks stay in the engine. A discrete subscription
updates the inlay mesh and terrain shader cut together on grid changes. The renderer
charges the mesh to the planetary budget and releases it on replacement or teardown.

The lab stores a versioned fitting separately from its disposable fleet. `dressPilot`
edits only instance geometry. The cockpit camera switches to a headless triangle subset
of that same actor. Exterior and walking views restore the complete skin. NPC liveries,
career portraits and decoded production assets remain independent.

The walking minimap draws the active deck or surface patch at instrument cadence.
It projects support, collision, contact and ship positions into the pilot’s current
frame. `guideTo` validates the visit, walking mode and available destinations.
`walkingRoutes.ts` derives the route from the current position. Only the destination
ID survives an offline save, subject to validation on restore.

Cockpit repairs use fleet service prices and the live dock context. Each confirmation
consumes the displayed quote and rechecks the occupied berth, seated pilot, ship,
condition, balance and revision. The fleet handles payment, ledger and ship condition.
In multiplayer the server retains authority over services and occupancy.

In solo Main any deployed fleet ship can start a terrain visit after settling without a lease.
The version 2 local endpoint carries the system, body, ship ID, model, body-local unit
direction and rotation, and the pilot’s last stable walking pose or seat. An optional
`walkingFrame` quaternion stores the distant pilot’s surface direction and heading.
Older saves use the ship frame. Recompute the ground from the catalogue and check
the ship, exit point and walking position before restore. An invalid walking position
returns the pilot to the parked seat. Takeoff clears the endpoint.
Version 1 port visits continue to require a settled, occupied lease in
Manta Pad 01, Port Helios, Pelagos Haven or Rime Survey. Retrieving a stored hull
updates the seated pilot and berth in the fleet transaction. Both save versions check
the ship ID and model when present. The optional `walkingFrame`
also restores a pilot outside the concourse while the original lease stays occupied.
Surface pads follow the rotating frame of Pelagos or Rime. Helios has a 330 × 100 m apron. Each regional
site has a 220 × 100 m apron. All have 100 m between pad centres. Retiring a
visit releases the actors and the private hull instance. Connecting to multiplayer,
changing ships and starting a course all require the pilot back in the seat.

At Solara Orbital, `StationScene` mounts one Manta hangar. The twelve pilot pads
use the same platform edge data for walking and rendering. The Gate 01 lounge
houses the freight staff and case at shared station coordinates. Ramp and lift paths lead from the pads to the
hangar floor and up to the galleries. The local visit owns the walker and crew.
Remote walkers share the existing station geometry.

At Port Helios and Pelagos Haven, `CityScene` owns the terminal and every gate.
They follow the rotating city frame through approach, touchdown and departure.
The visit supplies moving doors, crew and interactive equipment. The port layouts
in `engine/stations/helios.ts` and `haven.ts` share gate dimensions and flight
collision boxes from `terminalApron.ts`. Both use metres from the apron centre.
`terminalHall` translates the hall and its fixtures into each pilot's pad frame.
Near a spaceport, `PlanetTerrain` clips streamed terrain inside the foundation
rendered by `StationScene`. The cut follows the same rotating tangent frame and
ends inside the slab edge. The physics height field remains unchanged.
Only the assigned gallery is open for the return trip. At Haven the pilot can walk
between the trees on the public floor. The upper research balconies are scenery.

`PilotFleet` stores the offline fitting and last stable endpoint in the same local
write as the ship and ledger. It validates the extension separately from the shared
fleet schema. The controller checks the actual berth, ground and body clearance
again on restore. Old saves get the standard fitting. The online fleet receives
none of the extension.

At Manta Pad 01 the lab checkpoints a versioned fleet and stable pilot endpoint in one tab-local
`sessionStorage` record. Only **Resume parked visit** loads it. Restore requires a new
reservation for the saved station and port, then valid paw support and clear body volumes.
Interrupted boarding restores the last stable endpoint. Loss uses the existing
fleet insurance path. The lab test gate and field start stay behind the development
realm boundary.

The three walking fixtures have their own fixed loop and keyboard lifetime. The pure
`CharacterController` advances relative to a deck. It sweeps overlapping upright capsules
against deck-local boxes and samples four supports on the same treads the scene draws.
`DeckFrame` composes motion once, including angular velocity at the animal's feet.
`WalkingLaboratory` interpolates local poses, samples the analytical frame and rebases the
deck, camera and lighting together. The camera sweeps a sphere against obstacles and floor
slabs. The actor owns its skeleton, clip mixer and paw adjustments. Posing the skin cannot
change a contact. Only the diagnostic readout goes back to React at 10 Hz.

`GravityChamber` is exclusive to the sealed course. It converts the supported
pose and point velocity into system coordinates once at release. The moving deck
continues on its analytical path while the dog coasts. Timed drift returns the pilot
automatically. In practice the chamber applies camera-relative pushes, vertical
acceleration and roll. Braking matches the rotating deck point under the pilot.
The rectangular safety boundary removes only outward relative motion. Recovery
requires an upright pose, low relative speed, four supported paws and clear body
volumes. Cutting gravity preserves inertial velocity. Restoring it ramps the field
up over 1.2 seconds with separate braking near contact.

`ChamberTether` limits the harness center in deck coordinates. A taut line removes
outward radial motion, retains swing and accounts for reel speed. Recovery feeds
out line up to the winch limit. The rendered cable has no collision authority.
`ChamberAirlock` advances the empty cell pressure and inner shutter on the same
fixed clock. The pump requires a sealed shutter. Opening requires equal cabin
pressure and a supported pilot. The clearance strip stops the motor during travel.
The outer bulkhead stays solid throughout. All three live only in the solo lab.

`App` binds one `FlightSession` to each launch key. Returning to the selector and resetting a
scenario both unmount the previous deck. The existing session teardown disconnects authority,
disposes flight input and audio, cancels journeys and drives Canvas and scene disposal. Each
`SystemScene` terminates its generation workers and releases scoped generated resources. Immutable
module definitions and browser-cached asset bytes can be reused. Main stores only its last settled
system. Test settings remain session-local and developer readouts are removed on teardown.
The canvas releases the shared Three r182 physical-lighting lookup when the last renderer closes.
Disposing this texture before renderer cleanup removes its event listeners and old WebGL references.

The protocol scopes an authoritative room by realm, instance pool and system. The authority reads
the same scoped catalogue and verifies direct-join identity and travel permits. Developer changes
are offline-only. Test multiplayer requires explicit server opt-in on loopback. `LaboratoryStatus`
provides observations for Playwright after a development test deck renders. Browser scripts use
real controls for all flight and capture actions. See the [playtesting guide](playtesting/README.md).

## Flight and timing

Metres, seconds and radians; local forward -Z, up +Y, right +X. Positive input pitch raises the nose,
yaw turns right, roll banks right. Combined body rates integrate a normalized quaternion. Keyboard
Up/Down are inverted pitch, Left/Right roll, and Q/E yaw.
W accelerates and S brakes. Releasing either holds the achieved forward speed.
A double tap of S selects zero, and a fresh press from rest permits reverse.
A/D command lateral velocity. R/V command manual vertical movement. Steering
and lateral authority decrease progressively with speed.
Space fires during unlocked flight, N cycles hostile contacts, and X clears combat/navigation targets. A shared HUD reticle projects visible contacts through the rendered camera and offers the nearest eligible screen-space marker for Tab to lock.
Tab confirms takeoff when landed. Double-tap S to hold the route and press Tab or W
to resume. The shared navigation
autopilot plans a bounded route to a catalogue contact or a departure waypoint, checks the projected
flight path and accounts for the destination's motion. For a planetary approach hidden
by the horizon, `PlanetaryArc` fits a circle to the incoming course and both radial directions.
It retains the circle offset and entry profile across 0.2-second replans. On high arrivals
with room to descend, the incoming straight is tangent to the cruise shell up to 5.5 km
above the padded terrain envelope. Its join angle is `acos(cruiseRadius / startRadius)`.
The projected path and steering use the same swept spans. Local departures can still
bank into a tilted circle from the incoming heading.
Guidance budgets fitted braking on the straight leg and estimates the remaining arc at
orbital cruise or below. Both legs share the 18-point limit and clearance checks. A descent tied to
remaining distance can round onto the local vertical when a shallow approach is obstructed.
The controller follows the tangent, limits speed for upcoming curvature and rolls into the
turn according to lateral acceleration. Bank fades before berth alignment.

`CruiseSteering` eases the combined pitch and yaw demand toward 42% of available
steering at most, with roll capped at 36% and a 30° bank target limit. The nose
anticipates up to 1.5 seconds of curvature while translation follows the checked tangent.
Open-space rolls use a transported up vector. A planetary turn uses the planned heading
and the radial up vector to resolve the target orientation even on steep entries.
Emergency braking bypasses cruise smoothing. Leveling and berth alignment retain
their own limits, and manual steering releases autopilot immediately.

The route still carries up to 18 positions. Guidance and the flight display use the same
cubic Hermite spans between planetary samples. The display blends consecutive plans over
one planning interval by matching distance fractions along each path. Both paths start at
the interpolated ship and use the current render origin. Solid and dashed strokes share
the resulting vertices. A new request revision immediately replaces the displayed route.
The planner sweeps subdivided chords with padding for the maximum curve deviation. If the
arc is unsafe, the existing planner checks other detours, including two horizons between
a planet and moon. Quadratic curves join local obstacle detours. Stopping distance
integrates the continuous braking curve with the fitted brake scale and allows for drive
response. The inverse curve sets a speed ceiling for bends and final approach. An explicitly
engaged departure uses the first clear lane. Manual navigation still requires confirmation.

Autopilot uses the selected forward speed or the fitted ceiling from rest.
Its cruise target around a planet starts at 3% of fitted speed. Manual flight
has no orbital cap. The controller applies guided velocity through its
existing acceleration, fuel and collision paths. Contact routes level against the local radial vector on every leg.
The planner samples terrain and water beneath the ship and updates altitude against that
surface radius each tick. Leveling increases from 16 km to 400 m above the surface.
Berth alignment takes over on the final leg from 7.2 km to 400 m from the pad
approach target. Braking uses remaining route distance. Steering retains horizontal heading
control while leveling and fades yaw as the route becomes vertical.
Arrival holds follow local rotation and orbital velocity. Stations and their
settlements share a berth approach. The offline simulation and room authority call
`Autopilot.guideShip` to validate departure and request a berth once the ship is within
two corridor lengths, below the relative speed limit and has room to brake. Both kinds
of facility use the authored entrance. Station authority checks fit, occupancy and
clearance, with up to eight intercept turns stored in the moving frame. The approach
command supplies both the automatic control and the 10 Hz director. Manual clearance
meters only the requested translation axes through the ordinary flight controller.
When rising ground blocks a surface intercept, check a bounded set of elevated
turns against hull, terrain and traffic on both legs. Every turn still leads to the gate.
An `approach-control` intention identifies the station, berth and requested owner.
It requires an existing clearance. Preserve the lease and leg, refresh the descent
offset from the authoritative ship on automatic takeover and discard queued controls
through the latest accepted sequence. A handover never supplies a pose or touchdown.
When a lease is lost, the checked escape replaces the target. An automatic retry
requires a new reservation. Without a clear escape, normal collision response remains active.
Landable bodies and marked landing zones share a 100 m final approach. A body lock fixes
the subship point in the rotating body frame. Guidance levels the ship and controls sink
rate, switching to a body-relative hold when the landing surface is unsafe or obstructed.
`FlightController` resolves touchdown with the same checks as a manual descent.
Manual descent, autopilot and pad guidance share a four-metre flare. The pad controller
limits acceleration from the incoming velocity in the rotating pad frame. On terrain,
the projected gear footprint determines first contact. The hull levels around that contact
over 0.8 seconds. The current orientation, body-local target and remaining settling time
are sufficient to resume the motion after reconciliation.
At the planetary telemetry cadence, `LandingGear` uses hull clearance and pad proximity
to drive the existing animated legs for the player and nearby fitted ships. The 40 m
extension and 60 m retraction thresholds affect presentation only.
Engaging autopilot at zero throttle selects normal cruise unless the pilot is braking or
adjusting throttle. Multiplayer clients send the destination kind and ID, revision and optional
hold intention alongside pilot controls. The strict input schema excludes resolved velocities.
The room plans its own route and publishes its status, approach port, braking range and estimated
seconds to its pilot. Browser prediction replays the resolved flight guidance without replaying
pad or jump requests. Tab retains normal button/map focus traversal and Escape pauses
regardless of focused HUD controls.

`FlightController.step(input, dt)` owns logical position, velocity, orientation, throttle, boost and
assistance. It does not read clocks, stores or input devices. `copyTransform` copies into scratch
objects; scalar telemetry is detached. `relocate` validates a finite pose and optional bounded forward
speed, setting matching throttle while preserving fuel, assistance and trip distance. Its default
stops momentum. Jump completion restores the fitted top speed. Full reset restores
fuel separately.

[Milestone 13.13](milestones/milestone-13.13.md) uses `deriveShip` for the
pilot's drive and maneuvering limits. The Flight Range configures the initial
pose, factory fit and optional navigation lock. Three starts reuse the complete
Solara definition. Signed speed selection uses the achieved forward velocity, with a
zero target for a latched stop. The input adapter requires a fresh S press for reverse.
Manual and guided motion use the same drive rates, steering, drag and fitted
speed ceiling. `Autopilot` keeps its cruise limit separate from the achieved
forward speed used for manual takeover. `continuousProfile` integrates the drive
curve into a bounded lookup table for route speed, stopping range and ETA. It
extends the final constant rate above the last knot. Planning adds a response
allowance before the existing approach margin. The live stop instrument uses the
actual drive load. Near-surface lift and station capture retain their shared
owners. A transfer hold preserves the fitted arrival speed and selected throttle until release.

[Milestone 13.16](milestones/milestone-13.16.md) blends the fitted maneuvering jets
into that same controller. At low speed, lateral corrections use the hull axes so a
pilot can strafe from rest. As speed rises the controller blends toward the velocity
axis. The transition scales with fitted strafe speed. `turnAcceleration` returns the
available lateral acceleration in m/s², including the fitted scaling. Autopilot inverts
both portions of this curve to plan a turn. A negative forward velocity during a turn
can only become a negative throttle setting if the pilot has selected reverse.

At the 10 Hz combat readout, `combatGuidance` projects relative velocity onto
the line from the player to the locked ship. It combines `lateralSpeedLimit` with
`steeringRateAt` at each reference radius in `COMBAT_TURN`. The fitted controller
provides both limits independently of current throttle. Both cameras consume the
same scalar target readout. Selection, prediction and authority require no extra inputs.

During manual flight, `FlightSession` publishes `planetBraking` with
the 10 Hz instruments. The longitudinal vacuum estimate uses the drive curve, current
brake load and fixed-step response. The velocity ray first tests the selected planet’s
outer sphere. Short rotating terrain sweeps start at that boundary, with up to 40 seconds
of terrain probing and a reference sphere estimate for distant approaches. Both the
advisory and collision forecast require a sampled hit on shallow terrain passes.
The movement solver keeps its conservative iteration limit. A clear short maneuver
preview can still end in a collision beyond the preview. For fixed planets and
stationary asteroids the brake hint also requires room for a full stop. Clearing the
navigation target removes its braking cue and leaves independent impact warnings
active. No advisory writes controls.

Chase and cockpit mount one `FlightPathInstrument`. Its linear distance axis spans
the farthest terrain sample, projected impact or fitted stop. The local profile
uses ground-relative speed for all three. For a longer approach to the same body,
contact time translates the navigation estimate onto that axis. Hatching marks the
unsampled interval. In space the selected planet supplies inertial distances.
The stop bar stays at the fitted stop distance. A separate triangle marks the
remaining coasting distance. Radial altitude stays a separate readout.
Synthetic vision draws the active body's terrain cells, ocean, lakes and rivers
again after precipitation and before the route. Each pass borrows the original
geometry, vertex shader and logarithmic depth. Each terrain cell retains its
own morph value and patch origins for the second draw. Equal depth keeps the grid
behind the hull, deck, buildings and pads. The tangent grid rotates with the body.
A double-precision transform removes the render origin before uploading uniforms.
The renderer owns only the overlay materials. Retiring a cell releases its material
and keeps the base geometry under its original owner.

The local instrument decision supplies the visibility override and surface course.
The approach uses the ground range for the track and slant range for the readout.
The existing camera projection places the assigned waypoint and collision bracket.
Only the forecast decides impact, severity and recovery.

[`displayPriorities`](../src/features/flight/displayPriorities.ts) reads the same
instrument mode, station clearance, combat contacts and impact state for FlightHud
and the fitted atlas. The sight, course, weather, approach, warning caption and
target screen consume that decision. The presentation has no saved task to restore.
After a warning it resolves the current inputs again so a revoked lease cannot
bring back an obsolete final. Camera projection and contact acquisition remain
independent of which symbols are visible.

The [flight scales](../src/features/flight/flightScales.ts) use the published instrument
sample. A selected local surface destination owns one name and slant range below
the sight. The marker keeps its projected symbol and the heading tape takes the
shortest turn from the same surface bearing. A cleared director replaces that course
with its waypoint. On pad final both the glass and fitted navigation panel use the
moving deck frame. Station telemetry projects the existing approach command onto
the pad vertical for the target rate. Wind telemetry reports the capped horizontal
gain over the local prevailing wind. Neither readout feeds back into the controls.

After the camera moves, `CollisionGuidanceProjection` projects the first hazard and
`FlightPath` projects ground velocity through the same lens. The
[sight layout](../src/features/flight/camera/sightLayout.ts) compares both in CSS
pixels. Separate entry and release distances keep the velocity symbol and gates
stable near overlap. A local mask interrupts the banked pitch ladder behind the
symbols. Navigation uses the same protected positions for labels on the next
projection pass. These decisions live on the mounted views and never change
contact scoring, gun lead, the forecast endpoint or the pilot's controls.

The dial normalizes signed selected
speed against the fitted forward or reverse ceiling. Engine power keeps its own spool.
`CombatSession.publish` samples the existing ship set within sensor range, rotates offsets
into the pilot's frame and publishes normalized radar coordinates alongside combat telemetry.
`FlightSession.selectInstrumentPage` owns page selection for both camera views. The flight
store keeps one optional page. `computerScreen` formats the same telemetry for the Chase
bank and the cockpit atlas. The fitted screen cycles through four rows at a time.
The atlas, keyboard and accessible controls share the current sheet. Live changes to
the number of readings clamp the selection to the available sheets.
The route page compares maneuver options while the central alert keeps the immediate action.
Flight, collision and approach state update independently of page selection. Crew radio
takes priority over page shortcuts. Camera, map, radio and jump handoffs clear the selection.

`FlightSession` runs physics at 120 Hz, caps catch-up to 0.1 seconds/12 ticks, and discards suspension
backlog. Previous/current endpoints interpolate the presented logical pose. Reset replaces both
endpoints and increments a revision so the camera snaps. Jump handoffs replace the endpoints while
preserving the camera revision and relative follow pose. Pause clears the accumulator. Navigation
and flight telemetry publish at 10 Hz; discrete changes publish immediately. Paused idle navigation
has no recurring store publications.

Each flight keeps a separate `RenderWorld` for the active system. Its analytical
body centres, surface rotations, station poses and camera collision queries all
use one time per frame. In solo flight the last two physics times use the same
interpolation fraction as the ship. A pause holds that sample. Relocation and
system handoff reset both endpoints, and hyperspace follows the journey clock.
Physics, navigation, saves and pad occupancy still use the simulation runtime.

In multiplayer, `ServerRenderClock` uses snapshot time and elapsed time since
receipt. It adjusts the playback rate by up to 10% for small timing errors and
stops 500 ms beyond the latest snapshot during a stall. Joining or reconnecting
resets it. Parked hulls use the confirmed berth or body-local landing anchor
at render time. During server-controlled pad motion, hulls sample the snapshot
buffer at that same time. During a launch, the shared departure curve replaces
the linear estimate along the launch axis. The first 600 ms of free flight blend
from the last visible trajectory to the predicted local pose or buffered remote
pose. The camera follows that same blend. Ordinary remote flight keeps its
150 ms extrapolation limit.

Flight speed trends compare consecutive scalar speed publications and their elapsed time, with a
small dead band for settled-speed noise. Acceleration indicators work in reverse as well as forward and
clear on pause or discontinuous pose handoffs. Instrument motion runs in CSS, with steady labels
and a reduced-motion fallback; it adds no per-frame React or store updates.

Celestial time advances only during active flight or an unsuspended jump. FlightSession advances
`ExplorationSession.advanceWorld` once per fixed gameplay tick before preparing moving celestial
colliders. Standalone exploration and cinematic jumps retain bounded explicit frame deltas. Each
frame contributes at most 0.1 seconds. Positions are analytical functions of this explicit session time, not accumulated
Euler transforms or random frame deltas. Visual axial spin uses the same time. Orbits continue while the navigation
map is open during flight. Reduced motion suppresses visual axial spin, not essential logical moon positions.

## Combat simulation and collisions

`FlightSession` is the existing session composition point. It owns `CombatSession`, passing its
player `FlightController` into `CombatSimulation`; there is no duplicate player transform or second
movement integrator. `CombatShip` holds a stable ID, team, controller, health, cooldown and previous/
current endpoints. `ShipCommand` contains a flight snapshot, fire flag and optional selected weapon slot. Browser input and
`ShipAi` produce the same command shape. AI cannot set orientation or teleport; it consumes the same
acceleration, damping and turn-rate limits. Configurations live in `engine/combat/config.ts` and are
passed into the engine, including mass/radius, handling, shield/hull, gun/missile/railgun/flak statistics and AI ranges.

The fixed tick advances analytical celestial positions, prepares environment velocities, integrates
ship orientation/velocity with the shared controller, resolves swept movement, sweeps existing shots,
and emits new shots at end-of-tick muzzles. Collision-adjusted position/velocity return through
`FlightController.resolveMotion`, preserving orientation, throttle, boost and trip state. AI controllers can issue
direct thrust commands. Health/regeneration/cooldowns and all entity
lifetimes use fixed simulation time. Presentation interpolates ship and projectile endpoints.

Ship and asteroid shapes are conservative spheres. Non-landable celestial bodies use surface radii;
atmospheres, rings and beacons are non-solid. Landable worlds use independent deterministic height sweeps,
and stations use cached oriented boxes. These contacts retain their response velocity through the
sphere solve. Landed ships have infinite collision mass. `sweepSphere` solves relative segment/sphere time of
impact, including initial overlap, using a stable quadratic root. `SphereSolver` advances bodies
together to the earliest impact, separates overlap, applies a mass-weighted impulse with 0.15
restitution and retains tangential velocity. Environment bodies have infinite mass; moon velocity
comes from consecutive analytical orbit positions. Up to 24 contacts are processed per tick; a crowded
pileup freezes remaining travel instead of tunneling. True celestial positions are restored from the
analytical runtime after solving. All collision math uses logical doubles and never the render origin.
Impact damage is bounded, energy-scaled arcade tuning with a 12 m/s harmless-contact threshold.

`FlightSession` samples an eight-second collision forecast at 20 Hz.
The engine reuses the sphere, terrain and facility sweeps in logical space and bounds traffic
guidance to two close passes before the earliest predicted impact. In multiplayer, it compares
the predicted pilot pose with ships present in the latest snapshot. The estimates use current
velocities. Once the predicted impact clears, a 12 m margin around the last warned hazard can
keep the close-pass readout visible. The earliest predicted impact drives the countdown and audio.

During local flight, `FlightSession` runs `scanTerrain` at the 10 Hz maneuver cadence.
It samples the centre and two hull edges at up to 49 positions across 12 seconds or
6 km. Each future position uses the analytical body centre, inverse rotation, shared
terrain and liquid heights and the ship's current normal clearance. `forecastCollision`
ages the profile against world time, drops stale returns and compares crossing times
with the finer centre sweep and moving contacts. Facility box sweeps extend to the
profile horizon. `FlightController.estimateStop` supplies the fitted straight-stop
estimate at ground-relative speed. This readout issues no flight commands.
Station-controlled flight retains its own clearance checks and pad guidance.

[Shared collision guidance](milestones/milestone-18.md#shared-collision-guidance)
reads the pilot and world directly, independently of camera, mode and HUD visibility.
The centre sweep, profile, selected planet and maneuver segments use the fitted
support height and touchdown limits. The same landing surface and speed checks
distinguish a gentle dry landing from unsafe contact. The simulation owns the
actual outcome. `FlightSession` publishes the warning, advisory, selected-planet
plot and display profile in one store update. Between scans, the 20 Hz sweep
reuses terrain returns and refreshes the crossing for the winning terrain, water
or facility hazard. A nearer ship removes that mark. The cockpit annunciator, map,
HUD and chime use the same warning. [Collision guidance](../src/features/flight/collisionCue.ts)
uses the same pull-up decision as speech, even with sound disabled. Only hazard,
urgency and action changes reach the collision live region. A change of object ID, kind or surface invalidates
the old advice, even when two hazards have identical names.

Within the eight-second maneuver horizon, a detached controller estimates the held course,
four brief full-input turns, braking and a separate lift path for local terrain hazards.
It uses the current flight settings and samples local conditions along
each path. Short segments check moving ships, celestial bodies, terrain, and facilities. The Route page
compares measured velocity turn rate with the peak over the next half second and shows the held
and best tested clearance in the same readout. The estimate never issues flight commands.
Before escalating to **Brace for impact**, the preview also tests steering under braking. The alert
requires every sampled path to predict contact within three seconds. A clear path or a maneuver
that buys more time restores the regular warning. The maneuver search runs at 10 Hz. Between
searches, the HUD reuses maneuvers for the same hazard and discards them when the hazard changes
or the forecast switches between impact and close pass.
After the camera and origin update, the chase and cockpit HUD reproject the path, impact point, and
interpolated traffic positions through SVG refs. The fitted canopy outline clips spatial guidance in
cockpit view. The authored cockpits use the same normalized sightlines across the speed FOV
range. All thirteen fleet models have their own projected outline. An unfitted camera
uses the standard canopy from the pilot eye. The warning and maneuver values populate the top-center flight instrument slot
during an impact or evasion close pass, including when the hazard is off-screen. The contextual
action prompt returns when the warning clears.

The fitted cockpit consumes the same HUD snapshots at 10 Hz. Severity transitions
and changes to the fitted impact range also invalidate the atlas between samples.
The Blender display mounts
share one atlas, geometry and material per mounted interior. All thirteen
[flight decks](milestones/milestone-13.15.md) bake their matte instrument wells once
into local canvases. They skip the reflective cover and wear texture. Local attitude
comes from the logical planet center and interpolated ship orientation. The seat offset,
pilot controls and signal lighting update on the cabin group without writing to the camera
or simulation. Unmounting releases the atlas geometry, texture and instrument material.

[`navFits`](../src/features/flight/cockpit/instrumentAtlas.ts) projects all four corners of
the authored navigation face relative to the pilot eye through the cockpit’s fixed gate.
It checks both pairs of edges and a 12 CSS pixel inset. A screen with at least 210 × 114
visible pixels can carry the trace. The atlas reports whether it actually painted the
profile, so a radio call, a target screen or a manual page naturally yields the plot to
the glass. The corresponding DOM summary stays available to assistive technology.
[`flightProfile`](../src/features/flight/flightProfile.ts) supplies one scale and drawing
routine to Chase, the compact projection and the atlas. The canopy outline sets the
available width and sill. A resize observer reserves room for the current weather and
route below the pitch ladder without measuring the DOM in the projection loop.

The [Slipstream computer](milestones/milestone-13.17.md) uses the existing navigation
aperture. The flight store carries the discrete page, sheet and profile placement.
The atlas reads the current HUD snapshots, with transit taking priority.
Both cameras use the same drive indication and deck palette. The seated boarding
actor and cradle yield to the fitted cockpit until the exterior becomes visible.

`DeckTerminal` publishes the mounted radio or berth page to the current session.
Its accessible buttons and the instrument atlas share the same commands and the
existing speech and repair flows. Fiber picks the authored display mesh by UV.
The atlas checks the painted key against the current command before dispatch,
so a page change cannot turn a stale click into a different order. The switch
legends use the same station action as Tab. The terminal clears on unmount or
when the pilot leaves the seat. No extra canvas pass or simulation tick is required.

Every flight deck mounts the seated pilot's forearms on a throttle and flight stick.
`assets-source/flight_controls.py` fits each pair relative to the pilot eye and builds
the manufacturer's control heads above fixed sockets. On entry the cockpit samples the
dressed `crew-pilot` skin in the `Controls` pose. The two Blender grip anchors define
the contact planes, lever length and shaft radius. A private forearm mesh follows the moving
sticks at the paws and blends to fixed elbows through the wrists. Leaving the cockpit
releases the mesh, material, skeleton and pilot asset lease. The walking rig is independent.

Rapier was evaluated against its official [CCD documentation](https://rapier.rs/docs/user_guides/javascript/rigid_bodies/)
and [determinism contract](https://rapier.rs/docs/user_guides/javascript/determinism/). It offers richer
rigid-body contacts and deterministic WASM simulation. The shared arcade controller already integrates
logical doubles, with focused analytical sphere, height-field and box queries. A second body world would require a local
physics origin, kinematic/velocity handoff and lifetime synchronization. The focused analytical
solver keeps one movement authority and adds no dependency. Reconsider Rapier when contact torque,
complex rigid shapes, debris or larger scenes are actual requirements. This solver guarantees neither
cross-platform bitwise replay nor general-purpose rigid-body dynamics.

The default gun uses configured local hardpoints, inherited ship velocity, cooldown, bounded lifetime
and a separate relative travel budget. Alternating fire advances a persistent hardpoint index;
synchronized fire reserves capacity for the complete salvo. Holding fire repeats cannon shots at
the configured cooldown. Relative-motion sweeps against moving ships and the environment truncate
both lifetime and range travel. Missiles capture the selected hostile
within a configured forward cone/range at launch, inherit launch velocity, and use bounded
quaternion turns toward a constant-velocity intercept. Their target ID remains fixed when selection
changes; target loss leaves ballistic flight. They use the same nearest-hit sweep and lifetime path.
The railgun accumulates charge in fixed simulation ticks while fire is held and the shared reload
has elapsed. Release, slot changes, pause, departure and destruction clear partial charge. At 0.8 s
it traces a straight ray from local `[0, 0, -6]` against current collider positions; the first solid
contact truncates damage and the recorded endpoint. Its 0.25-second tracer does not reapply damage.

Flak emits a complete 12-pellet salvo from the same central muzzle, with deterministic disk coverage
inside a configured cone. One central pellet and a golden-angle disk pattern give stable coverage
without global randomness. Each pellet inherits ship velocity and follows the shared projectile
sweep, lifetime and damage rules. Salvos reserve their entire capacity before firing; a full buffer
does not emit a partial burst or consume reload. Short lifetime limits useful range.

A shared nearest-hit query handles swept projectiles and instantaneous rays. Collision layers and
owner/team filters disable self/friendly fire, while the environment blocks every weapon. The shared
`CombatSimulation.weaponHit` applies the target's `defense.weaponDamageScale` once
at impact, including rail traces, pellets and turret rounds. Direct damage and
collisions keep their own units. Fitted hull, armor and screen capacities determine
how much damage a pilot can take. Only shields regenerate after the configured quiet
interval. Screen type, power and condition set the rate. Gun assist and flak's lead cue use the selected contact's intercept; missiles show acquisition status,
and the railgun's aim marker uses the target's current position. Number-row/numpad 1–4 are active-flight input callbacks;
selection is published immediately, retained through pause/jumps and reset on respawn. Slot commands
also flow through `ShipCommand` for simulation replay. All slots share the ship cooldown, preventing
switching from resetting reload.

Rail traces record owner, logical start/end, age and lifetime and are capped at 32. Presentation
anchors the source to the interpolated central emitter and the endpoint to the recorded strike.
`RailgunEffects` uses fixed instance buffers for a straight bright core and blue halo, with thickness
bounded near the cockpit and scaled for distant visibility. A ref-driven central coil presents the
simulation charge; reduced motion disables its rotation. `WeaponEffects` reuses bounded missile-body
and amber exhaust-flare instances; `CombatScene` shares its bolt buffer with flak pellets. Laser cores share a second
additive instance buffer for restrained halos/trails. Up to twelve analytical sparks/debris instances
per impact/explosion use explicit effect age and seeded directions. Reduced motion suppresses these
particles. There is no per-frame geometry creation or unbounded emission history. Gun, missile, railgun, flak and detonation
cues use the existing bounded optional audio adapter.

`CombatSimulation` centrally owns spawning, destruction, target validity, projectiles and effects.
NPCs are removed on destruction; player death is retained until explicit respawn. Limits are ten
NPCs, 192 projectiles, 32 rail traces, 96 effects, 128 gameplay events and eight encounter asteroids.
The renderer adds at most 1,152 short-lived spark/debris instances and 192 bolt halos. Gameplay events
have a monotonic event ID, explicit simulation time, ship ID and tuple position, with typed fire,
impact, damage, destruction and spawn payloads. Damage includes source identity and actual shield
and hull loss. The authority marks the hit that emptied a shield and identifies missile contacts
on the corresponding impact events. Both flags are optional in protocol 34. A destroyed ship
cannot emit duplicate destruction or damage events.

`CombatSimulation.snapshot()`, `FlightController.snapshot()` and `Encounter.snapshot()` return
plain, detached JSON data, including tuples, configurations, commands, health, weapon cooldown and
railgun charge, AI reaction/state clocks, projectile guidance/range, events and pending respawns.
Snapshot allocation is explicit and never in the frame loop. Runtime vectors/controllers stay
private to gameplay and are not sent to stores. These are export contracts, not save loading,
schema migration or reconciliation.

`Encounter` owns pure simulation-time scheduling; `CombatSession` adapts it to analytical world
colliders. Main and Flight Range arrivals leave the schedule dormant. Combat Arena
scenarios supply serializable encounter plans. The shared scheduler assigns fixed homes to
zone slots, waits for all members of a finite wave to be destroyed before queuing the next,
and ends practice when the drone dies. Only Custom and Asteroid field expose manual staging.
The server rejects legacy encounter requests. Hyperspace & Multiplayer schedules a
five-slot patrol after eight active seconds.

Patrol slots reuse their system, generation and slot IDs after 12 active seconds. Fixed homes
stay clear of the starting area and retry when occupied or within 600 m of the pilot.
Other patrols search around the current player. Spawns check ships and obstacles, receive
three seconds of protection and retry after two seconds if blocked. The scheduler caps active
slots at ten. Reset and respawn rebuild the selected setup. Departure and disposal clear it.

Target cycling follows stable insertion order and is range-limited. Tab locks the offered combat contact.
X clears the target. Selection and lead math use logical
coordinates. A constant-velocity intercept outside weapon range/lifetime or without a positive
solution suppresses the lead cue, including the linear-quadratic edge case. Both cameras only project
these results and never choose a target or alter physics.

The sight, fighter AI and primary aim assist share `projectileLead`. Use the selected
weapon’s speed, range, lifetime and inherited velocity. Calculate muzzle offsets for
actual shots. The MultiplayerSession reticle tracks the visible interpolated hull,
while its sight estimates the target at the locally predicted input tick from the
latest authoritative pose. Cap this projection at 150 ms and hide stale solutions.
The server owns hits and damage. Reconciliation only replays flight.

`ShipAi` chooses patrol, pursue, attack, evade, retreat and disengage on each
fighter’s reaction timer. The ship retains its own world-space velocity command between
decisions. Both patrols and Daybreak fighters use the continuous drive. The shared
controller integrates acceleration, braking and orientation every fixed tick.
The planner derives pursuit speed from the fighter’s own `combatTurnSpeed` and drive
limit, constrains side and reverse orders, and budgets stopping distance with `routeStop`.
The ship intercept and weapon lead are separate. A projected close pass and fitted
lateral acceleration determine when to break. Nearby allies steer apart on predicted
close approaches. Stable ship IDs seed the pass direction and aim error. The fleet
still owns target assignments, formation, section damage and capital ship commands.

In offline mode, Escape pauses the shared clock. Focus loss only pauses it when the pilot opts in.
Maps clear fire and flight input
while the shared clock keeps running. Hyperdrive departure clears the encounter and suspends
normal collision/combat simulation. Arrival or abort
rebuilds celestial colliders at the matching runtime's current time; existing masked handoff rules
are unchanged. Player damage persists across jumps. Teardown clears entities and closes audio;
reattachment rebuilds colliders for React Strict Mode.

`combatStore` holds 10 Hz detached readouts, discrete sound and respawn state, and HUD projections.
`CombatScene` updates reused refs and fixed-capacity instance buffers for asteroids, lasers and effects;
Fiber owns their geometry/material lifetime. Ten reusable enemy model slots hide unused/far transforms.
Combat projections follow the readout cadence after camera update. On death, `FlightSession` releases
input and gives the local wreck its own visible-frame clock before enabling respawn. The clock
advances visual effects during the offline hold and keeps the local blast independent of snapshot
expiry in multiplayer. `FlightCamera` frames the wreck using terrain and facility collision queries.
The blast renderer batches smoke, glows and ember streaks with logarithmic depth.
Camera impact offsets are bounded, decay with simulation time and respect reduced motion.
`CombatAudio` decodes local weapon and damage stems after a gesture and consumes each event ID
once. Visual contact sparks stay independent. A ship hit uses its damage event for shield,
collapse and armor cues. Scenery contacts retain the generic impact. Missile contacts add a
detonation, and each destroyed ship gets one reactor blast regardless of visual debris count.
The local wreck clock plays the blast and reveal while flight is paused. The railgun
charge follows the local pilot's simulation charge. Up to three missile motor voices follow live
projectile IDs, positions and velocities from the same read model used offline and in multiplayer. Both
share the ten-voice weapon budget with fire and impact cues. Pause, mute, departure and disposal
stop the voices and release their nodes. Audio never gates simulation.
After audio unlock, a short-lived worker renders procedural fallbacks, impacts and the wreck reveal.
The audio adapter owns the worker, transfers samples into its context and terminates the worker
on completion, failure or disposal. An immediate hit uses the same synthesis locally.
The destruction screen hides the instrument tree with React Activity so its effects and
refs detach while its marker pool survives respawn.

Multiplayer authority consumes these same ship/weapon/AI rules through `engine/network/MultiplayerWorld`.
`server/createServer` validates intentions and owns room ticks, guest reconnection and transfers.
`features/multiplayer` predicts flight and adapts confirmed snapshots to the existing combat renderer;
it never runs client-authoritative weapons or AI. Multiplayer menus send neutral input while server
world time continues. Combat rewind remains future work. See [the complete network contract](multiplayer.md).

## Logical coordinates and render origin

Each system has its own logical coordinate frame. Positions and radii are gameplay metres with 138–405 km planets
and 25.5–54 km moons. Pilots use a fitted cruising limit and a shared braking curve. Definitions use parent-relative tuples or circular
orbital parameters. `SystemRuntime` validates/sorts parents once and reuses CPU `Vector3` positions.
A moon inherits its parent's translated position, without inheriting the parent's axial spin.

`RenderOrigin` rounds the interpolated ship position to a 1024-metre grid. Ship and celestial render
positions subtract that origin. Physics, navigation distances, spawn selection, and system IDs do not
change when rendering rebases. `FlightCamera` first translates its existing position by the origin
delta, then follows the new local target, preventing a damping lurch at grid boundaries.

Celestial surfaces farther than 18,000 km are hidden and zeroed. Reference beacons remain
bounded to 60 km. Terrain uses patch-local vertices and logical anchors, with a 20,000 km logarithmic
camera depth range. Sky/tunnel effects follow the nearby camera, and dust wraps
through a 4 km periodic field only when the origin changes. No enormous logical positions enter GPU
transforms. Stable system IDs and logical positions are the network synchronization keys. Floating-origin
changes remain client-only; cross-platform bitwise determinism is not promised.

## Definition preparation and safe arrivals

`StarSystemDefinition` is a JSON-compatible object with stable ID, name/description, chart position,
shared three-dimensional galactic position,
environment, celestial bodies, spawn points, default target and arrival ID. Body IDs are unique within
the system. Definitions support one star, rocky/gas planets and moons, parent links, positions or
orbits, radius, axial spin/tilt, palette/pattern, atmosphere and rings. Rotation/orbit angles are radians;
periods are seconds. Ring radii are multiples of body radius.

Validation rejects duplicate IDs, missing/cyclic parents, invalid star/moon hierarchy, non-finite
positions, invalid periods/radii, malformed palettes/effects, unknown targets/arrivals and unsafe or
non-unit spawn configurations. Runtime arrival selection adds the spawn offset to its anchor's
current logical position. It checks every body's radius plus a 100 m margin; an obstructing moving
moon moves the arrival above the local system's highest safety zone.

Current definitions are bundled and need no network assets. `loadSystem(id, signal)` is an asynchronous
preparation seam: future assets may be loaded there without coupling the state machine to promises.
Preparation validates and constructs a CPU runtime before activation. Unmount/abort/reset invalidate
an operation generation and abort its signal; late success/failure cannot affect another journey.

## Hyperdrive transaction

`HyperspaceController` owns explicit IDLE → ALIGNMENT → ACCELERATING → HYPERSPACE → EXITING → COOLDOWN
→ IDLE transitions. The clock takes a validated destination, distance, turn duration,
preparation readiness and bounded dt. It never changes a world, ship, camera, audio node or store.
At engagement, `alignmentSeconds` measures the shortest quaternion rotation from the
current hull attitude to the verified launch orientation. The turn takes 1.5–12 seconds
depending on that rotation and the fitted hull’s steering rate. The chart estimates it
from the current pose. The path, clock and cinematic camera share the committed time.
Departure sweeps allow the longest turn plus the entry and preparation window.
The clock carries fractional frames into ACCELERATING, which overlaps the last
second of the turn. Star trails follow the ship
through the overlap. The converter fades in over the last 62% of the lead-in and reaches full
charge 0.4 seconds after alignment, 1.4 seconds into entry. Before engagement the renderer can prepare the
tube and veils on their own render target. It offers the mask, flash, star field, backdrop, dust and active
ship materials under the travel lamps, restoring the ordinary light state before drawing.
Opening the chart requires no extra render. Releasing manual controls for a jump still allows
preparation while travel advances. Suspending the journey stops these offers.
The chart focuses search immediately and lets React interrupt the initial chart grid mount.
System preparation distinguishes vertex code and front or back faces even when lake and
ocean fragments match. Only prepare station hulls once their instance colors exist.
The terrain module bakes one 64 KiB CPU pattern. Each mounted terrain gets an independent
copy and disposes its own texture on teardown.

`ExplorationSession.beginJump` derives heading and light-year distance from shared galactic
coordinates. The controller scales transit by distance and keeps planned progress separate from
active elapsed time, so readiness holds can show HOLD without falsifying the flight timer. Detached
HUD snapshots publish at 10 Hz. Shared motion constants and the exit integral live in
`engine/navigation/HyperspaceController.ts`; feature configuration reuses them.

`GalaxyMap` and `HyperspaceLaneMap` draw the same route using the catalogue's chart coordinates.
`chartRouting` finds the shortest plotted path around the padded system markers. `hyperspaceLane`
rounds that path and samples its position and direction at the traveled light-year fraction.
The chart reads the journey clock at up to 24 FPS when compact and 60 FPS when expanded.
It writes the route prefix and heading-up
transforms directly to the DOM. The 10 Hz journey snapshot drives the text readouts and phase
changes.
The cinematic display suppresses map animation. A hold still shows the waiting readout. `HyperspaceStatus` owns journey notifications
and departure guidance. The curve belongs to the HUD presentation.

The shared departure planner first checks the galactic bearing, then at most forty cone headings
and the reverse bearing for a clear configured entry sweep. Alignment follows the selected local bearing; no
client-authored direction enters authority. Inside an atmosphere/facility, blocked plans remain
outside the jump state machine and network authorization. The pure `hyperspaceDeparture` planner
compares ten boundary escape candidates per attempt, preferring a short outward point with a clear
launch bearing before falling back to the full capsule. It never assigns authority state.
Guidance refreshes after 0.5 seconds or 500 m of movement; launch availability publishes at
10 Hz and is checked again on confirmation. The session closes the chart and restores keyboard
flight, then accepts Tab or the HUD button when the lane is clear. Cancellation/destination changes
clear the suggestion. Compact layouts reserve room for the guidance banner and flight instruments.

`planAlignment` integrates the incoming velocity into 32 quadratic arcs with matching tangents.
It checks each chord with a bound on arc deviation, then checks the remaining coast and displaced
entry ray over the full departure window. If necessary it shortens the velocity turn. A final
fallback keeps only forward momentum on the original approved ray and deducts the alignment
distance from the remaining sweep.

`HyperspaceFlight` eases out the incoming local spin and banks toward the launch bearing.
For normalized time `p` along the straight run and `c = alignmentEndSpeed × straightSeconds`,
the distance is `c × p × (1 + p²) + (entryDistanceM − 2c) × p^k`. Scaling the exponent
`k = easeExponent × straightSeconds / entrySeconds` retains the late burst while matching
velocity at the turn boundary and preserving the endpoint. Reentry speed
is solved from `exitDistanceM` and the integrated coast/braking curve, so tuning easing preserves
both travel distances. It retains the derived reentry speed through the reveal; braking begins
at 0.72 seconds of exit, after world coverage reaches zero while the optical fade continues.
The velocity falloff matches the configured resume speed. Exit sampling stores the final anchor and
adds analytically integrated remaining distance backward, preserving endpoint precision even for
very long paths. Offline and multiplayer both check the complete configured exit lead-in behind a
final pose and reserve the fitted ship's stopping distance ahead of it. Plotted contacts get
another 300 km before the destination's swept boundary. Relocation matches velocity and
selected throttle to the fitted speed limit. Normal physics never integrates hyperspeed. Offline abort adopts the
currently displayed safe pose with zero speed; network cancellation follows authoritative recovery.

System-only arrival preserves the existing twenty-four preferred holding-point candidates. If their extended
lead-ins cross another body, a bounded fallback checks eight azimuths at each of three lateral
clearances around the destination anchor. Every candidate retains the galactic heading and checks
the entire incoming sweep with the same conservative motion bounds; failure still rejects the route.

The three-second entry uses one clock for the drive mix, camera, exhaust and star field.
`jumpStretch` combines gradual extension with `entrySurge`, the 1.8–2.1 second ramp shared
with drive ignition and the exhaust wake. The impact sound, recoil and sparks start at 1.8 seconds.
`Starfield` uses `uStretch` for endpoint travel and as a linear multiplier for the white core,
cyan edges and blue source glow. The original star remains visible at zero stretch.
`jumpExposure` raises the smooth ramp to the fourth power for hull lighting.
`jumpBeamWidening` raises exposure to the sixth power for `uBeamWidening` so overlapping
trails stay narrow through the lunge. Exit reverses the curves, and reduced motion zeros
both starfield uniforms.
`jumpFlash` derives a narrow near-peak scatter envelope; it stays zero during
mid-growth, keeping brightness in the widening beams. There is no separate brightening stage or
full-length hold. Physical acceleration spans the entire phase. Tunnel coverage begins
at 2.82 seconds. Arrival braking starts 0.12 seconds after the mask clears on exit.
The persistent star field supplies every trail; star beams exchange with cloud-only transit under
near-white exposure. Star sources retain their sky coordinates under the opaque tunnel. A small full-screen quad
renders optical scatter after the foreground; the independent 80 m world mask preserves readiness.

One optical timeline covers three seconds of entry plus 0.42 seconds of flash recovery during early
transit. `HyperspaceController.crossingTime` advances through it, holds its opaque endpoint during
cruise and runs backward over the 3.42-second exit. Length and whitening share the same rise and
reverse together for exactly three seconds. Exposure peaks once at entry 3 seconds / exit 0.42
seconds and immediately fades, without a plateau. Both shader phases use the same width/glow
profile and spatial mask. Star sources remain on their original sky coordinates throughout the jump. Reduced
motion suppresses trails and flashes and uses a uniform opacity blend.
`hyperspaceVisuals` owns
continuous envelopes, recoil, rattle and smooth seeded noise. Per-journey variation affects only
presentation. Camera impulses and small rotations are removed before each follow update, preventing
accumulation. The camera publishes its final world/view matrices before rendering. Star vertices,
their exposed endpoints and the travel direction at infinity share the same GPU projection;
there is no separate finite-distance CPU vanishing point to introduce parallax or frame mismatch.
Reduced motion suppresses these effects; active journey time drives clouds without a
separate render clock.

A prepared destination cannot commit until HYPERSPACE has run for its minimum duration. Before commit,
`routeArrival` rechecks a source-facing corridor against conservative terrain/foundation, atmosphere,
ring and ancestor orbital-motion bounds. Source clearance covers entry, the distance-scaled transit
and preparation waits. Receiver clearance includes transit remaining after admission, readiness waits
and the exit coast. Cached facility extents bound orbital and rotational movement. Arrival validation
covers the backwards client lead-in as well as forward travel, including authority spawn offsets.
On entry to EXITING the runtime swaps atomically. `FlightSession` changes
the logical frame while the camera compensates both origin and ship translation, preserving relative
position, orientation and FOV. The launch-to-galactic turn settles during the first 10% of the fully
masked transit. The ship banks into the plotted course over the first 6% and eases out of
the turn from 84% to 91%. These steering adjustments add no time to either crossing.
A reset still explicitly snaps the camera.

EXITING stays at zero progress with full coverage until the matching destination SystemScene reports
its first frame after every terrain body has complete six-face base coverage. The renderer reports
readiness on the following frame, after that coverage has drawn. Stale source frames cannot unlock it.
Both CPU preparation and renderer readiness have
bounded 12-second deadlines. The 3.42-second exit stays opaque through 0.42 seconds; coverage falls
over 0.42–0.6 seconds, reversing the 0.18-second entry wipe. Optical trail visibility rises under the
near-white peak over 0.42–0.48 seconds. Star travel resets while invisible at handoff, leaving
arrival heads anchored. Beam contraction and recovery from white run together over 0.42–3.42
seconds. Braking, recoil/lens/audio impact and engine release begin at 0.72 seconds, after world
coverage clears. Lens widening holds through reveal before settling; chase-camera translation
follows the analytical braking path without accumulating a speed-dependent gap. Optical visibility
never changes world-mask coverage or destination readiness.
`FlightCamera` retains the pre-jump speed/FOV contribution through masked relocation, then blends
it toward the fitted speed contribution during braking. Cockpit's immediate lens updates and
chase's damped updates preserve FOV at both system commit and the normal-flight handoff.
The analytical distance integral exactly matches the final pose and handoff velocity. Gameplay
motion values live in engine/navigation/HyperspaceController.ts and the full swept corridor uses those same bounds. Celestial assets use
procedural geometry/shaders. The shared spacecraft GLB library stays mounted
across handoffs. The old keyed SystemScene releases its owned resources.

On cooldown entry, normal keyboard flight can resume when the flight menu is closed.
Camera mode and fuel survive. Both authority and offline arrivals resume at
the fitted speed limit. The arrival notice lasts three seconds.
Screen readers announce each journey phase. A held journey shows HOLD on the lane map. The flight
menu provides the abort control. `HyperdriveAudio` owns the gesture-resumed context
and master compressor.
`audio/HyperdriveRecordings` fetches four bundled WAV stems on mount without opening a context,
then decodes and caches them per context. Redshift starts its recorded rise according to the
remaining time to the lunge, seeking into the rise on shorter turns or late decode. The entry
and braking strikes follow the camera impacts. Only the tunnel loops. Its stereo position and
pressure follow the moving cloud banks. Cockpit filtering narrows the movement and emphasizes
hull vibration. Perihelion carries the turn, fades through charge and returns at the fitted
cruise speed as jump intensity falls. A destination readiness hold keeps the tunnel audible
and defers both the braking strike and the engine crossfade.
Synthesized converter and airframe loops reinforce the sampled beds and carry playback through
fetch or decode failure. Two bounded synthesized strikes cover unavailable crossing samples. Audio
loading is independent of simulation and renderer readiness.

Suspension mutes the master, freezes recorded one-shots and defers new cues until the journey resumes. Abort stops/disconnects
all voices and invalidates late decode callbacks; encoded/decoded buffers survive for the next jump.
Teardown additionally aborts fetching, releases caches and closes the context. A missed sampled cue
uses synthesis immediately and is never replayed when decoding finishes. The next mount can prepare
again, including React Strict Mode remounts. `CREDITS.md` records source/derivative provenance and the
deterministic Node authoring recipe; there is no runtime audio dependency or third-party request.

Failure before commit keeps the source runtime and current cinematic pose. HYPERSPACE readiness has a 12-second deadline.
Cancel before commit retains the source; cancel after commit holds at the destination. Both paths
release restrictions. The flight menu holds offline journeys. The per-realm **Pause when unfocused**
setting also holds them on blur or visibility loss until the window is visible and focused.
Multiplayer travel follows the normal menu behavior and keeps running. Bounded dt prevents
hidden-tab catch-up. Renderer failure
cancels travel and disables launch/map actions. Reset cancels first, then respawns in the current
system. No queued callback may revive a disposed session.

## Flight audio

`FlightSession` composes a single `engine/audio/FlightAudioMix` with player engine, combat and
flight alert adapters. The mix owns the gesture-resumed context, engine, weapons, traffic and
alert channels, low-frequency filter and common compressor. Important weapon, hit and alert cues
duck the two continuous beds with an 18 ms attack and 240 ms release. The session closes the shared
context after the adapters dispose their nodes. Hyperdrive audio owns a separate context.

At the HUD cadence, `FlightSession` compares the remaining guidance path or manual target
distance with steady range from the selected speed and the shared `fuelBurnRate` model.
This advisory uses existing local and network navigation snapshots and never changes inputs.

`FlightAlertAudio` synthesizes the three collision warning levels with the same chime timbre on the shared
context. Caution sounds once. Imminent repeats three higher pulses, and Brace increases their
pitch and pace. A level change replaces the current voice. Repeating cues run on the audio clock.
A fuel shortfall sounds two lower pulses once. Collision cues take priority and suppress missed
fuel chimes. Leaving active flight or muting alert audio releases the voice.

`ProximityWarnings` samples the displayed ground or assigned pad height at 10 Hz.
It compares consecutive samples on one reference and tracks the six crossings
per approach. `FlightSession` resolves those calls against the live collision forecast
and its tested maneuver before updating `CommsAudio`. Both cameras read its single
caption. A hazard can outlast the recording or interrupt a height call. Missed calls
are never queued. `FlightAudioMix` lowers the chimes during speech without restarting
their rhythm.

`EngineSoundModel` smooths speed relative to the hull's limit, drive load and cabin acoustics
independently of physics. `EngineAudio` plays Perihelion as continuous stereo loops. Ironclad
supplies the mechanical pulse. Eclipse carries the pitch through braking and comes forward
inside the cockpit. Caldera's low rumble and exhaust follow thrust, with more exhaust in chase
view. Camera changes blend the running loops without changing pitch or restarting playback.
The eleven local samples include air-relative canopy wind, a separate turbine for nearby
ships and five reaction control recordings. They decode once per context. Quiet shaft and
winding tones cover sample loading or failure.
Pause invalidates async attachment and schedules short gain fades/source stops; ended callbacks
disconnect owned nodes. Fading voices count toward a hard cap, even when a suspended context delays
ended callbacks. Teardown aborts fetching and releases caches. Settings survive reset.

`CombatAudio` consumes a read-only projection of the simulation supplied at composition.
Local shield hits use the stereo canopy filter. Shield recovery follows the local pilot's
charge and fitted capacity in both solo and multiplayer. The first charge after depletion
and the return to full each trigger a single cue. New damage fades the cue. Muting, landing,
power loss and changes of pilot or capacity reset the comparison. The recovery path blends
a centered relay with the stereo field before the canopy filter as the camera moves.
Armor and weapons share the cockpit bass shelf
and stereo narrowing. Confirmed enemy hits retain directional panning with gentler distance
attenuation. Muted events are consumed and stale cues are skipped. Up to ten transient voices prioritize player
hits/explosions over lower-priority distant fire. The three nearest moving engines are
selected within 1.1 km with small retention hysteresis; culled voices fade. The player turbine buffer
can be shared without transferring its ownership. The fallback models rotor and blade vibration.

`SpatialAudioProjection` computes bounded listener-relative positions and a smooth inverse-distance
envelope from logical coordinates, independent of render origin. HRTF panners supply direction;
distance/rear low-pass filtering and a pitch shift capped at ±12% supply restrained flyby movement.
No per-frame React/store updates, fresh audio buffers, or new audio context are needed.

## Input, overlays and accessibility

The DOM interface uses phosphor/amber theme tokens and the bundled Share Tech Mono font. Shared
`InstrumentButton` styles own button states, keyboard focus, and primary-action contrast.
`SegmentReadout` renders local SVG digits with a text alternative. Flight instruments and the bearing
scope consume the existing 10 Hz read models; they do not introduce a second telemetry loop. The
live HUD uses open instrument groups, short reference rules, a continuous bottom contrast gradient,
and the shared button's `hud` variant for quiet header controls. Full frames remain on maps, menus,
and warnings. Speed digits, slim engine bars, and the circular scope provide different visual weights.
The wireframe ship is a static SVG illustration. A pointer-transparent CSS CRT texture is static, with
no flicker, animation, filters on the WebGL scene, or additional renderer resources. Briefing and map
content can scroll in smaller desktop windows.

`PlanetMarkersProjection` runs after the camera rig each frame. `PlanetMarkerProjector` projects the
selected navigation contact, the current Tab suggestion, and nearby off-screen planets through the
active camera and render origin. Visible selected and suggested contacts receive targeting brackets.
Off-screen bearings intersect the viewport perimeter, and rear contacts keep their turn direction
and carry an AFT label. The bottom flight instruments reserve space below that perimeter, with a
resize observer publishing the inset to the marker projector. The layout spaces cues along their
edge and gives selected and suggested contacts priority. The bounded DOM marker layer updates
positions and arrow angles through refs and reads distances from the 10 Hz chart publication.

`Fullscreen` wraps the desktop launcher. It requests fullscreen on the document from a button
or Alt+Enter and follows `fullscreenchange` across browser exits and realm changes.
`FlightInputManager` installs flight key listeners only while piloting and clears held state on
pause. `FlightSession.attach` owns focus, visibility and discrete shortcuts for maps and the pause
menu. During flight and jumps it cancels browser navigation on Tab, including Shift+Tab and
repeats. A fresh Tab confirms the prompt. Shift+Tab requests manual clearance or
transfers control on a cleared approach. `useFlightFocus` wraps focus
at the edges of the active map, menu or focused HUD controls. Escape closes a map or toggles
the pause menu. Active jumps block maps and normal flight controls.

Flight begins when the renderer is ready and the window is visible and focused. Audio unlocks on
user input. Maps contain keyboard focus and release held controls without changing the flight
phase. Autopilot keeps its route and revision while browsing the map. While guidance is active,
the client samples neutral manual input and continues sending the same request to the room.
A pause packet would revoke that revision. Focus loss also releases manual input, mutes audio
and retains the active route. Returning focus resumes previously active flight,
with pilot keys disabled until the map closes. A map opened from the Escape menu returns there
on close. Selected destinations and targets use pressed states. Current-system, missing-selection,
unready and cooldown jumps show why the action is disabled. Target HUD
distances are surface distances. The instrument scope shows ship-relative bearing and the scene
marker follows the active camera.

When the tab is hidden, `useBackgroundFlight` replaces animation frames with a 20 Hz worker
wake-up. At most one message is pending. The same session advances on the main thread with
its normal 0.1 s cap. Only arrival readiness requests hidden renders, preserving the destination
frame requirement. Visibility return terminates the worker and discards stale renderer time.
Suspended tabs accumulate no simulation debt.

`MapCharts` keeps the preview system and contact in the open dialog. Picking a system clears
the survey selection. The local chart uses live telemetry for the ship's system and catalogue
positions at time zero for distant systems. The map footer shows the route and arrival action.
**GO** and **Enter** both call `FlightSession.goToMapDestination`. Local contacts use normal flight.
A remote system starts a jump with an optional contact. The shared arrival planner resolves
its planet or moon. At the flight handoff the session locks the original contact and starts
local guidance only if the jump was automatic. Cancellation and failure discard the pending leg.
`SystemScene` shares its terrain workers with one remote survey at a time. Changing the survey
or closing the map releases its surface textures and cancels outstanding work.

## Rendering and resource lifetime

`FramePacing` lives with the flight lighting context. It measures CPU time
from flight advance through main scene submission. It can reduce the current
preset's optional terrain publications to one or zero. Roots and handoffs
keep a slot and a pending result gets another opportunity after 64 ms.
No timing sample influences movement, collision, leases or the simulation clock.

On drivers with parallel shader compilation, one nearby object or small
group per spare frame can offer its real material and geometry to Three.
The active camera and scene supply the lighting. The first draw still
works independently. The renderer owns the programs and the material owner
retains disposal. There are no delayed compilation callbacks. In particular,
street preparation borrows the worker's geometry and the actual pavement
material without mounting a second draw. Map input subscribes separately
from the flight world so orbit controls can change without rebuilding it.

Track the actual program returned for each material. The next main draw can
select a different program for the same material. Check ownership before
polling readiness or resolving uniforms. System changes replace the system
subtree. The rest of the player scene can stay mounted. Build settlement
geometry on demand and share it within that system. On approach, one
template can use the same spare slot as a shader. Required geometry never
waits for that slot.

The opaque player exterior can skip rear faces of closed shells. Check
oppositely paired edges after welding exact positions and require positive
signed volume for each connected part. Expand each local box by the
projected near-plane radius using the inverse world transform. Keep both
faces near or inside a part, for open panels and in the shadow pass.
Interiors and transparent surfaces retain their authored materials.

The detailed ocean and sky depth passes count toward reported frame totals.
For caster admission, remove only the coverage passes that actually drew
and add back terrain draws saved by batching. This preserves the existing
shadow thresholds for the same visible scene. Each system owns the shared
ocean proxy. Its triangles enclose the analytical surface at the poles and limb.

During jump exit, station residency can use the destination position to
prepare an orbital exterior under the current light budget. The viewer must
cross the normal visibility boundary before it appears. Walking galleries
mount within 140 km and stay until the station leaves residency. Simulation,
collision, pad leases and the destination readiness gate remain independent.

The flight HUD keeps the instrument DOM in React Activity while the pilot
walks and through tunnel coverage. Hidden effects, observers and refs
disconnect. Only the active HUD owns menus, pilot actions and radio. The
instrument elements can return at the seat handoff without rebuilding the
navigation slots. Telemetry still publishes at 10 Hz.

[Unified illumination](milestones/milestone-13.10.md#rendering-boundaries) uses one mutable
flight sample and separate samples for visible stations and settlements. `SystemScene` and
`createAnchorLighting` evaluate the same logical star and dominant reflector. Use the
already attenuated flux for the primary directional light. Only body shaders doing their
own per-pixel eclipse test receive unattenuated flux. Keep the studio light rig independent.

For standard materials, set paint in `color_fragment`, add powered pixels to
`totalEmissiveRadiance` and put fixture spill in `surfaceSpill`. The shared `lightSurface`
hook preserves Three's BRDF, depth path and existing spotlight. It depends on Three r182
applying point and spot lights before the single directional light. Check this order and
the light contribution replay when upgrading Three. Bind the same sample across detail
levels, including the proxy. The Asset Library can isolate contributions and hold exposure.

[Artificial lighting](benchmarks/lighting-13.10.3.md) uses the same surface sample.
Register a `FixtureBank` with `useFixtureBank` on the rigid frame that owns the lamp batch.
Add a source for a group of strips in local metres. Keep the visible emission in the
original batch, and give both the same circuit. Negative circuits use safety power.
The flight canvas ranks sources after world transforms update. Effects levels allow
2, 4, 6 or 8 slots. Moving the viewer changes uniforms without changing the light list.
Service-room walls clip each source-to-surface segment at the live shutter opening.
Other bounded fixtures use their enclosure limits. No fixture allocates a shadow map.

[Indirect lighting](benchmarks/lighting-13.10.4.md) shares the stellar sample across
surface finishes. `sampleStarlight` blends the direction and colour of nearby reflectors.
`SystemScene` and `createAnchorLighting` call `sampleHemisphere` for the viewer and each
facility respectively. Use logical positions and local up for these samples. For covered
spaces, supply bounds and openings on the existing rigid `FixtureBank`. `FixtureField`
publishes the nearest visible enclosure in rebased coordinates even with spill disabled.
The shader evaluates each receiving surface in this frame, including the pilot and hull.
Only the indirect response sees the enclosure mask. Lamps retain their own wall tests.
This path adds no render target or pass.

[Atmosphere and exposure](benchmarks/lighting-13.10.5.md) use the camera position in
the last main draw for shelter and nearby illumination. `FixtureField` computes these
before slot selection. Do not feed framebuffer brightness, effects or debug overrides
back into adaptation. `SystemScene` owns the history across seat changes. A full tunnel
mask returns the gain to 1× and a new scene starts with neutral history. The exposure
lock and isolated layers only override the displayed gain. Pause freezes adaptation.

`LocalAtmosphere` projects a body-local ray towards the star from each anchor and the
viewer. Keep its projection, climate bands, drift and lattice filtering aligned with
`stormField.ts` and the terrain vertex shader. Apply cloud transmission once to local
direct intensity and keep disc visibility independent. Terrain evaluates its own cloud
shadow. Nearby fog uses atmospheric density, storm intensity and shelter. The existing
atmosphere and cloud passes retain ownership of the distant sky.

[Rendering diagnostics](playtesting/README.md#profile-rendering-in-a-test-realm) are
opt-in on a development Test Realm canvas. `FlightWorld` owns the hooks and their
cleanup. Each frame gets its own origin, camera mode, pilot and lease state before
submission. The next frame attaches the completed counters before advancing time.
Keep the trace outside React state. It retains up to 8,192 records with 24 events
each. A reset retires the trace with the renderer.

Label a subtree with `userData.profileGroup` and an offscreen scene with
`userData.profilePass`. The nearest group wins. Use changes in actual renderer
counters for draw ranges and instances. The world render nests the star pass, so
open the main timer after that pass returns. Three resets its counters after
the tunnel's built-in player shadow. Capture that delta before the reset and
include it in the offscreen totals. Its elapsed time is inside the main query.
Keep whole-render and pass queries
in different runs. `GpuTimer` polls up to 32 outstanding queries on later frames,
expires stalled results after 120 polls, drops disjoint samples and releases
handles on teardown or context loss. A trace spanning context loss is incomplete.
For consecutive non-overlapping scopes the earliest possible completion is the
later of submission and the previous earliest completion, plus the reported
duration. If this exceeds the observation time by more than 1 ms, stop issuing
queries on that context. Retire queued work and exclude its times from every
distribution. Also check the sum over the captured window. Keep raw readings
only for diagnosis.

Frame and pass profiles independently insert one WebGL2 fence after the primary
submission. Poll with zero timeout at later frame starts, using the same queue
and age limits as the timer. The observation includes queueing and browser
scheduling. Keep diagnostics independent of culling, lighting, quality selection
and authority. CPU-only runs use neither GPU probe.

### Camera visibility for architecture

`FlightLighting` owns one [ViewCulling](../src/engine/rendering/viewCulling.ts)
per scene lighting field. Register only independently owned, opaque batches.
Use static indexed geometry for buildings and streets, immutable placement
matrices for cities and swept translations for lift parts. A deforming mesh,
an index shared between draws or an attribute addressed by the old instance
number needs a separate review before registration.

`FlightWorld` runs the main camera test after matrix propagation and the star
pass. It uses the current camera and render origin, the live ocean and the
same local deck solids as the fragment masks. [ViewBounds](../src/engine/rendering/viewBounds.ts)
keeps near-plane crossings and requires all eight projected corners inside one
inset solid. Windows, doors, shutters and gaps never complete a solid. Existing
room residency and collision rules remain independent of camera visibility.

Trim the ends of a draw first. Pack separated runs only when enough interior
indices can be removed. Keep direct star casters on their original indices.
When packing instances, move colour, shaft, water and district data with each
transform. Restore CPU arrays, draw ranges, counts and visibility after the
camera draw. Unchanged camera-only buffers can stay resident until a different
consumer, a reference draw or teardown invalidates them. Moving lift buffers
are invalidated immediately so the next light pass sees the full geometry.

Use 48 triangles per visibility bound for the long, scattered street batches
in `UrbanDistrict`. Keep the 192-triangle default for other indexed batches.
The bounds change which runs can be skipped within a draw. They do not split
materials, add draw calls or change the star pass.

[Curve detail](../src/engine/rendering/curveDetail.ts) reuses the camera index
buffer for paired shell strips and cylindrical fittings on independently owned
batches. Declare strips at construction in original index order. Keep the
descriptions serializable for worker-built streets. Bound the displacement
between the two surfaces, including changes in triangulation. Use the nearest
camera depth of the entire strip, projection scale, drawing-buffer height and
the most oblique viewport ray. Keep full detail at the near plane, without a
valid projection and wherever a visibility cut splits a strip.

Adjacent runs change at staggered thresholds from 0.18 to 0.32 physical pixels
and return to full detail 0.07 pixels later. The transition is spatial. Each
strip submits one index sequence with the original vertex attributes and
material. Shell rims and shared edges stay fixed. Group contiguous rings that
share a seam. Keep alternate indices on the CPU for instant reversal. Release
them with the batch. Keep glass, sharp returns, deck markings and direct
shadow indices outside this path.

[PlanetCover](../src/engine/rendering/planetCover.ts) copies the interior
deck uniforms for terrain, water and sky. Outside an enclosure it can also
skip fragments behind the solid foundation of a surface hangar. Register
only a single full box with the standard bevel. Read the mounted instance
after matrix propagation, inset the test inside the box and leave clearance
for the whole near plane. A hidden, cut or fading foundation cannot provide
cover. Restore the interior uniforms after the camera pass. Keep this mask
separate from room lighting, exposure, collision and terrain residency.

For an open barrel vault, register the rigid opaque mesh, deck and continuous
upper arc with `PlanetCover.mountVault`. Use the same dimensions as the built
lining. Inset the arc at both ends and above windows to allow for polygon
error. The ray test uses the positive exit from the cylinder while the eye is
within 90% of its radius. It can cover the planet on approach while the
viewer is still outside. It leaves local lighting, the glazing, the far
opening and all geometry in front on their usual depth path.

Two other rules limit fragment work on layered surfaces. A double-sided
`PortBatch` can record the diagonal of each closed box rounded up with a
metre of near-plane clearance. Only opaque back faces beyond that depth
can be skipped. Sheets, drums and unrepresentable spans keep both sides.
For large receivers under repeated lights, `GROUP_POINT_LAMPS` compiles
a four-at-a-time irradiance calculation. All active lights, including fading
ones, must share the same frame, range, aim and receiver bounds. Share the
immutable aim and bounds by reference. Rooms, strips and rings always use
the individual tests. Keep the extra shader code off unrelated materials.

`UrbanDistrict` requests detailed streets and their irradiance mask from
`PlanetGeneration` above 3 projected pixels. The two scene workers load the
street builder on demand behind visible terrain work. They transfer typed
buffers, bounds and inspection ranges together. Keep the existing coarse mesh
visible until the complete replacement is resident. The original 6/4 px
detail thresholds still apply. Release the prefetched data below 1.5 px and
cancel the subscription and any queue retry when its owner changes or unmounts.
The district owns the mounted geometry, materials and texture. The plan,
collision and light sources remain independent of worker readiness.

The [frame time comparison](benchmarks/lighting-frame-times.md) covers the shared
visibility tests. Register a `solidDeck` only for an unbroken opaque slab in the fixture
bank frame. The same mesh may include a ceiling and raised circular pads. Inset each
plane into the solid and keep each disc inside the polygon edges. Only one nearby disc
is sent to the GPU. Keep the mesh reference current. Inside the enclosure, managed
surfaces, terrain, water and sky skip shading when the camera segment crosses a solid.
Hiding the deck, drawing a part or fading the mesh disables the test. Lamp power has
no role.

On worlds with oceans, bound the visible terrain by the horizon of the opaque water
sphere. Cache the greatest tangent reach of the coarse and stitched vertices. Refresh
the latter on a seam change. The bounding sphere accounts for the patch width and
its off-centre origin. Culling only affects drawing. Terrain selection, worker
priority, parent coverage, collision and the height query remain independent.
A zero reach marks a fully submerged mesh. Only cull a whole patch if both morph
endpoints are submerged. In mixed patches use the actual rendered position to reject
submerged fragments, leaving a two-metre margin. The far atmosphere rejects rays
through the interior of a nearby ocean disc and leaves the limb to logarithmic depth.

Group visible terrain leaves by their direct quadtree parent. Each root stands
alone. A cell contains at most four patches sharing a grid, detail level, morph
clock and material. Keep the original patch attributes on the CPU for stitching.
Only the cell mesh uploads them. Its layout effect releases the old GPU buffers
when membership changes. Restitching updates the affected position ranges and
the union of the fine and coarse bounds. The individual cache reservations
already cover all cell attributes and indices.

Before each camera pass, `ViewCulling.prepareTerrain` tests each eligible patch
sphere against that camera. Select contiguous index ranges from the 16 possible
visibility masks. Empty cells skip upload. Restore hidden meshes after the pass
so a reflection or a partial inspection cannot suppress the next view. Shadow
admission counts visible patches before consolidation, while the diagnostics
count actual draws. The terrain is a shadow receiver.

Compute each patch origin in double precision after rebasing. The vertex shader
uses the vertex index to select that origin and applies the shared body rotation
to local coordinates. The walking grid keeps its own transform. `setTerrainDraw`
handles morph, globe handoff, the walking inlay and the LOD inspector. Preserve
pending updates from other users of the shared material.

`FlightWorld` subscribes to the preview model alone. Fleet checkpoints can replace
the profile without rebuilding the scene. The live fit and boarding visit still come
from the flight session. HUD panels take displayed values at the usual 10 Hz cadence.

[Dynamic shadows](benchmarks/lighting-13.10.2.md) affect the direct stellar term.
`FlightWorld` owns one `StarShadowPass` and runs it after world matrices update, before
the main camera draws. Share its uniforms with facility anchors, the pilot, hull and
terrain. Keep eclipse, cloud, relief and fixture contributions separate. The depth
camera snaps in logical light space and renders in rebased coordinates. It uses
`createShadowDepthMaterial` and an independent scene override. A fully masked jump,
a total eclipse or a missing map disables sampling immediately.

Tag only opaque leaf batches with a positive `userData.starCaster` priority. Lower
numbers are admitted first. For large batches supply an owned `starProxy` geometry
with the same local frame. Animated instances borrow the current instance matrix
buffer. Use `starRadius` for batches with changing or mismatched bounds. A
`starShelter` array stores an enclosure centre and half extents in mesh coordinates
for coarse fallback. Never use these proxies for collision. Charge map storage to
the shared visual budget. Terrain coverage has priority over map size.

One reusable celestial shader supports ocean/cloud, desert, ice, volcanic, banded and cratered
patterns. Normals and a CPU-updated star direction provide day/night light. Atmospheres use a Fresnel
limb; stars use emissive surface/corona. Rings combine fine radial bands, transparency and an analytic
planet shadow. Per-system ambient light and seeded nebula backgrounds vary the mood.

Each mounted SystemScene owns one shared SphereGeometry, attached to bodies/atmospheres as external
primitives and explicitly disposed on scene teardown. Fiber owns declarative per-body materials,
rings, sky, ship exhaust, cockpit, dust, beacons and tunnel buffers. The tunnel keeps its own 512×512 player shadow map.
The crossing scatter needs no additional offscreen buffer or post-processing dependency.
One body owns terrain patches at a time. On reassignment, the outgoing patches stay mounted as the
globe recovers full pixel coverage. The incoming globe remains visible while its roots stream.
Scenes without terrain skip planetary worker startup.
The canvas owns its WebGL context-loss listener. A loss uses the flight deck's failure path to
release controls, cancel travel safely and return to the realm picker. Canvas unmount removes the
listener and disposes its usual resources.
Sky and hyperdrive components reuse geometry and
uniform references between frames. One persistent 12,000-star galactic catalogue supplies point and
trail billboards across all systems. Its 48,000 vertices fit 16-bit indices. The normal sky already
contains every star used by the jump, and the same angular pattern survives the world handoff. Buffers
depend only on sky radius, never system seed or frame time. Stars occupy 35–100% of that virtual radius.
Projecting a finite forward endpoint produces ray length. Endpoint travel scales with each star's
camera-space depth, reaching 98–99.5% of it at full stretch; a 0.5% remaining-depth floor bounds
projection near the camera. This lets distant stars' tails clear the viewport early, rather than
remaining short because their virtual depth exceeds a fixed sky-radius displacement. Each billboard keeps
its source at the unmodified star position; the signed outward projection is clamped nonnegative,
so its ray extends only toward the viewer. The former virtual head translation and inward scatter
are removed. Normal stars and rays stay at sky depth, so solid planets and moons occlude them.
They draw before atmosphere and the tunnel; the tunnel retains its independent 80 m boundary.
Width grows in CSS viewport pixels, with a perspective flare toward the viewer. The fragment
profile uses interpolated signed perpendicular pixel distance and reconstructs the local flare
from distance along the ray. Normalized corner coordinates would skew the core across the two
triangles of a tapered billboard; pixel coordinates keep it collinear. Fixed white cores, soft
cyan edges and diffuse blue halos brighten through the late width/radiance envelope. A round
source glow blooms around the fixed star; only the ray extends outward. At zero growth the
circular star point remains.
`jumpFlash` maps only the top 10% of foreground exposure to full-screen scatter, preserving
the white-covered beam/cloud exchange without washing out the main buildup.
Three-second entry/reversed exit and readiness gates remain unchanged.
Reduced motion zeros stretch and exposure, and the tunnel stays beam-free. Geometry, buffers,
draw count and the tunnel's foreground boundary are retained; there is no new particle stream, texture,
render target or accumulating star simulation.

Continuous-growth verification (2026-11-02): `npm run check` passed lint, 596 tests, strict typecheck and
production build. Chrome captures confirm dense rays before the flash in chase and cockpit views,
including 390×844, while the opaque tunnel remains free of stars. The Solara → Vesper → Aether →
Solara route, masked handoffs, abort and reset were exercised with a clean browser console. A 60-second
1920×1080 / render DPR 1 foreground journey sample on the local M2 Pro recorded 7,080 frames:
median 8.3 ms, p95 9.4 ms, p99 12.5 ms; peaks were 138 draws / 326,708 triangles. This mixed sample
includes map holds, generation and system handoffs rather than isolating beam fill. DPR 1.5 and OS
reduced-motion preferences were not exercised; reduced motion explicitly zeros beam growth.

Historical mirrored-timeline verification (2026-11-03, before the merged three-second beam curve): `npm run check` passed lint, 602 tests, strict typecheck
and production build. Complete entry/reversed-exit samples agree at 120 Hz for stretch, visibility,
flash and coverage; readiness holds retain an opaque, flash-free tunnel. All-system corridor and
real-server integration checks passed with the derived 853 km arrival coast. Browser checks covered
Solara → Vesper → Aether → Solara, both cameras, 390×844, chart focus, abort and reset with a clean
console. A valid 60-second 1920×1080 / DPR 1 mixed journey sample recorded 7,136 frames, p50/p95/p99
8.3/9.3/11.4 ms, and peaks of 104 draws / 326,708 triangles. It includes charts, preparation,
handoffs and captures; it establishes no isolated GPU or other-hardware guarantee. No new DPR 1.5,
OS reduced-motion, audible-mix or multiplayer load measurement is claimed. The raw record is
`docs/benchmarks/hyperspace-mirrored-2026-11-03.json`.

FlightWorld loads three local, uncompressed GLBs through `useSpacecraftModels`, with remote decoder
loading disabled. The player uses Spitfire; fixed enemy presentation slots alternate Striker and
Insurgent. Slots retain their hostile ID until destruction, preventing surviving hulls from changing
when an earlier enemy is removed. Each hull is one opaque textured mesh (3,512–8,292 triangles).
The offline asset recipe rotates +Z source noses to -Z, centers/scales every vertex inside a 4.8m
radius, transforms measured engine mounts and embeds one 1024px JPEG. A restrained emissive texture
lift preserves panel detail in shade. Existing 5m gameplay spheres and -6m weapon origins are unchanged.
The chase camera stands slightly farther back to frame the wider player hull.

The library shares geometry/materials/textures across all ships and persists across resets and jumps.
Hull meshes suppress Fiber disposal. The last library owner disposes each shared GPU resource once,
closes decoded image bitmaps and evicts the loader entry on teardown. A microtask deferral allows
Strict Mode's immediate effect replay to reacquire the resource before disposal. The cockpit remains
procedural.

`spacecraftLighting` places up to eight steady running lamps on actual hull vertices and offsets them
along surface normals. The shared standard material adds local colored light pools and a restrained
view-dependent rim, retaining the original texture and environmental lighting. This uses no per-NPC
scene lights, shadow maps, external textures or post-processing. Player lighting is cyan; hostile
lighting is amber, including the nose/wing lamps visible during head-on approaches.

`ShipEffects` owns one declarative instanced-quad batch per craft with nozzle discs,
camera-facing halos, one compact plume and 144 spark slots per engine, plus running lamps. The
largest hull uses at most 890 quads. Each plume integrates its ellipsoid in at most eight samples
and uses the first luminous sample for logarithmic depth. Mounted shader uniforms consume engine
power, speed, CSS viewport height and explicit world time through refs. Sparks start just beyond
each nozzle lip. Seeded bursts vary their timing and strength, and each spark has its own size,
lifetime and curved path. A small subset remains active in cruise. Ignition, high power and the
two jump bursts use more of the same pool. Distant nozzles render fewer sparks.
The plume samples a narrow core and a turbulent outer layer together, with compression bands
at high power. Its length stays below 4.1 m even during a jump.

Each `Starfighter` shares one `EngineLighting` instance between the exhaust and its production
hull and equipment materials. It follows engine power on the effect clock, holding the last
hot tint as the metal cools. Jump cues and reduced motion bypass the normal ignition envelope.
The material shader transforms individual GLB parts into the ship's socket frame and applies
local light falloff around each nozzle. Only the recessed baffles change emission on the shared
Ion material. The effect adds no scene lights, shadow maps or render passes.

For weapon damage, `CombatSimulation` records the relative sweep at the existing sphere
contact as an optional ship-local ray. `ImpactState` intersects that ray with the mounted
exterior. If a grazing shot misses the mesh or an older event lacks a ray, it projects
inward from the contact side. Only the simulation decides whether a hit deals damage.

`DamageEffects` owns the armour materials and one refinement worker. The worker starts
from the shared, undamaged mesh and interpolates its attributes near recent strikes. Up to
four close hulls can use extra geometry, each with a limit of 18,000 added vertices. Other
detailed hulls retain surface shading. Repairs, slot changes and teardown release private
buffers and restore the original materials. These visual marks are temporary and do not
alter boarding, collision, saves or network authority.

`ManeuverEffects` reads body angular rates and world drive acceleration from the controller.
Differencing rates produces counter-thrust during stabilization. Station locks and takeoff use
pose and velocity changes, and jump alignment uses the analytical orientation on the journey
clock. Resetting the sample history prevents bursts across relocations. Each authored hull
uses a cached set of up to 16 ray intersections on LOD0.

`EngineLighting` owns one `ThrusterValves` bank per hull. Its pressure drives panel lighting,
nozzle glow and plume emission. The last sampled controls distinguish deliberate maneuvers
from corrections. On release the plume length and brightness decay toward their trim levels
with a 105 ms time constant. Simultaneous jets share the brightness of a pair.
Hull profiles and the fitted J2 or J5 set the pulse interval,
plume shape and jet pitch. `Thrusters` owns and disposes the instanced collars and gas
volumes. The collars drop out at 48 m and the plumes fade out by 100 m. After cutoff the
gas retains its release direction as the ship rotates. Only the player's bank feeds
`EngineAudio`. `ThrusterSound` uses the strongest nozzle's pressure, hull model and fitted
pitch to blend gas, fine hiss and hull vibration loops. The cockpit muffles the air layers
and brings the hull forward. Releasing the controls leaves only a trace of automatic trim.
Cinder and Foundry add a short pressure surge once per deliberate maneuver, at least 0.4 s
apart. Individual valves never trigger sounds. Flight forces stay unchanged.

Speed scales the plume, ember streaks and the spread of the wider bursts. For pilots, the fitted
speed fraction shifts blue flames and glow through amber to crimson. Engine power
controls how brightly the jets burn during acceleration and braking.
A minimum screen footprint keeps distant engine and running lights readable, capped at an 8 m
optical radius and faded beyond combat ranges.

`FlightWorld` owns one shared instanced contrail batch. Each emitter samples its moving nozzles
into a ring of at most 12,288 stretched particles. Each endpoint retains its double-precision
system position, launch direction, a bounded share of the ship's velocity and the local air
at emission. The initial rearward kick eases over 0.1 world seconds. Particles then coast in
vacuum or drift toward the moving air velocity under analytical drag. Nearby ships share the
player's planetary readout for density, ground motion and wind. Speed, thrust and density set
lifetimes up to three world seconds. Each nozzle carries a continuous turbulence phase along
the sampled path, and the bright core cools before the diffuse skirt fades.
Emitters sample by time or distance and subdivide long
frame-to-frame paths into shorter sections using the sampled positions and emission times. A live
tip fills the interval between samples. The trail shares the plume's tinted skirt and brighter
core, with tight overlapping caps at the nozzle and between samples. Positions convert to
render-relative coordinates on upload.
Resets, world changes and reduced motion clear the batch. Ship removal, throttle cuts and jumps
end emission and leave prior particles to fade. FlightWorld updates the clock and player
emitter at priority -2,
slots synchronize at -1, NPC/guest poses and emitters update at -0.5, and both batches update at 0.
The shaders use logarithmic depth and render at exhaust order 30. Fiber disposes the batch geometry
and materials. Shared hull resources retain their existing library ownership.

During jumps, FlightWorld samples the cinematic phase and passes a bounded exhaust appearance to
the player hull. During the second half of the overlap between alignment and acceleration, new
contrail emissions fade as the local wake stretches and brightens. The wake takes over by the end
of the turn, before the straight run can outrun the world particle sampler.
Each player nozzle uses eight instanced strips to curve the wake toward the
earlier flight path. A single straight quad handles the crossings. Both bursts reuse existing
spark slots. These local effects stay inside the tunnel's foreground
depth boundary. The wake grows and heats through entry, stays white-hot in transit and recedes at the
normal flight handoff. The destination commit clears source particles through the existing world key.

The [10.2 tunnel](milestones/milestone-10.2.md) projects a polar grid along two chart samples in
`tunnelPass`. Its angular UVs span a continuous turn with a duplicated seam. The wall shader
warps four periodic noise channels into rotating cloud banks. A second density sample toward
the center picks out bright rims. The inner vortex turns faster than the walls, and fourteen
instanced streaks pass the ship. The banks and hull light share the same rotation rate.
The cockpit glass reads the shared light direction and pulse each frame. One depthless
RGBA8 target uses half the buffer width and height on High, capped at 1800×1080 at every
setting. The target holds display-referred color. The final depth-tested quad samples it
directly, independently of stellar exposure. The existing flash stays above the foreground.
`HyperspaceTunnel` owns the pass across journeys and releases the geometries, materials,
instance data, texture and target on teardown. Only the immutable 256² channel bytes persist.
The pass restores the previous render target and records its draws before Three resets counters.

Only full coverage in HYPERSPACE suppresses source scenery draws. Lights stay mounted
to keep shader variants stable. The star group returns as soon as the mask opens. EXITING
renders the incoming system behind the mask. The arrival gate checks the destination
identity and terrain readiness, then waits for a new main camera submission. The
tunnel, cloud and shadow passes cannot satisfy that condition. The
camera's chase-only move uses journey progress and an alternating seeded side. It is
subtracted before damping and is zero by commit. The lens direction offsets the projected
eye during the move. Reduced motion keeps a static straight view and suppresses passing veils.
The ship and tunnel use the same cached chart course. `sampleRide` smooths the upcoming
bend over a one-second window and adds a sweeping lateral path. The chase camera follows
that path 0.34 seconds behind the hull. The cockpit shares the translation with a smaller bank.
Only the rendered pose moves off the centerline. The flight controller and arrival pose stay
on the planned route.

The rotating light crest drives the wing dip and hyperdrive rumble. The hull drifts away
from the crest after 0.22 seconds and counters the movement as the light passes. Both the
current and delayed poses come from the journey clock and settle before the handoff.
Wall brightness cannot affect mask opacity or destination readiness. The shadowed spotlight and dimmer fill follow the displaced hull.
System sun/ambient/sky fill fade with world coverage so the tunnel light retains contrast.
Only the visible player hull or cockpit casts and receives tunnel shadows in a 512×512 map
with a 32 m light frustum. The light updates its map only during
an active, unheld jump; normal flight has no shadow pass. Fiber owns the light and its map, retained
across journeys and disposed on teardown (roughly 2 MiB color/depth storage).
FlightWorld owns/disposes one shared custom depth material. `shadowDepth` removes logarithmic-depth
chunks only from the shadow pass: comparisons require projected light depth even though the world
camera uses logarithmic depth. Hulls retain their existing shared GLB resource ownership.
Reduced motion freezes light directions/pulses and cloud motion while retaining steady illumination.
The cockpit follows the hull-specific socket while the camera impulse moves relative to it.
Authored cockpit meshes share the existing cockpit and tunnel lighting path.
During jumps, glass highlights share the continuous journey clock with the tunnel lamps, avoiding a
reflection reset when the destination world changes.

The transparent star field draws at sky depth (order -6), behind solid planets, moons and other
opaque geometry. Atmospheric sky (-5) and celestial transparency (0) composite over the stars and
their stretched rays. The depth-tested tunnel mask follows (10), preserving nearby opaque
ship/cockpit depth at a logarithmic 80 m boundary. Glass highlights follow (25), exhaust (30),
then the depth-independent crossing flash (40). Fiber owns every declarative geometry,
material and light. The reduced-resolution tunnel pass and local shadow map precede these ordered scene draws.

Fiber 9 copies shader uniform wrappers when applying props. Update per-frame scalar uniforms through
the mounted ShaderMaterial ref; mutating the original props object's number does not update the GPU.
Vector uniform values are stable reused objects. Reuse scratch vectors/quaternions; never create
geometry or publish React state per frame. The flight frame callback has priority -2 so simulation,
origin and camera update before world/effect presentation. No positive-priority callback takes over
rendering.

Reduced motion disables dynamic FOV, turbulence, recoil/rattle, tunnel animation, star trails, light crests,
moving light/glass highlights, alignment bank and axial spin. The tunnel still
masks a transition and progress remains legible. Device pixel ratio stays bounded. LOD/adaptive quality
and broader hardware profiling are future improvements, not a promise of universal 60 FPS.

## Adding weapons and enemy configurations

- For another laser loadout, define a `ShipConfig` in `engine/combat/config.ts`. Set local -Z-forward
  hardpoint tuples, alternating/synchronized mode, projectile speed/damage/range/lifetime, inherited
  velocity fraction and cooldown. Place muzzles ahead of the hull. Synchronized salvos reserve
  all slots before starting the cooldown. Keep the shared sweep, damage and event paths. Add
  behavior tests for new boundaries.
- A new weapon mechanism extends `WeaponSlot`/command/config contracts and the focused firing branch
  in `CombatSimulation`, reusing nearest-hit collision and centralized damage. Extend input bindings,
  `WEAPON_CHOICES`, telemetry, audio timbre/effect consumers, and document the actual controls. Test
  release/pause/departure cancellation, inherited velocity, environment/friendly filtering, complete
  salvo capacity, range/lifetime and fixed-step replay. Never apply damage from a renderer or tracer.
- Define an enemy ship by composing `ENEMY_SHIP` with a distinct name, defense, handling, mass/radius
  and loadout. Tune `AiConfig` reaction time, aim error, aggression, maneuverability and retreat
  threshold independently of its appearance. `CombatSession.spawnSlot` is the explicit encounter
  composition point for choosing a loadout per slot; keep the stable slot ID on replacement.
- Add appearance through the spacecraft library/presentation slot composition, retaining shared asset
  ownership. Weapon hardpoints belong to gameplay configuration, engines/lamps to the model. Check the
  visual hull fits the collision sphere. Test every system's safe arrival/spawn and inspect both
  cameras, floating-origin effects, pause, respawn and final resource teardown.

## Adding a system, planet or moon

1. Add a JSON-compatible `StarSystemDefinition` to `engine/world/systems.ts` with a new
   stable system ID, chart position, distinct galactic position and environment palette. Galactic axes
   share local +Y up and -Z chart north; do not infer routes from decorative chart coordinates. The catalogue validation runs on import.
2. Give its central star a fixed position and unique body ID. Add three or more worlds as desired,
   with star-relative positions, radius, surface pattern/palette and rotation. Reuse the existing
   `star`/`planet` data helpers or write the typed objects directly.
3. Add moons with a planet parent ID, radius and orbit (radius, period, phase, inclination). The orbit
   must clear the parent plus moon radius. Parent array order does not matter; do not rename stable
   IDs casually if saves or multiplayer are introduced later.
4. Add an arrival spawn anchored to a body, an offset outside the body +100 m safety margin, and a
   normalized quaternion. Use [0,0,0,1] to face -Z. Check the visible ring extent and other moons too.
   Assign arrivalId and defaultTargetId. Add optional atmospheres/rings using the same renderer.
5. Extend validation/orbit/arrival tests with the new data. Run `npm run check`, inspect the local
   chart, fly near its primary world, then jump in/out in both camera modes and a smaller desktop window.

Adding a surface pattern requires a typed pattern, validation entry and one shared shader branch;
never fork the entire system renderer for a single world. Planetary LOD is presentation layered over
the same deterministic height field and logical hierarchy; use the detailed extension recipe linked above.

## Verification and future work

Pure tests cover validation, hierarchy/order, analytical orbits, coordinate conversions/rebases,
target/distance/bearing logic, safe arrivals, every jump phase, cancellation and load recovery. Browser
adapter tests cover maps, stale held keys, visibility, disposal, reset and flight restoration. Camera
and physics tests retain the Milestone 2 replay, boost and steering coverage, with bounded camera
impulse/settling and reduced-motion suppression. Audio adapter tests check one-shot cue timing,
gating the exit cue while arrival is held, suspension muting, restart and complete node/context teardown.

`npm run check` runs lint, all tests and a strict production build. Browser QA must cover the entire
Solara → Vesper → Aether → Solara route, orbital contact selection, maps, jump masking, phase/status
feedback, camera modes, abort/recovery, small layouts, focus and console health. Tests cannot certify
native pointer capture, GPU performance or audio perception on every device.

Combat regression tests additionally cover cooldowns/expiry, aim assistance, shield/hull rules,
regeneration timing, high-speed ship and relative projectile sweeps, moving moon boundaries, impact
momentum/energy, AI state transitions, complete five-ship combat, all-system practice encounters,
30/60/144 FPS replay, ten-enemy lifetime bounds, map/departure/respawn cleanup and audio teardown.

Authoritative multiplayer PvP/cooperative PvE is implemented in Milestone 5. See the
[dated verification record](milestones/milestone-5.md) for real-client tests, two-browser checks and 2/8/16-client
load measurements. Milestones 6–7 add planetary/station systems; see the
[acceptance record](milestones/milestones-6-7.md) for their current evidence and limits.

## Seeded planetary visual generation

[Stylized Worlds](stylized-worlds.md) adds an authored environment palette resolved by both
orbital baking and local materials. [Environmental streaming](environment-streaming.md) owns
a fixed-level cube-sphere grid independent of terrain patches. Regional packets sample the
same placements as local cells. The camera and projected asset size control representation,
while ship motion and camera orientation prioritize worker preparation and terrain retains
its own camera-aware refinement. Ground shade decals use the shared normals. Graphics tier
and user preferences are low-frequency store fields.

[Phase II](planetary-environment-phase-ii.md) extends the shared terrain with warped ridge belts,
drainage cuts, impact structures and body-local relief. Workers bake the same heightfield into
terrain geometry and orbital atlases. Presentation owns the scenery kit, water optics, analytic
ship shadows and surface wash. These consume the body frame and world clock without authority
state.

The [celestial rendering guide](celestial-rendering.md) covers the terrain streaming and stitching
policy, body-frame atmosphere and cloud integration, lighting, quality presets and body authoring.
The [seamless rendering guide](seamless-rendering.md) records the current transitions, device budgets,
readiness checks and extension rules across planetary and orbital rendering.

The shared planetary field separates fast terrain height queries from richer surface descriptions
(elevation, slope, temperature, moisture and normalized physical cover). Spherical-domain seeds and
bounded landform modifiers drive every archetype; engineered irregular foundations preserve explicit
catalogue anchors. Workers sample the same final field when baking orbital cube faces and terrain
attributes. Rendering never supplies heights back to physics.

Inland basins are body-fixed catalogue landmarks. Their water datum feeds the same clearance,
liquid-contact, chart and route queries as the ocean. A bounded outlet cuts the heightfield and
feeds a small visual flow ribbon. Registered river reaches add a cached body-local grade and
channel profile shared by collision, navigation and water geometry. Terrain vertices carry
forest, lava, pigment, cultivation and wetness. Regional canopy shading uses the same forest
field as the instanced stands. The [Milestone 9.5 handover](milestones/milestone-9.5.md) records authoring
and verification.

Revision 7 groups consecutive spline spans into bounded reaches. The closest point sets
the half-width, grade and distance along the channel. The floodplain cut extends at most
1,550 m from the centreline. Width noise vanishes at authored nodes. River geometry carries
the same half-width vector across each section so the reflection shader can estimate a bank
intersection in body space. Highlights, eddies and reflected trees remain visual estimates.

For temperate woodland, a regional job visits 4 × 4 local cells and transfers packed root,
signed spread, height, tint, rank and normal records with a one-based slot index. A sparse
sample remains available when the KTX2 cannot be used. The existing local grid and random
streams preserve identities. SurfaceScenery owns the decoder result and Woodland owns one
instanced draw per resident stand. The card mask consumes the coverage that actually made it
into the local mesh batches. Failed admission leaves the canopy visible. Each stand releases
its geometry, material and allocation estimate on replacement or eviction. A filtered relief
pattern in the fallback texture's BA channels carries distant canopy contrast without
creating distant objects. That pattern represents density, not individual tree coordinates.

SystemScene shares a deterministic 64³ RG8 noise texture across cloud layers and terrain and
globe cloud shadows. The sky integrates scattering per ray. Terrain interpolates optical
transmission, in-scattering, horizon visibility and cloud shade from its morphed vertices.
The fragment stage still resolves material detail, ship shadows and specular response.

The nearest detailed solid body with clouds owns a single low-resolution weather pass.
The red channel retains the original surface noise sequence. Green holds periodic rounded
lobes for cloud erosion. `stormField` reconstructs the seeded climate fronts from
`WEATHER_CELL`, the shared phase and three neighbouring weather regimes. `weatherAt`
continues to supply the pilot's local visibility, precipitation and wind. Rendering only
softens the edges of climate bands. Rain drives the existing wet-ground material response.
The sun, drifting bank and radial height use a common rotating coordinate frame.

`windAt` adds gusts and three-dimensional turbulence to the regional flow.
`PlanetaryEnvironment` rotates that vector with the body and scales it by local density.
During a guided surface landing, `StationSimulation` owns the locked pose and calls
the flight controller's surface drag calculation once before each approach or final
descent move. Docked poses stay anchored. Client prediction samples air, body positions
and terrain at the replay substep time without changing the displayed world clock.
The 10 Hz instruments compare horizontal flow across the approach layer for the
[wind shear warning](milestones/milestone-17.md#174--gusts-turbulence-and-wind-shear).

[Lightning](../src/engine/planetary/lightning.ts) samples the active rain cells
at seeded strike times. Each observer converts its position to rotating body-local
metres. One reusable bolt and a shared light sample drive the cloud, terrain and
hull shaders. Reject cloud history during the pulse and on the first unlit frame.
`LightningPlayback` compares pending thunder arrivals to the presentation clock.
`ThunderAudio` owns the decoded sample and two voices on the shared traffic channel.
No strike history is persisted or sent over the network.

[Fresh snow](../src/engine/planetary/snow.ts) reconstructs the last 900 simulation
seconds from anchored 25-second intervals. Each climate node stores the surviving
deposit and its weighted wind at both ends of the interval. Up to 256 nodes per
body are cached for the current interval. The flight instruments sample eight
nodes and the shared surface normal. Detailed terrain uses the same fixed lattice
through a moving 4 × 4 × 4 half-float texture (512 bytes, refreshed at 2 Hz).
Only the sampling window follows the eye. Rime Survey uses the regional deposit,
rotates the wind into the apron frame and masks maintained surfaces separately.
Fresh snow changes shading only. It never enters permanent cover, terrain height,
walking support, saves or network snapshots.

`cloudPass` draws a quad before the world pass, saves and restores the current target,
and owns two pairs of colour and logarithmic distance textures. Reprojection uses the
previous body-relative eye, inverse ray transform and opacity-weighted distance. The
full-size shell resolves colour across depth breaks, biases front depth toward the mean
near the ground to keep distant banks behind ridges and blends into the orbital model between 1.47 and 2.1 body
radii. It never writes depth. The draw counter includes the offscreen quad. Sample count
adapts independently of target size. See [weather budgets and caveats](milestones/milestone-9.5.2.md).

At intermediate altitude, PlanetTerrain and CelestialBody each own a useRegionalMap
instance. The former requests RGBA relief strips, the latter signed RG coastal depth.
Both use the tangent frame of a stable regional cell, lead the camera, blend a complete
new map over the previous one for 650 ms and release the old allocation. Each layer
queues one strip at a time. The 128² relief field encodes two horizontal slopes,
convexity and forest density from the shared geographic queries. One extra border
sample makes slopes independent of strip cuts. Shading resolves each gradient against
the local sun before blending across different tangent frames. An edge mask returns to
the mesh field outside the map. The same 64³ noise texture supplies body-fixed surface
variation, independently of animated cloud coordinates. See [the aerial flight record](milestones/milestone-9.5.1.md).

SystemScene owns a two-worker PlanetGeneration queue for terrain, short surface-map strips,
scenery cells, city layouts and transport ribbons. Visible root/refinement work has priority. Requests
for the same key share one worker job. Short coastal depth strips reuse the terrain sampler and
have a bounded texture overlap. The water material samples those maps and the orbital atlas
for reflected landscape color at close range. Valley mist volumes composite over the physical
atmosphere and light terrain and instanced scenery within the same body frame. Job IDs and the
surface revision prevent obsolete callbacks
from adopting disposed work. React owns presentation selection at low frequency. Mounted refs own
frame-rate transforms and uniforms. Each owner releases its buffers and textures, while published
maps are released after the blend and replacement commit. Incremental GPU allocation estimates
include mipmaps and fixed instance capacities.

At walking speed, `SceneryStream` can retain a completed cell for eight seconds
after its last selection or prefetch nomination. This covers short reversals in
rank near a cell boundary. Only the CPU data stays warm. Keep the 850 ms visible
hold, 460 ms fade, four publications per tick and 32 entries per tier. An incoming
request can immediately replace a cold entry. At 15 m/s or more of tangential
motion, predict the shortlist 240 ms plus one bounded worker round trip ahead.
Use at most two spare requests when visible work has drained. Reprioritize a
prediction on selection and cancel it on diversion. A prediction never starts
a fade. After 500 ms queued optional jobs may pass newer optional work, behind
terrain, nearby city geometry and visible scenery.

A small pure building-recipe module supplies normalized parts to renderer geometry and oriented
collision boxes. District layouts and the authored pad corridor remain static and serializable.
The nearest city prepares up to sixteen full-detail blocks. Projected sizes and complementary
dither masks hand off between building proxies and detailed geometry. Buffered admission uses
lookahead and preserves outgoing blocks until their fade ends. Footprints blend into nearer
representations by day and night.
Cached rotated box bounds reject irrelevant sweeps before the existing precise solver. Decorative
vegetation and small rocks never enter authority or network snapshots.

Catalogue preparation defaults omitted planet fields and retains explicit landing eligibility, ocean
settings, hazards and warning zones. The shared spherical zone geometry drives chart outlines and
AGL warnings. Surface navigation projects both the ship and the selected beacon into the current
body frame to compute ground range, grid bearing and elevation. The existing ship-relative bearing
scope continues to point to the 3D beacon.

The planetary survey renders a unit sphere on demand. The selected `SystemBody` supplies its
orbital atlas through `useSurvey` and requests fine strips while the survey is open. The chart
shares the baked face buffers and budgets a separate cube texture for its WebGL context. It
releases that texture on replacement, body change or close. `GlobeProjection` supplies one
orthographic frame for terrain sampling, river paths, airspace and interactive markers. Rotating
the view leaves the body frame, simulation clock and flight camera untouched.

The planetary overlays share one budgeted 160 × 80 RGBA texture while enabled. Longitude
wraps at the seam. The chart samples the selected layer once per simulation second, offset
by 0, 60, 180, 300 or 600 seconds. Wind glyphs project local tangent vectors through the
pin frame. Wind animation uses the chart clock and stops under reduced motion. Temperature
uses the same model as surface exposure, at the climate datum for the globe and at terrain
height for exact site readings. Analytical orbits supply the star direction at forecast time
without moving the active world. Exact site reports remain available without a texture.

Approach advisories use the live clock, independent of the selected layer time. They sample
the active ground track or estimate a great-circle approach using the fitted speed profile.
Remote estimates include the chart jump time and a separate arrival-corridor preview.
The ten-minute search checks every ten seconds for four consecutive favorable samples at
departure and arrival. Alternate sites exclude restricted airspace. Flight warnings project
the current velocity in five-second increments through the moving atmosphere for 30 seconds.
These readouts never change flight commands, routes or pad leases. Orbital low clouds and
their shadows use the same storm field to retain coverage over severe cells.

Orbital roles supply distinct collision-box layouts that the station renderer uses directly.
Approach, leases, services and release use the same station simulation for every role. Surface
departure preflight splits the terrain sweep into at most eight pieces to keep conservative
advancement useful when starting at a small moon's pad. The complete segment is still tested
against facilities and ships. Courier waypoints follow the station frame and run on shared flight
commands. Arrival and transit stay behind the city, with release near the 12 km activation boundary.

See [visual generation and acceptance](planetary-visual-generation.md) for budgets, benchmark
commands, reference scenes, actual results and remaining limits. The Milestones 6–7 catalogue
update advanced the protocol version while preserving its snapshot shape.


## Landing, engine effects and high-speed framing

A city and its spaceport resolve to one facility through `stationForTarget`. A station-only request
tries free compatible berths in approach-distance order. The authority checks the descent
from 40 m above the berth and the path to that point before granting a lease. Ships below
the platform must first clear its edge via the raised entry lane. Explicit port requests stay pinned. Short terrain sweeps validate surface corridors in both directions. City
foundations constrain outpost entry points. Keep orbital apron collision boxes aligned with
the rendered decks and test changes with `tests/stations.test.ts`.

The [Port Helios city plan](milestones/milestone-10.md) lives in `engine/planetary/cityPlan.ts`.
`cityLayout.ts` assigns typed uses and stable plot IDs to modular structures. Each station
box keeps the same ID through the cached sweep. The shared engine resolves a versioned
`CityState` against the original plan when creating a replacement facility. Its ID, pad
frames and leases stay separate from the drawable buildings. The renderer filters the
worker output against the same snapshot before batching and casting shadows. The recovery
lab demonstrates a static handoff. Runtime combat and network messages do not advance it.

[Night flight](milestones/milestone-10.1.md) uses the same analytical body rotation for surface contact,
berth motion, the chart and the star direction. The 10 Hz readout calls `daylightAt` with
the local radial normal. `SystemScene` owns the bounded exposure response and restores
the renderer on teardown. `stellarLighting.ts` selects a dominant occluder and reflector.
Transform those vectors into the shader's coordinate frame before computing a dot product.

`cityCircuits.ts` resolves surviving generation against the intact worker plan. District IDs
travel with instance weights. The GLB landmark uses its own cloned materials. The city owns
one budgeted interleaved point buffer with independent safety lamps. `CityGlow` shares
body-local unit vectors and effective glow radii with the reduced-resolution cloud pass.
Terrain vertices and coastal water sample that same field. The outage
start scales visual supply in that scene only, with no simulation or network mutation.

`SpaceScene` owns the flight lighting uniforms across jumps. `SystemScene` writes local
up, disc occlusion, moon, district and pad contributions in place. The authored and
legacy hull materials separate reflected paint from emissive lamps before applying the
night tint. One player spotlight covers nearby standard materials. The custom terrain
shader evaluates the beam from the same render-relative pose. The lamp has no shadow
map and stays mounted at zero intensity in daylight to avoid shader recompilation.
During a jump, `HyperspaceTunnel` writes the existing camera-space light bank and pulse
to `uTunnelKey`. Its weight follows coverage and crossing exposure. Keep the flash,
reduced-motion sampling and shadow pass on the shared jump clock. Clear the weight
when the tunnel is hidden so the destination inherits its own lighting immediately.

City roads and lots use the streamed layout. A single instanced pass per active city projects
building footprints onto the graded plane using the star direction in the city frame. Berth
markings follow each port frame and only update signal colours on occupancy changes. See
[port visuals and verification](ports.md).

`FlightController.surface.phase` is the sole flight state for terrain, spaceports, hangars
and external station pads. The sequence is `flying → landing → landed → taking-off → flying`.
`landing` starts at contact and includes the settling interval. Autopilot shows **Landing**
during the approach. Terrain and pad guidance use `planetary/landing.ts` to remove lateral
drift and set sink speed relative to the moving surface. Terrain sweeps check slope and
water. A port requires a compatible free pad, an unobstructed corridor and alignment from
above. Both paths use `FlightController.touchDown` and `advanceLanding` for contact checks,
settling, spool and powered departure.

`StationSimulation` owns the pad lease, approach and exit corridor. A lease supplies a
moving support frame in place of a terrain anchor. Services require a live ship in
`landed` with matching occupancy. A surface pad launches vertically. An orbital pad
uses its authored exit direction and a hull sweep for clearance. A blocked departure
holds its last clear distance. The lease lasts through takeoff and reconnect grace.
Steering cancels automatic guidance and retains a hand-flown clearance. Pause and
disconnect release unfinished approaches. The neutral input timeout drops held axes.
A short packet gap preserves clearance through the existing one-second route grace period.
Maps preserve active autopilot guidance. Removal and destruction release the lease.

`FlightSession` offers **Take off** on Tab at every site. Protocol 34 retains its wire
names for pad actions and the derived `docking` field. Clients read the flight phase
from `flight.surface` and reconstruct only reservation metadata from that field.
Coordinate changes, landing outcomes and service eligibility stay authoritative.

`FlightCamera` follows interpolated ship translation before damping the framing offset, with origin
compensation applied separately. Constant high speed cannot accumulate a velocity-dependent chase
gap. Reset still snaps; turn damping, camera sweeps, hyperspace impulses and view-matrix publication
retain their existing ownership. Rear view places the camera ahead of and above the ship, facing aft
with a slight downward tilt. The ship stays visible and the HUD hides forward aiming cues.

`useMouseLook` owns pointer lock for the active flight canvas. `FlightSession`
selects one owner, either the walking visit or Chase. Control changes release
capture and clear pending deltas. `ChaseOrbit` rotates the offset and view in ship
space before camera clearance checks. Its optional return follows an arc.

`WalkingKeyboard` consumes accumulated mouse displacement once at the next input
sample. `CharacterController` resolves movement and facing separately during aim.
The rig redirects each paw swing along actual travel after collision response.
`WalkingCamera` converges both shoulders on a common sight point. `GroundAim`
uses the walking deck’s boxes, slabs and terrain to check camera visibility
and clearance from the jaw to the end of the barrel. These read-only queries
drive the shared `FlightReticle` and cover warning. The camera never writes back
to the walker.

`useMouseLook` sends Tab to the walking visit’s `WeaponWheel` only when that
visit owns input. The hold threshold uses elapsed real time. An open wheel
suppresses movement, look deltas and attacks, preserving the aim orientation.
The solo fixed loop receives one fifth of elapsed time while the wheel is open
and the preference is enabled. The multiplayer clock always uses real time.

`ShipBoarding` advances the [ground arsenal](../src/engine/characters/groundArsenal.ts)
after movement on the same fixed tick. Each round keeps the weapon that fired
it, including through a switch. Melee sweeps a short volume during its active
window and uses the same first contact and damage path. The arsenal reconstructs the sight from
the pilot pose and shoulder and checks barrel clearance against `DeckTrace`.
Lasers sweep on the firing tick. Up to 24 pulse shots and plasma fragments
travel under local gravity and move with the walking frame. Cerberus tests
cover separately for each fragment. The room consumes each weapon action
once and sends confirmed state to walking clients.

[AnimalTraversal](../src/engine/characters/animalTraversal.ts) gives each
ground opponent a support footprint, collision volumes, travel speed and
minimum posture. A walking-frame sweep checks the approach to a doorway.
If a straight path meets a raised platform, steering checks the connected
treads before picking a detour. The shared controller resolves every step.
Crouching updates headroom, target height and grip position together.
The arsenal samples the tread beneath the barrel before firing.

The [foot placement pass](../src/features/characters/animalFooting.ts)
runs after the animation mixer and before the hand or jaw grip. It preserves
swing height and corrects for local changes in the tread. It restores the
authored rotations and positions before the next sample. The cobra follows
the floor with independent coils and the crocodile uses a linked tail.

For a mobile raven, `GroundEnemy` checks wing clearance and landing support
before handing movement to [BirdFlight](../src/engine/characters/birdFlight.ts).
It advances the same walking pose in place of a walking step until touchdown.
Sight, damage and the arsenal continue to use that pose. Only the cruise
interval permits a new shot. The rig samples Takeoff, Fly and Land from the
same clock and keeps the beak aligned independently of body roll. Animated
bones never drive the shot or collision queries.

Stable model keys preserve the four original weapons across the energy
conversion. A pilot who left a slot empty keeps it empty. The same loadout
carries per-model cell charge and cooldowns, two class
reserves, equipped slots and medical supplies. An injector applies its
effect and debits one dose at the same fixed tick. Boarding cancels a
pending dose. Active timers continue in flight. Wheel scrolling only changes
a preview. ShipBoarding checks the owner’s boarding area or shop interior
when consuming the command. A clinic refill follows the existing visible
terminal check. The shop and clinic reuse the service suite and intake desk
through serviceFit, with their own collision fixtures and directory entries.

The sixth wheel sector previews a carried throwable anywhere on foot.
A confirmed selection enters a temporary stance, leaving the equipped
slots intact. [Throwables](../src/engine/characters/throwables.ts) uses
the same jaw socket, deck sweeps, local gravity and pilot motion for
prediction and release. The 120 Hz owner feeds a bounded 30 Hz arc and
field step. A scratch body produces the preview. Only an accepted press
allocates a live slot and spends stock. Pilot impulses enter the normal
walking sweep. Fields expire without changing ambient gravity. Fuses and
effects live in the current visit. Stock and the last type belong to the
loadout. The simulation owns up to eight live bodies per pilot.

The training concourse attaches plates to existing solids and adds moving
contacts to the walking deck. The graphics follow their collision boxes.
Health, marks, impact time and score come from confirmed impacts. Resetting the visit discards the drill.
Chapter I supplies guard colliders and commands to the same weapon. Incoming
enemy fire and companion progress still belong to the prototype. `Sidearm`
uses the shared jaw socket for the model, plays bounded effects from shot and
impact times and routes local cues through the session’s weapons bus.

`CinematicCamera` times eight cuts over 72 seconds of ordinary flight. At each cut,
`CinematicDirector` selects a view using the live hull, presentation world, surface
sample, pad and nearby escorts. It checks the shared stellar disc coverage four times
per second. First light and takeoff can advance the cut. Hyperspace owns its own cuts
and resets the ordinary sequence on return.

Ground observers use a rotating body-local point above the shared surface height.
Formation views use the same interpolated partner pose as the renderer and fall back
when that ship leaves. The long lens prefers an unobstructed moon, then a planet or its
limb. Wide views track the largest apparent disc independently of ship roll.
The flyby anchors beside the projected midpoint in logical space at 12–150 m/s. At other
speeds it moves with respect to the ship to keep the pass visible. All shots return a
ship-local pose to `FlightCamera`, which applies the interpolated ship transform directly
so cuts never interpolate through the hull. When a terrain or station sweep
leaves too little room, the rig checks the opposite angle before shortening the offset. A reset
restarts the sequence. During jumps the journey clock drives four separate shots. The frontal
camera tracks the hull displacement while the ship banks independently. The tunnel samples
the course behind the ship and reverses the flow and streaks for this view. The camera holds
the same pose and lens through the masked handoff and any readiness delay. At the exit flash
it frames the destination using the bearing from the final arrival position, then holds the
wide shot through cooldown. All jump offsets stay within 60 m of the hull.

Engine visuals consume actual power and speed relative to the fitted ceiling. Axial flame ribbons
face the view around the engine axis. Procedural tongues and narrow hot cores give the fire shape
without animated textures. See the ship effects section above for the current contrail behavior.

Blue-fire shader verification (2026-11-02): `npm run check` passed all 595 tests, lint, strict
typecheck and the production build. Chrome checks covered idle/full throttle and boost against
planet/space backgrounds, both cameras, pause and narrow layouts. A warm 60-second boost-heavy
Travel run at 1920×1080 CSS / render DPR 1 on an Apple M2 Pro (19 GPU cores) recorded 6,970 frames:
median 8.3 ms, p95 13.5 ms and p99 17.0 ms, peaking at 29 draws / 29,864 triangles. This clear-space
sample included a camera switch and brief gaps between held boost intervals. It is not the DPR 1.5
surface reference profile or a universal hardware guarantee. This sample predates persistent
contrails. It exercised the reduced-motion shader path. Browser OS motion preferences, native mouse
capture and all-system flybys were outside its scope. No browser warnings/errors were captured.


## Asset Library and passenger gallery

**Characters & Walking** opens the existing Walking Scenarios chooser. The character
inspector and local courses share the Asset Library shell. Opening the chooser does
not mark a visit. Starting a course or entering a character scenario records
`character-lab`, while opening an inspector records `structure-lab`. The shell loads
one inspector at a time. The existing `structure-lab` and `character-lab` identifiers
keep flight starts, checkpoints and replay scopes separate. The **3D Models** tab
mounts the production inspector on demand.

[Playable destinations](../src/features/assets/gameTests.ts) match the active record
to the walking roster, authored starts, deck, site or clearance-checked spot. The
library mounts a local test in place of its inspector. Ship and surface starts hand
off to the launcher. Each launch pushes one test entry. Resets and changes within
the test replace that entry. Browser Back, the return button, cancellation and flight
startup failure traverse to the caller. The launcher checks the original URL and
parses the destination again before restoring transient inspector searches and focus.
The return data stays in memory and holds no live sessions, controls or renderers.
A direct character flight link or a reload retains the stage exit. Explicit exit
still opens the picker.

[Library navigation](../src/features/assets/useLibraryNavigation.ts) owns the current
tool, validated options, selected key, return location and catalogue filters. The
launcher routes popstate. [Asset links](../src/features/assets/assetLinks.ts) translate
settled inspector reports to the fields owned by [Test Realm links](../src/features/realms/testLinks.ts).
Only the shell writes library URLs. Deliberate selections push an entry. Search edits
and corrections replace it, retaining unrelated state. History holds a normalized
return query and result focus and scroll. Inspection cameras use separate tab storage.
Pilot drafts stay in the shell and spot edits stay in the landing inspector. Neither
is part of a link. The survey survives inspector changes while superseded scenes
unmount. A late report from an old scene cannot select another item.

The [survey hook](../src/features/assets/useUsageSurvey.ts) builds one catalogue per result. [Inspector results](../src/features/assets/inspectorResults.ts)
derive the production, crew, rig, fitting, equipment and course lists from that same
catalogue. Model tabs, lists and both asset selectors read the same ordered groups.
Shared keys associate each embedded clip with one model. Stage-only gaits
retain the counters of their source clips. The stage owns motion review selection
and publishes it through the same history writer. Review owns playback, stepping
and guides. Its two views share a renderer-local production lease. The factory
comparison uses separate camera memory so its wider framing stays out of the showroom.

[Structure results](../src/features/structures/structureResults.ts) join the authored
kits, assemblies, destinations and berths to those same records. The blank landing
grid stays local. Architecture actions resolve before the scene mounts. A site link
owns its area. A highlight carries one catalogue or site-scoped installation key.
The destination resolves that key against the completed survey and uses the site's
geometry inventory for framing. The return action keeps the local breakdown and
camera snapshot in memory. The URL contains no placement lists or camera coordinates.
The landing workbench stays mounted across inspection, approach and boarding for the
same host and berth. Only its disposable session changes.

[Search Assets](../src/features/assets/searchCatalogue.ts) and the survey worker share
registration functions for crew, production and structure identities. Each library visit
starts with metadata from lineups, manifest entries, walking starts, kit plans and
locations. Only an actor or clip with a matching owner can acquire a second inspector.
The catalogue adds survey results by key and links each installed source ID to its site
and originating part or source. It keeps installations out of model totals and renders
at most 60 results at once. Search builds no previews. **Usage & Statistics** uses
the completed survey for its counts and rankings. Terrain slots come from the same
catalogue used by the scenery renderer. Interiors and furniture filter the kit inventory
by variant or part.

Kits and Assemblies own a local construction scene. Cities and Space Stations
lazy-load the production SpaceScene with a disposable, offline Asset Library
FlightSession. This reuses the same systems, station components, city generation, boarding
and visit interactions as Main. The lab selects a private berth and bypasses both Main
persistence and the Characters & Interiors checkpoint. Noclip owns the inspection camera and
keeps the berth occupied. Flight remounts the site with a dedicated departure scenario
that enables the ship keyboard. The production camera and ship position drive rendering
and terrain detail, with inspection filters disabled. Leaving Flight disposes of that session.
Layout unmounts the world and reads the
walking deck directly. Visibility is local to the inspection render. The
[construction guide](structure-laboratory.md) covers kit ownership, connection planes,
moving solids, level selection, camera clearance, material batches and verification.

The Asset Library starts one usage worker per visit. It reads the same source IDs as
Architecture Breakdown without sampling shell coverage or loading landmark binaries.
It joins placements, variants and assembly plans with crew roles, character bindings
and production models. It builds one Main concourse per named destination. Each row
counts placements, distinct sites and lab references separately. Main uses add
gameplay assignments to placements. Grouping by system leaves assignments in their
own column because they have no physical address.

The worker returns a reverse index and terminates. The library shares the completed
catalogue and inspector results across tabs and retains them in memory during a
disposable flight with a return link. Leaving cancels pending work and invalidates
its callbacks. A failed survey leaves metadata available with unknown counts and
usage filters disabled. Retry starts a replacement worker. Only the ranking filters
belong in the URL. The visit remembers expanded rows, scroll and keyboard focus.
Following a location asks its inspector for precise bounds and a reversible highlight.

In `engine/stations`, `structureKit` snaps serializable plans together and owns shared
bulkheads and end caps. `passengerGallery` supplies the editable first kit. `structureTour`
composes the original nine-kit walk. `spaceport` joins kits 01–17 via `structureDistricts`,
which assigns transverse lanes and owns a common interchange. Each visit creates its
own utility switches and occupancy records through `structureServices`. `structureWalk`
advances trams and lifts with the pilot on their live support, sweeps powered walkways
against obstacles and checks the pilot's footprint before departure. It derives a disposable deck and
camera obstacles, steps the drives before movement and selects local support relative to
the pilot's grounded height. The default character and production deck rules stay independent.

[Destination construction](destination-construction.md) extends the same deck compiler
to repeated, oriented instances. `destination` resolves opposed sockets and compiles
one graph of rooms, joins, marks, flight boxes and berths. `expedition` uses that graph
for the campus and the eight-sector ring. `destinationAccess` exercises real lease,
boarding and occupancy rules in isolated tests. The first production host is [Rime Survey](rime-survey.md).
`constructionShell` supplies distant geometry from the same masses. Walking and flight
inspection retire detailed GPU buffers by projected size, retaining CPU geometry,
support, obstacles and all authoritative interactions.

`features/structures` builds the parametric parts once per finish and lighting setup, merging
geometry by material within each part. Scene instances share the source geometry and finishes.
The district scene uses one signage atlas per assembly and projects detail size to restrict
walking and reflection submissions. Inspection retains the full scene. The lab-only furniture
poses use the crew rig while the controller holds a supported dismount point.
The catalogue photographs the parts with one temporary render target in the same WebGL
context. Exploded, Assembled and Layout render on demand. Parts share a mipmapped 256 × 256
texture for surface detail. The gallery shader computes window shadows and local pools of
light from the bay geometry. Sunlit walks use a 256 × 256 shadow pass for the pilot alone.

All deck panels sample one 512 × 288 mirrored view using the projection from its last
capture. Refresh at most every other frame, targeting 30 Hz during camera movement and
4 Hz at rest. Gate movement and aspect changes force an immediate capture. The lab owns
and releases these targets, the studio environment, maps and pilot rig. Exterior scenery
is a local lighting reference with no flight, station service or navigation data.

## Authored production assets

Blender and glTF Transform run offline. The shared schema in `engine/assets` defines validated
metadata, collision proxies and root-level attachment frames. The generated index points to
content-addressed GLBs. `features/assets` owns the renderer-local loader, abortable network
requests, reference leases, material variants and animation mixers. Geometry and texture lifetimes
follow the asset lease. Instance meshes and material overrides belong to their mounted views.

Asset LOD uses `engine/rendering` projected-size helpers and complementary dither. The player
Peregrine exterior shares the regular flight scene, render origin, shadow pass and exhaust effects.
Flight poses and weapon origins remain authoritative simulation data. The Asset Library
reuses SceneCanvas and the production presentation component. See the [asset guide](asset-pipeline.md).

## Local story progression

The [mission compiler](../src/engine/fleet/story/schedule.ts) checks references, objective
order, guaranteed facts and reachable endings against the selected realm. The first
cards support a berth pickup, one or more measured flight objectives and a terminal
choice. The [transition function](../src/engine/fleet/story/progress.ts) receives a
fleet revision, attempt, step, beat and simulation observation. Only FlightSession
can turn a fixed-step sample into drive evidence. The player supplies acceptance,
abandonment or a recipient. A paused pilot can read the journal and confirm
abandonment. Online sessions hide local story controls.

The [discovery model](../src/engine/fleet/story/discovery.ts) filters prerequisites
before projecting leads into the charts. Site records bind a system and facility to a
preferred berth and compatible alternatives. The Helios contacts share the Arrivals
hall. Plotting uses the existing map course and station clearance. FlightSession retains
the selected lead across touchdown so the walking minimap can take over. A contact
marker uses the camera's logical horizon check and the navigation projector. Clearing
the marker has no effect on a saved attempt.

Only a live interaction can supply the actor for acceptance. FlightSession rechecks
focus, reachability, crew readiness and berth ownership. A chapter uses its declared
cast, hull and recovery site instead. The development trial runs in the lab fleet.
Transcripts preserve the original briefing, instructions and decisions in the run
and receipt. Journal playback is text only.

### Mission dialogue

The [dialogue reader](../src/engine/fleet/story/dialogue.ts) checks line and reply
IDs, speakers, moods, recording aliases and branch destinations. Schedule compilation
checks referenced facts, the physical speaker and unconditional exits for every result.
A dialogue command carries the displayed node and the same revision, attempt and
step as a mission command. Advancing saves the next node and crossed lines. Only
confirmation can resolve a reply into a validated acceptance or settlement. Local
briefings recheck the live actor. A transmitter requires manual flight in the mission
system. A native dialog owns focus and holds solo flight during transmitter use.

The drive transition records essential instructions before the session queues
[radio delivery](../src/features/story/MissionRadio.ts). The queue holds six entries
and remembers the last 24 attempt and line pairs. The shared speech cue supplies
timing to captions, portraits and station rigs. Safety interruptions and explicit
pause are independent holds. Radio delivery never advances an objective. The shared
flight mix ducks the short musical cue under speech and the session releases it
on interruption. Audio, focus, highlighted replies and playback offsets are transient.

### Arrivals staging

The offline Story & Missions visit opts Port Helios into
[ArrivalsCast](../src/engine/characters/arrivalsCast.ts). Concourse converts station
posts to the leased pad frame once. The same contact volume drives collision, sight,
guide destinations and shot selection. Socket's moving anchor follows the fixed-step
pedestrian. The guide tries clear alternatives around a blocked meeting point.
HangarVisit rechecks the offer, holds the actual speaker during a conversation and
releases it on dismissal or loss of contact. The pilot stays at the position they
reached. No invisible barrier closes the aisle.

[StationCrew](../src/features/characters/StationCrew.tsx) mounts the dressing and
cloned actors on entering the gallery and removes them after the return threshold.
The shared asset hook owns source files. Each resident owns its mixer, cloned materials
and skeletons. Separate facial tracks follow the speech cue over the seated, walking
or perched body. BoardingScene takes the local camera and listener pose from that
same visit. The compact test fit scales the player's collision body, visual instance,
paw probes and seat controls together. NPC rigs never inherit the pilot's fittings.

### Real-time direction

[Dead Air](../src/engine/fleet/story/relayScene.ts) is a serializable shot list and
cue sheet. [The director](../src/engine/fleet/story/cinematic.ts) validates it against
the scheduled briefing and bound rigs. One tick is 1/120 s. Seeking crosses persistent
cues in order and suppresses one-shot playback. The prompt stops the timeline. Its
own clock only runs after the HUD has painted and while the scene has focus.

[CinematicSession](../src/features/story/CinematicSession.ts) reserves the live speaker
and checks the visit, site, mission attempt and bindings through preparation and exit.
FlightSession holds solo simulation and ordinary inputs during direction. The camera
drives the render origin. BoardingScene applies the berth transform once to the pilot,
crew and shot. FlightWorld sets the lens. [SceneEffects](../src/features/story/SceneEffects.tsx)
draws that scene once into a target capped at 1920×1080 with logarithmic depth for
focus and grading. Hard cuts clear exposure and fog history. The stage releases its
targets, props and lights on exit. Speech uses the shared mixer and decoded voice cache.
A late load or playback completion has no authority over the next tick.

The exit advances one real briefing node. A pending question survives reload.
The live visit keeps its walker and berth while the cast resumes and normal keys
return. Confirmation, cargo, observed drive limits and payment stay in the existing
mission transitions. Optional schedule crossings bind a camera only when travel starts
on the declared route for the current attempt. The journey owns all preparation,
activation, arrival and cancellation. Skipping releases the camera. Staged effects
cannot admit a destination.

### Production and preview

[Productions](../src/engine/fleet/story/productions.ts) pair a schedule with a
versioned scene. Last Contact replaces Socket's job in a separate lab catalogue.
The stored rehearsal selects the catalogue before full checkpoint validation. Both
jobs reuse the same dialogue, drive, terminal choice and receipt transitions.

The development-only [Cinematic Laboratory](../src/features/story/CinematicLab.tsx)
loads lazily after its live berth and rigs are ready. The preview fleet has no
storage adapter. Its [transport](../src/features/story/studioTransport.ts) samples
the shared SceneView and never runs completion. A seek clears transient presentation,
applies stateful cues through the target tick and reconstructs just the current
release from its initial velocity. The preflight check sweeps the free prop against
nearby room solids and the pilot footprint. Attached motion can touch the rig.
The small lateral actor offsets belong to presentation while simulation is held.

The editor shows the same game aspect in a smaller viewport, restores the old GL
viewport after drawing, and can halve the lens target dimensions. Shot reports group
counts by view and motion setting. The frame loop updates the transport and render
objects. The inspector reads it at 10 Hz. The local comparison image and verified
audio buffers stay outside scene JSON. Opening a draft validates the matching
production, site, performance, clearance and exit before replacing the current edit.
See [production and recovery](playtesting/mission-production.md).

### Story persistence

PilotFleet keeps versioned local story data beside the offline profile and removes it
before validating the shared profile. The flight trial uses a separate tab-local record. It stores the rehearsal
ID to reconstruct the same room and pilot size on reload. Only a fresh start
places the pilot at a briefing. Resume uses the ordinary checked walking anchor
and acquires a new reservation when the player next talks to the contact.
A missing section upgrades to empty progress. A malformed record or incompatible
checkpoint is preserved and the session reports unsaved progress. A stale writer
stops saving if another tab changed the stored record. This check compares the
last read value before writing and does not provide a cross-tab lock.

Story freight is separate from ballast, goods and contract parcels. Include the
manifest mass in fitFor, check proposed fleet mutations against the loaded fit and
refresh the live ship after pickup or release. A committed transfer updates the
manifest location. Loss or abandonment clears the active attempt. A receipt records
the original outcome, facts, entitlements and credits independently of ledger eviction.

A contact row can declare `support` with an earlier fact and an optional entitlement.
The compiler checks the evidence source, speaker, return to the ordinary briefing
and unchanged departure key. The [progress rules](../src/engine/fleet/story/progress.ts)
resolve the introduction and flight target from the saved receipts. The flight observer,
transition, HUD, contact guide and journal share that target. Dialogue restoration checks
fact gates before resuming a saved node. Settlement grants each entitlement once across
beats. The journal attaches the contact’s note to the source receipt once the person
is known. No relationship score or market standing enters the story save.
See [the lab walkthrough](playtesting/README.md#story--missions).

### Local activity offers

[ActivitySignals](../src/features/story/ActivitySignals.ts) samples the solo lab
at 10 Hz on the fixed flight clock. The [selector](../src/engine/fleet/story/activities.ts)
uses live logical station distances and schedule order for ties. Five seconds of
eligible flight admit a single low-priority call. The offer collapses after 15 seconds.
A one-minute interval separates unsolicited calls in a session. Only the discovered
beat joins the saved contact list. Returning to range restores a quiet review button.

The flight session checks manual flight, danger and radio availability again on
acceptance. The transition validates discovery, system and range before taking the
shared job slot. Airborne activities carry no pickup freight. Their facts cannot
satisfy required chapter dependencies. Existing drive checks, transmitter dialogue,
abandonment and one-time settlement own the rest of the attempt. Repeatable work
uses the existing contract board.

## Career, squadron and battle boundaries

The private fleet is the aggregate for money, condition, cargo, contracts, fitted mass and
pilot progression. See [Operations](operations.md). Reuse the validated request, revision,
checkpoint and receipt path for every purchase and reward. A jump counts on destination
admission or offline commit. Combat credit comes from attributed simulation events. The
client supplies intentions only. The offline pilot uses the same rules in a separate save.

Public pilot IDs belong to the directory. Presence, ship IDs and chat are transient. Squadron
membership is shared across systems in one realm and instance pool. Changes are serialized
by the same SQLite authority as fleets but have their own revisions. Keep public profile
fields explicitly selected. Never serialize the profile table into chat or world snapshots.

CombatSimulation owns FleetBattle, which gives command inputs to fighters and allocates
ordinary projectiles to batteries. Capital identities select fixed tuning, Blender assets
and subsystem telemetry. A single scenario per system keeps IDs and simulation costs
bounded. StationSimulation and multiplayer pad snapshots use the system station catalogue.
