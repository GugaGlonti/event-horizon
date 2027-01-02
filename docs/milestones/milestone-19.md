# Milestone 19 — HUD & Cockpit Redesign

**In progress · 6 of 7 phases verified** · [Milestone index](README.md) · [Roadmap](../roadmap.html) · [Current flight manual](../flight-manual.md#instruments-and-collision-warnings)

In cruise, leave room to see the world. On approach, let the pilot follow the instruments
without reading a paragraph. In danger, make the next safe action obvious at a glance.
Pressing **C** should feel like moving into the seat of the same ship.

**Acceptance flight.** Fly toward a wooded ridge on Pelagos with the nose, velocity vector
and predicted impact nearly coincident. With speech muted, identify the hazard, time left
and safe maneuver without looking away from the flight path. Recover, select Port Helios
and fly the approach. Repeat in the other camera. Then land at Rime Survey at night in a
20 m whiteout without opening a page. A cleaner display must still support blind flight.

## Design principles

1. Give each fact one primary home. Repeat a cue only where the pilot needs it to act
   without looking down, or where accessibility requires it.
2. Show direction, trend and limits graphically. Use numbers for precision and short
   labels where the meaning, unit or reference could be ambiguous.
3. Protect the center. Keep the world visible through the sight, especially when
   several projected points converge.
4. Let the current task determine emphasis. Keep core readings in stable positions as
   the situation changes. Make normal states quiet and exceptions conspicuous.
5. Treat the Chase HUD as a projected instrument and the cockpit as a physical flight
   deck. Use the same symbols, priorities, values and actions in both.

Build on [Slipstream](milestone-13.17.md) and [Instrument Flight & Terrain Awareness](milestone-18.md).
Keep the 1980s phosphor and amber palette, bundled mono type, manufacturer colors, matte
panels, static CRT texture, circular velocity dial, radar, pitch ladder and terrain profile.
Use open scales, restrained line weights, moving indices and legible digits. Keep solid
surfaces for fitted screens, menus and exceptional warnings. Use local outlines or
shadows over snow, sky, forest and darkness. Preserve contrast without flashing.

## Implementation and acceptance

### 19.1 · Shared display priorities and visual language

Inventory visible information in [FlightHud](../../src/features/flight/components/FlightHud.tsx)
and the [fitted instruments](../../src/features/flight/cockpit/instrumentAtlas.ts). Record
matched Chase and cockpit views before changing them. For each reading, identify its
primary location, when it appears, what can supersede it and where to find the full detail.

| Information                     | Chase                                     | Cockpit                                            |
| ------------------------------- | ----------------------------------------- | -------------------------------------------------- |
| Attitude, sight and flight path | Open projection                           | Same references on the glass                       |
| Speed, height and descent       | Dial and compact scales                   | Compact glass cues and fitted instruments          |
| Terrain, impact and braking     | One peripheral profile                    | Readable multifunction display or compact fallback |
| Fuel, shields, hull and gear    | Peripheral gauges and exception cues      | Systems panel and warning lights                   |
| Weapons and contacts            | Contextual sight, weapon state and radar  | Same sight, armament panel and radar               |
| Route, wind and approach        | Heading indices, destination and guidance | Navigation display and projected steering cues     |
| Immediate danger                | One dominant action near the sight        | Same action on glass, backed by the annunciator    |
| Extended information            | Focused pages on demand                   | Fitted computer pages                              |

Use the existing display modes and shared flight data to choose visible cues. Apply one
priority decision across the sight, readouts, captions and physical displays. Preserve
manual display selection independently of autopilot. Keep the same simulation, collision
forecast, approach director and multiplayer authority. Replace superseded presentation
as each phase lands, without a second HUD or a gameplay flag.

**Accept when** matched examples cover cruise, combat, approach, landing and danger.
Verify precedence and restoration when a hazard interrupts a task. Switching cameras
must preserve the destination, lock, pilot selection, clearance and recommended action.

#### 19.1 · Main verification

The [display decision](../../src/features/flight/displayPriorities.ts) reads the current
flight task on each update. An impact takes precedence, then a missed approach, final
or landing, an assigned approach, combat, a closing surface course and ordinary cruise.
Once danger clears, the live clearance and target determine what returns. Instrument
pinning and synthetic vision remain independent of who flies the ship.

**Reading inventory.** The locations below describe 19.1. See 19.3 for changes to the
flight scales and approach guidance.

| Reading                                     | Primary location and trigger                                                       | What takes precedence                                                                                       | Where to check detail                         |
| ------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Heading, pitch, pilot control               | Heading tape and ladder during flight                                              | Parked and travel displays                                                                                  | Attitude dial and navigation panel            |
| Nose, velocity and aim                      | Fixed pip and moving flight marker. Acquisition or combat adds sight markings      | Impact suppresses aiming marks and target lead                                                              | Radar and weapon status retain the lock       |
| Total speed, throttle, power and fuel       | Chase dial and ship gauges, fitted counters and fuel panel                         | Relative speed on a berth approach, fuel or damage warnings                                                 | Drive, systems and Details                    |
| Ground speed, drift, AGL and vertical speed | Open side readings near a body                                                     | Landing adds gear, pad height and clearance. Unsafe descent highlights the limit                            | Fitted navigation panel and planetary details |
| Wind, visibility and shear                  | Approach, landing, pinned instruments, darkness, poor visibility or active weather | Shear stays prominent during a warning                                                                      | Planetary details, chart and weather forecast |
| Destination, bearing and distance           | Navigation bank, markers and closing course                                        | Clearance hides background markers. Danger suspends steering cues                                           | Route, radar and map retain the destination   |
| Pad or bay, alignment and closing rate      | Approach director from clearance through final                                     | Impact suppresses steering. Revocation calls for withdrawal or a go-around                                  | Berth panel and director status               |
| Weapon, heat, ammunition and contacts       | Armament, target readout and radar                                                 | Flight guidance takes over the automatic target screen. Damage remains visible                              | Weapons, Ops and ship systems                 |
| Terrain, stopping point and clearance       | Peripheral flight path profile                                                     | The forecast chooses the first hazard                                                                       | Plot and expanded maneuver readings           |
| Immediate action and captions               | Forward warning and fitted annunciator                                             | Collision replaces routine captions and incorporates the associated call. Separate warnings remain eligible | Countdown, map warning and escape cue         |

**Matched views.** Solo Main, P-8 Peregrine, Chrome 159, 1366 × 768. These are separate
runs with matching starts and camera changes during live flight. The Pelagos cruise
control uses the ordinary Solara spawn at rest. The other cases use a practice drone
or the existing Rime ridge and survey arrival starting conditions. The intervention
sets up the scene. The running game computes every warning and flight command.

| Task                   | Chase before                                                     | Chase after                                                    | Cockpit before                                                     | Cockpit after                                                    |
| ---------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Pelagos cruise display | [Before](../verification/milestone-19/before-cruise-chase.jpg)   | [After](../verification/milestone-19/after-cruise-chase.jpg)   | [Before](../verification/milestone-19/before-cruise-cockpit.jpg)   | [After](../verification/milestone-19/after-cruise-cockpit.jpg)   |
| Drone lock             | [Before](../verification/milestone-19/before-combat-chase.jpg)   | [After](../verification/milestone-19/after-combat-chase.jpg)   | [Before](../verification/milestone-19/before-combat-cockpit.jpg)   | [After](../verification/milestone-19/after-combat-cockpit.jpg)   |
| Rime manual intercept  | [Before](../verification/milestone-19/before-approach-chase.jpg) | [After](../verification/milestone-19/after-approach-chase.jpg) | [Before](../verification/milestone-19/before-approach-cockpit.jpg) | [After](../verification/milestone-19/after-approach-cockpit.jpg) |
| Rime automatic final   | [Before](../verification/milestone-19/before-landing-chase.jpg)  | [After](../verification/milestone-19/after-landing-chase.jpg)  | [Before](../verification/milestone-19/before-landing-cockpit.jpg)  | [After](../verification/milestone-19/after-landing-cockpit.jpg)  |
| Rime ridge warning     | [Before](../verification/milestone-19/before-danger-chase.jpg)   | [After](../verification/milestone-19/after-danger-chase.jpg)   | [Before](../verification/milestone-19/before-danger-cockpit.jpg)   | [After](../verification/milestone-19/after-danger-cockpit.jpg)   |

On Rime at 76,280 s, **Shift+Tab** cleared Pad 1 manually. **C** preserved Intercept,
the manual clearance and the **Z** pin. A second **Shift+Tab** handed the same berth
to automatic control. Both cameras showed Final with the original pin. At the ridge
start at 242 s both cameras gave **R · Climb**. Climbing restored the pinned display.

The [interruption replay](../verification/milestone-19/priorities.json) starts 260 m
behind a stationary drone. Compare [locked](../verification/milestone-19/engaged-chase.jpg),
[closing in Chase](../verification/milestone-19/interrupted-chase.jpg),
[closing in cockpit](../verification/milestone-19/interrupted-cockpit.jpg) and
[after braking](../verification/milestone-19/restored-cockpit.jpg). Both views gave
**S · Brake**. Double-tapping **S** restored the combat sight with the same lock,
Pelagos destination and instrument pin. Run against loopback Vite with the existing
[Playwright setup](../playtesting/README.md).

```sh
node --import tsx scripts/verifyInstruments.mjs http://127.0.0.1:43170 test-results/priority priorities
```

The [Peregrine layout run](../verification/milestone-19/peregrine.json) checked AGL,
deck identity and primary bounds at 1024 × 720 and 1728 × 972 on Low and High in Chase,
cockpit and Full HUD. All 12 checks passed. These checks cover one hull. The full fleet,
multiplayer, timed blind flights and performance comparisons remain in 19.7.

### 19.2 · Adaptive sight and protected center

Coordinate the fixed nose reference, contact acquisition circle, aiming arcs, amber
chevron, flight path marker, trajectory gates and impact cross. Preserve the difference
between where the ship points, where it travels and where it will hit.

| Situation                     | What the pilot sees at the center                                               |
| ----------------------------- | ------------------------------------------------------------------------------- |
| Ordinary flight               | Small nose reference and relevant velocity marker, with an open pitch ladder    |
| Contact acquisition or combat | Precise aiming reference, candidate or lock and relevant weapon cues            |
| Approach and landing          | Flight direction, alignment and drift, with a clear view of the pad or entrance |
| Collision risk                | Unmistakable first-impact point and any validated escape direction              |

When marks converge, simplify the sight, suppress decorative arcs and redundant rings,
thin or omit gates near the endpoint and move labels clear. Keep the true aim, velocity,
target and impact projections fixed. Retain a precise aim point during combat and restore
separate symbols as drift becomes significant. Avoid flicker at overlap thresholds.

**Accept when** a tight center crop remains readable with all text hidden. Check exact
alignment, a small offset, crosswind drift, bank, a locked target over a ridge and an
off-screen hazard in both cameras. Verify **Tab** acquisition, firing and the projected
impact still correspond to the real world positions. No stack of concentric sights or
gate through the impact cross should obscure the point of interest.

#### 19.2 · Main verification

Chase and cockpit use [one set of sight clearances](../../src/features/flight/camera/sightLayout.ts).
The fixed pip stays on the aim point. Short wings show small drift, opening into a
winged circle as the flight path separates. An impact cross takes precedence where
it overlaps the wings. A filled triangle on the edge of the sight indicates the
bearing of an off-screen threat. The escape instruction remains above the sight.

**Center crops with text hidden** · Solo Main, Chrome 159, 1366 × 768. These are
256 × 196 CSS pixel crops during live flight. The replay sets up the starting
poses, including initial sideslip in a crosswind over Rime. It leaves motion,
camera damping, hit detection and collision prediction to the game.

| Check                     | Chase                                                         | Cockpit                                                           |
| ------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------- |
| Aligned                   | [Chase](../verification/milestone-19/sight/aligned-chase.png) | [Cockpit](../verification/milestone-19/sight/aligned-cockpit.png) |
| Small offset              | [Chase](../verification/milestone-19/sight/offset-chase.png)  | [Cockpit](../verification/milestone-19/sight/offset-cockpit.png)  |
| Crosswind drift           | [Chase](../verification/milestone-19/sight/drift-chase.png)   | [Cockpit](../verification/milestone-19/sight/drift-cockpit.png)   |
| Banked flight             | [Chase](../verification/milestone-19/sight/bank-chase.png)    | [Cockpit](../verification/milestone-19/sight/bank-cockpit.png)    |
| Tab candidate             | [Chase](../verification/milestone-19/sight/offer-chase.png)   | [Cockpit](../verification/milestone-19/sight/offer-cockpit.png)   |
| Lock and lead             | [Chase](../verification/milestone-19/sight/lock-chase.png)    | [Cockpit](../verification/milestone-19/sight/lock-cockpit.png)    |
| Locked drone over a ridge | [Chase](../verification/milestone-19/sight/ridge-chase.png)   | [Cockpit](../verification/milestone-19/sight/ridge-cockpit.png)   |
| Off-screen hazard         | [Chase](../verification/milestone-19/sight/outside-chase.png) | [Cockpit](../verification/milestone-19/sight/outside-cockpit.png) |

The [measurements](../verification/milestone-19/sight/sight.json) compare the sight
against an independent projection through the live camera. The pip stayed centered.
The Rime impact cross was within 0.001 CSS pixels of the forecast endpoint in both
cameras. No trajectory or held-input gate crossed it. The drone lock survived the
warning. In separate Solara starts, **Tab** acquired the offered drone, its brackets
were within 0.1 CSS pixels of the projected target and **Space** reduced its shields.
The sampling and screenshot happen on successive frames, so drift can change between them.

Run with the same loopback Vite and Playwright setup as 19.1.

```sh
node --import tsx scripts/verifyInstruments.mjs http://127.0.0.1:43170 test-results/sight sight
```

### 19.3 · Open flight instruments and approach guidance

Integrate heading, pitch, speed, AGL and vertical speed visually with the horizon.
Replace the separate dark heading, speed, altitude, course and weather rectangles with
graduated scales, readable values and limit marks. Keep units and signs clear. Show pitch
on its scale and desired course as an index on the heading tape. Keep one destination
name and range, with an edge cue when it leaves the view.

Distinguish total velocity from ground speed, vertical rate from descent limit, and AGL
from reference altitude, hull clearance and pad height. Emphasize drift, gear, clearance
and safe sink rate near touchdown. Preserve orbital closing speed and lateral alignment.
Keep crosswind correction visible when useful. Escalate poor visibility, gusts and shear
without a permanent full-width clear-weather report.

Show who is flying separately from instrument selection and synthetic vision. Replace
the stacked mode buttons with compact, operable indicators. Retain **Z**, **T**, pointer
access, discoverable current state and a clear way back to automatic selection.

**Accept when** Port Helios appears once with its range and the pilot can tell which
way to steer. Check climb, descent, near-zero drift, gear changes, a sloping surface,
pad final and orbital alignment. Verify manual flight with automatic instruments and
autopilot with a pinned display. Read every critical value over cloud, snow and night.

#### 19.3 · Main verification

The [heading tape](../../src/features/flight/components/HeadingTape.tsx) carries an
amber course diamond or an arrow toward an off-scale course. The signed pitch index
moves to the other side of the ladder if the velocity or impact mark crosses it.
The [side scales](../../src/features/flight/components/PrimaryInstruments.tsx) put
ground speed opposite AGL. The vertical needle shares a scale with the amber limit
mark. On a surface pad final, the [shared reading](../../src/features/flight/flightScales.ts)
uses deck-relative V/S and the director’s requested vertical rate. Touchdown readiness
still comes from the approach director. The orbital director retains lateral and
vertical alignment, closing speed and drift.

**Main, solo Chrome at 1366 × 768.** The [scale replay](../verification/milestone-19/scales/scales.json)
used starting poses over a dry 1.57° Pelagos slope, then normal controls. Port Helios
appeared once at about 36 km, with a right turn of 10° during climb and a left turn
of 97° in descent. Both views retained the off-screen arrow. The replay checked
both gear states, drift below 1 m/s, pointer and keyboard selection, manual flight
with automatic instruments and autopilot with the display pinned. Label counts
measure visible DOM text. During an interruption, cockpit navigation retains
the name on the fitted screen, checked visually.

| Main flight          | Chase                                                                                  | Cockpit                                                                       |
| -------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Port Helios in cloud | [Climb](../verification/milestone-19/scales/climb-chase.jpg)                           | [Pinned autopilot](../verification/milestone-19/scales/pinned-cockpit.jpg)    |
| Off-scale course     | [Descent](../verification/milestone-19/scales/descent-chase.jpg)                       | [Descent](../verification/milestone-19/scales/descent-cockpit.jpg)            |
| Near-zero drift      | [Gear up](../verification/milestone-19/scales/gear-chase.jpg)                          | [Gear down](../verification/milestone-19/scales/drift-cockpit.jpg)            |
| Rime Survey at night | [Intercept](../verification/milestone-19/scales/solo-ridge-manual-Intercept.jpg)       | [Pad final](../verification/milestone-19/scales/solo-ridge-auto-ready.jpg)    |
| Solara Orbital       | [Offset intercept](../verification/milestone-19/scales/solo-offset-auto-Intercept.jpg) | [Alignment](../verification/milestone-19/scales/solo-offset-manual-Align.jpg) |

The [arrival runs](../verification/milestone-19/scales/solo.json) used fixture starts
and continuous flight from intercept through capture. Manual runs used keyboard
commands read from the visible director. Manual and automatic flights retained the
berth and full hull at both sites. Rime held 20 m visibility through the four pad
calls. The [Peregrine layout checks](../verification/milestone-19/scales/decks.json)
ran separately in Fleet Lab at 1024 × 720 and 1728 × 972 on both detail levels.

The production build and 318 focused tests passed. Two separate wind tests also fail
on the unmodified branch. They compare peak speed anywhere on final with the 3 m/s
touchdown limit. This phase keeps the existing approach and touchdown physics.
Full fleet, multiplayer and performance coverage remain in 19.7.

Use the 19.1 loopback setup to repeat the checks.

```sh
node --import tsx scripts/verifyInstruments.mjs http://127.0.0.1:43170 test-results/scales scales
node --import tsx scripts/verifyInstruments.mjs http://127.0.0.1:43170 test-results/arrivals solo ridge,offset
node --import tsx scripts/verifyInstruments.mjs http://127.0.0.1:43170 test-results/decks decks peregrine
```

### 19.4 · Contextual Chase HUD and instrument pages

Retire the global **Details** dropdown and **Full HUD** expansion. Replace them with
direct access to focused information using the existing Drive, Route, Weapons and Ops
pages where appropriate. Preserve keyboard and pointer access, visible focus, a clear
return to flight and the normal flight shortcuts. Keep emergency guidance available
while inspecting a page.

- Keep the ship schematic, fuel, hull and shield state compact. Surface low fuel,
  damage, faults and gear changes. Put manufacturer, model and specifications in ship
  management. Put burn, estimated range, acceleration and braking detail on Drive.
- Keep the radar and circular velocity instrument. Remove idle combat statistics,
  repeated all-clear messages, empty target panels and permanent key legends. Reveal
  charge, heat, ammunition, locks and threats as they become relevant.
- Put extended route and maneuver data on the navigation pages. Put gravity, density,
  solar elevation, storm details and snow depth with planetary information. Retain
  access to nearby sites without a floating underlined link over the scenery.
- Move general instructions to controls and contextual prompts. Keep the current
  **Tab** action unambiguous. Keep FPS and development diagnostics with developer tools.

**Accept when** inspecting fuel range leaves weapons, atmosphere and collision detail
unchanged. Check that pilots can still find every relocated value, change views, open
maps and radio, select targets, operate weapons and use parked services. Update the
flight manual, controls, weather references and browser replays as controls change.

#### 19.4 · Main verification

Chase keeps the ship gauges, circular velocity dial and radar. The top-left controls
select **Drive** (5), **Route** (6), **Weapons** (7), **Ops** (8) and **Planet** (9).
The fitted navigation display uses the same readings. Select **Return to flight**,
press **0** or press the active page key again. Map, camera, radio and jump handoffs
clear the page. Crew radio keeps priority over its number keys.

**Solo Main · Peregrine · Chrome 159 · 1366 × 768.** The [flight replay](../verification/milestone-19/pages/main-flight.json)
checked the chart overview, Drive and Route, acceleration, braking, hold, resume and
docking at Solara Orbital from the ordinary Main start. The pilot refueled in Chase,
opened Drive in the cockpit, returned to [berth services](../verification/milestone-19/pages/services.jpg)
and selected shield recharge. The [Pelagos replay](../verification/milestone-19/pages/main-landing.json)
followed the cockpit attitude cue, completed a manual touchdown in Chase, took off
with Tab and accessed gravity on Planet.

The [page replay](../verification/milestone-19/pages/pages.json) checked quiet
[Chase flight](../verification/milestone-19/pages/cruise.jpg) with the lock cleared.
Opening Drive left combat, landing and collision panels closed. The replay selected
and charged the railgun, inspected Ops, targeted Pelagos on the chart and checked
radio input priority. Main fixture starts covered a [nearby site](../verification/milestone-19/pages/planet.jpg)
on Pelagos, [Drive in the cockpit](../verification/milestone-19/pages/cockpit-drive.jpg)
and a [ridge warning](../verification/milestone-19/pages/warning-chase.jpg) in both
cameras. The central warning stayed visible while Route showed the turn and clearance
comparisons. A [combat interruption](../verification/milestone-19/pages/priorities.json)
retained the hostile lock, route and instrument pin through recovery.

Separate Planetary Lab starts checked fresh snow on Rime at 20 m visibility and
[storm identity on Boreal](../verification/milestone-19/pages/sky-snow.jpg).
The [layout replay](../verification/milestone-19/pages/decks.json) checked the
Peregrine at 1024 × 720 and 1728 × 972 on Low and High in Chase, cockpit and cockpit
with Drive open. Fleet-wide and multiplayer checks remain in 19.7.

### 19.5 · Fitted cockpits and projected glass

Use each ship's physical navigation, systems, armament and warning instruments for
persistent information. Fit the shared terrain profile to a readable display. Where
the panel is out of view or too small, use a compact alternative in the visible glass
area and avoid a second full plot. Respect canopy edges, struts, panel angles and the
manufacturer's visual identity.

Keep attitude, flight direction, essential speed and height cues, approach deviations,
time-critical warnings and recovery instructions in the forward view. A pilot in a
whiteout must never need to open a page or look down to avoid terrain. Keep the
multifunction pages usable through radio, combat, docking and travel transitions.

**Accept when** every fitted hull supports the same decisions as Chase. Check normal
seating and restricted sight lines. No free-floating desktop panels over the canopy,
no repeated full readouts on top of fitted screens and no lost cues on smaller windows.

#### 19.5 · Main verification

The navigation screen takes one terrain profile when its projected edges measure
at least 210 × 114 CSS pixels with 12 pixels clear around the window. A smaller
or occupied screen hands the trace to the glass left of the heading tape. The
approach director sits to the right. The speed and vertical scales stay above
the hull’s sill. **Page Up**, **Page Down**, **Next** and a click on the physical
screen cycle four readings at a time.

**Solo Main · Peregrine · Chrome 159.** From the ordinary start the
[flight replay](../verification/milestone-19/fitted/main-flight.json) held and
resumed the route to Solara Orbital, docked, refueled, opened Drive and returned
to [berth services](../verification/milestone-19/fitted/services.jpg) to recharge
shields. The [travel replay](../verification/milestone-19/fitted/fitted-travel.json)
opened Drive, jumped to Vesper, checked that page keys left transit alone and
opened [Route after arrival](../verification/milestone-19/fitted/arrival.jpg).

The [page replay](../verification/milestone-19/fitted/pages.json) used a Pelagos
starting pose to check the [fitted profile](../verification/milestone-19/fitted/fitted.jpg)
at 1366 × 768, opening and closing crew radio and the
[compact profile](../verification/milestone-19/fitted/compact.jpg) at 1024 × 650.
It also inspected Drive and Route during a
[Rime warning](../verification/milestone-19/fitted/warning-cockpit.jpg).
A separate [drone fixture](../verification/milestone-19/fitted/priorities.json)
checked the combat lock through a braking warning and recovery.

The [arrival replay](../verification/milestone-19/fitted/solo.json) used fixture
starts and ordinary flight controls from intercept to capture. Each flight switched
from Chase to cockpit at alignment. Manual and automatic flights retained full hull
at [Rime Survey](../verification/milestone-19/fitted/solo-ridge-manual-Align.jpg)
with 20 m visibility and [Solara Orbital](../verification/milestone-19/fitted/solo-offset-auto-Final.jpg).
On a clear orbital approach the berth takes precedence over distant terrain.

**Fleet Lab.** [156 layout checks](../verification/milestone-19/fitted/decks.json)
covered 13 hulls on Low and High at 1024 × 720 and 1728 × 972 in Chase, cockpit and
cockpit with Drive on its second sheet. Each frame had one profile location. Measured
cockpit rails, headings and compact plots fit the authored canopy bounds. Compare the
Bastion’s [navigation screen](../verification/milestone-19/fitted/bastion-1728-high-cockpit.jpg)
and [narrow glass](../verification/milestone-19/fitted/bastion-1024-high-drive.jpg).
These are layout checks. Multiplayer and the broader flight matrix remain in 19.7.

### 19.6 · One warning and one flight path profile

Use [shared collision guidance](milestone-18.md#shared-collision-guidance) for the first
hazard, severity, timing and feasible maneuver. Combine the instruction, visual caption
and time remaining into one dominant cue near the sight. For a validated climb, an
example is **▲ PULL UP · 3.2 s** with a compact **R** cue. Show braking when prescribed
and preserve the critical no-escape state. Never invent an escape instruction.

Let the physical annunciator reinforce severity. Keep terrain, current path, predicted
impact, stopping distance and brake point together on one scale. Reserve detailed
turn rates and margins for inspection. Keep timing and distance on the same forecast
sample wherever repeated. Cover the observed **565 m** warning versus **572 m** plot
discrepancy and identify different velocity references explicitly where they matter.

Keep proximity and altitude calls, all four voices, muted play, captions, screen reader
announcements and reduced motion. Avoid duplicate visual banners and repeated spoken
alerts. Preserve separate safety calls when they convey a different action.

**Accept when** a pilot with sound off can identify the hazard, urgency and available
action in one glance. Check terrain, water, structures and nearer traffic, safe braking,
late braking, climb, no escape, recovery and go-around. Verify the map, both cameras,
speech and profile agree, including during camera changes and automatic retries.

#### 19.6 · Main verification

**Solo Main · Chrome 159 · 1366 × 768.** The [warning replay](../verification/milestone-19/warnings/warnings.json)
started a Peregrine in a Rime whiteout with reduced motion and collision sound off.
The [Chase warning](../verification/milestone-19/warnings/ridge-chase.jpg) followed
the pilot into the cockpit. It stayed visible above [map search](../verification/milestone-19/warnings/search.jpg).
**Esc ×2** cleared the query and returned to flight. In the
[pull-up frame](../verification/milestone-19/warnings/pull-up.jpg), the glass and
navigation screen both read **513 m** with **2.9 s** remaining. Holding **R**
[cleared the warning](../verification/milestone-19/warnings/recovery.jpg).
The replay sampled the live values before each screenshot, so the numbers can
advance between the log and the image.

Each [voice replay](../verification/milestone-19/warnings/voices.json) checked
playback of the terrain and pull-up calls while the same single visual cue was
present. The audio tests cover interruption, muting, camera changes and repeated
crossings of the climb threshold. These checks cover playback state and captions.
Listening quality and screen reader pronunciation still need human review.

The [drone run](../verification/milestone-19/warnings/priorities.json) checked
[braking](../verification/milestone-19/warnings/brake.jpg) and lock restoration.
During [page inspection](../verification/milestone-19/warnings/inspection.jpg)
the profile moved to the glass. **Route** holds the turn, clearance and brake
margin readings. The 565 m versus 572 m discrepancy came from retaining an impact
marker for a whole terrain scan. The [session regression](../../tests/flightSession.test.ts)
checks the intervening 50 ms sweep against the same terrain returns. Both ranges
now use that sweep. The profile uses surface-relative speed near terrain and
inertial speed in space.

The [arrival replay](../verification/milestone-19/warnings/solo.json) used fixture
starts and ordinary keys through capture. Manual and automatic flights switched
cameras at alignment and retained full hull at Rime Survey in 20 m visibility and
Solara Orbital. Session tests obstructed a cleared lane at both sites and checked
go-around or withdrawal, fresh automatic clearance and landing. The
[terrain](../../tests/terrainRadar.test.ts) and [warning](../../tests/collisionCue.test.ts)
tests also cover water, facilities, nearer traffic, late braking and loss of all
tested escape paths. The broader fleet and multiplayer checks remain in 19.7.

### 19.7 · Main flight, readability and performance verification

Use the [18.7 evidence](milestone-18.md#187--blind-flight-multiplayer-and-performance-verification)
as a baseline. Repeat matched flights in Main. Use Test Realms for reproducible setups
and label fixture-assisted runs separately.

- Capture paired full views and center crops before and after the Pelagos ridge,
  Port Helios approach, quiet cruise and an active engagement. Review clips through
  transitions for jumping scales, flashing cues, obscured targets and duplicate text.
- Fly Rime Survey in a night whiteout and a clear control. Repeat manual and automatic
  arrivals at Rime and Solara Orbital, including handover, aborted final, withdrawal
  and retry. Check synthetic vision on and off, muted captions and reduced motion.
- Repeat representative flights with two Main clients and reconnect. Verify equivalent
  cues in ordinary flight and a mission with matched inputs. Check map, pause, focus,
  travel, parked state, camera and page changes for stale overlays or stolen input.
- Exercise every fitted hull on Low and High at 1024 × 720 and 1728 × 972. Check
  projected overlap, contrast, keyboard access and actual readability alongside bounds.
  Include sunlit snow, night, forest, dust, rain and star fields.
- Compare matched frame times, draw calls, memory and HUD updates with capture disabled.
  Keep 10 Hz telemetry and smooth camera projections. Record hardware, viewport, browser,
  console findings, regressions and coverage limits.

**Accept when** the evidence shows what the pilot can read and do in both views.
Include a human review of the center crops and blind flights alongside automated
projection, priority, input and layout checks. Record remaining issues before marking
phases verified in the tracker.

#### 19.7 · Flight results

**Automated checks complete. Pilot review pending.** Open the
[review page](../verification/milestone-19/review/index.html) locally in Chrome.
Check the eight pairs at native size, open the crops for the whole screen and
watch the camera changes and blind flights. Record any missed prompt, target,
unstable scale or repeated alert with the camera and timestamp. Leave 19.7 open
until a pilot has reviewed both the sight and blind flight.

**Main comparisons.** The [reference](../verification/milestone-19/review/before/comparison.json)
used an archive of 8e9d5e4d. The [redesign](../verification/milestone-19/review/after/comparison.json)
used the same start fixtures and keys. Full views are 1366 × 768 and sight crops
are 512 × 320. They sample live motion separately. Recordings are silent at
1100 × 618 and 25 fps. The ridge recovery and Helios intercept are separate runs.

- On the wooded [Pelagos slope](../verification/milestone-19/review/after/ridge-chase.jpg)
  the amber impact cross occupies the sight. The action and time stay above it.
  In the [cockpit](../verification/milestone-19/review/after/ridge-cockpit.jpg)
  the warning sits above the crop. Use the full view to check it. **R** cleared
  the hazard. The [muted replay](../verification/milestone-19/review/warnings.json)
  kept one warning through map search, Escape, camera changes and pull-up under
  reduced motion. The map and profile agreed on range.
- [Port Helios](../verification/milestone-19/review/after/helios-cockpit.jpg)
  showed manual clearance and corrections against the skyline. The
  [quiet coast](../verification/milestone-19/review/after/cruise-chase.jpg)
  used the normal Solara start. In [combat](../verification/milestone-19/review/after/combat-cockpit.jpg)
  the practice drone lost shields under fire. It is small against the station.
  The [projection replay](../verification/milestone-19/review/sight.json)
  measured under 0.03 px of lock error and under 0.001 px of impact error in
  the sampled views. No repeated warning or lost lock was apparent in the
  sampled transitions. The recordings cannot rule out single-frame artifacts.

**Main arrivals.** Times in seconds run from the first sampled clearance to
landed. The [solo](../verification/milestone-19/review/solo.json) and
[two-client](../verification/milestone-19/review/two.json) browser replays
used a fixture to place the ship and clock. The manual pilot followed the
visible key prompts. Automatic flight used Shift+Tab to hand over the same
clearance. Both switched from Chase to cockpit at alignment without opening a page.

| Start                                                                                               | Solo manual | Solo automatic | Two clients manual | Two clients automatic |
| --------------------------------------------------------------------------------------------------- | ----------: | -------------: | -----------------: | --------------------: |
| [Rime Survey · 20 m](../verification/milestone-19/review/solo-ridge-manual-ready.jpg)               |        38.1 |           42.7 |               38.4 |                  42.6 |
| [Rime Survey · 100 km](../verification/milestone-19/review/solo-clear-manual-ready.jpg)             |        37.6 |           42.8 |                  — |                     — |
| [Solara Orbital · lateral offset](../verification/milestone-19/review/solo-offset-manual-ready.jpg) |        20.1 |           22.5 |               20.5 |                  22.8 |

All ten arrived with full hull on Pad 1 or Hangar 9. Both Rime starts were at
night. Each Rime flight showed 100, 50, 20 and 10 m pad captions in order
without a collision warning. The [second client](../verification/milestone-19/review/two-ridge-auto-Final.jpg)
was an SDK observer in a loopback Main room. Only the pilot rendered a view.
The [network tests](../../tests/approachNetwork.test.ts) exercised competing
clearances, disconnect and reconnect at both sites. The [transfer tests](../../tests/blindFlight.test.ts)
covered four changes of control, aborted finals and second clearances. The
[session tests](../../tests/flightSession.test.ts) forced obstructed corridors,
withdrawal and automatic retry. These are separate from the recorded landings.

The [mission comparison](../../tests/storyActivities.test.ts) matched ordinary
Main, an accepted radio activity and the survey replay under identical descent
and lift inputs, then compared an active ridge warning, impact, stop and profile
scale in both cameras. The [ordinary Main run](../verification/milestone-19/review/main-flight.json)
held and resumed flight, docked at Solara Orbital and returned from Drive to berth
services. [Travel](../verification/milestone-19/review/fitted-travel.json)
cleared Drive, protected transit input and opened Route after arrival. The
[page](../verification/milestone-19/review/pages.json) and
[focus](../verification/milestone-19/review/focus.json) replays covered radio,
map, pause and keyboard focus, including fullscreen in the transition lab.

**Readability.** The [daylight run](../verification/milestone-19/review/daylight.json)
found the [clearance prompt crossing the canopy](../verification/milestone-19/review/before/sunlit-cockpit.jpg)
and gear repeated overhead. Clearance and landing guidance now use the right
glass column. The overhead display yields to the gear scale and the profile's
speed footer. The [corrected view](../verification/milestone-19/review/after/sunlit-cockpit.jpg)
and [small view](../verification/milestone-19/review/after/sunlit-small.jpg)
show sunlit snow at 20° solar elevation. The prompt cleared heading and altitude
at 1024, 1366 and 1728 pixels wide. Blur stopped a held throttle adjustment and
focus restored input. [Both whiteout runs](../verification/milestone-19/review/whiteout-repeat.json)
passed again after the correction.

All [156 fleet lab layouts](../verification/milestone-19/review/decks.json)
passed on Low and High at 1024 × 720 and 1728 × 972 across 13 fitted hulls.
Chase, cockpit and [Drive sheet 2](../verification/milestone-19/review/bastion-1728-high-drive.jpg)
had one profile. The measured scales, heading and glass profile stayed in bounds
without mutual overlap. Enter and Page Down operated the fitted page.
The lowest light-to-dark ratios inside the two digit regions were 14.95 on
[Osprey speed](../verification/milestone-19/review/osprey-1024-high-cockpit.jpg)
and 15.40 on [Gantry height](../verification/milestone-19/review/gantry-1024-low-cockpit.jpg).
These compare the 95th and 5th percentiles of linearized JPEG luminance with
a 0.05 offset. They include shadows and scenery. They cannot establish reading
accuracy. The small labels on angled panels deserve particular scrutiny. The
lab's Test Controls tab also touches the Gantry overhead label at 1024 px.

[Weather lab](../verification/milestone-19/review/weather.json) samples cover
[Boreal snow](../verification/milestone-19/review/sky-snow3180.jpg),
[Cairn dust](../verification/milestone-19/review/sky-dust.jpg),
[Thalassa rain](../verification/milestone-19/review/sky-rain.jpg),
[night](../verification/milestone-19/review/sky-night.jpg) and
[forest mist](../verification/milestone-19/review/river-mist.jpg).
These exercise backgrounds separately from the fitted fleet matrix.

**Capture-free timing.** Apple M2 Pro, 32 GiB, headless Chrome 159.0.8154.113,
WebGL via Metal, Vite development server, 1366 × 768, DPR 1, High.
Each pass timed 12 seconds of the same character-lab automatic Rime approach
at 76,280 s. Frame intervals come from animation callbacks. Draw and memory
peaks are sampled roughly every 300 ms.

| View                                                              | Synthetic vision | p50 / p95 / p99 (ms) | HUD updates | Peak draws | Peak triangles | Peak JS heap |
| ----------------------------------------------------------------- | ---------------- | -------------------- | ----------: | ---------: | -------------: | -----------: |
| [Chase](../verification/milestone-19/review/bench.json)           | Off              | 16.7 / 16.8 / 16.8   |         120 |        135 |        430,291 |    216.3 MiB |
| Chase                                                             | On               | 16.7 / 16.7 / 16.8   |         120 |        155 |        458,099 |    228.1 MiB |
| [Cockpit](../verification/milestone-19/review/bench-cockpit.json) | Off              | 16.7 / 16.7 / 16.8   |         120 |        130 |        423,310 |    226.9 MiB |
| Cockpit                                                           | On               | 16.7 / 16.7 / 16.8   |         120 |        150 |        451,462 |    228.3 MiB |

All four measured 721 frames and 10 Hz publication. Chase peak draws and p99
matched [18.7](milestone-18.md#matched-performance). The final Chase pass with
the grid on peaked 7.9 MiB above 18.7. An [earlier pass](../verification/milestone-19/review/bench-first.json)
peaked at 218.7 MiB. Both views held geometry, texture and cached terrain counts
across 12 grid toggles. No worker failures or browser console errors or warnings
were recorded in the completed replays. Short, display-limited samples leave
sustained memory use, GPU headroom and other hardware unverified.

**Regression follow-up.** The initial run passed 4,451 of 4,461 tests. All ten
failures reproduced on 8e9d5e4d with the same assets. After the fixes,
`npm test -- --maxWorkers=3` passed all 4,461 tests across 255 files.

- The instrument approach enters final about 40 m above the pad. The wind tests
  now check room to brake above the flare, the original 3 m/s and 1 m centering
  limits in the last 4 m, and actual contact velocities before pad lock. At Rime
  Survey, the empty Peregrine and 8 t Mule in calm air, crosswind and shear all
  stayed below 2.2 m/s in the flare and touched down at 0.20–0.32 m/s. A separate
  fixture-assisted Main replay landed on pad 1 with 20 m visibility and full hull.
- Boarding contacts now follow the production surfaces on Mule, Wayfarer, Bastion,
  Gantry, Parallax, Harrow and Finch. The 4.5 cm tolerance is unchanged. All seven
  and the Tern completed exit and reboarding from parked Main saves at Solara Orbital.
- Lighting coverage follows the fleet catalogue (13 flyable hulls and two capitals).
  The Tern now carries all nine shared light mounts. Its GLB grew from 2,854,184 to
  2,913,060 bytes and each static LOD gained three draws. The Asset Library reported
  57, 12 and 11 total draws at the three levels in Chrome 159 on the M2 Pro at
  1440 × 900. These are isolated showroom samples. The Main takeoff check verified
  loading and controls without measuring sustained frame times.

The flight replays sample keyboard and instrument behavior. They do not measure
human workload or prove that a pilot can read every cue in time.
