# Extended playtest and improvement log

The session ran for about two hours from 15:46 CET on 25 December 2026. Starting from `8784b36`,
the playtest found and fixed a visible terrain gap, a flight session that survived a failed
renderer, and misleading landing and docking cues. The baseline used an isolated checkout with
disposable Chromium profiles and a loopback authority. Browser captures and raw measurements are
under `test-results/extended-playtest/`.

## Environment

- Google Chrome 159.0.8154.113 using ANGLE Metal on Apple M2 Pro, 32 GiB, macOS 26.6.2.
- Browser baseline from Vite development mode with Fast Refresh disabled. The reference capture
  uses High graphics, 1920 × 1080 CSS pixels, DPR 1.5, 12 seconds of warm-up and 60 seconds measured.
- Main Universe contains the ten charted systems. Seven development realms cover navigation,
  ship handling, atmosphere and terrain, cities, docking, combat, rings and multiplayer.
- Existing verification can stage orbital approaches through development scenarios and drive
  ordinary controls with Playwright. Main gameplay has no developer flight controls. The normal
  browser HUD, screenshots and Chrome performance tools are the Main evidence sources.

## Coverage and timing

| Activity                         | Observed time and scope                                                                                                                                                                                                                                                                                                                               |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Continuous Main gameplay         | 30 min 5 s on the baseline and 40 min 3 s on the candidate. Across those sessions, 69 min 4 s were inside recorded gameplay actions. Four separate one-minute Main benchmark flights also used normal controls.                                                                                                                                       |
| Test Realm gameplay              | Roughly 8 min 41 s of sampled movement, live encounters, docking or jumping within 14 candidate lab benchmark captures. This measures half-second samples with speed over 30 m/s, a live pilot and hostiles, or an active dock or jump. Other lab routes had separate logs, including landing and ascent, terrain reversals, combat, and multiplayer. |
| Automated measurement            | 36 one-minute capture windows across the realm, graphics, combat, CPU, hangar, Main, and GPU series. This includes the benchmark gameplay above and static controls. Warm-up, functional replays, and network load are excluded.                                                                                                                      |
| Visual inspection                | Five static spacecraft views spanned about 7 s. The representative style captures spanned about 77 s. Screenshot and consecutive-frame review took place alongside investigation.                                                                                                                                                                     |
| Investigation and implementation | Reproduction, code changes, profiling, and verification ran throughout the two-hour window, including while the endurance flights were in progress. These activities had no separate stopwatch.                                                                                                                                                       |

Only the two endurance sessions are combined into the 70 min 8 s Main total. Additional footage,
lab runs, and profiling often ran concurrently and appear separately in the evidence.

- 15:46–15:47 CET. Fresh Main entry, Solara → Vesper, sandbox visit and Main restoration passed.
- 15:47 CET. Fresh Main entry on the baseline, 1,148 ms to readiness in the 1600 × 900 run. Normal
  throttle, radial descent, chase/cockpit/rear cameras and the galaxy chart ran without browser
  errors. First impressions are in `baseline/first-impressions.json`.
- 15:58–16:28 CET. Continuous baseline Main session with a disposable profile.
- 16:03–16:06 CET. Reproduced Lyra coverage loss, replayed it after the fix and reversed it in the
  test realm.
- 16:08–16:19 CET. Flew the candidate Main route around Pelagos and confirmed continuous Lyra
  coverage during the handoff.
- 16:12–16:16 CET. Verified the three-client instance split, normal movement with test packet
  impairment, reconnect, authoritative respawn after a patrol kill and transfer to Vesper with a
  wing pilot still in Solara. Impairment settings were 160 ms latency, 45 ms jitter and 8% loss.
- 16:28–16:57 CET. Continued the matched benchmarks and controlled regression passes.
- 16:57–17:37 CET. Continuous candidate Main session while focused gameplay replays, fixes and
  production checks ran in separate clients.
- After 17:37 CET. Repeated the matched Main flight, hangar and forest benchmarks and reviewed
  the evidence.

## Scenario coverage

| Realm or fixture               | Exercised browser paths                                                                                                                                                                                                                                           |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Main Universe                  | Initial Solara flight, the ten-system circuit, maps and local targeting, chase/cockpit/rear cameras, Solara Orbital docking and departure, Pelagos descent and takeoff, Port Helios arrival and surface docking, Lyra terrain handoff, Vesper profile restoration |
| Flight & Ship Laboratory       | Marked inertial course, cold startup and full teardown                                                                                                                                                                                                            |
| Planetary Laboratory           | Pelagos high orbit, cloud deck, low-orbit survey descents and Western Ridge, both directions of the Lyra terrain handoff, short controlled flight at Concord, Cairn, Serein, Rime, Pyra, Lyra and Nacre                                                           |
| Capital & Weather Laboratory   | Port Helios district-streaming flyover and overcast approach, Serein city at day, dawn, dusk and night                                                                                                                                                            |
| Docking Laboratory             | Solara Orbital hangar, Vesper external berth, Pelagos surface berth                                                                                                                                                                                               |
| Combat & Debris Arena          | Finite practice destruction, five-pilot hostile encounter, fixed debris traversal                                                                                                                                                                                 |
| Hyperspace & Multiplayer Range | Injected destination failure, Solara → Vesper → Aether → Solara circuit, scoped rooms, latency and loss, reconnect, respawn and network travel                                                                                                                    |
| Experimental Sandbox           | Asteroid reconfiguration, scenario reset and Main isolation during launcher switching                                                                                                                                                                             |
| Fixture-assisted checks        | Above/inside/below clouds, local weather, Serein day/night cycle starts, repeated world resource checks and High/Low clients at the same authority altitude                                                                                                       |

