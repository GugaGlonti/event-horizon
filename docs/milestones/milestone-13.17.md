# 13.17 · Slipstream Flight Instruments

**Main Universe · Chase and all twelve fitted cockpits**

The pilot should recognize the same instruments after pressing **C**. Use the
[flight manual](../flight-manual.md#instruments-and-collision-warnings) for controls.
This is a presentation change. The pilot, autopilot, weapon simulation and collision
forecast retain their existing authority.

## 13.17.1 · One instrument style

Chase keeps its circular throttle, projected radar and braking trajectory. The exact
speed counter, segmented scales, aiming arcs, type and manufacturer colors carry across
to the flight deck. Meridian uses green, Foundry amber, Aster blue and Cinder coral.
The tactical lighting state and critical warnings take priority. Keep static texture,
matte faceplates, existing signal lighting and reduced motion.

## 13.17.2 · Cockpit computer

The navigation aperture on every ship accepts Drive, Route, Weapons and Ops pages.
Speed and throttle stay in the footer. The normal flight page shows acceleration,
braking, automatic speed changes and the higher rate. Ground tracks use surface
distance and bearing. The route page adds target elevation and autopilot braking range.
Returning to the normal instrument restores contextual navigation or combat data.
Hyperspace temporarily owns the display. The optional Full HUD keeps extended
diagnostics and keyboard guidance available.

## 13.17.3 · Targeting and safety

A combat lock puts range, closing rate, target condition, tight turn speeds and
weapon state on the flight console. Keep lead, lock and railgun charge at the sight.
Compare both cameras in [Duel](../playtesting/README.md#combat-arena). Check the
braking plot on a closing path and a clear 100,000 m/s pass in the
[Flight Range](../playtesting/README.md#flight-range). Collision guidance and
final landing cues stay in the windshield even with a page selected.

## 13.17.4 · Communications and docking

Move routine contract progress and wing orders to the flight deck. Incoming messages,
time-sensitive operations and action prompts remain available. The left switch panel
opens the crew radio. The right panel follows the station approach command. The overhead
strip reports berth availability and alignment. The navigation instrument takes calls,
displays captions and offers services, repair confirmation, suit checks and departure
when parked. Pointer input follows the actual surfaces. Keep keyboard and screen reader
access, Chase controls and the existing pilot authority. The fitted deck owns the seated
view while docked. The boarding rig resumes when the pilot leaves the seat.

## Verification

- In fresh desktop Chromium contexts, loaded the twelve ships in solo Main, using
  disposable local fleet saves for the other hulls. Switched through each page and
  checked both cameras at 1600 × 900, with cockpit checks at 1024 × 650.
- Flew Main's Peregrine from the Pelagos start to Manta Pad 01 at Solara Orbital
  using the map and autopilot. Checked the radio, docking actions and exit to walking.
  The boarding seat no longer covers the fitted dash. Checked the expanded HUD,
  map return and the higher acceleration rate.
- Flew toward Pelagos in Main and checked the prepare, brake, braking and clear
  states. The Flight Range's fitted Peregrine kept the plot off the windshield on
  the full-speed flyby. Checked the Survey landing start and a Harrow railgun charge
  in Combat Arena's Duel. These scenario starts use the same presentation as Main.
- Checked the four tracker phases, aggregate counts and document link with empty
  browser storage. The production build and 270 focused tests passed. One offline
  walking case exceeded five seconds under load. The seven suites passed together
  with a 25-second timeout and no changes to project test settings.
- Rechecked the physical switches in solo Main. Selected Solara Orbital, engaged
  auto-land, held and resumed, refuelled, checked shields and took off. A second
  Peregrine with a disposable damaged fleet save confirmed a 203 CR repair at
  Manta Pad 01. Verified the full hull, exact debit and handoff to walking.
- Opened the physical COM switch and selected Pip by pointer on all twelve hulls
  at 1600 × 900. Checked the caption at 1024 × 650 and closed each call.
  A disposable Port Helios save verified the surface gear page, Expedition suit
  selection and return to Services. Also checked Chase radio, replies, reveal,
  returning to a pinned page, Full HUD and map suppression. The production build and 317 tests in nine focused suites passed
  with a 25-second test timeout.
- These checks cover local browser play. They do not measure performance, test
  network play or cover every mission, loadout and atmospheric condition.
