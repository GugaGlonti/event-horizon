# Milestone 14.8 — Mission 01 · Prerequisites and Implementation

**In progress · playable prototype · shared integration pending** · [Milestone index](README.md) · [Shared prerequisites](milestone-14.md#handoff-to-mission-01) · [Mission folder](../story/mission-01/README.md)

Deliver Chapter I from the first blow against the casket to the crash and **blackout at
panel 126**. The player counters the attack, escapes on foot, mans the rear cannons and
finally pilots the shuttle. Render every shot in real time in the game engine.

[Screenplay draft 06](../story/mission-01/scripts/opening-06.md) · [21 color sheets and shot directions](../story/mission-01/README.md#sequence-guide) · [Continuity and open decisions](../story/mission-01/continuity.md)

The screenplay and staging notes govern action and anatomy. Treat generated boards as
visual references for composition, mood and light. Keep the two dogs on four paws.
The crash leaves the bear's condition uncertain on screen. Waking up in the wreck,
treating the bear and deciding what to do with the object belong to later work.

## Playable build · 2026-12-29

Choose **Chapter I** in the desktop launcher or [start a single sequence](../playtesting/README.md#chapter-i)
in Story & Missions. The offline chapter uses a separate versioned save. Restarting
a finished chapter preserves its receipt. Main's free-flight pilot, deployed hull and
contracts stay in their own profile.

**14.8.1 verified.** All six sequences have real-time blocking and the playable
sections connect through blackout. The opening, pin and run aft can each start,
pause, restart and replay in the lab. Hold Tab to assist and W to run forward. In the forest, click or
tap Space once per shot and press R to reload. The counter uses E after the visible prompt, with four or twelve
seconds to respond. R retries a failed checkpoint. Enter confirms an aligned
departure after the drive countdown. See the [control table](../playtesting/README.md#chapter-i).

The shared director clock consumes screenplay cues at 120 Hz. The prototype
validates a Vesper to Solara itinerary before playback, with Rime, Pelagos and Lyra
as temporary sets. It uses the Whiteout, Latch, Gravel and Pewter performances,
the T-36 Tern shuttle, Finch fighters and Daybreak from the bundled asset catalogue.
KL-9, the leader, attackers, props and local sets use procedural geometry.
The cast names are asset bindings only. Storyboards are never sampled in the game.

| Phase  | Playable now                                                                                        | Remaining production work                                                                                                                              |
| ------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 14.8.2 | Timed opening with the last shot at 02:04, delayed report, two marks and a painted prompt           | Final robes, digging, ear and facial animation, fracture and breath effects, sightlines and contact review                                             |
| 14.8.3 | Counter, muzzle grip, obstructed fire, two ambushes, crew threshold and cargo-door decision         | Migrate incoming damage. Refine paired motion, foot and jaw contact, ramp coverage and the bear’s interaction with the switch.                         |
| 14.8.4 | Tern deck, paired pilot seats, rear gun, shared projectiles and bounded pursuit waves | Connect the staged climb and launch waypoint to world flight. Refine station seating and projectile feedback |
| 14.8.5 | Captioned hold scene, packet, collapse and covered arrival with first-frame hold                    | Connect the local transition to the flight travel presentation. Complete turret reflection, dressing, packet and collapse choreography                 |
| 14.8.6 | Shared flight controls, array hits, evasion, hull loss, breakaway alignment and explicit jump       | Integrate capital collision and battle damage, refine return fire, target feedback, novice and expert passes                                           |
| 14.8.7 | Drive separation, lunar flash, gravity loss, entry, trench, sideways view and completion state      | Replace authored motion with physical debris and emergency thrust where needed. Refine plasma, weather and the anchored wreck                          |
| 14.8.8 | Repeatable keyboard replay and isolated persistence                                                 | Final performances, recorded dialogue and mix, full recovery, resource and free-flight regression matrix                                               |

### Prototype measurements

Headless Chromium on the local Mac with Metal, development server, 1060×680 and
1920×1080. The forest, gunner, assisted attack and late crash each sampled 149
successive animation-frame intervals per viewport. Rounded median and p95 were
17 ms in every sample. Use 16.7 ms as the working frame target and investigate
p95 above 25 ms. These are brief browser cadence samples with concurrent work.
They do not measure GPU time or cold cut stalls. Both exits removed the canvas.
Chromium reported a constant coarse 97.4 MB heap value, insufficient to establish
resource stability. Profile repeated cold starts and renderer allocations separately.

### Verification

Two production-preview runs used a fresh offline profile each. The
[uninterrupted run](../verification/milestone-14.8/full.json) at 1366×768 reached
panel 126 in 474.2 seconds. It used E at the pin, W with Tab and Space on foot,
W through the hold, Tab and Space at the turret and array, then Tab and Enter
to align and commit. The [muted replay](../verification/milestone-14.8/skip.json)
at 1920×1080 with reduced motion and directed sections skipped took 69.4 seconds.
Both returned to the launcher with a single matching receipt and no page or
console errors. These runs cover successive prototype builds. The second includes
the explicit destination-frame hold. The subsequent nacelle and wreck camera
changes were checked separately from a lab start.

[Clearing](../verification/milestone-14.8/clearing.png) ·
[Forest](../verification/milestone-14.8/forest.png) ·
[Rear guns](../verification/milestone-14.8/turret.png) ·
[Array](../verification/milestone-14.8/array.png) ·
[Lunar impact](../verification/milestone-14.8/moon.png) ·
[Crash site](../verification/milestone-14.8/wreck.png)

Run `npm run verify:chapter -- http://127.0.0.1:5173` with the project's
Playwright setup. It captures the actual WebGL game, checks the receipt and
returns to the launcher. The suite uses normal keyboard events and aim assistance.
The [unit tests](../../tests/chapterOne.test.ts) cover both clock paths, occlusion,
death, withdrawal, prompt retry, a delayed destination frame and the final record.
Browser spot checks covered prompt expiry, retry, pause, simulated blur, checkpoint
reload in each storage scope, a blocked model request followed by a successful
retry, and phone and tablet exclusion. Cancelling during a delayed GLB request
returned to the launcher with zero canvases and no new save. After leaving
Chapter I, ordinary Main flight loaded Solara, accepted W and paused on Escape.
Boarding, combat, jumps and multiplayer after chapter exit still need browser checks.

The full suite passed 3,054 tests in 195 files. The final stage changes also passed
the production build and 46 focused chapter, story and cinematic tests. Asset
validation checked 134 assets. Character tracking validated 96 profiles and
97 models. Biome passed on the changed files. Repository lint still reports
existing story document formatting and the eclipse dome import order.

## Shared simulation integration

**Open and mandatory after 14.8.1, before final cinematic production or release.**
The playable build proves sequencing, controls and recovery. Its separate chapter
session still owns gameplay decisions. Keep the prototype as reference while replacing
those paths. Follow [Milestone 14’s integration checks](milestone-14.md#shared-simulation-integration)
and the [project rule](../../AGENTS.md#shared-gameplay-architecture).
Keep Draft 06 dialogue, objectives, roles, encounter configuration, shot timing and
scripted events in the mission. Extend shared mechanics first, then bind those cues
to the actual player, crew, shuttle, weapons, enemies and world.

For each row, run the same setup through ordinary gameplay with no chapter loaded and
again through Chapter I. Record the shared owner, inputs, resulting events and any
authored differences. Remove the superseded mission implementation and verify the
ordinary start needs no chapter-specific code.

| Prototype path to replace                                                                                                                                                                                       | Shared implementation and paired acceptance check                                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ChapterGame](../../src/features/story/chapterOne/ChapterGame.tsx) starts its own loop. [Chapter](../../src/engine/fleet/story/chapterOne/mission.ts) advances encounters and checkpoints separately.           | Launch through normal session composition. Drive objectives from its fixed ticks and validated events. Verify one clock, one player, one hull and one update per entity. Keep the offline chapter slot and disposable lab data isolated from each other and from ordinary fleet, contract and account saves.   |
| [Run](../../src/engine/fleet/story/chapterOne/combat.ts) uses shared walking, pistol fire and guard return fire. The corridor, aim assist and companion progress remain local.                                        | Check shared terrain and [15.9 enemy AI](milestone-15.md#159--ground-pve-and-enemy-ai). Compare blocked shots, cadence, wounds, enemy response and companion routes. Check recovery after a miss or defeat without duplicate actors.                                                                             |
| The ramp, cargo deck and seats are staged. A distance threshold transfers control.                                                                                                                              | Extend shared boarding and crew movement aboard moving ships. Check a blocked ramp, door closure, lift-off, acceleration, deck support, seat entry and release. Preserve the same moving hull, occupants and equipment. Verify the bear reaches the switch and KL-9 boards before closure.                     |
| Pursuit computes fighter paths, hit tests, shields and losses locally and ends on elapsed time.                                                                                                                 | Give a shared gunner station independent aim on a piloted hull. Use normal hardpoints, projectiles, combat AI, damage, withdrawals and encounter limits. Compare arc, cadence and losses. Keep the pilot in control, count each loss once and trigger the jump at the real waypoint.                           |
| Sortie uses FlightController with local array hit tests, timed incoming damage and scripted hull values.                                                                                                        | Bind normal flight, targeting, capital subsystems, shields and combat damage. Compare misses, sustained hits, evasion and collision. Carry actual scars and damage into retreat. Require pilot alignment and a valid jump command.                                                                             |
| [Route preparation](../../src/engine/fleet/story/chapterOne/route.ts) checks bearings while [Stage](../../src/features/story/chapterOne/stage.ts) presents local worlds, drive failure, impact and wreck poses. | Use shared system travel, terrain, physics and world anchors. Compare clearance, masked commit, first destination frame, cancellation and re-entry. Inject the failure through shared damage and physics. Verify no second system commit, one persistent wreck at the contact pose and one completion receipt. |

**Handoff evidence.** At the pin, forest, ramp, gunner seat, helm, retreat and
wreck, compare playback and skip at the same resolved beat, then retry from the
corresponding checkpoint. Capture entity IDs, movement, damage, equipment, seats,
objective and active input and camera owners. Confirm control returns without
teleporting, stale input, duplicate effects or skipped player decisions. Confirm the
wreck remains at blackout. Attach paired traces and a post-integration playthrough
before checking off this step.

## What must be ready

Use the [shared mission framework](milestone-14.md) for entry, objectives, direction,
dialogue, checkpoints and the development laboratory. Prototype individual sequences
as those capabilities land. Pass the [integration checks](#shared-simulation-integration)
before final production. Keep the first release solo and desktop only, with disposable Test Realm
starts and a separate offline Main playthrough.

| Area                    | Reuse                                                                                                                                                                   | Extend or build for this mission                                                                                                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cast and sets           | [Rig and asset pipeline](../asset-pipeline.md), dog and bear rigs, terrain, trees, snow and rain                                                                        | Cast KL-9, the leader and attackers. Build missing rigs, robes, equipment, graves, packet, acting clips and two staged locations.                                                 |
| Ground escape           | [Ground Combat](milestone-15.md), [canine movement](../../src/engine/characters/CharacterController.ts), terrain collision, walking camera and timed prompts            | Choreograph the counter, sidearm draw and companion routes. Stage the two ambushes and the retreat to the ramp.                                                                   |
| Shuttle                 | [Boarding layouts](../../src/engine/characters/boardingLayout.ts), deck movement, doors and [chamber experiments](../../src/engine/characters/GravityChamber.ts)        | Provide a crew-sized hull, connected interior in flight, operable ramp, two cockpit positions, rear gunner station and damage states. Existing fleet layouts cover parked access. |
| Pursuit                 | [Ship combat](../../src/engine/combat/CombatSimulation.ts), hardpoints, projectiles, shields, AI turrets and [fleet encounters](../../src/engine/combat/FleetBattle.ts) | Add independent player gunner controls while KL-9 flies, staged waves, visible withdrawals and a launch waypoint.                                                                 |
| Travel and first flight | [Travel session](../../src/features/exploration/ExplorationSession.ts), tunnel, flight controls, targeting and [capital damage](../../src/engine/combat/capital.ts)     | Coordinate interior dialogue with travel. Add a precise array target, persistent impact marks, return fire, retreat and a failed departure.                                       |
| Crash                   | Atmospheric rendering, lighting, particles, existing physics and shared cinematic tracks                                                                                | Author separated drives, tumbling hull, loose cargo, plasma, impact, trench, persistent wreck and first-person blackout.                                                          |

The forest uses the [shared pistol](milestone-15.md#153--basic-pistol) for shot
timing, ammunition, reloading, projectile sweeps and damage to guards. The escape can proceed independently of later weapon classes and healing.
Keep authored routes in this chapter. Unrestricted EVA, squad tactics, inventory systems
and universal destruction remain outside this milestone.

## Implementation phases

### 14.8.1 — Mission setup and prototypes

- Register a stable mission ID, Draft 06 scene bindings, local role IDs and safe starts
  for the [six sequences](../story/mission-01/README.md#sequence-guide). Bind the snow
  clearing, shuttle, pursuit, destination planet, nearby moon and crash site to validated
  locations. Keep the player's ordinary fleet, accounts and contracts intact.
- Review reuse opportunities in the [Asset Library](../playtesting/README.md#asset-library)
  before creating models. Check camera clearance, body scale and hand or paw contact
  against simple geometry before final rigging. Keep costume and color choices provisional.
- Test three prototypes independently. Render the first 27 seconds through “Only bones.”
  Play the counter through one armed ambush. Run from the hold to a working turret and
  engage three fighters while KL-9 flies. Use the prototypes to set the visual standard,
  controls, camera comfort and measured desktop performance targets.

**Pass when** each prototype can start, pause, reset and replay in the lab. Record the
chosen controls, remaining assets, timing and performance limits before full production.

**Next required step** — [Shared simulation integration](#shared-simulation-integration).
The sequence descriptions below remain production targets.

### 14.8.2 — The clearing · Panels 01–30

[Shot directions](../story/mission-01/storyboard/clearing.md)

Stage credits and the chapter title, then open the lid from inside the casket. Coordinate
wood fracture, incoming light, snow, breath and the bear's line. Keep the same gap in
the trees for the observer angles. Direct the ear turn, lie, execution, delayed report
and brief smile. Reveal the concealed weapons gradually. Cut from the scope directly
to the shot. Leave two distinct impacts on KL-9 before the lunge.

**Pass when** the last timed shot starts at the proposed 02:04 mark from the chapter
title. Watching or skipping reaches the same pin with the same actors, props and
damage to KL-9. Start the input window only once the player can see and act on the prompt.

### 14.8.3 — Counter and ground escape · Panels 31–48

[Shot directions](../story/mission-01/storyboard/escape.md)

- Synchronize the dogs' tumble, pin, reversal and finishing bite. Test the key,
  accessible timing and retry behavior before finalizing the prompt.
- Animate the draw of the [shared pistol](milestone-15.md#153--basic-pistol) from
  the player's harness to their jaw. Blend into the low gameplay camera. Keep the
  route readable in deep snow and check muzzle clearance against the trees and terrain.
- Fire comes from behind. Stage two ambushes ahead, the second beside the engine.
  Let the bear pass while the player covers the ramp. Confirm the bear reaches the
  switch and KL-9 boards before taking over at the threshold. Give the leader time
  to board so the bear's decision reads clearly. Close the door and take off.

**Pass when** slow and fast players can complete both encounters, recover from a miss
or defeat and board without a companion blocking the route. Release held fire at the
threshold. Keep the leader outside and preserve both marks on KL-9.

### 14.8.4 — The moving shuttle and pursuit · Panels 49–66

[Shot directions](../story/mission-01/storyboard/pursuit.md)

Build a consistent route from the ramp and cargo bay to the cockpit and rear cradle.
Keep the dog, wounded bear, gear and camera in the shuttle's local frame as KL-9
climbs. Show the shuttle and all three launches in one shot. Give the player control
on the order to run aft. Lock the seat before enabling independent turret aim.

| Advance condition                | Required behavior                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Three fighters pursue            | Count each hostile once on destruction or confirmed loss of pursuit. Show a damaged fighter falling behind.   |
| All three are out                | Leave a short lull. Hit the forward shield and send four fighters overhead to turn back toward the guns.      |
| Player engages the four          | Fly underneath the capital ship. Launch bounded reinforcements while the player can still aim.                |
| KL-9 reaches the launch waypoint | Keep firing through “Too many!”, the waypoint call and “KL!!!” until the jump. Cut to the sigh in the turret. |

**Pass when** the station fires within its arc and cadence without steering the hull
or bypassing normal flight weapon restrictions elsewhere. Test mixed kills and
withdrawals. The second wave ends at the waypoint even with fighters still alive.
Clear pursuit entities and held fire exactly once.

### 14.8.5 — In hyperspace · Panels 67–90

[Shot directions](../story/mission-01/storyboard/hyperspace.md)

Return to the turret reflection, walk the corridor in reverse and stage the confession
in the hold. Preserve the muzzle stain, dressing, packet and intercom across cuts.
Let the blood reaching the dog's paw interrupt the discovery. KL-9 plots the hospital
course after the bear collapses.

Resolve the timing difference with normal travel, which selects a destination before
departure. For this fixed route, prepare the authored destination in advance. Reveal
the hospital course on KL-9's cue. Coordinate scene duration with travel readiness,
holding a covered view if needed. Keep normal route clearance, masked activation
and destination readiness checks. Avoid adding general mid-jump rerouting.

**Pass when** full playback, muted playback and skip reach the same ready system
once. A delayed or failed load cannot reveal an empty world or duplicate the crew.

### 14.8.6 — First flight and the array · Panels 91–104

[Shot directions](../story/mission-01/storyboard/descent.md)

Establish the planet, coast and moon. Interrupt the hospital approach with the capital
ship. Transfer the controls on KL-9's existing heading. Let KL-9 attend to the bear.
Keep the player's selected view while they turn, acquire the array beneath the bridge,
make attack runs, sustain fire and evade the turrets.

Give the array a distinct lock point and hit volume. Show lasting scars and interrupted
motion while the dish remains operational. Stage shield loss, critical hull damage and
one failed display. Replace **Destroy the tracking array** with **Break away and jump**.
The player retains steering through alignment and the jump command.

**Pass when** both novice and expert pilots can reach the retreat without a deadlock.
Test misses, concentrated hits, avoiding volleys, early withdrawal and loss of the ship.
Playtest what forces disengagement and how successful hits help. Communicate the
change clearly. The scripted drive failure begins only after a valid player commitment.

### 14.8.7 — Failed jump, crash and blackout · Panels 105–126

[Drive failure](../story/mission-01/storyboard/descent.md) · [Crash](../story/mission-01/storyboard/crash.md)

Keep the damaged display dark. Show independent gauges, the left drive losing sync
and exploding, then the right assembly tearing free, crossing a fighter and striking
the moon. Hold the distant flash. Stay in the current system through the failure.

Combine authored 3D motion with bounded debris physics. Stage gravity loss, KL-9
crossing the ceiling and emergency thrust. Hold the silence before “Brace.”
Then show atmospheric entry and impact.
Match the roll and trench to an actual wreck pose. Hold the aerial, then stay in the
dog's sideways view through rain, ringing ears and the last glimpse of the bear.

**Pass when** panel 126 cuts to black, normal ship death and insurance never trigger
for the scripted crash, and one completion record retains the wreck location, crew
condition and last known object state. Do not start a wake-up scene or resolve the
object's fate.

### 14.8.8 — Continuous playthrough and release

Integrate the six sequences with final performances, audio, subtitles, effects and
loading transitions. Use the [shared release checks](milestone-14.md#release-criteria).
Record the following evidence separately from development previews.

- [ ] Pass [shared simulation integration](#shared-simulation-integration) and the
  [framework checks](milestone-14.md#shared-simulation-integration). Attach the paired
  evidence and confirm all parallel gameplay paths have been removed.
- [ ] After integration, repeat the [prototype runs](#verification). Complete an uninterrupted offline Main run from credits through blackout using
  normal controls. Record sequence durations, player inputs, objective changes and
  completion. Repeat muted, with reduced motion and with directed scenes skipped.
- [ ] Exercise each recovery point below, including focus loss, pause, reload, stale
  input and repeated retry. Check failures during asset loading and realm switching.
- [ ] Compare the heaviest forest, turret, capital ship and crash shots with the
  prototype budgets. Report frame times, memory, first-cut stalls, missing scenery
  and resource release on a smaller desktop and at 1920×1080.
- [ ] Verify ordinary free flight, boarding, combat, jumps and multiplayer after exit.
  Preserve the 42-ship limit and protocol 34. Verify isolated Test Realm progress.
- [ ] Archive captures and test results, update the mission and milestone records
  and document remaining limitations. Confirm no scene uses pre-rendered footage.

## Proposed checkpoints and recovery

| Resume point      | Reconstruct before releasing control                                             |
| ----------------- | -------------------------------------------------------------------------------- |
| Pin · 31–32       | Both dogs aligned, player braced, full input window. A miss can retry locally.   |
| Forest · 37       | Fight resolved, sidearm drawn, companions on their routes, first ambush ready.   |
| Run aft · 53      | KL-9 flying, bear by the switch, weapon stowed and three fighters present.       |
| Gunner · 55       | Harness secured, neutral aim and a fresh first wave. Clear previous projectiles. |
| First flight · 97 | Hospital heading, KL-9 attending to the bear, array intact and combat ready.     |
| Break away · 103  | Damage retained, usable instruments and a checked departure bearing.             |
| Complete · 126    | Restore the single completion receipt. Replays cannot advance the story again.   |

Rebuild from verified checkpoints and discard transient animation poses. Validate
the retry points during playtests. Keep the prompt binding, combat tuning, cast designs
and final location choices in the [open decisions](../story/mission-01/continuity.md#open-decisions)
until approved.

**Definition of done.** Both integration checklists are complete. Ordinary gameplay
and Chapter I use the same simulation and mechanics. A first-time player can finish all playable sections, recover
from failure and reach blackout with consistent character, ship and object state.
Every cinematic runs live, every handoff works without developer intervention and
the campaign can later continue from the wreck.
