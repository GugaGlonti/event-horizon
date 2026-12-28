# Milestone 14 — Story & Missions

**Status — Planned. The opening cinematic is in draft.**

## Campaign

The [story folder](../story/README.md) holds the screenplay, staging notes and
[reference-only storyboards](../story/README.md#using-the-storyboards) for each mission.
[Chapter I · Mission 01](../story/mission-01/README.md) opens in a snowbound
forest where a search party is digging up graves. The [current draft](../story/mission-01/scripts/opening-06.md)
and [21 reference sheets](../story/mission-01/README.md) cover a proposed escape on foot,
a rear-cannon fight and a confession in hyperspace. In [The Descent](../story/mission-01/README.md#the-descent)
the player takes the helm for the first time. The draft ends at blackout after the crash.
See the [continuity notes](../story/mission-01/continuity.md)
for character motives and open staging decisions.

## Technical scope

Plan for solo Main and a disposable development Test Realm. Keep existing contracts, trade,
squadrons, wing pilots and Daybreak working under protocol 34. Preserve free exploration
between jobs. Keep campaign progress local and independent of multiplayer.

Build on [Milestone 13](milestone-13.md) for walking, boarding and validated interactions,
and the [13.9 dialogue framework](milestone-13.9.md#handoff-to-milestone-14) for speech,
portraits and captions. The capabilities below describe the proposed mission system.
Choose which ones to use as the story takes shape.

[Authoring](#editing-the-campaign) · [Implementation phases](#implementation-phases) · [Test Realm](#story--missions-laboratory) · [Release criteria](#release-criteria)

## Editing the campaign

Separate the schedule, mission cards and site catalogue. A schedule describes when a mission
can start and what changes when it ends. A card describes what the pilot does. The catalogue
resolves where it happens.

- Give each lasting story event (beat) and playable mission its own permanent key. Changing
  a title, speaker, location or suggested order preserves both keys.
- Use prerequisites to determine availability. Row order only breaks ties in suggestions
  and the journal. Allow independent leads to open together.
- Declare the facts that every successful outcome must supply. Record branch-specific
  choices separately. A mission publishes its result on settlement. Derive new offers from
  those facts instead of launching a hardcoded successor.
- Bind each card's local roles to sites in the schedule. Moving a role updates its markers,
  interaction, route text, scene and recovery point together. Leave unrelated missions alone.
- For a chapter, declare its completion condition explicitly. Optional activities never
  change that condition by their position in the schedule.

Before publishing an edit, trace every path through the schedule, check site compatibility
and compare pacing and rewards. Exercise new and existing careers in the laboratory using
the [revision rules](#revising-a-live-campaign).

### Site catalogue

Resolve each site to a system, chart target and, when needed, the exact facility. Use validated
local volumes for flight objectives. For physical interactions, check routes from eligible
pads to reachable actors or devices. Offer another compatible berth if a path is blocked.

Use the same anchors for pedestrian directions, interaction checks, scene staging and retry.
Require explicit interaction to accept a job in person. Plotting a course, landing or walking
into range cannot accept it. Keep boarding and takeoff separate. Each named character has
one physical presence, including when hired as crew.

## Implementation phases

Keep each phase playable in development. Test the first authored mission end to end with
a real save before scaling up production. Keep development fixtures isolated from Main.

### 14.0 — Mission foundation

**Deliverable.** Define a mission, run each outcome in a pure test, save at a checkpoint and
finish exactly once. Add the Story & Missions Laboratory with a minimal test scenario.

#### Ownership

| Proposed change                                            | Responsibility                                                                                                                                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/engine/fleet/story/`                                  | Typed definitions, chapter data, validation, eligibility, transitions, recovery, relationship facts and settlement. Keep rules independent of React, browser storage, rendering and audio. |
| `src/engine/fleet/`                                        | Extend existing fit, deployment, commerce and loss checks for local mission freight and earned rewards. Retain one calculation for cargo mass and prices.                                  |
| `src/engine/combat`, `planetary`, `stations`, `navigation` | Own their ordinary simulation rules. Supply attributed events, relative poses, safe sites, landing state and admitted travel. Keep scripts out of these systems.                           |
| `src/features/flight/FlightSession.ts`                     | Compose the solo story session, pass validated observations after simulation, and coordinate input, journey, fleet checkpoint and teardown.                                                |
| `src/features/fleet/PilotFleet.ts`                         | Own local read, validation, persistence and publication of the combined career and story result. Continue to isolate online profiles.                                                      |
| Milestone 13 character and interaction modules             | Resolve actor IDs, walkable anchors, line of sight, range and interaction ownership. Deliver validated conversation and terminal actions to the story session.                             |
| `src/features/story/`                                      | Project the journal, conversations, radio queue and cinematic player. Keep transient media state here. Reuse `Portrait`, theme tokens and `InstrumentButton`.                              |
| `src/features/exploration`, `src/features/flight`          | Present contact annotations and guidance through existing chart routes, navigation markers and HUD. Pass data at a composition point.                                                      |
| `src/engine/realms`, `src/features/realms`                 | Define scoped scenario data and guarded developer controls. Keep the preflight directory free of flight, story and asset imports.                                                          |

Add a module when its first consumer lands. Keep authored content separate from the interpreter.
Do not add a generic scripting language, global event bus or new persistence service.

#### Authoring contract

Give each field one owner under `src/engine/fleet/story/`. The paths below are proposals.
Keep authored data JSON-serializable and validate it with strict types and runtime schemas.
Generate a readable route and balance report from those files so the Markdown schedule can
be refreshed without maintaining a second set of game rules.

| Proposed content                      | Owns                                                                                                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chapters/<key>.ts`                   | Chapter key, revision, ordered schedule rows and completion requirement                                                                                        |
| `sites.ts`                            | Aliases for existing catalogue IDs and authored spatial references, resolved in the selected realm                                                             |
| `missions/<key>.ts`                   | One card per file with local steps, expected roles and outcomes. Discover available cards at build time by stable key. Only scheduled entries can offer a job. |
| `activities.ts`                       | Optional offers, unlock conditions, placement and replay policy using the same card format                                                                     |

**Copy this outline for a new mission card.** Use a unique key and a revision starting at 1.
Keep chapter membership, prerequisites and world IDs in the schedule and site catalogue.

| Card field | Author supplies                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity   | Permanent key, revision, title, spoiler-safe pitch, estimated minutes and base CR                                                                                   |
| Roles      | Named sites, required site types, spatial constraints, compatible scene sets and required actor capabilities                                                        |
| Entry      | Opening conversation, accept and decline paths, capacity, fitted ship and encounter preconditions                                                                   |
| Steps      | Stable local step ID, objective, site role, HUD instruction, optional cues, evidence and next local step or outcome                                                 |
| Recovery   | Stable checkpoint ID, safe restart objective, required load, cleanup, retry and abandon policy                                                                      |
| Outcomes   | Evidence and facts supplied by each ending, choices retained, debrief and unique entitlements. Grant the scheduled beat only when its required result is satisfied. |

A card can require evidence from prior events without knowing which mission supplied it.
Declare required and optional facts separately.
Use site names from resolved roles in captions and guidance. Bind presentation by cue ID and
keep the actual media in features. New combinations of supported objectives should need only
content edits. A genuinely new objective needs its own verified simulation behavior.

Start with a small discriminated union of objectives. Add each kind alongside a mission that
exercises it. Require the current attempt, step, system and target to match every observation.

| Objective                      | Evidence that advances it                                                                                                                           |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Meet, collect, hand over       | Validated on-foot interaction at the bound actor or device, matching parked ship and occupied berth for freight, and the required load or recipient |
| Clear port, enter gate         | Departure from the required site or a swept crossing between fixed poses in the authored frame, in order                                            |
| Hold signal, escort, copy data | Target-relative range and speed held for authored active ticks, with reset or grace specified per step                                              |
| Test drive                     | Actual throttle, boost, speed and altitude samples in the correct flight envelope                                                                   |
| Intercept or escape            | Tagged live encounter, attributed combat result or valid exit crossing after the required evidence                                                  |
| Cross system                   | Matching successful journey commit and ready destination before local interaction. Selecting a course is insufficient.                              |
| Choose, settle                 | A valid option on the pending dialogue node or a verified terminal objective, applied once to the current revision                                  |

Validate all references against the prepared realm, including the distinction between navigation
targets and occupied facilities. Reject duplicate IDs, missing actors, impossible prerequisites,
unreachable outcomes, unbounded automatic transitions, dangling scene cues, unsafe recovery
sites and branches without a completion or exit. Permit retries through explicit recovery.
Validate new spatial markers against terrain, liquid, facilities, rings, active approach lanes
and motion over the encounter window. Never derive progress from visual meshes.

Validate the assembled schedule before enabling it. Check unique keys, a valid opening,
acyclic prerequisites, reachable required beats, compatible roles, required evidence on every
path and an attainable ending. Flag mismatched handoffs between missions. Include the
affected beat, field and reason in each diagnostic. List downstream contacts, activities
and saved checkpoints affected by the edit. Keep invalid schedules isolated from Main.

#### Revising a live campaign

Track the schedule revision separately from card revisions and save format. A receipt records
the beat, the original mission and revision, the outcome, facts and payment at settlement.
Keep enough journal text to display retired missions. Never reconstruct old choices or pay
from the latest version of a card.

| Player state when the schedule changes         | Required behavior                                                                                                                                                                                                      |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Offer available or tracked                     | Recompute eligibility and marker from the new schedule. Clear a stale story pin and explain any move. Never redirect a flight already in progress.                                                                     |
| Accepted or checkpointed                       | Finish the pinned card and placement if still supported. Otherwise provide a tested mapping to a compatible checkpoint, preserving cargo and choices.                                                                  |
| Accepted mission removed without an equivalent | Retire the run safely, release only its temporary effects and mission freight, and offer the next valid lead. Explain the change. Never fake a completion or charge for the removal.                                   |
| Beat already settled                           | Preserve its receipt, facts, entitlements and pay even if a different mission now occupies the row. Suppress the replacement for that career.                                                                          |
| New prerequisite inserted behind a pilot       | Preserve already accepted and completed downstream progress. Offer the inserted story as optional catch-up to affected careers. If later steps require new evidence, author a recovery conversation or alternate path. |
| Ending moved or extended                       | Keep the prior chapter completion record. Offer new material as a continuation for returning pilots. Use the revised ending for fresh careers.                                                                         |

Migrate once per revision in the same validated save replacement as the fleet. Test a second
load for identical results. Block publishing incompatible edits until a safe migration exists.

#### State, failure and saves

1. **Derive offers.** Compute available contacts from completed outcomes and active context.
   Tracking a marker changes navigation only. Preview, decline and repeat visits are safe.
   Allow one active authored job or board contract at a time for the first release. Explain
   conflicts before acceptance. Keep the current job until the pilot explicitly resolves it.
2. **Accept.** Revalidate the live site, hull and capacity. Pin the beat ID, schedule revision,
   mission ID, card revision and resolved sites. Track attempt ID, step, checkpoint, choices and
   bounded evidence. Apply any pickup in the same mutation. Keep the board contract schema
   and its seven existing job types distinct.
3. **Advance.** Consume deterministic facts in the existing fixed-step loop and at discrete
   journey, berth and fleet boundaries. Keep dwell counters and transient actors in simulation.
   Publish scalar HUD readouts at 10 Hz and discrete changes on transition. No per-frame
   persistence, React updates or unbounded event history. Process ship loss before same-tick
   handover. Invalidate callbacks on restart, transfer, realm change and disposal.
4. **Checkpoint.** Store the last completed durable step, next safe objective, cargo owner,
   decisions, evidence and pending conversation node. Never serialize a live NPC, collision
   contact, camera, media clock, timer handle or pad lease. Rebuild transient encounters with
   fresh clearance checks. Restoring a checkpoint cannot heal a ship or manufacture a landing.
   Restore the Milestone 13 player and parked ship first. Reacquire the interaction target
   before resuming a pending choice. Never silently accept a choice after walking away.
5. **Retry or leave.** Retry from the last valid checkpoint after normal insurance and recovery.
   Reissue lost freight only at its source. Reset flight and detours preserve durable evidence
   and require reacquisition of any interrupted signal. Abandon clears mission-owned loads,
   actors, overrides, timers and routes, retains settled history and reopens the offer. Confirm
   before discarding progress. Leaving a conversation before acceptance is a decline.
6. **Settle.** Validate the final state, outcome and fleet revision together. Consume the item,
   apply pay, ledger entry, choice, unlock and completion receipt in a single replacement.
   Key story pay by career and beat, and unique items by career and entitlement ID.
   Neither a new attempt nor an expired ledger entry makes the reward available again.
   Reject stale or duplicate requests. At the credit cap leave settlement pending with a clear
   recovery action. A visual replay has no write access.

Extend the offline save at `offlineFleetKey` with a versioned local story section. Split that
section from the existing strict fleet profile on read, validate both and write them together
on every save path. Preserve top-level fleet fields used by existing replays. Legacy valid
profiles start with empty story progress. Maintain explicit migrations for renamed checkpoints.
Preserve an unreadable or newer record before offering recovery. Never silently replace a
returning pilot's fleet or replay paid missions. Surface session-only progress when storage
is unavailable. Detect stale writers before overwriting a newer save.

Keep story cargo as a bounded local manifest entry bound to a deployed hull and system. Pass
its tonnes into the shared fit and capacity checks for pickup, refit, trade and simulation.
The existing `parcel` flag is reserved for courier and rescue contracts. Preserve ordinary goods
and ballast. Reject selling a mission item, storing or swapping its loaded ship and using a
different system to bypass delivery. Update location on a committed journey, clear the item
on loss and refresh handling immediately. Validate the combined record on load and on mutation.

On connecting online, checkpoint and suspend local story, release its live effects and hide
its controls. Never send local cargo, choices, discounts, actors or credits to the server.
On disconnect, resume only after the local fleet and world agree. Keep the network schemas
unchanged. Future online story work needs server-owned objectives, admission, save migrations
and a separately reviewed protocol change.

**Exit gate.** Tests cover old and malformed saves, stale requests, duplicate settlement after
ledger eviction, cargo limits, loss, pause, abort, detour and resume. A scripted mission run
produces the same receipts given the same input facts at different render rates.

### 14.1 — Mission discovery and journal

**Deliverable.** Navigate from any system to the correct character and start a briefing
without opening the contracts board.

- Build a shared contact read model for Galaxy, Local and Planet. Aggregate counts on distant
  systems, expand contacts at a body or station, and resolve co-located characters with a
  keyboard-accessible list. Keep the active objective first. Show a character's unique
  monogram or personal emblem, name and static portrait on selection. Resolve repeated
  initials with distinct emblems.
- Use amber for story, phosphor green for personal favors, blue for activities, a white
  question mark for unknown signals and a hollow emblem for known unavailable contacts.
  Add shape, text and a legend so color is optional. Hide spoilers and future chapter pins.
- The contact card shows a pitch, location, expected pay, load and blockers. **Set course**
  uses the existing chart destination, autopilot and clearance flow. Keep route revisions
  across map tabs. **X** clears the target without abandoning the mission. Show the selected
  marker in flight with occlusion, bounded edge guidance and logical-space range.
- Preserve direct **Tab** takeoff when seated. Show the Milestone 13 disembark action.
  Hand off to pedestrian guidance after exit. Show the shared interaction prompt near a
  contact. Recheck availability, range, line of sight and actor identity on activation.
  A pilot who walks in without tracking the marker gets the same offer. The journal provides
  directions and history. It cannot start a physical conversation remotely.
- Add **Story** under Operations with active objective, checkpoint, replayable transcript,
  known people, past decisions, receipts and a confirmed **Abandon** action. Keep Contracts
  available. Opening the chart continues flight with manual input released.

Use the [site catalogue](#site-catalogue) for both the plotted target and berth check.

**Exit gate.** Plot a contact with keyboard or pointer, land and reach them using the keyboard.
Test two leads on one pad, a wrong port, a busy pad, a blocked lane, map focus, cancel,
immediate departure and return. Verify marker legibility in both flight cameras and a smaller
desktop window. No story bundle may load ahead of the unsupported-device notice.

### 14.2 — Dialogue and radio

**Deliverable.** Test in-world conversation, subtitled radio portraits and branching choices
before adding directed camera shots. Give local characters matching speech,
gaze and reactions. Preserve captions and portraits if cinematic media fails.

1. Extend the [13.9 dialogue files](milestone-13.9.md) with mission nodes, next steps,
   choices and availability conditions. Preserve line IDs, speakers, moods and optional audio cues.
   Keep effects behind validated mission transitions.
   Author a short route through each briefing plus optional questions. Reject missing choices,
   invalid moods and unanswered required branches.
2. Reuse the [96 profiles and their WebPs](../../public/assets/characters/README.md) through
   the existing fleet roster and `Portrait`. Switch from idle to neutral, happy, angry,
   serious or stressed speech, then back to idle. Use laughter sparingly. Load only current
   and imminent media. Supply matching stills for reduced motion and a text fallback.
3. Keep flight radio nonblocking and subtitle every line. Prioritize safety and combat cues
   over story calls and story over banter. Bound the queue, expire stale chatter, deduplicate
   triggers and log missed essential instructions. Defer nonessential speech during jumps.
   Never interrupt a landing prompt with a choice or steal focus in flight.
4. Present choices at the active character or terminal. Clear held inputs on entry, contain keyboard focus and
   restore it on exit. Allow advance, replay line, pause and skip to the next unresolved
   choice. Require explicit confirmation. Save the pending node across reload. Escape opens
   the applicable pause flow and never selects a response.
5. Cast each speaker as their scenes are written. Use the 13.9 profile format and playback
   system to test drafts. When dialogue changes, replace the affected clips and verify
   subtitle timing, speech level and music ducking. Silence on blur, release voices on abort
   and never wait on audio for mission progress. Write timed captions first. Record original
   performances for the opening, decisive scenes and finale, with original music and effects.
   Track credits and usage rights. Dynamic names must work with audio off.

**Exit gate.** Replay all five moods, idle, laugh, an interrupted hail and a two-person exchange.
Verify keyboard-only, reduced motion, muted or missing media, long callsigns, repeated skip,
pause, blur and resume. A transcript alone conveys every mandatory instruction and choice.

### 14.3 — Campaign cast and walkable locations

**Deliverable.** Stage the selected cast in reachable spaces. Review existing assets, rigs
and room kits before adding anything through the [asset pipeline](../asset-pipeline.md).
Test a speaking close-up and an interaction before producing the remaining performances.

- Match each actor to their portrait. Follow the [species anatomy rules](milestone-13.md#anatomy-and-silhouette-study)
  for every animal. Stage natural paw, beak or talon contact with props and controls.
  Verify independent facial motion, eyelines, body posture and seated or perched poses for
  the shortest and tallest supported player presets.
- Preserve doors, collision shapes, NPC routes and ship clearances when dressing a room.
  Keep the player's appearance and identity separate from every NPC, even when portraits match.
- Bind contact and camera anchors to room-local transforms. Test the actual route from each
  permitted landing pad. Keep required actors reachable and reserve a conversation space
  without blocking other occupants. Restore ordinary schedules on dismissal.
- Stream props and clips with their room and release them through the existing owners.
  Include the player, cast, parked ship and retained world in the heaviest scene measurement.

**Exit gate.** Reach each in-person contact. Compare close-ups with the portraits. Verify
a relocated contact, an occupied interaction point, different player and NPC heights and
a return to the same ship.

### 14.4 — In-world cinematics

**Deliverable.** Start a skippable scene by interacting in the world. Return control on foot
at the same location with the same appearance, parked ship and berth.

- Author shot lists with room, actor and prop anchors, lens, framing, duration, animation cues,
  subtitle nodes, sound and cut points. Use a presentation clock for performance. The mission
  owns choices and completion. A camera cut, animation callback or video end cannot grant pay.
- Use the existing renderer and physical cast. Reserve the interaction, clear held inputs,
  blend from the walking camera and frame the actual player. For scripted movement, walk to
  a checked mark before holding the solo simulation for staged shots. Use a closer angle if
  blocked. Never teleport a pilot, duplicate a character or detach the ship from its berth.
  Keep ordinary flight camera cycling separate. Never start a scene in a jump or on approach.
- Give each load a cancellation generation. Continue at the same dialogue node with ordinary
  in-world conversation, portraits and text on media failure. Skip to the next unresolved
  choice or debrief. Offer static shots for reduced motion. Restore the walking camera, input,
  simulation, audio and NPC schedules on all exits. Release only scene-owned resources.

**Exit gate.** Watch, skip, pause, reload, fail a load and leave the realm during each shot.
The same decisions produce identical state with full scenes, stills or text. Check the first
walking frame, then reboard and verify chase and cockpit views, focus and sound.

### 14.5 — Mission production

**Deliverable.** Turn the agreed story into playable missions. Verify each mission's entry,
objectives, outcomes and recovery before building later missions that depend on it.

For every mission, deliver a definition, dialogue and subtitle sheet, shot list, audio cues,
site validation, recovery table, automated success and failure cases, plus one continuous
browser replay. Record observed duration separately for travel, active objectives, dialogue
and retries. Shorten repetitive legs before adding timers. Test slower cargo ships as well as
the starter. Do not rely on an exact route that autopilot can bypass accidentally.

Use the existing bounded combat and station layers. Keep all ships, including escorts, ambient
traffic and hired wings, within the 42-ship ceiling. Clear only mission-owned actors on exit.
Drive temporary world effects from validated mission state. Restore normal behavior on exit.
Check collision and clearance for interactive props.

**Exit gate.** Complete each supported path without developer actions. Confirm that skipping
scenes or playing with audio muted preserves progress and that free flight resumes safely.

### 14.6 — Relationships and consequences

**Deliverable.** Support lasting decisions that can affect later interactions and objectives.

- Derive dialogue and access from receipts. Store only facts that cannot be derived.
  Keep individual relationships independent of market reputation.
- Record visible consequences in the journal and hide undiscovered outcomes. Preserve
  earned entitlements and replayable material independently of the bounded contract history.

**Exit gate.** Compare saved careers with different outcomes. Complete unrelated contracts,
rename the pilot, change ships and reload. Check that decisions persist and rewards stay unique.

### 14.7 — Open-world activities

**Deliverable.** Support optional offers outside the main story using the same mission rules.
Give each activity explicit availability, completion, replay and reward policies.

Keep opportunities deterministic and sparse. Offer one nearby unsolicited encounter at a time,
outside jumps, active combat, final approach and current jobs. Let players dismiss it.
Accepted activities use the authored job slot. Keep repeatable jobs available through Contracts.

**Exit gate.** Ignore, decline, accept, abandon and revisit optional offers. Verify uninterrupted
travel, bounded radio traffic, fair restarts and no duplicate rewards or blocked story progress.

## Story & Missions Laboratory

Follow the [Test Realm workflow](../playtesting/README.md). Add a development-only, disposable
solo realm with the relevant production system definitions, stable targets and real travel
distances. Use ordinary flight, walking, interaction and fleet rules. Start a fresh
session for each scenario or reset. Keep all scenario progress in disposable storage.
Never write Main's last system, offline fleet, user choices or multiplayer credentials.

Cover schedule edits, first contact, interrupted decisions, concurrent offers, objective
retries, travel failures, scene review and completed saves. Include blocked routes, full
cargo, active contracts, missing assets and rapid realm switching where applicable.

Build the mission picker from the selected schedule. Preview dependency order, named facts,
bound sites, likely follow-up offers and blocked reasons. Let authors compare a draft with the
published revision in the lab. Keep unscheduled cards available only in an explicit preview.
Derive scenario selectors from beat and checkpoint keys so a reorder never renumbers fixtures.

Provide a mission and checkpoint selector, authored outcome presets, scene preview and
read-only status showing current objective, last accepted evidence, rejected reason, active
actors, pending choice and receipt IDs. Validate starts with the same catalogue and save rules.
Build presets by replaying valid transitions or validated fixtures. Guard developer actions
at the action boundary. Never ship a completion shortcut, mutation console or network fixture.
Label fixture-assisted captures separately from continuous gameplay.

## Release criteria

### Automated and browser verification

- [ ] Change only schedule data to reorder missions, move a contact, insert a
  prepared card, swap it out and remove it again. Confirm the intended offers, route, actual
  berth, walking route, contact, retry location, journal and payments on fresh and upgraded careers. Reject a cycle,
  missing role, unreachable finale or replacement that cannot supply a required fact.
- [ ] Add pure graph, transition, settlement and save migration tests. Exercise every terminal
  path, unavailable choice, wrong site, wrong owner, duplicate event and stale attempt. Compare
  deterministic traces across frame rates. Extend the existing operations, exploration input,
  realm, planet marker, fleet and authority regressions where behavior changes.
- [ ] Run `npm run check`, `npm run test:integration`, `npm run assets:characters`,
  `npm run assets:validate` and the relevant production asset benchmarks. Review regenerated
  manifests. Run [operations replays](../operations.md#verification-recipes) against a disposable
  server and database for crew, trade, freight, Daybreak and social compatibility.
- [ ] Add a **new** `scripts/playtestStory.mjs` and `verify:story` npm entry using the existing
  Playwright harness conventions. Document URL, output directory and suites for discovery,
  choices, recovery, cinematics, campaign, activities and performance in the playtesting guide.
  Use regular UI actions and keyboard input. Save screenshots, transcripts, objective traces
  and timings without secrets. This command is planned and is unavailable today.
- [ ] Cover the supported combinations of choices and mission order. Run continuous
  playthroughs for distinct outcomes in fresh offline Main browser contexts. Include
  mid-mission restarts, ship destruction, storage failure, occupied berths, jump cancellation,
  missing assets and a complete run with muted audio. Compare receipts and base pay with
  the selected path’s cards, excluding expenses and unrelated awards.
- [ ] Recheck Solara → Vesper → Aether → Solara in ordinary flight, chase and cockpit views,
  manual and automatic landing, maps and focus, travel mask, reset and realm switching.
  Repeat the existing capital lighting and hyperspace browser checks when touching those paths.
  Confirm the unsupported-device notice still precedes flight loading.
- [ ] Switch between offline story, a guest connection and a persistent online fleet. Confirm
  no cross-mode progress or protocol changes. Verify Test Realm isolation before and after
  reload. If network behavior changes, re-scope the authority work and run real 2/8/16-client
  checks before claiming support.

### Quality and evidence

- [ ] Compare the same free-flight route with no story active, a tracked contact, speaking
  portrait and the busiest mission encounter. Measure cold loading separately from 60-second
  foreground samples at 1920×1080 CSS and DPR 1.5. Record hardware, browser, preset, median,
  p95, p99, missed tiles, peak draws, triangles, texture and geometry estimates and audio voices.
  Preserve the 180-draw / 350k-triangle flight reference and 32 MiB incremental planetary ceiling.
  Profile staged scenes separately and record their agreed budgets after the first prototype.
- [ ] Inspect repeated scene entry, skip, failed load, disposal and realm reset using default
  Vite mode. Report retained resources, first-frame stalls and any unresolved console errors.
  Verify keyboard focus, readable subtitles, smaller desktop layouts and real reduced-motion
  playback. Compare the portraits with the finished 3D performances.
- [ ] Have a first-time pilot discover an offer without instructions, explain their options,
  recover from a missed objective and identify what changed after completing the mission.
  Record where players get lost and measure pacing against the authored targets.
- [ ] Update the README, flight manual, architecture, operations and playtesting guides as
  features ship. Add asset credits and a dated acceptance record with commands, measured results,
  branch coverage, fixture use and remaining limits.

**Definition of done.** A new pilot can discover a mission, accept it, resume from a checkpoint,
finish it once, review the outcome and return to ordinary flight. Existing pilots retain their
ships, careers and contracts. A failed asset load, lost ship or interrupted session has a
tested recovery path.
