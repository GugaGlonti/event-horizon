# Milestone 13 — Characters & On-Foot Exploration

**In progress.** The development launcher includes the [crew study](#stage-1-review),
[walking courses](#stage-2-review), [P-8 boarding](#stage-3-review),
[the first full hangar visit](#stage-4-review),
[pilot fitting, station rooms and Pelagos walks](#stage-5-review) and
[zero-gravity practice](#zero-gravity-practice).
In offline Main, [leave any of the 12 fleet ships](#phase-4-fleet-boarding) on dry terrain or
[customize the pilot and walk at four ports](../flight-manual.md#walking-at-a-port).
The [port directory](#stage-7-review) offers local walking directions. Cross the apron to [two clinics and a relay workshop](#stage-8-review).

[Meet the residents](#resident-routines) on station decks and settlement streets.

Land the Peregrine in Survey Hangar 1. See the pilot unstrap, step down onto the deck and
look up at the hull. Walk past Socket's workbench to Pip, who has a question about a crate.
Run a maintenance check, climb back into the same ship and fly out. The player should be able
to turn around at any point and recognize where they have just been.

[First playable flight](#first-playable-flight) · [Implementation phases](#implementation-phases) · [Simulation and ownership](#simulation-and-ownership) · [Test Realm](#character--interior-laboratory) · [Release criteria](#release-criteria)

See [running and jumping](#running-and-jumping), the [dogs and animation study](#stage-10-review) and the [earlier performance comparison](#stage-9-review).

## Stage 1 review

Open [Characters & Interiors](../playtesting/README.md#character-and-interior-testing) in the
development build. The inspection stage and solo flight starts are separate fixtures.
The first four-legged pilot now also appears during supported offline Main visits.

![Standing lineup with Pip, the flight pilot and Socket](../verification/milestone-13/lineup.webp)

### Anatomy and silhouette study

**Use each species' natural anatomy across the entire cast. No humanoid animal bodies.**
Dogs and cats move on four paws. Birds keep wings, talons and a natural perch. Follow the
specific anatomy and gait of each primate, bear or reptile. Fit harnesses, seats, controls
and workspaces to the animal. Use gaze, ears, tails, beaks, posture and voice for expression.

| Pip                                                                                                                                         | Prototype pilot                                                                | Socket                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Pip](../verification/milestone-13/Pip.webp)                                                                                               | ![Pilot](../verification/milestone-13/Flight.webp)                             | ![Socket](../verification/milestone-13/Socket.webp)                                                                                                            |
| The [Chihuahua courier](../../public/assets/characters/dogs/pip/portrait.webp) has tall ears, a curved tail, plum saddlebags and a headset. | A border collie with a white blaze, teal harness and a long white-tipped tail. | The [wire fox terrier mechanic](../../public/assets/characters/dogs/socket/portrait.webp) has a wiry muzzle, an upright tail, orange tool pouches and goggles. |
| [Pip in profile](../verification/milestone-13/profile-Pip.webp)                                                                             | [Pilot in profile](../verification/milestone-13/profile.webp)                  | [Socket in profile](../verification/milestone-13/profile-Socket.webp)                                                                                          |

Compare the [daylight motion study](../verification/milestone-13/Daylight-Profile.webp) and
[night lineup](../verification/milestone-13/Night-Lineup.webp). The lighting presets are studio
approximations. Existing radio portraits and expressions are unchanged.

Each original [Blender rig](../../assets-source/crew.py) had 30 bones including Seat, Head, Gaze,
ForePawL/R, HindPawL/R and three tail segments. The 17 prototype clips include a four-beat
walk, diagonal trot, seated flight pose and the five speech moods. Front elbows bend back,
hind knees bend forward and the hocks sit above the pads. Blender bakes joint rotations from
paw targets. In-place cycles still need ground adaptation and artistic review. The pilot
design is provisional. No wardrobe choices or career changes persist.

### P-8 fit findings

The [cutaway](../verification/milestone-13/Hangar-Cockpit.webp) aligns the seated dog's hip
anchor to `AP_cockpit_seat` at [0, 0.39, −1.22] m. The stage casts vertical rays over the
posed head and ears at their actual horizontal positions. All three clear the original roof
in the Controls pose. The [paw control mockup](../verification/milestone-13/canopy-Flight.webp)
locates two pressure pads under the forepaws. Heights are relative to the ship origin.

| Actor  | Standing | Minimum headroom | Pad height | Vertices | Triangles |
| ------ | -------- | ---------------- | ---------- | -------- | --------- |
| Pip    | 0.582 m  | 0.220 m          | 0.417 m    | 11,338   | 19,264    |
| Pilot  | 0.825 m  | 0.042 m          | 0.434 m    | 10,688   | 18,144    |
| Socket | 0.693 m  | 0.148 m          | 0.426 m    | 12,684   | 21,504    |

The [berth study](../verification/milestone-13/deck.webp) uses the station collision floor at
Y = −40 m and ship origin at −34 m. All three deployed gear undersides reach about −1.397 m
in ship space. A **4.603 m gap** remains. The [support platform](../verification/milestone-13/support.webp)
shows the required elevation. Neither mockup changes flight, collision or station geometry.
The bench top sits at 0.38 m and a low door switch at 0.33 m. There is no authored ramp
or working paw control on this hull. Check tail clearance, seat padding, the full head motion
envelope and a four-paw route from the gear to the walkway before accepting boarding.

### Checks and limits

Blender 5.3.1, Node 22.20.0 and the Three r182 decoder were used for this review.
`npm run assets:characters` and `npm run assets:validate` checked the portrait roster and
40 production assets. Each character has a glTF non-root skin warning. Its parent transforms
are identity. The decoder tests exercise binding, animated bounds, independent cloned poses,
gear and canopy samples. The browser replay used Chrome on Apple M2 Pro with ANGLE Metal
at 1366 × 768 and 980 × 600, DPR 1. The ordinary `npm run assets:benchmark` showroom check
at 1440 × 900, DPR 1 recorded one draw per isolated actor and 3.3–6.3 ms decode times.
These are short single-actor samples. See the [hangar flight](#stage-4-verification-and-limits)
and [excursion profiles](#stage-5-frame-pacing) for later runs.

## Stage 2 review

Choose a dog in **Characters & Interiors** and enter **Collision course** or **Moving station**.
Use **WASD** to walk, **Shift** to run, **Space** to jump, the arrow keys to orbit and pitch, **C** to recenter
and **Esc** to pause or resume. [Replay instructions](../playtesting/README.md#character-and-interior-testing)

![Pilot approaching the stair lane, steep face and ramp](../verification/milestone-13/course.webp)

The [pilot on the steps](../verification/milestone-13/course-stairs.webp) and
[Pip on the rotating deck](../verification/milestone-13/moving-station.webp) use the Stage 1
rigs. Each dog's overlapping capsules cover the muzzle, head, shoulders, torso and haunches.
Four paw probes check support through turns. The controller checks overhead and forward
clearance before accepting a step and limits sliding and recovery to four contacts per tick.
The maximum step is 130 mm for the pilot, scaled with the dog's leg length. All three can
climb the six 75 mm steps and cross the 55 mm sill. Only Pip fits the 620 mm hatch.
The 30° slope limit allows the blue ramp. The amber ramp rejects uphill movement and
allows controlled downhill travel. A missing support or excessive drop blocks movement.

The pilot walks at 0.96 m/s and runs at 4.2 m/s. Strides scale with the rig. The mixer
uses distance along the deck, with separate idle, turn and stop poses. A two-link leg solve
adjusts the authored paw strokes to the surface. The follow camera keeps its compass
bearing while clearing crates and lintels. Reduced motion suppresses decorative idle
movement. There is no camera bob or speed-based zoom.

### Stage 2 verification and limits

- [Controller tests](../../tests/walking.test.ts) replayed the same 720 simulation ticks
  under 30, 60 and 144 fps schedules with identical sampled trajectories. All three dogs
  climbed, reversed at the crate and descended. Corner sweeps stayed outside both walls
  within 0.001 mm in the tested turn. Failed steps did not accumulate height.
- In 72,000 idle ticks on a deck translating at 1.6 m/s and turning at 0.26 rad/s, local
  displacement was zero. Maximum world-to-local round-trip error was below 1.2 × 10⁻¹³ m.
  The camera and lights use the same rebased frame. [Skin tests](../../tests/characterLab.test.ts)
  sampled support and swing in the production rigs during acceleration, travel and stopping.
- The Chrome `characters` replay at 1366 × 768 and 980 × 600, DPR 1, exercised the pilot's
  stairs and threshold, crate camera, pause, simulated blur and reset, then Pip's moving
  start through a 1,024 m grid change. All flight fixtures remained separate.
- These tests use an authored laboratory deck. Tail and harness details have no separate
  collision volumes. Paw adjustment is reach-limited and individual toe clearance at every
  stair edge is unverified. The controller has no airborne or planetary mode. No walking
  state enters Main or multiplayer.

## Stage 3 review

Select **Landed P-8** in **Characters & Interiors**. Press **F** to leave the cockpit.
The canopy opens and the pilot jumps down via the wing. Use **WASD** to walk, **Shift**
to run, **Space** to jump, the arrows to orbit and **C** to recenter. Press **F** near
the ship to return. **O** operates a test gate. [Replay instructions](../playtesting/README.md#character-and-interior-testing)

These earlier Stage 3 captures show the retired lift.

![Pilot crossing from the P-8 to the lift](../verification/milestone-13/bridge.webp)

[Blocked bridge](../verification/milestone-13/blocked.webp) · [Lift descent](../verification/milestone-13/lift.webp) · [Deck marker](../verification/milestone-13/deck-pilot.webp) · [Return to the cockpit](../verification/milestone-13/boarding.webp)

| Hull and site                                    | Support through Stage 8                                              |
| ------------------------------------------------ | -------------------------------------------------------------------- |
| Owned P-8, Solara Orbital, Survey Hangar 1       | Solo Main and lab. Walk, talk, service, resume, reboard and take off |
| Owned P-8, Port Helios, pads 1–3                 | Solo Main. Walk, talk to Pip, resume, return and take off            |
| Owned P-8, Pelagos Haven, pads 1–2               | Solo Main. Clinic and supply desk, resume and return to flight       |
| Owned P-8, Rime Survey, pads 1–2                 | Solo Main. Relay desk and Socket, resume and return to flight        |
| Lab P-8, Haven, Rime and Helios emergency, pad 1 | Public rooms and local lighting drill. No saved visit                |
| Lab P-8, Port Helios pad 2, day or night start   | Lounge and public apron. No saved visit                              |
| Lab P-8, Silver Run field start                  | Dry bank, reboard and take off. No saved visit                       |
| Other sites and hulls at Stage 8, multiplayer    | Existing flight controls only                                        |

The 17 m square service deck bridges the measured 4.603 m gap under the three gear shoes.
It uses the original port pose, with no change to the ship's flight sphere or landing height.
The [access route](../../src/engine/characters/peregrineBoarding.ts) takes 7.8 seconds
each way. The controller checks the route before starting and sweeps the body on every
fixed tick. A new obstacle holds the pilot at the last clear pose. The same pilot rig rides
the seat, crosses the sill and walks on the deck. Separate pedestrian boxes cover the gear,
hull, wings and rails. Flight control returns only after the canopy closes.

**Resume parked visit** reads one disposable save in the same browser tab. It carries the
fleet, active hull, site, exact port and last stable pose. Leaving the seat saves a seated
endpoint until all four paws reach the deck. Boarding saves the original deck pose until the
pilot is secured. A fresh landing replaces the visit and takeoff clears it. An unsafe foot
position returns the pilot to the parked seat. Ship loss requires insurance recovery.

### Stage 3 verification and limits

- [Boarding tests](../../tests/boarding.test.ts) cover ten round trips, obstructions in both
  directions, struts, under-wing clearance, command blocking, pause, map use, disabled
  storage, retained refuelling charges, reloading during both transitions and after loss.
  The tests inject rig failure and hull destruction during exit, walking and entry.
- Chrome 159 on Apple M2 Pro with ANGLE Metal exercised reversal, pause, reload, camera
  restoration and takeoff. In separate runs, aborting the pilot and P-8 downloads individually
  left the ship landed with one lease. **G** retried each download successfully.
- The `characters` replay at 1366 × 768 and 980 × 600, DPR 1, passed 19 checks with
  `BOARDING_CYCLES=10`. After the chase-camera round trip and reload, each of ten additional
  cockpit cycles kept the same hull, fuel, ship ID and lease. At 1366 × 768 each sample
  taken half a second after reaching the marker reported 101 draws, 76,372 triangles,
  231 geometries and 30 textures. These are point samples. They do not measure peak
  allocations or frame pacing.
- In the Worn P-8 start, the pilot [walked under the wing](../verification/milestone-13/under-wing.webp),
  returned to the marker and boarded. Five returns to the launcher each left zero canvases,
  zero page workers and no laboratory status hook. All five resumes rebuilt a single lease.
- Node 22.20.0 ran `npm run check` (1,248 tests), `npm run test:integration` (16 tests),
  `npm run assets:characters` and `npm run assets:validate`. The production browser replay
  showed only Main. Emulated phone and tablet clients loaded the desktop notice without
  flight resources.
- These checks started at the berth. They did not cover the flight in or the workshop.

## Stage 4 review

Open **Characters & Interiors → Hangar approach**. Open the map with **M**, select
**Solara Orbital** and choose **GO**. Once landed in Survey Hangar 1, press **F** to exit.
Follow the green lane to the crate, workbench and terminal. **E** uses the displayed
action. **Esc** ends a conversation or closes the terminal. Take the lane back to the
ship, press **F** to board and **Tab** to take off.

![Socket talks to the pilot beside the workbench with Pip by the crate](../verification/milestone-13/workshop-socket.webp)

[Deck and lane](../verification/milestone-13/workshop-deck.webp) · [Under the wing](../verification/milestone-13/workshop-under-wing.webp) · [Pip’s crate](../verification/milestone-13/workshop-pip.webp) · [Maintenance quote](../verification/milestone-13/workshop-terminal.webp) · [Paid repair](../verification/milestone-13/workshop-receipt.webp)

The pilot, Pip and Socket use their original four-legged rigs. Each resident has a work
position, glances toward the approaching pilot and responds in person. The pilot turns
in place during the exchange. Questions are optional and have no campaign or credit effect.
The terminal is available independently. Only the active deployed ship in the occupied
Survey Hangar 1 berth can be serviced from the workshop.

### Stage 4 verification and limits

- The [hangar replay](../playtesting/README.md#character-and-interior-testing) exercised
  Chrome at 1366 × 768 and 980 × 600, DPR 1. Starting with **Worn P-8**, the terminal
  quoted 694 CR for hull and fittings and 75 CR for fuel. Confirming repair raised the hull
  from 48% to 100%, left fuel at 40% and reduced credits from 250,000 to 249,306 with one
  ledger entry. A same-tab reload restored the pilot by the terminal with the repair intact.
- From the outside start the replay requested ordinary docking, walked under the wing,
  spoke to both dogs, inspected the terminal and boarded the same ship. The original
  canvas stayed mounted. The berth stayed occupied through takeoff and released when
  the departure cleared. Both runs left Main storage unchanged.
- [Selection tests](../../tests/workshop.test.ts) exercise competing targets, camera
  tolerance, occlusion and invalid placement. [Visit tests](../../tests/boarding.test.ts)
  cover focus cancellation, duplicate and stale confirmations, insufficient funds, a
  lost lease, destruction, refuelling and saved service results.
- For a separate frame pacing run, use
  `HANGAR_PROFILE=1 npm run verify:realms -- http://127.0.0.1:43170 hangar test-results/hangar-profile`.
  Headless Chrome 159 on Apple M2 Pro, High, 1920 × 1080 CSS at DPR 1.5, recorded 60
  foreground seconds from the settled seat through the visit and departure. Batching
  the deck and access hardware reduced peak draws from 244 to 179 on this route. The
  final sample recorded 3,566 frames at 59.42 fps, p50/p95/p99 of 16.7/17.3/20.7 ms,
  31 frames over 33.4 ms and a peak of 218,694 triangles. This warm development run
  excludes approach, cold loading, screenshots and GPU timer queries. It measures one
  two-resident site on one machine.
- Stage 4 covered one solo development site with two dogs at fixed stations. Stage 5
  extends that visit. The full set of animated tail and ear clearances remains unverified.

## Stage 5 review

Open **Characters & Interiors → Customize pilot**. Pick a coat, markings, ears, harness,
insignia and optional flight cap. Compare the [standing dog](../verification/milestone-13/excursion-fitting.webp)
and [seated fit](../verification/milestone-13/excursion-seat.webp) before saving. The same
four-legged pilot rides in the P-8 and walks out. The fitting survives reload in this tab.
Pip, Socket and the radio portrait keep their own identities.

![Cinnamon pilot in a cobalt harness beside Silver Run](../verification/milestone-13/excursion-river.webp)

Try these solo starts. Press **F** to exit or board,
**E** to open a door and **Tab** to take off.

- **Crowded room** adds a porter and five visitors to Pip and Socket. Socket walks
  between work positions and stops for conversation. The porter yields at the
  [pressure door](../verification/milestone-13/excursion-crowded-room-door.webp).
  Cross to the [observation lounge](../verification/milestone-13/excursion-crowded-room-lounge.webp)
  and [turn toward the windows](../verification/milestone-13/excursion-outlook.webp).
- **Pelagos field** starts on a measured Silver Run bank. Walk downhill to the
  [water stop](../verification/milestone-13/excursion-water-stop.webp). The 52 × 32 m
  grid samples the shared terrain every metre. A wet corner, slope over 30° or missing
  support blocks movement. The ship stays on its rotating surface anchor.
- **Port Helios** reuses the corridor and lounge at pad 2. Follow the ramp to the marked
  public apron by [day](../verification/milestone-13/excursion-helios-apron.webp) or
  [night](../verification/milestone-13/excursion-helios-night.webp). The walkway clears
  the painted pad guides and leaves the city plan intact.

### Stage 5 verification and limits

- The [excursions replay](../playtesting/README.md#pilot-fitting-and-excursions) in Chrome
  at 1366 × 768, DPR 1, saved and reloaded a fitting, stopped before water, waited in
  an open door, reopened it from the far side and returned to the cockpit. All four
  landed starts reboarded and took off. Main storage stayed unchanged. The earlier
  `characters` and `hangar` replays also passed.
- [Production rig tests](../../tests/characterLab.test.ts) checked both ear shapes and
  the cap against the P-8 canopy with over 2 cm of clearance in the seated pose.
  [Excursion tests](../../tests/excursions.test.ts) cover lost support, unsafe exits,
  door reversal, crew schedules and invalid fittings.
- At Stage 5 the lab covered one pilot body and the P-8. Only Survey Hangar 1
  resumed a parked visit. The two connected rooms stayed resident. The lounge counter was
  scenery. Residents follow assigned lanes. The public apron and bank are bounded
  walks. Free landings, city streets, campaign sites, emergency power, room streaming,
  general pedestrian routing and offline Main integration were unverified at that stage.

### Stage 5 frame pacing

These are separate development runs on an Apple M2 Pro, headless Chrome 159, High,
1920 × 1080 CSS at DPR 1.5. Each recorded 60 foreground seconds after five seconds
at the parked seat. The runs include exit, walking, return and flight after takeoff.
They exclude cold launch, screenshots and GPU timer queries. Crowded room starts
and ends in cockpit view. Silver Run uses chase. The table covers the whole route.

| Start         | Frames |   FPS | p50 / p95 / p99 (ms) | Frames over 33.4 ms | Peak draws | Peak triangles | Peak planetary estimate |
| ------------- | -----: | ----: | -------------------- | ------------------: | ---------: | -------------: | ----------------------: |
| Crowded room  |  3,547 | 59.10 | 16.7 / 18.2 / 24.6   |                  31 |        223 |        328,546 |               17.67 MiB |
| Pelagos field |  2,416 | 40.26 | 19.7 / 54.0 / 70.3   |                 430 |        148 |        348,630 |               16.81 MiB |

The crowded route exceeded the 180-draw flight reference by 43 draws. The last sample
after departure still showed 221 draws. Silver Run came within 1,370 triangles of the
350k reference and had frequent long frames. Both remained under the 32 MiB planetary
estimate. The benchmark does not count missed terrain tiles, skinned vertices or retained
actor memory. Repeat with matched cameras and a flight-only baseline before attributing
cost to the population. Keep the eight-resident ceiling until that comparison.

Separate 1366 × 768, DPR 1 screenshot runs sampled 53 draws and 124,980 triangles in
the lounge, then 217 draws and 319,546 triangles in the cockpit after departure. The
terrain patch count rose from 6 to 129. Silver Run recorded 112 draws and 272,133
triangles at the water stop and 135 draws and 298,982 triangles after departure.
The `stops` list in `excursions.json` records these individual samples. Use the
capture-free 60-second runs for frame pacing.

## Stage 6 review

### Offline Main

Use **Esc → Operations → Pilot → Customize pilot** to [preview a fitting](../verification/milestone-13/solo-fit.webp).
Your dog and the radio portrait have independent settings. Follow the
[flight manual](../flight-manual.md#walking-at-a-port) to land in Survey Hangar 1
or at Port Helios. Press **F** when the berth settles. Return to the P-8 and press
**F** again to board.

![Pilot back in the Port Helios lounge after reloading the offline fleet](../verification/milestone-13/solo-resumed.webp)

- The **production build** replay started a fresh Main career in headless Chrome 159.
  It saved the fitting, chose Solara Orbital on the map and reached Survey Hangar 1.
  It [exited the P-8](../verification/milestone-13/solo-on-foot.webp), checked that
  multiplayer was unavailable, reloaded on foot, boarded the same ship and took off.
- In the **development build**, the Main replay chose Port Helios through the chart.
  Autopilot assigned pad 3. The pilot walked through the pressure door, [spoke to
  Pip](../verification/milestone-13/solo-pip.webp), reloaded in the lounge, reopened
  the door, boarded and departed. The three pad positions share an orientation and
  are 100 m apart. [Session tests](../../tests/offlineWalking.test.ts) restored each
  pad against its own rotating lease. The browser did not force a pad assignment.
- The lab, local fleet and network fleet stay separate. Legacy offline profiles
  receive the standard fitting. Storage failure leaves the current session playable.
  A stale or obstructed foot position falls back to the parked seat. The local
  record contains the fitting, ship ID, port, stable endpoint and normal fleet
  ledger. The existing Main insurance and transaction paths still apply.

### Gravity and pressure

Choose **Characters & Interiors → Sealed chamber** in development. **H** checks the
interlock. **T** now runs this timed test from inside the blue ring. A half-second
pulse lifts the dog clear of the translating and rotating deck. **E** starts early
recovery. Otherwise recovery starts 2.85 seconds after release. For manual control,
start [zero-gravity practice](#zero-gravity-practice) with **E** from the deck.
The field brakes relative to the deck before accepting paw contact.

![Four-legged pilot coasting in the sealed chamber](../verification/milestone-13/solo-coast.webp)

[Simulation tests](../../tests/gravityChamber.test.ts) compare world position,
orientation and velocity at release, check unpowered drift through a render-origin
crossing and reject fast or out-of-zone releases. The browser paused in drift,
reversed, regained support and reset midair at 980 × 600. At this stage the tether was a preview. The
[sealed chamber drills](#sealed-chamber-drills) now include a working winch.

### Verification and remaining work

- [Replay commands](../playtesting/README.md#offline-main-and-the-sealed-chamber).
  The full check passed 1,272 tests and the production build. Asset validation
  covered 36 portrait profiles and 40 production models. The existing glTF skin
  and texture warnings remain. Phone and tablet emulation loaded the desktop
  notice before flight code or GLBs.
- The cap remains eight residents plus one pilot. With two connected rooms, the
  full orbital setup has nine mixers and 98,838 skinned vertices from the production
  catalogue. This counts seven pilot bodies, Pip and Socket, once per actor.
  The Silver Run setup has one mixer and 10,688 skinned vertices.
- With Node 22.20, all 16 integration tests passed. The production asset benchmark
  loaded all 40 models at 1440 × 900, DPR 1 in Chrome 159 on Apple M2 Pro (Metal).
  It recorded no browser console messages.
- Ten consecutive boarding cycles in the development lab returned to the lift with
  73 draws, 121,554 triangles, 172 geometries and 42 textures each time.
  Five switches between Crowded room and Flight Range removed the flight canvas and
  left zero workers after each exit. Fresh crowded visits reported 145–155
  geometries and 43 textures. These samples do not measure retained heap.
- The lab forced a WebGL context loss on foot. After returning to the launcher,
  **Resume parked visit** restored walking. Three.js warned about the lost context
  during disposal.
- Keep the roadmap open for general room streaming, campaign routes, emergency
  layouts, additional hulls, unrestricted terrain, and broader performance and
  recovery checks. Silver Run and the chamber remain development fixtures.

### Stage 6 frame pacing

The [excursion replay](../playtesting/README.md#character-and-interior-testing) repeated
the two Stage 5 routes on the same M2 Pro, Chrome 159 (headless, ANGLE Metal), High,
1920 × 1080 CSS at DPR 1.5. Each sample spans 60 foreground seconds after a five-second
settling period. No captures or GPU timers ran during measurement.

| Start         | Frames |   FPS | p50 / p95 / p99 (ms) | Worst (ms) | Frames over 33.4 ms | Peak draws | Peak triangles | Peak planetary estimate |
| ------------- | -----: | ----: | -------------------- | ---------: | ------------------: | ---------: | -------------: | ----------------------: |
| Crowded room  |  3,559 | 59.30 | 16.7 / 17.4 / 21.0   |       66.1 |                  34 |        177 |        316,304 |               16.88 MiB |
| Pelagos field |  3,422 | 57.02 | 16.7 / 20.7 / 33.8   |      155.4 |                  36 |        148 |        349,226 |               16.81 MiB |

- Crowded room peaked at 223 draws in Stage 5. Batching the cockpit ribs and bars
  and adjusting orbital terrain detail brought that to 183. Batching the matching
  instrument panels and housings brought the repeat to 177, ending at 168. In
  cockpit view the High terrain budget tapers from 150 leaves to 90 between 8 and
  16 km above the reference radius. Lower altitudes, walking and chase retain
  their usual budgets. Distant character animation updates at most eight times per
  second. The closed pressure door hides visitors behind it.
- Both routes stayed within the 180-draw, 350k-triangle and 32 MiB references in
  these runs. Silver Run had only 774 triangles to spare and a 155.4 ms stall.
  Up to ten requested scenery tiles were pending at once there and zero on the
  orbital route. Neither reported worker failures. Terrain coverage gaps and the
  exact transition responsible for the worst interval were not measured.
- These samples mix boarding, walking and flight. Departure timing and terrain
  residency vary. A matched flight-only run and isolated actor counts are still
  needed to measure the cost of the crew. Keep the current room and population caps.

## Stage 7 review

### Port directory

Walk through the pressure door to the observation lounge. Follow the short amber
lane to the middle screen beneath **DIRECTORY**. Press **C** after walking towards
it, then **E** to open the directory. **Tab** previews each route. **Enter** selects
it. The arrow at upper right points to the next turn.
[Controls and reload behavior](../flight-manual.md#port-directory)

![Port Helios directory with the path to Pip highlighted](../verification/milestone-13/directory-helios.webp)

| Site                                                                   | Directory choices                   | Walkable approach                                              |
| ---------------------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| [Survey Hangar 1](../verification/milestone-13/directory-orbital.webp) | Pip, Socket, maintenance, Gate 01   | Follow the service aisle or take the east lifts to the lounge. |
| Port Helios, pads 1–3                                                  | Pip, clinic, lighting, public apron | Find Pip on pad 2 or take the gallery to the terminal.         |

### Interaction checks

- The counter uses the [shared selection rules](../../src/engine/characters/surveyWorkshop.ts).
  A choice requires the same open panel, lease, ship, range and clear line of sight.
  The latest action identifies the berth, actor, ship and target. A sequence number
  orders results within one visit. Selecting a route leaves the fleet balance alone.
  Arrival still requires a separate **E** to talk, inspect, open or board.
- [Controller tests](../../tests/portDirectory.test.ts) follow the directory
  [routes](../../src/engine/characters/portDirectory.ts) on the collision deck
  alongside the residents. [Offline tests](../../tests/offlineWalking.test.ts)
  cover stale and repeated selections, rapid reopen, loss of reach, save migration
  and a destination from another site. Only a valid destination survives reload.
  The panel and any outstanding confirmations close.
- The [directory replay](../playtesting/README.md#port-directory) used the crowded
  orbital and daylight Helios starts. It navigated by keyboard, reopened the panel,
  selected maintenance at 980 × 600, reloaded in the lounge and reached the
  terminal. On Helios pad 2 it selected Pip and spoke to him. Both pilots returned
  to the same P-8 and took off. These starts use the development lab.
- The first replay found that pressing **E** immediately after dismissing a panel
  could issue an out-of-range boarding request. The input handler now refreshes a
  cleared selection and requires actual lift proximity before requesting boarding.

### Browser and build checks

- The [offline Main replay](../playtesting/README.md#offline-main-and-the-sealed-chamber)
  started from a fresh career at 1366 × 768 in Chrome 159. The chart approach
  assigned Helios pad 3. The pilot selected Pip at the directory, spoke to him,
  reloaded in the lounge with the same destination,
  boarded and took off. A separate orbital Main run landed in Survey Hangar 1,
  reloaded on foot and returned to flight. Both used the development build.
- In the lab, the open directory sampled 60 draws and 161,556 triangles at the
  orbital counter (980 × 600) and 104 draws and 173,076 triangles on Helios
  (1366 × 768). These are single screenshot samples at DPR 1 on an Apple M2 Pro.
  The two directory routes and two Main runs reported no browser errors or warnings.
- The hangar regression confirmed one 694 CR repair charge on the worn P-8 and
  restored the hull, balance and ledger after reload. The uninterrupted approach
  also reached both speakers and the terminal. Both departures released the berth.
- `npm run check` passed lint, 1,282 tests across 79 files, type checking and
  the production build. Vite still warns about large chunks.

### Remaining scope

The guide points along authored lanes. It does not steer around a passing visitor.
At Stage 7 only Helios and Solara Orbital had physical destinations. Stage 8 adds
Haven and Rime. Other hulls, campaign actions, additional rooms, emergency
layouts and multiplayer walking remain outside this stage. The Stage 6 performance
figures predate the directory. Matched flight-only and population measurements remain open.

## Stage 8 review

### Surface destinations

The starter P-8 supports walking at seven surface pads and Survey Hangar 1 in
offline Main. Open the pressure door, cross the lounge and use the directory
to select a destination. Descend the amber ramp. The outer door opens automatically.
Use **E** to interact and **F** near the ship to board.
See the [flight manual](../flight-manual.md#walking-at-a-port).

| Destination            | Straight ahead                                                   | Left as you enter                                                           |
| ---------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Pelagos Haven · Solara | [Clinic reception](../verification/milestone-13/haven-desk.webp) | Supply dispatch                                                             |
| Rime Survey · Vesper   | [Survey relay](../verification/milestone-13/rime-resume.webp)    | [Socket at work](../verification/milestone-13/rime-socket.webp)             |
| Port Helios · Solara   | Clinic reception                                                 | [Emergency lighting panel](../verification/milestone-13/clinic-switch.webp) |

![Rime Survey workshop from the entrance](../verification/milestone-13/rime-workshop.webp)

### Door, crowd and lighting behavior

- Each [public wing](../../src/engine/characters/publicWing.ts) keeps its floor, walls
  and collision volumes in the parked frame. The shutter waits for the mounted interior
  and full clearance. It holds for a pilot standing in the opening. The return through
  the ramp releases the detailed signs, panels and private actor rigs behind the door.
- A worker crosses the entrance aisle and yields to the pilot. Blocked lounge visitors
  retreat toward their previous stop before trying the route again. The walking pilot
  retains manual control. Routes follow authored lanes and the existing population cap.
- The [reserve circuit](../verification/milestone-13/clinic-emergency.webp) changes
  the local apron and clinic. Exit strips remain visible. At the panel, restore normal
  lighting, return partway up the ramp and [revisit the clinic](../verification/milestone-13/clinic-restored.webp).
  The selection survives room retirement during a visit. Reloading the game resets it.
  City power and the flight approach lights remain independent.

### Verification

- `npm run check` passed lint, 1,300 tests in 80 files, type checking and the
  production build. The existing Vite chunk-size warning remains.
- [Room tests](../../tests/publicWing.test.ts) check the surface pads against
  the actual apron bounds, delayed readiness, safe passage and worker yielding.
  [Directory tests](../../tests/portDirectory.test.ts) walk all 17 available routes
  with the real character controller. [Offline tests](../../tests/offlineWalking.test.ts)
  cover restoration on both pads of each regional port, a mismatched system,
  loss of the berth and repeated use of the same lighting confirmation.
- Fresh offline Main pilots used the normal chart and autopilot to reach Haven pad 1
  and Rime pad 2, including the jump from Solara to Vesper. Each selected the
  destination in the lounge, reached the central desk, reloaded inside the room,
  returned to the parked ship and took off. These runs used the development build.
- Repeat Main flights passed at Survey Hangar 1 and Port Helios, including a
  conversation with Pip at Helios and a reload before boarding at both ports.
  The Helios replay now stops at the talk prompt because the distance from the
  ship depends on the path past the directory. Both earlier lab directory runs passed.
- The [lab flights](../playtesting/README.md#clinics-and-relay-workshop) started parked
  on pad 1. They reached both contacts, verified retirement and departed. The Helios
  run also switched the lighting and returned to the room. Final Rime and Helios
  screenshots sampled 76 draws / 120,048 triangles and 118 draws / 155,714 triangles
  respectively in headless Chrome 159 on Apple M2 Pro, 1366 × 768, DPR 1. These
  are individual frames. The visit still needs isolated frame pacing and heap runs.

The clinic, supply and relay displays are informational. They have no effect on story
progress or rewards. Only the apron rooms stream. The arrival deck and lounge stay
resident for the visit. Stage 8 did not cover other hulls, free surface walks or multiplayer walking.

## Stage 9 review

These captures, stride lengths and performance figures describe the earlier models.
See [Stage 10](#stage-10-review) for the current assets.

### The three dogs

[Watch the 14-second motion study](../verification/milestone-13/crew-motion.mp4).
It shows the production skins in the laboratory, including both gaits, sitting down,
standing up and expressions. Frames were sampled from the stage at fixed clip positions.
The walk and trot play slowly for inspection. The reel has no audio.

![Pip, the flight pilot and Socket on the inspection deck](../verification/milestone-13/crew-lineup.webp)

| Dog                                                      | Distinguishing details                                                | Vertices | Triangles | GLB bytes |
| -------------------------------------------------------- | --------------------------------------------------------------------- | -------: | --------: | --------: |
| [Pip](../verification/milestone-13/pip-happy.webp)       | Tall recessed ears, fine tail, headset and plum mailbags              |   11,020 |    17,920 |   727,876 |
| [Pilot](../verification/milestone-13/collie-rest.webp)   | Half-folded ear tips, blaze, layered ruff, plume and harness chevrons |   10,880 |    17,676 |   720,724 |
| [Socket](../verification/milestone-13/socket-laugh.webp) | Folded ears, wiry brows and beard, raised tail, goggles and tools     |   12,150 |    19,636 |   772,336 |

All three remain quadrupeds. The original, MIT-licensed [Blender recipe](../../assets-source/crew.py)
and [editable scenes](../../assets-source/editable/) use one painted skin per actor.
The shoulders, stifles, torso and tail blend across their joints. A chest joint carries
the harness during breathing. It leaves the paws planted. The tail curls alongside the
haunch during sit and control poses. The radio portraits are unchanged.

### Animation and checks

- In **Characters & Interiors**, select **Profile**, choose **Walk** or **Trot** and
  drag **Inspect pose**. Compare the [four-beat walk](../verification/milestone-13/collie-walk.webp)
  with the [diagonal trot](../verification/milestone-13/collie-trot.webp). Use **Play**
  to resume. Reduced motion starts paused.
- The pilot covers 0.48 m per walk cycle and 0.72 m per trot cycle. The controller uses
  actual distance travelled and scales both strides with the dog. The hips compress
  at touchdown. The wrist folds through the swing and straightens before contact.
  Turning in place lifts alternating paws. The head leads and the tail counterbalances.
- Each speaker has an individual rhythm, brow and ear motion. The mouth settles after
  one delivery. Asking a question starts the response on the visit clock.
- [Decoder tests](../../tests/characterLab.test.ts) exercise both support phases of
  all four paws on every rig. A one-frame lead-in initially caused 20.4 mm of pilot
  trot slip at the loop seam. Starting the strips at zero reduced the maximum measured
  displacement to 0.17 mm. The test allows 0.5 mm at pilot scale during constant-speed
  straight travel on a level deck. That tolerance does not cover turning or stairs.

### Performance

Chrome 159, headless ANGLE Metal, Apple M2 Pro, High, 1920 × 1080 CSS, DPR 1.5.
The [crew comparison](../playtesting/README.md#crew-performance) uses the same Solara
approach and flight camera. Each test settled for five seconds before 60 seconds
of foreground frames without screenshots or GPU timers. All four approach runs
include docking, an interval at the berth and departure. The separate excursion
runs start parked and use different cameras and routes.

| Run                         | Frames |   FPS | p50 / p95 / p99 ms | Worst ms | Over 33.4 ms | Peak draws | Peak triangles | Planetary MiB |
| --------------------------- | -----: | ----: | ------------------ | -------: | -----------: | ---------: | -------------: | ------------: |
| Flight only                 |  3,560 | 59.32 | 16.7 / 18.3 / 20.7 |     54.0 |           33 |        165 |        159,108 |         16.22 |
| Seated pilot                |  3,381 | 56.34 | 16.7 / 25.6 / 49.0 |     98.6 |           88 |        185 |        181,706 |         16.22 |
| Walking alone               |  3,557 | 59.27 | 16.7 / 17.5 / 33.7 |     62.0 |           37 |        185 |        180,502 |         16.22 |
| Walking with Pip and Socket |  3,548 | 59.12 | 16.7 / 18.1 / 38.5 |     58.9 |           38 |        189 |        218,102 |         16.22 |
| Crowded room                |  3,551 | 59.17 | 16.7 / 18.2 / 27.7 |     65.3 |           33 |        177 |        307,928 |         17.01 |
| Pelagos field               |  3,403 | 56.70 | 16.9 / 21.2 / 35.3 |    175.5 |           36 |        148 |        348,298 |         16.81 |

These initial runs exceeded the 180-draw reference on three approaches. The workshop
now draws six signs from a shared atlas. The moving door uses its own pair. Metal
panels and self-lit strips share one batch per moving assembly.

The repeat with both speakers peaked at **179 draws and 218,102 triangles**.
It recorded 3,557 frames at 59.27 FPS, 16.7 / 17.5 / 35.8 ms p50 / p95 / p99,
36 frames above 33.4 ms and a 60.3 ms worst frame. The pilot landed 15.6 seconds
into the run, walked the lane, boarded by 37.0 seconds and flew out at 41.0 seconds.
This repeat covered the highest draw count. The other rows above predate batching.

- Keep the current cap at eight residents plus one pilot. The orbital hangar and
  lounge together use at most nine character mixers and 99,330 skinned vertices
  including the seven pilot bodies. The pair run uses three mixers and 34,050
  vertices. The field uses one mixer and 10,880 vertices. These counts describe
  the resident models. Culled visitors can skip animation and drawing.
- Silver Run had ten pending scenery tiles at peak. The other samples had zero.
  There were no worker failures. The 175.5 ms surface stall warrants further
  investigation. These captures do not identify its cause, count actual terrain
  coverage gaps or time GPU uploads. The full crowd and surface runs were separate
  excursions, not the matched approach. Keep the 180 draws, 350k triangles and
  32 MiB planetary limits. The measurements apply to this machine and these routes.

### Visit and lifetime checks

- The [hangar replay](../playtesting/README.md#character-and-interior-testing)
  landed, reached [Pip](../verification/milestone-13/crew-worn-pip.webp),
  [Socket](../verification/milestone-13/crew-worn-socket.webp) and the terminal, then
  boarded and released the lease. The worn ship run restored one 694 CR transaction
  after reload. The Helios emergency replay verified the clinic, lighting change,
  room retirement, return and takeoff.
- The [lift](../verification/milestone-13/crew-worn-deck.webp) sample used 64 draws,
  118,476 triangles, 153 geometries and 36 textures on each of ten boarding cycles.
  The replay covered cockpit and chase, 980 × 600, focus loss and pose inspection.
  The production preview passed the orbital Main visit, reload and departure.
  Phone and tablet emulation loaded no flight bundles or GLBs.
- Five switches between Crowded room and Flight Range in default Vite mode left
  zero canvases and zero page workers after each exit. An active snapshot found
  12 skinned meshes and skeletons, including decoded originals, and ten mixers
  across the whole scene. After 1.2 seconds at the launcher and explicit collection,
  snapshots on exits one and five showed zero skinned meshes, skeletons or mixers.
  One renderer object remained on both exits. Used JS heap grew from 26.2 to 29.2 MiB.
  Backing storage grew by 76 bytes. This short run cannot establish long-term memory
  stability or GPU release. A separate forced context loss restored walking on
  relaunch. Three.js warned about the unavailable context-loss extension during teardown.
- Node 22.20.0 ran `npm run check` (1,303 tests in 80 files, lint and type-checked
  build), `npm run test:integration` (16 tests), `npm run assets:characters` (36
  profiles) and `npm run assets:validate` (40 models). Blender 5.3.1 generated the
  GLBs. The [quick asset benchmark](../asset-pipeline.md) tested all 40 models at
  1440 × 900, DPR 1. The pilot, Pip and Socket each used one isolated draw and
  decoded in 6.7, 3.2 and 5.1 ms respectively. The operations crew replay used
  an isolated local server and disposable SQLite database. Existing glTF non-root
  skin and compressed texture warnings and the Vite large-chunk warning remain.

The [port controls](../flight-manual.md#walking-at-a-port) still apply.
Stage 9 covered the solo P-8 at the listed berths. No additional species,
multiplayer walking, free EVA or campaign actions were added. Keep the milestone
open for the remaining release checks and art review.

## Stage 10 review

### Running and jumping

[Watch all three dogs run and jump](../verification/milestone-13/run-jump.mp4).
The 9.8-second silent reel samples the production clips in profile, slowed for inspection.
Hold **Shift** while moving to run. The pilot gallops at 4.2 m/s with a 1.44 m stride.
The hind paws push off in sequence, followed by a stretch, forepaw contact and recovery.
**Space** launches a jump from a standstill, walk or run. On level ground, the pilot rises
about 0.55 m and covers 2.8 m with a full running start. Speed, stride and jump height
scale with each dog. Unsupported edges and water remain boundaries. Land before using
a door, talking or boarding. The [course](../playtesting/README.md#character-and-interior-testing)
includes a 16 cm raised tread on the far right.

The three models now have 18 clips each. **Run** replaces **Trot** and **Jump** adds
a tucked flight pose and landing compression. The original Stage 10 reel, file sizes
and performance figures below predate these two changes.

The [controller tests](../../tests/walking.test.ts) cover one jump per press, ceiling
contact, momentum, steering, the new tread and deck edges. The [rig tests](../../tests/characterLab.test.ts)
check all three gallops against the 0.5 mm stance tolerance at pilot scale and verify
the jump height applies once. All 1,320 tests passed. The browser replays covered
stationary and running jumps on the course, jumping at the boarding marker, the sealed
chamber, Silver Run and a Solara Orbital visit in offline Main. The latter verified
reloading and boarding. The three surface ports were outside this browser pass.

### Animation transitions

[Compare the pilot before and after the transition changes](../verification/milestone-13/transitions.mp4).
This 11-second half-speed study samples both rigs on a flat test deck with the same
controller inputs. Watch the head, tail and forepaws as the pilot stops and reverses
direction at about seven seconds. The camera follows the dog for comparison.

Walk and run share a stride phase. The rig takes up to 120 ms to enter a stride
and 160 ms to switch gaits. A turn reversal passes through neutral. The controller
still owns collision, speed and jump timing. Boarding and interrupted dialogue
blend from the last visible pose. In the character lab, switch clips during playback
to see the transition, or pause and scrub to inspect a pose directly.

The [rig tests](../../tests/characterLab.test.ts) exercise all three dogs through
abrupt speed changes, stops, pivot reversals and running jumps. In a forced reversal
at 120 Hz, the pilot's largest single-sample head rotation fell from 61.6° to 4.6°.
The tail base went from 42.0° to 3.1°. These are local joint measurements in the
scripted test. Other checks cover short jumps under a low ceiling, a second jump
during landing, interrupted replies, boarding and the lab timeline.

### Dog lineups

[Compare all 20 named animals with their portraits](../verification/milestone-13/crew-comparison.jpg),
[inspect the side views](../verification/milestone-13/crew-side.jpg)
or [watch the four new dog lineups and the bears](../verification/milestone-13/crew-lineups.mp4).

Open **Characters & Interiors → Dogs** and change **Dog lineup**. The first group
contains the customizable pilot, Pip and Socket. It retains the fitting, cockpit,
walking and hangar controls. The other groups are references with 18 clips apiece.

| Lineup                           | What to compare                                               |
| -------------------------------- | ------------------------------------------------------------- |
| General Voss, Latch, Morrow      | Peaked cap, notched shepherd ear, speckled cattle dog mask    |
| Shortstack, Snooze, Bulkhead     | Corgi proportions, pendant basset ears, bulldog underbite     |
| Fetch, Patch, Ballast, Corkscrew | Golden headset, spotted coat, Newfoundland mane, poodle curls |
| Needle, Whiteout, Kite, Vector   | Greyhound build, husky ruff, curled Shiba tail, collie blaze  |

Vector is the named sensor officer. The separate flight pilot is also a border collie.
The lab requests at most four character models per lineup. In a reference lineup,
**Animation** and **Inspect pose** control the group. **Portrait** follows the selected
head and displays the original illustration. **Profile** shows the whole animal.
The profile sheet frames each animal separately. Use **Lineup** for relative size.

[Compare the previous and current portraits](../verification/milestone-13/crew-alignment.jpg)
with the artwork. Both renders show the start of **Idle** in daylight. The current
portrait camera sits farther back with a narrower field of view to reduce
foreshortening. Scrub **Talk** and **Laugh** to see how Voss's frown and Snooze's
drooping jowls open along their own lip curves.

The portraits show the head and shoulders. The bodies interpret the breed and role.
Compare [Needle's deep rib cage, tucked waist, long neck and low whip tail](../verification/milestone-13/needle-profile.jpg) with
Snooze's long, low back or Bulkhead's wide forequarters. Check the elbow openings
on the working vests during **Run** and the folded hind legs during **Sit**.
The lab uses broad bands of light on named animals and adds a contour pass in
**Portrait**. The production asset viewer and flight scenes use their usual lighting.

[Compare the eight short coats before and after the body study](../verification/milestone-13/short-coats.jpg).
The angled views show how Bulkhead stands widest at the front while Needle stands
slightly wider at the hips. In profile, compare Voss's high shoulders and rising waist
with Patch's level back and longer ribs. Morrow has a solid chest and low brush,
Kite carries a tight curl over the back and Pip has a fine sickle tail. Look below
Snooze's pendant ears for the folded throat and bowed forearms. Each image is
framed separately. Use **Lineup** for scale. At 1280 × 800 in Chrome, each
of these eight dogs took one draw in an isolated **Run** preview in the Production
Asset Laboratory. Triangle counts ranged from 20,768 for Pip to 37,812 for Patch.
The comparison covers model geometry and draw calls, without measuring frame pacing.

[Compare the seven coat studies](../verification/milestone-13/crew-coats.jpg) in daylight
at the start of **Idle**. Look for Ballast's long, heavy mane and broad forequarters,
Vector's white bib and narrow waist, and Fetch's feathering behind the forelegs and
along the tail. Whiteout carries a high winter plume. Latch's darker brush follows
the downward slope of the back. Shortstack's shorter fringe leaves the paws visible.
Corkscrew has a rounded jacket, curled ears and clipped legs with cuffs.
Scrub **Sit** and **Stand** in profile to see the tail fold around each haunch.

Each of the 14 additional dogs rendered in one draw in an individual running preview
in the Production Asset Laboratory. The 25.5-second motion preview opens with Needle
in profile. It uses a controlled browser clock to show the transitions between idle,
walk, run and jump before the bear study.

### Bear references

![Hearth, North, Gravel and Guile seated together](../verification/milestone-13/bears-seated.jpg)

Open **Characters & Interiors → Bears → Play motion study** or
[watch the 12-second study](../verification/milestone-13/bears.mp4).
Hearth is the black bear with the rescue radio, North the polar bear with the striped
ice collar, Gravel the grizzly with a scar and tow harness, and Guile the sun bear
with a golden chest crescent and a high burgundy collar. The bears sit at rest,
walk and gesture on their hind feet, then drop onto all four paws to run. The two
pairs of paws land in sequence with a short interval off the ground.

[Compare the coats against the portraits](../verification/milestone-13/bear-coats.jpg)
or [compare the previous and current silhouettes](../verification/milestone-13/bear-comparison.jpg).
The illustrations stop at the shoulders. The bodies interpret the species below
the collar. Watch Hearth's rounded hips and Gravel's raised shoulders as the
trunk pitches forward. North has a longer neck and a pale winter coat. Guile's
short coat follows the waist closely and leaves the golden crescent visible.

Each bear has 15 clips. Drag the timeline to compare the same point across all four.
Use **Profile** to inspect contact and **Portrait** to follow the head as the stance
changes. The reference set stays in the labs. The flight crew retain the walking courses,
wardrobe, cockpit and hangar roles.

| Bear   | Bind height | Triangles | GLB bytes |
| ------ | ----------: | --------: | --------: |
| Hearth |     1.745 m |    39,216 | 1,200,428 |
| North  |     2.289 m |    38,850 | 1,190,336 |
| Gravel |     2.078 m |    38,946 | 1,197,392 |
| Guile  |     1.425 m |    38,948 | 1,187,632 |

The Production Asset Laboratory reported one draw per bear in separate running
previews in Chrome at 1280 × 800. The video samples the lineup at 30 frames per
second using the lab slider. It does not measure live frame rate.

### Original motion study

[Watch the 16.7-second motion study](../verification/milestone-13/canine-motion.mp4)
or [compare the three dogs at the same scale](../verification/milestone-13/canine-lineup.webp).
The silent reel uses 501 frames sampled in the browser at fixed points in the production
clips. Walk and trot play slowly for inspection. Use the live [character lab](../playtesting/README.md#character-and-interior-testing)
to see the current walk and run at gameplay speed.

![Pip listening, the flight pilot and Socket in daylight](../verification/milestone-13/canine-faces.webp)

### Faces and silhouette

The lids now define a shallow opening over a brown iris. The pupil sits closer to the
muzzle, with a shaded outer corner and one small reflection. The upper rim moves with
the blink. To compare the three expressions, select **Portrait** and scrub **Listen**,
**Happy**, **Laugh** and **Blink**. Orbit the head to check the far eye in profile.

The [Blender recipe](../../assets-source/crew.py) joins the limbs, shoulders, trunk and
tail before smoothing the skin and blending the joint weights. The muzzle follows the
skull into the cheeks. The lower jaw moves separately. The [collar trim](../verification/milestone-13/pilot-collar.webp)
shares the band surface. The pilot's coat and gear keep their baked shading after
recoloring. Inspect the [hip and tail root](../verification/milestone-13/pilot-haunch.webp),
[Pip's headset and mailbags](../verification/milestone-13/pip-gear.webp) and
[Socket's tool harness](../verification/milestone-13/socket-stride.webp).

| Character                                                    | Vertices | Triangles | GLB bytes |
| ------------------------------------------------------------ | -------: | --------: | --------: |
| [Pip](../verification/milestone-13/pip-listen.webp)          |   10,670 |    20,768 |   815,780 |
| [Flight pilot](../verification/milestone-13/pilot-face.webp) |   10,106 |    18,572 |   826,600 |
| [Socket](../verification/milestone-13/socket-face.webp)      |   10,498 |    20,508 |   808,916 |

### Motion and fit

- Each dog has 18 clips. The pilot covers 0.54 m per walk cycle and 1.44 m per
  run cycle. The shoulders glide
  over the ribs. The loaded diagonal counters the turn during a pivot. The feet
  follow individual steps as the back tilts. Compare the [seated pose](../verification/milestone-13/pilot-sit.webp)
  with the stand transition in the reel.
- In the P-8 the pilot looks across the panel while the forepaws stay on the controls.
  Reduced motion holds the first pose. The inspection stage casts shadows onto the
  deck to help show when the feet leave the floor.
- The [rig tests](../../tests/characterLab.test.ts) sample all four paw joints during
  steady walking and running on level ground for each dog. The pilot's stair and ramp
  tests check stance height within 0.5 mm at 120 Hz. Both turn directions check left
  forepaw drift below 2 mm. Eight samples of the seated scan with each ear shape and
  the cap check more than 20 mm of roof clearance and less than 0.1 mm of forepaw
  movement. These checks cover sampled joints and roof points. Other poses and
  individual toes, fur tips and gear still need visual inspection.

### Browser review and limits

- The character and hangar replays passed nine and three checks respectively, with
  no browser warnings or errors. The P-8 fit preview measured 52 mm above the stock
  pilot. The visit covered [Pip](../verification/milestone-13/canine-hangar-pip.webp),
  [Socket](../verification/milestone-13/canine-hangar-socket.webp), payment and
  reloading, boarding and berth release. The second visit started outside the hangar
  and continued through departure.
- On the M2 Pro, the [quick asset benchmark](../asset-pipeline.md) checked 40 models
  at 1440 × 900, DPR 1. Each walking dog retained one isolated draw. The full room
  with seven pilot bodies, Pip and Socket has 91,670 skinned vertices. That figure
  describes the resident geometry before view culling.
- The [Workshop duo replay](../playtesting/README.md#crew-performance) ran separately
  in Chrome 159 on Apple M2 Pro, ANGLE Metal, High, 1920 × 1080 CSS at DPR 1.5.
  The 60-second run included landing, walking, boarding and departure. It recorded
  3,552 frames at 59.19 FPS. Frame times were 16.7 / 17.6 / 35.3 ms at p50 / p95 / p99,
  with 40 frames above 33.4 ms and a 64.2 ms worst frame. The scene peaked at
  **179 draws and 222,292 triangles** and 16.22 MiB of tracked planetary visuals.
  This run covers one approach on one machine. GPU time, the crowded room,
  surface stalls and long-term memory use remain outside this measurement.
- `npm run check` passed 1,308 tests in 80 files, lint and the type-checked build.
  The character suite also passed with the added checks for eye closure, lid width
  and reopening on both sides of each face. Blender 5.3.1 generated the assets.
  The model validator passed 40 assets and the roster check passed 36 profiles.
  The existing glTF skin hierarchy, compressed texture and Vite chunk warnings remain.

Milestone 13 remains open for art review and the remaining release checks.

### Full crew lineups

The character stage includes 96 named animals and a separate flight pilot. Each sheet
pairs the source portrait with the face and body rendered from the optimized model in
the idle pose. The head-and-shoulders illustrations leave body proportions, posture and
much of the equipment to interpretation.

| Faction                                                      | Named rigs | Clips | Example to inspect                                     |
| ------------------------------------------------------------ | ---------: | ----: | ------------------------------------------------------ |
| [Dogs](../verification/milestone-13/roster-dogs.jpg)         |         16 |   288 | Pip's ears and headset in Listen                       |
| [Bears](../verification/milestone-13/roster-bears.jpg)       |         16 |   240 | Kettle's transition from sitting to galloping in Study |
| [Felines](../verification/milestone-13/roster-felines.jpg)   |         16 |   256 | Miso's crouch and hind-leg extension in Pounce         |
| [Primates](../verification/milestone-13/roster-primates.jpg) |         16 |   256 | Bramble's hands in Grasp                               |
| [Birds](../verification/milestone-13/roster-birds.jpg)       |         16 |   284 | Juniper's wings in Fly and Sounder's Dive              |
| [Reptiles](../verification/milestone-13/roster-reptiles.jpg) |         16 |   174 | Cowl's hood and Torque's coiling motion                |

Use **Characters & Interiors** to inspect up to four models at a time, or open the
[character tracker](../character-tracker.html) through Vite and choose a clip and
**Compare portrait**. These are inspection rigs. The pilot, boarding, workshop residents,
radio portraits and Juniper's existing static relay-room appearance retain their own paths.
Embedding a clip establishes availability. Art approval and gameplay testing remain separate.

#### Catalogue verification

The 76 additional GLBs total 82.04 MB and contain 1,150 clips. The 96 named animals
have 1,498 clips in all. The separate flight pilot retains 18. The character tests
decode each skin, compare embedded clips with the movement plan, check for moving
bones and exercise jaw motion in Talk and Laugh. The asset validator accepts the
shared exporter’s non-root skinned mesh warning.

On an Apple M2 Pro with 32 GiB of memory, Chrome 159 and a 1366 × 768 window, the
Production Asset Laboratory loaded all 97 models one at a time with reduced motion
enabled. The first half-second readout per model at 1101 × 768 showed one draw,
18,572–40,028 triangles and approximately 60 FPS. Local decode times ranged from
2.1 to 11.1 ms with a median of 3.8 ms. These short samples do not measure sustained
animation performance, groups in flight or a populated hangar.

Birds curl their toes around a branch in Perch, so the tips extend below a flat
preview floor. Wick’s extended finger can dip about 3 mm into the deck during Walk.
The character stage supplies no collision or support correction for these poses.

## Proposed roadmap

| Milestone                                                            | What the player gains                                                                                                                           | Boundary                                                                                                    |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **13 · Characters & On-Foot Exploration**                            | A customizable physical pilot, visible crews, walking, entering and leaving the player's ship, working terminals and face-to-face conversations | Supported hangars, station rooms and surface locations. Establish the movement and interaction rules first. |
| **[13.9 · NPC Voice & Dialogue Framework](milestone-13.9.md)**       | Editable sample lines with voice playback in person and over the radio                                                                          | Test clip replacement and subtitle fallback. Write and cast the campaign in Milestone 14.                   |
| **[13.10 · Galaxy-Wide Lighting](milestone-13.10.md)**               | Cross from sunlight into a shaded hangar and follow powered lights on foot or in flight                                                         | Share light and shadow rules across environments. Preserve walking, power and flight authority.             |
| **[13.11 · Galaxy-Wide Rendering Performance](milestone-13.11.md)**  | Smoother flight, docking and walking at fixed High                                                                                              | Verify frame times and visible detail across Test Realms. Keep gameplay and lighting intact.                |
| **[14 · Mission Framework & Real-Time Cinematics](milestone-14.md)** | Shared mission rules, dialogue, direction, checkpoints and authoring tools                                                                      | Reuse player and NPC rigs, rooms, interaction targets and animated radio portraits.                         |
| **[14.8 · Mission 01](milestone-14.8.md)**                           | Deliver the Chapter I opening through the crash and blackout.                                                                                   | Extend walking for one armed escape, a moving shuttle interior and a rear turret.                           |
| **15 · Expanded Interiors, EVA & Boarding**                          | Larger connected ship interiors, airlock traversal, free movement in vacuum and boarding other vessels                                          | Extend the frame transitions and boundary checks proven in 13.8.                                            |
| **16 · Ground Combat & Advanced NPC Behavior**                       | On-foot encounters, combat reactions, tactics and more complex crew behavior                                                                    | Build on tested walking, perception, obstruction and ownership rules.                                       |

Keep existing flight, trade, contracts and multiplayer available. Start walking in a disposable
solo Test Realm, then enable verified ship and site combinations in offline Main. Multiplayer
walking needs a separate authority and protocol review. The current protocol stays at 34.
No ground weapons, unrestricted vacuum exit or story progression in this milestone.

## First playable flight

Build **one complete hangar visit before scaling the art or world**. Phases describe work
areas. For this first test take the minimum working parts of 13.0–13.4, 13.6 and 13.7 together.
Defer additional species, extra hangars and terrain to the next pass.

**Use existing geometry.** Start in Solara at `solara-orbital`, Survey Hangar 1 (`hangar-1`).
The [station definition](../../src/engine/stations/stations.ts) places the port at local
`[0, -34, 70]` and the top of the hangar floor at local Y = −40 m. The port describes a ship
pose. Find the foot contact on the floor and verify the actual gear and step heights in the
production P-8 model. Keep the centreline and forward approach clear. Use a protected side
walkway with a bench, a maintenance terminal, a crate and two distinct interaction positions.

| Step | Player action                                                                             | Observable success                                                                                                                             |
| ---- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Fly the starter P-8 Peregrine into the hangar and land through the usual clearance flow.  | The berth has one occupant. The selected pilot is visible through the canopy.                                                                  |
| 2    | Request exit after the ship settles. Watch the canopy, pilot and access steps.            | The camera follows to deck height. One player stands beside the deployed gear. The ship stays parked.                                          |
| 3    | Walk around either wing, turn under it and approach Pip.                                  | The camera clears the hull, feet stay planted, and the prompt identifies Pip rather than a nearby object.                                      |
| 4    | Talk to Pip, dismiss the exchange and speak to Socket.                                    | Both actors look toward the player, animate independently and resume their tasks afterward. No campaign flags or money change.                 |
| 5    | Use the maintenance terminal to inspect the parked hull and request an available service. | Show actual condition and a quote. A confirmed repair or refuel changes the real ship and ledger once. Use a worn test fit for a paid request. |
| 6    | Walk back, board, close the canopy and take off.                                          | The pilot occupies the seat, the old flight view returns, and the berth releases only after normal departure clearance.                        |

Run twice. First start already landed to iterate on animation. Then start outside the station
and complete the entire flight with ordinary controls, without reset, a second flight deck,
a black transition hiding relocation or a menu-only shortcut. Require the second run before
adding another site. Keep both starts for regression testing.

## Implementation phases

### 13.0 — Stylized characters and rigging

**Deliverable.** Pip, Socket and a distinct prototype player can stand together at the right
scale, speak, walk and sit in the P-8. Match the [portrait library](../../public/assets/characters/README.md)
and preserve the existing expressions and animated radio clips.

- Create a standing lineup, side views, costume sheets and a head-and-shoulders comparison.
  Retain Pip's large ears and short stature, Socket's wiry muzzle and tool pouches, and a
  readable player silhouette in a flight harness. Establish proportions with the cockpit, door
  switch, workbench and handrails in the same scene.
- Build editable Blender sources using the [asset standards](../asset-pipeline.md). Work in
  metres with the existing axis conversion. Publish named seat, control, paw, head and gaze
  anchors and validate bind poses, bone weights, clip names and animated bounds after export.
  Keep collision dimensions independent of skinning and visual level of detail.
- Share torso and limb controls where anatomy permits. Author muzzle, ear, brow, tail, wing
  or beak movement per species. Prepare idle, blink, turn, walk, run, jump, stop, sit, stand, control,
  climb, talk, listen and laugh clips. Match neutral, happy, angry, serious and stressed speech.
  Treat feathers and fur as shaped masses with restrained highlights.
- Exercise the actual GLB decoder, compression and cloned skeletons. Compare two instances
  playing different clips. Share immutable resources, keep mixers and pose state per actor,
  and prevent one speaker's face or outfit changes from affecting another.

**Gate.** Review front, profile, walking and cockpit captures under hangar, daylight and night
lighting. Check paws on controls and the floor, ears inside the canopy and readable
expressions at conversation distance. Approve this set before expanding the roster.

### 13.1 — A customizable player

**Deliverable.** A pilot keeps the same recognizable appearance while seated, walking and
talking. The player has a separate identity from the named cast.

- Start with one production-ready body and interchangeable species-appropriate heads,
  markings, coat palettes, harness colors, insignia and helmet options as assets pass
  fit checks. Preview standing and seated poses before confirmation. Bound combinations to
  the supported skeleton, animation and capsule dimensions.
- Store a versioned appearance record of validated catalogue keys on the local pilot. Keep
  callsign, affiliation, wing assignment and current radio portrait independent. A legacy
  portrait of Pip stays valid and never makes the player the NPC Pip. Give older pilots a
  neutral player preset and a dismissible prompt to customize.
- Maintain one player entity across cameras. Render the seated body for exterior shots and
  suppress only clipping head geometry for first-person cockpit views. Keep paws, harness,
  helmet choice and shadows consistent. Restore visibility on exit and camera changes.

**Gate.** Reload a customized career, load an old fleet, change ships, speak to an NPC with
the same legacy portrait and recover from a missing optional accessory. Neither the NPC nor
a saved fleet should inherit the wrong identity.

### 13.2 — Third-person movement, camera and animation

**Deliverable.** Walk, run, jump, turn, stop and negotiate ramps in a moving local frame. Start
with keyboard controls and a third-person follow camera. Keep the desktop-only entry gate.

| Context                  | Proposed input                  | Result                                                                                         |
| ------------------------ | ------------------------------- | ---------------------------------------------------------------------------------------------- |
| Seated and safely landed | F or a labeled Exit ship action | Begin the checked exit sequence. Tab remains takeoff.                                          |
| Walking                  | W/S and A/D, Shift to run       | Move relative to the camera tangent to the floor. Normalize diagonals.                         |
| Walking                  | Space                           | Jump from a supported surface. Require a fresh press after landing.                            |
| Walking                  | Arrow keys                      | Orbit and pitch the camera with bounded pitch and a recenter option.                           |
| Walking                  | E                               | Perform the displayed interaction. Ignore key repeats and require release across mode changes. |
| Menu or conversation     | Tab, Shift+Tab, Enter, Escape   | Traverse controls, confirm or dismiss. Restore the previous input owner on close.              |

Keep these bindings scoped. E still yaws during flight. Escape keeps its existing map and
pause behavior. Leave crouch and weapon actions unbound until a route needs them.

1. Add a pure fixed-step character controller with swept volumes fitted to each species,
   relative velocity, orientation, support reference and grounded state. For the dogs, cover
   the horizontal torso, head and hindquarters through turns and use forepaw and hindpaw
   support probes. Tune step and slope limits against the body's reach and ramp geometry.
2. Resolve the earliest blocking contact, slide remaining motion and cap contacts per tick.
   Allow a step only if upward clearance, forward sweep and walkable support all succeed.
   Include head clearance, downward probes, ledges and an overlap recovery limit. On steep
   surfaces allow a controlled downhill response. Never climb walls by repeated stepping.
3. Derive up from station deck orientation or the planet's radial frame. Apply the supporting
   frame's actual motion and gravity once. Smooth visual tilt separately. Match relative speed
   to walk and run blends, plant paws on contact and use authored turns for large heading changes.
4. Sweep the third-person camera toward its desired offset, shorten against obstacles and ease
   back after clearance. Rebase before damping. Respect reduced motion by disabling head bob,
   abrupt zoom and ornamental camera motion. Interpolate from authoritative snapshots.

**Gate.** Repeat the same input trace at different render rates. Test corners, ceiling
clearance, shallow stairs, steep ramps, door thresholds, an origin crossing and a rotating
platform. Report drift relative to the deck and any penetration or uncommanded travel.

### 13.3 — Physical entry, exit and parked ships

**Deliverable.** Board the player's own landed ship using a visible path from seat to deck
and back. Preserve its identity, position, fuel, condition, cargo, paint and berth.

| Transition         | Required evidence                                                                                                                                        | Failure handling                                                                       |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Seated → exiting   | Live deployed hull, `surface.phase === 'landed'`, matching occupancy where applicable, no active transfer, safe supported environment, clear access path | Stay seated and explain the first blocker.                                             |
| Exiting → on foot  | Open access mechanism, validated swept path through seat, sill and step anchors, and dry supported foot placement                                        | Hold at a safe mark if briefly blocked. Reverse along a checked path if cancelled.     |
| On foot → entering | Same owned ship, reachable entry point, free seat, clear path and explicit interaction                                                                   | Remain on foot if the doorway is occupied or the ship is unavailable.                  |
| Entering → seated  | Pilot secured, door closed, collision clear and control ownership committed                                                                              | Keep the ship flight-locked until the sequence finishes or returns safely to the deck. |

- Author a canopy and ramp or lift solution for the actual P-8. Compare its footprint with
  the contact plane, cockpit and overhangs. Use local path samples and checked character
  motion for traversal. Animation follows the authorized progress. An animation ending alone
  cannot grant control. Preserve the same player across the handoff.
- Keep the parked ship in the existing combat, landing and station simulation. Continue
  following the pad or rotating terrain. Use a detailed pedestrian hull proxy so the pilot
  can walk under a wing without passing through a strut. Preserve flight collision sweeps.
  Never create a second parked vessel or reserve another ship slot.
- While away, suppress ship inputs, autopilot departure, patrol launch, hyperspace travel, firing,
  deployment changes and remote hull swaps at the command boundary. Keep the ship subject to
  existing damage and loss rules. On destruction cancel the interaction, release the lease
  through normal loss handling and provide the existing insured recovery flow.
- Save the last stable owner, pilot support anchor and parked site together with the local
  fleet. Store the exact station and berth or a body-local surface anchor. Restore through
  validated support and occupancy checks. Rebuild leases, never deserialize them as grants.
  If recovery cannot safely resume the walk, offer a validated return to the same landed
  ship or the normal recovery flow. Explain the fallback and retain paid transactions.

**Gate.** Cycle exit and entry with obstacles, pause, reload, a failed model load and ship
loss at each transition. Verify one pilot, one ship, one lease and no unintended takeoff.
Keep a per-hull support list. Other hulls retain flight until their access path passes.

### 13.4 — Walkable modular stations

**Deliverable.** Extend the hangar into a navigable place with a service counter, workshop,
corridor, pressure door and observation area. Use a second compatible site to prove reuse.

- Author modules with local metre dimensions, connection sockets, walkable surfaces, collision
  boxes, door sweeps, lighting, navigation links, interaction anchors and room identifiers.
  Build rendering and collision from the same placement. Keep the central flight volume
  and approach lane clear. Validate emergency return paths with the largest supported body.
- Treat sealed doors as solid until the passage clears. Check both sides before closing.
  Keep a return path open during streaming and block crossings into unloaded collision.
  Retain the current room and visible neighbors until their replacements are ready.
- Use signs, floor stripes, windows and visible landmarks to teach the route back to the
  parked ship. Show berth number and a keyboard-accessible return marker. Treat open hangar
  mouths, external berths and unprotected airlocks as boundaries until EVA is supported.

**Gate.** Traverse in both directions, wait in a closing doorway, revisit after unloading
a room, look back through the doorway and return to flight. Verify the original hangar
landing, external berths, approach lights and station collision tests still work.

### 13.5 — Planetary terrain and settlements

**Deliverable.** Land on a planet or moon, get out, explore and return to the same ship.
A landing pad grants access to port facilities. A safe patch of open ground is enough
for a walk. Keep the existing settlement goals alongside the four phases below.

- Query shared body-local height, normal, foundations, water level and surface height. Validate
  the exit footprint and route for slope, liquid and ship clearance. Warn about exposure
  before exit and let pilots choose their gear. Explain blocked exits before opening a hatch.
- Reuse the same city plan and stable building keys for streets, lot edges, ramps, doorways
  and collision. Limit the first interiors to marked public spaces. Keep traffic, emergency
  lighting, the apron and approach lanes intact. Decorative vegetation cannot define gameplay
  support. Author any blocking prop with a shared collision representation.
- Make the walking player the high-detail streaming focus. Keep the parked ship's authoritative
  pose independent of visual residency. Restore its model and access geometry before allowing
  entry. Protect the current supporting surface during terrain or city detail changes.
- Document walkable routes and available interaction anchors for the planned
  [site catalogue](milestone-14.md#site-catalogue). Verify each selected route in 14.3
  before enabling a mission at that location.

**Gate.** Walk a dry riverbank, a slope boundary and a city apron. Cross a terrain seam,
return after body rotation and verify the ship stays put relative to the ground. Repeat at
night and with the city's emergency guidance. Include blocked water and steep exits.

#### Free planetary exploration

1. **13.5.1 · Land and walk anywhere safe (in progress).** Start with the P-8 in solo
   Main. Use the actual landing position and heading on every landable planet and moon.
   Check the ground under the lift before opening the canopy. Walk, return, board
   and take off in one continuous session. Save the parked hull and pilot together.
   A terrain visit must never create a berth reservation or unlock port services.
2. **13.5.2 · Walk beyond the ship (complete in solo Main).** Stream detail and collision around the
   pilot. Cross tile boundaries without a fixed walking radius. Include authored tree,
   rock and building collision, routes into cities and a return from kilometres away.
3. **13.5.3 · Local conditions (complete in solo Main).** Apply local gravity to jumps.
   Let pilots choose protective suits and take damage from uncovered hazards.
4. **13.5.4 · More ships and shared exploration (complete).** All 12 hulls
   support boarding in solo and multiplayer Main. The room validates seat
   ownership, movement and reconnects. EVA remains in Milestone 15.

In solo Main the pilot can walk as far as the terrain allows. The ship stays
anchored to its landing site. The camera, detailed terrain, nearby scenery and
ground collision follow the pilot. At Helios, Haven and Rime the green lane
connects the public apron to the streets. The Silver Run lab keeps its original riverbank layout.

For the [Main replay](../playtesting/README.md#offline-main-and-the-sealed-chamber),
target Pelagos itself, run beyond 95 m, reload, return on foot and take off.
Repeat with a rotated heading and on another world. Check that a flooded or obstructed
lift leaves the pilot seated and that an invalid foot position restores the parked seat.

#### Phase 1 verification

- The [terrain tests](../../tests/excursions.test.ts) sampled a dry exit on each of
  the 48 landable worlds. The [offline session tests](../../tests/offlineWalking.test.ts)
  cover a chart flight to Lyra, a rotated heading, anchor loss, an unsupported foot
  position and a dry hull with the lift over water. They check that the ship can still
  depart when the lift is blocked.
- In headless Chromium, solo Main flew to Pelagos in development and to Lyra in the
  production preview. Both flights used the chart and autopilot. The pilot walked
  away, reloaded on foot, boarded the same ship and took off. The
  landing and walk used 1366 × 768 and the return used 1100 × 700 at DPR 1.
  [Lyra after reload](../verification/milestone-13/lyra-field-resumed.jpg) shows
  open ground. The first Pelagos approach ended on the painted survey area. A
  separate approach above a steep hillside held at about 104 m.
- [Silver Run in solo Main](../verification/milestone-13/pelagos-field-main.jpg)
  used a prepared offline save in a disposable browser context. This tested the
  production terrain visit, reload and departure without a flight to the bank.
  The separate `pelagos-field` lab replay checked the water boundary and return.
- Phase 1 remains in progress. Sampling each world in the engine does not cover every
  shoreline, structure, lighting condition or terrain transition in the browser.

#### Phase 2 verification

- The [Lyra session test](../../tests/offlineWalking.test.ts) landed by autopilot,
  ran the walking controller for 2.1 km, reloaded on foot and returned to the
  same P-8 for boarding and takeoff. The long walking legs use fixed ticks directly.
  The test checks the render origin near the pilot and the original ship anchor.
- The [small moon test](../../tests/excursions.test.ts) crossed a pole and the
  antipode, then reversed course and boarded. It checks continuity through a
  jump and more than 160 changes of terrain frame on the outbound leg.
- In headless Chromium, solo Main flights to Pelagos in development and
  [Lyra in the production preview](../verification/milestone-13/lyra-long-walk.jpg)
  continued on foot beyond 95 m. Both pilots reloaded with guidance, returned
  to the lift and took off. The Silver Run replay also checked the riverbank.
- A separate
  [production preview on Pelagos](../verification/milestone-13/pelagos-distant-walk.jpg)
  started from a prepared offline save 211 km from the ship. The pilot ran across
  terrain boundaries and reloaded there. This checked distant rendering and
  save recovery. The browser did not walk the full 211 km.
- [Settlement tests](../../tests/settlementWalk.test.ts) approach a fir, a deciduous
  tree and a boulder cluster, reject overlapping restores and retreat. They also
  cross the eastern street entrance in all 46 settlements, check a planted avenue,
  walk from open ground onto a raised Helios street and back, and compare the
  observatory footprint before and after its destruction.
- [Port tests](../../tests/offlineWalking.test.ts) leave the public apron of each of the
  seven supported pads, reload on the street over 100 m from the lift, return up
  the ramp and reload again at the apron.
- The production `MAIN_SITE=helios STREET_WALK=1` browser replay used the chart,
  landed on pad 3, walked from the lift into town and reloaded over 100 m away.
  The pilot returned through the lounge, used the directory, spoke to Pip,
  reloaded again, boarded the original ship and took off. The `wings` and
  `directory` lab replays checked the clinic, workshop and emergency lighting.
- Chromium checks used disposable offline saves for [tree contact](../verification/milestone-13/alder-contact.jpg),
  [boulder contact](../verification/milestone-13/boulder-contact.jpg) and a
  [Helios street](../verification/milestone-13/helios-boulevard.jpg). A parked
  street start checked [lift and ring height](../verification/milestone-13/helios-street-lift.jpg)
  while exiting and boarding on the raised roadway. Separate
  keyboard runs started on the public apron at Helios pad 2, crossed the
  [green ramp](../verification/milestone-13/helios-city-access.jpg),
  reloaded in town and returned. The [night run](../verification/milestone-13/helios-night-walk.jpg)
  set the initial world time to 38,000 seconds in the browser fixture.
- Collision approximates stems, roots and rocks with solid boxes. Foliage and small
  plants stay decorative. Only existing public rooms have interiors. Walking into
  a city from open terrain grants neither a pad lease nor access to berth services.

#### Phase 3 local conditions

In solo Main, every fleet ship shows local gravity, temperature, air and predicted
damage on terrain and at supported surface berths. Click a suit or press **H**
before exiting or while grounded on foot. The pilot can leave in any gear.
[The field manual](../flight-manual.md#surface-conditions) lists each suit's
protection, speed and damage rates.

Uncovered hazards drain pilot health independently. A change of climate can
make the current gear unsafe. Shelter or the correct suit stops the damage.
Boarding heals the pilot. At zero HP the pilot recovers in the parked ship.
The offline fleet remembers the chosen gear and remaining HP on a walk.
Suits are free and have no consumables. The sealed chamber remains a separate
laboratory. Shared exploration remains in Phase 4.

- [Conditions tests](../../tests/surfaceConditions.test.ts) compare jumps on
  Lyra, Pelagos and Forge, climate changes, damage rates and running speeds.
  [Pilot tests](../../tests/characterLab.test.ts) check the suit colours, helmet,
  pack and restoration of the fitted coat without modifying shared assets.
- [Solo walking tests](../../tests/offlineWalking.test.ts) cover partial protection,
  shelter on Rime, switching gear, persisted injury, old saves, boarding and
  recovery from a remote walking patch at the original landing.
- In a production preview the [Lyra replay](../playtesting/README.md) flew from
  Solara to a terrain landing with the chart and autopilot. It checked the
  [pre-exit warning](../verification/milestone-13/lyra-preflight.jpg), exited
  in Pressure, lost health, switched to Expedition and
  [jumped at 0.14 g](../verification/milestone-13/lyra-jump.jpg). The selected suit
  and remaining HP survived a reload 95 m away. The pilot returned to the same
  P-8, boarded and took off.
- Disposable parked saves allow a separate visual comparison of
  [Pelagos](../verification/milestone-13/pelagos-conditions.jpg),
  [Rime](../verification/milestone-13/rime-conditions.jpg),
  [Cairn](../verification/milestone-13/cairn-conditions.jpg),
  Lyra in [Pressure](../verification/milestone-13/lyra-exposure.jpg) and
  [Expedition](../verification/milestone-13/lyra-conditions.jpg), and
  [Pyra](../verification/milestone-13/pyra-conditions.jpg).

#### Phase 4 fleet boarding

All 12 player hulls support **F** to exit or board near the hull in solo and
multiplayer Main. This works on safe, dry terrain and at
Survey Hangar 1, Port Helios, Pelagos Haven and Rime Survey. The character lab
keeps its authored P-8 starts.

[Shared walks](../multiplayer.md#walking-together) support guests and persistent
fleets in the same room. The original ship retains its berth or terrain anchor.
Pilots can walk away from their ships and still see one another. The server owns
movement, doors, suit selection, exposure and recovery. Nearby players see the
pilot’s animated rig, suit, callsign and distance. Ship services require reboarding.
The room retains a walk through a brief connection drop.

| Manufacturer | Supported ships                          |
| ------------ | ---------------------------------------- |
| Meridian     | P-8 Peregrine, O-12 Osprey, S-19 Swift   |
| Foundry      | M-42 Mule, G-44 Gantry, N-75 Nomad       |
| Aster        | W-17 Wayfarer, P-63 Parallax, F-21 Finch |
| Cinder       | B-61 Bastion, H-28 Harrow, R-82 Rampart  |

The [layouts](../../src/engine/characters/boardingLayout.ts) keep the P-8's
inboard lift and extend a bridge over the other hulls to clear wings, sensors
and cargo pods. The Nomad uses its offset cockpit. Boarding takes priority over
crew interaction in the ring. Retrieving another ship while seated updates the
lift, hull identity and saved berth together.

- [Offline tests](../../tests/offlineWalking.test.ts) exercise exit, reload,
  boarding and takeoff for every model at Survey Hangar 1, Port Helios and
  an open Pelagos site. They also cover ship retrieval and rejection of
  mismatched saves. The [rig tests](../../tests/characterLab.test.ts) check
  gear mounts, canopy opening and seated headroom against the production GLBs.
- Chromium checks use disposable parked fleets. Examples include the
  [Nomad bridge](../verification/milestone-13/nomad-bridge.jpg),
  [Mule on Pelagos](../verification/milestone-13/mule-terrain.jpg) and
  [Harrow boarding prompt](../verification/milestone-13/harrow-ring.jpg).
  These checks start after landing and exercise the regular controls.
- [Shared walking tests](../../tests/multiplayerWalking.test.ts) exercise all
  12 deployed hulls on Pelagos, the four walkable stations, remote coordinates,
  invalid commands, input timeout and seat ownership. The [socket test](../../tests/multiplayer.integration.test.ts)
  checks another client’s view, denied takeoff and reconnect at Survey Hangar 1.
- Two headless Chromium clients used a disposable local room, one guest and
  one persistent pilot. After fixture-assisted landings they exited, moved,
  tracked each other and verified reboarding on [Pelagos](../verification/milestone-13/shared-pelagos.jpg)
  and separate [Port Helios pads](../verification/milestone-13/shared-helios.jpg).
  At Helios one pilot equipped Thermal and stayed on foot while the other
  took off. These checks began on the ground. See [walking load results](../multiplayer.md#local-walking-load-check).

### 13.6 — Populated environments and NPC behavior

**Deliverable.** Give the hangar a working crew and the settlement a small number of
recognizable residents. Pip waits near his crate. Socket alternates between a bench and a
terminal. A worker yields the doorway when the player approaches.

- Use stable actor IDs and a small set of activities such as idle, walk, work, look, greet,
  converse and return. Drive schedules with explicit world time and authored anchors.
  Keep navigation on the room and settlement walk graph with local avoidance, occupancy
  reservations, stuck detection and bounded replanning.
- Reserve a named character during conversation. Release them on dismissal or interruption.
  Resolve named crew, companion and local appearances against one identity. Keep a required
  contact reachable even after a shift change or crowd budget reduction.
- Start with a proposed cap of eight fully animated nearby NPCs including named contacts.
  Give the player and current speaker priority. Reduce distant update frequency and retire
  out-of-view background residents first. Never allocate one light, shadow map or perpetual
  audio voice per resident. Keep pedestrian and ship counts separate.

**Gate.** Repeat a schedule, block a path, enter a crowded doorway and walk away mid-greeting.
Verify no duplicate actors, permanent queues or obvious near-camera spawning. Compare the
two-character hangar with the proposed population cap before increasing it.

#### Resident routines

**13.6 complete.** At Survey Hangar 1, step off the lift and look past
Socket’s bench toward the aft rail. Face the courier and press **E** when their
name appears. At a surface port, follow the green lane from the public apron
into town. [Ask about a shift](../verification/milestone-13/resident-shift.jpg)
or [get directions on the street](../verification/milestone-13/resident-street.jpg).
Press **Esc** to leave. [Earlier footage](../verification/milestone-13/residents.mp4)
shows the first walking routes, before conversations and individual schedules.

- Couriers, inspectors and patrols have stable names, appearances and
  [individual schedules](../../src/engine/characters/residentDay.ts).
  A briefing, rounds, a meal break, handover and off-duty walks follow local
  time. The porter and room attendants stay at their posts. Pip and Socket
  retain their authored conversations and priority.
- [Street routes](../../src/engine/characters/streetResidents.ts) cover roads,
  crossings, the central square and apron exits. [Local navigation](../../src/engine/characters/residentPath.ts)
  reserves the next step, checks for people, walls, trees and obstacles and
  searches a 5.2 m stretch of the lane for a detour. A sealed route causes
  a wait and a retreat. Workers stay within their district and assigned lanes.
- The [population](../../src/engine/characters/residentPopulation.ts) keeps up
  to eight nearby NPCs including named crew. The speaker remains in place
  while other workers pass. Distant rigs update less frequently. Background
  residents behind the pilot lose priority. Streets use the pilot’s surface
  data and suit requirements.
- [Movement tests](../../tests/residentTraffic.test.ts) exercise opposing
  walkers, a stationary speaker, rotated obstacles, sealed lanes and shift
  changes. [Visit tests](../../tests/residentVisits.test.ts) cover interruptions,
  sightlines, rotating frames and repeated crossings. [Station tests](../../tests/residentRoutines.test.ts)
  cover all 12 hulls and [street tests](../../tests/settlementWalk.test.ts)
  cover every settlement’s eastern entrance.
- The [residents replay](../playtesting/README.md#resident-conversations) in
  Chromium checked all three questions, reservation, dismissal and resumed
  motion. Street and apron checks used disposable parked saves. The
  `crowded-room` replay checked the pressure door. The `hangar` replay
  checked both crew contacts, a paid repair, reboarding and departure.

The shared clock drives local schedules. Clients handle conversations,
detours and reservations independently. An NPC can react differently to two
pilots. These interactions grant no items, mission progress or payments.

##### Population comparison

Two separate 60-second foreground runs used the same P-8 approach, lift,
short walk and departure in headless Chromium on an Apple M2 Pro at
1920 × 1080 CSS, DPR 1.5. Both include the surrounding flight scene.

| NPCs | Mean FPS | p95 frame (ms) | Peak draws | Peak triangles |
| ---- | -------- | -------------- | ---------- | -------------- |
| 2    | 59.29    | 17.5           | 179        | 222,722        |
| 8    | 59.19    | 17.5           | 179        | 293,028        |

These are local samples of one route. The eight-person cap remains in place.
See the [replay commands](../playtesting/README.md#crew-performance).

### 13.7 — Shared interactions

**Deliverable.** A character, door, terminal, access ramp or prop can offer a named action
through one consistent prompt and a validated command. Milestone 14 consumes the same events.

1. Describe each target by stable ID, parent frame, anchor, action, usable range, availability,
   interaction pose and accessible label. Resolve nearby candidates by visibility, facing,
   distance and stable tie-break. Retain the current target through small camera motion.
2. On input, recheck player state, range, line of sight, target revision, occupancy and access.
   Reserve the target during use. Clear movement and fire, transfer focus to dialogue or a
   panel and keep Escape available. Cancel on loss of contact, destruction, reset or teardown.
3. Return a bounded result identifying the actor, target, verb and outcome. The simulation
   owns traversal and doors. Existing fleet transactions own services, quotes and charges.
   Dialogue can display the result. A UI callback cannot assign repairs, ownership or story pay.
4. For the first visit, give Pip a short exchange and Socket an explanation of the maintenance
   terminal. Reuse captions and animated portraits for radio. In person, orient the characters
   toward each other and use expressions, gestures and readable subtitles. Let players leave
   without accepting work. Keep campaign chronology in [Milestone 14](milestone-14.md).

**Gate.** Test two nearby targets, an obstruction, a stale terminal quote, repeated input,
cancellation, out-of-range activation and returning after reload. Require one accepted action
per press and at most one charge. Keep focus traversal normal inside every dialog.

#### On-foot prompt

**13.7 complete.** Press **E** or click the prompt to talk to crew and residents,
use a directory or service terminal, open a pressure door or examine cargo. At
Survey Hangar 1, walk left from the ship to the green lane.
[Inspect the red crate](../verification/milestone-13/freight-crate.jpg), then walk
toward Pip and ask what’s inside. **Esc** closes either exchange.

- [Selection](../../src/engine/characters/interactions.ts) gives the
  pressure door priority from either direction. Turn the camera to choose between
  nearby contacts. Leaving range, losing sight or changing walking frames invalidates
  the old prompt. A held key cannot repeat the action.
- [Boarding tests](../../tests/boarding.test.ts) exercise overlapping targets, a blocked
  door, leaving the ground, stale prompts after reload and single-use repair quotes.
  The Chromium `hangar` replay clicked the crate, used **E** for both crew and the
  terminal, paid for one repair, reloaded and returned to flight.
- **F** exits or boards independently of the **E** prompt. Public wing shutters stay automatic.
  Multiplayer uses the existing server checks for the door and ship. Inspections
  and conversations stay local. The crate gives no items or mission progress.

#### Crew radio

[Watch Pip answer a call](../verification/milestone-13/crew-radio.mp4) during
the approach to Solara Orbital. **Y** opens the radio in Sublight or on foot.
Choose a contact with **5–8**, then ask either question with **5** or **6**.
Press **0** for the whole line, **7** to replay it, **8** for the directory
or **Y** to close. Flight and walking continue. The portrait uses the speaker’s
expression while the caption types out, then returns to idle. Reduced motion
shows a still and the complete line. [Phase 3 of 13.9](milestone-13.9.md#1393--playback-portraits-and-subtitles) adds recorded voices.

Pip and Socket share answers with their in-person counterparts. Miso and Juniper
can also take calls. [Dialogue](../../src/engine/characters/crewDialogue.ts)
assigns permanent IDs to the lines. A new [interaction log](../../src/engine/characters/interactionLog.ts)
retains 32 results for the current flight session. A mission can distinguish
`pip.clocks` over the radio from the same answer beside the crate. Only the first
selection of each answer per conversation produces an accepted result.
Revealing, replaying and leaving never accept a choice. Story progression,
persistence and rewards belong to [Milestone 14](milestone-14.md).

The [radio replay](../playtesting/README.md#crew-radio) covered all four speakers,
typing, replay, the reduced-motion setting and a failed animation during flight.
[Radio tests](../../tests/crewRadio.test.ts) check invalid choices and bounded
history. [Session tests](../../tests/boarding.test.ts) check the switch to a
physical meeting, interruption, stale choices and reload.

### 13.8 — EVA and zero-gravity groundwork

**Deliverable.** Demonstrate the boundary between supported walking and free motion in an
enclosed laboratory chamber. Main still requires a safe deck or ground exit.

- Represent support, artificial gravity, local gravity and unsupported motion explicitly.
  Model a sealed threshold and refuse an unsafe opening. Keep any gravity transition inside
  the test setup. Do not expose an EVA launch or boarding-other-ships action in Main.
- At release, preserve inertial velocity including support translation, rotation at the foot
  position and relative motion. Integrate an unconstrained pose with quaternions. Reattach
  only on validated contact with appropriate relative speed and clearance.
- Exercise a tether and pressure interlock in the lab. Leave suit resources, free thruster
  controls, exterior traversal, docking between vessels and boarding for Milestone 15.

**Gate.** Release and recapture on a translating and rotating test frame. Check continuity
of world pose and velocity, reversed transitions, pause and reset. Verify every unsupported
vacuum exit in Main remains closed.

#### Zero-gravity practice

**13.8 complete.** Open **Characters & Interiors → Sealed chamber** in development.
Press **E** inside the blue ring to release. [Watch the demo](../verification/milestone-13/zero-gravity.mp4)
or try the [station-keeping drill](../playtesting/README.md#character-and-interior-testing).
The chamber provides the force for **WASD** pushes, **R/V** elevation and **Q** or **Shift+Q**
roll. Let go to coast or hold **Space** to brake and level relative to the deck.
Stay within 0.85 m of the cyan hoop’s center at 0.22 m/s or less for one continuous
second. The hoop is a projection. You can fly through it.

Press **E** to recover or **G** to restore gravity. Resuming walking requires
an upright pose, four supported paws, clear body volumes and low relative speed.

#### Sealed chamber drills

[Watch the safety drills](../verification/milestone-13/chamber-drills.mp4) or follow
the [playtest instructions](../playtesting/README.md#character-and-interior-testing).

- **Gravity.** From the blue ring, **G** cuts gravity without a launch impulse.
  **R** lifts you clear. Press **G** in drift to ramp back to deck gravity over
  1.2 seconds. A separate field brakes near contact. Cut gravity mid-descent to
  feel the remaining momentum. **T** still starts the timed launch and return.
- **Tether.** **B** clips or releases the harness. During drift, hold **Z** to reel
  in and **X** to pay out between 2 and 5.5 m. The line turns amber at full stretch.
  Sideways motion becomes a swing. On recovery the winch feeds out line and
  disconnects at touchdown. Walking out of the ring before launch also disconnects it.
- **Airlock.** **P** fills or vents an isolated test cell. **I** opens the inner
  shutter only when the pilot has support and the cell matches cabin pressure.
  The striped area stops shutter travel while occupied. An unsealed shutter blocks
  the pump and release. **H** tests the permanent outer lock. Cabin pressure stays
  at 101 kPa. Main retains its existing exit rules. Exterior traversal and suit
  propulsion remain with Milestone 15.

The [fixed-step checks](../../tests/gravityChamber.test.ts) exercise motion across
the grid boundary, maximum and minimum tether reach, interrupted pumping, door
clearance and recovery with all three rigs. The [chamber replay](../playtesting/README.md#offline-main-and-the-sealed-chamber)
covers both release modes, station keeping, the winch, unsafe requests, reversed
descent, pause and reset. [Offline Main tests](../../tests/offlineWalking.test.ts)
retain the denials in open space and at unsupported berths.

### 13.9 — NPC voice and dialogue framework

**Complete.** Warnings interrupt conversations, which take precedence over the station PA. Sealed suits add a helmet intercom outdoors. [Compare Pip’s voice on the radio and in the hangar](../verification/milestone-13/voice-acoustics.mp4). Try the [voiced conversations](../flight-manual.md#crew-radio) in person and over the radio. [Publish approved NPC recordings](milestone-13.9.md#publish-to-the-game) in the local voice lab. [Edit dialogue and voice profiles](milestone-13.9.md#edit-the-dialogue) in JSON.
The [four-phase voice framework](milestone-13.9.md) covers editing, casting,
publishing and playback. All NPC dialogue is written and recorded in advance.
Milestone 14 owns campaign writing and casting.

## Simulation and ownership

Implement the first consumer with each module. Keep domain code independent of browser and
renderer types. Extend [existing boundaries](../architecture.md) at the following points.

| Owner                                                                            | Proposed responsibility                                                                                                       |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `src/engine/characters`                                                          | Validated appearance and actor definitions, fixed-step locomotion, support transitions, NPC activities and interaction checks |
| `src/engine/physics`                                                             | Pure swept capsule queries, bounded sliding, overlap and clearance tests with shared vector and quaternion math               |
| `src/engine/stations` and `src/engine/planetary`                                 | Support poses, berth leases, room and city collision, moving frames, terrain, water and contact queries                       |
| `src/engine/fleet`                                                               | Pilot appearance, parked ownership, payload, service validation, transactions and local save migration                        |
| `src/engine/input` and `src/features/flight/FlightSession.ts`                    | Scoped input snapshots, one control owner, simulation orchestration, pause, recovery and realm teardown                       |
| `src/features/characters`, `src/features/stations` and `src/features/spacecraft` | Skinned actors, props, animation, lighting, room streaming, camera presentation and interaction prompts                       |
| `src/engine/realms` and `src/features/realms`                                    | Validated lab definitions, safe starts, diagnostics and development-only scenario controls                                    |

### Fixed ticks, precision and control

- Use the existing 120 Hz fixed loop with the 0.1-second / 12-tick catch-up cap. Read one
  input snapshot. Update analytical frames, resolve ship and station state once, advance
  supported actors and confirm interactions against the resulting poses. Invalidate affected
  actions before settlement on loss or removal. Keep animation and audio out of the decision.
- Keep local support coordinates and logical system positions in double precision. Resolve
  a supported point from the same world time as its deck. For a rotating support, world
  velocity is the frame origin velocity plus angular velocity crossed with the rotated offset,
  plus the rotated relative velocity. Account for each term exactly once. Use
  [station and port poses](../../src/engine/stations/stationGeometry.ts) and shared body frames.
- Preserve the 1,024 m render-origin grid. Rebase the camera, player, parked hull and NPCs
  together before follow smoothing. Use shared quaternion operations and copy components
  across the renderer boundary. Changing the camera or graphics preset cannot move a collider.
- Give flight, traversal, walking and focused UI exclusive control. Clear held inputs on
  transitions, blur and visibility loss. Respect pause settings and audio muting. A map opened
  on foot can select a destination but cannot initiate ship motion. Require fresh confirmation
  after boarding. Publish discrete changes and 10 Hz readouts separately from animated refs.

### Saves, authority and lifecycle

- Follow [pilot operations](../operations.md) for private local fleet state. Persist appearance,
  stable player mode, support, hull and service receipt atomically. Save a stable endpoint
  during traversal. Restore a pending transaction by its receipt. Validate a missing room,
  moved ship, flooded anchor or unavailable berth before spawning. Preserve the prior save
  on failure. Test from old saves and with browser storage disabled.
- Keep solo state local. Require a safe return to the seat before an online connection or
  system change. Do not copy pilot position, privileges or services into multiplayer. Reject
  unsupported actions at the command boundary. Preserve ordinary online flight, travel,
  reconnect and the existing 42-ship limit. Shared movement uses server-validated
  intentions, support frames, seat reservations, occupancy and bounded replication.
- Retain the mounted flight deck across transitions. Reuse shared spacecraft models and the
  production asset cache. Separate actor mixer, pose and skeleton lifetime from shared mesh
  and texture lifetime. Retire a room only after occupants and adjacent visible geometry are
  safe. Cancel pending loads on realm reset. Release reservations, camera overrides, input
  listeners, animation bindings and audio voices once. Verify React Strict Mode remounts.
- Keep the launcher lightweight. Load character and interior assets only after desktop realm
  selection and as needed for a supported site. Failure to load a rig or room must leave
  ordinary flight available with a clear retry path.

## Character & Interior Laboratory

Add a development-only Test Realm following the [playtesting workflow](../playtesting/README.md).
Keep the production Solara and Vesper systems, flight model, world time and P-8. Add other scoped systems
only when required by a tested site. Use disposable profiles, deterministic setup and fresh
sessions on reset. Never write Main's last system, appearance, fleet, contacts or credentials.

| Start              | Checks                                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Hangar approach    | Normal landing, walk to Pip and Socket, inspect the terminal, board and depart continuously                            |
| Landed P-8         | Seat visibility, gear contact, canopy clearance, camera, inputs, repeated exit and entry                               |
| Worn P-8           | Repair quote, one charge, insufficient credits, stale request, service persistence and rejection from another terminal |
| Wardrobe and stage | Short and tall presets, seated pose, expressions, paw contacts, independent rigs, reduced motion                       |
| Collision course   | Deck edges, stairs, headroom, doors, rotating support, camera compression and boundary crossings                       |
| Moving station     | Long idle, drift, translation, rotation, rebase and door traversal while the support moves                             |
| Pelagos field      | Dry terrain, riverbank, extreme slope, surface rotation, unloading and rediscovering the parked ship                   |
| Port Helios        | Pad to workshop, night lighting, intact and recovery layouts, pedestrian traffic and an obstructed return              |
| Crowded room       | Two leads, full NPC budget, blocked route, terminal contention and disappearance of an optional prop                   |
| Sealed chamber     | Unsupported motion, recapture, denied airlock passage and no exposed EVA control in Main                               |

Expose read-only diagnostics for control owner, support and local pose, world velocity,
grounding, collision normal, contact count, interaction target and rejection reason, active
actors, room residency, berth and ship ID. Restrict start and reset actions in the engine
adapter as well as the UI. Keep guided runs and fixture-assisted captures separately labeled.

## Release criteria

### Verification plan

- [ ] Add pure tests for capsule contact and recovery, body-relative frames and velocities,
  control transitions, reservations, line of sight, blocked doors, interrupted traversal,
  service idempotence, loss and legacy profile migration. Use the existing station, asset,
  fleet and exploration input tests for regressions.
- [x] Run `npm run check`, `npm run test:integration`, `npm run assets:characters`,
  `npm run assets:validate` and the [production asset benchmark](../asset-pipeline.md).
  Document commands and versions actually exercised. Use an isolated server and disposable
  database for [operations replays](../operations.md#verification-recipes).
- [x] Extend the existing browser replay harness for the hangar round trip, surface excursion,
  interruptions and population tests. Use ordinary UI and keyboard input. Check cockpit and
  chase before and after walking, small desktop windows, focus loss and renderer recovery.
  Confirm the unsupported-device notice still precedes flight and character loading.
- [ ] Profile the same approach in flight only, with seated pilot, walking alone, with Pip
  and Socket, at the population cap and after returning to flight. Repeat the surface route.
  Record hardware, preset, browser and viewport. Separate cold decode and uploads from
  60-second foreground runs at 1920×1080 CSS and DPR 1.5. Report frame p50, p95 and p99,
  worst transition, draws, triangles, skinned vertices, active mixers, peak resident rooms,
  missed terrain tiles, memory estimates and post-disposal retention.
- [ ] Preserve the flight reference of 180 draws and 350k triangles, DPR cap and 32 MiB
  incremental planetary limit. Establish a separate measured character and interior budget
  after the first hangar visit. Document any overrun before expanding population or room count.
  Repeat at least ten boarding cycles and five realm switches in default Vite mode. Investigate
  accumulating resources and compare steady state with the original flight baseline.
- [x] Publish a site and hull support matrix, controls, asset credits, actual measurements,
  failures and untested cases. Update the manual and architecture when the behavior ships.

**Ready for [13.9](milestone-13.9.md)** when a new pilot can complete the continuous hangar visit, walk
from a supported surface pad to a reachable contact, return to the same ship after a reload
and resume normal flight. Demonstrate that a new person or terminal can use a stable local
anchor and the shared interaction rules without adding a mission-specific movement path.