New controlled reproduction **Lyra → Pelagos · terrain handoff** lives in the existing Planetary
Laboratory. The standard `terrain` suite drives both directions using R/V. The `main-landing` suite
uses visible cues from a fresh Main start. The ordinary main gameplay and the lab tests share the
same production terrain, flight and readout logic.

## Investigation log

| ID     | Severity | Realm and scenario                              | Observation and reproduction                                                                                                                                                                                                    | Status                                                                                        |
| ------ | -------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| HUD-01 | P2       | Main Universe, Solara → Pelagos cockpit descent | At 1600 × 900 CSS pixels, `-800.0 m/s` wrapped the unit beneath the value on the right-hand instruments. Bright land also reduced the legibility of nearby navigation and docking text. See `baseline/solara-cockpit-turn.png`. | Confirmed                                                                                     |
| LOD-01 | P2       | Main Universe, fresh Solara arrival             | Pelagos showed a visible stipple as low detail terrain emerged above the ocean. The shapes and shading differ between the still-fading globe atlas and the full terrain.                                                        | Reproduced independently of LOD-02.                                                           |
| LOD-02 | P1       | Planetary Laboratory and the Main Universe      | Lyra briefly became transparent when its patches were retired in favor of Pelagos. The globe continued to discard pixels as though the outgoing patches still covered them.                                                     | Fixed. Controlled climb went from 36 affected frames to zero.                                 |
| HUD-02 | P2       | Planetary Laboratory, Rime at low altitude      | Aft and low target cues crossed the digits and throttle on 1600 × 900 and 1024 × 680. Their projection used the full camera perimeter.                                                                                          | Fixed and measured on both viewport sizes.                                                    |
| HUD-03 | P2       | Main Universe, normal Solara start to Pelagos   | A steady descent reached the pad with adequate speed and excessive bank. Guidance reported “Level with horizon” without giving a direction.                                                                                     | Fixed. The Main replay touched down and took off.                                             |
| HUD-04 | P2       | Main Universe, Port Helios Spaceport            | The station panel offered automatic docking at 3.3 km from Port Helios, with the nearest free approach outside the 2.5 km request envelope.                                                                                     | Fixed. The approach now shows the range or speed requirement until a free berth is available. |
| RUN-01 | P1       | Planetary Laboratory, WebGL context loss        | Chromium lost the graphics context while W was held. Flight stayed active and the ship continued accelerating.                                                                                                                  | Fixed. The session returns to realm selection and a fresh flight starts at rest.              |

Additional findings

- **PERF-01 · P2.** The marked acceleration course held 60.0 FPS with no generation jobs. Its
  scene nevertheless started two planetary workers on each mount. Worker startup is now conditional
  on terrain. A browser check at one second after readiness measured two workers before and zero
  after in the Flight Range. Planetary Laboratory started two in both builds. Every exit returned
  to zero workers.
- **BENCH-01 · P2.** The `capital-flyover` authored baseline finished landed. Its metrics include
  flying and grounded frames. The preset's berth-relative pitch pointed the sustained course toward
  the surface. The level berth-relative start stayed airborne for all 60 seconds, traveled 14.8 km
  and streamed districts. Treat its final benchmark as a corrected scenario.

## Reproductions and fixes

### Terrain handoff

Start **Planetary Laboratory → Lyra → Pelagos · terrain handoff**. Select the rear view with C
twice and hold R. At roughly 34 km above Lyra, the terrain selector hands control to Pelagos.
Before the fix, the outgoing terrain component unmounted as soon as the selector changed. The
globe kept the old dissolve progress for another 0.6 seconds. A read-only renderer probe observed
36 such frames during a 1,083-frame climb. The screenshot showed stars through most of the moon.

`SystemScene` now restores the outgoing globe while its patches are still mounted, then retires
those patches and starts the incoming body's terrain. Lyra stayed solid throughout the identical
replay with zero gaps in 1,120 samples. The `terrain` suite also reversed the handoff with V
and confirmed the planet-to-moon transition. A separate 10 min 47 s flight started from the normal
Solara spawn and flew around Pelagos to Lyra using the standard keyboard. The rear view showed
Lyra intact during reassignment, with zero gaps in 1,597 samples.

