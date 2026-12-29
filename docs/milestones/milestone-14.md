# Milestone 14 — Mission Framework & Real-Time Cinematics

**Laboratory phases 14.0–14.7 complete · Shared integration and Main release pending** · [Milestone index](README.md) · [Next milestone · Mission 01](milestone-14.8.md)

## Campaign

Give every mission the same way to start, stage a scene, return control, verify objectives
and recover after interruption. **Render every cinematic in real time in the game engine.**
Keep scripts and reference boards in the [story folder](../story/README.md). Runtime content
uses validated data with stable keys. Changing a camera cut must never change a save.

Prove the shared tools on a small disposable scenario using existing actors and a berth.
Play a conversation, perform one timed interaction, follow a live objective, reload and
finish once. Reuse those tools for [Mission 01](milestone-14.8.md), which owns the specific
cast, shuttle configuration, encounter design, performances and scripted crash cues.

### Handoff to Mission 01

| Shared capability                    | Evidence needed before integration                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| 14.0–14.1 · Progress and guidance    | Start a chapter directly, show an objective, checkpoint a player handoff and resume it in an isolated realm.                       |
| 14.2–14.3 · Speech, actors and sites | Bind an actor and prop to a location. Play a captioned line and keep the staging intact with audio muted.                          |
| 14.4 · Direction                     | Watch, skip and retry a scene with a timed prompt. Return the same actor to walking or flight with one camera and one input owner. |
| 14.5 · Authoring and verification    | Preview individual shots, validate a second scene from data and run the complete sample through the normal controls.               |

The lab also demonstrates relationship consequences (14.6) and optional activities (14.7).
All eight laboratory results stand. The following integration work is open.

### Shared simulation integration

