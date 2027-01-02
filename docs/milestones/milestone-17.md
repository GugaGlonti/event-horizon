# Milestone 17 — Advanced Weather

**In progress · 7 of 8 phases verified** · [Milestone index](README.md) · [Roadmap](../roadmap.html) · [Clouds and weather](milestone-9.5.2.md)

Give pilots enough information to decide whether to approach, divert or wait. Weather should
change how a ship handles, what the pilot can see and what they find on the ground.

**Example flight.** Check the radar en route to Rime Survey. A moving snow front will cross
the port before touchdown. Compare the forecast with the ship's arrival time, hold outside
the strongest winds and watch the front pass over the approach lights. Land as visibility
improves. Walk outside to see where snow collected. A second pilot arriving later should
see the same storm farther downrange and the same snow cover at the port.

## Shared simulation

Extend the [climate profiles](../../src/engine/world/planetProfiles.ts) and
[weather queries](../../src/engine/planetary/environment.ts). Use body-local coordinates,
altitude, stable seeds and explicit simulation time. Give each weather event one identity
across the physical sample, sky, cloud shadows, instruments and forecasts. Keep the existing
clear, rain, snow, dust, sandstorm and ash conditions available.

Build each phase in Main. Missions and Test Realms can select a place, time and approach.
They must use the same weather as free flight. The server owns flight outcomes. Clients
can predict from shared inputs and display observations. Never derive forces or visibility
from rendered particles, frame rate or graphics settings.

## Implementation and acceptance

### 17.1 · Heavy snow and blizzards

**Live in Main, verification in progress.** On Rime, Boreal, Hoarfrost and Hush, the
shared snow front produces heavy snow at 100–500 m visibility and a blizzard below
100 m. The strongest whiteouts reach 20 m. The blowing snow layer fades from 1.5 to
4.5 km above local terrain. The depth-tested haze remains active at Low detail.