- [Synchronized side-by-side clip](../../test-results/extended-playtest/lyra-transition-video/lyra-handoff.mp4)
- [Side-by-side frame](../../test-results/extended-playtest/lyra-transition-video/handoff-comparison.png)
- [Lab before](../../test-results/extended-playtest/repro-before/lyra-handoff.png)
- [Lab after](../../test-results/extended-playtest/repro-after/lyra-handoff.png)
- [Main after](../../test-results/extended-playtest/candidate/main-lunar-route/after-main-lyra-handoff.png)

### Flight display

At around 760 m/s of downward speed above Pelagos, the right instrument's number and unit occupied
different lines on both desktop sizes. The speed readout now uses whole metres per second at and
above 100 m/s, preserves tenths near touchdown, and keeps the value together with its unit. The
right panel also uses a dark gradient to keep guidance legible over sunlit terrain. The normal
Solara start now keeps the readout aligned at both tested viewport sizes.

The navigation overlay now takes its bottom clearance from the measured flight instruments.
Targets in that band stay selectable and get an edge cue. In the Rime replay, the lowest measured
cue moved from y=854 to y=711 against instruments beginning at y=717 in the 1600 × 900 capture.
At 1024 × 680 it moved from y=634 to y=494, with instruments beginning at y≈500. A resize observer
updates the inset when the instrument layout changes.

- [Main descent before](../../test-results/extended-playtest/baseline/main-instruments/pelagos-main-1600.png)
- [Main descent after](../../test-results/extended-playtest/candidate/main-instruments/pelagos-main-1600.png)
- [Rime at 1024 × 680 before](../../test-results/extended-playtest/baseline/hud-markers/rime-flight-1024.png)
- [Rime at 1024 × 680 after](../../test-results/extended-playtest/candidate/hud-markers/rime-flight-1024.png)

The normal Main arrival faces Solara Orbital and is banked relative to the Pelagos pad. In the
first unassisted descent the ship reached minimum clearance and stayed there while V was held.
The speed limits were safe and the original guidance reported “Level with horizon”. The flight
instruments now use the terrain normal, expressed in ship axes, to display the next roll or pitch
input and approximate correction in degrees. The public keyboard replay held V, followed the
on-screen cues, and landed in 43.2 seconds from the first descent input. G brought the ship back
to flight. Landing and takeoff also suppress the handling label that previously displayed “Combat”
when the Sublight ship stopped actively controlling its speed.

- [Roll cue on the Main approach](../../test-results/extended-playtest/candidate/main-landing-suite-confirmed/pelagos-attitude-cue.png)
- [Level on the Pelagos pad](../../test-results/extended-playtest/candidate/main-landing-suite-confirmed/pelagos-main-touchdown.png)

### Docking availability

The first unaided Port Helios attempt reached a nearby district, but G correctly declined the
request from outside the docking range. The panel still displayed “G / Automatic docking”. It
now counts free berths and shows the nearest free approach distance against the request range,
or the berth-relative speed requirement. It shows the G prompt when the readout qualifies. The
same free-berth calculation also drives the existing contextual controls. The Main replay used
this feedback to approach the city, reach a qualifying berth, dock at Port Helios Spaceport and
undock. From the standard Solara arrival, the complete route took 2 min 9 s. The city opened all
16 detailed districts during the approach.

- [Original Port Helios guidance](../../test-results/extended-playtest/candidate/main-capital/port-helios-diagnostic.png)
- [Range displayed before the request](../../test-results/extended-playtest/candidate/main-capital-docking/outside-docking-range.png)
- [G prompt displayed inside the docking envelope](../../test-results/extended-playtest/candidate/main-capital-docking/ready-for-docking.png)
- [Docked at Port Helios on the Main route](../../test-results/extended-playtest/candidate/main-capital-docking/port-helios-docked.png)

### Renderer failure during flight

Chromium's WebGL test extension reproduced context loss in the Planetary Laboratory. On the
baseline, rendered output stopped while simulation time advanced another 1.42 seconds and the
ship accelerated from about 142 to 535 m/s. The canvas and both terrain workers were still
present. The canvas now reports context loss to the existing renderer failure path. The test
returns to realm selection, removes the canvas, releases both workers, and starts a fresh flight
at rest. The induced loss produced one Three.js teardown warning and zero page errors in the
successful replay. A separate two-client check confirmed the online room dropped the failed seat,
kept the wing pilot connected, and accepted a fresh join from the failed pilot. The production
Main launcher also recovered at 1024 × 680 in its own browser check. During Main hyperspace,
losing the context before commit kept Solara saved. Losing it during Vesper’s exit recorded
Vesper as the safe arrival. Both cases re-entered the expected system.

- [Baseline context-loss measurements](../../test-results/extended-playtest/baseline/context-loss/context-loss.json)
- [Candidate restart and release measurements](../../test-results/extended-playtest/candidate/context-loss/context-loss.json)
- [Candidate realm selection notice](../../test-results/extended-playtest/candidate/regression/context-loss/context-loss-notice.png)
- [Two-client recovery trace](../../test-results/extended-playtest/candidate/online-context-loss/online-context-loss.json)
- [Context loss before and after jump commit](../../test-results/extended-playtest/candidate/main-jump-context-loss/main-jump-context-loss.json)

