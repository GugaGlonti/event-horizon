# Milestone 19 — HUD & Cockpit Redesign

**In progress · 1 of 7 phases verified** · [Milestone index](README.md) · [Roadmap](../roadmap.html) · [Current flight manual](../flight-manual.md#instruments-and-collision-warnings)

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

**Reading inventory.** The locations below describe 19.1. The dedicated scales and
computer page changes in later phases remain planned.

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
