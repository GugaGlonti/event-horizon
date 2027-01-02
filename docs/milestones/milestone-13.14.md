# Milestone 13.14 · Flight Computer & Voice Integration

**Planned · 0 of 4 phases verified** · [Tracker](../roadmap.html) · [Milestones](README.md) · [Spacecraft audio](../flight-manual.md#spacecraft-audio)

Give pilots useful spoken guidance from takeoff to landing. Let the engines, the
hyperspace crossing and quiet stretches of cruise carry the experience between calls.

## Already in Main

**Esc → Audio → Flight computer voice** offers SERENA by default, plus ATHENA, ATLAS and ECHO.
Each realm remembers the selection. The preview uses the current camera. Cockpit speech
is close and clear. Exterior views use a quieter radio sound. Switching views during
a line changes the sound without restarting it.

The original nine calls per voice cover incoming missiles, shield collapse, restart and full
charge, half and critical hull, target destruction, collision danger and insufficient
route fuel. All four share the same warning captions, including “Collision!”, “Hull
critical.”, “Shields down.” and “Insufficient fuel.”
[Milestone 18.5](milestone-18.md#185--proximity-warnings-and-altitude-callouts)
adds four proximity warnings and six landing heights per voice. These 76 recordings,
captions and the existing interruption rules are the starting point. The four phases below track new work.

## First listening review

Start with **ATHENA** on a single [Main route](../flight-manual.md) from Port Helios
on Pelagos in Solara to Rime Survey in Vesper. Use the existing Perihelion engines and
Redshift hyperdrive. Keep the timing of the actual flight transitions in the audition.

1. Open on the pad with systems online. Lift off, engage autopilot and leave the atmosphere.
2. Align, charge and try a countdown. Leave the crossing itself clear of speech.
3. Announce Vesper after arrival. Let the pilot hear the engines return under braking.
4. Approach Rime, enter the atmosphere, secure a pad and finish with touchdown and engine wind-down.

Review the timing in cockpit and chase. Record which calls help, which duplicate the
instruments and where silence works better. Then compare SERENA, ATLAS and ECHO against ATHENA
with the same flight audio, cue times and loudness. Use the listening notes to
settle the script before producing the full set. An audition alone completes no phase.

## 13.14.1 · Computer settings and announcement priorities

Separate computer and NPC volume. Keep the computer selector, per-realm preferences,
camera-aware preview and captions. Offer four levels of computer speech.

| Level              | What the pilot hears                                              |
| ------------------ | ----------------------------------------------------------------- |
| Off                | No computer speech. Keep captions and independent sound effects.  |
| Essential          | Immediate hazards and critical ship warnings.                     |
| Standard (default) | Essential calls, combat updates and major flight transitions.     |
| Immersive          | Standard calls plus routine confirmations and contextual remarks. |

Build on the shared flight mix and communications channel. Give immediate danger priority,
suppress repeats and discard obsolete confirmations. Lower engines and music briefly for
speech while keeping weapon impacts and warning tones audible.

**Acceptance.** In Main, change each volume independently, preview every voice and switch
cameras mid-line. Check all four levels, reload and realm isolation. Interrupt a crew call
with a warning and verify that the conversation resumes once. Pause, mute, focus loss,
missing recordings and late decodes must leave no stale speech.

## 13.14.2 · The complete journey

The draft budget is **49 additional calls per computer**, or **196 recordings** across
the four voices before alternate takes. Reuse the terrain and descent warnings
from 18.5 and refine the remaining count after the listening review.

| Area                         | Calls | Examples and timing                                                                                                      |
| ---------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------ |
| Startup and ship systems     |     6 | Systems online, fuel reserves, repairs and refueling. Confirm completed actions only.                                    |
| Autopilot and navigation     |     8 | Engagement, hold, resume, manual takeover, arrival and braking guidance.                                                 |
| Hyperspace                   |     9 | Course, alignment, obstruction, charging, countdown, engagement and exit. Cancel on abort.                               |
| Named arrivals               |    10 | One per [catalogued system](../../src/engine/world/systems.ts). Use the destination name once, after successful arrival. |
| Planetary flight and landing |     9 | Atmospheric boundaries, gear, unsafe descent, terrain, site suitability, touchdown and liftoff.                          |
| Docking and departure        |     7 | Clearance request and outcome, final approach, docking, abort and departure clearance.                                   |

Use the shared flight, navigation and station states. Only play a countdown when the
remaining time is reliable. Never delay a jump to finish a line. Avoid stacking generic
and named arrival messages. Implement this phase alongside the settings from 13.14.1.

**Acceptance.** Fly the audition route in Main, then repeat with manual takeover, a blocked
departure and a cancelled approach. Verify all ten destination names against the catalogue.
Check that holds, failed jumps, landing retries and map changes produce no false clearances,
duplicate arrivals or late countdowns.

## 13.14.3 · Combat warnings and weapon status

Add hostile contact and all-clear reports, target lock and loss, missile lock, critical
shields, weapon heat and depleted missile or flak ammunition. Distinguish the pilot's
offensive lock from an incoming missile. Tie each line to a confirmed change in state.

**Acceptance.** Test sustained fire, rapid target changes, overlapping damage, interrupted
regeneration and reinforcements. Verify that immediate threats interrupt routine calls,
that a single kill does not imply a clear sector and that reconnects never replay old events.
Preserve the existing 19 calls for every computer.

## 13.14.4 · Personality and immersion

Keep emergency wording consistent. Give ATHENA a calm, personal delivery, ATLAS concise
operational phrasing and ECHO a distinctive synthetic cadence. Try alternate welcomes,
arrival and landing lines. Give station traffic controllers their own voices and let
missions request contextual acknowledgements through the existing communications channel.

**Acceptance.** Compare repeat journeys in Standard and Immersive. Check that the selected
computer remains recognizable, station calls are distinguishable from onboard speech,
captions match each take and interruptions leave room for crew and mission dialogue.

## Verification record

Use the [Flight Range](../playtesting/README.md#flight-range) and existing combat and
landing scenarios for repeatable setup. Verify the same behavior in Main solo flight and
in a local multiplayer session for shared events. Record the route, camera, voice,
verbosity, observed result and any gaps here as each phase is tested. Keep unverified
phases open in the tracker.
