# Event Horizon playtesting

Use a desktop browser with WebGL 2 and a keyboard. Run `npm ci` and `npm run dev`, then open the
printed URL. Select a realm to load its flight deck. The production build offers the Main Universe.
The Vite development build also offers the disposable Test Realms below. Press **Esc** and choose
**Return to realm selection** to leave. Loading can be cancelled from the loading screen.
Keep the default Vite mode for switching and memory tests. The optional `--mode editing`
enables React Fast Refresh, whose runtime retains unmounted Fiber canvas roots.

## Choose a realm

Scroll horizontally over the cards, use the mouse wheel or drag the bar beneath them.
Search matches all available realms, including Main. Click anywhere on a card to enter.
With a card focused, use Left/Right or Home/End to move between realms and Enter to launch.

| Realm                          | Use it to test                                                                                         | Starting scenarios                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Event Horizon — Main Universe  | Compatibility, full-distance travel, normal flight, landing and multiplayer                            | Existing ten-system galaxy, restored from the last visited system or started in Solara              |
| Flight & Ship Laboratory       | Acceleration, throttle, brakes, cameras, ship detail and engine effects                                | Marked inertial course and Kestrel orbit-camera inspection                                          |
| Planetary Laboratory           | Entry and ascent, LOD transitions, terrain coverage, landing and seven world archetypes                | Eight Pelagos starts, a Lyra → Pelagos handoff, Concord, Cairn, Serein, Rime, Pyra and Nacre        |
| Capital & Weather Laboratory   | City generation, district streaming, approach and weather                                              | Port Helios high approach, low flyover and active weather, plus Serein at day, dawn, dusk and night |
| Pad Landing Laboratory         | Assisted approach, pad reservations, geometry clearance and takeoff                                    | Solara Orbital hangar, Vesper external berth and a Pelagos surface pad                              |
| Combat & Debris Arena          | Practice, production AI patrols, collidable asteroid traversal and combat rendering                    | Open space with selectable hostile count and a fixed debris field                                   |
| Hyperspace & Multiplayer Range | Masked destination handoff, failure recovery, rings, reconnect, contention, PvP and cooperative combat | Solara, Vesper and Aether with shortened chart distances, plus a Nacre ring start                   |
| Experimental Sandbox           | Bounded experiments with debris and existing planetary and station layouts                             | Up to eight collidable rocks, Pelagos with custom altitude and heading, or Solara Orbital           |

## Set up and fly

1. Open **Esc → Laboratory**. Pick a scenario and choose **Start scenario**. Surface starts accept
   a bounded altitude and heading. Astronomical starts accept an explicit world time. Use **Reset
   scenario** to repeat the run with the same setup. Both actions create a new offline session.
2. Scenario starts place the ship directly in a validated reference frame. To test continuous
   motion, use this placement once at the beginning, close the menu, then use normal controls.
   Hold **V** from _Low orbit · descent_ to reach Pelagos Survey Base. Press **Tab** to take off from
   the landed state. **R** provides manual lift. Use **W/S** to adjust the speed setting during
   a flyover. Select a port and press **Enter** to land on a reserved pad.
3. For combat, set a patrol count or stage a stationary practice target through **Laboratory**.
   Close the menu to fly. **Space** fires in Combat and **N** cycles targets. Patrols can respawn
   during normal simulation. Use the practice target for an encounter with a finite endpoint.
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
5. In **Hyperspace & Multiplayer Range**, the **Fail next destination load** control arms one
   offline preparation failure. Open the galaxy map with **M**, select a destination and engage
   hyperdrive. The existing **Abort jump** action remains available from the flight menu. Use the
   same routes in the Main Universe to check normal chart distances and arrival conditions.

The labs use the existing Kestrel, atmosphere/weather models, terrain/city seeds, local spaceports,
station recipes and production simulation. Scenario settings change start conditions. Weather follows
its production clock and climate. Resource scheduling, frame timing and network arrivals can vary
across runs. Compare those separately from deterministic starting conditions.

## Spacecraft and shipyard testing

Use the **Spacecraft & Shipyard Laboratory** for disposable ship purchases, refits, a worn-hull
service case, emergency insurance, and repeatable space and Pelagos trajectories. Start a patrol
or practice target from the space course. For two-player testing, run the authority on loopback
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

Selectors include `[data-realm-id]`, `[data-active-realm]`, `[data-scenario]` and the accessible
control names. `window.eventHorizonLab?.status()` has a TypeScript `LaboratoryStatus` return type.
It reports the scenario, trajectory, system, world time, logical ship position, surface/pad/jump
state, hostiles, room and render diagnostics. The interface appears after a development Test Realm
renders and disappears on teardown. Actions go through the public keyboard and menu controls.

To check the production launcher and device gate, run `npm run build`, then `npm run preview` and
`npm run verify:realms -- http://127.0.0.1:43171 production`.

## Silver Run verification

Use Planetary Laboratory → Silver Run in the mist for the standard flight and Alder Bend at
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

The planetary course combines the showcase, vegetation, water, weather and Fleet Lab scenes.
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
**Hyperspace & Multiplayer Range**, open **Esc → Multiplayer**, and give both clients the same
instance name and distinct callsigns. A third client in the Main Universe shares no room with them.
Use another instance name to separate two test groups. The test panel offers bounded latency,
jitter and packet loss, plus a connection-drop action. Exercise port contention and reconnect
through normal controls. Use `npm run test:integration` for real-socket assertions or
`npm run verify:realms -- http://127.0.0.1:43170 network` for the three-browser-client check.
The test pilot selects **Vesper → Rime → Rime Survey** and presses **Enter**. The check waits
for the ship to dock at the spaceport in the destination room.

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


## Production Asset Laboratory

Enter the development realm from the desktop selector. Use Showroom for the reference catalogue,
LOD for forced tiers and the repeatable camera sweep, Materials for PBR channel inspection, and
Stress for instanced versus individual draw measurements. Run the asset benchmark after
`npm run assets:generate -- meridian-peregrine` to compare a fresh raw GLB with the production file.
See the [asset pipeline guide](../asset-pipeline.md).

## Aerial landscapes

Start **Planetary Laboratory**, press Escape, open Laboratory and choose the **Aerial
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

## Clouds and weather

In **Planetary Laboratory → Clouds and weather**, select **Thalassa · descend through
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

### Automatic pad landing

From the Solara start, lock Solara Orbital with **Tab**. Check that the ship stays stopped.
Press **Tab** again to engage autopilot. Verify that the ship accelerates without pressing **W**
and shows the berth under **Arrival / Land**. Wait for **Berth secured**. Repeat with a
multiplayer guest and hold **W** through the approach. A new movement command after clearance
should cancel an pad approach before touchdown.

Both flights reached Survey Hangar 1 in desktop Chrome on loopback with no console errors,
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

### Night flight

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
