# Milestone 14 — Story & Missions

**Status — Proposed implementation plan**

**Builds on [Milestone 13 — Characters & On-Foot Exploration](milestone-13.md).**
Use the physical player, animated NPCs, walkable locations, parked ships and validated
interactions from that milestone. Build on the [13.9 framework](milestone-13.9.md#handoff-to-milestone-14).
Write and revise the campaign dialogue here, choose the cast and produce the final audio.
The sample lines and temporary voices from 13.9 can all change. See the [proposed roadmap](milestone-13.md#proposed-roadmap).

A pilot sees Pip's marker at Port Helios, lands, walks over to him and hears his pitch.
An hour later, a recording made eighteen years ago addresses that pilot by callsign.
In between, the player should have learned why Pip lies, how Miso knows everyone on the
night shift, and why Juniper still listens to a dead frequency.

[Edit the campaign](#editing-the-campaign) · [Storyline](#campaign) · [Chapter I schedule](#chapter-i-schedule) · [Mission cards](#mission-cards) · [Implementation phases](#implementation-phases) · [Test Realm](#story--missions-laboratory) · [Release criteria](#release-criteria)

## What ships

- **Chapter I, A Small Favor.** Seven authored missions in Solara and Vesper, four principal
  characters, three cinematic sets and one decision with consequences the player can fly.
  Target 60–90 minutes for a first playthrough, excluding free exploration and retries.
- **An open world between jobs.** The player can ignore a call, inspect several leads, take
  a contract between missions or leave the story for another system. No compulsory opening
  cutscene, rank grind, ship purchase or prior Daybreak victory.
- **Reusable storytelling tools.** Map contacts, a journal, radio dialogue, choices, staged
  3D scenes, objective tracking, recovery and an isolated authoring and replay laboratory.
  Prove the whole path with Pip before producing the rest of the cast.
- **A small set of optional activities.** One personal favor, one unexpected encounter and
  one repeatable flight challenge in 14.7. These sit outside the chapter timing target.

**Proposed release boundary.** Start with solo Main and a disposable development Test Realm.
Keep multiplayer contracts, trade, squadrons, wing pilots and Daybreak working under protocol 34.
Shared campaign progress, co-op cutscenes, a persistent online economy affected by story choices,
Chapters II–V and modeling all 36 characters are later projects. Keep the chapter playable
with the walking, boarding and conversation tools from Milestone 13. It requires neither
open-space EVA nor ground combat.

The route below is the first proposed arrangement. Keep the chapter editable throughout
production. Places and leads in story prose describe this arrangement.
Use the schedule to decide when and where a mission can start.

## Editing the campaign

**Start with the [chapter schedule](#chapter-i-schedule).** Each row answers four questions.
What needs to happen in the story? Which mission delivers it? When can it start? Where does
it take place? Keep those decisions separate from the [mission cards](#mission-cards), which
describe what the pilot actually does.

| To change…                            | Edit here                                                                  | Leave intact                                          |
| ------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------- |
| Suggested order                       | Move the schedule row up or down.                                          | Availability and saved progress                       |
| Playable chronology                   | Change the row’s **Requires** field.                                       | Mission IDs, steps and locations                      |
| Where a mission starts or ends        | Change the relevant site in **Placement**.                                 | Other missions using the old site                     |
| Which mission tells part of the story | Point the row at a different mission card that supplies the same result.   | Later rows, completed story events and earned rewards |
| Who offers a mission                  | Change **Contact** and review the new speaker’s lines, portrait and scene. | Location and order                                    |
| The flight, choices or reward         | Edit the mission card and its content revision.                            | Chapter order unless the story result changes         |

### How the schedule works

- A **beat** is a lasting story event, such as `grid-restored`. A **mission** is a playable
  way to reach that event, such as `blackout`. Give each its own unique, permanent key.
  Titles, chapter numbers, row positions, actors and ports can all change. Never derive a key
  from them at load time. Moving a row to another chapter preserves both keys.
- **Requires** lists completed beats. A dash means available from the start. Commas mean all
  listed beats must be complete. Rows sharing a prerequisite can open together. Row order
  only breaks ties in suggestions and the journal. Players can pick any available lead.
- **Result** states what every successful version must deliver. Check later dialogue, scenes
  and objectives against that result. The manifest has one value, `filed` or `protected`.
  Both complete the same beat. Use conditional dialogue for details that might be unknown
  when two leads can be played in either order.
- **Placement** binds a mission's local roles to the [site catalogue](#site-catalogue).
  `start` is the meeting point. A return to `start` follows a move automatically. Give a
  separate role to any destination that should stay put. Markers, pickup, handover, retry,
  scene selection and route text all resolve the same bindings.
- **Chapter completion** names the required final beat explicitly. A new row below the finale
  does not extend the chapter by accident. Optional activities have their own offers and
  never gate the ending. A mission publishes its result on settlement. The schedule then
  derives all newly available offers. Never have a debrief launch a hardcoded successor.

### Common edits

These are independent examples against the current schedule. They leave the proposed route
below unchanged.

**Change the order or swap two missions.** To recommend Pip before Socket, move the
`signal-copied` row above `drive-cleared`. To require that order, change the dependencies
as follows. To reverse it, swap which lead needs the other. To restore free choice, let both
require only `clinic-supplied`.

| Beat            | Current requirements             | Pip must go first |
| --------------- | -------------------------------- | ----------------- |
| `signal-copied` | `clinic-supplied`                | `clinic-supplied` |
| `drive-cleared` | `clinic-supplied`                | `signal-copied`   |
| `grid-restored` | `drive-cleared`, `signal-copied` | Unchanged         |

**Move a mission.** To relocate Socket's workshop, change `start=helios` to `start=haven`
on the Warranty Void row. The return and recovery point move with it. Keep
`course=silver-run`. Check the workshop set, travel time and takeoff clearance. To move only
the pickup in Blackout, edit `pickup` on that row instead. Never repoint the shared
`helios` site to move one marker.

**Insert a mission.** Suppose Juniper needs a replacement receiver before she can trace the
pulse. Add a card for `spare-parts`, then insert this row and change `source-located` to
require `receiver-ready`. No other card needs a new ID.

| Beat             | Mission       | Requires        | Contact | Placement                    | Result                         |
| ---------------- | ------------- | --------------- | ------- | ---------------------------- | ------------------------------ |
| `receiver-ready` | `spare-parts` | `grid-restored` | Socket  | start=helios, pickup=orbital | Juniper has a working receiver |

For an optional favor, add it to [activities](#147--open-world-activities) with the same
entry requirement and leave `source-located` alone. To append a new finale, require the
previous final beat and update the chapter completion rule.

**Replace a mission.** Swap `warranty-void` for a new card, `bench-test`, on the
`drive-cleared` row. A bench test can rule out engine trouble and identify the same frequency.
Remove the unused course role. Keep Blackout's requirements. Decide explicitly whether the
new card also awards the engine allowance. Keep previously awarded allowances redeemable.
The retired card can stay in the library without appearing on the map.

**Remove a mission.** If the story event is still needed, replace its mission or move the
evidence into another debrief. If the event itself goes away, remove its row and update every
consumer. For example, cutting `drive-cleared` leaves `grid-restored` requiring only
`signal-copied`. Let the copied signal identify the frequency, revise Socket's lines and
give River Time a new prerequisite. Review active saves before retiring the card. Never
silently treat a missing prerequisite as completed.

### Copy a mission card

Add the following block under [Mission cards](#mission-cards). Link the new title from the
schedule and bind every location role it uses. Keep the key stable if the title changes.

```markdown
#### Mission title

`permanent-key` · minimum–maximum minutes · amount CR

**Opening.** Who needs help, what do they want and what can the pilot decline?

1. At `start`, interact with the contact or terminal and check entry requirements.
2. Describe the flight objective, its site role and what proves success.
3. Describe each possible outcome, including the evidence and rewards it supplies.

**Recovery and proof.** Name each checkpoint, what survives a retry, what gets cleaned up
and how to test the outcome.
```

### Before publishing an edit

1. Trace the graph from each opening through every choice to the required ending. Review
   newly simultaneous offers, locations, evidence, calls, optional unlocks and rewards.
2. Check the route in the [laboratory](#story--missions-laboratory) with a new career and
   saves from before, during and after the changed mission. Use the
   [revision rules](#revising-a-live-campaign) for released content.
3. Refresh the pacing estimate, base pay, affected scene directions and test cases. Keep
   unrelated cards and their checkpoints untouched.

## Campaign

### Tone and cast

Play the stakes straight. Let the humor come from how individuals handle pressure. A courier
who jokes through a customs check can become very quiet when a clinic stops answering.
Show the cost of a failed shipment through someone the player has met.

| Lead                               | What the pilot sees first                      | What drives the character                                              | How to write and animate them                                                                       |
| ---------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Pip · Chihuahua courier            | A late delivery and a ridiculous excuse        | He keeps promising help to people the ports turn away                  | Fast corrections, expressive ears, a laugh that stops when someone asks for a name                  |
| Socket · wire fox terrier mechanic | A workbench full of questionable prototypes    | He wants pilots to come back alive, especially when his work is aboard | Listens to machinery mid-sentence, talks with his hands, gives short precise emergency instructions |
| Miso · relief shuttle pilot        | A cat who remembers the dispatcher’s tea order | She wants a clinic to stay open without signing away its independence  | Knows crews by name, gives the player room to answer, deflects praise                               |
| Juniper · barn owl relay keeper    | A friendly voice on the night watch            | She has been keeping a missing crew’s channel open for eighteen years  | Patient pauses, small head turns, always reads a timestamp twice                                    |

Use the [character library](../../public/assets/characters/README.md) as the casting reference.
Species, occupation and allegiance are independent. The player is a mostly silent physical
character with the appearance chosen in Milestone 13. Show their outfit, silhouette and gestures
in shots alongside the cast. Keep player identity separate from each named NPC, including for
legacy pilots whose radio portrait matches a speaker. Use the saved callsign, distinct from
the ship name. Keep animated portraits for radio, remote calls and accessible fallback.

### Five-chapter arc

| Chapter                       | Dramatic question and playable events                                                                                                                                                                                                                | What carries forward                                                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **I · A Small Favor**         | Why is a shipment marked delivered before it leaves the pad? Run medicine, trace a faulty signal, bring Port Helios through a blackout and recover a recorder near Mote.                                                                             | Who received Pip's manifest, the clinic's account of the outage and a recording addressed to the pilot                             |
| **II · The Price of Freedom** | Who profits when independent ports fail? Silt offers lucrative work. Regent offers relief in exchange for dock rights. Gaunt impounds aid ships. Follow convoy records and decide the fate of a shipment of power equipment in **Hostile Takeover**. | Ports that trust the player, evidence against the brokers, access to corporate or independent routes                               |
| **III · Dead Air**            | What explains the incidents that predate the scheme? Investigate silent ships and arrivals logged before departure. General Voss asks for help defending **Daybreak**. Follow the surviving crews through recovery with Patch.                       | Witnesses, rescued pilots and a set of inconsistent transit records. Preserve the existing standalone battle and rescue contracts. |
| **IV · Beyond the Chart**     | Who should see the route hidden in those records? Reconstruct a missing destination with Juniper and Kite, cross disputed space and decide which former rivals to bring along.                                                                       | The expedition roster, competing claims to the discovery and who has a copy of the route                                           |
| **V · Event Horizon**         | Who gets to use what lies beyond the network? Fly a final expedition whose support, rescue options and ending depend on prior alliances.                                                                                                             | A playable aftermath with changed contacts and access. Leave the physical explanation open until the later chapters are written.   |

The corporate plot and the signal mystery have separate evidence trails. Chapter I establishes
deliberate interference with local infrastructure. It never proves who caused the older anomaly.
Let the player solve a real problem before opening a larger one.

## Chapter I — A Small Favor

### Chapter I schedule

**Chapter key** `small-favor` · **Complete when** `recording-recovered` settles.

| Beat                  | Mission                                              | Requires                         | Contact | Placement                                                   | Result                                            |
| --------------------- | ---------------------------------------------------- | -------------------------------- | ------- | ----------------------------------------------------------- | ------------------------------------------------- |
| `manifest-resolved`   | [Five Minutes Late](#five-minutes-late)              | —                                | Pip     | start=helios, desk=orbital                                  | Medicine released and manifest choice recorded    |
| `clinic-supplied`     | [The Night Shift](#the-night-shift)                  | `manifest-resolved`              | Miso    | start=orbital, clinic=helios                                | Clinic supplied and duplicate clearance confirmed |
| `drive-cleared`       | [Warranty Void](#warranty-void)                      | `clinic-supplied`                | Socket  | start=helios, course=silver-run                             | Engine ruled out and second frequency identified  |
| `signal-copied`       | [Two Ships, One Clearance](#two-ships-one-clearance) | `clinic-supplied`                | Pip     | start=helios, intercept=pelagos-orbit                       | Command to cut city power recovered               |
| `grid-restored`       | [Blackout](#blackout)                                | `drive-cleared`, `signal-copied` | Miso    | start=helios, pickup=haven                                  | Power restored and concession evidence logged     |
| `source-located`      | [Keep the Channel Open](#keep-the-channel-open)      | `grid-restored`                  | Juniper | start=helios, sample=vesper-signal, relay=rime, source=mote | Reference signals matched and source identified   |
| `recording-recovered` | [The Last Transmission](#the-last-transmission)      | `source-located`                 | Juniper | start=rime, wreck=mote                                      | Recording archived with the pilot's callsign      |

In this version, Pip waits indefinitely. Give a fresh pilot above Pelagos one dismissible
invitation. Returning pilots can plot the same contact from anywhere. After the clinic delivery,
let the player pick either lead at Helios. The second debrief acknowledges the first result.
The player can then take Blackout.

**Current estimate** — 60–90 minutes and 9,900 CR in base pay. Sum the required cards once
per valid path. Compare with [contract rewards](../operations.md#contracts) and ship prices.
Exclude optional jobs, allowances, combat earnings and service costs.

### Site catalogue

Use one entry for each place. The alias selects the system, chart target and, when needed,
the exact station. At a walkable site, resolve a local interaction anchor for each role
and contact. Bind it to a reachable room, work area or terminal from Milestone 13. A flight site also needs a validated volume or course in its local frame.
The last two entries are proposed encounter areas to author during implementation.

| Alias           | Place          | System | Chart target         | Station or flight use                            |
| --------------- | -------------- | ------ | -------------------- | ------------------------------------------------ |
| `helios`        | Port Helios    | Solara | `pelagos-capital-0`  | `pelagos-capital-0-spaceport`                    |
| `orbital`       | Solara Orbital | Solara | `solara-orbital`     | `solara-orbital`                                 |
| `haven`         | Pelagos Haven  | Solara | `pelagos-regional-2` | `pelagos-regional-2-spaceport`                   |
| `rime`          | Rime Survey    | Vesper | `rime-regional-0`    | `rime-regional-0-spaceport`                      |
| `silver-run`    | Silver Run     | Solara | `pelagos-silver-run` | Body-local gate course                           |
| `mote`          | Mote           | Vesper | `mote`               | Wreck and listening volumes                      |
| `pelagos-orbit` | Above Pelagos  | Solara | `pelagos`            | Clear intercept and escape volumes               |
| `vesper-signal` | Near Nacre     | Vesper | `nacre`              | Sample volume outside the rings and arrival lane |

### From a marker to a meeting

Plot a compatible pad, land and disembark. The selected marker now guides the pilot through
doors and corridors to a person or device. Meeting, pickup, decision and debrief steps require
an explicit, validated on-foot interaction. Boarding and takeoff remain separate actions.
Keep the same route when the player walks away. A chart selection, a landing or walking into
range alone cannot accept a job. Offer another compatible berth if there is no walkable path.

| Current card             | Physical interaction and staging                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Five Minutes Late        | Walk up to Pip beside the cargo crate. At the destination, approach Miso at the customs desk and inspect the receipt.                            |
| The Night Shift          | Accept the consignment at Miso's counter. Walk to the clinic receiving desk after landing.                                                       |
| Warranty Void            | Find Socket at the engine stand, examine the diagnostic and return to him for the result.                                                        |
| Two Ships, One Clearance | Play the calls with Pip at a listening console. Bring the copy back to the same work area.                                                       |
| Blackout                 | Speak to Miso, collect the unit at the supplier's terminal and deliver it to the emergency panel. Keep an accessible path under safety lighting. |
| Keep the Channel Open    | Walk to the relay terminal for a remote portrait call. At the destination walk into the communications room to meet Juniper in person.           |
| The Last Transmission    | Join Juniper beside her paper log. Scan the wreck from the ship, then return to her receiver for playback.                                       |

Use the same anchor definitions for the last few metres of guidance, character schedules,
interaction checks, scene staging and retry. A port change must resolve all required anchors
or produce a validation error. Give each named NPC a single physical presence. Use a remote
call or an authored handoff if a pilot would otherwise appear simultaneously as crew and host.

### Mission cards

Each card stands on its own. Its position on this page has no gameplay effect. Use role
names for operational directions and checkpoint locations. Local names in dialogue and scene
descriptions should reflect the resolved site. Check recorded lines when moving a scene.

#### Five Minutes Late

`five-minutes-late` · 8–12 minutes · 2,500 CR

> **Pip** — “How long does it take you to get to orbit? Give me the optimistic number.”

**Opening.** In the hangar at `start`, Pip tries to slide a crate behind his back. The player's
ship is visible through the bay. A customs label prints before he has even requested clearance.
The label names the station bound to `desk`. Inspect the label, ask about payment or walk away.

1. Speak to Pip at `start` with the ship secured and one tonne free. Seal the crate to the active ship. Show its
   destination, mass and return policy before the player commits.
2. Take off. After clearing the port, a patrol hails the ship about a duplicate delivery.
   Pip admits the crate contains diverted antivirals. Fly through the marked inspection corridor
   or take the longer bypass around it. Give the player time to change course. No forced menu
   or weapons tutorial during ascent.
3. At `desk`, Miso shows the signed receipt for this very crate, timestamped five
   minutes before departure. Decide what to do with the shipping record at the desk.

| Choice                  | Immediate result                                                                               | Later payoff                                                                                              |
| ----------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| **File the original**   | Customs gets Pip's name and releases the medicine to Miso on a medical waiver. Pip goes quiet. | An official tracking beacon gives a direct intercept. Dispatch can identify the blackout relay.           |
| **Protect the courier** | Miso signs for the medicine and retains a redacted copy. Pip shares a private frequency.       | Follow Pip's hidden listening posts. His contacts identify the relay and call out the emergency approach. |

Show both stakes before confirmation. The flight path changes the patrol's dialogue, while the
desk choice alone determines the lasting branch. Both outcomes release the medicine.
Atomically consume the crate, record the choice and pay. Refresh available contacts.

**Recovery and proof.** Checkpoint the pickup and arrival. A lost crate requires a replacement
at `start` after recovery. Circling the station, landing elsewhere and reloading the decision
cannot pay. Confirm the choice survives relaunch and appears in the journal.

#### The Night Shift

`the-night-shift` · 7–10 minutes · 1,000 CR

**Opening.** At the station counter Miso puts a second cup of tea within reach of an absent
dispatcher. The clinic needs the medicine. The dispatcher's shuttle has gone silent.

1. At `start`, take custody of the released one-tonne consignment. On departure, pick up a weak transponder
   near Pelagos. Let Miso teach signal acquisition through range, relative speed and a short
   continuous lock. Show progress and a readable out-of-range reason.
2. Find the relief shuttle and fly alongside it through a bounded approach segment. Miso
   guides its pilot over radio. The shuttle waits or circles if separated, resumes on regroup
   and peels away before the pad corridor. Keep the final landing lane free.
3. Land at `clinic` and bring the medicine to the receiving desk. The dispatcher recognizes two arrivals under
   the same clearance. Miso introduces Socket and asks the player to hear Pip out.

**Recovery and proof.** Resume from pickup or confirmed rendezvous. Rebuild a safe rendezvous
after interruption. Destruction resets the affected leg, with replacement medicine available
at `start`. A failed formation hold can be flown again. Check both debrief leads in
both manifest branches. If Miso is already hired, keep her contract and represent her once
on comms during the staged escort.

#### Warranty Void

`warranty-void` · 8–12 minutes · 800 CR

> **Socket** — “Good news. I know exactly which bolt that was.”

**Opening.** Socket climbs onto a crate to reach an engine panel in the workshop at `start`.
He suspects a drive fault duplicated the flight record. He fits a temporary diagnostic unit.

1. Fly a low pass through three ordered gates on `course`. Use body-local gates above
   safe terrain and liquid clearance. Preview the course, mark the next gate, allow missed
   gates to be reacquired and give slower hulls a viable speed band.
2. Climb clear of terrain, reach the test envelope and apply normal boost. The experimental
   unit trips its thermal cutoff. Socket calls for a throttle reduction and a return to base.
   Measure the response from actual ship state. The unit shuts itself off if ignored.
3. Walk back to Socket after landing at `start`. The diagnostic trace shows a second position report on a different carrier
   frequency. The engine is innocent. Socket offers a one-use 400 CR allowance toward an M11
   Sprint Engine at a compatible shipyard, in addition to the base pay. If the command has
   been recovered, Socket matches the frequency to the command in the recording.

**Recovery and proof.** Save the completed gate sequence and test result. Repeat only an
unfinished segment. Remove the diagnostic on every exit. The fault belongs to the unit, with
no fabricated hull warnings, changes to the pilot's installed parts or forced loss of control.
Redeem the allowance through the ordinary purchase and fit checks, once per career. Verify
that an incompatible fit or a failed purchase leaves it intact.

#### Two Ships, One Clearance

`two-ships-one-clearance` · 8–12 minutes · 1,400 CR

**Opening.** Pip plays two recordings of the same approach call. In one he can hear himself
laughing. He remembers being alone. A false transponder is moving through `intercept`.

1. Follow the **filed** branch's customs beacon to an intercept point, or fly the **protected**
   branch's two listening posts and triangulate the target. Give the longer route a quieter
   approach. Both reveal the same decoy craft in open space.
2. Track the decoy until its broadcast is copied. A hostile escort moves to intercept. Fight
   the escort in Combat or break contact through a marked escape corridor after the copy.
   If the decoy is destroyed early, recover the data from a dropped recorder.
3. Return to Pip at `start`. The signal contained a remote command addressed to the city's
   power distribution network. If the second frequency is known, Socket matches the frequency immediately.

**Recovery and proof.** Save the branch and confirmed copy. Recreate an unfinished encounter
from a clear approach with a fresh attempt ID. One escort and one decoy suffice. Never clear an
unrelated patrol to make room. Wait with an explanation if combat space is occupied. Validate
both routes, both solutions, premature destruction, retreat and re-entry. No unrelated kill
or practice target grants the copy.

#### Blackout

`blackout` · 9–13 minutes · 1,500 CR

**Opening.** Miso needs a switching unit. In the hangar at `start`, the lights dip twice.
Socket recognizes the interval from the signal.

1. Fly to `pickup` and collect the sealed one-tonne switching unit at the terminal. Check capacity before
   departure from `start` and again at pickup. Save the pickup before triggering the outage.
2. During the return approach, cut ordinary city lighting in stages. Keep emergency lights,
   landing guidance, collision, pad leases and the real weather intact. Dispatch or Pip's
   contacts identify the compromised relay based on the manifest choice. Fly past it to isolate its signal.
3. Land at `start`. If the relay was missed, offer ground isolation at the panel with a longer
   crew exchange. Deliver the unit. Restore circuits in sequence and let the player watch
   the city come back. In daylight, show power state through the instruments and radio.
4. Miso finds an instruction to cut power just before an emergency concession offer was sent.
   Juniper interrupts. She has heard the same timing pattern on an old distress channel.

**Recovery and proof.** Resume a loaded return with the correct circuit state. Abandonment,
loss or departure suspends the local outage and clears temporary overrides. Restore it only on
the relevant live leg. Test day, night, storm, missed flyby and occupied pads. Never advance
the sun or require the pilot to wait for darkness. The lab supplies the dramatic night start.

#### Keep the Channel Open

`keep-the-channel-open` · 8–12 minutes · 900 CR

**Opening.** At the `start` terminal Juniper answers from `relay`. She sets a mechanical
timer beside her receiver and asks the player to listen through the silence.

1. Record a local reference pulse outside the approach to `start`. Give the signal a visible
   waveform and text equivalent. Keep a copy in the journal.
2. Plot the system containing `sample` through the galaxy chart. Use the existing departure clearance,
   preparation, masked transit and arrival flow. No mission-specific jump shortcut.
3. Record the matching pulse at `sample`, clear of rings and the arrival lane. Compare
   the records, then land at `relay` for the first in-person meeting with Juniper. The source
   resolves to the wreck site. Show its coordinates from `source`.

**Recovery and proof.** Save the reference, committed destination and second sample separately.
An aborted or rejected jump gives no arrival credit. After a successful crossing, reload in
Vesper without requiring another jump. An older visit to Vesper cannot satisfy this leg. Test
a detour, a blocked lane, failed preparation and late destination readiness.

#### The Last Transmission

`the-last-transmission` · 12–19 minutes · 1,800 CR

**Opening.** In the communications room at `start`, Juniper opens a paper log. Every night for
eighteen years she has written the missing ship's name beside an empty timestamp.

1. Fly to `wreck`. Triangulate the source from two separated listening volumes. Reduce radio
   chatter and music. Give the pilot a quiet stretch of uninterrupted flight.
2. Approach the wreck, match its relative speed and hold a close scan to recover a digital
   copy of the recorder. Use a collision-checked, body-relative wreck site. Frame it against
   the dark limb where possible. Keep a readable silhouette under other lighting.
3. Return to `start`. Juniper verifies the date, threads the recording through a receiver
   and hears the player's saved callsign. On the second playback the receiver is unplugged.
   The same call comes through the ship's radio.

> **Recording** — “[Callsign], if you can hear this, keep the channel open.”

**Recovery and proof.** Save each bearing and the recorder. No combat wave, hard timer or
mandatory darkness. Capture the callsign once at recorder recovery, render it as plain text
and use a naturally timed gap in recorded audio for variable names. Replays retain the original
name after a pilot rename. Skipping the scene still logs the transcript and settles the beat
exactly once. Return control at `start` with free flight, contracts and optional leads
available. Do not display a destination for an unwritten Chapter II.

## Implementation phases

Keep each phase playable in development. Ship a complete chapter to Main after the story,
consequences and recovery gates pass. Introduce the optional activities separately. Start art
tests while the mission runtime is under development. The first dependency for full production
is an end-to-end flight of Five Minutes Late with a real save, a talking portrait and one finished 3D scene.

### 14.0 — Mission foundation

**Deliverable.** A content author can define Five Minutes Late, run each outcome in a pure test, save at a
checkpoint and finish exactly once. Add the Story & Missions Laboratory and a minimal Helios
start at this stage.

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

During planning, edit the schedule, sites and cards in this document. During implementation,
give each field one owner under `src/engine/fleet/story/`. The examples below are proposed
paths. Keep them JSON-serializable and validate them with strict types and runtime schemas.
Generate a readable route and balance report from those files so the Markdown schedule can
be refreshed without maintaining a second set of game rules.

| Proposed content                      | Owns                                                                                                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chapters/small-favor.ts`             | Chapter key, revision, ordered schedule rows and completion requirement                                                                                        |
| `sites.ts`                            | Aliases for existing catalogue IDs and authored spatial references, resolved in the selected realm                                                             |
| `missions/warranty-void.ts` and peers | One card per file with local steps, expected roles and outcomes. Discover available cards at build time by stable key. Only scheduled entries can offer a job. |
| `activities.ts`                       | Optional offers, unlock conditions, placement and replay policy using the same card format                                                                     |

For example, the following schedule row places an existing card. Moving the workshop requires
editing just the `start` value. No edits to navigation, saves, the step sequence or unrelated
cards should be needed for a compatible location change before release.

```json
{
  "beat": "drive-cleared",
  "mission": "warranty-void",
  "requires": ["clinic-supplied"],
  "contact": "socket",
  "placement": { "start": "helios", "course": "silver-run" },
  "result": ["engineRuledOut", "frequencyIdentified"]
}
```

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

For Warranty Void, the local sequence is `brief(start) → gates(course) → boost-test →
return(start) → settle`. A card can require evidence from prior events, such as the manifest
choice, without knowing which mission supplied it. Declare required and optional facts separately.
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
path and an attainable ending. Flag mismatched handoffs, such as pointing Juniper's discovery
and the wreck scan at different moons. Include the affected beat, field and reason in each
diagnostic. List downstream contacts, activities and saved checkpoints affected by the edit.
Keep an invalid development schedule isolated from Main.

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
For example, a pilot halfway through Warranty Void may finish the old test after Bench Test
ships. A pilot who already finished it keeps Socket's allowance. A new pilot sees Bench Test.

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
ledger eviction, cargo limits, loss, pause, abort, detour and resume. A scripted run of Five Minutes Late
produces the same receipts given the same input facts at different render rates.

### 14.1 — Mission discovery and journal

**Deliverable.** Navigate from any system to the correct character and start a briefing
without opening the contracts board.

- Build a shared contact read model for Galaxy, Local and Planet. Aggregate counts on distant
  systems, expand contacts at a body or station, and resolve co-located characters with a
  keyboard-accessible list. Keep the active objective first. Show a character's unique
  monogram or personal emblem, name and static portrait on selection. Resolve repeated
  initials explicitly, for example Pip and Patch.
- Use amber for story, phosphor green for personal favors, blue for activities, a white
  question mark for unknown signals and a hollow emblem for known unavailable contacts.
  Add shape, text and a legend so color is optional. Hide spoilers and future chapter pins.
- The contact card shows a pitch, location, expected pay, load and blockers. **Set course**
  uses the existing chart destination, autopilot and clearance flow. Keep route revisions
  across map tabs. **X** clears the target without abandoning the mission. Show the selected
  marker in flight with occlusion, bounded edge guidance and logical-space range.
- Preserve direct **Tab** takeoff when seated. Show the Milestone 13 disembark action.
  Hand off to pedestrian guidance after exit. Near Pip, the shared interaction prompt offers
  **Talk to Pip**. Recheck availability, range, line of sight and actor identity on activation.
  A pilot who walks in without tracking the marker gets the same offer. The journal provides
  directions and history. It cannot start a physical conversation remotely.
- Add **Story** under Operations with active objective, checkpoint, replayable transcript,
  known people, past decisions, receipts and a confirmed **Abandon** action. Keep Contracts
  available. Opening the chart continues flight with manual input released.

Use the [site catalogue](#site-catalogue) for both the plotted target and berth check.

**Exit gate.** Plot Helios with keyboard or pointer, land and walk to Pip using the keyboard.
Test two leads on one pad, a wrong port, a busy pad, a blocked lane, map focus, cancel,
immediate departure and return. Verify marker legibility in both flight cameras and a smaller
desktop window. No story bundle may load ahead of the unsupported-device notice.

### 14.2 — Dialogue and radio

**Deliverable.** Play Five Minutes Late with in-world conversation, subtitled radio portraits
and both choices before adding directed camera shots. Give local characters matching speech,
gaze and reactions. Preserve captions and portraits if cinematic media fails.

1. Extend the [13.9 dialogue files](milestone-13.9.md) with mission nodes, next steps,
   choices and availability conditions. Preserve line IDs, speakers, moods and optional audio cues.
   Keep effects behind validated mission transitions.
   Author a short route through each briefing plus optional questions. Reject missing choices,
   invalid moods and unanswered required branches.
2. Reuse the [36 profiles and their WebPs](../../public/assets/characters/README.md) through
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

**Deliverable.** Reuse the player, Pip, Socket, rigs and room kit from Milestone 13. Complete
Miso and Juniper with the same [asset pipeline](../asset-pipeline.md). Approve a speaking
close-up and an interaction with the crate before producing the remaining performances.

- Match Miso's markings and Juniper's head turns, feather groups and articulated beak to
  their portrait references. Follow the [species anatomy rules](milestone-13.md#anatomy-and-silhouette-study)
  for every animal. Stage natural paw, beak or talon contact with props and controls.
  Verify independent facial motion, eyelines, body posture and seated or perched poses for
  the shortest and tallest supported player presets.
- Dress three walkable spaces. Equip the Helios hangar with a crate and engine stand, the
  station counter with customs and clinic variants, and the communications room with Juniper's
  log and receiver. Keep the original doors, collision shapes, NPC routes and ship clearances.
  Include enterable equivalents for every site in the chapter schedule, including Haven.
- Bind contact and camera anchors to room-local transforms. Test the actual route from each
  permitted landing pad. Keep required actors reachable and reserve a conversation space
  without blocking other occupants. Restore ordinary schedules on dismissal.
- Stream props and clips with their room and release them through the existing owners.
  Include the player, cast, parked ship and retained world in the heaviest scene measurement.

**Exit gate.** Reach all four leads on foot. Recognize them in silence and compare the
finished close-ups with their portraits. Verify a relocated workshop, an occupied interaction
point, mismatched player and NPC heights, and a return to the same ship.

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
- Open Five Minutes Late over the player's shoulder as they approach Pip. Cut wide to reveal
  him hiding the crate, insert the label and hold on his expression as he reads the timestamp.
  Return control beside the crate. Let the pilot walk back and board. Echo the timestamp in
  Miso's receipt scene and Juniper's final recording.

**Exit gate.** Watch, skip, pause, reload, fail a load and leave the realm during each shot.
The same decisions produce identical state with full scenes, stills or text. Check the first
walking frame, then reboard and verify chase and cockpit views, focus and sound.

### 14.5 — First chapter production

**Deliverable.** Complete the chapter in one playthrough with the starter Peregrine.
Produce the missions in groups so failures surface before later scenes depend on them.

| Production group        | Work                                                                                   | Acceptance before moving on                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| First delivery          | Finish both branches, terminal interaction, pickup, radio, orbit and debrief           | New pilot reaches Miso, exits and resumes with exactly one receipt. Review the finished scene before scaling up.         |
| Clinic escort           | Add signal hold and friendly escort using command-driven simulation                    | Recover from separation, land without blocking traffic and reveal both leads.                                            |
| Diagnosis and intercept | Add swept gates, diagnostic test, tagged encounter, recorder and escape                | Complete the pair in either order. Require both results before Blackout in the current schedule.                         |
| Grid outage             | Add a mission-scoped circuit override using existing city power and emergency lighting | Observe outage and recovery from flight, with no change to physical structures, emergency guidance or other settlements. |
| Signal and wreck        | Add the cross-system evidence chain, Mote wreck, callsign reveal and chapter close     | Fly the real Solara → Vesper route, replay the finale and resume free flight with a complete journal.                    |

For every mission, deliver a definition, dialogue and subtitle sheet, shot list, audio cues,
site validation, recovery table, automated success and failure cases, plus one continuous
browser replay. Record observed duration separately for travel, active objectives, dialogue
and retries. Shorten repetitive legs before adding timers. Test slower cargo ships as well as
the starter. Do not rely on an exact route that autopilot can bypass accidentally.

Use the existing bounded combat and station layers. Keep all ships, including escorts, ambient
traffic and hired wings, within the 42-ship ceiling. Clear only mission-owned actors on exit.
For Blackout, factor the reusable presentation behavior out of the capital drill. Drive the
production effect from validated mission state, keep the drill guarded and preserve the intact
city plan. Author the wreck as a stable prop with matching collision and clearance checks.

**Exit gate.** Reach the chapter’s completion beat without developer actions. Confirm both
branch-specific objectives and both investigation orders. No required step depends on the voice track, a particular time of day,
an unowned ship, a previous contract or a successful combat kill.

### 14.6 — Relationships and consequences

**Deliverable.** People remember what happened and change what the player can do.

- Keep one `manifest` choice with mutually exclusive values `filed` and `protected`. Derive
  dialogue and access from receipts. Store only facts that cannot be derived.
  Keep individual relationships independent of the three market reputations.
- Pip is guarded after a filing and shares a private frequency after protection. Play the
  different intercept route and different blackout guidance. Give both paths a route back to trust
  through a later favor. Miso remembers the medicine, Socket the test and Juniper the recorder.
- Show a short journal note after a visible consequence. Keep undiscovered outcomes hidden.
  Warranty Void grants the single-use allowance. Recovering the recorder preserves its playback.
  Persist both independently of the bounded contract history. A new playthrough in the lab
  can explore another outcome without changing Main.
- Defer faction-wide price changes, permanent city destruction, random revenge attacks and crew
  deaths until there are authored ways to recover. Keep the Chapter II concession offer as
  evidence in the journal.

**Exit gate.** Compare two saved careers at the intercept, during the outage and after the finale. Verify the
actual route, caller, journal entry and entitlement. Complete unrelated contracts, rename the
pilot, change ships, reload and verify that choices persist without repeating a reward.

### 14.7 — Open-world activities

**Deliverable.** Prove that contacts and objectives work outside the chapter sequence.

| Activity                     | Availability and play                                                                                                                                | Completion and replay                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Return Address** · Pip     | After `grid-restored`, deliver a personal apology to the night dispatcher. The letter differs with the manifest choice.                              | Restore Pip's willingness to talk or deepen an existing friendship. One outcome receipt, retain the original manifest choice. |
| **One More Voice** · Juniper | After `recording-recovered`, discover a white question mark near Rime. Identify a stranded survey pilot through two signal holds and guide recovery. | Add a named survivor to the log. Declining or leaving makes a later approach possible.                                        |
| **River Time** · Needle      | After `drive-cleared`, offer a portrait-led time trial along Silver Run. Use safe ordered gates, a visible start and finish and an explicit restart. | Keep the best valid active-tick time by course revision and hull. Award a first-finish badge once. No repeat credit farming.  |

Keep opportunities deterministic and sparse. Offer one nearby unsolicited encounter at a time,
outside jumps, active combat, final approach and current jobs. Let players dismiss it. An active
trial uses the authored job slot. Continue to expose the existing repeatable economy through
Contracts. Later candidates include Whiteout's weather flights, Crowbar's salvage, Patch's
medical calls and Voss's fleet operations.

**Exit gate.** Ignore, decline, accept, abandon and revisit each available activity. Verify
uninterrupted travel, bounded radio traffic, fair restarts, stable personal bests and no
duplicate reward or interference with Chapter I.

## Story & Missions Laboratory

Follow the [Test Realm workflow](../playtesting/README.md). Add a development-only, disposable
solo realm with the production Solara and Vesper definitions, stable targets and real travel
distances. Use ordinary flight, walking, interaction and fleet rules. Start a fresh
session for each scenario or reset. Keep all scenario progress in disposable storage.
Never write Main's last system, offline fleet, user choices or multiplayer credentials.

| Scenario family      | Authored starts and checks                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Schedule edits       | Alternate order, moved workshop, inserted receiver job, replacement and removal with old saves                                |
| First contact        | Fresh career above Pelagos, landed at Helios, wrong berth, blocked walkway, direct walk-up, full cargo, active board contract |
| Decisions            | Customs desk before confirmation, both settled saves, legacy portrait matching the speaker, interrupted dialogue              |
| Open leads           | Clinic supplied, only the diagnostic done, only the signal copied, both done in either order, hired Miso                      |
| Flight objectives    | Before escort regroup, missed Silver Run gate, thermal cutoff, each intercept, dropped recorder, escape                       |
| Grid failure         | Loaded return by day, night and storm, missed relay, unavailable pad, restored grid                                           |
| Crossing and mystery | Blocked departure, failed preparation, committed Vesper arrival, first bearing, close scan and final recording                |
| Scene review         | Every set, shot and line, reduced motion, no audio, missing model, interrupted load and rapid realm switching                 |
| Postgame             | Settled chapter, spent and unspent allowance, all three optional activities and expired encounter                             |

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

- [ ] Change only schedule data to reorder the investigations, move the workshop, insert a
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
  choices, recovery, cinematics, chapter, activities and performance in the playtesting guide.
  Use regular UI actions and keyboard input. Save screenshots, transcripts, objective traces
  and timings without secrets. This command is planned and is unavailable today.
- [ ] Cover the four combinations of manifest choice and investigation order. Run at least one full
  continuous playthrough for each choice in fresh offline Main browser contexts. Include
  mid-mission restarts, ship destruction, storage failure, occupied berths, jump cancellation,
  missing assets and a complete chapter with muted audio. Compare receipts and base pay with the selected path’s cards,
  excluding expenses and unrelated awards.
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
  portrait, escort, blackout and restored city. Measure cold loading separately from 60-second
  foreground samples at 1920×1080 CSS and DPR 1.5. Record hardware, browser, preset, median,
  p95, p99, missed tiles, peak draws, triangles, texture and geometry estimates and audio voices.
  Preserve the 180-draw / 350k-triangle flight reference and 32 MiB incremental planetary ceiling.
  Profile staged scenes separately and record their agreed budgets after the Pip prototype.
- [ ] Inspect repeated scene entry, skip, failed load, disposal and realm reset using default
  Vite mode. Report retained resources, first-frame stalls and any unresolved console errors.
  Verify keyboard focus, readable subtitles, smaller desktop layouts and real reduced-motion
  playback. Compare the portraits with the finished 3D performances.
- [ ] Have a first-time pilot find Pip without instructions, explain the decision at the desk,
  choose the next lead after the clinic delivery, recover from a missed objective and identify the final clue.
  Record where players get lost and whether the 60–90 minute target holds.
- [ ] Update the README, flight manual, architecture, operations and playtesting guides as
  features ship. Add asset credits and a dated acceptance record with commands, measured results,
  branch coverage, fixture use and remaining limits. Keep later chapters labeled as proposals.

**Definition of done.** A new pilot can land, exit the ship, walk up to Pip, make a consequential decision,
finish the chapter in either order, revisit the recording, take an optional job and return to
ordinary flight. Existing pilots retain their ships, careers and contracts. A failed asset load,
lost ship or interrupted session has a tested recovery path.
