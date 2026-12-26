# Milestone 10.1 · Night flight

## Three flights to repeat

Open **Capital & Weather Laboratory**. Press **Escape**, choose **Laboratory**, select a
scenario and start it. The starts set the initial position, orientation and world time.
Once the flight starts, only normal controls, flight physics and docking move the ship.

1. **Port Helios · orbital descent**. Find the amber glow under the broken clouds. Use
   **M** and select **Autopilot** beside Port Helios. Watch the orbital footprint resolve
   into roads, windows and the observatory. Follow the cyan approach to a free pad.
   Use **Tab** to release. Check that the city stays attached to the ground during the turn.
2. **Western Ridge · first light**. Hold **W** for about one second and release. Look
   towards the rising star. The higher ridges and cloud tops should pick up light before
   the lower ground. Watch for sudden changes as terrain patches refine.
3. **Port Helios · grid failure at 9 seconds**. Leave the throttle at zero. From 9–12
   simulated seconds the city sheds loads by district. The road lights, marina and amber
   reflection in the clouds fade. Obstacle beacons and emergency approach markers stay
   lit. Recovery runs from 23–29 seconds. Open the map to pause the offline clock.

## What drives the light

Pelagos had a fixed orientation. It now shares the original system's 0.00006 rad/s axial
speed with zero tilt. At a radius of 186 km this gives 11.16 m/s of equatorial motion and
a rotation period of about 29 h 5 min. A faster artificial day would make the ground move
much faster under a landing ship. The original surface anchors remain in body coordinates.
The star, terrain, weather, local ports and flight guidance share the simulation clock.
Use protocol 33 on both ends because the predicted contact velocity changed.

The HUD shows the solar angle relative to the local reference horizon at the usual 10 Hz.
A negative angle can still illuminate a high crest. Terrain and orbital shading account
for horizon depression at elevation, and cloud tops use a small-height approximation.
Twilight warms the horizon towards the star. The sky integrates scattering and adds
airglow and, on selected worlds, a polar emission layer. A dominant neighbouring moon
or parent contributes cool reflected light according to its angular size and phase.
Exposure adapts towards 1.32 in darkness, returns faster towards 1 in daylight and
resets on scene teardown.

The ship samples stellar occlusion at its actual position. Paint and metal lose their
fixed presentation fill in shadow. Upward faces pick up cool skylight and moonlight.
The underside and edges pick up light from the nearest powered district and the pad.
The same field reaches mounted equipment, the cockpit GLB and nearby ships. Local
hemisphere lighting affects standard materials on trees, buildings and rock. The
automatic landing light projects onto terrain and uses one unshadowed spotlight for
solid objects such as the deck and nearby vegetation. Running lights and exhaust
stay visible independently. Engine spill follows actual thrust.

During jumps the hull uses the tunnel's moving blue key light. Its direction and pulse
come from the same sample as the clouds and shadowed spotlight. The blue reflection
follows tunnel coverage and yields to the brief crossing flash. Reduced motion holds
the light direction steady. Returning to ordinary flight clears the tunnel contribution.

Power is the surviving share of generators on the intact city plan. Settlements without
modelled generation use local lighting. CityState damage removes lamps with the structures
and affects surviving circuits on scene reconstruction. Windows and trim are shaded
in the existing batches. Lamp halos use at most 4,096 interleaved points per active city
(80 KiB of vertex data), one draw at night, depth tested against solid geometry. The
reduced-resolution cloud layer samples at most seven settlement sources once per ray.
The reference landmark's cloned materials follow the same supply. No window light creates
a shadow map. Emergency markers have independent power.

## Browser evidence

The comparison uses a frozen copy of the earlier renderer with the **same spin and test
starts**. The old fixed Pelagos could never show Port Helios at night. The captures
compare lighting at matching locations and times, with small differences in frame timing,
weather and streaming. Use the images at full size to inspect the windows and approach.

| View                   | Earlier lighting                                      | 10.1                                          |
| ---------------------- | ----------------------------------------------------- | --------------------------------------------- |
| 30 km orbital approach | [Before](../verification/night/before-orbit.jpg)      | [After](../verification/night/orbit.jpg)      |
| City at 2.5 km         | [Before](../verification/night/before-grid.jpg)       | [After](../verification/night/grid.jpg)       |
| Waterfront at night    | [Before](../verification/night/before-night.jpg)      | [After](../verification/night/night.jpg)      |
| Waterfront by day      | [Before](../verification/night/before-waterfront.jpg) | [After](../verification/night/waterfront.jpg) |
| Western Ridge          | [Before](../verification/night/before-sunrise.jpg)    | [After](../verification/night/sunrise.jpg)    |
| Hull in space          | [Before](../verification/night/before-space.jpg)      | [After](../verification/night/space.jpg)      |
| Solara to Vesper       | [Before](../verification/night/before-tunnel.jpg)     | [After](../verification/night/tunnel.jpg)     |