**Required before final cinematic production and release.** Apply the
[project rule](../../AGENTS.md#shared-gameplay-architecture)
to every mission. Mission code chooses narrative beats, objectives, cast, choreography,
encounter configuration and scripted events. It submits commands and reacts to verified
world events. Free roam and missions share flight, walking, terrain, collision, physics,
combat, weapons, damage, AI, boarding, travel and world state management. Extend the
shared system first whenever an authored action needs a new mechanic.

- [ ] Trace each action from player or director input to its authoritative system and
  back to the objective. Confirm one owner steps each entity once per tick. Remove any
  separate mission path that computes gameplay results. Sharing a controller class alone
  leaves this check open if a mission still decides hits, health or travel independently.
- [ ] Exercise ground combat, moving-ship crew movement and independent gunnery with
  the story disabled, then repeat with a mission active. Match site, loadout, starting
  state, seed and fixed-tick commands. Compare collisions, poses, weapon events, damage,
  AI responses, occupancy and travel results. Identify intentional authored differences.
- [ ] Direct the same live entities through normal playback, skip and checkpoint retry.
  Record IDs, transforms, velocities, health, attachments, seat ownership, world location
  and objective at each transfer. Verify one input owner and one camera writer, no duplicate
  tick or event, no held fire and no jump in the first controllable frame. A skip must
  stop before an unresolved action. Retry restores the checkpoint and invalidates late work.
- [ ] Repeat in a disposable realm and offline Main. Verify save and receipt isolation,
  exit to ordinary play and repeat the mechanic without the director. Archive both traces
  and the [Chapter I replacement checks](milestone-14.8.md#shared-simulation-integration).

The [release checklist](#release-criteria) remains open until this evidence is recorded.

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

#### Foundation acceptance · 2026-12-28

**Complete for the first objective types.** [Story & Missions Laboratory](../playtesting/README.md#story-and-missions-laboratory)
runs a disposable calibration flight at Solara Orbital. Accept a one-tonne probe at
Manta Pad 01, fly the departure objective and choose an open broadcast or delivery
to the station alone. Both paths retire the load and pay 350 CR once. Each records
a different fact. The public route also records a survey feed entitlement.

- [Schedule](../../src/engine/fleet/story/labSchedule.ts) and [compiler](../../src/engine/fleet/story/schedule.ts)
  check berth references, stable keys, objective order, declared facts and reachability.
  Run `npm run story:report` for the derived route, load and payout.
- [Progress](../../src/engine/fleet/story/progress.ts) and [PilotFleet](../../src/features/fleet/PilotFleet.ts)
  validate the checkpoint and combine local settlement with fleet persistence.
  Pre-story saves get empty progress. A newer or incompatible record stays untouched.
- [Foundation tests](../../tests/story.test.ts) exercise both endings, stale evidence,
  malformed saves, cargo limits, loss, detours, abandonment, the credit cap and duplicate
  settlement after ledger eviction. Compare fixed-tick traces at 30 and 144 FPS.
- [Browser replay](../../scripts/playtestStory.mjs) passed both routes in Chromium
  at 1366×720 and 1060×720 respectively. Each run used pause, abandon, retry, live
  takeoff, a reload before the decision and a reload after payment. The live fit
  returned to its unloaded mass and Main's fleet and last-system keys remained absent.

**Scope.** The trial uses a station-bound pickup, measured drive steps and a terminal
choice. Its persistent checkpoint identifies the next objective. Resume uses a safe
scenario pose. No campaign card is published to Main. The sections below also describe
future card types, content revisions and release requirements. See [discovery and in-person briefings](#141--mission-discovery-and-journal). [Dead Air](#dead-air--2026-12-28) adds cinematic playback. Mission 01 production follows in 14.8.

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

| Proposed content    | Owns                                                                                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chapters/<key>.ts` | Chapter key, revision, ordered schedule rows and completion requirement                                                                                        |
| `sites.ts`          | Aliases for existing catalogue IDs and authored spatial references, resolved in the selected realm                                                             |
| `missions/<key>.ts` | One card per file with local steps, expected roles and outcomes. Discover available cards at build time by stable key. Only scheduled entries can offer a job. |
| `activities.ts`     | Optional offers, unlock conditions, placement and replay policy using the same card format                                                                     |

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

**Deliverable.** Start a chapter directly or navigate to a contact for a briefing.

#### Discovery acceptance · 2026-12-28

The [laboratory walkthrough](../playtesting/README.md#story-and-missions-laboratory)
covers the chapter, inbound approach and walk-in starts. The disposable chapter binds
a Peregrine and a fixed cast to the calibration run. Its entry and recovery site is
Manta Pad 01. Main's career, active job and fleet stay separate.

- The [shared lead model](../../src/engine/fleet/story/discovery.ts) projects two
  named leads and an unknown signal at Port Helios. All three pads reach the same
  actors. Busy pads, an existing job and cargo capacity affect availability.
- [Operations → Story](../../src/features/story/StoryJournal.tsx) retains text
  transcripts and receipts. Accept physical offers only in the live E interaction.
- [Discovery tests](../../tests/story.test.ts) cover wrong presenters and ports,
  blocked berths, alternate pads, hidden leads, repeated initials and active priority.
  [Exploration input](../../tests/explorationInput.test.ts) covers obstructed lanes,
  cancellation and route continuity. [Reticle tests](../../tests/contactReticle.test.ts)
  cover horizon occlusion after rebasing.
- The [contact replay](../../scripts/playStoryContacts.mjs) passed in Chromium at
  1060×720. Open the map from the journal, inspect Pip, plot Socket by keyboard,
  check chase and cockpit, clear the target, replot, land, take off immediately and
  return. The replay then walks to Socket, accepts, reads the transcript and tests
  both cancelling and confirming abandonment.
- The [chapter replay](../../scripts/playtestStory.mjs) checked both receipts and
  verified that emulated phones and tablets received the desktop notice before
  flight and story resources loaded. The separate travel replay passed the Solara
  → Vesper → Aether → Solara circuit and failed-preparation recovery. Unavailable
  berths, wrong actors and blocked departure lanes use automated fixtures.

**Scope.** These cards are instrument tests. Dialogue playback follows in 14.2.
Mission 01 and directed performances belong to later phases.

#### Requirements

For a chapter opening, validate the declared start and recovery site on an explicit
Start or Continue action. Use the same attempt, objective and save rules as a contact
mission. Allow a fixed cast and a mission-owned ship. Preserve the pilot's existing
fleet and active jobs. Offer a safe return if entry is blocked. Contact-only checks
such as speaking to a hiring NPC apply only to that entry type.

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

#### Dialogue trial · 2026-12-28

Use the [Story & Missions Laboratory](../playtesting/README.md#story-and-missions-laboratory)
for three local briefings, an incoming call and a shipboard decision. Pip, Socket
and Juniper use their existing profiles, portraits and station rigs. On the first
run, ask Pip about the open channel. After a public broadcast, another job offers
a follow-up about the previous report. The optional question never gates either
recipient. Every selected reply, skipped instruction and essential hail remains
readable in Operations → Story.

- [Mission dialogue](../../src/engine/characters/dialogue/missions.json) contains the
  draft lines, conditions and recording references. Run `npm run dialogue:check`
  and `MISSION_DRAFTS=1 npm run voices -- list` before auditioning a changed line.
  The default production batches stay separate. The player validates recording
  identity, text and mood and falls back to timed captions.
- [Conversation tests](../../tests/story.test.ts) exercise stale commands, repeated
  skips, ineligible questions, save recovery, physical presence and settlement.
  [Radio tests](../../tests/missionDialogue.test.ts) cover priority, expiry, holds,
  duplicate triggers, queue limits and long callsigns. [Audio tests](../../tests/dialogueAudio.test.ts)
  check recorded cues, speech gain, score ducking and cancellation with simulated audio nodes.

The [Chromium replay](../../scripts/playtestStory.mjs) exercised public and private
outcomes at 1366×720 and 1060×720. The checks included the live two-speaker call,
an interruption during the recorded reply, a synthetic blur and focus pair,
Escape, replay, keyboard focus containment and restoration, reload before
confirmation, muted speech and reduced motion.
Blocking the manifest and Pip’s happy still on reload left the full line readable.
The [Port Helios replay](../../scripts/playStoryContacts.mjs) flew to the port,
walked to Socket, asked about the report, accepted and inspected the transcript.
Together the runs exercised all five speech moods, laughter and a return to idle.
The local replay used Socket. Pip and Juniper’s local routes were validated as data.

**Credits and scope.** The disposable script and two-note radio figure were written
for this trial. Portraits use the [existing roster](../../public/assets/characters/README.md).
Juniper's 4.16 s reply reuses the temporary Qwen3-TTS base take `juniper.check`
with word timing from the [voice manifest](../../public/assets/voices/manifest.json).
Other new lines use captions. This reuses the [13.9 sample library](milestone-13.9.md)
for development. No new actor approval, recording rights or release clearance is
implied. Mission 01 owns its cast and original performances. Record performer,
permission, permitted uses and final clip credits before publishing campaign takes.

#### Requirements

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

#### Cast rehearsal · 2026-12-28

The [Story & Missions Laboratory](../playtesting/README.md#cast-rehearsal) uses the existing
Port Helios terminal, three roster rigs, their embedded performances and the port kit's
Parts case. Review each live close-up beside its briefing portrait.

- [Pip](../verification/milestone-14/pip-speech.png) sits in his courier harness. A delivery
  occupies the usual meeting point. The guide finds a clear side with a sightline.
- [Socket](../verification/milestone-14/socket-speech.png) works eight metres east of his
  usual post in the rehearsal. His route pauses for his own conversation and resumes on release.
- [Juniper](../verification/milestone-14/juniper-speech.png) perches above a relay case.
  Her gaze drops to the listener while her talons stay on the support.

The three dedicated starts exercise the standard pilot and a compact 82% fit of the same
player rig. The compact fit is a lab test. Main keeps its existing body and wardrobe.
No campaign character, portrait, recording or Mission 01 scene was added.

Fixed-step tests walked from every Helios pad to all three contacts and back to the
leased ship. Other checks covered blocked alternatives, a speaker from another visit, dismissal,
the camera across berth offsets, stair contact, seated controls and independent jaw and
foot motion on the loaded GLBs. At 1060 × 660 we checked the three close-ups and
dismissal by keyboard. The Chromium replay reloaded each briefing and verified that
the pilot fit, room setup, ship and pad survived while the speaker was free to approach
again. It accepted each job separately, then walked back from Socket and boarded
the original ship with its cargo and lease intact.

[Frame samples](../verification/milestone-14/performance.json) on an Apple M2 Pro,
headless Chromium with Metal, Vite development server, 1366 × 768 at DPR 1.
Both views retained the pilot, three loaded actors, parked Peregrine and surrounding world.
Each run sampled 180 animation frame intervals with capture off. Arrivals measured
16.6 ms median and 21.3 ms p95. The busier briefing measured 16.5 ms median and
21.2 ms p95, peaking at 148 draws, 517,134 triangles, 198 geometries, 33 textures
and 135 terrain patches. The 24.9 MiB estimate covers tracked visual resources only.
Objects outside the camera can be culled. These short runs establish a local comparison
and do not measure total GPU memory or guarantee a sustained frame rate.

#### Requirements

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

**Deliverable.** Direct a scene with the existing renderer and physical cast, pass through
an interactive moment and release the player into live gameplay. Use the same scene data
in the editor and the game. Precomputed 3D animation curves can drive models and debris.
Every view, including destruction, renders from the live scene. No video cutscenes.

#### Direction and control

| Mode              | Director controls                                                       | Player and simulation retain                                                                                         |
| ----------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Fully directed    | Camera, actor blocking, performance, sound and staged effects           | Pause, skip and accessibility settings. Hold ordinary solo gameplay where the scene requires it.                     |
| Interactive       | Choreography up to an explicit input window, then the selected reaction | The current prompt, its active time, success or miss and retry. Never press a key on the player's behalf.            |
| Directed gameplay | Companion actions, encounter cues, communications and effects           | Movement, aim, selected view, firing and validated objective results. Wait for simulation evidence before moving on. |

1. **Prepare.** Resolve the scene revision, roles, prop attachments, shot anchors, clips
   and exit conditions. Preload the opening view and upcoming cuts. Reserve actors and
   bring them to checked marks. Keep one physical presence per actor. Recheck the
   attempt and scene generation after each asynchronous operation.
2. **Enter.** At a simulation boundary, clear held inputs, select the input owner and
   capture the camera, HUD, mix and actor controls to restore. Use one camera writer
   across [flight](../../src/features/flight/components/FlightWorld.tsx), [walking](../../src/features/characters/BoardingScene.tsx)
   and direction. Keep the ordinary cinematic flight camera selectable outside scenes.
3. **Play.** Sample tracks at scene time. Use fixed simulation ticks for input windows,
   physics and objectives. Wait explicitly for a player action or world event. Pause
   all relevant clocks together, silence on blur and never consume an unseen prompt.
   A dropped frame processes crossed cues once in order. A missing recording keeps
   the authored duration and captions. Audio callbacks cannot advance the mission.
4. **Transfer.** Define the exit pose, attachments, next objective, controls and allowed
   skip destination. On skip, restore the authored state at the next unresolved player
   action without simulating every frame. Verify live outcomes separately. Clear held
   keys again, restore the correct lens and blend or cut to the first playable frame.
5. **Leave.** On completion, interruption, reset or realm exit, cancel outstanding loads,
   release scene resources and restore control, clocks, mix and NPC schedules. Reject late
   callbacks. An unavailable essential rig or site returns to a safe checkpoint with a
   retry option. Save only durable facts and a checkpoint, never a renderer snapshot.

#### Authoring a scene

Use versioned, serializable scene data with stable shot and cue IDs. Validate tracks
against the cast, asset and site catalogues. Reject missing bones, conflicting owners,
invalid durations and waits with no exit. Keep media and Three.js objects in presentation.
Support a small set of track types, adding each with a working example.

| Track             | Author controls                                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Camera and lens   | Cuts, blends, timed paths, actor or bone targets, field of view, focus pulls, exposure and shake. Support static reduced-motion framing.                                                  |
| Performance       | Blocking, synchronized groups, blended action clips, head and eye targets, speech, expression and contact adjustments for hands or paws.                                                  |
| Props and physics | Bone attachments, grip changes, release velocity, staged damage and transitions between authored motion and bounded physics.                                                              |
| Environment       | Local weather, illumination, grading and timed effects. Restore baseline settings when the scene ends.                                                                                    |
| Audio and text    | Positional effects, listener perspective, delayed reports, voices, intercom, score, silence, mixing, titles and subtitles. Extend the existing speech lifetime to include directed lines. |
| Interaction       | Prompts, allowed input, timeout, retry, control changes and typed cues. The mission validates outcomes and owns settlement.                                                               |

Resolve cameras relative to the location, moving deck, actor or celestial body. Let the
active view drive render origin and visible-detail preparation without moving the pilot
or changing collision queries. Prepare terrain, shaders, rigs and audio before a hard
cut. Reset camera smoothing and temporal history on discontinuities. Bound preloading
and retain shared resources through the handoff.

**Travel boundary.** Ordinary contacts cannot interrupt an approach or jump. A mission
can explicitly direct a travel sequence that it owns. Keep destination admission,
world activation under full coverage and arrival readiness with the travel system.
A skipped conversation cannot force a system change. Distinguish a staged failed
departure from a successful journey.

**Exit gate.** Compare normal, skipped, paused, muted, reduced-motion and reloaded
runs at 30, 60 and 144 FPS. Require the same durable state for the same decisions.
Test a missed prompt, a failed load, a distant camera cut, a moving deck, a held fire
key and leaving the realm mid-shot. Check the first playable frame and restored sound.

#### Dead Air · 2026-12-28

[Run the rehearsal](../playtesting/README.md#dead-air) in Story & Missions.
[Seven shots](../../src/engine/fleet/story/relayScene.ts) cut from a view more than
a kilometre above Port Helios to the pilot and Socket in Arrivals. Socket carries a
cell, pins it under a paw and reacts to a short. The player cuts power, the spent
cell bounces away and Juniper answers over the PA. Everything renders from the
current world. Socket's line uses timed captions while it lacks a published recording.

| Acceptance check                                       | Result                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Clock and mission](../../tests/cinematic.test.ts)     | Simulated 30, 60 and 144 FPS. Watch, skip, pause, mute, reduced motion, reload and missed prompt with retry left the same pending question, with no acceptance or receipt. Tests also moved the deck frame and checked ordered cues, bounded prop motion, stale preparation and invalid data.    |
| [Chromium replay](../../scripts/playtestDirection.mjs) | 1366×768 playback and 1060×660 reduced-motion skip. Checked audio playback, menu pause, blur, a held Space key, the rendered walking lens, release of the speaker, the same pilot and lease, and explicit acceptance at the next interaction. Aborted the Socket GLB, retried and left mid-shot. |
| [Travel](../../tests/story.test.ts)                    | An optional Solara to Vesper crossing sampled the active job, held full coverage at commit and released direction after arrival readiness. An ordinary shot or skip cannot initiate a jump.                                                                                                      |

[Socket](../verification/milestone-14/signal.png) ·
[Breaker prompt](../verification/milestone-14/prompt.png) ·
[Intercom](../verification/milestone-14/intercom.png)

The browser checks used local headless Chromium with Metal. The frame-rate matrix
exercises simulation input cadence and save equality. It makes no GPU frame-rate
claim. The crossing test drove FlightSession with a readiness signal. The [authoring workspace and second scene](#145--mission-production) follow in 14.5. Mission 01 remains in 14.8.

### 14.5 — Mission production

**Deliverable.** Author, preview and ship a second disposable scenario using the same
objective types without changing the interpreter. Provide a repeatable production
checklist for every mission. The first campaign release has its own
[implementation and acceptance plan](milestone-14.8.md).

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

#### Last Contact · 2026-12-28

The [production checklist](../playtesting/mission-production.md) includes the
recovery table, authored dialogue and shot timings. The [alternate schedule](../../src/engine/fleet/story/productions.ts)
binds [five shots](../../src/engine/fleet/story/last-contact.json) to Socket at
Port Helios. The pilot takes one tonne of mission cargo aboard and transmits the
recovered position. Both choices pay 420 CR. Only the recipient fact changes.
No encounter ships, permanent world edits or new objective type were needed.

The [editor replay](../../scripts/playtestStudio.mjs) changed the lens, actor mark,
line timing, velocity and revision. It captured a static shot, exported the draft,
switched scenes and reopened the file. At tick 1233 the camera, lens, target and
airborne cell agreed. An invalid station left the previous edit intact. The replay
also checked the decoded waveform, audition, looping, half resolution, still framing,
walking camera and a pre-existing lab save. [Full viewport](../verification/milestone-14/editor.png)
and [compact comparison](../verification/milestone-14/compare.png) show different settings.

[Continuous runs](../../scripts/playtestProduction.mjs) used local headless Chromium
with Metal at 1366×768. Each run walked back via the gallery, boarded the original
ship, departed via Tab, applied throttle, confirmed the recipient and accelerated
again in free flight. The muted Peregrine run matched the watched run's receipt
including transcript and facts. The Mule deliberately missed the four-second prompt
and used R to retry. The [raw observations](../verification/milestone-14/production-runs.json)
separate scene playback, travel, the flight check, dialogue UI and retry. Automation
selects replies immediately. These intervals do not estimate human reading speed.
The single walk is the longest leg. Both endings settle in flight without a second
trip or a timer on travel.

| Run                                | Scene incl. reaction |    Walk | Launch |  Drive | Dialogue UI |  Retry |
| ---------------------------------- | -------------------: | ------: | -----: | -----: | ----------: | -----: |
| Peregrine · watch · all ships      |              14.44 s | 41.04 s | 4.19 s | 1.24 s |      0.49 s |      — |
| Mule · muted skip · rescue only    |               0.52 s | 41.30 s | 4.03 s | 0.91 s |      0.24 s | 4.07 s |
| Peregrine · muted skip · all ships |               0.45 s | 40.10 s | 4.15 s | 0.89 s |      0.29 s |      — |

[Mission tests](../../tests/story.test.ts) cover both outcomes, the wrong actor and
pad, insufficient throttle or speed, early transmission, a closed terminal and
duplicate submission. [Scene tests](../../tests/cinematic.test.ts) cover the cargo
hull on reload, blocked ejection, invalid edits, looping and deterministic seeking.
Mission 01 content, new locations and wider cast support remain separate work.

### 14.6 — Relationships and consequences

**Deliverable.** Support lasting decisions that can affect later interactions and objectives.

- Derive dialogue and access from receipts. Store only facts that cannot be derived.
  Keep individual relationships independent of market reputation.
- Record visible consequences in the journal and hide undiscovered outcomes. Preserve
  earned entitlements and replayable material independently of the bounded contract history.

**Exit gate.** Compare saved careers with different outcomes. Complete unrelated contracts,
rename the pilot, change ships and reload. Check that decisions persist and rewards stay unique.

#### Calibration run · 2026-12-29

In the [same lab career](../playtesting/README.md#story-and-missions-laboratory),
the decision changes a later briefing and the departure required to transmit.
Both endings pay 350 CR once. Neither changes faction reputation.

| Saved decision                                                        | Contact response                                                 | Assisted target        |
| --------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------- |
| [Open broadcast](../verification/milestone-14/public-consequence.png) | Pip uses the survey feed to prefill the recorder for Wind shear. | 5% throttle and 10 m/s |
| [Station only](../verification/milestone-14/private-consequence.png)  | Socket shares a private uplink for Relay check.                  | 6% throttle and 12 m/s |

The [browser replay](../../scripts/playtestStory.mjs) completed the two routes at
1366×720 and 1060×720. After reload each journal showed only the earned consequence,
the original transcript and a single payment. A separate walk-in run checked the
ordinary Socket briefing and abandonment. Two additional Chromium checks used
staged calibration receipts at the cast rehearsal starts. They opened both personal
briefings in person and confirmed the assisted objectives after acceptance.

[Career tests](../../tests/story.test.ts) settled 17 survey contracts per route
with simulated visits, renamed the pilot, switched to a Mule and reloaded twice.
Decisions, transcripts and access survived eviction from the 16-entry ledger
and turnover of the 12-entry contract history. Tests also checked both flight
thresholds, blocked replies, concealed contacts and a second beat offering an
already earned entitlement. The trial stays in tab storage. Main and multiplayer
have no campaign offers.

### 14.7 — Open-world activities

**Deliverable.** Support optional offers outside the main story using the same mission rules.
Give each activity explicit availability, completion, replay and reward policies.

Keep opportunities deterministic and sparse. Offer one nearby unsolicited encounter at a time,
outside jumps, active combat, final approach and current jobs. Let players dismiss it.
Accepted activities use the authored job slot. Keep repeatable jobs available through Contracts.

**Exit gate.** Ignore, decline, accept, abandon and revisit optional offers. Verify uninterrupted
travel, bounded radio traffic, fair restarts and no duplicate rewards or blocked story progress.

#### Carrier noise · 2026-12-29

[Carrier noise](../playtesting/README.md#carrier-noise) is a disposable solo
activity. The [card](../../src/engine/fleet/story/activities.ts) defines the
station, radio entry, flight sample, transmission and one-time payment. The
compiler rejects a chapter that depends on its result. Repeatable work remains
on the Contracts board.

| Event                                                              | Result                                                                                                                                                                     |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fly manually within 30 km of Solara Orbital                        | After five clear seconds, Socket makes [one call](../verification/milestone-14/activity-signal.png). The nearest eligible station wins, with schedule order breaking ties. |
| Ignore for 15 seconds or decline                                   | Flight continues. The job slot stays free. Review the signal in range without another hail.                                                                                |
| Accept and abandon                                                 | No payment. The pilot can take a fresh sample on a new attempt.                                                                                                            |
| Reach 18% throttle and 40 m/s in Solara, then confirm transmission | One [260 CR receipt](../verification/milestone-14/activity-receipt.png) and a replayable transcript.                                                                       |

[Tests](../../tests/storyActivities.test.ts) at 30, 60 and 144 simulated FPS
observed one unsolicited call. They also checked competing stations, final
approach, active combat, maps, pauses, jump alignment, pending dialogue, job
conflicts, invalid range, abandonment and duplicate settlement. A session
allows at most one unsolicited call per minute. Saved discoveries prevent
the same job from calling again on reload.

The [activity replay](../../scripts/playStoryActivities.mjs) used local Chromium
at 1060×720. It ignored the call, reviewed and declined, accepted and abandoned,
then retried. It resumed the saved sample, transmitted and reloaded to verify
the receipt. The same pilot then accepted Chart the relay, jumped to Vesper
and claimed the ordinary contract. The story record stayed unchanged.
In another browser run, the pilot plotted Solara Orbital while Socket was
calling, landed in Hangar 1 and started Calibration run with no activity
attempt or payment. The isolated two-player operations replay also completed
the Daybreak contract and medical evacuation.

The production build and 3,046 tests passed. Repository-wide lint still
reports the same 18 formatting and import-order errors as the 14.6 baseline.
The files changed for this phase passed scoped checks.

All eight phases have laboratory examples. The release checklist below still
covers broader campaign editing, offline Main playthroughs, profiling and
first-time player observation. No campaign offer ships in Main yet.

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

### Cinematic Laboratory

The [development workspace](../playtesting/mission-production.md#cinematic-laboratory)
uses the live director's data format. [Last Contact](#last-contact--2026-12-28) verifies the editing round trip.

- Open a shot in the live viewport, place a camera, capture its lens and target, position
  actors and props, preview animation layers and compare framing with the reference board.
- Edit, move and trim clips across synchronized tracks. Display markers, waveforms and
  subtitle timing. Scrub, loop, step, audition audio and preview the gameplay handoff.
  Rebuild physics from a known start when seeking. Suppress one-shot effects during
  scrubbing and keep preview writes out of mission saves.
- Validate and export versioned scene data, reopen it and reproduce the same key frames.
  Report missing bindings, resource use, frame time and asset stalls per shot. Compare
  lower graphics settings and reduced motion. Keep editor code out of the Main bundle.

## Release criteria

- [ ] Pass [shared simulation integration](#shared-simulation-integration) and link the
  paired mission and free-roam results. Laboratory phase completion alone cannot clear release.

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
- [ ] Extend the [foundation replay](../playtesting/README.md#story-and-missions-laboratory)
  in `npm run verify:story` with discovery, cinematics, campaign, activities and performance
  checks. Use regular UI actions and keyboard input. Save screenshots, transcripts, objective
  traces and timings without secrets.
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