## Continuous Main flight and resource checks

The frozen build stayed in one Main session for 30 min 5 s. Browser-driven controls completed 94
segments, including assisted docking and undocking at Solara Orbital, 40 local flight segments,
13 combat-input segments and 40 jumps. The route made four circuits through Vesper, Aether,
Nivalis, Meridian, Kharon, Ignis, Elysion, Pelagia, Umbra and Solara. The run logged no failed
segments and no browser errors. Combat segments exercise mode changes and weapon input. The encounter verification separately
tracks damage, destruction and respawn.

The candidate stayed in one Main session for another 40 min 3 s. It completed 126 segments,
including 53 jumps, 54 local flight passes, 18 combat-input passes, and the initial Solara Orbital
dock and departure. All ten charted systems were visited and five full circuits returned to
Solara. The two endurance runs logged 70 min 8 s of non-overlapping Main session time and
69 min 4 s inside recorded actions. The candidate logged zero failed segments, errors or warnings.
Its live JS heap ranged from 31.2 to 68.9 MiB and finished at 45.6 MiB. Checkpoints peaked at 254
geometries and 13 textures, the same peak counts as on the baseline, and used two workers. On the
five completed returns to Solara, the sampled heap ranged from 32.8 to 39.7 MiB before collection.
The candidate session began before the renderer-loss and berth-guidance patches. Those later
paths have their own Main, production and focused regression checks.

At baseline checkpoints, Chrome's live JS heap ranged from 30.3 to 69.8 MiB and finished at 36.4 MiB.
The active scene consistently had two workers. Checkpoints reached 254 renderer geometry objects
and 13 textures. These live, pre-GC heap observations include transitions and only indicate
bounded behavior during this window. They cannot establish GPU memory usage or rule out a leak.

Six launcher switching cycles returned to the same 1,060 DOM nodes and 214 listeners after
collection, with no remaining canvas or workers. Collected JS heap ranged from 19.0 to 20.4 MiB and
ended at 20.1 MiB. In the separate authority-fixture route, returning to Vesper used approximately
8.24 MiB of tracked planetary visuals at each visit. The two Solara returns both used 11.07 MiB.
Renderer texture counts also returned to 11 in Vesper and 15 in Solara.

- [Baseline Main endurance log](../../test-results/extended-playtest/baseline/endurance/endurance.json)
- [Candidate Main endurance log](../../test-results/extended-playtest/candidate/endurance/endurance.json)
- [Realm switching log](../../test-results/extended-playtest/candidate/switching/smoke.json)
- [Repeated world resources](../../test-results/extended-playtest/candidate/qa-seamless-memory/candidate.json)

## Visual and flight observations

- **First flight.** The launcher makes the Main Universe the primary action, and the contrast
  between Pelagos and the station gives the new pilot two visible destinations. The map and
  contextual key prompts exposed the travel and docking paths. Once descent began, the player
  needed to infer how the ship's world-relative attitude related to the landing surface. The
  directional landing correction now resolves that uncertainty near touchdown.
- **Wider space.** The dark cockpit rim frames the planet well in chase and cockpit views. Nacre's
  rings remain a clear landmark from a moving ship. In the sampled pass, dust and ring bands
  carried depth cues during the turn at about 1,200 m/s. The strong contrast between Lyra close up
  and Pelagos around the same waypoint gave the most convincing scale in the session.
- **Low flight.** Pelagos' ridge profiles, Serein's coastal haze and Rime's ice were easy to tell
  apart from the cockpit. The Lyra horizon felt distinct in the absence of an atmospheric limb.
  At low daylight angles the palette can become very muted, and cloud billows are broader than
  the underlying terrain features. Reef and coastline color looked flatter during the cold atlas
  blend than during the warm approach.
- **Forest continuity.** Consecutive flight captures from the forest edge into Port Helios
  retained terrain coverage. At 550–900 m/s below 10 m of altitude, decorative trees crossed the
  camera and their proximity made the dither pattern conspicuous. This deliberately extreme pass
  briefly reached 350,366 triangles, slightly above the 350k reference budget. The transition
  narrowed as the ship reached the city boundary. Photo evidence comes from three consecutive
  frames at [550 m/s](../../test-results/extended-playtest/candidate/qa-environment-flight/candidate-flight-03.jpg),
  [720 m/s](../../test-results/extended-playtest/candidate/qa-environment-flight/candidate-flight-04.jpg)
  and [902 m/s](../../test-results/extended-playtest/candidate/qa-environment-flight/candidate-flight-05.jpg).
- **Cities and stations.** Serein's offices and approach roads read clearly at dusk. Window glow
  kept the blocks recognizable at night. The silhouettes remain repetitive at low altitude.
  Solara Orbital's berth signage and station lights made the hangar direction clear. Holding W
  straight through dense Port Helios from the weather preset hit a building. That test reproduced
  physical city collision during a weather run.
