# Event Horizon playtesting

See [Terrain, growth and foundations](../terrain-growth.md) for urban plans, shared support and the terrain inspection replay.

See [Procedural cities](../procedural-cities.md) for the six comparison cameras, ride replays and Main street returns.

Use a desktop browser with WebGL 2 and a keyboard. Run `npm ci` and `npm run dev`, then open the
printed URL. Select a realm to load its flight deck. Production exposes **Play** with **Main Universe** and **Chapter I**.
Development adds **Test Realms** and **Development Tools**. Press **Esc** and choose
**Return to realm selection** to leave. Loading can be cancelled from the loading screen.
Keep the default Vite mode for switching and memory tests. The optional `--mode editing`
enables React Fast Refresh, whose runtime retains unmounted Fiber canvas roots.

For parallel playtests, give each Vite server a different port, for example
`npm run dev -- --port 43177`. Each port has its own dependency cache so a rebuild
on one server leaves the other server's React and Three.js bundles intact.

## Choose a realm

Click a card or use Tab, the arrow keys, Home and End to focus it. Press Enter to open
it. In a narrow window the Test Realms scroll together. Use the wheel, arrow buttons
or slider. Play and Development Tools stay in place.

**Search realms** accepts realm names and task names. Enter opens a single match.
With multiple matches, Enter or Down focuses the first one. Escape in the search
box or **Clear search** restores the full list. Leaving or cancelling a launch restores
the search, scroll position and selected card.

- **Walking** opens **Characters & Walking** with the Walking Scenarios catalogue.
  Choose a local course, a ship or surface start, or resume a saved parked visit.
- **Wardrobe** opens the flight pilot's fitting editor. **Save pilot** commits the
  draft to this tab. **Compare motion** opens the side-by-side player.
- **Interiors**, **Landing Spots** and **Reuse** open the corresponding library tools.
  **Characters & Interiors** and **Landing** offer separate inspection and practice actions.
- **Chapter I** under Play opens the public chapter. For an authored start, open
  **Story & Missions → Esc → Laboratory**, pick a Chapter I sequence and choose
  **Start scenario**.

