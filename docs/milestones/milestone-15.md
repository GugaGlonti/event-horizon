# Milestone 15 — Ground Combat

**In progress** · [Milestone index](README.md) · [Roadmap](../roadmap.html)

Build ground combat for ordinary on-foot play in Main. Start with a repeatable test
scenario, then add aiming, pistol handling, weapon selection, canine melee,
long-range shooting, medical injectors and weapon ownership. The playable
[energy arsenal](#157--advanced-arsenal-and-combat-overhaul) expands the
lineup and overhauls weapon models and animations. The playable
[ground PvE encounters](#159--ground-pve-and-enemy-ai) put those
mechanics to use against animal opponents. The playable
[equipment overhaul](#1510--weapon-models-holsters-and-equipment-overhaul)
refines the silhouettes, mounts and moving parts of all eleven firearms.

## 15.1 — Ground Combat Realm

**Complete · Solara Ground Training Facility, Pelagos.**
[Launch Free exploration](http://127.0.0.1:43170/?realm=ground-combat&scenario=free)
or follow the [playtest guide](../playtesting/README.md#ground-combat). Start on foot outside the
armory with the P-8 parked nearby. Walk through the central yard to the range,
cross the obstacle course, explore the armory, then board the same ship and fly away.
The original 15.1 visit established the layout. Today you can practice with
the [full arsenal](#154--weapon-selection-and-arsenal) on the same route.

### Facility layout

The facility sits on the dry Pelagos survey site. The range faces away from the
yard, pad and approach corridor. Follow the mint lines through the armory to the
pad or the amber arrows east to the movement course.

```text
             FIRING RANGE
           nine marked lanes
                    │
               CENTRAL YARD ─── OBSTACLE COURSE
                    │
                 ARMORY
                    │
               LANDING PAD
               P-8 Peregrine
```

### 15.1.1 — Launcher and isolated session

**Ground Combat** appears alongside Combat Arena in the development launcher.
Its offline pilot and fleet live only for the current exercise. The [Test Realm
workflow](../playtesting/README.md#add-a-test-realm) keeps the training station
out of Main’s catalogue and preserves the player’s career and last system.

### 15.1.2 — Training facility on Pelagos

The station rotates with Pelagos. Gravity, atmosphere, daylight and rain use the
planet’s normal samples. Walking and flight stay in one scene. The yard reuses
the hangar panels, station signs and fixture lights reviewed through the
[Asset Library](../playtesting/README.md#asset-library). Floodlights and luminous
stripes mark the course, doorways and numbered lanes after dark.

### 15.1.3 — Landing pad and P-8 boarding

Connect the pad to the yard through a marked pedestrian route. Use normal approach
clearance, landing, berth occupancy, exit, boarding and takeoff. Keep the original
P-8 parked while the pilot explores. Verify a continuous arrival and departure
separately from the starts that place the pilot on the ground.

### 15.1.4 — Firing range

Build six numbered lanes with distance markings, static targets, protective
dividers and backstops. Add an equipment counter and an observation area behind
the firing line. Measure each distance from the firing line to the target face.

| Lane | Distance | Intended exercise    |
| ---- | -------: | -------------------- |
| 01   |      5 m | Close-range sidearm  |
| 02   |     10 m | Basic accuracy       |
| 03   |     25 m | Standard engagement  |
| 04   |     50 m | Medium-range weapons |
| 05   |    100 m | Longarms             |
| 06   |    200 m | Precision weapons    |

15.1 established target visibility, distances and collision geometry. 15.3
adds scoring and hit reactions from confirmed impacts.

### 15.1.5 — Obstacle course and cover

Arrange low and high walls, cargo containers, narrow passages, doorways, stairs,
ramps, trenches, elevated platforms, rocks and fallen trees. Include a low tunnel
to check head clearance. Give the standing pilot a route around any obstacle that
would require a future stance. Use the parked P-8 to check camera clearance under
the wings. Exercise the existing walking, running, jumping and camera controls.

### 15.1.6 — Walkable armory

Make the armory accessible from both the yard and the pad. Provide space for
weapon racks, equipment lockers, ammunition dispensers, an inspection bench and a
loadout terminal. Verify the pilot can walk between displays and inspect them
with the camera. Equipment selection and inventory actions follow their mechanics.

### 15.1.7 — Free exploration and scenario controls

Default to **Free exploration** with no objective, timer or failure condition.
Use **Esc → Laboratory** to select a start, apply an environment preset or reset
the current exercise. Keep the same facility and gameplay rules across all starts.

| Start                | Initial state                                  |
| -------------------- | ---------------------------------------------- |
| Free exploration     | On foot outside the armory with the P-8 parked |
| Firing range         | On foot at the lane 01 firing line             |
| Movement course      | On foot at the course entrance                 |
| Ship arrival         | Seated in the landed P-8                       |
| Approach and landing | Flying toward the facility in the P-8          |

**Day**, **Night** and **Rain** start the world clock at 0, 36,900 and 6,300 seconds
respectively. The clock continues to advance during play. Reset recreates the
selected start with the same preset and clears held inputs.

### 15.1.8 — Diagnostics, browser checks and performance

- Provide toggleable, read-only overlays for the pilot’s collision volumes, support
  contacts and solid obstacles. Verify that toggling them leaves movement unchanged.
- Test each start, reset, pause, return to the launcher and relaunch. Check that a
  fresh visit retains no stale inputs, duplicate pilots or abandoned berths.
- Replay the full visit below through the normal controls. Record which runs began
  from staged poses. Repeat ordinary landing, walking, boarding and takeoff in Main
  to check the shared systems independently of the facility.
- Record a [performance baseline](../playtesting/README.md#collect-comparable-measurements)
  for the approach, yard, range and obstacle course with diagnostics off. Include
  hardware, browser, viewport, graphics preset, frame times, draws, triangles and
  memory after repeated resets.

**15.1 passes when** a pilot can enter directly on foot, visit all six lanes,
traverse the course, walk through the armory, return to the original P-8, board
and take off without a reset. Repeat from the airborne approach through landing,
exit and the same walking route. Confirm Main’s stored data is unchanged.

#### Verification record

The `ground-combat` replay uses ordinary key presses and the read-only laboratory
status. The first run starts on foot with an occupied berth. The second begins in
flight with the facility targeted, lands with **Tab** and exits with **F**.
Both visits reach all six lanes, climb the stairs, descend the ramp, cross the
armory, board the same P-8 and release the berth on takeoff. The replay also
checks the aisle beside the racks, a jump in the yard and clearance under the wing.
All five starts reset with the expected pilot pose and berth count. The replay
opened the collision overlay, orbited and recentered the camera at 1024 × 640,
returned to the launcher and revisited the yard. Main’s saved profile and fleet
were unchanged. The browser reported no errors or warnings.

[Yard](../verification/milestone-15/yard.jpg) ·
[Rain on the course](../verification/milestone-15/course-rain.jpg) ·
[Collision overlay](../verification/milestone-15/collision.jpg) ·
[Replay results](../verification/milestone-15/ground-combat.json)

The local run used an Apple M2 Pro, headless Chrome 159.0.8154.113, development
Vite, High graphics at 1366 × 768 and DPR 1. Each sample covers three seconds
after a 1.2-second warmup at the authored start, before screenshots, with overlays
off. Times measure animation frame intervals. Draws and triangles are peak
reported values. A concurrent Main replay overlapped the yard sample. The earlier
yard run recorded 16.7 / 16.7 / 16.8 ms. Treat these short samples as a baseline
for repeat visits, with no sustained frame rate guarantee.

| Start             | Frames | p50 / p95 / p99 (ms) | Draws | Triangles |
| ----------------- | -----: | -------------------- | ----: | --------: |
| Yard              |    153 | 16.7 / 33.4 / 50.0   |    66 |   154,070 |
| Airborne approach |    180 | 16.7 / 16.8 / 16.8   |    95 |   164,808 |
| Course in rain    |    181 | 16.7 / 16.7 / 16.8   |    77 |   171,720 |
| Range at night    |    181 | 16.7 / 16.7 / 16.8   |    53 |   129,070 |

After forced garbage collection, the JavaScript heap measured 50.2, 52.5, 56.9,
57.7 and 57.4 MiB after the yard, approach, ship, course and range resets in order.
The samples cover different scenes and exclude GPU memory. They cannot establish
long-term retention.

The independent `solo-walk` replay in Main landed at Port Helios Pad 03, exited,
walked the apron, restored the parked visit after a reload, boarded and took off.
The training station itself is available only in the development realm.

The engine tests trace each target face from the firing line and compare walker
poses with and without support reads. They also check the low tunnel, standing
bypass, three grounded starts, lighting times and rain. A separate six-second
local walking load check used the shared multiplayer authority with bots in the
same process. It measured no overruns at 2, 8 or 16 clients. These figures
describe ordinary walking and give no multiplayer capacity estimate for the realm.

| Clients | Mean tick (ms) | Down per client (KiB/s) | p95 input ack (ms) | CPU (% of one core) | RSS (MiB) |
| ------: | -------------: | ----------------------: | -----------------: | ------------------: | --------: |
|       2 |           1.57 |                    88.7 |                 35 |                10.2 |     190.8 |
|       8 |           3.42 |                   230.3 |                 37 |                17.4 |     198.6 |
|      16 |           5.75 |                   426.4 |                 45 |                29.0 |     243.9 |

### Later facility extensions

These are ideas for later phases. Keep them out of the 15.1 completion checks.

| Area                          | Add when the corresponding mechanics are available                                                                                                                                              |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Range                         | Pistol training, moving and pop-up targets, armored dummies, partially obscured targets, shoot/no-shoot drills and destructible props                                                           |
| Lane displays                 | Shots, hits, accuracy, damage, hit locations and elapsed time from actual combat events                                                                                                         |
| Armory and medical station    | Inspect harness fit and weapon draws, select equipment and ammunition, and start injured with both injectors for 15.5                                                                           |
| Outdoor and indoor exercises  | A tactical village, close-quarters building, forest ambush and Mission 01 escape rehearsal                                                                                                      |
| Melee pit and companion field | Practice close combat, squad movement and coordinated encounters                                                                                                                                |
| Laboratory                    | Configure equipment, health, opponents and companions. Inspect muzzle position, aim, trajectories, hits, cover, perception and paths. Use other worlds for their actual gravity and atmosphere. |

Keep any future public training destination in Main separate from the disposable
realm’s controls and saves. Both must use the same simulation.

## 15.2 — Mouse controls and aiming

**Complete.** Click the game view, then hold the right mouse button
to aim over the pilot’s shoulder using **the same crosshair as in flight**.
Aim takes priority over running. Keep **Shift** held to resume running when you
release aim. The same controls work in Main and the
[Ground Combat Realm](../playtesting/README.md#ground-combat).

### 15.2.1 — Mouse capture and input

Left-click the game view to capture the mouse with Pointer Lock. That click
only captures the mouse. If capture fails, use the arrows to look around.

Press **Alt** to release the cursor for the HUD or **Esc** to pause. Maps,
conversations and menus release capture. Losing capture, switching control,
leaving the window or hiding the tab clears movement, mouse deltas and aim.
Click again to recapture.

### 15.2.2 — Free look during exploration

Move the mouse to orbit a stationary pilot without turning the body. While
moving, the pilot turns toward the direction of travel. The camera moves
closer indoors and when an obstacle would block the view.

| Input              | Exploration                 | Aiming                                            |
| ------------------ | --------------------------- | ------------------------------------------------- |
| Mouse or arrows    | Orbit the pilot             | Adjust horizontal and vertical aim                |
| WASD               | Move relative to the camera | Advance, backpedal or strafe                      |
| Right mouse button | Hold to aim                 | Release to return to exploration                  |
| Q                  | Unchanged                   | Switch shoulders                                  |
| Shift              | Run                         | Aim takes priority. Resume running on aim release |
| Space              | Jump                        | Jump and interrupt precise aim until landing      |
| C                  | Recenter behind the pilot   | Recenter on the pilot’s facing direction          |
| E / F              | Interact / board or exit    | Leave aim when the action takes control           |

### 15.2.3 — Over-the-shoulder aiming

The default view moves from 3.4–3.8 m outdoors to 1.8 m behind the pilot,
offset 0.51 m to the right. The field of view narrows from 51° to 42°.
Press **Q** to switch shoulders while keeping the target centered. Nearby
walls shorten the camera path. Releasing aim preserves the viewing direction.
Reduced motion removes the transition.

### 15.2.4 — Combat locomotion and facing

The pilot faces the horizontal aim direction while strafing or backing up.
The head and upper body track vertical aim within the rig’s limits. Diagonal
movement uses the same speed as a single direction. Strides follow travel.

Aim wins in either input order. Right-clicking during a sprint enters aim
immediately as the pilot slows to walking speed. Pressing Shift while aiming
keeps aim active. Jumping preserves momentum and suspends aim until landing.

### 15.2.5 — Shared flight crosshair and cover checks

[FlightReticle](../../src/features/flight/components/FlightReticle.tsx)
draws the same 76 px crosshair in flight and on foot. It appears on foot
only while aiming. Contact selection, lock cues and aim assist remain in flight.

Both shoulders converge on the same point up to 250 m away. A second check
from the actual camera stops at nearer cover. Both use walking collision
geometry and sampled terrain. With the pistol drawn, 15.3 checks the barrel
and the path from the muzzle to the visible point. **BLOCKED** appears beside
the crosshair when cover interrupts the shot. The dot stays on the visible point.

### 15.2.6 — Mouse settings and accessibility

Open **Esc → Controls → Mouse**. Preferences persist across sessions and apply
in Main and Test Realms.

| Setting                        | Default                                                 |
| ------------------------------ | ------------------------------------------------------- |
| Look sensitivity               | 100%                                                    |
| Aim sensitivity                | 60% of look sensitivity                                 |
| Invert vertical mouse movement | Off                                                     |
| Aim behavior                   | Hold, with Toggle available                             |
| Preferred shoulder             | Right                                                   |
| Mouse smoothing                | Off                                                     |
| On-foot crosshair              | Visible while aiming, using the flight reticle’s colors |
| Chase mouse look               | Enabled with automatic return after two seconds         |

### 15.2.7 — Chase camera mouse look

In the [Chase camera](../flight-manual.md#chase-camera), click once and move
the mouse to pan. **Home** recenters immediately. Disable automatic return in
Mouse settings to keep the viewing angle. Flight steering stays on the keyboard.
**Q/E** control yaw and **C** cycles cameras. Switching to the cockpit releases
capture.

### 15.2.8 — Aiming exercises, diagnostics and verification

Run the following aiming exercises without firing. Use the existing starts and environment
presets. Offer read-only laboratory overlays for the camera ray, aim point,
obstruction, target distance and pilot facing.

| Exercise                   | Check                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------- |
| Acquire and switch targets | Center the dot on all six lanes from 5 to 200 m, then alternate between near and far targets. |
| Strafe and backpedal       | Hold a target in view while moving sideways, diagonally and backward.                         |
| Cover and corners          | Aim over a low wall and around a container. Switch shoulders and verify when the path clears. |
| Elevated aim               | Track targets from the course platform and while descending the ramp.                         |
| Tight spaces               | Aim between armory racks and under the P-8 wing without clipping the camera through solids.   |
| Night aiming               | Check the flight crosshair and obstruction cue against bright signs and dark target faces.    |

#### Verification record

- The [Ground Combat replay](../verification/milestone-15/ground-aim.json)
  used Chrome at 1366 × 768 and DPR 1. It checked both sprint and aim input
  orders, automatic sprint recovery, [shoulder aiming](../verification/milestone-15/aim-right.jpg),
  movement, [cover](../verification/milestone-15/aim-cover.jpg), all six target
  distances, the course, armory and wing, map and pause recovery, toggle aim,
  boarding and takeoff in one visit. It compared the flight and walking SVG
  contents and size, then exercised Chase panning, recentering and cockpit entry.
- In [solo Main at Port Helios](../verification/milestone-15/aim-main.jpg),
  the pilot disembarked, aimed while holding Shift, changed shoulders,
  strafed, backed up, released capture, resumed a saved visit, boarded and flew.
  The [night check](../verification/milestone-15/aim-night.jpg) used 1024 × 640.
  Separate checks covered toggle aim during a sprint, settings persistence
  and a simulated window blur.
- Unit tests cover both shoulders at every range and authoritative movement
  with simultaneous run and aim. The local walking load test ran for six
  seconds per group on an Apple M2 Pro with Node 22.20.0. Server and bots shared
  one process without added latency. The harness reported zero overruns.
  The longest tick was 144 ms with 16 players. These short walking runs do
  not measure sustained multiplayer aiming or production capacity.

| Players | Mean tick (ms) | Down per client (KiB/s) | p95 input acknowledgement (ms) |
| ------- | -------------- | ----------------------- | ------------------------------ |
| 2       | 1.468          | 88.7                    | 36                             |
| 8       | 3.401          | 230.3                   | 35                             |
| 16      | 6.563          | 424.9                   | 46                             |

## 15.3 — Basic pistol

**In progress · Playable in Main.** [Start at lane 01](http://127.0.0.1:43170/?realm=ground-combat&scenario=range)
or disembark in Main. Click to capture, hold right mouse to draw and aim, then
left-click for each shot. The first draw takes 0.45 seconds. Mission 01 uses
the same pistol in the forest. See the [verification record](#153-verification-record)
for coverage and remaining work.

### 15.3.1 — Pistol model and harness holster

Design a compact, retro-futuristic pistol with a dark gunmetal body, brushed
metal details and a small amber ammunition indicator. Give it a visible barrel,
removable magazine, moving firing mechanism and a reinforced, padded bite grip.
Place the holster within reach of the pilot’s jaw. Keep the pistol visible in
the holster and both forepaws free for movement.

### 15.3.2 — Drawing, holstering and controls

Use three stances. **Holstered** allows ordinary exploration. **Ready** carries
the pistol low and allows firing while moving. **Aiming** uses the shoulder
camera, independent facing and strafing from [15.2](#152--mouse-controls-and-aiming).

| On-foot input | Action                                                              |
| ------------- | ------------------------------------------------------------------- |
| 1             | Draw to Ready or holster the drawn pistol                           |
| Right mouse   | Aim, drawing automatically if holstered. End aim to return to Ready |
| Left mouse    | Fire one shot from Ready or Aiming                                  |
| R             | Reload manually                                                     |
| Q             | Switch shoulders while aiming                                       |
| Shift         | Run with the drawn pistol lowered                                   |
| E             | Interact, including with an ammunition dispenser                    |
| F             | Holster automatically when boarding succeeds                        |

Preserve hold and toggle aim. **Aim takes priority over sprint in either input
order.** End aim with Shift held to resume running. The click that captures the
mouse must never fire. Clear pending fire on pause, map entry, focus loss,
capture loss and changes of control. Returning to play requires a fresh press.

### 15.3.3 — Weapon handling and animation

Turn the pilot’s head toward the harness, take the grip in the jaw and bring
the pistol forward. Reverse the motion to holster. Blend the lowered carry
into an aiming pose that aligns the head, neck and barrel. Let the jaw, head
and shoulders absorb recoil. Stabilize the pistol during a run without
disturbing the stride or paw contacts.

For a reload, guide the pistol to a harness-mounted magazine receiver, eject
the old magazine and seat a fresh one. Check the grip and holster from both
shoulders, on ramps and under the P-8 wing. Keep the visible barrel aligned
with the firing origin calculated by the simulation.

### 15.3.4 — Semi-automatic fire and projectile flight

Each trigger press can fire once. Holding the button never repeats a shot.
Accept a shot only when the pistol is ready, loaded and off cooldown. Spend
one round and launch one projectile on the same simulation tick. Advance
projectiles on the shared fixed clock using local planetary gravity.

These are **starting values for playtesting**. Use the short lanes to tune
handling and the longer lanes to check travel time and drop.

| Property                       | Initial value |
| ------------------------------ | ------------: |
| Magazine                       |     12 rounds |
| Reserve                        |     48 rounds |
| Damage per hit                 |         25 HP |
| Minimum interval between shots |        0.22 s |
| Reload time                    |         1.8 s |
| Draw time                      |        0.45 s |
| Muzzle velocity                |       350 m/s |
| Intended effective range       |          35 m |
| Maximum projectile range       |         250 m |

### 15.3.5 — Accuracy, recoil and spread

| Pilot state               | Expected accuracy                         |
| ------------------------- | ----------------------------------------- |
| Stationary, aiming        | Excellent                                 |
| Walking, aiming           | Very good                                 |
| Strafing, aiming          | Good                                      |
| Stationary, Ready         | Moderate                                  |
| Moving, Ready             | Low                                       |
| Sprinting                 | Pistol lowered, firing unavailable        |
| Jumping with pistol drawn | Poor, precise aim suspended until landing |

Each shot gives a small upward kick and briefly widens the spread. Rapid
shots accumulate recoil. Spacing shots lets the pilot recover. Compare groups
at 10 and 25 m while stationary and moving. Preserve the **exact flight
crosshair**. Draw any spread or hit feedback separately around it.

### 15.3.6 — Projectile collision and cover

Replace the provisional harness origin from 15.2 with the pistol’s actual
barrel position while drawn. Aim toward the point under the crosshair. Check
that the barrel clears the pilot and nearby solids before launching. Sweep
each projectile continuously between ticks and stop at the first contact
with terrain, buildings, cover, ships or targets.

Keep **BLOCKED** beside the crosshair when the camera can see a target but
the barrel’s path is obstructed. If the barrel is clear and a low wall lies
ahead, the shot spends a round and strikes the wall. The target behind it
takes no damage. Repeat from both shoulders, then strafe clear and fire again.

### 15.3.7 — Ammunition, reloading and HUD

Track magazine and reserve counts separately. **R** reloads manually.
[15.4](#1547--ammunition-and-automatic-reloads) adds an automatic reload
on empty by default. Transfer
only the missing rounds, retaining ammunition from a partial magazine. For
example, reloading with 5 loaded and 48 in reserve should leave 12 and 41.
Show progress and handle interruptions without losing or duplicating rounds.
An empty trigger press produces a dry click. Enable the armory dispensers
for resupply.

Show a compact lower-right instrument while the pistol is drawn. Include
the weapon name, **SEMI**, loaded and reserve counts, a twelve-segment
magazine gauge and the current state. Distinguish **READY**, **RELOADING**,
**EMPTY**, **NO AMMO** and **BLOCKED**. Hide it when holstered.

Preserve the pistol and remaining rounds across boarding, landing and saved
offline visits. Keep Test Realm supplies and resets isolated from Main.

### 15.3.8 — Visual and audio feedback

- Pair the firing action with a brief muzzle flash, local light, subtle smoke,
  ejected casing and a small camera kick. Respect reduced motion.
- Match impacts to the surface. Use sparks on metal, dust on terrain, debris
  on concrete and temporary impact marks.
- Give the pistol a distinct report and mechanical action. Add sounds for
  drawing, holstering, magazine removal and insertion, dry fire and impacts.
  Compare the report indoors and outdoors.
- Bound active effects and sound voices. Verify that a single shot produces
  one set of cues, including after a multiplayer correction.

### 15.3.9 — Damage and hit confirmation

Attribute each hit to the shooter and weapon. Apply damage once to a
damageable target, track its health and trigger its destruction or range
reaction. Show a brief hit marker only after confirmed damage and a distinct
cue for destruction. Keep friendly NPCs and ordinary public facilities
protected during this phase.

In multiplayer the server validates firing and reloading, owns ammunition
and cooldowns, simulates projectiles and resolves hits and damage. Clients
send intentions. Verify that duplicate inputs cannot spend a round or
damage a target twice.

### 15.3.10 — Live firing range and obstacle course

Fit the six existing lanes with circular scoring zones, visible impact
locations, reactive steel plates and resettable targets. Drive each lane’s
physical display from confirmed shots and impacts. Show shots, hits,
accuracy, bullseyes and score. For example, a 12-shot group with 10 hits
and four bullseyes could read **83.3% · 78/120**.

| Lane | Distance | Pistol exercise                            |
| ---- | -------: | ------------------------------------------ |
| 01   |      5 m | Draw and engage quickly                    |
| 02   |     10 m | Group deliberate shots                     |
| 03   |     25 m | Strafe and engage at normal pistol range   |
| 04   |     50 m | Compare recoil during rapid and paced fire |
| 05   |    100 m | Test accuracy beyond effective range       |
| 06   |    200 m | Observe projectile travel and drop         |

Add targets around the existing course for shoulder switches, movement
between cover and shots from the elevated platform. Keep practice optional
in Free exploration. Resetting a drill clears its targets, scores and live
projectiles without affecting Main.

### 15.3.11 — Integration and verification

Use one pistol simulation for Main, the Ground Combat Realm, multiplayer and
[Mission 01’s ground escape](milestone-14.8.md#1483--counter-and-ground-escape--panels-3148).
Replace the chapter’s prototype pistol behavior with shared commands and
results. The chapter directs the draw, ambushes and handoff to the shuttle.

**15.3 passes when** the following checks succeed.

1. **Ground Combat Realm.** Start outside the armory, collect ammunition, draw,
   fire at the range, reload, strafe and shoot from cover. Cross the obstacle
   course, holster, board the original P-8 and take off in one visit.
2. **Main.** Repeat the handling and cover checks on a planet and in a station
   interior where firing is permitted. Board with the pistol drawn to test
   automatic holstering. Land elsewhere, disembark and reload the saved visit.
   Confirm the same pistol and exact ammunition counts throughout.
3. **Multiplayer.** Compare two clients with server results for shot cadence,
   interrupted reloads, blocked shots, damage and reconnects. Check that
   opening a map or losing focus clears fire while server time advances.
4. **Mission 01.** Repeat matched inputs in Main and the escape. Compare
   ammunition, timing, cover and damage. Check play, skip, retry and exit
   for duplicate shots or stale controls.

[15.4](#154--weapon-selection-and-arsenal) expands the pistol loadout with
canine melee, a sniper rifle and separate ammunition reserves.
[15.5](#155--medical-injectors) adds MedShot and Adrenaline.
[15.8](#158--throwables) adds grenades. [15.9](#159--ground-pve-and-enemy-ai)
covers enemy combat AI. Leave attachments, friendly fire rules, armor and
body-part damage for later planning.

### 15.3 verification record

Eight phases have passed their initial checks. The playable version uses a
procedural model on the existing pilot and harness. The armory refills the
reserve only. Range plates start at 100 HP, reset health on the fourth hit and
retain up to 24 marks each. Scenario reset clears the group. Main has no
damageable bystanders or PvP. Guard damage is exercised in the forest.

- [Ground Combat replay](../verification/milestone-15/ground-pistol.json) at
  1366 × 768, DPR 1 in desktop Chrome. A shot hit cover, holding the trigger
  spent one round, and all six lanes recorded fire. The first three lanes
  scored bullseyes. The 200 m shot fell short of the plate at the same sight
  setting. [Lane display](../verification/milestone-15/pistol-score.jpg) and
  [manual reload](../verification/milestone-15/pistol-reload.jpg) show the HUD.
  Reloading changed 10/48 to 12/46. The replay refilled the reserve, crossed
  the course and took off in the original P-8.
- Main browser visits at [Port Helios](../verification/milestone-15/pistol-main.json)
  and [Solara Orbital](../verification/milestone-15/pistol-orbital.json) each
  fired, reloaded, restored 12/47 on foot, boarded with the weapon drawn and took
  off. A separate simulation test used two staged dry landing poses 35 m apart.
- Fixed-step tests cover both shoulders, an obstructed barrel, low cover,
  strafing clear, 10 m and 25 m spread, gravity, frame changes, an interrupted
  reload and duplicate input. A two-client room test checked a single shot on
  the observer and reconnect during reload. The audio test compares synthesized
  buffers, repeated snapshots, muted events and the six-voice limit.
- The [forest escape](../verification/milestone-15/pistol-forest.jpg) reached
  boarding using clicks and individual Space presses. Skipping boarding reached
  the climb and leaving closed the chapter. Tests compare an identical shot
  outside the chapter and exercise retries. Enemy return fire, terrain and
  crew movement still need [shared integration](milestone-14.8.md#shared-simulation-integration).

**Remaining checks**

- **15.3.3** Refine the jaw and magazine handoff at the harness. Check grip,
  muzzle alignment and paw contact through turns, ramps and low clearances.
- **15.3.8** Review the indoor and outdoor reports by ear, inspect material
  effects and check cue timing during live multiplayer corrections.
- **15.3.11** Finish the continuous Main landing and interior cover runs,
  compare two clients through obstruction, interruption, map and focus loss,
  and compare the complete mission escape against a matched Main run.

The local walking load check used Node 22.20 on an Apple M2 Pro, six seconds
per size, one server and bots in the same process, without added latency.
The harness reported zero overruns, with a 370.7 ms maximum tick at 16 pilots.
These figures cover ordinary walking. Sustained multiplayer firing remains
unmeasured.

| Pilots | Mean tick (ms) | Downstream KiB/s per client | p95 input acknowledgement (ms) |
| -----: | -------------: | --------------------------: | -----------------------------: |
|      2 |          3.092 |                        92.5 |                             41 |
|      8 |          5.082 |                       234.2 |                             36 |
|     16 |          7.696 |                       428.8 |                             46 |

## 15.4 — Weapon selection and arsenal

**Playable · In progress.** On foot, tap Tab to draw or put away the last
selection. Hold Tab to choose between canine melee, your sidearm and
your longarm. [15.5](#155--medical-injectors) adds separate MedShot and
Adrenaline slots below them. Ship controls and Chapter I assist are unchanged.

Try the [Sniper range](http://127.0.0.1:43170/?realm=ground-combat&scenario=precision)
or [Melee practice](http://127.0.0.1:43170/?realm=ground-combat&scenario=melee).
See the [verification record](#154-verification-record) for remaining checks.

### 15.4.1 — Weapon wheel

| On-foot input                    | Result                                                   |
| -------------------------------- | -------------------------------------------------------- |
| Release Tab before 200 ms        | Toggle the last selection between equipped and holstered |
| Hold Tab for 200 ms              | Open the wheel without changing equipment                |
| Move the mouse                   | Highlight a sector with relative mouse movement          |
| Scroll over a firearm sector     | Browse owned weapons at a ship or gun store in 15.6      |
| Release Tab over a weapon        | Draw the selection or confirm a loadout change in 15.6   |
| Return to center and release Tab | Keep the current equipment                               |
| Escape                           | Cancel the wheel and discard the pending selection       |

Dim the scene behind the wheel. Show each item's icon and name above its
ammo, dose or stock count. Scrolling updates the name and icon together.
Empty firearm slots show Sidearm or Longarm above None.
Keep the [equipped sector](../verification/milestone-15/wheel-equipped.jpg)
amber. When [previewing another sector](../verification/milestone-15/wheel-positions.jpg),
subdue the equipped sector and brighten the preview with a thicker outline.
Reserve rim marks for scrolling. Give each selection a quiet mechanical
click. Opening the wheel or returning to center shows the equipped weapon’s
icon and stats without selecting a sector. A holstered firearm is labeled
as such. Hovering previews the highlighted item. Releasing Tab at the
center or over an unavailable sector keeps the current equipment.

Keep mouse capture and route movement and scrolling to the wheel. Freeze
camera rotation and block attacks while it is open. On close, discard held
attacks and require a fresh press. Cancel pending taps and selections on
pause, map entry, focus or capture loss and control transfers. Leave flight
Tab actions, menu focus navigation and Chapter I assist controls intact.

In solo play, run the shared simulation at **20% speed** while the wheel is
open. Measure the hold threshold in real time and restore the prior speed on
every exit. In multiplayer, time continues normally and the pilot remains
vulnerable.

### 15.4.2 — Weapon categories and loadout

| Sector      | Category   | First selection          |
| ----------- | ---------- | ------------------------ |
| Top         | Melee      | Bite, scratch and leap   |
| Left        | Sidearm    | Service pistol from 15.3 |
| Right       | Longarm    | Bolt-action sniper rifle |
| Lower left  | Health     | MedShot                  |
| Lower right | Adrenaline | Adrenaline injector      |

[15.8](#158--throwables) adds a sixth sector below the center for
throwables. Scroll there to change grenade type anywhere on foot.

Start with the service pistol as the last selection. Carry at most one
sidearm and one longarm. The wheel switches between carried weapons in
the field. [15.6](#156--weapon-ownership) defines where pilots can change
which firearm they carry in each slot. Browsing and cancelling leave both
slots intact. Use the same rules in Main, missions and multiplayer. Keep
training equipment and saves isolated from Main.

### 15.4.3 — Canine melee combat

With melee equipped, left-click for a quick bite and repeat clicks to chain
bites and scratches. Hold and release for a charged bite. A single press
can produce only one attack. Right mouse takes a defensive stance.
Left-click while sprinting to leap at a target.

| Attack       | Damage | Cooldown |
| ------------ | -----: | -------: |
| Scratch      |  10 HP |    0.3 s |
| Bite         |  20 HP |    0.5 s |
| Charged bite |  35 HP |    1.2 s |
| Leap         |  40 HP |    1.8 s |

Signal a charge with flattened ears and a growl. Match the lunge and paw
motion to the attack and footing. The simulation owns the reach, active hit
window and contact volume. Respect intervening cover and resolve at most
one hit per swing. Leave grappling, takedowns and enemy-specific finishing
moves for later.

### 15.4.4 — Sidearm class

Use the [service pistol](#153--basic-pistol) as the first sidearm. Retain
its jaw grip, harness holster, semi-automatic trigger, shoulder switching,
flight crosshair and handling. Preserve the existing **1** shortcut.
[15.7](#1572--sidearm-arsenal) adds five energy sidearms, including a
revolver, machine pistol and charged plasma pistol.

### 15.4.5 — Longarm class and sniper rifle

Stow the rifle along the pilot’s back. Deploy it beside the head on an
articulated harness that supports its weight and absorbs recoil. The jaw
grip directs the barrel and operates the trigger. Keep the paws free to
walk, turn and brace.

| Property               | Service pistol | Sniper rifle |
| ---------------------- | -------------: | -----------: |
| Damage per hit         |          25 HP |       100 HP |
| Magazine               |             12 |            5 |
| Reserve                |             48 |           25 |
| Interval between shots |         0.22 s |        1.5 s |
| Reload                 |          1.8 s |        3.2 s |
| Draw                   |         0.45 s |        0.9 s |
| Muzzle velocity        |        350 m/s |      900 m/s |
| Effective range        |           35 m |        300 m |
| Maximum range          |          250 m |      1,000 m |
| Sight                  |   Shoulder aim |  2×–8× scope |

Use the shared projectile, aim and collision checks out to each weapon’s
maximum range. Check muzzle clearance, cover, flight time and local gravity
over the full distance. Cycle the bolt between shots.

### 15.4.6 — Scope and magnification

Right mouse enters the rifle scope. Scroll between **2×, 4× and 8×**.
Show a circular sight, horizontal and vertical graduations, measured range
and remaining ammunition. Add subtle breathing sway. Use the marks to judge
drop under local gravity. Keep the existing flight crosshair for ordinary
third-person aim.

Aiming still takes priority over sprint regardless of input order. While
the wheel is open, scrolling belongs to the wheel and cannot change zoom.
As a bonus, let Shift briefly steady the scoped sight.

### 15.4.7 — Ammunition and automatic reloads

Keep a separate reserve for sidearms and longarms. Each firearm retains
its own loaded magazine. Armory dispensers replenish both reserves.

- Keep **R** for a manual reload, including a partial magazine.
- Enable **auto-reload** by default. After the last shot, reload if reserve
  rounds remain. Resupplying an equipped empty firearm also starts a reload
  when enabled.
- With both magazine and reserve empty, show **NO AMMO** and play a dry
  click on a trigger press. Never repeat an empty reload.
- Switching or holstering interrupts a reload. Transfer rounds exactly once
  on completion, capped by magazine capacity and available reserve. Test
  interruption on either side of that tick.

### 15.4.8 — Switching and handling

Stow the current weapon before drawing its replacement. Block fire during
the transition. If another selection arrives, finish stowing safely and
draw the latest confirmed choice. Preserve magazine counts and remaining
cooldowns across switches. Briefly show the equipped weapon on the HUD.

Keep **Holstered** for peaceful exploration. Explicitly equipping **Melee**
enables canine attacks. A Tab tap can put melee away and another can restore
it. Boarding stows any equipped weapon and clears pending attacks.

### 15.4.9 — Weapon statistics

Show the highlighted weapon’s name, action, loaded rounds and reserve in the
center panel. Compare damage, fire rate, accuracy, range and handling on
consistent scales derived from actual damage, shot intervals, spread, range
and draw time. For melee, show attack damage and cooldowns. Omit irrelevant
statistics and ammunition displays.

### 15.4.10 — Ground Combat Realm expansion

- Retain the six scored lanes at 5, 10, 25, 50, 100 and 200 m. Add sniper
  targets at **300, 500 and 1,000 m**, moving targets and timed pop-ups.
  Report projectile travel time from shot and impact events, and accuracy
  from confirmed hits and shots fired.
- Add bite-height dummies and breakable props. Practice charged attacks and
  leaps with damage and cooldown feedback.
- Let pilots inspect weapons at armory racks, preview harness fit and
  refill both ammunition pools. Use the armory as the training gun store
  for [15.6](#156--weapon-ownership). Keep the same combat and equipment
  rules as Main.

### 15.4.11 — Settings and accessibility

Under **Escape → Controls → Ground Combat**, offer auto-reload (on by
default), wheel hold duration, wheel sensitivity, solo slow motion, scoped
mouse sensitivity, hold or toggle scope, reduced scope sway and weapon
switching volume. Save preferences, respect reduced motion and keep the
highlight legible without relying on color alone.

### 15.4.12 — Integration and verification

**15.4 passes when** the following checks succeed.

1. **Ground Combat Realm.** Tap Tab to draw, empty the pistol and verify
   one automatic reload. Select the rifle on the right, hit distant targets
   at several magnifications, then switch to melee and strike a dummy.
   Return to the pistol and verify its exact magazine and reserve.
2. **Main.** Repeat the handling sequence, check cover at both muzzle and
   target, holster, board, take off and land elsewhere. Disembark and
   verify the loadout and ammunition. Compare matched inputs in Mission 01
   and check play, skip, retry and exit.
3. **Input recovery.** Test both sides of the tap threshold, center and
   disabled releases, Escape, blur, pause and capture loss. Verify camera
   stability, restored solo speed and no unintended attacks or switches.
4. **Multiplayer.** Compare two clients with server decisions for equipment,
   cooldowns, damage and ammo. Interrupt reloads, switch repeatedly and
   reconnect. Confirm no lost or duplicated rounds, extra hits, time
   slowdown or immunity while the wheel is open.

### 15.4 verification record

- The [continuous range replay](../verification/milestone-15/arsenal.json)
  ran in desktop Chrome at 1366 × 768, DPR 1. The locked sector cancelled
  without firing or moving the camera. The pistol went from 12/48 to 12/36
  after 12 shots and one reload. Using reduced sway and holdover, the rifle
  hit 300 m at 2×, 500 m at 4× and 1,000 m at 8×. Travel times were 0.333,
  0.558 and 1.117 s. A charged bite dealt 35 damage. Returning to the pistol
  preserved 12/36 and the rifle retained 2/25.
  [Wheel](../verification/milestone-15/arsenal-wheel.jpg) ·
  [1,000 m sight](../verification/milestone-15/scope-1000.jpg) ·
  [Bite charge](../verification/milestone-15/melee-charge.jpg).
- The Pelagos training start extends the graded clearing to 1,100 m to keep
  the hillside out of the three long lanes. Main retains the 350 m clearing.
- [Main at Port Helios](../verification/milestone-15/arsenal-main.json)
  exercised all three weapons, sprint-to-aim, shoulder switching, boarding,
  save recovery and takeoff. A simulation test placed the ship at a second landing site 35 m away and
  restored the selected rifle and both ammunition pools.
- Browser checks at 1060 × 680 covered Escape, map entry, pointer release
  and a synthetic blur. The Chapter I forest run used Tab assist, reached
  boarding, skipped to the climb and exited. Fixed-tick tests covered both
  sides of reload completion, attack cancellation, cover and weapon cooldowns.
- Two local clients checked server equipment, duplicate input, interrupted
  reloads and reconnect. Friendly pilots remain protected. This did not test
  hostile player damage or vulnerability in a live firefight.
- Additional browser runs equipped the sniper rifle with **E** at the
  [east rack](../verification/milestone-15/arsenal-rack.jpg), broke the crate
  with three charged bites (35, 35, 30) and landed a 40 HP sprint leap
  on the dummy.

The walking load check ran for six seconds per group on an Apple M2 Pro,
Node 22.20.0, with server and bots in one process and no added latency.
Binary throughput excludes transport headers. Maximum tick includes warmup.
There were no measured-window overruns on this pass. An earlier pass
overlapping a build saw one overrun with 16 pilots. These short local runs
do not establish production capacity.

| Pilots | Mean / max tick (ms) | Down / up per pilot (KiB/s) | p95 acknowledgement (ms) | CPU (% of one core) | RSS (MiB) |
| -----: | -------------------: | --------------------------: | -----------------------: | ------------------: | --------: |
|      2 |        4.084 / 17.67 |                  94.6 / 7.4 |                       37 |                21.9 |     186.2 |
|      8 |        6.104 / 11.26 |                 239.7 / 7.4 |                       36 |                29.3 |     198.6 |
|     16 |        7.578 / 82.77 |                 433.0 / 7.5 |                       49 |                37.6 |     245.3 |

**Still open.** Review harness fit, jaw and paw motion across rigs, verify
moving and timed targets in the browser and repeat the full departure and
landing in Main. Compare matched inputs
and checkpoint retry in Mission 01 and verify multiplayer wheel timing
under fire before signing off on 15.4.12.

### Optional extensions for 15.4

- **V** for quick melee while carrying a firearm. Extend **1** for sidearm
  with **2** for longarm and **3** for melee. Keep these shortcuts local
  to on-foot play. See 15.5 for the optional **4** injector shortcut.
- Rotate weapons for inspection, dim depleted firearms and remember the
  last selection across sessions.
- Give pistol, rifle and melee impacts distinct cues. Add timed accuracy
  and weapon switching challenges.

## 15.5 — Medical injectors

**Implemented.** Hold Tab, point to **Health** or **Adrenaline** and release
Tab to inject once. The pilot automatically returns to the previous weapon
or stays holstered. Each injector has its own slot on the on-foot wheel.

Start at [Armory and medical station](http://127.0.0.1:43170/?realm=ground-combat&scenario=armory)
with 40 HP. Press **E** at the green cross for a refill. In Main, opening
clinic reception with **E** also replenishes both injectors.

### 15.5.1 — MedShot and Adrenaline

Carry up to three doses of each on the pilot’s harness. Use these starting
values for playtesting.

| Property              | MedShot (green) | Adrenaline (orange) |
| --------------------- | --------------: | ------------------: |
| Application time      |           1.0 s |               0.6 s |
| Health restored       |           50 HP |                   — |
| Sprint speed          |               — |                +30% |
| Weapon handling speed |               — |                +25% |
| Melee damage          |               — |                +25% |
| Effect duration       |         Instant |                15 s |
| Cooldown              |            10 s |                30 s |
| Carry limit           |               3 |                   3 |

MedShot restores [pilot health](milestone-13.md#phase-3-local-conditions)
up to 100 HP. Adrenaline speeds up sprinting, drawing, stowing and reloading
and increases melee damage. Keep the weapon’s firing cadence unchanged.
When the boost expires, restore normal handling, movement and damage.

### 15.5.2 — Two dedicated weapon wheel slots

Use the two lower sectors of the [wheel](#1542--weapon-categories-and-loadout)
for the injectors.
Keep melee at the top, sidearm on the left and longarm on the right.

| On-foot selection        | Action on Tab release   |
| ------------------------ | ----------------------- |
| Lower left · Health      | Use one MedShot         |
| Lower right · Adrenaline | Use one Adrenaline dose |

Move directly to either sector without scrolling or opening a submenu.
Highlighting only previews the effect. Release Tab to close the wheel and
start the injection. Escape, a center release or an unavailable selection
leaves the pilot’s equipment and supplies unchanged.

After use, restore the previous firearm, melee stance or holstered state.
Preserve the last weapon for a quick Tab tap. Require a fresh attack press
so returning to the weapon cannot fire it.

### 15.5.3 — Harness injection

Allow walking during treatment. Lower any drawn weapon and trigger the
automatic injector near the neck. Use a mechanical click, a short pneumatic
hiss and a green or orange indicator to signal the dose. Resume combat as
soon as the application finishes. Keep the pressure suit sealed.

### 15.5.4 — HUD and use restrictions

- Show a distinct icon, label, dose count and cooldown ring in each slot.
  Repeat the highlighted injector’s icon and cooldown ring above its name
  in the center of the wheel.
  Display the remaining Adrenaline duration on the HUD while active.
- Block MedShot at full health and prevent Adrenaline from stacking.
  Disable empty slots and those cooling down. Explain why in the wheel.
- Allow only one injection at a time. On successful completion, apply the
  effect, consume one dose and start that injector’s cooldown together.
  A cancelled or rejected use spends nothing. Keep the two cooldowns independent.

### 15.5.5 — Resupply and persistence

Use **E** at a medical dispenser in the Ground Combat Realm or at the
Port Helios and Pelagos Haven clinics in Main to replenish both supplies
up to their limits. Keep quantities with the pilot through boarding, ship
changes and save restoration. Preserve existing boarding recovery without
refilling injectors. Keep training supplies isolated from Main.

**15.5 passes when** the following checks succeed.

1. **Ground Combat Realm.** Start injured with both injectors. Select each
   directly and verify one dose per release. Repeat with the pistol, rifle,
   melee and holstered. Check that the next Tab tap remembers the weapon.
2. **Effects and limits.** Verify the health cap, full-health rejection,
   empty supplies, cancellation, independent cooldowns, boost expiry and
   prevention of stacking. Confirm a blocked choice keeps the prior weapon.
3. **Main and multiplayer.** Resupply at both clinics, board and reload a
   save. Compare matched inputs in Main and Mission 01. Verify server-owned
   counts, health and boost timing across reconnects without duplicate use.

### 15.5 verification record

- **Training.** The [inventory replay](../verification/milestone-15/inventory.json)
  used [MedShot](../verification/milestone-15/medshot.jpg) at 40 HP and reached
  90 HP. It activated [Adrenaline](../verification/milestone-15/adrenaline.jpg),
  rejected a second use and replenished both supplies.
  The [wheel](../verification/milestone-15/cooldowns.jpg) shows
  both independent cooldowns. Chrome started one 190 ms sound per
  accepted use and none on a rejected repeat. The [harness indicator](../verification/milestone-15/injecting.jpg)
  lit during application. The sound mix still needs a listening pass.
- **Simulation.** Fixed-tick checks cover both injections from each of the
  three weapons and holstered, movement, cancellation, limits, expiry,
  handling, melee damage and firing cadence. A matched Chapter I ambush
  test uses the same treatment code. The prototype keeps Tab for assist.
- **Main.** The pilot used one Adrenaline dose at the ship at both
  [Pelagos Haven](../verification/milestone-15/inventory-haven.json)
  and [Port Helios](../verification/milestone-15/inventory-helios.json). Reception restored three doses
  and immediately saved them. A separate fleet test kept the two remaining
  doses through boarding, a hull change and a fresh save read without a clinic.
- **Multiplayer.** Authority tests at both ports check dose counts, health,
  refill during cooldown, reconnect and duplicate commands. Two local clients
  exercised the boost in a live room. The owner reconnected with two
  doses and a decreasing boost timer. The full mission input handoff
  remains part of Chapter I integration.

### Optional extensions for 15.5

- Press **4** on foot to repeat the last successfully used injector.
- Add a heartbeat, faster breathing and a subtle field-of-view change
  during Adrenaline. Respect reduced motion.
- Give the pilot a brief head shake after MedShot and a growl after
  Adrenaline without delaying the return to combat.

## 15.6 — Weapon ownership

**Playable · In progress.** Own several firearms, but carry at most **one sidearm and one
longarm** on foot. Choose what to take at a gun store or beside your parked
ship. Once you leave, the wheel gives you only what you brought.

Use the **Gun shop counter** walking route at Port Helios or Pelagos Haven.
Each store is next to the clinic. The training armory offers the same
collection controls. For playtesting, new pilots receive all eleven
[energy weapons](#157--advanced-arsenal-and-combat-overhaul), with Viper and
Horizon equipped. Existing pilots receive the seven new models and keep
their previous equipment, empty slots, loaded shots and reserves.

### 15.6.1 — Gun stores

Follow the [clinic reception pattern](milestone-13.md#stage-8-review).
Give the shop a visible sign, a walkable interior, weapon displays and
a counter. List the counter in the walking directory. Face it and press
**E** to read a short information panel, then dismiss it to resume walking.

The counter is informational. Leave prices, purchases, stock management
and shopkeeper interactions for later planning. The weapon wheel handles
changes to already owned equipment in [15.6.3](#1563--loadout-access-at-ships-and-stores)
and [15.6.4](#1564--hold-tab-and-scroll-within-a-category).

**15.6.1 passes when** a pilot can follow directions to the shop in Main,
walk in, read the counter panel and leave with credits, weapons and
ammunition unchanged.

### 15.6.2 — Owned, equipped and drawn weapons

| State    | Meaning                                                           |
| -------- | ----------------------------------------------------------------- |
| Owned    | Available to equip from the pilot’s collection at an access point |
| Equipped | Occupies the sidearm or longarm slot, including while holstered   |
| Drawn    | Currently in use, with the other carried firearm stowed           |

Each firearm slot can also be **Unequipped**. Replacing a firearm returns
the previous one to the collection. Keep its loaded rounds and cooldown.
Preserve the [shared reserve for each class](#1547--ammunition-and-automatic-reloads)
when swapping. Melee and the two injector slots remain independent.

### 15.6.3 — Loadout access at ships and stores

Allow changes while on foot **outside beside the pilot’s own parked ship**
or **inside a gun store**. Use the ship’s exterior boarding area so the
pilot can swap weapons without entering the ship. Show a short wheel hint
when the collection is available. Another pilot’s ship grants no access.

In the field, show only the equipped sidearm and longarm in their respective
sectors. Dim an empty slot and explain where to equip a weapon. Recheck
access on confirmation. Walking out of range while browsing leaves the
loadout unchanged.

### 15.6.4 — Hold Tab and scroll within a category

At either access point, hold **Tab** and point left for sidearms or right
for longarms. Start on the currently equipped choice. Scroll in either
direction through a stable list that wraps at both ends.

| Sector          | Example cycle                                       |
| --------------- | --------------------------------------------------- |
| Left · Sidearm  | Unequipped → Sidearm 1 → Sidearm 2 → … → Unequipped |
| Right · Longarm | Unequipped → Longarm 1 → Longarm 2 → … → Unequipped |

Show the actual names of owned weapons only. When browsing is available,
show **< n of m >** and one mark per choice along the outer rim. Highlight
the current preview. Count **None** as the last choice in each class.
Release Tab to confirm the highlighted choice for that category. Choosing
**No sidearm** or **No longarm** removes the weapon and its holster or
mount. Both slots can be empty. If the firearm was drawn, return to
holstered. Leave the other slot untouched. Escape or a center release
discards the preview.

A quick Tab tap still draws or holsters the last available selection.
Holstering keeps the weapon on the pilot. Neither a tap nor a direct
shortcut can retrieve a stored firearm away from an access point.

### 15.6.5 — Visible harness and back strap

Keep the equipped sidearm in the jaw-accessible holster and **strap the
equipped longarm visibly to the pilot’s back** when stowed. Draw the same
rifle from the strap using the [15.4 harness](#1545--longarm-class-and-sniper-rifle).
Return it to the strap when switching to the pistol or melee. An unequipped
slot leaves no firearm on the rig. Check the fit while walking, sprinting,
aiming, using injectors and boarding.

### 15.6.6 — Persistence and verification

Keep ownership and equipped slots with the pilot through boarding, ship
changes and save restoration. Preserve existing starter weapons when
loading older saves. In multiplayer, validate location, ownership and
carry limits on the server. Keep training loadouts isolated from Main.

**15.6 passes when** the following checks succeed.

1. **Ground Combat Realm.** Use the armory as a gun store. Start with two
   owned weapons per firearm category. Cycle both ways through each list,
   leave a slot empty, cancel a preview and verify the visible harness.
2. **Main.** Equip an owned weapon in the store, then change the loadout
   beside the parked ship. Walk away and verify that scrolling and shortcuts
   cannot access stored weapons. Board, change ships and reload the save.
   Check credits, ownership, magazines and both equipped slots.
3. **Multiplayer.** Verify that a second pilot sees the carried weapons.
   Test another pilot’s ship, leaving range before release and reconnects.
   Confirm that no weapon or round is duplicated.

### 15.6 verification record

- **Center preview.** The energy replay compares each firearm’s center
  icon with its sector silhouette. See [Nova](../verification/milestone-15/wheel-sidearm.jpg)
  and [Lancer](../verification/milestone-15/wheel-positions.jpg).
- **Empty loadout.** The armory replay checked the [position counts](../verification/milestone-15/wheel-positions.jpg)
  and [None in both slots](../verification/milestone-15/wheel-none.jpg).
  At [Solara Orbital](../verification/milestone-15/empty-loadout-main.json)
  both slots stayed empty after reloading the visit. Pressing **1** left
  the sidearm stored.
- **Training.** The [inventory replay](../verification/milestone-15/inventory.json)
  browsed the [collection](../verification/milestone-15/collection.jpg),
  cancelled a preview, checked the [stowed Scout](../verification/milestone-15/scout-stowed.jpg)
  and [empty strap](../verification/milestone-15/empty-strap.jpg), then
  confirmed [field restrictions](../verification/milestone-15/field.jpg).
  Fixed-tick and input tests cover wraparound in both directions, unowned
  models, access loss, stored magazines and the shared class reserve.
- **Main.** In [Haven](../verification/milestone-15/inventory-haven.json)
  and [Helios](../verification/milestone-15/inventory-helios.json), the pilot
  equipped the Patrol pistol beside the P-8 and followed the directory
  to the [shop](../verification/milestone-15/shop.jpg). Reading the
  [counter panel](../verification/milestone-15/counter.jpg) preserved
  credits, carried weapons and ammunition. The pilot selected the Scout,
  reloaded the visit, returned to the P-8, boarded and took off. A separate
  hull-change test restored 11 Patrol rounds and an empty longarm slot.
  Migration checks kept the loaded rounds, reserves and last selection
  from 15.4 and preserved ammunition on pistol-only saves.
- **Multiplayer.** A second client observed the Scout in the server snapshot.
  The owner reconnected with five Scout rounds, four stored Sniper rounds
  and 25 in reserve. Authority checks cover another pilot’s boarding area
  and late selection outside the shop. A visual pass with two rendered
  pilots and harness clearance across movement and boarding remain open.

The local walking load check for the shared inventory used Node 22.20.0
on an Apple M2 Pro, six seconds per group, server and bots in one process,
and no added latency. The harness counted zero overruns in each measured
window. Maximum tick includes warmup. Binary throughput excludes transport
headers. These short runs do not establish production capacity.

| Pilots | Mean / max tick (ms) | Down / up per pilot (KiB/s) | p95 acknowledgement (ms) | CPU (% of one core) | RSS (MiB) |
| -----: | -------------------: | --------------------------: | -----------------------: | ------------------: | --------: |
|      2 |         1.584 / 9.16 |                  99.5 / 7.5 |                       38 |                10.4 |     186.1 |
|      8 |         3.505 / 5.36 |                 240.2 / 7.5 |                       35 |                18.1 |     201.8 |
|     16 |       6.825 / 231.94 |                 434.8 / 7.5 |                       34 |                34.0 |     247.3 |

## 15.7 — Advanced arsenal and combat overhaul

**Playable · In progress.** Five sidearms and six longarms now use energy cells.
They have distinct models, handling, animations and sound. The
[five-slot wheel](#1541--weapon-wheel) still carries
[one firearm per category](#156--weapon-ownership). Ship weapons stay unchanged.

Start at the [spread board](http://127.0.0.1:43170/?realm=ground-combat&scenario=energy)
or [turntable](http://127.0.0.1:43170/?realm=ground-combat&scenario=inspection).
Press **E** to enter or leave inspection. Hold **Tab** and scroll over
either firearm slot in the armory, then release to change models.

### 15.7.1 — Energy weapons and cells

| Technology | Shot behavior                                               | Visual cue         |
| ---------- | ----------------------------------------------------------- | ------------------ |
| Laser      | Instant hit on the first surface along a clear line of fire | Precise red beam   |
| Plasma     | Slower, high-damage bolts with visible travel time and drop | Glowing orange orb |
| Pulse      | Fast projectiles suited to rapid fire and bursts            | Short cyan streak  |

Use the same muzzle clearance, cover, range limits and damage rules for
all three. Resolve lasers on the firing tick. Advance plasma and pulse
shots on the shared projectile clock under local gravity. A distant shot
with a projectile weapon still requires leading a moving target and
allowing for drop.

Replace magazines with replaceable energy cells. Keep
each weapon’s loaded charge and the separate sidearm and longarm reserves.
**R** swaps cells manually. Auto-reload on empty, interrupted reloads and
resupply follow [15.4.7](#1547--ammunition-and-automatic-reloads). Show
remaining shots and reserve charge consistently on the HUD and wheel.

### 15.7.2 — Sidearm arsenal

Damage, cell capacities and technology assignments in both tables are
**starting values for playtesting**. Damage is in HP per hit. Capacity
counts individual shots per full cell.

| Model   | Type              | Energy | Damage | Capacity | Action         |
| ------- | ----------------- | ------ | -----: | -------: | -------------- |
| Viper   | Service pistol    | Pulse  |     25 |       12 | Semi-automatic |
| Outlaw  | Revolver          | Plasma |     65 |        6 | Single-action  |
| Wasp    | Machine pistol    | Pulse  |     12 |       30 | Automatic      |
| Spectre | Suppressed pistol | Laser  |     20 |       16 | Semi-automatic |
| Nova    | Heavy pistol      | Plasma |     45 |        8 | Charged        |

Make Viper the familiar starting sidearm. Outlaw rotates six individually
lit chambers. Wasp trades precision for sustained fire. Spectre has a
muted report and a narrow beam. Nova builds a visible charge before release.

### 15.7.3 — Longarm arsenal

| Model    | Type              | Energy |  Damage | Capacity | Action           |
| -------- | ----------------- | ------ | ------: | -------: | ---------------- |
| Horizon  | Sniper rifle      | Pulse  |     100 |        5 | Bolt-action      |
| Raptor   | Assault rifle     | Pulse  |      18 |       30 | Automatic        |
| Cerberus | Shotgun           | Plasma | 10 × 12 |        6 | Pump-action      |
| Lancer   | Marksman rifle    | Laser  |      55 |       12 | Semi-automatic   |
| Tempest  | Pulse rifle       | Pulse  |      22 |       36 | Three-shot burst |
| Vulcan   | Heavy machine gun | Pulse  |      15 |       80 | Automatic        |

Keep Horizon’s 2×, 4× and 8× scope and long-distance drop. Lancer offers
instant follow-up hits at lower damage. Each Cerberus discharge spends
one shot and emits ten plasma fragments worth 12 HP each. Resolve cover
for each fragment. Tempest spends charge per pulse and stops if the cell
runs dry mid-burst. Distinguish Raptor’s mobility from Vulcan’s sustained fire.

### 15.7.4 — Weapon models and harnesses

Give every weapon a recognizable silhouette in the jaw, on the back and
in the wheel. Use brushed metal, ceramic armor, exposed cells, illuminated
charge indicators, moving mechanisms, cooling fins and glowing vents.
Add manufacturer marks, serial numbers and warning labels at inspection
distance. Drive charge indicators from the actual cell state.

Fit each model to a reinforced canine jaw grip and articulated harness.
Keep the sidearm holster and longarm strap visible. Check clearance with
both shoulders, all suits, the neck injector, ramps and low doorways.

### 15.7.5 — Animation overhaul

Animate drawing, holstering, switching, idle handling, inspection, walking,
running, aiming, strafing, firing, recoil recovery and cell replacement.
Match head, neck, ear and shoulder motion to weapon weight and impulse.
Keep planted paws stable and the visible muzzle aligned with the shot.

- **Outlaw** rotates the cylinder after each shot and replaces the chamber
  assembly on reload.
- **Cerberus** cycles a powered pump. **Horizon** deploys its scope and
  cycles its bolt between shots.
- **Raptor and Vulcan** show sustained recoil and harness stabilization.
  **Nova** builds charge and vents after firing.

Synchronize actions with confirmed firing and reload events. Cancelling,
switching or using an injector must leave the rig and cell state consistent.

### 15.7.6 — Visual effects

Give beams, plasma bolts and pulse streaks distinct shapes as well as color.
Add muzzle flashes, brief illumination of nearby surfaces, heat distortion,
cell ejection, scorch marks and material-specific sparks or molten particles.
Check a Cerberus discharge in a dark hangar for readable cover and targets.
Bound lights, decals and particles during sustained fire and provide reduced
motion options for intense effects.

### 15.7.7 — Sound design

Give each model a recognizable preparation, charge, firing and cooldown
sound. Time cell insertion, empty-cell warnings and mechanical cycling to
gameplay events. Vary attenuation with distance and reflections between
interiors and open terrain. Check that fire, impact and warning cues remain
distinct under automatic fire and never replay during network corrections.

### 15.7.8 — Handling and balance

Compare damage, accuracy, fire rate, effective range, recoil, spread,
reload and draw times, movement penalties and energy consumption. Measure
each model while stationary, moving and under Adrenaline. Derive wheel
comparisons from the same tuning used by the simulation. Keep the existing
aim-over-sprint priority and weapon cooldowns across switches.

### 15.7.9 — Ground Combat Realm expansion

Stock the training armory with all eleven weapons. Provide physical displays
and an inspection turntable. Extend the existing range with damage comparison
targets, recoil plots and a shotgun spread board. Use moving targets and
long-distance lanes to compare instant hits, travel time and drop. Repeat
indoors and at night to check light, sound and impact readability. Keep the
training collection isolated from Main and use the same weapon mechanics.

### 15.7.10 — Main and multiplayer integration

Keep ownership, the five wheel sectors, shop and ship access rules, melee
and both injectors intact. Preserve saved equipment, loaded shots and
class reserves during the transition. The proposed mapping keeps familiar
roles and avoids duplicate weapons in existing collections.

| Existing model | Energy replacement |
| -------------- | ------------------ |
| Service pistol | Viper              |
| Patrol pistol  | Spectre            |
| Sniper rifle   | Horizon            |
| Scout rifle    | Lancer             |

**15.7 passes when** the following checks succeed.

1. **Ground Combat Realm.** Fire, reload, interrupt and switch every model.
   Check immediate laser hits, projectile travel, burst depletion, shotgun
   spread, charged shots and blocked muzzles. Review each model and its
   animation, sound and effects in daylight and darkness.
2. **Main.** Restore an older loadout and check ownership and cell counts.
   Equip at a shop and beside the ship, fire from cover, use an injector,
   board and reload the save. Verify that only carried weapons are available
   away from those locations.
3. **Multiplayer.** Compare two clients with server decisions for charge,
   cadence, cover, hit timing and damage. Exercise sustained fire, switches
   and reconnects. Verify one effect per event and measure frame and network
   costs under load.
4. **Mission 01.** Repeat matched inputs in Main and the escape. Check play,
   skip, retry and exit for duplicate fire, stale charge or missing equipment.

### 15.7 verification record

The roadmap marks **15.7.1–3, 15.7.8 and 15.7.9** complete. Five phases
remain open. The damage and charge values above are still playtest tuning.

- **Range.** The [day and night replay](../verification/milestone-15/energy.json)
  exercised all eleven weapons at 1366 × 768. Both lasers registered on the
  firing tick. Cerberus put ten fragments on the board per charge. Fixed-step
  tests check partial cover, blocked muzzles, interrupted reloads, a short
  Tempest burst and early Nova release. See the [wheel](../verification/milestone-15/energy-wheel.jpg),
  [turntable](../verification/milestone-15/energy-inspection.jpg),
  [Nova charge](../verification/milestone-15/energy-nova.jpg) and
  [night board](../verification/milestone-15/energy-night.jpg). The
  [precision replay](../verification/milestone-15/energy-distance.json)
  hit 300, 500 and 1,000 m plates with Horizon at 2×, 4× and 8× and
  confirmed automatic reload, wheel input blocking and a charged bite.
- **Handling.** [33 samples](../verification/milestone-15/energy-balance.json)
  use one second of movement followed by five seconds of fixed-pitch fire
  at 120 Hz, with automatic reloads disabled. Raptor sprinted at 4.074 m/s
  and Vulcan at 2.814 m/s. Adrenaline shortened Vulcan reloads from 504 to
  404 ticks without increasing its 67 shots. This measures a single cell
  and excludes player corrections.
- **Main.** A [fresh Pelagos Haven visit](../verification/milestone-15/energy-main.json)
  equipped Spectre at the ship, fired, used Adrenaline, refilled at the
  clinic and equipped Lancer at the shop. The save restored 15 and 12 shots
  respectively before boarding and takeoff. Legacy saves and empty slots
  were checked separately in automated tests.
- **Multiplayer.** Two live clients exercised server equipment, charged and
  automatic fire and reconnects. The [six-second local runs](../verification/milestone-15/energy-load.json)
  used Node 22.20 on an Apple M2 Pro, with bots and server in one process
  and no added latency. With 2, 8 and 16 Vulcans firing, mean tick costs
  were 4.69, 8.27 and 16.62 ms. The 16-client run missed 17 deadlines,
  with a 257 ms p95 input acknowledgement and 636.5 KiB/s received per
  client. Neither smaller run missed a deadline. These short runs do not
  establish a supported player count. Snapshot tests verify all ten
  fragment positions within 9 mm of the simulation and use an audio stub
  to check that duplicate, out-of-order and muted events stay silent.
- **Rendering.** A separate headless Chrome night run at 1060 × 680 sampled
  2.5 seconds each of aiming and firing Vulcan. Mean frame intervals were
  16.7 and 17.3 ms respectively, with p95 intervals of 16.7 and 16.8 ms.
  Local muzzle heat samples a 96 × 96 pixel patch of the framebuffer for up
  to 0.35 seconds. Reduced motion omits that pass and the flash light.
- **Mission 01.** Tests compare the shared arsenal with the escape for all
  eleven loadouts. A [browser run](../verification/milestone-15/energy-chapter.json)
  skipped cinematics, completed the escape with the issued Viper and
  returned to the launcher. A second run played the opening credits,
  skipped the clearing and played the counter. After a defeat in the
  forest, retry restored 12/48. Holding Space spent one shot. Pausing
  and resuming [preserved 11/48](../verification/milestone-15/energy-retry.jpg)
  before leaving the chapter.

**Remaining acceptance work**

- **15.7.4–5** — Review each suit and shoulder near ramps, low doors and
  the neck injector. Check planted paws and muzzle alignment in motion.
- **15.7.6–7** — Review heat, flash and impact readability in a dark
  hangar and listen for masked warnings and repeated cues during automatic
  fire and network corrections.
- **15.7.10** — Repeat Main from a legacy save with live cover. Compare two
  rendered clients under fire, investigate the 16-client stalls and run
  the full chapter without skipping any cinematics in the browser.

### Optional extensions for 15.7

- Give manufacturers distinct design languages and support alternate fire modes.
- Explore overheating under sustained fire and animated cell depletion.
- Add a dedicated inspection key and animated previews in the wheel.

## 15.8 — Throwables

**Playable · In progress.** Carry all six grenade types together. Select a type anywhere
on foot, aim at a spot and click once to throw from the pilot’s mouth.
The target determines throw strength up to the maximum range.
[Launch the distance rings](http://127.0.0.1:43170/?realm=ground-combat&scenario=throwables)
to try the six types. The initial aim limit is 18 m at normal pilot scale.
Movement, gravity, fuse time and bounces can change where the grenade activates.

### 15.8.1 — Sixth wheel sector and field selection

Add **Throwables** at the bottom of the [weapon wheel](#1541--weapon-wheel),
between Health and Adrenaline. Keep melee at the top and firearms on the
sides. Leave both injector actions unchanged.

- Hold **Tab** and point down. Show the last used type, quantity, icon
  and effect. Scroll both ways through high explosive, fire, EMP, smoke,
  gravity and flash. Wrap around and skip empty types. Show the position
  counter and rim marks for stocked types even away from the collection.
  Use the center for the selected type’s icon, stock, effect, trigger,
  radius and duration. Disable the sector when all supplies are empty.
- Release Tab to ready the highlighted type. Escape or a center release
  cancels the preview. Neither action spends a grenade.
- The [carry limit](#156--weapon-ownership) applies to firearms. Every
  carried grenade type stays available away from shops and ships.

### 15.8.2 — Aiming and throwing

**Aim determines strength.** Hold right mouse to replace the crosshair
with a dotted trajectory arc from the mouth. Aim at nearby ground for
a short toss or farther away for a stronger throw. Clamp unreachable
targets to the maximum throw range and show the actual reachable point.
When aiming into open sky, preview the maximum throw in that direction.

**Press left mouse once to throw.** A held press cannot charge the throw,
delay it until release or repeat it. Show distance, the predicted landing
or detonation point and the effect radius. Warn when the pilot is within
the blast area. Use the same movement, local gravity, collision, bounce
and slope rules for prediction and flight. Stop the preview at an impact
detonation or continue through predicted bounces until the fuse expires.

The dog grips the grenade directly in its mouth, braces its forepaws,
draws its head back and releases with a coordinated neck and shoulder
movement. Match the animation to the selected distance and restore balance
after the throw. Use the mouth as the release point. No dispenser or
mechanical launcher is involved.

Tap Tab before throwing to cancel. Spend one grenade at the accepted
release and return to the previous firearm, melee or holstered state.
Clear the arc and restore the appropriate reticle on exit. Clear pending
input on pause, capture loss, boarding and control changes.

### Initial playtest values

| Type           | Trigger    | Radius | Duration | Carry limit | Effect                      |
| -------------- | ---------- | -----: | -------: | ----------: | --------------------------- |
| High explosive | 3 s fuse   |    6 m |  Instant |           5 | Up to 120 HP damage         |
| Fire           | Impact     |    5 m |      8 s |           3 | 15 HP damage per second     |
| EMP            | Impact     |   10 m |      6 s |           3 | Interrupt energy weapons    |
| Smoke          | 1 s fuse   |    8 m |     12 s |           3 | Obscure sightlines          |
| Gravity        | Impact     |    7 m |      4 s |           2 | Pull nearby entities inward |
| Flash          | 1.5 s fuse |    8 m |      4 s |           3 | Impair vision and hearing   |

Start fuses at release. Let timed grenades bounce, slow and roll according
to the surface. Check walls, ceilings, terrain and ship hulls. Give each
model a distinctive shape, color, bounce sound and activation cue. Include
visible fuse feedback and an incoming grenade warning.

### 15.8.3 — High explosive grenade

Use a red segmented sphere. Apply blast damage once per target, including
the thrower. Reduce damage with distance and respect solid cover. Add
knockback, a distinct report and adjustable camera shake.

### 15.8.4 — Fire grenade

Use an orange heat-resistant canister. Show a temporary burning patch
with ground illumination and heat distortion. Apply damage only while
exposed. Keep the effect from crossing solid walls or floors and test how
water, ice and dry ground affect it.

### 15.8.5 — EMP grenade

Use cyan coils. Temporarily interrupt energy weapons and electronic sights
with a HUD cue and recovery timer. Leave melee and injectors available.
Restore operation without changing ownership or cell charge. Leave ship
systems untouched.

### 15.8.6 — Inventory and resupply

Keep separate quantities through weapon changes, boarding and saved visits.
Restock at training armories and designated gun shop supply points. Keep
the shop counter informational and training supplies isolated from Main.

### 15.8.7 — Ground Combat Realm and integration checks

1. **Training.** Set up distance markings, accuracy rings, enclosed bounce
   rooms, elevated platforms, cover, moving targets and groups of dummies.
   Start with all six types and allow repeat refills. Test at night and
   under different gravity. Compare quick clicks and long holds at the
   same target. They must produce identical throws and spend one unit.
2. **Main.** Try near, distant and unreachable targets. Compare preview
   and actual mouth release, bounces and detonation. Verify cancellation,
   reticle recovery, scrolling away from the ship, empty stocks, resupply,
   boarding and saved quantities. Check both injectors and firearm limits.
3. **Multiplayer and Mission 01.** Have the server validate inventory,
   launch, detonation and effects. Compare two clients through interruption,
   expiry and reconnect. Bound active grenades and effects. Repeat matched
   throws in Main and the mission. Verify retries and control transfers
   leave no duplicate or lingering effects.

### 15.8.8 — Smoke grenade

Use a white vented canister. Obscure sightlines while letting shots pass
through. Check that pilots can cross open ground, heal or retreat in smoke.
[15.9](#1595--individual-enemy-behavior) applies the same visibility
rules to enemy perception.

### 15.8.9 — Gravity grenade

Use purple rotating containment rings. Create a brief local pull on nearby
characters, movable objects and airborne throwables. Show the boundary with
subtle distortion. Respect solid cover and restore ordinary gravity on expiry.

### 15.8.10 — Flash grenade

Use yellow multidirectional emitters. Scale visual impairment and muffled
audio with distance and facing. Respect solid cover and offer reduced flash
intensity with a readable impairment cue.

### 15.8 verification record

**8 of 10 phases verified.** The roadmap credits 15.8.1, 15.8.3–6 and
15.8.8–10. Two phases remain open below.

- **Training.** The [day and night replay](../verification/milestone-15/throwables.json)
  ran at 1366 × 768, DPR 1. Each type spent one unit with a quick click by day
  and a 660 ms hold by night. All 12 activation points matched the prediction.
  HE and flash bounced twice each. Compare the
  [wheel](../verification/milestone-15/throwables-wheel.jpg),
  [arc](../verification/milestone-15/throwables-arc.jpg),
  [fire](../verification/milestone-15/throwables-fire.jpg) and
  [smoke](../verification/milestone-15/throwables-smoke.jpg).
- **Main.** The [solo Haven replay](../verification/milestone-15/throwables-main.json)
  landed, equipped and fired a Spectre, used Adrenaline and scrolled backwards
  from HE to flash [at the clinic](../verification/milestone-15/throwables-clinic.jpg).
  One held press spent one flash. The remaining two survived reload, boarding
  and departure. The gun shop counter remained informational. Separate tests
  checked supply access at the side displays at Haven and Helios.
- **Shared rules.** Fixed-step tests cover empty slots, cancellation, legacy
  saves, replenishment, eight live grenades per pilot, solid cover, blast
  falloff, smoke visibility and shot passage, EMP recovery, gravity pulls,
  flash facing and audio recovery. Fire lasts eight seconds on dry ground,
  four on ice and goes out in water. Friendly pilots receive warnings,
  impulses and temporary impairments but take no direct blast or fire damage.
- **15.8.2 remains open for visual review.** Release and prediction agree at
  1.62, 7.8 and 12 m/s². Tests include sky aim, walls, a low ceiling, a parked
  Peregrine and moving throws from either shoulder on a slope. Review the
  mouth grip, forepaw brace, follow-through and recovery in motion on ramps.
- **15.8.7 remains open for integration.** Two live clients at Solara Orbital
  observed a server-confirmed smoke cloud and two remaining units. Reconnecting
  preserved the same cloud. Changing to melee interrupted a second throw
  without spending stock. Both clients observed expiry.
  The [walking baseline](../verification/milestone-15/throwables-walking.json)
  ran two local bots for six seconds on an M2 Pro, Node 22.20, with no added
  latency. Mean tick time was 1.593 ms with zero overruns and p95 input
  acknowledgement of 38 ms. This measures ordinary walking only.
  All six Chapter I escape releases matched the shared arsenal in command
  tests. The playable mission still uses Tab for Assist. Check remote field
  interactions, rendered mission throws, retry and control transfers before
  closing this phase.

See [999 · Unscheduled Features](milestone-999.md#throwables) for the
deferred throwable ideas. They are outside the 15.8 completion checks.

## 15.9 — Ground PvE and enemy AI

**Playable · 6 of 10 phases verified.** [Launch Duel](http://127.0.0.1:43170/?realm=ground-combat&scenario=duel)
or [walk from the armory](../playtesting/README.md#ground-combat).
Shoot green **Ready** or blue **Complete** to begin. Shoot red **Abort**
to stop the exercise. See the [verification record](#159-verification-record).

Walk from the Pelagos armory to a combat section, shoot its
start button and fight animal opponents. The same enemies must be able to
patrol, detect a pilot and fight in Main without the training facility or
a mission loaded.

**First playable encounter.** Duel is the reference encounter. Repeat it
against a dog, a feline and a bear in turn, from the first shot at the
button through defeat, victory and restart. All six sections and families
belong to 15.9.

### 15.9.1 — PvE training complex

Extend the Solara Ground Training Facility with a walking route from the
central yard to six clearly marked entrances. Give each section its own
environment, objective sign, shootable start button and results board.
Pilots can walk between sections without opening a menu or loading a scene.

Keep the firing lanes, movement course, armory and public route to the P-8
peaceful. Separate combat areas with terrain, walls and backstops so patrols
and stray shots from one exercise cannot start or disrupt another.

### 15.9.2 — Shootable start and abort buttons

Use the existing range target hit detection for a physical illuminated
button just inside each entrance. Only a direct shot by the participating
pilot starts the local exercise. A miss, blast, enemy shot or repeated hit
during countdown or combat cannot start a second encounter.

| Button label | Light | Behavior                                            |
| ------------ | ----- | --------------------------------------------------- |
| Ready        | Green | Shoot to start this section’s scenario              |
| Countdown    | Amber | Show three seconds of preparation time              |
| Active       | Red   | Opponents enter and the objective is live           |
| Complete     | Blue  | Show the result and shoot again for a fresh attempt |

Pair color with readable text. After the countdown, bring enemies in
through doors, from behind cover or along marked approach routes. Check
spawn clearance and keep arrivals out of the pilot’s immediate space.

Provide a separate shootable **ABORT** button inside each section. On
abort or reset, clear the encounter’s actors, pending waves, projectiles
and temporary effects. Return the section to Ready. A held burst or
multiple shotgun hits must still count as a single button activation.

### 15.9.3 — Animal opponents

Review the [96 existing animal rigs](milestone-13.md#full-crew-lineups)
for reuse. Give anonymous opponents distinct equipment and faction markings.
Keep named crew identities separate. Choose species and combat role
independently. These pairings are starting points for playtesting.

| Family   | Example opponents and roles                                                |
| -------- | -------------------------------------------------------------------------- |
| Dogs     | German shepherd infantry, Doberman assault, greyhound melee                |
| Felines  | Snow leopard sniper, black jaguar close combat, Bengal tiger heavy assault |
| Bears    | Grizzly heavy gunner, polar bear armored heavy                             |
| Primates | Gorilla heavy gunner, chimpanzee grenadier                                 |
| Birds    | Raven scout, peregrine falcon aerial attacker                              |
| Reptiles | Crocodile melee attacker, cobra ambusher                                   |

Retain natural animal anatomy. Fit locomotion, attack reach, weapon mounts
and hit volumes to each body. Check movement through doors, under cover
and on ramps. Give flying opponents clearance for takeoff, passes and
landing. Derive collision from the simulation independently of animated
skin. Verify at least one role on different species and one species in
different roles.

### 15.9.4 — Equipment and combat actions

Build enemy loadouts from the [energy arsenal](#157--advanced-arsenal-and-combat-overhaul),
melee, [throwables](#158--throwables) and [injectors](#155--medical-injectors).
Cover all eleven weapons across the roster. Apply the same carry limits,
cell charges, firing intervals, reloads, cooldowns and item counts as the
player. Show carried gear on the animal and animate drawing, aiming,
switching, reloading, using supplies and reacting to hits.

An opponent with an empty cell must reload, switch to an available weapon
or close for melee. A wounded opponent with a MedShot can seek cover and
use it. Attacks must respect actual muzzle clearance and intervening cover.

### 15.9.5 — Individual enemy behavior

- **Patrol and investigate.** Follow a route. React to visible movement,
  footsteps and nearby gunfire with a finite reaction time. A sound gives
  the opponent a location to investigate.
- **Engage.** Confirm line of sight, approach or retreat to a useful range
  for the equipped weapon and aim with imperfect accuracy. Navigate around
  obstacles and use reachable cover when hurt or reloading.
- **Lose contact and search.** Walls and smoke obscure the pilot. Search
  the last observed position, reacquire on fresh evidence and return to
  patrol if the search fails. Verify that a hidden pilot can change direction
  without an opponent tracking the new position through cover.

Keep decisions individual. Coordinated squad tactics remain outside 15.9.

### 15.9.6 — Six dedicated combat sections

Each entrance always starts its own scenario. Enemy counts are initial
playtest settings.

| Section                  | Environment and objective                                                                                                                       |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **A · Duel**             | Defeat one opponent with a randomized species and loadout in a symmetrical arena with scattered cover.                                          |
| **B · Firefight**        | Clear five opponents from a cargo yard with containers, raised platforms and multiple approaches.                                               |
| **C · Survival**         | Defend a circular arena for five waves of 2, 4, 6, 8 and 10 opponents. Allow ten seconds and access to cell and medical supplies between waves. |
| **D · Compound assault** | Clear about eight opponents from a settlement with enterable buildings, rooftops, balconies and streets.                                        |
| **E · Ambush**           | Survive attacks from several directions along a forest trail with concealed approaches and limited sightlines.                                  |
| **F · Extraction**       | Reach the parked spacecraft, board and take off. Surviving enemies do not block success.                                                        |

Advance Survival only after the current wave is cleared. Cancel pending
waves on abort or defeat. In Extraction, use the actual boarding and
takeoff events to determine success.

### 15.9.7 — Damage, defeat and recovery

Track health per opponent. Show hit reactions and directional damage
indicators. Play an appropriate defeat animation and retain defeated
animals until encounter cleanup. End their attacks and exclude them from
the remaining enemy count. On pilot defeat, show the result and offer a
restart at that section’s entrance. Restore the training start without
changing Main saves or recovery rules.

### 15.9.8 — Physical results boards

Place a scoreboard beside each start button. Show the section, objective,
outcome, elapsed time, eliminations, accuracy, damage dealt and received,
shots fired, grenade and melee eliminations, MedShots used and time survived.
For Survival, include the wave reached. For Extraction, display departure
as the success condition.

Use confirmed combat events. Exclude button shots from combat accuracy.
Keep the final results visible until the next attempt and clear attempt
statistics on restart.

### 15.9.9 — Laboratory controls and diagnostics

Under **Escape → Laboratory**, allow optional overrides for enemy count,
species, loadout and difficulty. Reuse Day, Night and Rain. Offer overlays
for health, awareness state, vision cones, navigation paths and spawn
locations. Verify that each exercise works with all overlays off and no
overrides. Keep the start buttons usable without entering the laboratory.

### 15.9.10 — Shared Main and Mission 01 integration

Main owns animal movement, perception, navigation, combat decisions,
weapons, projectile collision, damage, death and healing. Advance each
actor once per shared simulation tick. The training scenario supplies
layout, spawns, button triggers, objectives, results and resets. Mission 01
supplies its cast, ambush timing and escape choreography. Replace the
prototype return fire through the [shared integration work](milestone-14.8.md#shared-simulation-integration).

**15.9 passes when** the following checks succeed.

1. **Ground Combat Realm.** Walk to all six sections, start each by shooting
   its button and verify countdown, enemy arrivals, win, loss, abort and
   restart. Check repeated triggers, wave timing, extraction with surviving
   enemies, result accuracy and cleanup. Revisit the peaceful range.
2. **Main.** Encounter the same opponents outside training with no chapter
   loaded. Compare matched loadouts and inputs for detection, loss of
   sight, obstacle avoidance, cover, reloads, healing, damage and defeat.
   Verify that friendly pilots and public facilities remain unaffected.
3. **Mission 01.** Repeat matched encounters during the escape. Compare
   blocked shots, return fire and wounds with Main. Verify play, skip,
   retry and exit without duplicate actors, stale attacks or input loss.
4. **Multiplayer and performance.** Keep enemy decisions, damage and item
   use server-authoritative. Compare two clients through defeat and
   reconnect. Measure the largest Survival wave, repeated restarts and
   cleanup with diagnostics disabled.

### 15.9 verification record

- **15.9.1 and 15.9.2 verified.** The [walking test](../../tests/groundEncounter.test.ts)
  follows one continuous route from the armory through all six entrances
  and back. A separate [desktop replay](../verification/milestone-15/pve-sections.json)
  used the six entrance starts with default settings. It shot each
  [Ready button](../verification/milestone-15/pve-ready.jpg), checked
  the countdown and 1, 5, 2, 8, 6 and 5 arrivals respectively, then shot
  each Abort button and checked for zero remaining actors.
- **15.9.5 verified.** [Shared enemy tests](../../tests/groundEnemy.test.ts)
  check sight, sound, smoke, last known position, reacquisition, obstacle
  avoidance, retreat to cover, healing and reloads. Enemies use nearby
  scenery and supported ground for cover. Decisions are individual.
- **15.9.7, 15.9.8 and 15.9.9 verified.** [Three pistol Duels](../verification/milestone-15/pve-duels.json)
  ended in victory against a shepherd by day, a jaguar at night and a
  grizzly in rain. The [grizzly run](../verification/milestone-15/pve-duel.jpg)
  enabled all five diagnostics. The [results board](../verification/milestone-15/pve-results.jpg)
  counts confirmed hits and damage, including damage after healing.
  Fixed-step tests cover defeat, entrance recovery, repeat shots, retained
  bodies, cleanup and replay with cleared scores.

**Open phases**

- **15.9.3 and 15.9.4.** The [weapon fit audit](../verification/milestone-15/weapon-fit.md)
  covers eleven firearms on the pilot and seven opponents. Both a cobra
  and a crocodile are available under Species. The [motion review](../verification/milestone-15/weapon-fit.mp4)
  shows the shared handling animations. [Raven flyby](http://127.0.0.1:43170/?realm=ground-combat&scenario=raven)
  starts a pistol Duel. The [flight review](../verification/milestone-15/bird-flight.mp4)
  shows all eleven weapons through takeoff, a banked firing pass, braking
  and touchdown. The [browser replay](../verification/milestone-15/bird-flight.json)
  recorded four pistol shots in flight. A Main survey test placed a raven
  in the existing encounter for one pass. The normal patrol is unchanged.
  [Animal traversal](http://127.0.0.1:43170/?realm=ground-combat&scenario=traversal)
  exercises an armed patrol through a doorway, beneath cover, over a pair
  of ramps and across broken paving. The [traversal review](../verification/milestone-15/animal-traversal.mp4)
  shows all seven opponents. [Fixed-step tests](../../tests/animalTraversal.test.ts)
  cover all 88 weapon and rig combinations. The [live grizzly](../verification/milestone-15/animal-traversal.json)
  completed the outward lane and turned back. Full suit clearance, role
  coverage and equipment sequences with grenades and injectors remain open.
- **15.9.6.** All sections are playable, including the [forest trail](../verification/milestone-15/pve-ambush.jpg).
  The Survival test forces eliminations to check five wave sizes, ten-second
  resupply and victory. [Extraction](../verification/milestone-15/pve-extraction.json)
  used one melee opponent and completed on actual P-8 takeoff with the
  opponent alive. Full default playthroughs and difficulty tuning remain.
- **15.9.10.** [Offline Main](../../tests/offlineWalking.test.ts) uses a
  fixture-assisted field landing near Pelagos Survey Base to exercise
  the shepherd patrol without training or a chapter. Mission 01 sentries
  use shared perception and weapon hits. Tests compare a confirmed wound
  and cover play, skip, retry and exit. The [browser run](../verification/milestone-15/pve-chapter.json)
  used skip and reached blackout. The corridor and companion routing
  remain authored. Broader matched encounters and two-client patrol
  defeat and reconnect remain open.

[Survival timing](../verification/milestone-15/pve-survival.json) used
ten opponents, diagnostics off, on an Apple M2 Pro with Node 22.20.
Twelve starts and aborts cleared all actors and live rounds. After two
warmups, 1,200 walking simulation ticks at 120 Hz averaged 0.58 ms
with a 0.78 ms 95th percentile. Rendering was excluded. A separate
[six-second local walking test](../verification/milestone-15/pve-walking.json)
ran two firing clients and the server in one process at 29.99 Hz with
zero overruns. It did not exercise a hostile patrol or measure WAN capacity.

## 15.10 — Weapon models, holsters and equipment overhaul

**Complete · 10 of 10 phases verified for the eight standard rigs.** All eleven weapons use slimmer
receivers, fitted carriers and moving mechanisms. Compare the
[weapons](../verification/milestone-15/equipment-arsenal.jpg) and
[carriers](../verification/milestone-15/equipment-mounts.jpg) or
[watch the handling review](../verification/milestone-15/equipment.mp4).
[Watch all 88 combinations in motion](../verification/milestone-15/equipment-combat.mp4)
or [download the fit matrix](../verification/milestone-15/equipment-fit.csv).
Suit-specific clearance is deferred.

Build on [15.7](#157--advanced-arsenal-and-combat-overhaul) and the
[weapon fit audit](../verification/milestone-15/weapon-fit.md). Keep
weapon IDs, ownership, saved loadouts, cell capacities, firing behavior
and balance intact. Preserve barrel lengths, grip contacts, muzzle
clearance and hit detection. Ship weapons are outside this milestone.

### 15.10.1 — Proportions and reference captures

Capture the existing models from the side, front and rear at the
[armory turntable](http://127.0.0.1:43170/?realm=ground-combat&scenario=inspection)
and on the pilot at normal camera distance. Include occupied and empty
carriers. Use matched framing and record the dimensions before each revision.

| Component         | Initial reduction target | Measure                                         |
| ----------------- | -----------------------: | ----------------------------------------------- |
| Sidearms          |                   25–30% | Receiver width and depth below the sight line   |
| Longarms          |                   15–25% | Receiver and fore-end cross sections            |
| Holsters          |                   35–45% | Shell thickness and projection from the harness |
| Mounting hardware |                   40–50% | Stand-off distance and clamp thickness          |

These are starting targets. Keep enough room for the weapon, a readable
silhouette and the full draw path. Record exceptions where fit requires them.

### 15.10.2 — Viper and Horizon design review

Prototype a compact Viper with a tapered slide and a slender Horizon with
a stepped barrel, scope rings and a recessed lens. Pair each with its
revised carrier. Compare both against the reference captures while stowed,
held and firing. Check the pilot’s bite, the grizzly’s hands and the
raven’s beak before carrying the design across the arsenal.

### 15.10.3 — Sidearm silhouettes

Finish all five sidearms. Check that each can be identified in a solid
silhouette at gameplay distance.

| Sidearm | Defining shape                                                               |
| ------- | ---------------------------------------------------------------------------- |
| Viper   | Short, tapered service pistol with a low sight                               |
| Spectre | Narrow laser housing and integrated suppressor                               |
| Outlaw  | Exposed six-chamber cylinder and curved frame                                |
| Wasp    | Lightweight automatic pistol with a compact upper assembly and extended cell |
| Nova    | Heavy plasma chamber with exposed coils and vented guards                    |

### 15.10.4 — Longarm silhouettes

Carry the same design language through all six longarms. Keep heavy
weapons visually distinct from precision rifles when viewed from behind.

| Longarm  | Defining shape                                                       |
| -------- | -------------------------------------------------------------------- |
| Horizon  | Long, slender barrel and deployable telescopic sight                 |
| Lancer   | Twin energy rails with a visible gap and compact optic               |
| Raptor   | Modular receiver with a short, segmented fore-end                    |
| Cerberus | Wide multi-emitter muzzle and sliding pump                           |
| Tempest  | Streamlined split housing around the pulse emitters                  |
| Vulcan   | Reinforced carry handle, high-capacity cell and exposed cooling fins |

### 15.10.5 — Open-frame sidearm holsters

Shape a shallow shell around each sidearm. Expose the grip and leave a
visible opening when the weapon is drawn. Use thin retention straps,
reinforced edges, stitching, a buckle and a working release clip. Check
that neither the clip nor the shell crosses the receiver during transfer.

### 15.10.6 — Longarm mounts and harnesses

Replace bulky supports with contoured attachment plates and slim magnetic
mounts. Show where the weapon seats and how the clamps connect to the
harness. Keep the empty mount close to the body. Reduce faction markings
and keep the attachment points clear of injectors, wings and limbs.

### 15.10.7 — Materials and inspection detail

Bevel exposed edges and recess vents, seams and fasteners. Distinguish
brushed metal, ceramic panels, rubber grips and woven straps under both
daylight and hangar lights. Add protected energy conduits, subtle wear at
contact points, maker marks and serials. Keep real cell indicators legible
and reserve fine lettering for close inspection.

### 15.10.8 — Mechanical animations

Release the latch before the draw and lock it after the weapon seats.
Show the cell disconnecting, clearing the housing and reconnecting during
reload. Animate vents during sustained fire and coil movement during
charging. Retain the existing cylinder, bolt, scope and pump actions.
Drive these motions from shared handling and firing events. Check
interrupted reloads, rapid switches, empty cells and reduced motion.

### 15.10.9 — Fit across eight rigs

Check all **88 weapon and rig combinations** on the pilot, shepherd, jaguar,
grizzly, gorilla, raven, cobra and crocodile. Fit the mounts to each body.
Inspect jaw, beak and hand contact during movement, aiming, recoil and
stowing. Include both camera shoulders, doors, low cover,
ramps, uneven ground, slithering and the complete raven flight cycle.

### 15.10.10 — Integration and acceptance

**15.10 passes when** the following checks succeed.

1. **Visual review.** Publish matched before and after views of all eleven
   models and both carrier types, including empty mounts. Confirm each
   silhouette reads without color and the mounting hardware stays attached.
2. **Handling.** Record the fit matrix, including draw, fire, reload, cancel,
   switch and stow. Check for clipping, floating parts, duplicated cells
   and jumps between animations.
3. **Shared gameplay.** Compare Main and Ground Combat Realm results with
   matched inputs. Check Mission 01 and a remote multiplayer observer.
   Verify saved loadouts, muzzle alignment, clearance and shot outcomes.
4. **Rendering.** Compare frame times and draw calls with the baseline at
   the turntable and in a populated encounter. Repeat model changes and
   scene exits to check resource cleanup.

### 15.10 verification record

- **15.10.1–2 verified.** The reference captures use the production models in a
  fixed orthographic review scene. Viper and Horizon set the proportions for
  both classes. Standard receiver widths went from 84 to 61 mm for sidearms
  and 84 to 68 mm for longarms. Nova, Cerberus and Vulcan retain wider
  chambers at 84 mm, down from 105 mm. Nova keeps extra clearance for its coils.
- **15.10.3–4 verified.** Compare the [solid side profiles](../verification/milestone-15/equipment-profiles.jpg)
  with the matched three-quarter, muzzle and rear views above. The
  [geometry tests](../../tests/weaponEquipment.test.ts) check the grip origin,
  connected assemblies and barrel endpoints against all eleven weapon definitions.
- **15.10.5–6 verified.** The Viper carrier spans 148 mm across the closed
  jaws and backing. The Horizon mount spans 152 mm. Outlaw needs a wider
  199 mm carrier for its cylinder. The [carrier comparison](../verification/milestone-15/equipment-mounts.jpg)
  shows the seated weapon and the open clamp after drawing. The tests cover
  hinge contact and the order of release, transfer and locking.
- **15.10.7–8 verified.** Inspect the [turntable view](../verification/milestone-15/equipment-inspection.jpg)
  for surface finishes, hardware and markings. The recording uses shared
  arsenal timing with partially depleted cells. A separate browser check
  exercised empty gauges, interrupted reloads and reseating on all eleven
  receivers with reduced motion on and off. Nova’s rings compress around the
  fixed chamber during charge and stay still with reduced motion.
- **15.10.9 verified.** The [combat recording](../verification/milestone-15/equipment-combat.mp4)
  samples the production rigs and handling at 24 fps with staged strides,
  slope changes and aim. Each rig drew, fired, interrupted a reload, switched
  to the other slot and back, completed a reload and stowed the weapon.
  Sidearms now swing outboard throughout the half-turn. Cancelling a reload
  starts from the held pose. Selecting the original gun again reverses its
  transfer in place. The [rig tests](../../tests/weaponRig.test.ts) also cover
  the raven’s takeoff, attack and landing with all eleven weapons.
- **15.10.10 verified.** The [matched pad test](../../tests/groundCombat.test.ts)
  placed the same target beside the lift on the Port Helios and Ground Combat
  decks. Both shoulders matched on muzzle position, hit, damage, ammunition
  and obstruction for all eleven models. [Main](../verification/milestone-15/equipment-main.json)
  passed switching, firing, reload and resume. The [day and night range](../verification/milestone-15/equipment-range.json)
  recorded hits with every model. [Mission 01](../verification/milestone-15/equipment-chapter.json)
  reached blackout on the reduced-motion skip route.
  A two-client loopback hangar session exercised reconnect and switching.
  The [observer review](../verification/milestone-15/equipment-observer.jpg)
  replayed 80 received samples through RemoteWalkers with a close camera.
  It covers Viper, Horizon, Lancer, Nova and Wasp.

The [fit matrix](../verification/milestone-15/equipment-fit.csv) lists video
start frames and measurements per pairing. Across 2,137 frames, the largest
distance between the measured palm and grip was 8.91 mm. Jaw and beak contact
and the fully seated mounts matched within 0.01 mm. The turn column records
the largest rotation of either carried weapon between adjacent frames.

A separate traversal review used 76 poses per pairing from the east course,
including slithering, a doorway, a beam, ramps and broken paving.
The [course tests](../../tests/animalTraversal.test.ts) vary headroom for
each animal. The pilot used the regular 1.75 m beam. We sampled equipment
vertices against the jambs, underside and walking surfaces. The smallest
side clearance was 345 mm, overhead clearance 90 mm and ramp or paving
clearance 32 mm. Checking the forward lip of extended cells raised the
crocodile’s Wasp from 8 mm inside the ramp to 40 mm clear. The measurements
apply to sampled poses.

The fixed review scene gave the following Chrome WebGL counts with the same
camera and framing before and after the change. More triangles go into the
bevels and mechanisms. Batching keeps each rigid assembly together.

| Ready pose              | Draw calls before → after | Triangles before → after |
| ----------------------- | ------------------------: | -----------------------: |
| Viper                   |                     6 → 6 |              450 → 1,542 |
| Horizon                 |                     8 → 7 |              550 → 2,714 |
| Pilot with Horizon      |                   26 → 19 |          21,686 → 26,314 |
| Eight rigs with Horizon |                 240 → 170 |        260,602 → 308,624 |

Five cycles through all eleven weapons returned to 184 geometries and 26
textures each time in the eight-rig scene at 1200 × 1200.
[Chrome measurements](../verification/milestone-15/equipment-integration.json)
on Metal at 1366 × 768 and DPR 1 used two 72-frame samples per scene and
version. To isolate model cost, the comparison used the previous receiver
and armory display on the same current rigs and mounts. Median frame
interval was 16.7 ms throughout. At the turntable, median draw counts
went from 93–94 to 91–94. With five Firefight opponents, they went from
148–149 to 144. Both exits returned to zero canvases and workers.
These short local runs do not establish a performance budget on other hardware.

The production build and 527 focused checks passed. The wider run passed
991 of 1,003 checks. Seven ship foothold checks and five Tern boarding
distance checks failed outside the equipment review.

## Integration with existing milestones

[Milestone 13](milestone-13.md) provides movement, terrain collision, boarding and
pilot health. Milestone 15 owns the shared ground combat mechanics.
[15.9](#159--ground-pve-and-enemy-ai) covers individual perception, patrols,
navigation and cover use. Coordinated squad behavior remains deferred.

[Mission 01](milestone-14.8.md#shared-simulation-integration) supplies the cast,
ambushes and escape choreography. Replace its prototype combat logic as the shared
mechanics become available.

Verify combat in Main and repeat the same inputs in Mission 01 using the
[shared simulation checks](milestone-14.md#shared-simulation-integration).