- **Controls.** Persistent Sublight throttle and radial coasting support sustained approaches.
  The fresh Solara pose makes deliberate use of roll and pitch necessary for touchdown. Menus,
  camera changes and context cues continued working during repeated play. Narrow windows put
  greater pressure on the left combat and right approach panels than on the main instrumentation.
- **Combat and progression.** The finite drone is reproducible and the arena patrol applies
  pressure quickly. The short online patrol exposure produced real shield and hull loss. The
  navigation chart and facility network make measurable travel goals, with missions and long-term
  progression still outside the current game scope.

Representative visual captures include [Nacre during flight](../../test-results/extended-playtest/candidate/visual-survey/nacre-after.png),
[Pelagos under the clouds](../../test-results/extended-playtest/candidate/qa-seamless-atmosphere/candidate-cloud-below.jpg),
[Serein at day](../../test-results/extended-playtest/candidate/city-survey/day-arrive.png),
[Serein at night](../../test-results/extended-playtest/candidate/city-survey/night-arrive.png) and
[Solara Orbital docked](../../test-results/extended-playtest/baseline/endurance/endurance-solara-hangar.png).

## Flight, recovery and audio checks

- **Hyperspace interruption.** Escape held the accelerating tunnel in the range. M stayed blocked
  while the jump was active. Cancelling during transit retained Solara, and cancelling immediately
  after the world commit retained the safe Vesper arrival.
- **Thrust and braking.** The inertial course reached 2,000 m/s in Sublight and 3,000 m/s in Boost.
  Releasing Shift retained the selected boost. Opening the offline flight menu froze world time.
  Closing it returned to flight at the selected speed. Full braking brought the ship to 0 m/s.
- **Pause and focus.** The offline flight stopped advancing when the browser tab lost focus and
  resumed on return. The first runs retained Playwright’s default focus emulation and kept the
  flight tab focused. Disabling that emulation produced an actual browser focus change and the
  game clock held at 0.675 s while paused. An injected blur and focus pair also exercised the
  event handlers.
- **Altitude reversal.** The fixture-assisted continuous Pelagos route landed, took off, and
  climbed back to 21.03 km with R. The same browser checked graphics controls, scanline toggling
  and chart keyboard focus in a smaller desktop viewport. Several shorter reversals over Western
  Ridge kept terrain coverage while the input changed sign.
- **Docking cancellation.** Manual yaw and the local chart each cancelled an approach at Solara
  Orbital. A third request secured the berth, and undocking cleared it normally.
- **Main combat.** The Solara practice drone was destroyed with the cannon. The following live
  five-contact patrol recorded two kills across the missile and railgun passes. A flak pass tested
  the fourth weapon input and the close-range HUD. The online impairment run separately observed
  a destroyed pilot and authoritative respawn.
- **Audio signal.** An analyser sampled the existing flight mix output. Average RMS rose from
  0.0045 at idle to 0.0263 at full Sublight and 0.0468 in the boost segment. Cannon and hit cues
  reached a sampled peak of 0.223 relative to full scale. Both observed flight audio contexts
  closed on realm exit. This verifies playback and measured signal changes in Chrome.
- **Resource lifecycle.** A separate browser performed 12 resets each in the Planetary Laboratory,
  Capital Laboratory and Debris Arena. All 36 resets launched, with no worker failures. The
  planetary and capital scenes had two workers, the terrain-free debris scene had zero, and each
  realm exit released all workers and the active flight view.
- **Exterior inspection.** Five camera positions covered close profiles, nozzle detail and a
  210 m exterior view. The Kestrel's spaced pairs of engine pods read clearly in profile. The
  far silhouette retained the same shape. This was static inspection time.

- [Jump pause and cancellation](../../test-results/extended-playtest/candidate/jump-recovery/jump-recovery.json)
- [Main cannon and patrol](../../test-results/extended-playtest/candidate/main-combat-confirmed/main-combat.json)
- [Controls and audio measurements](../../test-results/extended-playtest/candidate/flight-audio/controls-audio.json)
- [Docking cancellation and retry](../../test-results/extended-playtest/candidate/docking-cancellation-confirmed/docking-cancellation.json)
- [Browser tab switch](../../test-results/extended-playtest/candidate/focus-tab-switch/focus-events.json)
- [Online tab switch](../../test-results/extended-playtest/candidate/online-focus/online-focus.json)
- [Scenario reset stress log](../../test-results/extended-playtest/candidate/reset-review/reset.json)
- [Kestrel exterior](../../test-results/extended-playtest/candidate/ship-inspection/quarter.png)

## Multiplayer and authority

Three independent browser contexts verified room membership and Main/Test isolation. The impaired
client moved under keyboard control through 160 ms latency, 45 ms jitter and 8% packet loss,
rejoined the same room in 281 ms after a local drop and transferred into Vesper. A patrol killed the
pilot during the impaired pass. Respawn came from the authority, and the wing pilot stayed in
Solara. The matching-height fixture placed two clients at about 120 m above Pelagos. High detail
rendered 135 terrain patches and Low detail rendered 90. Their reported altitudes differed by about
2 cm across the adjacent samples. This supplies a rendering/simulation comparison at one staged
location.