[Climate tests](../../tests/galaxyExpansion.test.ts) cover the four worlds through
onset, peak and recovery. Main multiplayer checks used the loopback QA authority to
select times and positions. The HUD reached 20 m on all four planets. Compare
[Rime in heavy snow](../verification/milestone-17/rime-heavy.jpg),
[Rime in a blizzard](../verification/milestone-17/rime-blizzard.jpg) and
[the Boreal cockpit](../verification/milestone-17/boreal-cockpit.jpg).
The [walking replay](../playtesting/README.md#clouds-and-weather) checks
[the exposed pad](../verification/milestone-17/walk-pad-1.jpg) and
[the sheltered terminal and weather board](../verification/milestone-17/walk-hall.jpg).

With 20 m visibility outside, the [boarding gallery](../verification/milestone-17/walk-gallery.jpg)
stayed clear and the storm remained visible through the windows on the way back to the apron.
Landmark contrast still needs to be checked against instrument range in chase view,
in the cockpit and on foot.

### 17.2 · Seasonal climate changes

**Verified in Main.** Open **Details** while the planetary instruments are visible.
The season beside the weather is local to the ship's hemisphere. At the equator and on
zero-tilt Pelagos the label is omitted. Docking guidance takes over at a reserved berth.

The [season model](../../src/engine/planetary/seasons.ts) uses simulation time. For the
fixed-position planets, the terrain seed modulo 360 gives the starting angle in degrees
from northern spring. Each quarter turn marks an equinox or solstice. A participating
rocky planet with an explicit orbit uses its orbital period and phase instead. The
climate calendar is accelerated independently of spin, sunlight and orbital motion.

| Climate   | Year in simulation hours | Seasonal effect                                     |
| --------- | ------------------------ | --------------------------------------------------- |
| Temperate | 8                        | Midlatitude winter rain can turn to snow.           |
| Frozen    | 9                        | Winter extends snow fronts. Summer retains the ice. |
| Oceanic   | 10                       | Moisture moderates temperature swings.              |
| Desert    | 12                       | Summer extends dust and sandstorm conditions.       |

Axial tilt sets the amplitude and latitude reverses the response across the equator.
The regional freezing line uses the climate temperature at datum. Walking exposure also
includes elevation, daylight and current precipitation. Storm frequency here measures
the fraction of time in active weather. Peak strength and the underlying weather clock
are preserved. The same threshold drives cloud shading and shadows. Airless, volcanic
and gas-giant environments retain their prior climates. Snow accumulation belongs to 17.6.

**Verification record.** Run `npm test -- tests/seasons.test.ts`. On Verdant the northern
test site at latitude 0.42 radians measured 11.4 °C at 21,600 s and −1.5 °C at 36,000 s
under matched sunlight and clear skies. The antipode warmed over the same interval.
The tests cover both equinoxes and solstices, year wrap, low tilt, rain and snow,
seasonal storm exposure and the four frozen planets. A desktop Chromium flight from
Solara showed winter during the Rime Survey approach. The existing Boreal, Thalassa
and Cairn weather starts showed autumn, spring and summer respectively.

### 17.3 · Persistent, independently evolving storms

**Verified.** Open **Details** to track the strongest passing cell by ID and stage.
Up to four [storm cells](../../src/engine/planetary/stormCells.ts) can cross a planet at
once. Each follows its own great-circle track and grows, peaks and fades on its own
schedule. Its footprint and height change with its strength. Each contribution fills
only a fraction of the remaining clear area, so combined intensity stays within 0–1.
The flight instruments, surface conditions, cloud volume and shadows use the same tracks.

The planet seed and simulation time determine which cells are active. Returning to a
system reconstructs them directly. A forecast can sample ahead without advancing the
live clock. A new room or session that resets the clock also resets the weather.

**Verification record.** The [storm tests](../../tests/stormCells.test.ts) cover
independent motion, overlap, clearing, slot reuse and cloud shader inputs. The
[Solara round trip](../../tests/explorationSession.test.ts) checks returning cells
against a continuously sampled planet. The [room test](../../tests/multiplayer.integration.test.ts)
compares cell IDs, positions and local weather at reconnect and late-join snapshot times.

In a new Main flight, the Concord Fields chart showed CONCORD-004 growing at +3 minutes
and at peak strength at +5 minutes. Returning to **Live** restored the original reading.
The flight landed at Pad 1, where berth guidance replaced the planetary instruments.
The cockpit cell ID was not verified on that approach.

In the [Boreal flight checks](../playtesting/README.md#clouds-and-weather), the HUD
showed BOREAL-012 fading at 3,200 s and BOREAL-013 growing at 3,240 s. A continuous
flight at 1152 × 720 showed the handoff during the 20 m whiteout. At the same site
at 3,600 s, visibility was 100 km.

### 17.4 · Gusts, turbulence and wind shear

**Verified in Main.** Gusts and smaller eddies move through the [local wind field](../../src/engine/planetary/wind.ts).
Storms strengthen both. Wind turns with height and vertical movement fades over the
last 60 m to the ground. Horizontal and vertical speeds are capped at 40 and 9 m/s.
At or below 3 km AGL, **WIND SHEAR** warns when the horizontal wind vector changes by
at least 5 m/s across a 300 m layer. The layer ends at the ship or, below 300 m, spans
the first 300 m above the ground. The warning clears on touchdown.

**Verification record.** The [wind tests](../../tests/wind.test.ts) start over the
Rime Survey Pad 1 approach with zero ground speed. The calm control sets wind speed to
zero at 30 s. The crosswind uses the unmodified climate at 30 s and shear uses 710 s.
For manual flight, hold **V** for 0.6 s, coast for 0.9 s and then hold **R**. Drift
and vertical speed are measured at 1.5 s. Recovery is time to positive vertical speed
after pressing **R**. The last two columns come from separate autopilot flights.

| Hull and load    | Air       | Drift (m) | Vertical speed (m/s) | Recovery (s) | Max final offset (m) | Landed after (s) |
| ---------------- | --------- | --------: | -------------------: | -----------: | -------------------: | ---------------: |
| Peregrine, empty | Calm      |     <0.01 |               −54.23 |         0.70 |                 0.51 |            15.83 |
| Peregrine, empty | Crosswind |      0.08 |               −54.25 |         0.70 |                 0.51 |            15.83 |
| Peregrine, empty | Shear     |      0.78 |               −54.55 |         0.70 |                 0.52 |            15.90 |
| Mule, 8 t        | Calm      |     <0.01 |               −53.15 |         0.67 |                 0.51 |            15.87 |
| Mule, 8 t        | Crosswind |      0.14 |               −53.18 |         0.67 |                 0.50 |            15.83 |
| Mule, 8 t        | Shear     |      1.35 |               −53.53 |         0.70 |                 0.52 |            16.63 |

Solo flight and delayed client replay matched the authority within 0.000001 m and
0.0000001 m/s at the sampled ticks. All six automatic approaches landed without damage,
with peak final descent below 2.4 m/s. Parked ships followed the rotating pad. A climb
command during a separate approach released the berth. A vacuum sample cleared the
wind and produced no drag.

The loopback Main authority placed the pilot over Port Helios at 30 s, 520 s and
30 s again. The warning appeared in rain in chase and cockpit views and cleared
on return to calm conditions. The [Rime replay](../playtesting/README.md#clouds-and-weather)
checked both cameras at 1152 × 720.

**Short loopback check.** `LOAD_SCENARIO=descent LOAD_SECONDS=5 npm run test:load -- 2 8 16`
ran on an Apple M2 Pro, macOS, Node 22.20.0. CPU and memory include the clients and
server in one process. Rates are binary payload per client without transport headers.
The descent fixture checks the shared flight path. It does not force a storm or
establish production capacity.

| Clients |    Hz | Mean / max tick (ms) | Down / up (KiB/s) | p95 input ack (ms) | CPU (% of one core) | RSS (MiB) | Overruns |
| ------: | ----: | -------------------: | ----------------: | -----------------: | ------------------: | --------: | -------: |
|       2 | 29.79 |          1.03 / 9.62 |          62.2 / 5 |                 35 |                 8.4 |     197.8 |        0 |
|       8 | 29.99 |          2.12 / 6.85 |         143.5 / 5 |                 42 |                17.5 |     187.1 |        0 |
|      16 | 29.79 |          2.65 / 9.49 |         251.3 / 5 |                 35 |                20.1 |     191.0 |        0 |

### 17.5 · Thunderstorms and lightning

**Verified in Main.** Strong rain cells show **THUNDERSTORM** on the flight
instruments. A cell can discharge in the clouds or reach the surface. The flash
lights the surrounding cloud, ground and nearby hulls for up to 0.46 s. Lightning
causes no damage. [Try both strikes](../playtesting/README.md#clouds-and-weather).

The [shared schedule](../../src/engine/planetary/lightning.ts) staggers cells
in 1.65 s slots. Each observer draws at most one bolt and keeps up to eight
pending sounds and two active voices. Thunder travels at 343 m/s up to 12 km,
using distance to the endpoint at the time of the strike. The cockpit muffles
it. Enclosed rooms block both effects. **Reduce flash intensity** and desktop
reduced motion suppress lightning without losing the weather label or sound.

**Verification.** Two Main clients on the loopback QA authority used `time 53194`
and `city` for starting conditions. Both rendered [the same strike over Port Helios](../verification/milestone-17/helios-lightning.jpg)
at the same body-local coordinates and played thunder about 11 seconds later.
The [observer tests](../../tests/lightning.test.ts) place listeners at 343 m
and 1,029 m and check arrivals at one and three seconds. They also cover changing
worlds, clock jumps, late joins, muted playback and voice limits.

A separate Main check closed the connection after a flash at Port Helios and
rejoined before the sound was due. No roll replayed. In Chrome, the daytime
Silver Run pass produced thunder after 7.6 seconds. Pausing after the
[night cockpit strike](../verification/milestone-17/pelagos-lightning.jpg)
cleared the pending roll. The Thalassa pass showed a cloud strike. At the
Port Helios boarding gallery the same outdoor storm passed without a flash inside.
At 1060 × 680, reduced motion kept the sound and suppressed the flash.
With **Engine audio** off and **Reduce flash intensity** on, both were absent.

### 17.6 · Snow accumulation, drifting and melting

**Verified in Main.** Open **Details** below 2 km to read fresh snow depth
on dry terrain. The [snow model](../../src/engine/planetary/snow.ts) uses the last
15 minutes of simulation time. Recent snowfall adds powder, wind scours exposed
slopes and the lee side collects deeper drifts. The layer settles with age and
melts above freezing using the regional seasonal temperature at the climate datum.
The depth is capped at 30 cm. Permanent ice, terrain height, footing and contact
geometry stay fixed. The surface material fades the powder into the permanent
terrain at distance. No orbital snow map or separate save is required.

Compare the Rime Survey apron [before](../verification/milestone-17/apron-before.jpg)
and [after](../verification/milestone-17/apron-drifts.jpg) a storm. Powder collects
outside the marked pads, covered ramps and maintained routes. Roof caps and perimeter
banks keep their authored shapes. The [Arrivals board](../verification/milestone-17/fresh-snow-board.jpg)
reports the outdoor deposit above a dry floor. The cockpit measures the terrain
below the ship, so local slopes can give a different depth from the board.

**Verification.** The [survey tests](../../tests/snow.test.ts) sampled Rime's
glacial headwall at latitude 0.381 and longitude 2.906 radians.

| World seconds | Weather  | Fresh snow |
| ------------: | -------- | ---------: |
|        21,600 | Clear    |     0.0 cm |
|        21,800 | Blizzard |     3.7 cm |
|        22,050 | Clear    |     8.0 cm |

On Boreal at 3,240 s, opposing slopes under nearly identical snowfall held
1.8 cm windward and 20.2 cm leeward. From 43,900 to 45,300 s, Verdant's spring
thaw reduced snow from 8.6 cm to zero. A cold Rime control retained over 4 cm
at every sample. Rebuilding the patch, rewinding time and shifting render origin
preserved the survey. The [browser replay](../playtesting/README.md#clouds-and-weather)
checked Low and Ultra detail and both sides of the Rime Survey terminal.

Two Main clients on the loopback QA authority used `time 1350` and `rime-ridge`
in Vesper. The 13 matching texture uploads were identical. Pilots 80 m apart
read 8.8 and 8.7 cm on their respective slopes. A separate pass at 2,400 s
cleared the reading. These checks used authored starting poses and clocks.

### 17.7 · Weather radar and forecasts

**Verified in Main.** Open **M → Planet → Weather**. The [storm radar](../../src/features/exploration/stormRadar.ts)
draws each cell's footprint and direction over the precipitation map. **Locate** centers
the inspected cell without changing the route. The chart reports surface risk at its
center, motion in m/s and vertical extent above ground. Regional fronts can affect a
site outside every dashed footprint.

The [approach forecast](../../src/features/exploration/approachWeather.ts) compares the ETA
with local wind, visibility and the strongest shear across successive 300 m layers below
3 km. The flight plan and [cockpit readout](../verification/milestone-17/forecast-cockpit.jpg)
flag high shear. The next onset and clearing use 10-second samples over ten minutes from
the observation. Previewing a later layer leaves those times relative to the live clock.

[One-second observations](../../tests/surveyWeather.test.ts) at Rime Survey from world
second 985500 gave the following offsets for the first snow and its clearing.

| Event    | Forecast | Observed | Difference |
| -------- | -------: | -------: | ---------: |
| Onset    |    +40 s |    +38 s |        2 s |
| Clearing |   +260 s |   +253 s |        7 s |

In Chrome at 1366 × 768, [Main multiplayer](../verification/milestone-17/radar-diversion.jpg)
showed a clear site with a blizzard and 20 m visibility at ETA. The loopback QA authority
set the world clock. The pilot selected Rime Reach with the keyboard and reselected Rime
Survey after clearing at world second 985800. This checked planning without flying the
diversion. In the [Rime approach replay](../playtesting/README.md#clouds-and-weather)
at 1024 × 640, cell selection and time previews kept focus and only **GO** started landing.
Offline Main also previewed Rime from Solara. With less than 50 KiB of planetary graphics
budget available, the chart used a 12,800-byte raster. Cell tracks and site reports
remain available even if neither texture fits.

[Flight input tests](../../tests/explorationInput.test.ts) check the remote preview against
the ship, clock and navigation lock, then check the new chart after travel. The
[journey suite](../../tests/explorationSession.test.ts) covers the return through Aether.

### 17.8 · Main, multiplayer and performance verification

**Verified in Main.** At Rime Survey the [approach forecast](../verification/milestone-17/verification-approach.jpg)
showed 39 m visibility now and heavy snow with shear at ETA. The pilot waited outside
the port, checked [the approach at 252 m visibility](../verification/milestone-17/verification-holding.jpg)
and selected **GO** 49 seconds into the flight. Visibility exceeded 11 km by touchdown.
Compare [the pilot outside on Pad 1](../verification/milestone-17/verification-snow.jpg)
with [the view from Pad 2](../verification/milestone-17/verification-observer.jpg).
The pilot reconnected on foot, kept the berth, boarded and took off. See the
[flight manual](../flight-manual.md#maps-and-targeting) and
[replay instructions](../playtesting/README.md#matched-weather-checks).

#### Flight and network checks

- The [matched input test](../../tests/storyActivities.test.ts) replayed 204 fixed ticks
  over Rime in solo Main, with an accepted radio mission and in the survey Test Realm.
  The ship descended and climbed in a blizzard. Flight snapshots, weather, wind shear
  and vertical speed matched at all four input boundaries. This covers a short segment
  with a shared starting pose. The mission test does not fly the entire landing.
- The [prediction tests](../../tests/weatherFlights.test.ts) flew ten approaches at 600 m
  over Rime, Boreal, Hoarfrost, Hush, Thalassa, Cairn, Pyra, Verdant before and after
  thaw, and airless Lyra. Over 60 server ticks each, positions agreed within 0.000001 m
  before each reconciliation, with matching weather and snow cover and zero corrections.
- The [two-client replay](../../scripts/verifyWeather.mjs) used two Main guests and a
  loopback server. A [QA fixture](../../scripts/planetaryFixtures.ts) set the initial time
  and placed the pilot on approach and the observer on Pad 2. Subsequent control came
  through the normal UI. The observer stayed parked throughout. These runs cover one
  landing per flight and local networking.
- At six [checkpoints per flight](../verification/milestone-17/rime-network.json), both
  clients agreed with server queries at the site centre at each client's chart time.
  The checks compare cell IDs, weather type, horizontal wind, intensity, visibility and
  fresh snow. They allow different snapshot times. Snow rose from 4.60 to 6.13 cm on
  the storm run. The online menu advanced server time by 2.30 s. Solo pause held the
  clock fixed for 2.5 s. Sampling every 50 ms found up to four cells and zero queued
  combat events, within caps of four and 128.

#### Pad prediction follow-up

The original client compared each moving pad snapshot with a stationary, flight-locked
controller. This counted server motion as prediction error and accumulated a visual
offset. The [client](../../src/engine/network/Prediction.ts) now follows authoritative
poses while locked and replays pending inputs from the first unlocked snapshot.
The [orbital regression](../../tests/multiplayerClient.test.ts) went from 240 approach
and 66 departure corrections with a 13.41 m peak offset to zero for all three through
release. The [replay test](../../tests/network.test.ts) checks unacknowledged steering
and a genuine 0.11 m correction after release.

The two-client Rime replay recorded these cumulative counts for the moving pilot.
The observer stayed at zero. Counts include initial placement and free flight before
pad capture. Both post-fix runs retained the berth through reconnect. Neither added
corrections between reconnect and departure. The original storm repeat ended at 423.

| Rime run         | Holding | Landed | Reconnected | Departed |
| ---------------- | ------: | -----: | ----------: | -------: |
| Blizzard, before |       2 |    344 |         344 |      424 |
| Blizzard, after  |       2 |      3 |           3 |        3 |
| Clear, before    |       1 |    343 |         343 |      422 |
| Clear, after     |       3 |     12 |          12 |       12 |

These are local runs with different packet timing. Two attempts exceeded the replay's
two-second chart clock tolerance and were repeated with the same checks.

A separate `LOAD_SCENARIO=station LOAD_SECONDS=6 npm run test:load -- 2 8 16` check
ran the server and bots together on the M2 Pro with Node 22.20.0. Bandwidth is binary
payload per client. CPU is relative to one core. This brief loopback check measures
server load near a station and excludes browser prediction.

| Clients | Mean / max tick (ms) | Overruns | Down / up (KiB/s) | p95 input ack (ms) |   CPU | RSS (MiB) |
| ------: | -------------------: | -------: | ----------------: | -----------------: | ----: | --------: |
|       2 |         2.35 / 11.05 |        0 |       182.3 / 5.2 |                 43 | 14.8% |     201.6 |
|       8 |         5.46 / 28.59 |        0 |       615.8 / 5.2 |                 50 | 34.1% |     198.4 |
|      16 |        11.90 / 67.51 |        7 |       868.8 / 4.4 |                188 | 53.1% |     282.2 |

#### Station tick timing

The original six-second run above exceeded 33.33 ms seven times with 16 clients.
A repeat before changes had zero overruns. An 18-second instrumented run reproduced
16. The server encoded snapshots twice to estimate their JSON size. In a separate
nine-second profile this extra pass averaged 4.23 ms per snapshot tick across the room.

The [room](../../server/createServer.ts) now measures the queued binary frame,
spreads sends across ticks and shares [snapshot data](../../src/engine/network/MultiplayerWorld.ts)
within one send pass. Each guest still receives 20 updates per second at 30 Hz.
Projectile sweeps reuse the hull solver's obstacle selection. Distant shots skip
unnecessary station and moving hull transforms. Fixed navigation sites retain
body-local heights while their positions follow analytical rotation and orbits.
See the [cadence and filtering tests](../../tests/network.test.ts) and
[socket checks](../../tests/multiplayer.integration.test.ts).

Two repeats of the original command and one 18-second run with 16 clients recorded
zero elapsed and thread CPU overruns in all seven windows. Same machine and Node
version as above, with no added latency. See the [timing guide](../multiplayer.md#station-tick-timing)
for the command and metric definitions.

| Run   | Clients |    Hz | Mean / max tick (ms) | Max thread (ms) | Down / up (KiB/s) | p95 ack (ms) |   CPU | RSS (MiB) |
| ----- | ------: | ----: | -------------------: | --------------: | ----------------: | -----------: | ----: | --------: |
| 6 s A |       2 | 30.00 |         1.90 / 11.02 |            9.90 |       181.9 / 5.2 |           25 | 14.2% |     201.5 |
| 6 s A |       8 | 29.96 |         3.37 / 11.09 |            6.84 |       611.1 / 5.3 |           46 | 26.0% |     212.1 |
| 6 s A |      16 | 29.86 |         5.18 / 16.81 |           13.85 |       863.3 / 5.2 |           49 | 41.4% |     202.6 |
| 6 s B |       2 | 29.99 |          1.40 / 8.08 |            8.09 |       182.8 / 5.3 |           35 | 11.6% |     198.7 |
| 6 s B |       8 | 29.83 |          2.87 / 7.62 |            6.30 |       611.8 / 5.2 |           41 | 24.4% |     193.6 |
| 6 s B |      16 | 29.99 |         4.90 / 10.84 |            8.18 |       867.5 / 5.3 |           45 | 39.6% |     198.3 |
| 18 s  |      16 | 30.00 |         5.03 / 16.79 |           13.35 |       724.0 / 5.3 |           48 | 35.1% |     261.6 |

**Limit.** During a busier period, the optimized simulation still had 10 elapsed
overruns in a six-second run and 25 in an instrumented 18-second run. In the latter,
the slowest tick took 145.66 ms elapsed and 12.55 ms of thread CPU. No tick used
more than 14.07 ms of thread CPU. Time off CPU can still cause missed deadlines.
The short local runs cannot establish production capacity or isolate host scheduling
from other pauses.

#### Rendering and frame pacing

[Recorded measurements](../verification/milestone-17/weather-flights.json) used an Apple
M2 Pro, 32 GiB, AC power, macOS 26.6.2 and headless Chrome 159.0.8154.113 with ANGLE
Metal. Each [foreground run](../../scripts/playtestAerial.mjs) started in a fresh browser
at 1,250 m over Boreal, High detail, 1920 × 1080 CSS pixels, DPR 1.5, 2880 × 1620 buffer.
After 6.5 s of warmup, the pilot released **W** at 45 m/s. Only the starting clock
changed. The page stayed visible and focused. Capture and GPU queries stayed outside
the 60 s samples.

| Condition          |   FPS | Median / p95 / p99 (ms) | Over 33.4 ms | Draws | Triangles | Missed tiles | Peak MiB |
| ------------------ | ----: | ----------------------: | -----------: | ----: | --------: | -----------: | -------: |
| Clear · 3,600 s    | 57.83 |      16.7 / 26.4 / 39.8 |   58 / 3,470 |    75 |   139,596 |            0 |    19.86 |
| Blizzard · 3,180 s | 56.79 |      16.7 / 26.3 / 52.9 |   81 / 3,408 |    77 |   139,602 |            0 |    19.86 |

Intervals use consecutive animation callbacks and nearest-rank percentiles. Draws,
triangles and missing scenery tiles are maxima sampled every 15 frames. Peak MiB
uses the planetary allocation estimate for the whole launch. Both runs stayed below
180 draws, 350,000 triangles and 32 MiB. The blizzard had longer delays at p99.
One run per condition on shared hardware cannot establish a typical cost.

Cold terrain generation peaked at 2.8 ms clear and 2.5 ms in the blizzard through
warmup. Separate 180-frame GPU probes returned 179 usable queries per pass and zero
disjoint results. At Elysium sunset, median / p95 times were 1.61 / 2.24 ms for
volume and 6.01 / 6.93 ms for composite. Boreal in a blizzard measured 1.69 / 4.81 ms
and 6.91 / 9.69 ms respectively. Queries can introduce extra GPU work.

The [weather flights](milestone-9.5.2.md) covered sunset, night, rain, ash, dust,
snow and clear skies. Thalassa's nine checkpoints spanned 11.92 km down to 569 m and
back to 9.08 km. A second flight reversed inside the storm at 4.78 km and climbed to
8.22 km. Elysium used 6, 9, 21 and 14 steps on Low, Medium, Ultra and High, then
reached 6,638 m/s with boost, turns and rolls after resize. No terrain workers failed.

The [cloud tests](../../tests/cloudVolume.test.ts) cover shared noise, history rejection
and render target disposal. [SystemScene](../../src/features/exploration/rendering/SystemScene.tsx)
selects the nearest detailed body for cloud history. Resize changed the active target
from 262,272 to 176,640 pixels. Reset recreated it. Solara → Vesper peaked at 30.96 MiB
including the transition. After each return to realm selection, no workers, canvases
or cloud pixels remained and tracked allocations returned to zero within rounding.
These counters exclude total driver and browser memory.