The last two pairs compare the earlier ship lighting with the revised paint and blue
reflections. In the 1600 × 900 chase view, a 32 × 23 patch of the dorsal panel at
(784, 639) dropped from 186.3 to 119.2 in mean display luma in open space. At 6.4 and
6.6 light-years into the jump the same patch measured 126.4 and 8.9 respectively.
That dark interval is one point in a moving light pattern. Compare the
[entry](../verification/night/tunnel-entry.jpg), [blue light across the hull](../verification/night/tunnel-blue.jpg),
[shadow](../verification/night/tunnel.jpg) and [arrival](../verification/night/arrival.jpg).

- Follow the same autopilot flight through [the cloud layer](../verification/night/orbit-3800.jpg),
  [final approach](../verification/night/orbit-290.jpg) and [docking](../verification/night/orbit-docked.jpg).
- Compare [partial loss](../verification/night/blackout-10.5.jpg),
  [emergency lighting](../verification/night/blackout-13.jpg) and
  [restored power](../verification/night/blackout-30.jpg).
- Inspect [the moving ridge flight](../verification/night/sunrise-8.jpg),
  [last light](../verification/night/twilight.jpg), [Elysium](../verification/night/aurora.jpg),
  [the night cockpit](../verification/night/cockpit.jpg) and [the manual landing](../verification/night/moon-landed.jpg).

## Reproduction

Run the development server and set PLAYWRIGHT_MODULE and CHROME_EXECUTABLE as in
[the playtesting guide](../playtesting/README.md). Keep a single browser test in the
foreground during frame timing. The lighting suite takes screenshots during flight.
The separate benchmark takes its screenshots outside the timed interval.

```sh
npm run verify:realms -- http://127.0.0.1:43901 lighting test-results/lighting
npm run verify:realms -- http://127.0.0.1:43901 travel test-results/travel
node scripts/playtestAerial.mjs http://127.0.0.1:43901 test-results/lighting-perf 60 capital-orbit capital-grid
LOAD_SCENARIO=city LOAD_SECONDS=6 npm run test:load -- 2 8 16
```

## Rendering measurements

Chrome on an Apple M2 Pro using ANGLE Metal. High preset, 1920 × 1080 CSS, DPR 1.5,
2880 × 1620 drawing buffer. Two 60-second foreground runs per case with
6.5 seconds of initial settling. Frame intervals come from requestAnimationFrame.
Draws, triangles and incremental planetary MiB are sampled maxima. They exclude untracked
driver allocations. The approach includes flight, alignment and the remaining time on
the pad. All four approaches reached the dock with peak speed about 1,999 m/s.

| First comparison         |   FPS | Median ms | p95 ms | p99 ms | Frames >33.4 ms | Draws | Triangles |   MiB |
| ------------------------ | ----: | --------: | -----: | -----: | --------------: | ----: | --------: | ----: |
| Orbit to pad, earlier    | 53.73 |      16.8 |   35.7 |   49.9 |             202 |   170 |   168,650 | 17.74 |
| Orbit to pad, 10.1       | 48.53 |      18.6 |   39.9 |   49.6 |             280 |   170 |   169,494 | 17.77 |
| District survey, earlier | 60.00 |      16.7 |   25.0 |   26.6 |               0 |   125 |   158,054 | 14.83 |
| District survey, 10.1    | 53.05 |      17.3 |   31.0 |   38.9 |              89 |   126 |   158,054 | 14.90 |

The first comparison saw p95 rise by 4.2 ms during descent and 6 ms over the districts.
The district view adds one draw and about 0.06 MiB of tracked resources. The descent
used 10–12 cloud steps earlier and 10 with the new lighting. Both runs saw up to 18
missing scenery requests during streaming. Another active Chrome renderer was present
during the updated run. The contribution of system load is unknown. An intermediate
build before tuning the ship lighting measured 55.04 FPS on descent and 54.17 FPS
during the survey. See the [run data](../verification/night/timing.json).