The local 2-, 8- and 16-client load runs used 20 seconds per population at each of Low Flight,
Station and Descent. The heaviest observed case was the 16-client station run. It sustained
29.95 Hz with 11.94 ms mean tick time, 34.83 ms maximum tick time and one overrun. Input acknowledgements
had a 59 ms p95. Clients received 867.6 KiB/s each, RSS was 212.9 MiB, and the load process used 57.9%
of one core. The 16-client low-flight and descent runs had no overruns and averaged 6.52 ms and
2.61 ms per tick respectively. The authority and SDK clients ran in the same process on this laptop with loopback traffic.
These are short authority load measurements, separate from the desktop frame benchmarks.

- [Impairment and reconnect trace](../../test-results/extended-playtest/candidate/network-impaired-recovery/network-impairment.json)
- [High and Low client comparison](../../test-results/extended-playtest/candidate/qa-seamless-multiplayer-retry/candidate.json)
- [Low-flight load](../../test-results/extended-playtest/candidate/load/low.log), [station load](../../test-results/extended-playtest/candidate/load/station.log), [descent load](../../test-results/extended-playtest/candidate/load/descent.log)

## Matched realm benchmarks

High graphics, 1920 × 1080 CSS pixels, forced DPR 1.5, 2880 × 1620 native buffer, 12 seconds
of warm-up and 60 seconds measured. Arrow pairs read baseline → candidate. The two orbit ranges
are different tests: the high-orbit capture is stationary and the low-orbit capture holds V to
touchdown. Timings are local headless Chrome with the display-paced browser clock.

| Scenario                 |   Average FPS |      p50 ms |      p95 ms |      p99 ms |    1% low FPS | Frames >33.4 ms | Peak draws |    Peak triangles |
| ------------------------ | ------------: | ----------: | ----------: | ----------: | ------------: | --------------: | ---------: | ----------------: |
| Flight range, stationary | 60.00 → 60.00 | 16.7 → 16.7 | 19.0 → 18.3 | 21.2 → 18.8 | 46.55 → 52.67 |           0 → 0 |    30 → 30 |     6,270 → 6,270 |
| High orbit, stationary   | 60.00 → 60.00 | 16.7 → 16.7 | 19.1 → 18.3 | 21.5 → 18.7 | 44.52 → 52.65 |           0 → 0 |      7 → 7 |   30,108 → 30,108 |
| Pelagos descent          | 59.99 → 60.00 | 16.7 → 16.7 | 18.6 → 18.3 | 21.2 → 18.6 | 43.34 → 52.09 |           1 → 0 |    92 → 92 | 138,274 → 138,274 |
| Solara hangar            | 59.79 → 59.89 | 16.7 → 16.6 | 19.1 → 18.6 | 28.7 → 28.9 | 32.68 → 32.28 |           3 → 2 |  105 → 105 | 120,042 → 120,042 |
| Solara → Vesper jump     | 59.74 → 59.72 | 16.7 → 16.7 | 18.5 → 18.3 | 19.9 → 18.8 | 34.63 → 36.32 |           8 → 8 |    22 → 22 |   84,730 → 84,730 |
| Debris field             | 60.00 → 60.00 | 16.7 → 16.6 | 19.0 → 18.3 | 21.8 → 19.0 | 44.58 → 51.93 |           0 → 0 |    33 → 33 |     7,650 → 7,658 |

Scenario readiness ranged from 869 to 910 ms on the baseline and 862 to 904 ms on the candidate
across these paired routes. Heap snapshots varied between runs. For example, descent finished at
93.04 → 88.61 MiB and high orbit at 90.59 → 103.71 MiB. The highest tracked detail allocation
was about 10.8 MiB in both descent runs. Jump allocation peaked at 0.74 → 3.38 MiB and the two
landed destination views both settled at 21 geometries, nine textures and an empty generation
queue. During the exit, the candidate queued up to three jobs. Jump stalls are still observable
at the same count in this viewport. Hangar p99 also remained near 29 ms.

The final hangar repeat ended docked with 100 hull and an empty generation queue. It measured
59.17 FPS, 24.8 ms p99, 32.27 FPS for the 1% low, and seven intervals above 33.4 ms. Its p99 was
lower and it had more long intervals than the first candidate sample. The docking route still
has visible timing variability. [Final hangar capture](../../test-results/extended-playtest/candidate/regression/hangar-benchmark/docking-lab-hangar.json).

The corrected Port Helios route stayed airborne for all 60 seconds and streamed all 16 districts
at peak. It reached 60 FPS with a 18.4 ms p95, 21.6 ms p99, 92 peak draws and 186,780 peak triangles.
The baseline fixture pitched into the surface, and its window mixes flight and grounded samples.
Its 60 FPS and 20.1 ms p99 describe that distinct trajectory. Benchmark JSON now records the
actual path, speed, flight phase, hull, contacts and streaming backlog at half-second intervals.