| Realm                       | Use it to test                                                                                         | Starting scenarios                                                                                  |
| --------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Main Universe               | Compatibility, full-distance travel, normal flight, landing and multiplayer                            | Existing ten-system galaxy, restored from the last visited system or started in Solara              |
| Story & Missions            | [Start a chapter or find a contact](#story--missions), fly and inspect the journal                     | Continue the tab's trial or start fresh at Manta Pad 01                                             |
| Flight Range                | Acceleration, throttle, brakes, cameras, ship detail and engine effects                                | [Single throttle](#flight-range), original course, braking, Pelagos and Kestrel inspection          |
| Asset Library               | Inspect architecture, production models and usage                                                      | Construction scenes, 3D showroom and statistics                                                     |
| Characters & Walking        | Test movement, boarding and crew interactions                                                          | Walking Scenarios in the shared character stage, including courses and parked visits                |
| Shipyard & Fleet            | Buy and refit ships, trade and issue squadron orders                                                   | Shipyard approach, repairs, insurance and Daybreak                                                  |
| Planets & Terrain           | Entry and ascent, LOD transitions, terrain coverage, landing and seven world archetypes                | Eight Pelagos starts, a Lyra → Pelagos handoff, Concord, Cairn, Serein, Rime, Pyra and Nacre        |
| Cities & Weather            | City generation, district streaming, approach and weather                                              | Port Helios high approach, low flyover and active weather, plus Serein at day, dawn, dusk and night |
| Landing & Docking           | Assisted approach, pad reservations, geometry clearance and takeoff                                    | Solara Orbital hangar, Vesper external berth and a Pelagos surface pad                              |
| Combat Arena                | Practice, production AI patrols, collidable asteroid traversal and combat rendering                    | [Patrol zones, practice, duel, dogfight, survival, custom and debris](#combat-arena)                |
| Ground Combat               | Practice with the pistol, rifle and melee on Pelagos and test P-8 boarding                             | [Yard, range, movement course, parked ship and airborne approach](#ground-combat)                   |
| Hyperspace & Multiplayer    | Masked destination handoff, failure recovery, rings, reconnect, contention, PvP and cooperative combat | Solara, Vesper and Aether with shortened chart distances, plus a Nacre ring start                   |
| Sandbox                     | Bounded experiments with debris and existing planetary and station layouts                             | Up to eight collidable rocks, Pelagos with custom altitude and heading, or Solara Orbital           |
| [Performance](#performance) | Compare saved rendering benchmarks, flight stages and screenshots                                      | Read-only reports from Solara Orbital, Port Helios and the Flight Range                             |

The `panels` browser suite exercises scenario selectors and resets in flight realms.
The `controls` suite checks the Main HUD, arena encounters, on-foot controls and chamber shortcuts.

## Ground Combat

Open **Ground Combat** or [launch Free exploration](http://127.0.0.1:43170/?realm=ground-combat&scenario=free)
on the development server. You start outside the armory at the Solara Ground Training
Facility. The P-8 is parked behind you. This solo visit uses a disposable fleet.

[Launch Duel](http://127.0.0.1:43170/?realm=ground-combat&scenario=duel)
or walk west from the armory yard for sections A–E. Approach F from the
east side of the pad. Step inside an entrance, capture the mouse, hold
right mouse and shoot the green **Ready** button. Move clear of the board
during the three-second countdown. Shoot **Abort** to clear the exercise
or shoot blue **Complete** to retry. The board keeps your last result.
For Extraction, reach the P-8, board with **F** and take off with **Tab**.

For [Raven flyby](http://127.0.0.1:43170/?realm=ground-combat&scenario=raven),
shoot **Ready** and step right into the centre aisle. Leave the raven alive
for about seven seconds to see the full pass. It needs a clear approach
and at least nine metres of separation to launch. Change **Loadout**
to try another gun. **DUELS=flight** checks the full cycle with a pistol.

[Animal traversal](http://127.0.0.1:43170/?realm=ground-combat&scenario=traversal)
opens beside the east lane. A grizzly carrying Horizon passes through
the doorway, ducks under the canopy, climbs and descends the ramps and
crosses the broken paving. Follow along the outside stripe. The patrol
turns around at each end. Shooting nearby or wounding the animal starts
normal combat. Pick **Species** and **Loadout** to observe another rig.
**DUELS=traversal** checks the outward route and turn in the browser.

Under **Esc → Laboratory → Ground PvE · opponents and diagnostics**,
choose a count, species, loadout or difficulty and start the scenario.
Try Day, Night or Rain. The five overlays show health, awareness, vision,
paths and spawn points. Leave the defaults for the six-section browser
replay. **DUELS=1** plays the shepherd, jaguar and grizzly. **DUELS=rigs**
plays the cobra, gorilla, raven and crocodile. **EXTRACT=1** checks
boarding and departure with one surviving melee opponent.

- Use **WASD** to walk, **Shift** to run, **Space** to jump and the **arrow keys** to
  orbit the camera. **C** recenters the view. Fire from the line at the nine
  lanes from 5 to 1,000 m. Check accuracy, points and projectile travel time.
  Reset the scenario to clear scores.
- Capture the mouse. On foot, tap **Tab** to draw or holster. Hold **Tab** for
  200 ms, move left for the pistol, right for the rifle or up for melee, then
  release. Center or **Esc** cancels. **1** selects the carried sidearm.
  Hold left mouse for Wasp, Raptor or Vulcan. Hold Nova for at least 0.42 s
  and release. A Tempest click fires up to three pulses. Click once per
  shot for the other models. Press **R** to swap cells or fire until empty
  for automatic reload. Press **E** by a dispenser to refill both reserves.
- At the [turntable](http://127.0.0.1:43170/?realm=ground-combat&scenario=inspection),
  press **E** to enter or leave inspection. In the armory, hold **Tab** and
  scroll over a firearm sector. Release to equip it. At the
  [spread board](http://127.0.0.1:43170/?realm=ground-combat&scenario=energy),
  compare Cerberus fragments, sustained recoil and instant Spectre hits.
  Repeat with the Night preset. See [measurements and remaining checks](../milestones/milestone-15.md#157-verification-record).
  Run `npm run verify:realms -- http://127.0.0.1:43170 energy` for both
  lighting passes or `npx tsx scripts/measureArsenal.ts` for handling data.
  For loopback load use `LOAD_SCENARIO=walking LOAD_GROUND_FIRE=1 LOAD_SECONDS=6 npm run test:load -- 2 8 16`.
- Try [Throwables · distance rings](http://127.0.0.1:43170/?realm=ground-combat&scenario=throwables).
  Hold Tab, point straight down and scroll. Release Tab. Hold right mouse
  to aim and click once. The markers sit 4, 8, 12 and 16 m from the start.
  Use the armory for enclosed bounces, the raised course for downhill
  throws and the three dummies for blast falloff. Refill at the armory
  supply points. Reset the scenario to clear active effects.
- Start at the [Sniper range](http://127.0.0.1:43170/?realm=ground-combat&scenario=precision).
  Scope with right mouse and scroll through 2×, 4× and 8×. Aim above the
  300, 500 and 1,000 m plates to compensate for gravity. Adjust sway and
  sensitivity in **Esc → Controls → Ground Combat**.
- In [Melee practice](http://127.0.0.1:43170/?realm=ground-combat&scenario=melee),
  click for a bite, click again after the cooldown for a scratch or hold
  for 0.55 s and release for a charged bite. Sprint forward and click to leap.
- Start at [Armory and first aid](http://127.0.0.1:43170/?realm=ground-combat&scenario=armory)
  with 40 HP. Hold Tab and point lower left for MedShot or lower right for
  Adrenaline. Release and watch the dose count and cooldown. **E** at First
  Aid restores both supplies. Inside the armory, scroll over either firearm
  slot to browse owned models and **Unequipped**. Walk out to check the lock.
- Follow amber arrows east to climb the stairs and descend the ramp. Use the marked
  route around the low tunnel. Follow the mint lines through the armory to Pad 01.
  At the exit marker press **F** to board the P-8 and **Tab** to take off.
- In **Esc → Laboratory** choose a scenario and **Day**, **Night** or **Rain**, then
  **Start scenario**. **Reset scenario** restores the active start and environment.
  **Ship arrival** starts seated on the pad. For a full landing, choose **Approach and
  landing**, press **Tab** for autopilot and **F** after landing to exit.
- On foot, choose **Walking collision and paw contacts** under **Visual overlay**.
  Amber outlines show obstacles, mint outlines show the pilot and yellow dots mark
  the four support probes while grounded.
- Click the view to capture the mouse. Hold the right button to aim and press
  **Q** to switch shoulders. Hold **Shift + W** and right-click mid-run. The
  pilot should aim and slow down. Release the right button to resume running.
  Press **Alt** to release the cursor. For a cover check, stand behind the
  equipment counter and aim at lane 02. The crosshair
  stays on the target while **BLOCKED** indicates that the barrel path is
  obstructed. Strafe away from the counter to clear it.
- **Visual overlay → On-foot aim, cover and facing** shows the camera position,
  sight distance, aim point, range from the muzzle, pilot heading and the first
  obstruction. Positions use metres in the current walking frame. Repeat at
  [night on lane 01](http://127.0.0.1:43170/?realm=ground-combat&scenario=range&time=36900).

Run the [15.1 visit](../milestones/milestone-15.md#1518--diagnostics-browser-checks-and-performance)
and [15.2 aiming checks](../milestones/milestone-15.md#1528--aiming-exercises-diagnostics-and-verification)
with the browser prerequisites below. Use the port printed by Vite. The aiming
checks need a desktop browser that grants pointer lock. Add **PISTOL=1** for
[15.3](../milestones/milestone-15.md#153--basic-pistol) live fire, reloading
and resupply at the range or saved ammunition in Main. The **arsenal** replay
checks Viper, Horizon and melee in one visit. Add **ARSENAL=1** to the Main pistol
check to verify weapon switching and both cells. Repeat the Main check
with **MAIN_SITE=orbital** for Solara Orbital.

Run **inventory** for the injured pilot, injector slots, armory collection
and field restrictions. **SUPPLIES=1** extends the Main walk at either
clinic port. Equip and fire Spectre beside the ship, use Adrenaline, refill
at reception, read the gun shop counter, equip Lancer and reload the visit
before walking back to board.

```bash
npm run verify:realms -- http://127.0.0.1:43170 ground-combat
npm run verify:realms -- http://127.0.0.1:43170 ground-aim
PISTOL=1 npm run verify:realms -- http://127.0.0.1:43170 ground-aim
npm run verify:realms -- http://127.0.0.1:43170 arsenal
npm run verify:realms -- http://127.0.0.1:43170 inventory
npm run verify:realms -- http://127.0.0.1:43170 throwables
npm run verify:realms -- http://127.0.0.1:43170 ground-pve
DUELS=1 npm run verify:realms -- http://127.0.0.1:43170 ground-pve
DUELS=rigs npm run verify:realms -- http://127.0.0.1:43170 ground-pve
DUELS=flight npm run verify:realms -- http://127.0.0.1:43170 ground-pve
DUELS=traversal npm run verify:realms -- http://127.0.0.1:43170 ground-pve
EXTRACT=1 npm run verify:realms -- http://127.0.0.1:43170 ground-pve
THROWS=1 SUPPLIES=1 MAIN_SITE=haven npm run verify:realms -- http://127.0.0.1:43170 solo-walk
SUPPLIES=1 MAIN_SITE=helios npm run verify:realms -- http://127.0.0.1:43170 solo-walk
SUPPLIES=1 MAIN_SITE=haven npm run verify:realms -- http://127.0.0.1:43170 solo-walk
ARSENAL=1 PISTOL=1 MOUSE_LOOK=1 MAIN_SITE=helios npm run verify:realms -- http://127.0.0.1:43170 solo-walk
```

## Combat Arena

Launch [Patrol zones](http://127.0.0.1:43170/?realm=combat-arena&scenario=patrol) in development.
Use **Test controls → Scenario** or **Esc → Laboratory** to select a drill and your ship.
**Opponent · factory fit** lets you keep the default Corsairs or pick the same factory
model for all opposing fighters. **Maximum cargo** in either ship list loads the most
whole tonnes allowed by the factory fit’s storage and mass limits. Target practice
always uses a drone. Factory ships start with full magazines and a cold gun.
Choose **Start scenario** to apply the selections. **Reset scenario** repeats the current setup.

- **Patrol zones** starts at rest with a 900 m clear area. Fly straight toward two scouts,
  left toward three interceptors or right toward five fighters. The numbers mark patrol sizes.
  The HUD counts contacts within sensor range. **N** cycles them and **X** releases
  the lock to see zone markers again. Head back toward **Safe start** to break contact.
- **Target practice** puts a stationary drone 260 m ahead. Destroy it once, then reset to repeat.
- [Duel](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel) starts with one fighter.
  Fly a [Swift](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel&trialShip=swift)
  and a [loaded Mule](http://127.0.0.1:43170/?realm=combat-arena&scenario=duel&trialShip=mule:loaded)
  against the same Corsair. Open **Test controls → Duel review** to see how long you
  stayed on target, how long the last recovery took and how much damage each pilot
  sustained. The result freezes on victory or defeat and clears on reset.
- **Dogfight** starts with three nearby fighters and ends when all three are destroyed.
- **Survival** starts with two fighters. Clear each wave to face three, five, seven and finally ten.
  There are eight seconds between waves. Hull damage carries over.
- **Custom · open space** (`arena`) and **Asteroid field** (`debris`) start clear of fighters.
  Fly solo or use **Hostile count → Start patrol** for 1–10 enemies. **Practice target**
  stages a drone. The fixed debris course keeps its eight collidable rocks.

Run the `arena` browser suite to check the peaceful starts, all seven modes, pilot and opponent selection,
weapons, targeting, and the absence of a combat shortcut on **B**.

## Flight Range

Choose **Flight Range** in development. Open **Test controls** at the top or
**Esc → Laboratory**, select a scenario, then choose **Start scenario**.
**Reset scenario** repeats the active start. These links use the default Vite port.
Speeds below assume the reference Kestrel. Choose **Ship · factory fit** to compare
the same start in any fleet hull. Full-speed starts use that ship's own limit.

| Start                                                                                             | What to try                                                                                     |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [Single throttle · marked course](http://127.0.0.1:43170/?realm=flight-range&scenario=continuous) | Tap W to approach the first gate, release to hold speed, then hold W past 5,000 m/s.            |
| [Full-speed braking](http://127.0.0.1:43170/?realm=flight-range&scenario=braking)                 | Start at 100,000 m/s. Hold S briefly, release, then double-tap S and compare the stop estimate. |
| [Pelagos orbital pass](http://127.0.0.1:43170/?realm=flight-range&scenario=orbital)               | Start at 2,000 m/s. Steer around the limb and pick your own speed.                              |
| [Pelagos atmospheric pass](http://127.0.0.1:43170/?realm=flight-range&scenario=atmosphere)        | Start at 300 m/s above the coast. Compare drag and steering as you climb.                       |
| [Solara · free flight to Cairn](http://127.0.0.1:43170/?realm=flight-range&scenario=solara)       | Start 30 km over Pelagos facing Cairn. Hold W to 100,000 m/s and release.                       |
| [Solara · Pelagos flyby](http://127.0.0.1:43170/?realm=flight-range&scenario=solara-approach)     | Start at 100,000 m/s. Keep your heading to skim the limb or brake early to approach.            |
| [Solara · Survey landing](http://127.0.0.1:43170/?realm=flight-range&scenario=solara-landing)     | Hold V from 250 m above Pelagos Survey Base to touch down. Press Tab for takeoff.               |
| [Original course](http://127.0.0.1:43170/?realm=flight-range&scenario=course)                     | Repeat the original gate layout with the same controls as Main.                                 |

All three Solara starts use the full system. Press **M** to select another destination.
Close the chart with **Esc** to fly manually. **GO** engages autopilot. The initial
target gives you a bearing and leaves you in control.

For an automated run, open [Cairn with the Swift](http://127.0.0.1:43170/?realm=flight-range&scenario=solara&trialShip=swift)
or [Cairn with the Mule](http://127.0.0.1:43170/?realm=flight-range&scenario=solara&trialShip=mule)
and press **Tab** from rest. Compare the maximum speed, ETA to approach and braking point.
Starting with a forward speed already set keeps it as the cruise limit.
Hold **W** or **S** and release to set a new limit. The planner slows for bends
and arrival. Double-tap **S** for position hold, then press **Tab** or **W** to
resume. Steer or press **Tab** during active guidance to take over.

On the manual Kestrel run to Cairn, watch **Surface**, **Stop** and **Brake in** under Navigation.
The countdown estimates how long you can coast before starting a straight stop.
**Prepare to brake** appears at five seconds. Double-tap **S** on **Brake now**
at two seconds, about **800 km** out at full speed. You cover 100 km each second
and need about 602 km to stop in clear space. The cue never brakes or limits speed.

On the Pelagos flyby, keep your heading. **Clear flyby** should change to
**Range opening** without a braking warning, even when the surface is closer
than the stop distance. **Vertical stop** is separate and applies to descent.

In Main and every Flight Range start, **W** accelerates and **S** brakes. Release to hold speed.
Double-tap **S** for a full stop, then hold **S** from rest to reverse. **A/D** strafe,
**R/V** lift or descend. Hold **Shift** with **W** or **S** for 2× acceleration or braking.
Release **Shift** mid-run to compare rates. The fitted speed limit stays the same.
Double-tap **W** and release to see **Auto Accel**. Tap **Shift** to toggle the amber
**×2** on and off. Press **S** once to cancel, then double-tap **S** for **Auto Brake**.
Check that each maneuver starts at 1× and clears its indicator on completion.
Flight trials stay clear of enemies. **1–4** select weapons and **Space** fires.
Shields remain available throughout flight.
Near-surface lift and station pad capture retain their shared procedures.

Run the `continuous` and `autopilot` browser suites for the configured starts.
Use `main-flight` in Main to check the contextual HUD, Drive and Route selection, throttle hold,
braking, route hold, resume and docking at Solara Orbital. Use `main-landing` for Pelagos touchdown and takeoff and `main` for a jump.
Run `node --import tsx scripts/verifyInstruments.mjs http://127.0.0.1:43170 /tmp/flight-pages pages`
for all five page selectors, radio and map handoffs, railgun charge and collision priority.
The replay starts in solo Main, uses fixture poses for the Pelagos and Rime flights,
then samples snow depth and storm identity in the Planetary Lab.
See [13.13](../milestones/milestone-13.13.md) for measurements and open tuning questions.

## Performance

Choose **Performance** or open [the archive](http://127.0.0.1:43170/?realm=performance)
on the default development server. The viewer reads saved results without starting a flight,
writing to a profile or recording a benchmark. **Realms** or **Esc** returns to the launcher.

- **Overview** ranks the seven routes by the selected metric. Select a row to compare its
  before and after results against the [13.11 budgets](../milestones/milestone-13.11.md).
  Green means the summary meets that target. Amber marks misses. Red flags FPS more than
  10% below target, costs over 25% above budget or any miss on a zero target. These display
  thresholds help triage routes. Release criteria still apply to every individual minute.
- **History** compares the selected report with its baseline or a compatible report's after
  results. Check individual minutes and shared trials before drawing conclusions. A dash
  means no valid score. Report medians and resource peaks stay separate.
- **Frame analysis** opens at the slowest interval of a separate diagnostic capture.
  Select a flight stage to inspect
  CPU timings. With matching local traces, move over the plot or use the arrow keys to
  inspect frame intervals and compare mean draws or triangles by scene group. Intervals
  crossing a stage boundary only appear in the full timeline. CPU categories can overlap.
  Rejected GPU queries provide no GPU cost estimate.
- **[3D trajectories](#3d-trajectories)** maps diagnostic captures to flight positions.
  Select a ranked hotspot or a numbered sample to inspect its location and measurements.
- **Screenshots** compares the report's saved pairs. Select a view and drag the divider,
  focus it and use the arrow keys, or open either full-resolution image.

The viewer discovers compatible paired 13.11 AC reports in [docs/benchmarks](../benchmarks)
and uses the [existing captures](../verification/milestone-13.11). The initial 13.11.1
study and older lighting reports use other formats. The optional frame traces live in
`test-results/13.11/` and are local to the checkout. Published scores and CPU summaries
remain available without them.

### 3D trajectories

Open [Port Helios docking](http://127.0.0.1:43170/?realm=performance&trajectory=surface&perfReport=13.11.2-review),
[Solara hangar approach](http://127.0.0.1:43170/?realm=performance&trajectory=approach&perfReport=13.11.2-review)
or [Solara takeoff](http://127.0.0.1:43170/?realm=performance&trajectory=takeoff&perfReport=13.11.2-review).
Choose **Before** or **After** and a metric. The view selects its highest value.
Drag to rotate, use **Top** or **Side** for a fixed view, or select a segment on the path.
Use arrow keys on **Trajectory sample** or expand **All samples** for the chronological table.
The address bar tracks the selected recording and sample. Sample numbers start at 1 in
each capture and need not correspond across runs. Compare flight stages and positions.

- **Port Helios** pairs the saved flight positions with the same run's frame profile.
  Each interval between render starts counts in the time window containing its end.
  The path stops at touchdown. The marker interpolates the longest interval's end
  for **Longest frame** and the window midpoint for other metrics. Positions are approximate
  because the harness samples every half second. Counts are window peaks.
- **Solara Orbital** uses position and geometry from the saved visual crossings.
  Their simulation timestamps cannot measure frame time. High workload alone does
  not establish a slowdown or its cause. Color thresholds are inspection aids.

The viewer reads matching files under `test-results/13.11/` on demand. Missing or
mismatched recordings stay unavailable. No flight, capture or benchmark command is needed.

#### Read-only automation

Use the development URL with `realm=performance` and the following parameters.

| Parameter    | Values                                                                             |
| ------------ | ---------------------------------------------------------------------------------- |
| `trajectory` | `surface`, `approach`, `takeoff`                                                   |
| `perfReport` | Report ID, such as `13.11.3`                                                       |
| `perfSide`   | `before` or `after`                                                                |
| `perfMetric` | `triangles` or `calls` on all flights, plus `peakMs` or `p95Ms` on surface docking |
| `perfSample` | One-based sample number. Omit to open the peak.                                    |

Wait for `[data-trajectory-state="ready"]` or `[data-trajectory-state="unavailable"]`.
The ready section exposes `data-report`, `data-flight`, `data-side`, `data-metric` and
`data-sample`. The **Trajectory samples** table has **Inspect sample N** buttons.
Use these controls or direct links to navigate without reading pixels.

Browser automation can also read a detached snapshot while the chart is mounted.

```js
const capture = window.eventHorizonPerformance?.trajectory();
if (capture) {
  const selected = capture.samples[capture.sample - 1];
  const worst = capture.rankedSamples.slice(0, 5).map((n) => capture.samples[n - 1]);
  console.log(capture.report, capture.files, capture.positionMode, selected, worst);
}
```

`samples` is chronological. `rankedSamples` lists sample numbers in descending metric order.
`value` uses the selected metric, times are milliseconds from the start of the capture,
and `position` is system XYZ in metres. `distanceM` is straight-line distance to the endpoint.
`clock` distinguishes profile time from simulation time. The bridge has no commands and
disappears on exit. The ordinary flight automation interface stays separate.

## Test Realm links

In development, the address bar follows your Test Realm selection. Refresh to see a change,
bookmark the URL or share it with another developer running the same checkout. Back and
Forward revisit earlier selections. Return to realm selection to clear the parameters. The Main Universe
keeps its normal launcher and saves. Production ignores Test Realm links.

- [All Assets](http://127.0.0.1:43170/?realm=assets)
- [3D showroom](http://127.0.0.1:43170/?realm=assets&tab=models&asset=aster-wayfarer)
- [Eclipse approach](http://127.0.0.1:43170/?realm=assets&tab=architecture&category=Space+Stations&asset=eclipse)
- [Pip walking in profile](http://127.0.0.1:43170/?realm=assets&tab=characters&actor=crew-pip&mode=Profile&clip=Walk)
- [Two sandbox asteroids](http://127.0.0.1:43170/?realm=sandbox&scenario=field&asteroids=2)

Flight links repeat the **applied** scenario, including any time, altitude, heading or debris
overrides. They start offline. Current flight progress, multiplayer connections and unsaved
edits stay out of the link. If an asset disappears, the catalogue falls back to a valid
selection. An unavailable scenario returns to the picker.

Inspection cameras are saved separately in tab storage. Return to a model, part, character
view, station or city bookmark, terrain survey or landing spot to restore its framing.
Use **Reset scenario**, **Reset stage**, **Reset view** or **Reset spot** for the default
framing. In Flight Range, **Restore flight camera** clears the hull inspection.
If storage is blocked, the URL still restores the selection.

The `links` browser suite checks refresh across the flight labs, asset history, a rotated
and zoomed kit, invalid scenarios and Main isolation. Run
`npm run verify:realms -- http://127.0.0.1:43170 destinations` against default Vite to
delay a library import, cancel and retry, check tool isolation, reload a parked visit,
return to the stage and open both public and development Chapter I starts.
The `launcher` suite checks card navigation and search actions at 980 × 600 and
1920 × 1080. The `smoke` suite covers scrolling and cancellation during flight import.

## Set up and fly

Expand **Test controls** at the top of any Test Realm to switch scenarios, reset the active
one and check the shortcuts for the current exercise. Click the tab again or click outside
to close it. The panel stays out of Main.

In **Asset Library → 3D Models** and **Asset Library → Architecture**, the scenario selector changes viewing modes immediately.
Reset reloads the view with the current model or gallery settings. On the character stage
and walking courses the selector switches directly between the stage, drills and ship starts.

1. In flight, select a scenario, adjust any settings and choose **Start scenario**. Surface
   starts accept altitude and heading. Systems with celestial bodies accept world time.
   **Reset scenario** repeats the active start with its last applied values, even if you
   have edited the fields or selected another start. Both actions create a new offline
   session. Disconnect from multiplayer first. Use **Esc → Laboratory** for diagnostics,
   visual overlays, benchmarks and simulated load failures.
2. Scenario starts place the ship directly in a validated reference frame. To test continuous
   motion, use this placement once at the beginning, close the menu, then use normal controls.
   Hold **V** from _Low orbit · descent_ to reach Pelagos Survey Base. Press **Tab** to take off from
   the landed state. **R** provides manual lift. Use **W/S** to adjust the speed setting during
   a flyover. Select a port and press **Enter** to land on a reserved pad.
3. In [Combat Arena](#combat-arena), approach a patrol or start a combat drill.
   **Space** fires and **N** cycles targets. Destroyed patrol ships return after 12 seconds.
   Zone reinforcements return to their assigned locations. Blocked slots retry after two seconds.
4. Open **Rendering diagnostics** for draw calls, triangle counts, resources, frame timing, worker
   activity and floating origin. Select an overlay for terrain wireframe, terrain LOD, city LOD,
   scenery coverage or scenery bounds. Clear the overlay before measuring. Near Western Ridge,
   alternate **R/V** and watch patch coverage as the terrain crosses LOD distances.
   In _Lyra → Pelagos · terrain handoff_, press **C** twice for the rear camera and hold **R**.
   Lyra should remain opaque as detailed terrain streams for Pelagos, around 34 km above Lyra.
   For landscape checks use _Western Ridge · alpine approach_, _Silverglass Tarn · alpine lake_,
   _Thalassa · tropical shelf_, or one of the canyon, glacier, caldera and woodland starts. The
   forest-to-foothills route uses the same graphics controls as normal flight. The two descent
   starts above Thalassa and Rime are useful for crossing atmospheric and surface LOD boundaries.
5. In **Hyperspace & Multiplayer**, the **Fail next destination load** control arms one
   offline preparation failure. Open the galaxy map with **M**, select a destination and engage
   hyperdrive. The existing **Abort jump** action remains available from the flight menu. Use the
   same routes in the Main Universe to check normal chart distances and arrival conditions.

The labs use the existing Kestrel, atmosphere/weather models, terrain/city seeds, local spaceports,
station recipes and production simulation. Scenario settings change start conditions. Weather follows
its production clock and climate. Resource scheduling, frame timing and network arrivals can vary
across runs. Compare those separately from deterministic starting conditions.

## Chapter I

Choose **Chapter I** beside the fullscreen button in the desktop launcher. Start or
continue the dedicated offline save. Replaying a checkpoint preserves later progress.
Escape pauses the chapter. Losing focus pauses it as well. Choose **Resume** after
returning. Mute, reduced motion and a 12-second counter window are available from the
chapter menu. Normal counter timing is four seconds. Enter skips the current directed
section and stops at the next handoff. R retries after defeat. Release controls and
press them again at handoffs.

| Section      | Controls                                                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Pin          | Press E once the prompt appears.                                                                                         |
| Forest       | Move with WASD. Aim with arrows or hold Tab. Click or tap Space per shot. R reloads. Cover the crew and reach the ramp.  |
| Aft          | Run forward with W until the gunner station locks.                                                                       |
| Rear guns    | Use arrows and Space. Stop three fighters, then hold until launch.                                                       |
| First flight | Arrows turn with inverted pitch. Q/E yaw, W/S thrust or brake, A/D strafe, C changes view. Keep Space down on the array. |
| Break away   | Turn to the departure heading, wait for the jump prompt and press Enter.                                                 |

Hold Tab for assisted targeting on foot and at the guns, or to steer toward the
active flight objective. The prototype stops at blackout. The completion record is
separate from ordinary fleet progress.

In development, open [the clearing](http://127.0.0.1:5173/?realm=story-lab&scenario=mission-01-clearing)
or choose a Chapter I scenario in Story & Missions. Use **Start at** in the chapter menu
for any of the six sequences or a direct forest, aft, turret, attack or retreat start.
**Restart** resets the launch in memory. The lab uses disposable tab storage. The
calibration, Dead Air and Last Contact saves stay separate.

With the same Playwright configuration as the story checks, run
`npm run verify:chapter -- http://127.0.0.1:5173 test-results/chapter`. The two
fresh browser contexts play from the launcher, save frames and write objective
timings. The second run uses skips, reduced motion and mute. Allow about ten minutes.
See the [acceptance record](../milestones/milestone-14.8.md) for verified scope.

## Story & Missions

Run the development server and choose **Story & Missions**. The direct link is
`/?realm=story-lab&scenario=resume`. A new tab starts at Manta Pad 01 on Solara
Orbital. **Fresh run** asks before replacing this tab's disposable trial. The explicit
`scenario=fresh` launch also resets it. Once loaded, the URL returns to `resume`.

1. Select **Start chapter**. Check that the ship gains one tonne. Abandon,
   confirm and accept again to test a clean retry. Escape pauses the flight.
2. Press Tab for takeoff. Once the pad releases the ship, hold W to reach
   10% throttle and at least 20 m/s. Socket calls while you keep flying. Stay on
   the channel to hear the exchange with Juniper. The journal keeps the instruction
   even if you miss the call.
3. In manual flight, press Enter with no control focused or choose **Open transmitter**.
   The solo flight holds while you reply. Use **Advance** or **Skip to choice**.
   Press 1 to ask about the open channel, then **Confirm reply** to hear Pip.
   Press 0 to reveal a subtitle, 7 to replay it or Esc to pause. **Leave** returns
   control without choosing. In a conversation, Tab moves between controls.
4. Refresh or use **Continue** and reopen the transmitter. The lab restores the
   pending line at a safe flight start. Choose **Open broadcast** or **Station only**
   and **Confirm reply**. Check the balance increases by 350 CR and the probe leaves
   the ship. Reload to verify a single receipt.

To see a decision change a later job, keep that same fleet. In Esc → Operations →
Story, read the note under **Calibration run**. Use **Open chart**, plot the relevant
contact at Port Helios, then walk to Arrivals. Starting a new lab scenario clears
the decision.

| Probe reply    | Contact              | What changes on the next launch                                           |
| -------------- | -------------------- | ------------------------------------------------------------------------- |
| Open broadcast | Pip · Wind shear     | The survey feed supplies part of the trace. Reach 5% throttle and 10 m/s. |
| Station only   | Socket · Relay check | Socket shares a private uplink. Reach 6% throttle and 12 m/s.             |

Check the opening line before skipping to the choice. Accept the job, then compare
the active instruction and transcript. The other contact still needs 10% and 20 m/s.
Use a fresh trial to compare the other reply.

For a contact mission, use `/?realm=story-lab&scenario=approach` to fly in or
`/?realm=story-lab&scenario=helios` to start at Pad 02. Each link starts a new
disposable fleet in this tab. The lab includes Solara and Vesper.

1. Press M and tab from search to the Contacts row. Compare Pip and Socket. Enter
   expands a card. **Set course** plots Port Helios through the normal autopilot.
   X clears the target and leaves any accepted job intact.
2. On landing, Tab takes off immediately. For the meeting, press F instead.
   Follow the walking minimap to Arrivals. If you started on the pad, choose
   **Guide on foot** on the contact card or walk straight to the crew.
3. Press E at the prompt and choose **Mission briefing**. Ask an optional question
   or go straight to **Accept mission**, then **Confirm reply** to take the job.
   Walk back and board with F. The flight objectives use the same controls as the chapter.
4. Esc → Operations → Story shows the checkpoint, transcript, contacts and receipts.
   Test both cancel and confirm on **Abandon**. From the seat, **Open chart** resumes
   flight while the map holds keyboard focus.

The trial saves in session storage. Closing the tab ends that test fleet. Main and
multiplayer have no trial offer. The panel reports when storage is unavailable.
Use `window.eventHorizonLab.status().story` for read-only inspection.

Run `npm run story:report` to print the route and payout from validated content.
For the browser replay, configure [Playwright](#run-browser-playtests) and run
`npm run verify:story -- http://127.0.0.1:5173 test-results/story` with the dev
server's actual URL. It saves radio, conversation and outcome screenshots plus `traces.json`.
The two chapter runs use fresh browser contexts, normal controls, real flight and
two reloads. Each checks that only its own consequence appears in the journal.
The contact replay records the chart, both cameras, landing, walking
guide, briefing and journal. The startup checks emulate a phone and tablet.
The private route uses reduced motion and muted speech. On reload it blocks
the happy portrait and voice manifest to check the text fallback.

Use `npm run dialogue:check` to preview the mission lines. Run
`MISSION_DRAFTS=1 npm run voices -- list` to include new fixed lines in the Voice Lab.
The same prefix works with the [13.9 tools](../milestones/milestone-13.9.md).
Dynamic names stay in captions and existing takes retain their original recording IDs.

### Carrier noise

Use **Story & Missions → Carrier noise · optional signal** or
`/?realm=story-lab&scenario=carrier-noise` for a new disposable fleet. To keep the
current trial, fly manually within 30 km of Solara Orbital instead. Clear any
plotted contact with X and finish or abandon any current job first.

1. Stay in clear flight for five seconds. Socket asks for a trace.
   Ignore the offer for 15 seconds or choose **Decline**. Keep flying.
2. Check Esc → Operations → Story for the range and contact. **Review signal**
   brings back the offer in range. The call plays once per trial.
3. Choose **Accept activity**, abandon the attempt, then review and accept again.
   Hold W to reach 18% throttle and 40 m/s in Solara. Use **Continue** to test
   the saved sample. Open the transmitter, choose **Send engine trace** and confirm.
4. Refresh the resumed trial. Check the single 260 CR payment and replay the
   transcript in Story. The chapter remains available at its berth.

The [activity replay](../../scripts/playStoryActivities.mjs) runs inside
`npm run verify:story`. It also accepts **Chart the relay** in Contracts, jumps
to Vesper and claims the survey reward. Read-only lab status includes the nearby
signal, whether the offer is open, and settled beat IDs.

### Cast rehearsal

In **Story & Missions**, use **Arrivals · walk-in briefing** for the full walk.
For a close-up, open one of these fresh disposable starts on the dev server.

| Start                                     | What to check                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------- |
| `/?realm=story-lab&scenario=cast-pip`     | Pad 01, compact pilot. The courier sits beside a delivery that blocks the usual spot. |
| `/?realm=story-lab&scenario=cast-socket`  | Pad 02, standard pilot. The mechanic stops his rounds for a conversation.             |
| `/?realm=story-lab&scenario=cast-juniper` | Pad 03, compact pilot. Check the talons on the perch and the downward eyeline.        |

Press E, choose **Mission briefing** and compare the live face to the portrait.
Use **Skip to choice** → **Accept mission** → **Confirm reply**. Follow **Ship** back
to the berth and press F to board. The ordinary Arrivals start keeps the usual posts.
The replay uses short starts to exercise both pilot sizes. The compact fit stays local
to these rehearsals. **Leave** returns to the crew conversation. Esc then frees
the speaker. Reload mid-briefing to check the same berth, pilot fit and room setup.
Press E to speak again.

After [Playwright setup](#run-browser-playtests), run
`npm run verify:cast -- http://127.0.0.1:5173 test-results/cast`.
It reloads each conversation, verifies the same pilot fit, ship and berth, and saves
approach, dialogue, portrait and return views plus `performance.json`.
Inspect `window.eventHorizonLab.status().cast` for current positions, clear meeting
points and the reserved speaker. See [measurements and stills](../milestones/milestone-14.md#cast-rehearsal--2026-12-28).

### Mission production

Open **Story & Missions → Cinematic Laboratory · preview only** to work on a live
shot without changing the saved trial. **Last Contact** starts a fresh mission
on either the Peregrine or Mule. See the [production checklist and editor guide](mission-production.md)
for controls, export, the recovery table, shot sheets and browser replay commands.

### Dead Air

Open **Story & Missions → Dead Air · directed relay test** on the dev server or use
[the direct start](http://127.0.0.1:5173/?realm=story-lab&scenario=direction).
This starts a fresh disposable lab fleet. Use **Continue or start** to resume a saved
trial. Reloading the direct start begins a new run.

1. Press **Enter** to prepare the shots and start. **Esc** pauses. The scene also
   holds on blur. **Enter** skips ahead to the next required action.
2. Press **E** when the breaker prompt appears. You have 3.5 seconds of active time.
   Let it expire to try **R**. Skip cannot answer it. A missing essential rig also
   offers **R** to reload.
3. After the intercom reply, walk or press **E** to speak to Socket. Choose
   **Mission briefing → Accept mission → Confirm reply** to start the flight test.
   Follow the existing route back to your ship. The cut alone earns nothing.
4. Optional detour during Socket's job — manually plot Solara to Vesper in chase view.
   The journey uses the cinematic camera. **Enter** returns to chase while the jump
   continues. The job still requires its usual flight evidence in Solara.

After [Playwright setup](#run-browser-playtests), run
`npm run verify:direction -- http://127.0.0.1:5173 test-results/direction`.
The replay saves shots from the live renderer and checks the prompt, pause, blur,
muted skip, reduced motion, reload, retry, failed rig load and realm exit.
Inspect `window.eventHorizonLab.status().direction` for ownership, shot, tick,
lens, prompt visibility, grip and audio. The [acceptance record](../milestones/milestone-14.md#dead-air--2026-12-28)
separates browser coverage from fixed-clock tests.

## Characters & Interiors

### Comparing character motion

Open [Guga in Portrait](http://127.0.0.1:43170/?realm=assets&tab=characters&actor=crew-guga&mode=Portrait&clip=Idle).
Check his glasses as he blinks, turns and laughs. Switch to **Profile** to see him stand,
walk upright and drop onto four paws for **Run**. In Main, open **Operations → Pilot**,
select Guga and choose **View Guga in 3D**. The [build comparison](../verification/milestone-13/guga-build.jpg)
shows the original profile on the left and the new build in the centre and on the right.
Check the taper from waist to collar and the broad shoulders. The
[portrait comparison](../verification/milestone-13/guga.jpg) and
[motion reel](../verification/milestone-13/guga.mp4) are also available offline.

Open [Kulula in Portrait](http://127.0.0.1:43170/?realm=assets&tab=characters&actor=crew-kulula&mode=Portrait&clip=Walk)
and switch between **Walk** and **Run**. The centre part follows the skull while the
ringlets follow the ears with a delay. Orbit from the
[front to the side](../verification/milestone-13/kulula-angles.jpg). The curls spread
widest below the ears and curve out behind the head in profile. The muzzle and neck
stay smooth down to the collar. Switch to **Profile** to inspect her
[full coat](../verification/milestone-13/kulula-coat.jpg). Look up from below the
[jacket hem](../verification/milestone-13/kulula-jacket.jpg) as the forelegs swing.
The pink piping should stay on the leather and the lapels should meet at the zip.
Check that the fur behind the paws stays above the deck through **Sit** and **Stand**. The
[motion reel](../verification/milestone-13/kulula.mp4) shows both gaits in close-up
and full body. In Main, select Kulula in
**Operations → Pilot** and open **View Kulula in 3D**.

Open **Asset Library → Characters & Interiors → Compare motion**. Use **All characters** to choose any
rig, including the flight pilot. The nine buttons are shortcuts to the original review
cast. Each rig offers its full set of actions. Dogs also have Trot, Canter and Sprint
derived from Walk or Run. The animation menu on the regular character stage includes
these gaits. Their usage links point to the source clips.

In a lineup, each character plays at its own pace. Drag **Animation position**
to pause animals that share a clip at the same fraction of the action.

The left side plays the original GLB clip. The right side plays the same revised
clip used by the game. Compare Sable's Pounce with Miso's, watch Bramble transfer
weight before Grasp, or rotate Torque's Slither to see the travelling bend.
Sit, Stand, Stop, Takeoff and Land hold their end poses before both sides restart.

Each side plays at its own cadence. **Match cycles** aligns the two poses at the
same fraction of the stride. Drag the slider to pause, then use **−1** or **+1** to
step through 120 samples per cycle. **Moving floor** scrolls marks by each take's
stride distance where available. The skeleton overlay marks paw or foot centres
near floor height in amber. Rotate both models with **View angle**.

Bookmark a selection or press Escape to return to the character stage. Use the
walking courses and Main for checks that require actual steps, slopes, boarding
or dynamic contacts. The comparison floor is a visual reference.

### Character stage

Choose **Asset Library → Characters & Interiors** in the development launcher.
Use **Group by type** in Characters to collapse or expand each animal family.
Choose the [flight pilot](http://127.0.0.1:43170/?realm=assets&tab=characters&actor=crew-pilot&category=Animations&mode=Profile&clip=Fire+rifle+%C2%B7+recoil)
and search **Animations** for `combat`. Play or scrub pistol and rifle handling,
grenade throws, **Bite & scratch** and **Charged bite**. Latch, Inkwell, Gravel,
Bramble, Crowbar, Cowl and Silt offer **Melee strike** and **Hit reaction** alongside
the weapon previews. These actions run on the gameplay rigs with a disposable loadout
and have no separate clip usage count.

Choose a faction, then select **Whole lineup** to see everyone in two rows or pick a
smaller group. Select an actor to see its available clips.
Try **Pounce** with Miso, **Grasp** with Bramble, **Fly** with Juniper and **Hood**
with Cowl. Only actors with the selected clip join in. **Twins** uses **Slither**
for snakes and **Walk** for the other actors.
Use **Dogs → Dog lineup** to switch between the flight crew and four reference groups.
Choose **Run** and scrub the reference groups to 25% to inspect hind paw contact.
**Portrait** shows the named actor's original illustration alongside the rig.
The first lineup restores the pilot fitting and courses.

For the [bear references](../milestones/milestone-13.md#bear-references), select **Bears → Play motion study**.
Scrub the lineup to 46% to inspect the gallop. Switch to **Profile** to check the paws
or **Portrait** to compare expressions. Select **Dogs** to return to the pilot and courses.

Select a dog and animation.
Use **Profile** and select **Run** or **Jump**. Drag **Inspect pose** to pause at a particular
point in the clip. At a quarter of the run the hind paws push off. At three quarters the front
paws take the weight. The jump reaches its apex near 38% of the clip.
Select **Play** to resume. Use **Twins** to compare independent copies of one rig. Drag to orbit and scroll to zoom.
Reduced motion starts the stage paused. **Reset stage** reloads the scene and recentres the view.
**Cockpit** and **Berth** use the production P-8. Toggle the mockups to inspect paw controls and
the support platform. See the [measurements and art review](../milestones/milestone-13.md#stage-1-review).

Select a dog and choose **Collision course** or **Moving station**. Use **WASD** relative to the
camera, hold **Shift** to run, use the arrows to orbit and pitch, and press **C** to recenter.
**Esc** pauses and resumes. **Reset course** returns to the start. **Back to stage** releases
the walking controls. Move straight up the stairs and across the green sill, turn by the
cargo and return. Try the blue ramp on the right, the steep incline on the left and Pip's
low hatch on the upper landing. Press **Space** once or hold it through touchdown and
check there is a single jump. With the pilot, line up at X 5.55 on the far right of
the course. Start running from Z 4.7 and jump near Z 3.9 to clear the blue tread.
In Moving station, stand still and watch the grid change
from 0 to 1024 while local XYZ stays fixed.

In **Sealed chamber**, press **H** to check the pressure interlock. From inside the
blue ring use **E** for [zero-gravity practice](../milestones/milestone-13.md#zero-gravity-practice)
or **T** for a timed drift with automatic recovery.

1. Press **E**. Once the lift pulse ends, use **WASD** to push along the camera heading
   or sideways. **R/V** moves up or down. Release the keys to coast. Use **Q** or **Shift+Q** to roll
   clear of the floor, the arrows to look around and **C** to recenter.
2. Hold **Space** to level out and match the moving deck. Look for low deck-relative
   speed while world speed stays nonzero. Release **Space** to coast again.
3. From the initial view, brake at hoop height, then push forward. Add a little **A**
   to counter drift to the right. Brake inside the cyan hoop and stay there for one
   second. Check for **Station keeping complete**.
4. Press **E** to recover. Press it again while still clear of the floor to cancel
   recovery. Try **Esc** to pause in midair and **Reset course** to return to the
   starting ring.

**Tether and gravity drill.** Reset the course. In the blue ring press **B** to clip
in and **G** to cut gravity without a launch pulse. Stay still, then hold **Z** until
the reel lifts you off the deck. Push sideways with **D** to swing. The line turns
amber when taut. Hold **X** to pay out or press **B** to unclip and coast. Press
**G** to restore gravity, tap **G** again during descent and check that downward
momentum persists. Use **Space** to brake, then **G** to land. The reel pays out
automatically during recovery and disconnects on touchdown.

**Airlock drill.** Reset and try **I** with the cell at 0 kPa. Check the denial.
Use **P** to fill the empty test cell. Press **P** again to reverse the pump.
At 101 kPa, press **I** to open the inner shutter. Try **P**, **H** and **G**.
All three requests should be denied. Walk forward across the amber stripes and
press **I**. Check that the motor waits until you step clear. Once the shutter
seals, use **P** to vent the cell. The cabin stays at 101 kPa. **H** tests the
outer hatch throughout the cycle. It remains locked even at matched vacuum.
Pause during pumping, then reset. Check both doors, an empty cell, a stowed
tether and a supported pilot.

A flight button leaves the stage and starts a fresh solo session. **Landed P-8** has full hull,
**Worn P-8** has 48% hull and 40% fuel, and **Hangar approach** starts outside with no lease.
Use **Test controls** to switch between starts or choose **Back to stage** to return to the character viewer.

At **Manta Pad 01**, press **F** to exit once the P-8 settles. **O** toggles the
test gate when the jump path is clear. Close it as the canopy opens. Wait for the pilot
to stop and check that another **F** does nothing. Raise the gate to resume the jump.
Walk with the course controls and press **F** near the hull to board. **M** opens the local map. GO stays
disabled while away. **Tab** takes off once the canopy has closed.

From **Hangar approach**, open **M**, select **Solara Orbital** and choose **GO**. Wait
for the berth to settle. Select **Worn P-8** for a paid **Repair Ship** test
from the cockpit. Verify the balance, hull and fittings after confirming.
Exit, select Gate 01 Lounge on the minimap and check the route to the east lifts.
The **Solara Orbital · Gate 01** start opens in the lounge. Inspect the freight
case and face the crew to talk with **E**. **Esc** leaves the conversation.

Reload **Landed P-8**, **Worn P-8** or **Lounge visit** in the same tab to resume a saved
Manta Pad 01 visit automatically. After leaving the lab, open **Asset Library → Characters & Interiors**
and choose **Resume parked visit**.
A fresh Manta Pad 01 landing replaces the previous orbital visit. Taking off there
clears it. The field and all surface pad lab starts have no resume record. A blocked model load
leaves the pilot seated. **F** retries the load. With tab storage disabled, boarding still
works and resume is unavailable.

For the [Stage 10 review](../milestones/milestone-13.md#stage-10-review), orbit each
profile to check the collar, shoulders and haunch during the walk, run, jump and sit.
Compare the eyes from the front and at an angle in **Portrait** using **Listen**,
**Happy** and **Blink**. Check **Controls** in profile and **Cockpit** with both ear
shapes and the cap. The gait preview plays at the controller's steady speeds.

With Playwright configured as below, run
`npm run verify:realms -- http://127.0.0.1:43170 characters test-results/character-review`.
The replay checks keyboard movement, camera clearance, pause, simulated blur, reset and
a moving deck rebase, then captures the stage and checks fit. It blocks and resumes the jump,
pauses mid-exit, restores an on-foot visit after reload and boards before taking off. It also
switches flight fixtures and checks Main storage. Set `BOARDING_CYCLES=10` for ten additional
cockpit round trips with renderer samples at the exit point. This starts from a landed
fixture.

For the [complete visit](../milestones/milestone-13.md#stage-4-review), run
`npm run verify:realms -- http://127.0.0.1:43170 hangar test-results/hangar`.
The first run starts with a worn ship and reloads after payment. The second uses normal
map clearance from outside, walks under the wing and returns to flight on the same canvas.
Both check speaker focus, the ledger and berth release. Set `HANGAR_PROFILE=1` for a separate
1920 × 1080 CSS, DPR 1.5 run from Hangar approach. It records 60 foreground seconds starting
at the parked seat after landing. It skips stills and writes `visit-profile.json` in the
chosen output directory.

### Crew radio

Run `npm run verify:realms -- http://127.0.0.1:43170 radio test-results/radio`.
In Characters & Interiors, call Pip and Socket from the parked P-8, then Miso and
Juniper while walking. The replay checks the typing cursor, immediate reveal,
talking and idle clips, replay without a duplicate answer, reduced motion,
interruption and unchanged credits. It uses 1366 × 768 and 980 × 600 windows.
A second launch starts in flight and substitutes invalid data for one Juniper
clip to check the still, subtitles, throttle control and map interruption.

Set `SPEECH_MODE` for the `radio` and `hangar` suites to check actual playback
state. Use `playing` with the published pack, `muted` to disable voices through
the Audio menu or `missing` to serve an empty manifest. Both fallback runs
expect timed subtitles. The hangar replay also reveals and replays answers
and checks that the interaction sequence stays unchanged.

```sh
SPEECH_MODE=playing npm run verify:realms -- http://127.0.0.1:43170 hangar test-results/hangar-voice
```

The radio replay also checks the Manta Pad 01 welcome and cuts it off by
opening a call. To exercise a suit interruption, run the following in a fresh
browser profile.

```sh
FIELD_BODY=Lyra SPEECH_MODE=playing npm run verify:realms -- http://127.0.0.1:43170 field-walk test-results/lyra-voice
```

The pilot exits in an expedition suit, waits for the seal confirmation, calls Pip
with **Y → 5** and presses **H** during his greeting. Check that the warning
holds the text, then the same line finishes. The replay restores protection
and continues the normal field walk. [Watch the two examples](../verification/milestone-13/voice-priority.mp4).

To check publication, use a disposable project copy and separate `EH_VOICE_HOME`.
Start the game and lab in that copy. Play Pip’s answer about the clocks, then
approve a different take in **Production** and select **Publish this line**.
Press **7** in the open call. Check the new WAV checksum, caption and portrait
through the final pause. Ask Pip in person and compare the same reading. Run
`npm run voices -- verify` and check that all other manifest entries are unchanged.

### All-berth walking

Open **Asset Library → Characters & Interiors**. Test the internal pad starts for Solara Orbital and the East Berth and West Berth
starts for Nivalis Observatory and Kharon Refinery. Select the public room on the minimap and
follow the marked turn. At Nivalis, check that the side arms join the central route
inside the glazed arrivals gallery and that the orrery is on the same level.
Return to the original ship and board with **F**.
Check **Vesper Outpost · West Berth** for a standard exchange
and **Lyra outpost · Pad 1** for a surface ramp. Equip an expedition suit for
Lyra and test the transition to open terrain and back. These parked starts
skip the approach.

### Crew performance

Use the default Vite mode and run each sample separately. The four starts share the
P-8 approach to Manta Pad 01. **P-8 flight only** omits the visit. **Quiet hangar**
keeps boarding and the minimap without residents. **Lounge duo**
adds Pip and Socket. **Hangar approach** (`shift`) uses the same cast. Roaming
residents are deferred.

```sh
for sample in flight seat solo pair shift
do
  CREW_SAMPLE=$sample npm run verify:realms -- http://127.0.0.1:43170 crew-profile test-results/crew-$sample
done
```

Each run settles for five seconds and records 60 foreground seconds at 1920 × 1080 CSS
and DPR 1.5. The flight and seat cases stay aboard. The solo, pair and shift cases walk the
same lane before boarding. All five depart. The exported profile contains frame
percentiles and peaks. The replay file adds elapsed time and sampled counts at each
stop. These totals include the flight scene and station. See the [results and limits](../milestones/milestone-13.md#stage-9-review).

### Roaming resident removal

Run `npm run verify:realms -- http://127.0.0.1:43170 residents test-results/residents`.
The replay exits the landed P-8, checks the aft service lane for resident
spawns and conversation prompts, then boards the original ship.

### Pilot fitting and excursions

Select **Customize pilot**. Try the flight cap with each ear shape in **Standing** and
**Seated** views. **Save pilot** applies the fitting to this tab's lab flights. **Cancel**
discards edits. Reload and check the same options. The radio portrait stays independent.

In each start, press **F** to leave the P-8. The following directions assume the initial walking camera.

- **Pelagos field** — Hold **A** to descend toward Silver Run. Hold **Shift** to run.
  Keep moving at the water's edge to check the stop. Return uphill with **D**.
- **Lounge visit** — Select Gate 01 Lounge on the minimap. Check that the guide
  points to the steps, then select Return to ship.
- **Port Helios · day** and **Port Helios · night** — Cross the pad to the gallery.
  Align with the amber ramp and hold **W** to descend to the public apron.
  Retrace the ramp with **S** and return to the ship.

Near the hull, **F** boards the original P-8. **Tab** takes off once seated. Run the
[Stage 5 replay](../milestones/milestone-13.md#stage-5-review) with
`npm run verify:realms -- http://127.0.0.1:43170 excursions test-results/excursions`.
Set `EXCURSION` to `wardrobe`, `crowded-room`, `pelagos-field`, `helios-apron` or
`helios-night` for one case. For a separate run, set `EXCURSION_PROFILE=1` with a
flight case. This skips stills and the wardrobe, settles for five seconds and records
60 foreground seconds from the parked seat at 1920 × 1080 CSS, DPR 1.5. The exported
file is named for the scenario and ends in `-profile.json`.

### Walking minimap

Run `npm run verify:realms -- http://127.0.0.1:43170 minimap test-results/minimap`.
The orbital run selects Gate 01 Lounge at a narrow desktop size, reloads the route
and chooses Return to ship. The Helios run checks crew portraits and walks to Socket.
Both runs board the same ship and take off.

### Clinics and relay workshop

Choose **Pelagos Haven**, **Rime Survey** or **Helios · emergency**. Leave the P-8,
pick the clinic or relay on the minimap. Continue along the glass gallery into
the terminal. At Haven use the west arcade for Clinic and the east for Supply.
At Helios visit the clinic at the west end and emergency power at the east end.
Restore normal lighting, then return to the clinic. At Rime turn east for the
Field Workshop, Survey Relay and Socket. The worker should yield at the door.
The ramp from the lounge leads to public streets.

Run `npm run verify:realms -- http://127.0.0.1:43170 wings test-results/wings`.
Set `EXCURSION=haven-wing`, `rime-wing` or `helios-emergency` to repeat one.
The read-only `wing` status exposes demand, detail readiness, door progress,
reserve lighting and yielding. Use the Main runs below to check persisted visits.

### Shared walking in Main

For a rotation check, stand still at the exit point at **Port Helios** and
watch the cyan stripe and amber deck marks beside the ship. They should stay
fixed relative to the ship. Check the same view in solo and multiplayer, then
walk along the stripe, board and take off. The regression tests in
`renderWorld.test.ts`, `flightSession.test.ts` and `multiplayerClient.test.ts`
cover fractional frames, pauses, rotating berths, moon orbits and packet delays.
For a network regression check, record the last second of launch and the first
second of free flight on both clients. Check the ship and chase camera in the
moving pad frame. Look for downward steps or sudden lateral displacement at
release. Repeat with a 380 ms downstream interruption while standing still,
then with 90 ± 35 ms of delay each way and 5% simulated loss during approach.
Check both pilots reach different pads and no input rejections appear.

Use two separate desktop browser contexts pointed at a local server with a disposable
fleet database. Connect both to the same Main system and pool. Use a persistent fleet
in one and a guest in the other. Land nearby on Pelagos or use different pads at Port
Helios. After both clients show **F · Exit ship**, exit and check each other's
**On foot** marker. Walk one pilot toward the other and verify the distance changes.
Board with **F** on the stationary client and check its marker returns to the ship.
Run the [walking load test](../multiplayer.md#local-walking-load-check) separately.

`npm test -- tests/multiplayerWalking.test.ts tests/multiplayer.integration.test.ts`
checks all 12 boarding routes, terrain frame changes, suit protection, disconnect exposure,
the four port sites and a real socket reconnect at Manta Pad 01.

### Offline Main and the sealed chamber

For the 13 solo hulls, run `npm test -- tests/offlineWalking.test.ts tests/characterLab.test.ts tests/fleetBoarding.test.ts`.
The matrix covers Manta Pad 01, Port Helios and an open Pelagos landing. Each
pilot exits, reloads, walks out of boarding range, returns, boards and takes off.
The rig checks load the production GLBs for canopy and gear measurements.
To check the change of ship by hand, retrieve a different hull in Manta Pad 01.
Exit with **F** and check the ship code. When both prompts appear,
**E** should talk to Pip and **F** should board. Confirm the new hull is still active
after reloading. The lab scenarios below retain the P-8.

Use a fresh Playwright browser context for each of the following. The Main runs
use the ordinary map, the visible boarding prompts and a new local fleet. They read
the resulting save to check identity and reload. The Helios run chooses Public apron on the minimap,
reloads and checks the guide before returning to the pad.
The `field-walk` replay targets Pelagos itself and uses autopilot to land on terrain.
It runs at least 95 m from the ship, crosses multiple terrain patches and reloads
on foot. It checks the original ship anchor and heading, the separate walking frame
and the absence of a route destination. It then runs back, boards and takes off
at a smaller desktop size. Set `FIELD_BODY=Lyra` to repeat
the approach on a moon. The Lyra run checks predicted vacuum and cold damage,
clicks Pressure, exits, waits for HP loss and presses H to equip Expedition.
It checks the low-gravity jump, then verifies that gear and remaining HP survive
the run and reload. An unsafe landing holds above the surface and never offers exit.

Set `STREET_WALK=1` to include the street route before choosing a destination.
In solo Main, follow the amber ramp to the public apron, turn
onto the green lane and follow **STREETS**. Continue until the exit point is over
100 m away. Reload, reselect Main and retrace your steps to the ramp.
Check the original pad number and board near the hull. The fixed-step tests
in [offlineWalking](../../tests/offlineWalking.test.ts) cover all seven surface
pads. [Settlement walks](../../tests/settlementWalk.test.ts) checks approaches
from the countryside, obstacle contact and the recovery skyline.

```sh
npm run verify:realms -- http://127.0.0.1:43170 field-walk test-results/field-walk
npm run verify:realms -- http://127.0.0.1:43170 chamber test-results/chamber
npm run verify:realms -- http://127.0.0.1:43170 solo-walk test-results/orbital
MAIN_SITE=helios npm run verify:realms -- http://127.0.0.1:43170 solo-walk test-results/helios
MAIN_SITE=helios STREET_WALK=1 npm run verify:realms -- http://127.0.0.1:43170 solo-walk test-results/streets
MAIN_SITE=haven npm run verify:realms -- http://127.0.0.1:43170 solo-walk test-results/haven
MAIN_SITE=rime npm run verify:realms -- http://127.0.0.1:43170 solo-walk test-results/rime
BOARDING_CYCLES=10 npm run verify:realms -- http://127.0.0.1:43170 characters test-results/cycles
CREW_HEAP=1 npm run verify:realms -- http://127.0.0.1:43170 pilot-lifetime test-results/lifetime
```

Run `pilot-lifetime` in default Vite mode. It alternates Lounge visit and Flight Range
five times, checks canvas and worker cleanup, then forces a WebGL context loss on foot
and resumes the parked visit. The browser must support `WEBGL_lose_context`.
The optional `CREW_HEAP=1` flag counts live objects in the first crowded room and
after the first and fifth returns to the launcher. Each return allows 1.2 seconds
for deferred cleanup before garbage collection. Only the counts are saved from
the snapshots. Leave this flag off for frame timing runs.

The `solo-walk` suite also runs against the production preview. Only the development
launcher exposes the sealed course, blocked boarding test, Silver Run start and lab diagnostics.

## Shipyard & Fleet

Use **Shipyard & Fleet** for disposable ship purchases, refits, a worn-hull
service case, emergency insurance, and repeatable space and Pelagos trajectories.
In **Laboratory → Scenario**, **Single-seat** groups the 12 single-pilot hulls.
Under **Multi-seat**, choose **T-36 Tern · flight and weapons** or its atmospheric
approach. Press **B**, walk aft with **W**, and take the rear gun with **E**. Check
that the arrows move the sight independently. Leave with **B**, walk forward and
take the copilot seat with **E**. **Capital** opens the Daybreak versus Halberd setup. You fly the Peregrine and
call the fleet through **Operations → Task force**. **Fleet services** groups the
shipyard, repair and recovery starts.

Use Combat Arena for patrols and target practice. For two-player testing, run the authority on loopback
with `SERVER_TEST_REALMS=true` and join the same named instance from both browsers. Those fleets
use temporary server storage. The Main fleet retains separate credits and configuration.

`npm run verify:fleet -- <url> <output> <suite>` supports `main`, `local`, `network` and `flight`.
Set `FLEET_TEST_MODELS` to a comma-separated model list for targeted flight comparisons.
`FLEET_SAMPLE_SECONDS` selects window length and `FLEET_QUALITY` selects a production graphics
preset. Use `npm run assets:benchmark -- <url> <output> fleet` for the asset catalogue and extended
mixed-fleet stress scenes. See the [milestone verification](../milestones/milestone-9.md).

## Run browser playtests

Use an existing Playwright installation. Set `PLAYWRIGHT_MODULE` to its absolute entry-point path
or resolvable module name. Set `CHROME_EXECUTABLE` if using installed Chrome instead of Playwright's
bundled Chromium. Run against the dev URL unless the suite calls for a production preview.

```bash
export PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs
npm run verify:realms -- http://127.0.0.1:43170 smoke
npm run verify:realms -- http://127.0.0.1:43170 focus
npm run verify:realms -- http://127.0.0.1:43170 descent
npm run verify:realms -- http://127.0.0.1:43170 terrain
npm run verify:realms -- http://127.0.0.1:43170 landscapes
npm run verify:realms -- http://127.0.0.1:43170 planetary-course
npm run verify:realms -- http://127.0.0.1:43170 context-loss
npm run verify:realms -- http://127.0.0.1:43170 gameplay
npm run verify:realms -- http://127.0.0.1:43170 travel
npm run verify:realms -- http://127.0.0.1:43170 main
npm run verify:realms -- http://127.0.0.1:43170 main-landing
MAIN_ENDURANCE_SECONDS=1800 npm run verify:realms -- http://127.0.0.1:43170 endurance
```

The optional third argument selects the ignored output directory, which defaults to
`test-results/realms`. The suites save JSON, screenshots and browser errors. `smoke` tests loading
cancellation, repeat entry/exit, sandbox reconfiguration and Main profile isolation. Set
`REALM_CYCLES` to 1–20 for a longer switching run. `focus` checks fullscreen entry and exit,
Shift+Tab and held Tab in flight, and keyboard navigation inside the map and pause menu.
`descent` lands twice through keyboard flight.
`terrain` climbs from Lyra toward Pelagos and reverses the handoff with manual descent. It
captures both coverage restorations and checks for terrain worker failures.
`landscapes` flies the showcase viewpoints, samples the two atmospheric descents and repeats a
boosted Pelagos traverse. It exports checkpoints and consecutive screenshots from normal flight.
`context-loss` uses Chromium's WebGL test extension during flight, checks that the renderer and
workers are released, then launches a new flight with neutral controls.
`gameplay` exercises a city flyover, an assisted hangar landing and a practice engagement. `travel`
checks the injected failure and completes the Solara → Vesper → Aether → Solara circuit.
`main` travels to Vesper in the Main Universe, changes a test setup and verifies restoration.
`main-landing` descends from the normal Solara arrival, follows the landing attitude cues at
Pelagos Survey Base and takes off again. It drives the public controls without a fixture.
`endurance` runs normal Main controls from a clean browser profile. It logs completed and failed
legs, browser counters and screenshots as it docks, visits charted systems, and flies local
courses. It defaults to 30 minutes and writes progress to `endurance-live.json` after each leg.

Target a launcher action with `[data-launch-id]` or its accessible name. For example,
`[data-launch-id="wardrobe"]` and `[data-launch-id="models"]` both carry
`data-realm-id="structure-lab"`. Use `[data-active-realm]` and `[data-scenario]` to
check the resulting session. `window.eventHorizonLab?.status()` has a TypeScript `LaboratoryStatus` return type.
It reports the scenario, trajectory, system, world time, logical ship position, surface/pad/jump
state, hostiles, room and render diagnostics. The interface appears after a development Test Realm
renders and disappears on teardown. Actions go through the public keyboard and menu controls.

To check the production launcher and device gate, run `npm run build`, then `npm run preview` and
`npm run verify:realms -- http://127.0.0.1:43171 production`.

## Silver Run verification

Use Planets & Terrain → Silver Run in the mist for the standard flight and Alder Bend at
water level for the lower chase view. Inspect the same valley at Western Ridge Overlook.
Clear the overlays during capture. Set `PLAYWRIGHT_MODULE` and optionally `CHROME_EXECUTABLE`
as above. For two local clients, start a separate dev server pointing to the fixture port.

```bash
VITE_MULTIPLAYER_URL=ws://127.0.0.1:43873 npm run dev -- --host 127.0.0.1 --port 43870 --strictPort
# In another terminal
QA_SURFACE_SCENARIO=river CAPTURE_DPR=1 CAPTURE_QUALITY=high node scripts/capturePlanetaryViews.mjs http://127.0.0.1:43870 43873 test-results/river-pair river seamless-multiplayer
BENCH_SCENARIO=river-mist BENCH_ROUTE=authored npm run verify:realms -- http://127.0.0.1:43870 benchmark test-results/river
BENCH_SCENARIO=forest-fast BENCH_ROUTE=boost npm run verify:realms -- http://127.0.0.1:43870 benchmark test-results/forest-fast
```

The planetary course saves both an early start and a second frame after four more seconds
for Silver Run, Alder Bend, Forest Corridor and Western Ridge Overlook. The output JSON
retains the two statuses separately. Compare the early frames together and use the settled
frames to inspect the materials after admission.

The pair uses a server fixture to stage two pilots 80 m apart above the local surface. It
compares body, clearance and patch counts under High and Low. The normal flight harness uses
keyboard input. Inspect `flightSamples` for motion, exposed tiles and asset failures. Crown
counts include resident records outside the frustum. The renderer's triangle count is the
number actually submitted.

## Collect comparable measurements

For [Milestone 13.11](../milestones/milestone-13.11.md), use the
[Test Realm matrix](../milestones/milestone-13.11.md#test-realm-matrix) and
[measurement protocol](../milestones/milestone-13.11.md#measurement-protocol).
Keep the Solara and Helios exposure replay separate from the general flight benchmark.
Collect profiles and screenshots in separate passes.

Check the resolved buffers throughout each fixed High exposure minute. The
replay records `minShadowSize` and `minCloudPixels`. Expect a 1024 px shadow
map even at eclipse, with 704 × 396 cloud targets at Solara and 680 × 396
in Arrivals. A budget fallback can leave the preset label unchanged. Keep
the failed capture, inspect visual allocation and rerun **both** builds if
either target shrinks.

### Profile rendering in a Test Realm

Run the same route with no profiling options for the score, with `frame` for whole-render
GPU elapsed time and with `passes` for non-overlapping pass queries. Use separate directories.
The same options work with the general `benchmark` replay. Use default development Vite.

```bash
url=http://127.0.0.1:43170
out=test-results/13.11/phase-1
for site in solara helios; do
  for mode in "" frame passes; do
    EXPOSURE_SITE=$site RENDER_PROFILE="$mode" npm run verify:realms -- \
      "$url" exposure-benchmark "$out/$site-${mode:-off}"
  done
done
BENCH_CPU_PROFILE=1 RENDER_PROFILE=cpu EXPOSURE_SITE=solara \
  npm run verify:realms -- "$url" exposure-benchmark "$out/solara-cpu"
BENCH_REALM=docking-lab BENCH_SCENARIO=surface BENCH_ROUTE=authored BENCH_GRAPHICS=high \
  BENCH_CPU_PROFILE=1 RENDER_PROFILE=cpu \
  npm run verify:realms -- "$url" benchmark "$out/surface-cpu"
```

In the launcher, append `?renderProfile=frame`, `?renderProfile=passes` or
`?renderProfile=cpu` before entering a Test Realm. A normal launch leaves tracing off.
The CPU mode skips elapsed queries. The optional Chrome CPU sampler writes a
`.cpuprofile` and GC sample offsets relative to the measured window. Allow for the
reported clock uncertainty. Absence of a sample cannot exclude a short collection.

Open `exposure-benchmark.json` for the two measured minutes. Each check contains raw
intervals in milliseconds, stage boundaries and frame statistics. With profiling enabled,
`checks[].profile` contains distributions and the highest-triangle frame with its actual
groups. For general flight look in `benchmark.json` under `profile`. Load the corresponding
`<phase>-profile.json` (`flight-profile.json` for general flight) to inspect adjacent frames.
Join on the frame ID inside one canvas and use `start` relative to the capture start for
alignment with callback intervals. The lab's `rendering.frameContext` describes the previous
completed submission. HUD samples may lag transitions.

Read `timing` first. Only `plausible` permits inspecting elapsed distributions.
A failed burst check (`fault`, including warm-up) or window check (`timerCheck`)
marks the timer `rejected`. Discard elapsed times for that context. The trace
retains any readings in `rawGpu` for diagnosis. Passing cannot establish accuracy.
Check `supported`, `queries`, `missingGpu` and sample counts. An unsupported,
disabled or unavailable timer leaves GPU duration unknown.

In frame and pass modes, `fenceObservationMs` measures submission end to the
first successful nonblocking poll. It includes queueing and the delay until a
later frame. Use `fencePolls` to see how many frames elapsed. These values cannot
measure GPU execution or isolate a pass. Queue counters (`queries`, `fences`)
include warm-up. Repeat a capture after context loss.

For surface docking, inspect the `aligning` stage, `cpuMs.react` and
`street-mesh` events. A `street-ready` event during warm-up can precede
the capture. Confirm the full mesh and a landed berth before comparing stalls.

For [visibility checks](../benchmarks/rendering-13.11.2.md), start a development
Test Realm with `?viewCulling=explain`. The Architecture visibility panel lists
rejected batches and the reason for each rejection. Numbers identify the original
instance or index block (48 triangles for district streets, 192 elsewhere).
A horizon entry of −1 covers a whole batch.
Choose **Show reference** to restore full batches in place, then **Enable rejection**
to compare again. Use `?viewCulling=reference` for a full run without the panel.
The reference also disables the extra surface apron mask. On the surface route in Landing & Docking, compare the approach, deck edges and landed view. The mask
skips hidden fragments and does not add to the triangle rejection counter.
Neither switch applies to Main. Check the hangar from both sides, the clinic
threshold, lift doors and distant shadows. Compare in motion as well as at rest.

Use a separate `?renderProfile=frame` run for `cpuMs.visibility` and `culling`.
The latter reports bounds tested, actual omissions by reason, triangles avoided
and entire draws removed. Partial ranges can save triangles while keeping a draw.
Inspect one frame at a time when reconciling counts across groups or passes.
Keep the panel, profiler and image capture off during scored trials.

For [screen-space geometry](../benchmarks/rendering-13.11.3.md), inspect
`culling.fullShell`, `coarseShell`, `fullDrum` and `coarseDrum` in a frame
profile. Counts include complete retained runs. A drum can contain several
connected rings. Both `shellSavings` and `drumSavings` are already included in
`culling.triangles`. Add just those two savings to the frame's submissions
to reconstruct the cost with visibility alone. Inspect Three-quarter on
approach and retreat, then walk Arrivals in both directions. Check wing
seams, window returns, floor markers and highlights without the overlay.
A close view can legitimately keep all runs at full detail.

For the [latest frame-time comparison](../benchmarks/rendering-13.11.5-hitches.md),
open **13.11.5 · Hitch review** in Performance. Both builds ran fresh on AC power.
The [frame pacing review](../benchmarks/rendering-13.11.5-pacing.md) build provides
the control. Check individual run times in History. Compare the first docking guide,
seat exit and reboarding in the Solara visit. Check the first street detail,
nearby scenery and landing wash on the Helios surface route. Separate the
Arrivals walk from the pad approach. The seven standard routes appear in
the viewer. The full matrix, combat and travel checks are in the report. Select
**Frame analysis** with local profiles available for CPU times. In a live
Test Realm, `window.eventHorizonLab.status().rendering.oldestJobMs` measures
the oldest queued worker request. It excludes time already on a worker.

For the [batching review](../benchmarks/rendering-13.11.4.md), select
**13.11.4 · Batching** in Performance. Compare the total calls on the
Overview with `groups.terrain` in the separate frame profiles. In a stationary
view, terrain triangles should match and the shadow caster count should stay
unchanged. Turn the camera across a patch edge, then reverse. Look for cracks
during a split or merge and check the waterline in each direction. Run
`lighting-lifetime` to compare program counts across ten resets and revisits.
Use Cities & Weather grid failure and recovery starts to check emergency
guidance and damage. In the Asset Library, isolate one Port Helios landing mark in
Architecture Breakdown and restore it.

For the [docking alignment review](../benchmarks/rendering-13.11.3-alignment.md),
use the Solara exposure benchmark. Compare the entire `aligning/seated` stage
and the intervals starting two to four seconds into the visit. This narrow
window covers the camera entering the barrel. Keep the separate Port Helios
surface landing alongside the two Arrivals minutes. A change to a shared
shader can slow the pad approach even when the walk stays at 60 FPS.
In Performance, choose **13.11.3 · Alignment** and open Screenshots to
inspect the lining, windows, landing discs and lights.

The built-in 512² player shadow has separate submission counts and sits
inside the main GPU query. CPU submission includes nested passes and driver calls. Simulation is inside session advance. Worker
callbacks and React updates can occur between renders. Avoid summing overlapping times,
combining pass peaks or treating triangle counts as GPU milliseconds. An overwritten
window or a discrepancy between grouped draws and pass totals fails the profile.

### Record a flight benchmark

Use the same viewport, device pixel ratio, graphics preset, camera, scenario overrides and route
for each comparison. In the UI, allow shaders and scenery to warm up, then choose **Record 60
seconds** in Laboratory. The menu closes so flight can continue. Keep the viewport visible. When
complete, reopen Laboratory and choose **Export benchmark JSON**.

```bash
VITE_BUILD_REVISION=$(git rev-parse --short HEAD) npm run dev
BENCH_REALM=planetary-lab BENCH_SCENARIO=low BENCH_GRAPHICS=high \
  npm run verify:realms -- http://127.0.0.1:43170 benchmark
BENCH_REALM=planetary-lab BENCH_SCENARIO=low-orbit BENCH_ROUTE=authored \
  npm run verify:realms -- http://127.0.0.1:43170 benchmark
```

The browser benchmark uses a 1920 × 1080 CSS viewport at DPR 1.5, 12 seconds of warm-up and a
60-second capture. The default route is stationary. `BENCH_ROUTE=authored` applies the normal
keyboard/menu route where the scenario supplies one. Record separate runs for `flight-range/course`
(empty space), `flight-range/inspection` (ship), `planetary-lab/high-orbit`, `planetary-lab/entry`,
`planetary-lab/low`, `planetary-lab/ridge`, `capital-lab/capital-flyover`, `docking-lab/hangar`,
`combat-arena/debris` and `transition-range/jump`. For combat and multiplayer, stage the encounter
or connect your clients before starting the manual capture. Browser timing from the selection click
to the first rendered frame is reported separately. Use the `travel` suite for navigation-to-arrival
wall times and `npm run test:load -- 2 8 16` for short authority and transport measurements.

The JSON records FPS, 1% lows, p50/p95/p99 frame times, frames over 33.4 ms, draw calls, triangles,
geometry and texture counts, terrain patches/cache, city/scenery peaks, worker timing and viewport.
It includes the realm, scenario, resolved setup, seeds, graphics, browser, build mode and revision
when supplied. The harness revision and dirty flag describe the script checkout when it differs
from the build. Heap size and GPU model depend on browser support. The realm capture reports GPU
timer availability. Use the separate `capturePlanetaryViews.mjs` motion benchmark for elapsed GPU
times where WebGL timer queries are supported.
A hidden interval or a frame over 250 ms invalidates the run. Renderer resource counters help track
repeated switching. Long-run heap and GPU leak analysis still requires browser profiling.

The planetary course combines the showcase, vegetation, water, weather and Shipyard & Fleet scenes.
Set `PLANETARY_ROUTE=river-mist,barrier-islands,planetary-stress` for a short art inspection and
`PLANETARY_ROUTE_SECONDS=14` for a brief pass at each start. The full route uses longer flight
windows. Use `BENCH_ROUTE=boost BENCH_SCENARIO=forest-fast` for the repeatable 60-second
boost and reversal benchmark. The selected spacecraft and the production renderer, physics,
traffic and keyboard controls are used throughout.
The benchmark suite records flight phase, speed, altitude, docking, and jump state during the
capture. Use those samples to identify phases such as touchdown in a longer window. Set
`BENCH_CPU_PROFILE=1` to capture a separate Chromium CPU profile while the benchmark runs. Profile
matched runs with the same settings, since attaching the profiler can influence frame timings.
`BENCH_PATROL_COUNT=5` with `BENCH_REALM=combat-arena BENCH_SCENARIO=arena` stages a patrol just before
recording, then drives short steering and firing passes. The export includes hostile count and
hull samples to show which parts of the frame window contain combat.

## Multiplayer isolation

Run `SERVER_TEST_REALMS=true npm run server` on loopback alongside the development client. Select
**Hyperspace & Multiplayer**, open **Esc → Multiplayer**, and give both clients the same
instance name and distinct callsigns. A third client in the Main Universe shares no room with them.
Use another instance name to separate two test groups. The test panel offers bounded latency,
jitter and packet loss, plus a connection-drop action. Exercise port contention and reconnect
through normal controls. Use `npm run test:integration` for real-socket assertions or
`npm run verify:realms -- http://127.0.0.1:43170 network` for the three-browser-client check.
The test pilot selects **Vesper → Rime → Rime Survey** and presses **Enter**. The check waits
for the ship to dock at the spaceport in the destination room.

For the lighting comparison, run the following in separate terminals. This uses a
temporary fleet database and a separate control pool in the same Test Realm.
All three clients use Hyperspace & Multiplayer. The replay turns the
chase cameras toward the other ship, samples paint, lights and pose on both clients,
then checks departure, transfer and docking. Keep WebGL readback out of timing runs.

```sh
SERVER_HOST=127.0.0.1 SERVER_PORT=43925 SERVER_TEST_REALMS=true SERVER_FLEET_DB="$(mktemp -d)/fleet.db" npm run server
VITE_MULTIPLAYER_URL=ws://127.0.0.1:43925 npm run dev -- --host 127.0.0.1 --port 43923 --strictPort
npm run verify:realms -- http://127.0.0.1:43923 lighting-network test-results/lighting-network
```

The autopilot browser check launches its own loopback QA authority. Start a development client
for it.

```sh
VITE_MULTIPLAYER_URL=ws://127.0.0.1:43178 npm run dev -- --port 43177
```

In another terminal with `PLAYWRIGHT_MODULE` set, run the replay.

```sh
CAPTURE_DPR=1 node scripts/capturePlanetaryViews.mjs http://127.0.0.1:43177 43178 test-results/autopilot multiplayer autopilot
```

The fixture places the pilot inside Solara's departure clearance. The browser selects Vesper
and uses two Tab presses to lock the waypoint and engage autopilot. It checks the shared
marker in all three states and confirms that autopilot starts cruising without a throttle input.
It reduces throttle with S and verifies that the same pilot resumes flight in Vesper.
The report records the authority's route and the throttle before and after input.

Main keeps the last settled charted system under its own local storage key. Test setups are recreated
from definitions and only the recent-realm list is remembered across browser sessions. Guest
reconnect tokens are per tab and scoped by endpoint, realm and instance. Realm selection leaves the
active room. Dropped network clients retain the normal reconnect reservation before cleanup.

## Add a test realm

1. Register the selector metadata in `src/engine/realms/realmDirectory.ts`. Pick a stable ID and
   declare whether it supports combat, hyperspace or multiplayer. Use disposable storage for tests.
2. Add the scoped catalogue and starts in `src/engine/realms/testWorlds.ts`. Reuse existing
   `StarSystemDefinition` records, seeds and production assets. An inertial range can have no
   celestial bodies. Astronomical systems require their usual hierarchy and safe arrivals.
3. Give each scenario a stable ID and a validated arrival, body-relative, berth-relative or ring
   start. Use `scenarioPose` for safety checks and the shared validators for system budgets. Never
   add a direct client position command to the multiplayer protocol.
4. Run the realm tests and relevant browser suites. Report what actually moved through simulation,
   what was staged by scenario setup, the browser conditions and any unavailable measurements.

The current controls cover physical scenario placement, world time, graphics, camera inspection,
encounter count and bounded asteroid count. General live editing of cities, climate, NPC loadouts,
or ship archetypes would need additional authoring. Missions and progression systems are upcoming;
there are no mission, currency or inventory records to migrate or populate.

## Local verification baseline

Chromium on Apple M2 Pro verified two keyboard descents from 22 km to touchdown at Pelagos Survey
Base, a Port Helios flyover, Solara Orbital hangar docking, and destruction of a practice target.
The transition lab recovered from a staged destination preparation failure and completed the
Solara → Vesper → Aether → Solara circuit. The Main Universe completed a separate jump to Vesper
and restored it after a sandbox visit. A production preview passed the smaller desktop, phone and
tablet startup checks. The browser multiplayer run used two clients in one named test instance and
one in Main. A test pilot transferred to Vesper while the Main client stayed in its own Solara
room. Real-socket tests also checked different instance names, direct join rejection and realm/pool
binding for travel permits.

Five complete switching cycles in Chromium held at 1,060 DOM nodes and 214 JavaScript listeners
after each return to the selector, with zero remaining workers. Collected main-thread heap rose from
18.5 to 20.4 MiB across those cycles. Earlier heap snapshots exposed retained Fast Refresh roots and
the Three r182 physical-lighting lookup's texture listeners. These checks cover the repeated session
lifecycle and a short heap sample. Longer browser and GPU measurements are separate work.

A 60-second stationary capture at Pelagos's 240 m start on Apple M2 Pro averaged 60.0 FPS at
1920 × 1080 CSS pixels and DPR 1.5. At High quality, p95 frame time was 18.5 ms, p99 was 20.4 ms,
and the 1% low was 45.3 FPS. The scene peaked at 71 draw calls and 125,274 triangles. The measurement
uses the local Chromium Metal renderer and a 12-second warm-up.

The 10-second local Main combat load samples used Node 22 on macOS, with server and clients sharing
one process. CPU is a percentage of one core. Binary rates are per client, excluding WebSocket/TCP
headers. These samples describe localhost behavior on this machine.

| Clients | Mean tick (ms) | Max tick (ms) | Down/up (KiB/s) | Ack p95 (ms) | CPU   | RSS (MiB) | Overruns |
| ------- | -------------- | ------------- | --------------- | ------------ | ----- | --------- | -------- |
| 2       | 5.21           | 10.13         | 200.0 / 4.9     | 38           | 25.3% | 166.1     | 0        |
| 8       | 7.75           | 11.71         | 495.5 / 4.9     | 50           | 35.4% | 182.5     | 0        |
| 16      | 12.01          | 17.20         | 826.4 / 4.9     | 59           | 57.6% | 190.5     | 0        |


## Asset Library

### Finding a former tab or scenario

| Previous entry or task                                                          | Current path in development                                                                                                                                                                               |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Structure Lab, kits, assemblies, interiors and props                            | **Asset Library → Architecture**. Select the corresponding list.                                                                                                                                          |
| Cities, space stations, terrain surveys and landing tools                       | **Architecture → Cities** or **Space Stations** for facilities and views. Choose **Terrain & Foundations** in Cities or **Landing Spots** for a berth or blank studio.                                    |
| Character Lab, roster, rigs, wardrobe and suits                                 | **Asset Library → Characters & Interiors**. Equipment holds suits. Search **Wardrobe** for the flight pilot.                                                                                              |
| Collision course, moving station, sealed chamber, parked and surface starts     | **Test Realms → Characters & Walking** or **Characters & Interiors → Walking Scenarios**. Pick a start before launching.                                                                                  |
| Asset Lab, ships, mounted equipment, buildings, stations and environment models | **Asset Library → 3D Models**. Materials, LOD, Stress and the showroom stay with the selected model.                                                                                                      |
| Actor animations and mechanical clips                                           | **Characters & Interiors → Animations** or **Compare motion** for actors. Open **3D Models** for embedded clips. The [character tracker](../character-tracker.html) links to the selected model and clip. |
| Search Assets, counters, rankings and distribution                              | **All Assets** on entry, **Search Assets** in inspectors, **Usage & Statistics** for comparisons.                                                                                                         |
| Flight, combat, armory, planet, city, fleet, story, travel and sandbox starts   | Select the [corresponding Test Realm](../milestones/milestone-16.md#destination-map), then **Esc → Laboratory**. The original scenario IDs still work.                                                    |
| Chapter I and its development checkpoints                                       | **Play → Chapter I** for the public save. **Story & Missions** for disposable starts.                                                                                                                     |
| Frame analysis, screenshots and recorded trajectories                           | **Development Tools → Performance**. This archive is read-only.                                                                                                                                           |

### Inspecting and testing assets

Choose **Asset Library** in the desktop development launcher. **All Assets** focuses
search without loading a preview. Type a name, use ↓ to focus the results and press
Enter to inspect the selection. Space selects a row without leaving the list.
Back and Forward revisit selections. Esc closes Search Assets first. Outside active
sessions, Esc returns from an inspector to its origin, then leaves the library.
Clear a nonempty search with Esc before leaving All Assets.

Use the top row to switch inspectors. Try Pip’s **Walk** in **Characters & Interiors**,
switch to **3D Models** and return. A stage-only action such as **Trot** pauses on
the production model and remains selected when you go back. Confirm or cancel discarding
unsaved edits when leaving the library. Spot edits belong to the open spot, and pilot
fittings stay local until you choose **Save pilot**.

Choose **Test in Game** on a supported result, character or production model.
Review the destination and actor or hull first. Pip, Socket and the flight pilot
can run the three walking courses. Character flight and surface starts use the
flight pilot and fixed P-8 Peregrine. To try another hull, use its private landing
spot choices or **Architecture → Landing Spots** and check clearance. The private
spot leaves the saved Manta visit alone. Starting a new Manta visit can replace
the previous visit in this tab.

Use **Back to library** from the course, architecture header or flight test controls.
In flight you can also press Esc and open **Laboratory**. The walking chooser has
**Back to stage**. Reset keeps the caller. Cancelling a flight load or pressing
browser Back restores the selection and focus. **Return to realm selection** exits
explicitly. Run `node scripts/playtestStructures.mjs "$dev" playable` against the
development server for the return, cancellation and rejected berth checks.

Bookmark the current URL to share a result and its filters. The old `?realm=structure-lab`
and `?realm=character-lab` links still open Architecture and Characters respectively.
An explicit tab takes precedence. Character starts keep their original scenario links.
Refresh restores the selection without replaying edits or requesting a saved visit.

| Tab                    | Sections                                                                                  |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| All Assets             | Search, filters, usage counts, placement details and inspector shortcuts                  |
| Architecture           | Kits, Assemblies, Interiors, Furniture & Props, Cities, Space Stations, Landing Spots     |
| Characters & Interiors | Characters, Rigs, Animations, Wardrobe, Equipment, Walking Scenarios                      |
| 3D Models              | Single-seat, Multi-seat, Capital, Equipment, Buildings, Stations, Environment, Characters |
| Usage & Statistics     | Overview, Rankings, Reuse Opportunities, Distribution                                     |

In **3D Models**, select **Single-seat**, **Multi-seat** or **Capital** and search by model name or role.
Select **Multi-seat → Foundry T-36 Tern** to inspect the cockpit, the crew station
attachments and the independent BoardingRamp and LandingGear animations.
**Usage & Statistics** uses the same classes for its model counts.

The inspector lists use the same search terms as All Assets. Try `crew-pip dog`
in **Characters** or **3D Models → Characters**. Use **Rigs** to find a skeleton by
actor and open its usage counter. **Group by type** groups characters and rigs by
species. The library remembers each inspector’s search and grouping for this visit.
For a supported character clip, **Compare motion** in the model controls opens
the same side-by-side review as the character stage. Selecting another actor in
the review also changes who returns to the stage. Cowl and Torque use Slither.

Run `node scripts/playtestStructures.mjs http://127.0.0.1:43170 inspectors` to check
keyboard selection, motion playback and stepping, the rig list, fitting save and
cancel, and the Peregrine factory comparison.

**Interiors** and **Furniture & Props** open the same variants and parts as **Kits**.
Choose **Explore on foot** to enter a supported layout or destination.
Under **Characters & Interiors**, preview animations on the selected rig. Use **Wardrobe** for
fittings and **Equipment** to preview suits. **Save pilot** saves the fitting for this tab.
**Walking Scenarios** lists courses and disposable visits. Its **Lab** counters show
selectable actors for a course or character roles in a start. The flight baseline has none.

Open **Search Assets** from any tab or click a counter to start on a specific item.
Search by name, ID, family, role, kit number or location. Try `dogs fleet commander`,
`crew-pip happy` or `kit 08 approach lights eclipse`. The **3D Models** filter lists
each production model once. The **Animations** search filter includes character and
mechanical clips. Choose **Inspect** or **3D Models** on a character or clip to open
the corresponding inspector. Use **Parent** to find the owner of a clip or part.
Arrow keys, Home and End work across result pages.

The placement survey adds districts, sources, locations and counts as it finishes.
A dash means the count is unknown. While the survey is unavailable, you can still
inspect assets or launch walking starts. **Retry** keeps the query, filter and selection.
Expand a location to highlight an installation or follow **Source** to the part or
builder that produced it. The `search` suite in `scripts/playtestStructures.mjs`
delays and fails a survey, checks both inspectors, then retries with the real worker.

In **Usage & Statistics**, choose a category in **Overview** to open its rankings.
Use **Reuse Opportunities** to find models without NPC roles, unused clips, parts seen
only in assemblies and assets concentrated in one place. **Where used** lists their
references. **Inspect** opens the corresponding inspector. Choose **Back to ranking**
to restore your search, sort, expanded rows, scroll and focus in the same visit.
**Variant coverage** compares variants for kits, models for families and clips for
characters. **Distribution** groups placements by destination or system and lists
configuration assignments separately. Select a physical count to highlight its
placements. Crew, system and assignment counts open usage details.

Run `node scripts/playtestStructures.mjs "$dev" statistics` to check a cancelled
survey, an obsolete reply, ranking returns, rig and lab links, a Port Helios
highlight and a disposable flight. The replay compares the complete usage index
before and after inspection and flight.

- **Production models** includes each manifest model once. Fleet hulls, landing gear
  clips, capital vessels, mounted equipment and terrain palette slots count their
  configuration bindings. Architectural models count installations in surveyed sites.
  Live traffic, streamed copies, showroom previews and stress samples add no uses.
  **Model clips** lists mechanical animations. **Animations** covers character clips.
- **Main** includes placements and gameplay assignments. Character models and their
  embedded rigs have separate rows. An animation belongs to one rig. Its count tracks
  bindings in character roles, independent of how often the animation plays.
- A fitting counts its selector binding, any default assignment and each worker using it.
  Suit counts include the selector and air and temperature combinations that recommend it.
  Player preferences and preview clicks never affect the numbers.
- **Utilization** is the fraction of catalogue entries used in Main. **Reuse** is the
  fraction of those used entries placed at two or more sites. Global configuration
  references have no site. Interior variants and props overlap the structure catalogue.
  Read each category independently.
- **Least used** starts at one. **Never used** includes all entries with zero Main uses.
  **Lab only** narrows that list to assets with lab references. **Most concentrated**
  compares the largest site's share among assets with at least two placements.
  See [structure counters](../structure-laboratory.md#usage-counters) for the distinction
  between installed parts and complete example layouts.

## Architecture

Run `npm run dev` and choose **Asset Library → Architecture** in the desktop realm picker.
The lab is a disposable local scene. Leaving discards the layout. Main and multiplayer
stations keep their existing designs.

Open [Landing Spots](../structure-laboratory.md#landing-spots) to inspect a bare spot
or select a city or orbital station, berth and fleet hull. The `landing` replay
checks placement and reset on an empty grid. At Helios Pad 03 and Manta Pad 06 it
runs both **Test boarding** and **Test landing**, walks, reboards and takes off.
Returning to inspection keeps the host, berth, hull and applied local edits.
Reset removes those edits. The replay also checks canvas cleanup and storage isolation.

Choose a kit in the left **Catalogue**. Search by name or kit number, then press
Enter to load the first match. The `sidebar` replay checks keyboard browsing, filtering,
collapsing the catalogue and keeping walkthrough controls separate from search.
The [usage replay](../structure-laboratory.md#usage-counters) checks the unused
filter, part search, berth links, highlighting and the return to a kit and assembly.
The `architecture` replay in `playtestStructures.mjs` follows a framed part to a
station, opens its source, compares the returned image and checks the highlighted
view through reload and history. It opens every assembly and destination.
**Layout** switches between authored arrangements.
**Collision** shows amber supports and green solids. In **Explore on foot**, press E at a
nearby control. **Stats** adds WebGL draws, triangles, resident geometry and textures,
and local X, Y and Z. It samples individual frames, so mirror refreshes affect the readings.
**Kits** lists 01 through 26. **Assemblies** lists **Passenger terminal**, **Connected tour**,
**District spaceport**, **Expedition campus** and **Habitation wheel**. Use Left/Right or
Home/End in the tab strip. In **Cities** and **Space Stations**, choose a place, district
or facility and bookmark. Inspect the same framing in all three visibility modes.
Use **Noclip** to move through geometry. Set **Shift speed** in the bottom bar,
then hold Shift while moving. Choose **Flight** to start a disposable
Peregrine at the port. Press Tab to take off, W to accelerate and C for the cockpit.
Reset ship starts over at the berth. The flight replay checks departures from every
selectable station and the three city ports, the switch back to Noclip and storage isolation.
See [Inspecting a place](../structure-laboratory.md#inspecting-a-place) for the controls
and the construction status legend. Open [Architecture Breakdown](../structure-laboratory.md#architecture-breakdown)
beside the status to compare source families, measurements, filters and placements.
The architecture replay checks full scope totals, generated and merged geometry,
a return from Kit 21, walkthrough safety, worker cancellation and compact windows.
If a server predates registration, restart it and reload the desktop page. Browser replays
assert the complete ordered list before starting.

In [Kit 26 · Elevators](../structure-laboratory.md#kit-26--elevators), select
**Layout → Express → Explore on foot**. Press **3** and wait for the landing to
open, then **1** to return. The `elevators` replay also tests an adjacent exit,
manual operation and the compact desktop layout. The `station-elevators` replay
opens each station preset, checks the parts catalogue and rides the automatic
car to the upper landing at Solara Orbital and Rime Survey.
The `kit-lifts` replay isolates the Vertical Access car and both Cargo finishes,
then rides each lift up and down using **E**.

Select **Connected tour** and pick a highlighted start, then **Explore on foot**. Run forward
with Shift + W. The first gallery gate opens automatically. Press E once at Lock A and
again at Lock B. Wait for A to seal and the chamber to equalize before B opens.
Climb the centre stair to the upper deck and continue through the hangar to the bridge.
The route works in reverse. To test the lift directly, pick **04 · Vertical Access**,
then **Layout → Express lift → Explore on foot**. Stand fully on the platform and press E.
Allow 2.4 seconds for travel. The lift holds while the rider straddles the sill.

Select **District spaceport** for the second tour. Choose a start in the scrolling list.
**Explore on foot** puts the pilot at that section, while **Noclip** starts just inside the entrance.
Choose **Grand interchange** to start facing the stairs. Hold Shift + W to visit Command,
or use A and D along the illuminated crossway. The five exits run from A on the left
to E on the right. Follow E through the bridge to the tram or start at **16**.
Step past the moving walkway into the car, then press E when fully aboard. The
20 m ride takes 4.5 seconds. Walk out the far end to the residences. S takes you back
to the car and E returns it. If the car is at the other dock, E calls it first.

In **Expedition campus**, hold Shift + W from Terminal Square. Cross the boulevard,
take the stairs at Orbital Exchange and keep going to enter the cutter at +3.2 m.
To take the loop instead, turn right at the exchange and follow the shelter, farm
and marina back to the square. Take the east branch at Lookout Plaza for Security
and press E at the bulkhead. For a view of the three pads, select the terminal
in Layout, choose **Noclip**, then toggle **Flight bounds**. **Stats** includes the
nearest destination mark. See the [destination guide](../destination-construction.md).

In **Habitation wheel**, follow the curved outer gallery around all eight sectors.
Check the sector identifiers in Stats. Switch to **Noclip** for an overhead view.

For a quick fixture check, enter **11** or **12** on its own and press E to rest or sit.
Press E again to leave. In **15** toggle main power at the first console and watch Stats.
The air and water feeds should follow. Lighting presets are independent of utility state.
Returning to Layout resets the visit. Start a new walk to restore all supplies.

The [kit guide](../structure-laboratory.md) lists the available demonstrations. For a
repeatable browser check, set `PLAYWRIGHT_MODULE` as above and use the local Vite URL.
Run the last command without concurrent captures or test workers.

```sh
node scripts/playStructureSites.mjs http://127.0.0.1:43170 test-results/sites
node scripts/playStructureSites.mjs http://127.0.0.1:43170 test-results/shift-speed noclip
node scripts/playStructureSites.mjs http://127.0.0.1:43170 test-results/structure-flight flight
node scripts/playStructureSites.mjs http://127.0.0.1:43170 test-results/landing-spots landing
node scripts/playStructureSites.mjs http://127.0.0.1:43170 test-results/breakdown architecture
node scripts/playtestStructures.mjs http://127.0.0.1:43170 architecture
node scripts/playTerrainInspection.mjs http://127.0.0.1:43170 test-results/terrain-inspection
node scripts/playtestStructures.mjs http://127.0.0.1:43170 sidebar
node scripts/playtestStructures.mjs http://127.0.0.1:43170 assets
node scripts/playtestStructures.mjs http://127.0.0.1:43170 usage
node scripts/playtestStructures.mjs http://127.0.0.1:43170 tour
node scripts/playtestStructures.mjs http://127.0.0.1:43170 elevators
node scripts/playtestStructures.mjs http://127.0.0.1:43170 station-elevators
node scripts/playtestStructures.mjs http://127.0.0.1:43170 kit-lifts
node scripts/playtestStructures.mjs http://127.0.0.1:43170 spaceport
node scripts/playtestStructures.mjs http://127.0.0.1:43170 construction
node scripts/playtestStructures.mjs http://127.0.0.1:43170 lifetime
node scripts/playtestStructures.mjs http://127.0.0.1:43170 catalogue
node scripts/playtestStructures.mjs http://127.0.0.1:43170 finishes
node scripts/playtestStructures.mjs http://127.0.0.1:43170 performance
```

For the original **01 · Passenger Gallery** checks, use the following sequence.

1. In **Exploded**, drag to orbit and scroll to zoom. Select a part to inspect it and read
   its measured width, height and depth. Select it again to return. **Assembled** shows
   the complete 6 m wide, 4 m high, 4 m long sample bay.
2. **Layout** shows the walkable gallery with the roof removed. Add or remove bays
   (one to six) and change the right wall of each bay. The opposite wall stays glazed.
   The observation lounge adds 4 m. Check **End gate** to put automatic doors before it.
   The side airlocks stay sealed. **Collision** outlines the walking and camera obstacles.
3. In **Explore on foot**, use WASD, Shift to run, Space to jump, the arrows to look and C
   to recenter. Run through the optional gate in both directions. Check that the panels
   open in time and close after you pass. **Noclip** moves a free inspection camera with
   WASD, arrows and R/V for height. It can pass through geometry.
4. Compare Signature, Port Helios, Pelagos Haven and Solara Orbital in daylight, night,
   emergency light and blackout. For a clear comparison, set Bay 02 to Seating and
   enable the end gate. Switch finishes in place. H hides or restores the interface
   in either immersive view. Escape returns to Layout. **Exit library** returns to the picker.

Orbit and zoom in **Exploded**, then switch from daylight to night and back. The framing
should stay fixed. In the default Signature walkthrough, watch the pilot shadow cross the
window shadows and check the deck reflections as you approach the gate.

In short local Chromium samples (Apple M2 Pro, ANGLE Metal, 1600 × 900, DPR 1), average
WebGL draws per animation frame fell from 349 to 224 while holding W in the default
daylight walkthrough and from 353 to 165 standing still. The settled exploded view went
from 48 to zero. Each sample lasted 2.2 seconds and counted all passes. These numbers
measure draw submissions only. Frame time depends on the device and scene.

## 3D Models

Open **Asset Library → 3D Models** and select a category. Use Showroom for the reference catalogue,
LOD for forced tiers and the repeatable camera sweep, Materials for PBR channel inspection, and
Stress for instanced versus individual draw measurements. Run the asset benchmark after
`npm run assets:generate -- meridian-peregrine` to compare a fresh raw GLB with the production file.
See the [asset pipeline guide](../asset-pipeline.md).

## Aerial landscapes

Start **Planets & Terrain**, press Escape, open Laboratory and choose the **Aerial
landscapes** group. The Elysium scenarios use the same local coordinates and heading.
Use V to descend, R to climb and W for forward flight. In chase view, check whether
woodland edges hold still as you descend from 2.5 km into the canopy and reverse course.
Compare sunset and night at the same location. On Boreal check the ice at 25 and 55 km
for repeated tiles. On Thalassa check for dark polygons around the barrier islands.

With the default development server running, set `PLAYWRIGHT_MODULE` to an installed
Playwright ESM entry. Optionally set `CHROME_EXECUTABLE` to a local Chrome binary.
Use a fresh output directory for each build. Keep the timing runs separate from other
GPU workloads and run the same list in the same order on both builds.

```sh
node scripts/playtestAerial.mjs http://127.0.0.1:43170 test-results/aerial/stills 0 \
  coast-500 coast-1000 coast-day coast-dusk coast-night coast-5000 coast-10000 \
  ice-25000 ice-55000 aerial-reef aerial-ash aerial-dunes aerial-crater aerial-bands river-mist coast-orbit deep
node scripts/playtestAerial.mjs http://127.0.0.1:43170 test-results/aerial/reversal sweep coast-10000
node scripts/playtestAerial.mjs http://127.0.0.1:43170 test-results/aerial/flights 60 coast-day ice-55000
```

Stills and benchmarks use High at 1920 × 1080 CSS and DPR 1.5. The 1366 × 768 sweep
takes screenshots during flight and checks coverage, hull and worker status. Benchmarks
wait 6.5 seconds before the initial capture, tap W and measure browser callback intervals
with performance.now(). The end capture follows the timed window. Compare recorded speed
and endpoint altitude as keyboard events can cross a simulation tick. The JSON includes
the drawing buffer, renderer, flight telemetry, measured intervals and sampled resources.
See the [9.5.1 record](../milestones/milestone-9.5.1.md) for paired images.

## Instrument flight verification

Use the existing Playwright setup with Chromium. The [18.7 flight record](../milestones/milestone-18.md#187--blind-flight-multiplayer-and-performance-verification)
describes the starting conditions and measurement limits. Start a dedicated Vite process
with an unused loopback multiplayer endpoint.

```sh
VITE_MULTIPLAYER_URL=ws://127.0.0.1:43386 npm run dev -- --host 127.0.0.1 --port 43385
```

In a second terminal run the checks separately. The two-pilot replay starts its own
server. Use the same port as the multiplayer URL. Set `PLAYWRIGHT_MODULE` to an external
Playwright module and `CHROME_EXECUTABLE` to the browser path if needed.

```sh
url=http://127.0.0.1:43385
out=test-results/instrument-flight
RECORD=1 node --import tsx scripts/verifyInstruments.mjs "$url" "$out" solo
SERVER_PORT=43386 RECORD=1 node --import tsx scripts/verifyInstruments.mjs "$url" "$out" two
RECORD=1 node --import tsx scripts/verifyInstruments.mjs "$url" "$out" comparison
node --import tsx scripts/verifyInstruments.mjs "$url" "$out" sight
node --import tsx scripts/verifyInstruments.mjs "$url" "$out" daylight
node --import tsx scripts/verifyInstruments.mjs "$url" "$out" decks
node --import tsx scripts/verifyInstruments.mjs "$url" "$out" pages
node --import tsx scripts/verifyInstruments.mjs "$url" "$out" warnings
node --import tsx scripts/verifyInstruments.mjs "$url" "$out" fitted-travel
node --import tsx scripts/verifyInstruments.mjs "$url" "$out" weather
node --import tsx scripts/verifyInstruments.mjs "$url" "$out" bench
node --import tsx scripts/verifyInstruments.mjs "$url" "$out/cockpit" bench cockpit
npm test -- tests/blindFlight.test.ts tests/approachNetwork.test.ts tests/instrumentApproach.test.ts
```

Append `ridge`, `clear`, `behind` or `offset` to `solo` or `two` to select one start.
The 19.7 matrix used `solo ridge,offset,clear` and `two ridge,offset`. The clear
control keeps the Rime ridge start and advances the clock from 76,280 to 76,680 s.
Set `CONTROL=manual` or `CONTROL=auto` to isolate one control mode. The script opens
a fresh browser context per flight. Only the initial clock and pose come from the
fixture. The replay uses keyboard inputs and records HUD cues through settling.
Use `RECORD=1` for silent WebM videos. Keep recording off and close other replays
during the benchmark. The deck suite accepts a hull ID such as `tern` after `decks`.
It checks profile placement, overlap, projected bounds and the second Drive sheet on each hull.
The two contrast values describe the speed and altitude digits in each captured JPEG.
They include the outline and background. Inspect the images at full size too.

For the [19.7 comparison](../verification/milestone-19/review/index.html), run `comparison`
against both builds in separate directories. Serve the same QA file
`scripts/planetaryFixtures.ts` with each Vite build. The reference used a temporary
archive of 8e9d5e4d. Keep the current replay driver. Use `cruise,combat,ridge,helios`
or a subset after `comparison`. Check the 512 × 320 crops, full frames and recordings
across the camera changes. The ridge and Helios runs start separately. Use `sight`
to measure projection and suppression and `daylight` to check the clearance prompt,
low-level guidance and release of held input over sunlit Rime snow.

Use `pages` for cockpit radio, window resizing and a ridge warning during page inspection.
Use `warnings` for the muted Rime ridge with reduced motion. Check the same impact
range above the sight and on the profile. Open map search during the climb warning,
close it with Escape twice and follow the pull-up cue to clear the ridge.
Append `SERENA`, `ATHENA`, `ATLAS` or `ECHO` after `warnings` to check playback
through the same camera and map changes. Use a separate output directory per run.
Use `fitted-travel` for the Main cockpit handoff from Drive through transit to Route.

## Clouds and weather

For radar, open [Rime Survey in a whiteout](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-approach-snow&time=985610).
Press **M**, select **Rime**, expand **Planet**, toggle **Weather** and select **Rime Survey**.
Expect low visibility and **SHEAR** at arrival. Select another cell, use **Locate**, then
inspect **+3 min**. Check that the site clears in the preview while the live ETA still
shows a blizzard. Use **Alternate** to select Rime Reach with the keyboard. Return to
Rime Survey, close the chart and compare the cockpit report with the map. Only **GO**
should engage the selected route from the chart. Repeat after the front at 985800.

To follow fresh snow, open **Planet** (9) on Rime's glacial headwall
[before snow](http://127.0.0.1:43170/?realm=planetary-lab&scenario=glacial-wall&time=21600),
[in the blizzard](http://127.0.0.1:43170/?realm=planetary-lab&scenario=glacial-wall&time=21800)
and [after clearing](http://127.0.0.1:43170/?realm=planetary-lab&scenario=glacial-wall&time=22050).
Expect no fresh layer, then about 4 cm and finally about 8 cm. Check **Low** and
**Ultra**. The weather clock continues while flying, so compare readings at the same time.

Compare Rime Survey [before the front](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-approach-snow&time=985500)
and [after the front](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-approach-snow&time=985800).
The landing rings and street remain clear between drifts. From
[Arrivals](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-hall&time=985800),
check the **FRESH** reading by the café and the dry floor beneath it.

For lightning, open [Silver Run by day](http://127.0.0.1:43170/?realm=planetary-lab&scenario=sky-valley&time=515348).
Press **Shift** once to enable audio. Look ahead for a ground strike about five seconds
after flight starts. Thunder follows roughly 7.6 seconds later. Try
[Silver Run at night](http://127.0.0.1:43170/?realm=planetary-lab&scenario=sky-valley&time=479233)
and press **C** immediately for the cockpit view. Pause and resume after the bolt
to check that the pending sound clears. Look above the horizon for an in-cloud
strike on [Thalassa](http://127.0.0.1:43170/?realm=planetary-lab&scenario=sky-rain&time=10182).
Repeat with **Reduce flash intensity** enabled. Expect the **THUNDERSTORM**
readout and delayed sound without the flash.

For wind shear, compare [Rime Survey at 710 s](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-approach-snow&time=710)
with [the same approach at 30 s](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-approach-snow&time=30).
Check **WIND SHEAR** beside ground speed and switch cameras with **C**. Expect the
warning in the blizzard and ordinary crosswind without a warning at 30 s. The
[flight comparison](../milestones/milestone-17.md#174--gusts-turbulence-and-wind-shear)
uses the pad approach beacon for repeatable descent and recovery measurements.

For a frozen approach, open [Rime Survey in heavy snow](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-approach-snow&time=985578).
Watch the visibility readout fall to 20 m over roughly 45 seconds. Switch cameras with **C**.
Leave the ship holding position for another two minutes to see the port reappear.
For the same front on foot, start at [Pad 1](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-pad-1&time=985610)
and press **F**. Compare the exposed pad with [Arrivals](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-hall&time=985620).
The terminal should stay clear while the board beside the café reports the blizzard.

To see two storms overlap, open [Boreal at 3,090 s](http://127.0.0.1:43170/?realm=planetary-lab&scenario=sky-snow&time=3090)
and select **Planet** (9). Look for **BOREAL-012 · PEAK** and about 250 m visibility.
Compare [3,200 s](http://127.0.0.1:43170/?realm=planetary-lab&scenario=sky-snow&time=3200)
with [3,240 s](http://127.0.0.1:43170/?realm=planetary-lab&scenario=sky-snow&time=3240).
The first cell fades and **BOREAL-013** takes over. Both starts show a 20 m whiteout.
At [3,600 s](http://127.0.0.1:43170/?realm=planetary-lab&scenario=sky-snow&time=3600)
the site is clear and the cell label disappears.

In **Planets & Terrain → Clouds and weather**, select **Thalassa · descend through
storm**. Hold V through the top of the deck, watch the instruments at zero visibility,
release near 600 m and climb with R. Verify the coastline reappears below the deck, the
ship stays sharp and thundercloud light fades smoothly. Try a turn in Elysium's sunset
and repeat with reduced motion. Check the same bank at Low and Ultra.

Use the same Playwright setup as Aerial landscapes. The following commands drive the
actual chase camera and keyboard controls. Run each independently.

```sh
url=http://127.0.0.1:43170
node scripts/playtestAerial.mjs "$url" test-results/weather/stills 0   sky-sun sky-above sky-dusk sky-night sky-snow sky-dust sky-ash sky-rain sky-valley sky-entry   coast-day ice-55000 river-mist coast-orbit aerial-bands alpine-spine coast-night coast-1000
node scripts/playtestAerial.mjs "$url" test-results/weather/descent sweep sky-entry
node scripts/playtestAerial.mjs "$url" test-results/weather/turns maneuver sky-sun
node scripts/playtestAerial.mjs "$url" test-results/weather/flight 60 sky-above sky-rain coast-day
node scripts/playtestAerial.mjs "$url" test-results/weather/gpu gpu sky-above sky-rain sky-dusk
```

For two clients, use the loopback Main Universe instructions above. Add
`QA_RIVER_RAIN=1` to the `QA_SURFACE_SCENARIO=river` command for
`seamless-multiplayer`. The QA server sets the Silver Run storm time. Both clients
must report rain above 0.9 intensity and agree within 0.05.

The maneuver checks all four presets and viewport resizing, then boosts through opposing
turns and rolls. The GPU diagnostic wraps indexed draws in WebGL timer queries for 180
frames when the extension is available. Query overhead and tile flushes can distort
these values. Keep them separate from the 60-second foreground measurements.
See [Milestone 9.5.2](../milestones/milestone-9.5.2.md) for paired captures and limitations.

### Matched weather checks

Run the [17.8 checks](../milestones/milestone-17.md#178--main-multiplayer-and-performance-verification)
with the Playwright module and Chrome executable configured as above. Use a dedicated
default-mode Vite process. In one terminal run the following command.

```sh
VITE_MULTIPLAYER_URL=ws://127.0.0.1:43229 npm exec -- vite --port 43228 --strictPort
```

In a second terminal run each command separately. The network replay starts its own
loopback server, opens two disposable browser contexts in Main and places the landing
ship at Rime Survey's approach with the observer on Pad 2. It drops the first
connection while the pilot is outside. Check the per-client clocks, visibility,
snow depth, storm IDs and cumulative corrections in each `rime.json`.

```sh
url=http://127.0.0.1:43228/
SERVER_PORT=43229 node --import tsx scripts/verifyWeather.mjs "$url" test-results/weather/storm
SERVER_PORT=43229 node --import tsx scripts/verifyWeather.mjs "$url" test-results/weather/control clear
npm test -- tests/weatherFlights.test.ts tests/storyActivities.test.ts tests/cloudVolume.test.ts
```

For frame pacing, use AC power and keep Chrome in the foreground. Each fresh launch
uses High, a 6.5 s warmup, a 45 m/s throttle release threshold and one 60 s sample.
The deep links select the world clock. Keep GPU timing and captures outside that sample.

```sh
snow="${url}?realm=planetary-lab&scenario=sky-snow"
node scripts/playtestAerial.mjs "$snow&time=3600" test-results/weather/clear 60 sky-snow
node scripts/playtestAerial.mjs "$snow&time=3180" test-results/weather/blizzard 60 sky-snow
node scripts/playtestAerial.mjs "$snow&time=3180" test-results/weather/gpu gpu sky-snow
node scripts/playtestAerial.mjs "${url}?realm=planetary-lab&scenario=sky-dusk" test-results/weather/gpu gpu sky-dusk
```

For the in-cloud reversal, repeat **sky-entry** at 1024 × 690. Hold **V** from
16 km, switch to **R** at 7.9 km and record the minimum AGL before climbing through
8.2 km. The ship takes several kilometres to reverse. Run **sky-dusk** at 1366 × 768,
resize to 1024 × 690 and leave the **Escape** menu open for 2.5 seconds. Check that
world time stays fixed. Reset the scenario, return to realm selection and check that
workers and canvases retire. In **Hyperspace & Multiplayer**, jump from Solara to Vesper and
repeat the exit check. Watch the planetary budget through the tunnel and on exit.

### Automatic pad landing

From the Solara start, lock Solara Orbital with **Tab**. Check that the ship stays stopped.
Press **Tab** again to engage autopilot. Verify that the ship accelerates without pressing **W**
and shows the berth under **Arrival / Land**. Wait for **Berth secured**. Repeat with a
multiplayer guest and hold **W** through the approach. A new movement command after clearance
should cancel an pad approach before touchdown.

Both flights reached Manta Pad 01 in desktop Chrome on loopback with no console errors,
starting at 1366 × 768 and resizing to 1000 × 700 during flight. The Pelagos capital and
Cairn outpost checks use simulated starts above the pads in `tests/explorationInput.test.ts`.

### Concurrent autopilot smoke check

Run `LOAD_AUTOPILOT=true LOAD_SECONDS=6 npm run test:load -- 2 8 16` for concurrent
departures toward Pelagos. The harness counts snapshots with active guidance separately
from all snapshots, which also include connections before the first command.

These flights started from rest without a cruise preference or manual throttle adjustment.
The server and bots shared one process on an Apple M2 Pro with Node 22.20.0. Each run lasted
six seconds with no simulated latency. Browser and test-suite checks ran on the same host.

| Pilots | Guided / all snapshots |    Hz | Mean / max tick ms | Down / up KiB/s per pilot | p95 ack ms | CPU % of one core | RSS MiB | Overruns |
| -----: | ---------------------: | ----: | -----------------: | ------------------------: | ---------: | ----------------: | ------: | -------: |
|      2 |              240 / 240 | 29.99 |        1.09 / 8.41 |                54.6 / 6.6 |         36 |               9.3 |   177.8 |        0 |
|      8 |              960 / 960 | 30.00 |        1.41 / 2.53 |               132.1 / 6.6 |         38 |              11.6 |   173.7 |        0 |
|     16 |            1920 / 1920 | 29.90 |       3.68 / 30.13 |               233.5 / 6.5 |         52 |              22.9 |   181.8 |        0 |

Binary payloads exclude WebSocket and TCP headers. These windows cover concurrent
engagement and acceleration only. Long flights, arrival congestion and production capacity
remain unmeasured by this check.

### Orbital arrivals and walking routes

See [Orbital stations](../orbital-stations.md) for all three production visits,
the five additional Asset Library → Characters & Interiors starts, timed Station operations
bookmarks and the station inspection replays.

### Solara Orbital and Manta Pad 01

In **Landing & Docking**, choose **Solara Orbital · Manta wings** (`solara-ring`).
Check both hangar openings, the twelve internal pads, the glazed wings and the moving liners. Use the map to
select **Solara Orbital → GO**. The deck, steps and glass gallery should remain
visible through touchdown and **Tab** departure. **Manta Pad 01 · flight deck**
(`survey-deck`) starts inside the entrance for a closer look in chase and cockpit views.

In **Asset Library → Characters & Interiors → Walking Scenarios → Landed P-8**, exit with **F** and use the
minimap to reach Gate 01 via the east lifts. The `hangar` replay checks
the paid repair and a continuous arrival. Use `solo-walk` for the Main save and resume.

### Port Helios terminal

In **Cities & Weather**, start **Port Helios · terminal and shipyard**
(`capital-terminal`). Look for all three numbered pads and their glass galleries.
Select **Port Helios → GO** on the map. Watch the pad, gallery and ramp as the
ship settles, then press **Tab** to take off. The structures should stay in place
as the pad lights change.

On foot in **Asset Library → Characters & Interiors → Walking Scenarios → Port Helios · day**, follow
the cyan lights from the pad into the terminal.
Cross the hall and return through your assigned gate.
The other two boarding galleries should be closed at the hall.

### Pelagos Haven conservatory

In **Cities & Weather**, compare **Pelagos Haven · conservatory**
(`capital-haven`) and **Pelagos Haven · night arrival** (`capital-haven-night`).
Both pads should be visible before touchdown. The medical shuttle stands beside
Pad 01. Check that the glass galleries and gate structures remain during takeoff.

In **Asset Library → Characters & Interiors → Walking Scenarios → Pelagos Haven**, follow the cyan lines
from the pad into the garden. Walk past the planters. The west arcade leads to the clinic and the east arcade to
the supply desk. Use `MAIN_SITE=haven` with the `solo-walk` replay for a Main visit.

### Rime Survey and the Listening Post

See the [walking route and browser checks](../rime-survey.md) for both berths,
the glazed lift, the relay and the lighting comparisons. Choose a Rime Survey
start in **Asset Library → Characters & Interiors** or use the Main flight replay.

### Night flight

Run `npm run verify:realms -- "$url" galaxy-lighting test-results/lighting-13.10/galaxy`
at the replay's 1280 × 720 viewport. It flies through Pelagos's shadow, then samples
Solara Orbital and Port Helios and scrolls through their distance transitions in both
directions. In **Asset Library → Architecture → Lighting**, choose **Three-quarter** on Solara or
**Grand Capital** on Helios. Lock exposure at 1× and select Final, Direct, Indirect, Local,
Emission or Visibility. Scroll out to 110 km. Press **I** to hide the inspector.
The channels isolate shaded surfaces. Glass, signs, sky and other overlays can stay visible.
Visibility combines stellar disc coverage and local occlusion. The station Night preset leaves 4% incident
light. For totality use **Planets & Terrain → Pelagos · cross the planetary shadow**
and hold **W + Shift** until the star returns.
See the [comparison record](../benchmarks/lighting-13.10.1.md) and
[remaining test matrix](../milestones/milestone-13.10.md#test-realms).

Run `npm run verify:realms -- "$url" dynamic-shadows test-results/lighting-13.10/shadows`
to compare Solara Orbital **Elevator arcade** and Port Helios **Control tower** in
the Asset Library. Select **Lighting**, Day, lock exposure at 1× and toggle **Local shadows**.
Look at the wall below the platforms and the pavement under the walkway. Direct light
should fall while Emission stays steady. Inspect the map size, fallback reason and depth
draws in the panel. The replay also runs a detached WebGL door and rebase check and
loads **Silver Run** in Planets & Terrain. See the [shadow measurements](../benchmarks/lighting-13.10.2.md).

In **Lighting**, lock exposure at 1× and toggle **Fixture spill** on the Night preset.
Try Solara Orbital → Pad 01 and Port Helios → Boarding gallery or Arrivals. Compare the
deck and pilot with the independent cyan guide. The **Local** view also includes older
painted lighting and the landing spotlight. Run
`npm run verify:realms -- "$url" artificial-lighting test-results/artificial-lighting`
for the paired pixel checks, shutter probe and warmed hall walk. Run
`EXCURSION=helios-emergency npm run verify:realms -- "$url" wings test-results/wing-power`
to switch power back on and revisit the clinic. See the [fixture measurements](../benchmarks/lighting-13.10.3.md).

To inspect sky and ground light, select **Indirect** in the Lighting view with exposure
locked at 1×. Compare **Local** and **Final** at Solara Orbital → Pad 01 and Port Helios →
Arrivals. Run `npm run verify:realms -- "$url" indirect-lighting test-results/indirect-lighting`
for the fixed hull and shutter tests, Lyra and Pelagos starts, both layer comparisons and
the walk through the Helios Clinic shutter. The [indirect lighting record](../benchmarks/lighting-13.10.4.md)
includes the matching Overview bookmarks and timing conditions.

The **Lighting** readout shows exposure, shelter and cloud shade. Select **Final** and
clear **Lock exposure at 1×** to see adaptation. Isolated layers display at 1×.
Run `npm run verify:realms -- "$url" atmosphere-exposure test-results/atmosphere-exposure`
to fire on a practice target, dock and board in both cameras, pause on foot, sample
twilight, descend through a storm, climb out and check the inspector. The cockpit
visit emulates reduced motion. The `travel` suite checks tunnel and arrival exposure.

Run `npm run verify:realms -- "$url" exposure-benchmark test-results/helios-timing`
for separate 60-second stationary and walking samples at Arrivals. Set
`EXPOSURE_SITE=solara` for the P-8 approach, landing, visit and takeoff. Use separate
output directories and keep other browser tests stopped. The [exposure report](../benchmarks/lighting-13.10.5.md)
describes the timing limits and before-and-after views. Compare the three runs per
site using the [release record](../benchmarks/lighting-13.10-release.md) and the
[60 FPS follow-up](../benchmarks/lighting-frame-times.md). Current captures compute FPS
from the elapsed milliseconds. The 1% low is the reciprocal of the slowest 1% mean
interval, rounded up to a whole sample count. Check p95, p99 and the count above 33.4 ms
separately. A fast hold can hide hitches during the seat change. Use
`checks[].peaks` for the main, shadow, other and total counts. Each is a separate
maximum. They can occur on different frames.

Run `npm run verify:realms -- "$url" lighting-lifetime test-results/lighting-lifetime`
in default Vite mode. It cancels a load, measures the unloaded Flight Range, then
repeats a Lounge visit, scenario reset, exit and Flight Range control ten times.
It switches presets and resizes on the first visit. The Custom check disables
ground shadows and selects Medium effects. Compare the first and last collected
heaps against the control and check every retired WebGL context, worker and canvas.
The replay also forces context loss on foot and resumes the parked visit.

See the [Port Helios flight record](../milestones/milestone-10.1.md) for before-and-after views and
timing conditions. Run `npm run verify:realms -- "$url" lighting test-results/lighting`
to fly the night approach, take off, cross Western Ridge at dawn, observe the grid drill
and land manually at the survey base. Inspect the screenshots for warm window groups,
independent emergency lamps, district recovery, and a continuous horizon. Use
`node scripts/playtestAerial.mjs "$url" test-results/night-perf 60 capital-orbit capital-grid`
for separate timed passes. Keep capital and planetary scenarios in separate invocations.
Run `npm run verify:realms -- "$url" travel test-results/travel` for the failed-load
recovery and three-system route. Check `tunnel.jpg` during the first successful jump.
Look for blue reflections on the hull and independently lit nozzles. On arrival the
ship should immediately take on the destination's lighting.