For the repeat, both renderers ran back to back with the same test order and
no other test suite running. The two descent runs both used 14 cloud steps.
Median frame time barely changed. On descent, p95 rose by 2 ms and the count
of frames above 33.4 ms rose from one to eleven. Both updated descents stayed
within 180 draws, 350k triangles and 32 MiB of tracked planetary resources.
These runs cannot establish a sustained 60 FPS guarantee.

| Repeat                   |   FPS | Median ms | p95 ms | p99 ms | Frames >33.4 ms | Draws | Triangles |   MiB |
| ------------------------ | ----: | --------: | -----: | -----: | --------------: | ----: | --------: | ----: |
| Orbit to pad, earlier    | 59.99 |      16.7 |   24.3 |   27.2 |               1 |   171 |   168,086 | 17.64 |
| Orbit to pad, 10.1       | 59.98 |      16.6 |   26.3 |   30.9 |              11 |   172 |   167,846 | 17.67 |
| District survey, earlier | 60.00 |      16.7 |   23.6 |   24.8 |               0 |   125 |   158,054 | 14.83 |
| District survey, 10.1    | 59.97 |      16.6 |   24.9 |   27.5 |               3 |   126 |   158,050 | 14.90 |

## Gameplay checks

The lighting suite recorded 32 checks across nine scenario starts with no browser errors,
warnings or sampled worker failures. The pilot selected Port Helios on the map above
30 km, passed 3,796 m at 1,037 m/s, aligned above the harbour and docked with full hull
integrity. The recorded 11.2 m/s docked speed is the port's motion in system coordinates.
The same ship undocked by keyboard. Separate flights reached 729 m/s over Western Ridge
and landed manually at the survey base. The smaller 1120 × 768 window covered the polar
and landing starts. At the same waterfront camera position, a central patch of hull
measured 135.5 by day, 63.4 in twilight and 54.7 at night.

The [Main Realm daytime approach](../verification/night/main-docked.jpg) used the normal
1366 × 768 launch, map and autopilot without the laboratory API. Docking took 39.4
seconds, followed by a successful undock. The travel suite recovered from a simulated
preparation failure and completed Solara → Vesper → Aether → Solara. Neither run
produced a browser warning or error.

The recorded outage stayed in the same flight. In a 768 × 324 rectangle over the city
(top left 576, 324 on the 1920 × 1080 screenshots), mean display luma fell from 92.0
[before the drill](../verification/night/blackout.jpg) to 53.9 at 10.5 seconds and 38.7
at 13 seconds. It returned to 84.6 by 30 seconds. These are weighted RGB code values
(0.2126 R + 0.7152 G + 0.0722 B on a 0–255 scale). Weather and the camera continue
moving, so this only measures the change on screen.

The lab drill demonstrates load shedding. It cannot change a Main city, destroy a generator
or override docking clearance. Live siege damage and persisted power state remain outside
this implementation. Lighting uses approximations for cloud glow, marina reflections,
sky eclipses and the strongest reflector. The local sky and city response
on other ships approximates conditions at the viewer's location. It does not sample
each remote ship independently. The landing light has no occlusion map and can shine
through objects. No manual headlamp switch was added.
The laboratory sets the initial solar angle through world time. Verification did not
watch an entire rotation in real time or compare two clients' night skies side by side.

## Authority and multiplayer

The real-server integration suites passed 14 tests. A separate local city load run used
protocol 33 with standard combat clients, no added network delay and about six seconds per
population. These measurements include client bots and the server in the same process.
Wire payload sizes exclude transport headers. This short run does not establish capacity.

| Players |    Hz | Mean / max tick ms | Overruns | Down / up KiB/s per client | p95 input ack ms | CPU % of one core | RSS MiB |
| ------- | ----: | -----------------: | -------: | -------------------------: | ---------------: | ----------------: | ------: |
| 2       | 29.99 |        3.08 / 9.11 |        0 |                130.7 / 5.3 |               36 |              21.1 |   182.0 |
| 8       | 29.83 |       5.79 / 11.45 |        0 |                435.5 / 5.3 |               36 |              32.9 |   181.6 |
| 16      | 29.93 |      10.27 / 15.84 |        0 |                811.7 / 5.2 |               56 |              54.0 |   199.5 |

## Automated checks

TypeScript, Biome, the production build and the focused night, spacecraft lighting and
hyperspace visual tests passed. Vite reported a chunk above 500 kB. The full unit run
passed 1,068 of 1,073 tests. Five DC-offset checks in `tests/hyperdriveAssets.test.ts`
failed on the unchanged flight samples `turbine`, `boost`, `jets`, `engage` and
`release`. The audio files and thresholds were left unchanged.