### HUD CPU profile

The development profile of the same low-orbit descent spent 6.50 s in the JSX development runtime
before and 4.94 s after, out of 60.2 s captured each time. Assigning samples to the closest project
frame, `NavigationMarkers.tsx` went from 1.02 s to 0.05 s, `SegmentReadout.tsx` from 0.48 s to
0.12 s, and `CollisionGuidance.tsx` from 0.53 s to 0.03 s. Those components and the ship schematic
now skip React renders when their props remain stable. The flight HUD still publishes telemetry,
and the marker and collision projections continue updating independently through their refs. The
JSX figure describes development overhead. Production uses a different JSX runtime.

- [Baseline CPU profile](../../test-results/extended-playtest/profile-before/planetary-lab-low-orbit.cpuprofile)
- [Candidate CPU profile](../../test-results/extended-playtest/profile-after/planetary-lab-low-orbit.cpuprofile)

The five-hostile arena benchmark included player deaths and respawns, so it captures active
maneuvering, gun input and the aftermath together. The paired samples spent approximately 29 s
with live hostiles and a live pilot. Average FPS was 59.93 → 59.95, p99 was 21.1 → 19.2 ms,
and both captures peaked at 53 draws. The debris-field row covers traversal and collision scenery.

## Graphics presets on Western Ridge

Each route crossed terrain distances with alternating climb and descent inputs. DPR was forced
to the same 1.5 for this comparison. Normal gameplay also varies resolution by preset.

| Preset | Average FPS | p95 ms | p99 ms | 1% low FPS | Peak draws | Peak triangles | Peak tracked MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | 60.00 | 18.4 | 18.7 | 52.27 | 55 | 94,500 | 7.97 |
| Medium | 60.00 | 18.4 | 18.7 | 52.66 | 65 | 103,116 | 9.17 |
| High | 60.00 | 18.3 | 18.7 | 50.63 | 73 | 106,312 | 10.54 |
| Ultra | 58.55 | 23.6 | 35.2 | 27.84 | 81 | 110,654 | 10.54 |
| Adaptive | 60.00 | 18.3 | 18.6 | 52.73 | 73 | 106,392 | 10.54 |

Ultra showed a longer frame-time tail on the same route even though geometry and memory stayed
well within the reference budgets. The High forest motion sample peaked near 319k triangles and
11.3 MiB. The live draw figures include visible work and the memory figures count tracked planetary
resources, including their overlap during streaming. After entering a more detailed area, the
selector can want 32 scenery tiles and retain up to 64 across both tiers while older tiles fade.

## GPU and CPU motion sample

The fixture-assisted forest pass staged the ship once, then used normal throttle and braking.
The browser recorded 60-second foreground intervals and sampled elapsed WebGL time on 120 frames
per run. At the actual 1920 × 1080 drawing buffer, the runs measured 59.95 and 59.99 FPS. Sampled GPU
p50 went from 13.34 to 12.77 ms and p95 from 27.39 to 22.63 ms. Main-thread work measured by
Chrome TaskDuration went from 4.34 to 4.08 ms per frame. The peak draw load was 69 draws and 316,606
triangles before, and 70 draws and 318,528 triangles after. Peak tracked planetary allocation was
11.34 and 11.28 MiB. Both pilots reached 1,843 m/s. These are individual captures of a changing
scene. The GPU timings describe the sampled draw interval, and run-to-run streaming can affect
these values. The separate realm matrix uses a 2880 × 1620 drawing buffer.

- [Baseline GPU sample](../../test-results/extended-playtest/baseline/qa-gpu-motion/baseline.json)
- [Candidate GPU sample](../../test-results/extended-playtest/candidate/qa-gpu-motion/candidate.json)

## Forest GPU controls

One additional series held the camera at the same forest fixture and used Custom with High settings
as the reference. Each variation changed one visible graphics control to Low and kept the
1920 × 1080 drawing buffer. The GPU timer samples were 120 per capture.

| Control                | GPU p50 ms | GPU p95 ms | Peak triangles |
| ---------------------- | ---------: | ---------: | -------------: |
| High settings          |      15.27 |      25.60 |        322,597 |
| Cloud detail Low       |      13.45 |      25.73 |        322,597 |
| Terrain materials Low  |      13.95 |      26.53 |        322,597 |
| Vegetation density Low |      12.42 |      14.59 |        316,514 |

Vegetation density produced the largest reduction in GPU time in the first series. In a separate
repeat with the order reversed, High settings and Low vegetation measured 13.67 → 13.03 ms GPU p50
and 21.57 → 21.49 ms p95. Peak draw calls went from 88 to 81 and triangles from 327,077 to 316,514.
The median GPU time fell in both pairs, while the p95 improvement varied from 11.01 ms to 0.08 ms.
Foliage coverage merits profiling across viewpoints before assigning the frame-time tail to it.

