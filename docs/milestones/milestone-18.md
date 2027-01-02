# Milestone 18 — Instrument Flight & Terrain Awareness

**Delivered · 7 of 7 phases verified** · [Milestone index](README.md) · [Roadmap](../roadmap.html) · [Flight manual](../flight-manual.md#instruments-and-collision-warnings)

Pilots should be able to fly, divert, land and dock by instruments alone. Give them the
same information in Chase and in every fitted cockpit, on the surface and in orbit.

**Acceptance flight.** Approach Rime Survey at night in a 20 m whiteout. Spot the ridge
on terrain radar, clear it using the flight path marker and acquire the assigned pad.
Fly the approach by hand, correct for crosswind and use the height calls to settle onto
the pad. Repeat with an unsafe descent, break off the approach and come back around.
The pilot must be able to do this with the landing lights hidden by snow.

## What we can reuse

[Slipstream Flight Instruments](milestone-13.17.md) supplies the fitted displays and
Chase symbology. The [planetary readout](../../src/engine/planetary/telemetry.ts)
already reports height, vertical speed, ground speed, braking distance and landing
limits. The [cockpit horizon](../../src/features/flight/cockpit/flightReference.ts)
uses the local vertical. Both cameras share the primary readout. The rendered camera
projects the flight path and ladder each frame between 10 Hz instrument samples.

Build in Main using one shared flight solution for manual flight, autopilot, missions
and multiplayer. Test Realms may set the starting pose, weather time and destination.
Use [Advanced Weather](milestone-17.md) for visibility, wind and atmospheric hazards.
Weather radar tracks storms. Terrain radar supplies a ground profile to the collision
forecast. [Shared collision guidance](#shared-collision-guidance) selects the first
hazard and supplies both cameras, the map and audio.

## Implementation and acceptance

### 18.1 · Primary flight instruments in Chase and cockpit

Keep the primary readings in stable positions throughout planetary flight. Use physical
instruments on each fitted deck and lightweight projected markings in Chase. Carry the
1980s phosphor-green scales, amber cautions, bundled mono type and manufacturer accents
across both views. Keep essential readings visible beside an open computer page,
an autopilot ETA, a combat lock or an incoming call.

| Instrument                          | Pilot reads                                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Radar altimeter                     | Height above local ground (AGL) in metres. Label hull clearance and height above the assigned pad separately on final. |
| Vertical speed indicator            | Signed m/s, a zero-centred needle, safe descent band and current descent limit. Preserve tenths near touchdown.        |
| Artificial horizon and pitch ladder | Roll, level reference and pitch in degrees relative to the planet, independent of the slope below.                     |
| Ground speed and heading tape       | Speed over the rotating surface in m/s and local heading in degrees, wrapping through north.                           |
| Flight path vector                  | Actual direction of travel over the ground, separate from the nose reticle. Hide an undefined vector at rest.          |
| Wind and visibility                 | Wind arrow and speed, signed crosswind relative to the approach, weather type and visible range.                       |

Place ground speed left of the sight, the horizon and flight path marker in the centre,
heading above and altitude with vertical speed on the right. Keep wind, visibility,
destination, range and guidance below the sight. Preserve the aiming area and contrast
against bright snow and dark terrain. Use shape and text as well as colour for warnings.

**18.1 verified in Main.** The [instrument tests](../../tests/primaryInstruments.test.ts)
cover the shared readings during hover, climb, descent and sideways drift, including
a bank at headings 359°, 000° and 001° on tilted, orbiting Lyra. At fixed radius,
AGL follows changing terrain height while vertical speed stays zero. On a rotating
pad, a ship 30 m across and 40 m above the berth reads 40 m pad height and 50 m range.
Cancelling the reservation clears the pad reference.

In Chromium, the loopback QA authority placed Main multiplayer flights over Pelagos,
Lyra and Rime. Check the [banked horizon](../verification/milestone-18/bank.jpg),
[airless approach](../verification/milestone-18/lyra.jpg) and assigned pad on Pelagos.
The [Rime Survey replay](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-approach-snow&time=985618)
used the normal flight controls after releasing the initial hold with **R**. Compare
[Chase](../verification/milestone-18/chase.jpg) and the [cockpit](../verification/milestone-18/cockpit.jpg)
at 20 m visibility. Use **V** to descend and **C** to change views. The windshield
and physical navigation display agreed on altitude, vertical speed and heading.
Opening Drive or Full HUD kept the primary readings visible.

The browser checks used the Peregrine at desktop sizes from 1024 × 768 to 1366 × 768.
These were targeted starts. See 18.7 for the continuous landing and fleet display checks.

### 18.2 · Automatic modes and manual instrument selection

| Display mode      | When to use it                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------- |
| Space             | Ordinary spaceflight, with planetary scales stowed.                                               |
| Atmospheric       | Atmospheric entry and clear local flight, with air data only where applicable.                    |
| Instrument flight | Poor visibility, darkness or explicit pilot selection. Emphasize attitude, terrain and clearance. |
| Approach          | Closing on a selected surface destination. Show course, range and approach guidance.              |
| Landing           | Final descent and touchdown. Prioritize pad or terrain clearance, drift, sink rate and gear.      |

Offer a keyboard-accessible control in both views to select instrument flight and
return to automatic selection. Announce the active mode and remember the choice across
camera changes. Approach and Landing retain low-visibility cues. Prevent rapid switching
near light, visibility and altitude thresholds. Release local guidance on departure or
jump. Changing the display must leave the pilot's controls, throttle and route intact.

**Verify** dusk, a storm edge crossed in both directions, a manual selection in daylight,
a go-around, takeoff and return to space. Confirm orbital docking retains its own cues.

**18.2 verified in Main.** Press **Z** or use **INST AUTO** on the left scale to
pin instrument flight. Press again to return to automatic selection. The
[shared display logic](../../src/features/flight/instrumentModes.ts) runs at the
10 Hz readout cadence. Poor visibility enters at 1,000 m and clears above 1,500 m.
Night enters at −6° solar elevation and clears above −3°. The local scale enters
below 60 km and stays through 62 km on departure, with a separate density band for
atmospheric entry. A climb of 3 m/s clears a terrain final.

The [mode tests](../../tests/instrumentModes.test.ts) cover both directions across a
Rime snow front, dusk and dawn, threshold crossings, route cancellation and missed
approaches. [Flight session tests](../../tests/explorationInput.test.ts) cover held
thrust, route continuity, camera changes, takeoff, orbital docking and jump handoff.
[Pad tests](../../tests/primaryInstruments.test.ts) isolate sideways drift from sink
and rotation.

In Chromium, the loopback QA authority placed Main multiplayer flights at daylight,
dusk and night on Pelagos, in deep space, near Solara Orbital and in a Rime blizzard.
The Peregrine retained the [daylight pin](../verification/milestone-18/manual-cockpit.jpg)
after switching from Chase to cockpit. Compare the [assigned course](../verification/milestone-18/assigned.jpg)
with [pad final](../verification/milestone-18/pad-final.jpg). Over Rime, **V** led to
[Landing at 20 m visibility](../verification/milestone-18/final.jpg) and **R** restored
[Instrument flight on climb-out](../verification/milestone-18/goaround.jpg).
These were targeted starts at desktop sizes from 1024 × 768 to 1366 × 768.
Section 18.7 covers the continuous approach and all 13 decks.

### 18.3 · Forward-looking terrain radar and collision prediction

Scan a bounded corridor ahead of the ship along its ground-relative velocity, including
sideways motion. Show rising ground, range and the closest predicted clearance on the
radar. Extend the existing collision forecast using shared terrain heights, body rotation,
hull clearance, fitted braking and available recovery time. Include water and known solid
obstacles in the warning logic. Mark unknown coverage explicitly.

**Verify** a ridge hidden by snow triggers a warning early enough for a demonstrated
recovery. Fly the same track above the ridge, then away from it. Check a fast level
pass, a loaded ship, a safe pad descent and a drift toward a cliff. Record warning
lead time, minimum clearance and false alarms for each run.

**18.3 verified in Main.** The [terrain radar](../../src/engine/simulation/terrainRadar.ts)
plots signed clearance along the velocity vector in both views. The [collision forecast](../../src/engine/simulation/collisionForecast.ts)
compares its predicted crossings with the existing centre sweep, moving contacts and
solid facility geometry. The profile samples three tracks at 10 Hz out to 12 seconds
or 6 km. The scan can miss narrow features between samples. Hatching marks the range
limit. Terrain outside coverage remains unknown.

The [fixed-step tests](../../tests/terrainRadar.test.ts) use the Main Vesper catalogue
at 242 seconds. The Peregrine starts 200 m above Rime at 185 m/s on heading 270°
in a blizzard. At the first warning, the uncorrected track predicts contact in 9.21 s
about 1.70 km ahead. The first 120 Hz contact occurs 9.73 s into the run. The same
track gives 8.17 s to start braking in the Peregrine and 7.53 s in the loaded Mule.
The latter needs an estimated 310 m to stop, compared with 193 m for the Peregrine.

| Run                                     | Warning lead to contact    | Minimum measured clearance  | False alarms |
| --------------------------------------- | -------------------------- | --------------------------- | ------------ |
| Ridge, unchanged course                 | 9.73 s                     | Contact                     | 0            |
| Ridge, lift after 4 s                   | 9.73 s on unchanged course | 168 m                       | 0            |
| Same track at 700 m AGL                 | None                       | 225 m                       | 0            |
| Turned away at 200 m AGL                | None                       | 198 m                       | 0            |
| Level pass at 850 m/s and 1,350 m AGL   | None                       | 881 m                       | 0            |
| Loaded Mule, brake after 4 s            | 9.73 s on unchanged course | 142 m                       | 0            |
| Sideways strafe at 85 m/s from 65 m AGL | 1.28 s                     | Contact                     | 0            |
| Port Helios controlled descent          | None                       | 0 m pad height at touchdown | 0            |

Clearances are rounded 10 Hz minima over 13 s or until contact. The sideways run
starts 1.9 km along the ridge track. The [Port Helios test](../../tests/flightSession.test.ts)
tracks a reserved approach through touchdown. The tests also check an orbiting moon,
gentle water contact, a solid building, traffic priority and limited coverage.

For the Chromium checks, the loopback QA authority placed Main multiplayer pilots in
Vesper and Solara. Run `npm run verify:planetary` with a connected Vesper pilot and
enter `time 242` then `rime-ridge`. Compare [Chase](../verification/milestone-18/radar-chase.jpg)
and [cockpit](../verification/milestone-18/radar-ridge.jpg) at 20 m visibility with
[climb-out](../verification/milestone-18/radar-climb.jpg) after **R**. The browser
runs used 1024 × 768 and 1366 × 768, including braking, return to deep space and
a separate Port Helios pad handoff. These targeted starts do not cover the
uninterrupted acceptance flight or fleet-wide performance checks in 18.7.

### Shared collision guidance

**Implemented in Main as part of 18.3.** Chase, cockpit and the map use one
[warning instrument](../../src/features/flight/components/CollisionReadout.tsx).
The [forecast](../../src/engine/simulation/collisionForecast.ts) compares contact
times, then publishes one hazard. Its identity includes the kind, object ID and
surface material. A closer ship takes priority over a ridge. The ground profile
remains visible, while the crossing mark and old escape advice clear. The selected
planet's approach estimate yields to a different hazard. **Brace for impact** still
requires all tested paths to hit within three seconds.

Chase and cockpit share one upper-right [flight path instrument](../../src/features/flight/components/FlightPathInstrument.tsx).
The [common distance scale](../../src/features/flight/flightInstruments.ts) places
the terrain profile, first surface or facility impact, stopping distance and latest
brake point on one axis. Hatching separates unknown ground from measured clearance.
In the [124 m regression](../../tests/flightInstruments.test.ts), contact at zero
and a 2 m stop appear together at the left edge with **Short by 2 m**. The stop
bar also remains visible with no planet selected or when a climb is advised.

The [maneuver preview](../../src/engine/simulation/ManeuverForecast.ts) tests the
actual **R** input separately from pitching up. The readout can recommend a climb
or braking when the tested path improves clearance. A brake margin next to **R**
is the time left for a straight stop. A blocked or unverified climb gets no **R**
prompt. Guidance never moves the ship. Station control still owns reserved approaches.

#### Verification

- On the [Pelagos regression](../../tests/terrainRadar.test.ts) a level Peregrine
  starts 12 m above water at 2 m/s down. Radar, the centre sweep alone and the
  maneuver check predict contact in 5.304, 5.306 and 5.304 s. Previously the
  maneuver check used 5 m of clearance in place of the fitted 1.4 m and reported
  3.50 s. The centre sweep missed the water. All three now agree with 120 Hz
  contact traces to within 0.02 s, including a 45° bank. A gentle level touchdown
  on dry ground stays quiet. Banking beyond landing limits triggers a warning.
- At 700 m along the Rime ridge track, keep the same 200 m starting height and
  185 m/s speed. Level and banked runs gave straight-course warnings at 5.76 and
  5.73 s. The preview with controls held predicted 6.09 and 6.06 s. The fixed-step
  runs reached the ridge after 6.08 and 6.06 s. Both suggested a climb. Placing
  traffic on the climb path withdrew that advice. Moving it onto the current course
  switched the primary hazard to the ship. Clearing it restored the ridge.
- The [multiplayer test](../../tests/multiplayerClient.test.ts) compares solo Main
  with prediction from the same Pelagos start in cinematic view. After 0.1 s the
  time-to-impact estimates agree within 0.005 s and the suggested action matches.
  Replaying the three inputs on authority puts both positions within 1 cm of the
  server. Separate tests cover stale scans, the Port Helios tower, moving station
  geometry, chime transitions and the quiet controlled approach.
- Loopback Main in Chromium at 1366 × 768 showed **Rime terrain** and **R · Climb**
  in [Chase](../verification/milestone-18/radar-chase.jpg) and
  [cockpit](../verification/milestone-18/radar-ridge.jpg). The
  [map](../verification/milestone-18/radar-map.jpg) added **M** to return to flight.
  The warning cleared on [climb-out](../verification/milestone-18/radar-climb.jpg).
  These were fixture-assisted flights. Section 18.7 covers the continuous approach
  and fleet display checks.

### 18.4 · Synthetic vision

Project a phosphor-green terrain wireframe onto the cockpit windshield and Chase HUD.
Trace the real ridgelines through weather and darkness using the same body-local samples
as the radar. Distinguish terrain, water and the intended approach path. Keep the scene's
weather intact and the sight, warnings and pad markings legible. Allow pilots to hide
the wireframe independently of collision warnings. Project the forecast's impact
point and severity. Drawing extra terrain detail must never select a new hazard.

**Verify** registration against visible terrain in clear weather, then replay through
a whiteout. Check both cameras during banking, changes in field of view, render-origin
shifts and terrain detail changes. Clear old geometry on departure and system handoff.

**18.4 verified in Main.** [Synthetic vision](../../src/features/planets/rendering/SyntheticVision.tsx)
uses the terrain cells built from the same body-local height field as radar. The grid
shares their stitched edges and level transitions. **T** or **SV** toggles the
overlay independently of the collision forecast. The grid follows night, poor visibility
and the instrument pin by default. Green lines follow terrain and broken cyan lines
follow [water](../verification/milestone-18/vision-coast.jpg). An amber track uses
the selected surface course. [Port Helios](../verification/milestone-18/vision-approach.jpg)
shows the assigned waypoint above the raised apron. The surface tape and turn label
follow the physical side of the waypoint across north.

For the loopback Main check in Chromium, place a Vesper pilot at `rime-ridge` with
`time 35100`. Compare the [daylight ridge](../verification/milestone-18/vision-rime-clear.jpg)
and [grid](../verification/milestone-18/vision-rime-day.jpg). Start a fresh flight with
`time 242` then `rime-ridge`. The same ridge appears through a 20 m blizzard in
[Chase](../verification/milestone-18/vision-chase.jpg), [a bank](../verification/milestone-18/vision-whiteout-bank.jpg)
and [cockpit](../verification/milestone-18/vision-cockpit.jpg). With the
[grid hidden](../verification/milestone-18/vision-cockpit-off.jpg), the first-impact
bracket, radar and climb instruction remain. The local controls stow in deep space.

[Projection tests](../../tests/syntheticVision.test.ts) cover a rotating, orbiting
moon, bank, two fields of view, origin shifts, a shared parent and child terrain
vertex and cell retirement. [Input tests](../../tests/explorationInput.test.ts) cover
camera changes, held controls, map focus and jump handoff. Browser checks used
fixture-assisted starts at 1366 × 768 and 1024 × 768. See 18.7 for the display matrix, measured approach and
continuous blind flight.

### 18.5 · Proximity warnings and altitude callouts

Pair visual warnings with spoken **Terrain ahead**, **Pull up**, **Sink rate** and
**Bank angle** cues. Escalate as recovery margin shrinks. Give immediate hazards priority
over routine calls, suppress repeated chatter and clear warnings when the hazard passes.
Use the shared flight audio mix, captions, mute and reduced-motion preferences.
Coordinate speech and chimes around the same encounter. Announce **Pull up** only
when the shared maneuver check supports a climb. Keep sink rate, bank angle and
height calls subordinate to the active collision response.

Call **500, 200, 100, 50, 20 and 10 metres** once each on downward crossings during
landing. Use the displayed landing reference, including the pad height on a valid final.
Skip stale calls after a rapid descent and rearm after a go-around.

**Verify** a stable approach, oscillation near a threshold, multiple crossings in one
update, an interrupted call and a second approach. Check muted flight, pause, reconnect
and camera changes for missing visual warnings or repeated audio.

**18.5 verified in Main.** The [proximity logic](../../src/features/flight/proximity.ts)
uses the live warning, braking deadline and tested escape maneuver. A climb call
requires **R · Climb** with at most two seconds of brake margin or three seconds to
impact. Below 500 m, the shared descent braking advisory and radial bank angle supply
the two lower-priority warnings. Bank enters at 45° and clears below 35°.
[Approach tests](../../tests/proximity.test.ts) cover all six thresholds, oscillation,
skipped heights, cancellation, re-entry and a second approach. A climb rearms each
threshold after 5 m or 5% of its height, whichever is greater.
[Speech tests](../../tests/dialogueAudio.test.ts) and [chime tests](../../tests/collisionAudio.test.ts)
cover preemption, mute, pause, camera changes and one-shot playback.

Chromium checks used the loopback QA authority and Main multiplayer at 1366 × 768.
At Rime in 20 m visibility, [Terrain ahead in Chase](../verification/milestone-18/terrain-ahead.jpg)
escalated to [Pull up in the cockpit](../verification/milestone-18/pull-up.jpg).
At Port Helios, an automatic approach from 170 m above the assigned pad produced
one call each at [100 m](../verification/milestone-18/pad-100.jpg), 50 m, 20 m and
[10 m](../verification/milestone-18/pad-10.jpg). The final call used pad height
while AGL was still about 17 m. With speech muted, the [bank warning](../verification/milestone-18/bank-warning.jpg)
returned after pausing. In a separate run with speech enabled, dropping the
loopback connection during the bank and waiting for reconnect restored the caption
with no second audio start. The Rime run also passed at 1024 × 768 with reduced
motion enabled. These were fixture-assisted starts. See 18.7 for the continuous blind flight.

### 18.6 · Instrument approaches and automatic landing

**Implemented and checked in Main.** [Request manual clearance](../flight-manual.md#instrument-approaches)
with **Shift+Tab** or use **Tab** for automatic landing. The same [approach calculations](../../src/engine/stations/approach.ts)
drive the intercept, alignment, final and escape cues. For a destination beyond the
horizon, autopilot now aims for a tangent to the planet's terrain clearance envelope
while still in space, then follows the remaining arc to the approach.

#### One approach plan

- Extend the existing [autopilot](../../src/engine/navigation/Autopilot.ts),
  [station geometry](../../src/engine/stations/stationGeometry.ts) and
  [station simulation](../../src/engine/stations/StationSimulation.ts). Use the same
  route, moving reference frame, speed profile and clearance checks for both ways
  of flying. Replace any shortcut that bypasses the required corridor.
- Let pilots request clearance and fly by hand all the way through touchdown or
  docking. Granting clearance leaves the pilot in control. When engaged, autopilot
  flies the same intercept, alignment, deceleration and final approach shown to the
  pilot. Account for the fitted ship's turning and braking limits.
- Show the assigned berth, clearance, active leg, alignment errors, remaining distance,
  actual and recommended speed, and readiness in both the HUD and cockpit. Update
  guidance as the facility moves. Keep both views consistent with the flight path
  instrument, collision warnings and callouts.

#### Surface spaceports

Route around terrain and structures to intercept the rotating approach corridor.
Show left/right course deviation (localizer), high/low deviation (glideslope),
ground-relative speed, local attitude, crosswind correction and distance to touchdown.
Outline the assigned pad through snow, fog and darkness. Autopilot follows the
glideslope and speed profile, aligns over the pad, arrests lateral drift and descends
vertically. On final, show pad-relative height, drift, sink rate, gear and touchdown
readiness. Use the same pad height for callouts. Open terrain retains its landing
instruments without a pad signal.

#### Orbital stations

Approach from the designated entrance side, routing around the station hull and
other structures even when the berth lies directly ahead on the far side. Guide
the ship onto the three-dimensional docking centreline. Show lateral and vertical
offset, attitude relative to the bay, station-relative closing speed, drift and
distance to the berth. Autopilot matches the moving bay's orientation and velocity,
follows the entrance corridor and slows to a controlled docking.

#### Clearance and missed approaches

Keep berth selection, exclusive leases and contact validation in the shared station
and flight systems. Preserve server authority in multiplayer. Only intended contact
with the assigned berth on a valid final is permitted. Continue checking terrain,
traffic and neighbouring structures. Collision guidance takes priority over steering
toward the berth.

If the approach becomes unsafe, the corridor closes, the berth is occupied or
clearance is lost, withdraw the invalid guidance immediately. Show the pilot a safe
go-around on the surface or withdrawal in orbit. Autopilot flies the same escape,
holds clear, obtains fresh clearance and retries automatically when safe. If no safe
escape exists, retain the shared collision response. A pilot cancellation or diversion
ends the old approach and any pending retry.

#### Verification in Main

Fly each case by hand with autopilot off, then repeat under autopilot from the same
starting conditions. Compare the planned legs, speed targets and go-around cues in
Chase and cockpit.

- At Rime Survey, intercept from left, right, high and low in a whiteout. Check
  crosswind correction, terrain clearance, vertical transition and touchdown.
- At Solara Orbital, start behind the station and off-axis. Verify the route clears
  the hull, enters from the correct side, aligns with the bay and docks safely.
- At both sites, test a blocked corridor, occupied berth, lost clearance, missed
  approach, successful retry and cancellation. Check competing requests in multiplayer
  and confirm services require a valid occupied berth.

#### Verification results

- [Main simulation tests](../../tests/instrumentApproach.test.ts) replayed all six starts
  above with manual directional inputs and autopilot. Each pair picked the same berth,
  agreed on the first intercept within one metre and landed without hull loss. The
  tests also cover competing requests, crossing traffic, clearance loss, withdrawal,
  retry, cancellation and service eligibility at both sites.
- Chrome at 1240 × 720 connected to a local Main server with fixture-assisted starts.
  Automated keyboard inputs flew the manual legs with autopilot off. The server
  confirmed touchdown in 20 m visibility at Rime and docking at Solara in both modes.
  See [Rime manual](../verification/milestone-18/rime-manual.jpg),
  [Rime automatic](../verification/milestone-18/rime-automatic.jpg),
  [Solara manual](../verification/milestone-18/solara-manual.jpg) and
  [Solara automatic](../verification/milestone-18/solara-automatic.jpg).
  These were instrument checks from staged positions. See 18.7 for the continuous
  blind flight and performance checks.
- [Far-side Pelagos arrival](../../tests/planetaryArc.test.ts) from the Vesper arrival
  point at 30 Hz, with the same ship and approach logic, took 166.9 simulated seconds
  and 1,449.3 km using the tangent entry. The previous radial entry took 266.4 seconds
  and 1,535.4 km. Both landed. [Compare the two recorded paths](../verification/milestone-18/pelagos-entry.png).

### 18.7 · Blind flight, multiplayer and performance verification

**Verified.** Follow the [worked approaches](../flight-manual.md#instrument-approaches)
or [replay the checks](../playtesting/README.md#instrument-flight-verification).
With a live clearance, **Shift+Tab** switches between manual control and automatic
landing while keeping the route and berth. **Tab** cancels.

#### Main flight record

All 12 flights reached a settled berth with full hull. Each pair used the same starting
pose, clock and ship. The [flight log](../verification/milestone-18/arrivals.csv)
records the leg, camera, selected berth, speed target, drift, pilot prompts and captions.
Times below are simulated seconds from the first sampled approach cue through settling.

| Approach                   | Berth    | Solo manual | Solo auto | Two pilots manual | Two pilots auto |
| -------------------------- | -------- | ----------: | --------: | ----------------: | --------------: |
| Rime Survey over the ridge | Pad 1    |        37.9 |      42.8 |              38.2 |            43.0 |
| Solara from behind         | Hangar 1 |        32.6 |      35.3 |              32.9 |            35.3 |
| Solara off axis            | Hangar 9 |        20.0 |      22.6 |              20.9 |            22.5 |

**Method and limits.** The [fixture](../../scripts/planetaryFixtures.ts) staged each
arrival in Main, warmed the scene and restored the starting pose before clearance.
The [browser replay](../../scripts/verifyInstruments.mjs) then ran uninterrupted.
It followed the displayed translation keys with automatic control off, or requested
clearance and immediately handed it to auto land. It switched from Chase to cockpit
at alignment. The ship started with berth attitude. These tests cover the approach
from within clearance range. They do not measure a human pilot's ability to recover
an arbitrary attitude or a full interstellar trip. In multiplayer a second SDK client
joined the same local room. Separate two-client tests contested the berth.

- [Watch the manual Rime arrival](../verification/milestone-18/solo-ridge-manual.mp4).
  At 76,280 s in Vesper the direct sweep from 27 m AGL hit the terrain.
  The [climbing intercept](../verification/milestone-18/solo-ridge-manual-Intercept.jpg)
  cleared the ridge and structures before turning to the entrance. Visibility stayed
  at 20 m. Each run displayed the 100, 50, 20 and 10 m pad captions once.
  At [manual final in multiplayer](../verification/milestone-18/two-ridge-manual-ready.jpg)
  compare pad height with AGL and drift with crosswind. The videos are silent.
- [Watch automatic docking from behind Solara](../verification/milestone-18/two-behind-auto.mp4).
  The hull blocked the straight sweep to the entrance. The ship routed above it before
  turning inbound. The [off-axis approach](../verification/milestone-18/two-offset-manual-Align.jpg)
  joined a different lane. Both modes used the same berth for each start.
- [Matched simulation tests](../../tests/blindFlight.test.ts) transferred control in
  both directions on intercept and on final on all three routes. At the instant of
  transfer only the owner changed. Solo and authority stayed within 1 mm and the
  one-tick manual prediction error stayed under 5 cm with reconciliation each tick.
  These tolerances apply to deterministic inputs, without network jitter. After a
  deliberate drift on final, manual flight followed the escape, requested fresh
  clearance and landed on the second attempt at each site.
- [Recovery tests](../../tests/instrumentApproach.test.ts) exercised blocked lanes,
  crossing traffic, lost clearance, cancellation, automatic hold and retry.
  [Live loopback tests](../../tests/approachNetwork.test.ts) checked exclusive ownership,
  stale handovers and service denial. A disconnect released the unfinished approach.
  A separately staged landed lease survived reconnect at both sites.

#### Weather and display checks

The same Rime turn cleared terrain at night in the blizzard, on a clear night at
76,680 s and in clear daylight at 985,800 s. The Lyra run landed on unprepared
ground and climbed until the display returned to Space. [Weather tests](../../tests/weatherFlights.test.ts)
compared client and authority in whiteouts below 25 m on all four frozen planets.
The [weather passes](../verification/milestone-18/weather.json) include Boreal's
20 m blizzard and clear control, [Cairn dust](../verification/milestone-18/sky-dust.jpg),
[Thalassa rain](../verification/milestone-18/sky-rain.jpg) and
[Silver Run mist](../verification/milestone-18/river-mist-cockpit.jpg). Valley fog is
a local rendering effect. The regional weather report there reads clear.

[All 156 display checks](../verification/milestone-18/decks.json) passed on the
fleet laboratory's Pelagos passes. Each of 13 hulls ran in Chase, cockpit and Full HUD
at 1024 × 720 and 1728 × 972 on Low and High. The keyboard opened the fitted pages.
The check verified deck identity, AGL and primary instrument bounds, with no browser
warnings or errors. Compare [small Full HUD](../verification/milestone-18/bastion-1024-high-full.jpg)
and [wide cockpit](../verification/milestone-18/finch-1728-low-cockpit.jpg).
These are layout checks. The [camera tests](../../tests/syntheticVision.test.ts)
check projection and origin shifts. Warning and caption examples are in 18.5.

#### Matched performance

Chrome 159.0.8154.113, headless WebGL via Metal, Apple M2 Pro, 32 GiB, 1366 × 768,
DPR 1, High, Vite development server. Each pass sampled the first 12 seconds of
automatic flight from the Rime Survey snow approach at 76,280 s. Video and screenshots
were off. **T** changed the synthetic grid. Required collision warnings and primary
instruments stayed active in both passes. [Raw samples](../verification/milestone-18/bench.json)
include renderer counters and JavaScript heap at roughly 300 ms intervals.

| Synthetic vision | Frames | p50 / p95 / p99 (ms) | HUD updates | Peak draws | Peak triangles | Peak JS heap |
| ---------------- | -----: | -------------------- | ----------: | ---------: | -------------: | -----------: |
| Off              |    721 | 16.7 / 16.7 / 16.8   |         121 |        135 |        430,597 |    217.4 MiB |
| On               |    721 | 16.7 / 16.7 / 16.8   |         120 |        155 |        462,597 |    220.2 MiB |

Both peaked at 144 geometries, 35 textures, 135 terrain patches, 190 cached patches
and nine playing buffer sources with zero worker failures. The radar checks up to 49 points along each of
three tracks per scan. After 12 grid toggles in a separate
stationary check, geometry, texture and cached patch counts held at 138, 34 and 178.
Frame intervals were display limited. These short runs do not establish GPU cost,
long-term memory stability or performance on other hardware.