- [First High settings capture](../../test-results/extended-playtest/candidate/gpu-ablation/default/default.json)
- [First Low vegetation capture](../../test-results/extended-playtest/candidate/gpu-ablation/vegetation/vegetation.json)
- [Repeated High settings capture](../../test-results/extended-playtest/candidate/gpu-ablation-repeat/default/default.json)
- [Repeated Low vegetation capture](../../test-results/extended-playtest/candidate/gpu-ablation-repeat/vegetation/vegetation.json)

## Normal Main flight at the reference resolution

An independent pair used the normal Solara arrival and keyboard-controlled descent, reversal into
climb, rear camera change and another descent. The initial viewport was warmed for 12 seconds. The
actual buffer was 2880 × 1620 in both runs, and the low point was about 1.1–1.2 km of altitude above
Pelagos. The two 60-second Chrome animation-frame windows measured 59.72 → 59.97 FPS, with p95
16.7 ms and p99 16.8 ms in both. The 1% lows were 40.56 → 56.43 FPS, and there were three → one
intervals over 33.4 ms. The longest single interval was 249.9 → 50.0 ms. Chrome's main-thread
TaskDuration was 4.60 → 4.22 ms per frame. Treat the very longest interval as a single event.

A second isolated pair repeated the normal Main inputs after the last fixes. It again measured
16.7 ms p95 and 16.8 ms p99 in both builds. Main-thread work was 4.60 → 4.08 ms per frame and the
1% lows were 56.44 → 57.94 FPS. The 249.9 ms outlier from the first baseline pass did not reproduce.
The largest interval in either replay was 33.3 ms and occurred around the switch to rear view.

- [Baseline Main flight sample](../../test-results/extended-playtest/baseline/main-benchmark/main-benchmark.json)
- [Candidate Main flight sample](../../test-results/extended-playtest/candidate/main-benchmark/main-benchmark.json)
- [Baseline repeat with input timestamps](../../test-results/extended-playtest/baseline/main-benchmark-repeat/main-benchmark.json)
- [Candidate repeat with input timestamps](../../test-results/extended-playtest/candidate/main-benchmark-repeat/main-benchmark.json)

## Verification record

- `npm run check` passed with 811 tests across 53 files, including lint, type checking and the
  production build. Vite retained its large-chunk advisory for the scene bundles.
- `npm run test:integration` passed 11 real-socket tests. The loopback load pass covered 2, 8 and
  16 clients across three scenarios.
- The production launcher ran at 1024 × 680. Phone and tablet emulation both showed the desktop
  notice and fetched no flight bundle, terrain worker or ship model in the browser resource log.
- The browser suite verified Main profile restore, two cockpit descents in the planetary realm,
  the Main touchdown and takeoff, both terrain transfers, dock and combat gameplay, injected
  travel failure, room isolation, and the renderer loss recovery path.
- This session used browser-controlled inputs and local Chrome diagnostics. Rendering and resource
  figures apply to the observed macOS/ANGLE Metal setup. Speaker sound, native desktop focus changes, other GPU families, other browsers, and internet
  multiplayer conditions require their own checks.

## Remaining issues and follow-ups

| Priority and finding                       | Player impact and reproduction                                                                                                                                                                   | Follow-up and scope                                                                                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2 · Cold Pelagos shoreline stipple        | On the first Main frame sequence, the still-fading orbital height atlas and incoming terrain intersect the same ocean at different heights. The visible checker lasts through the cold dissolve. | Align the orbital shoreline approximation with the root patches before mixing coverage. Medium rendering change. Local visual polish priority.                 |
| P2 · Ultra and heavy foliage GPU tail      | Western Ridge on Ultra measured a 35.2 ms p99. Lower vegetation density reduced median GPU time in both forest pairs, with a variable effect on the p95.                                         | Repeat across viewpoints and systems, then profile foliage fragment coverage before changing the High or Ultra art. Medium rendering work.                     |
| P2 · Station and jump frame spikes         | Recorded hangar approaches and Solara → Vesper jumps still included occasional intervals above 33.4 ms. The spikes varied across replays.                                                        | Capture frame traces with docking and jump phase timestamps to separate traversal, resource preparation and camera costs. Medium profiling and rendering work. |
| P2 · Dense station-room bandwidth          | Sixteen close clients near the station averaged about 868 KiB/s down each in the local load. Real network play may be sensitive to this profile.                                                 | Review repeated snapshot fields and relevance tiers, then run representative non-loopback measurements. Capacity claims depend on that work.                   |
| P3 · City close-up variation               | The distinct skyline works from the Port Helios pad, while repeated facades are easy to spot during low city flight.                                                                             | Expand deterministic building silhouettes and facade variation within the shared render/collision budget. Medium art and content work.                         |
| P3 · Attitude awareness earlier in descent | The late landing cue is actionable. A pilot banked relative to the planet still sees world heading and pitch until the local guidance becomes relevant.                                          | Consider a compact surface-relative horizon indication for atmospheric flight. Small presentation work after another camera and HUD review.                    |

The remaining graphics and HUD work can follow normal gameplay milestones. The local station
load result needs representative network and deployment measurements before a public multiplayer
capacity commitment.
